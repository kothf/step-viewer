/**
 * Splits a STEP file (ISO 10303-21) into pieces that OpenCASCADE can read side by side on several cores.
 *
 * Every piece keeps the whole product structure (products, assembly instances, placements, names, colours of
 * its own shapes), so every piece gives the same tree in the same order. The geometry of each shape
 * representation goes into one piece only; in the others that representation holds one point of its geometry
 * instead (a GEOMETRIC_SET), so it is not empty, its node stays in the tree with no meshes, and the bounding
 * box of an assembly is not widened. Joining the pieces node by node (`joinTrees`) gives the meshes in the order
 * one read of the whole file gives them.
 *
 * Pure: bytes in, bytes out. Returns null when the file does not split well (one big shape, too few shapes,
 * something it does not understand), and the caller reads the file as before.
 */

/** Shape representations whose `items` (second attribute) hold the geometry. */
const GEOM_REPS = new Set([
  "SHAPE_REPRESENTATION", "ADVANCED_BREP_SHAPE_REPRESENTATION", "MANIFOLD_SURFACE_SHAPE_REPRESENTATION",
  "FACETED_BREP_SHAPE_REPRESENTATION", "GEOMETRICALLY_BOUNDED_SURFACE_SHAPE_REPRESENTATION",
  "GEOMETRICALLY_BOUNDED_WIREFRAME_SHAPE_REPRESENTATION", "EDGE_BASED_WIREFRAME_SHAPE_REPRESENTATION",
  "SHELL_BASED_WIREFRAME_SHAPE_REPRESENTATION", "TESSELLATED_SHAPE_REPRESENTATION", "NON_MANIFOLD_SURFACE_SHAPE_REPRESENTATION",
]);
/** Small items that may be shared by several representations without joining their geometry. */
const SHARED_OK = new Set(["AXIS2_PLACEMENT_3D", "AXIS2_PLACEMENT_2D", "AXIS1_PLACEMENT", "CARTESIAN_POINT", "DIRECTION"]);
/** Attributes that point at geometry from outside a representation (colours, layers, PMI): not followed when
 * finding what the product structure needs, so geometry is not kept alive by its colour. 0-based. */
const CUT: Record<string, number> = {
  STYLED_ITEM: 2, OVER_RIDING_STYLED_ITEM: 2, CONTEXT_DEPENDENT_OVER_RIDING_STYLED_ITEM: 2,
  PRESENTATION_LAYER_ASSIGNMENT: 2, GEOMETRIC_ITEM_SPECIFIC_USAGE: 4,
};

/** A parsed DATA section: entity i is bytes [start[i], end[i]) (from "#" to ";" inclusive). */
interface Parsed {
  n: number;
  id: Int32Array; start: Int32Array; end: Int32Array;
  type: string[]; complex: Uint8Array;
  /** refs of entity i: rs[i] .. rs[i + 1] into rTo (entity index), rAt (byte offset of "#"), rArg (top attribute), rList (inside a list) */
  rs: Int32Array; rTo: Int32Array; rAt: Int32Array; rArg: Int16Array; rList: Uint8Array;
  dataStart: number; dataEnd: number; maxId: number;
}

const HASH = 35, SEMI = 59, LP = 40, RP = 41, COMMA = 44, QUOTE = 39, DQUOTE = 34, SLASH = 47, STAR = 42, EQ = 61;
const isDigit = (c: number) => c >= 48 && c <= 57;
const isName = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || isDigit(c);

function indexOf(b: Uint8Array, s: string, from: number) {
  const first = s.charCodeAt(0);
  outer: for (let i = b.indexOf(first, from); i >= 0 && i <= b.length - s.length; i = b.indexOf(first, i + 1)) {
    for (let k = 1; k < s.length; k++) if (b[i + k] !== s.charCodeAt(k)) continue outer;
    return i;
  }
  return -1;
}

/** Finds the DATA section and every entity in it with its references. Null for a file it can't read. */
export function parseStep(b: Uint8Array): Parsed | null {
  const d0 = indexOf(b, "DATA;", 0);
  if (d0 < 0) return null;
  const dataStart = d0 + 5;
  // Only one DATA section is supported.
  if (indexOf(b, "DATA;", dataStart) >= 0 && indexOf(b, "DATA(", 0) >= 0) return null;
  let cap = 1 << 16, rcap = 1 << 18;
  let id = new Int32Array(cap), start = new Int32Array(cap), end = new Int32Array(cap), complex = new Uint8Array(cap), rs = new Int32Array(cap + 1);
  let rTo = new Int32Array(rcap), rAt = new Int32Array(rcap), rArg = new Int16Array(rcap), rList = new Uint8Array(rcap);
  const type: string[] = [];
  let n = 0, nr = 0, maxId = 0, i = dataStart, dataEnd = -1;
  const grow = () => {
    cap *= 2;
    const g = <T extends Int32Array | Uint8Array>(a: T, c: number): T => { const x = new (a.constructor as new (n: number) => T)(c); x.set(a); return x; };
    id = g(id, cap); start = g(start, cap); end = g(end, cap); complex = g(complex, cap); rs = g(rs, cap + 1);
  };
  const growR = () => {
    rcap *= 2;
    const a = new Int32Array(rcap); a.set(rTo); rTo = a;
    const c = new Int32Array(rcap); c.set(rAt); rAt = c;
    const e = new Int16Array(rcap); e.set(rArg); rArg = e;
    const f = new Uint8Array(rcap); f.set(rList); rList = f;
  };
  const len = b.length;
  while (i < len) {
    const c = b[i];
    if (c === HASH) {
      // #id = ...;
      let j = i + 1, v = 0;
      while (j < len && isDigit(b[j])) v = v * 10 + b[j++] - 48;
      while (j < len && b[j] <= 32) j++;
      if (b[j] !== EQ) return null;
      j++;
      while (j < len && b[j] <= 32) j++;
      if (n === cap) grow();
      id[n] = v; start[n] = i; rs[n] = nr;
      if (v > maxId) maxId = v;
      let cx = 0, name = "";
      if (b[j] === LP) cx = 1;
      else {
        const s = j;
        while (j < len && isName(b[j])) j++;
        name = String.fromCharCode(...b.subarray(s, j));
      }
      complex[n] = cx;
      type.push(name);
      // scan the record to ";" outside strings and comments
      let depth = 0, arg = 0;
      for (; j < len; j++) {
        const ch = b[j];
        if (ch === QUOTE) { j++; while (j < len && !(b[j] === QUOTE && b[j + 1] !== QUOTE)) j += b[j] === QUOTE ? 2 : 1; continue; }
        if (ch === DQUOTE) { j++; while (j < len && b[j] !== DQUOTE) j++; continue; }
        if (ch === SLASH && b[j + 1] === STAR) { const e = indexOf(b, "*/", j + 2); if (e < 0) return null; j = e + 1; continue; }
        if (ch === LP) { depth++; continue; }
        if (ch === RP) { depth--; continue; }
        if (ch === COMMA) { if (depth === 1) arg++; continue; }
        if (ch === SEMI && depth === 0) break;
        if (ch === HASH) {
          let k = j + 1, r = 0;
          while (k < len && isDigit(b[k])) r = r * 10 + b[k++] - 48;
          if (nr === rcap) growR();
          rTo[nr] = r; rAt[nr] = j; rArg[nr] = Math.min(arg, 32767);
          rList[nr] = depth > (cx ? 2 : 1) ? 1 : 0;
          nr++;
          j = k - 1;
        }
      }
      if (j >= len) return null;
      end[n] = j + 1;
      n++;
      i = j + 1;
      continue;
    }
    if (c === SLASH && b[i + 1] === STAR) { const e = indexOf(b, "*/", i + 2); if (e < 0) return null; i = e + 2; continue; }
    if (c === 69 /* E */ && indexOf(b, "ENDSEC", i) === i) { dataEnd = i; break; }
    if (c > 32) return null;
    i++;
  }
  if (dataEnd < 0) return null;
  rs[n] = nr;
  // ids → entity index
  const at = new Int32Array(maxId + 1).fill(-1);
  for (let e = 0; e < n; e++) at[id[e]] = e;
  for (let r = 0; r < nr; r++) {
    const v = rTo[r];
    if (v > maxId || at[v] < 0) return null; // dangling reference: leave the file alone
    rTo[r] = at[v];
  }
  return { n, id: id.subarray(0, n), start: start.subarray(0, n), end: end.subarray(0, n), type, complex: complex.subarray(0, n),
    rs: rs.subarray(0, n + 1), rTo: rTo.subarray(0, nr), rAt: rAt.subarray(0, nr), rArg: rArg.subarray(0, nr), rList: rList.subarray(0, nr), dataStart, dataEnd, maxId };
}

export interface SplitPlan {
  /** piece of each unit (shape representation group with geometry) */
  pieces: number;
  /** bytes of geometry per piece */
  weights: number[];
}

export interface SplitOptions {
  /** pieces wanted */
  pieces: number;
  /** don't split when the biggest shape holds more than this share of the geometry */
  maxShare?: number;
}

/**
 * The file in `pieces` STEP files, or null when it does not split well. `info` gets the plan.
 */
export function splitStep(b: Uint8Array, o: SplitOptions, info?: { plan?: SplitPlan; units?: number; reason?: string }): Uint8Array[] | null {
  const fail = (r: string) => { if (info) info.reason = r; return null; };
  if (o.pieces < 2) return fail("one piece");
  const p = parseStep(b);
  if (!p) return fail("not read");
  const { n, rs, rTo, rArg, type, complex } = p;
  const nr = rTo.length;
  // incoming references (reverse CSR)
  const inCount = new Int32Array(n + 1);
  for (let r = 0; r < nr; r++) inCount[rTo[r] + 1]++;
  for (let e = 0; e < n; e++) inCount[e + 1] += inCount[e];
  const ins = new Int32Array(nr), fill = inCount.slice(0, n);
  const ownerOf = new Int32Array(nr);
  for (let e = 0; e < n; e++) for (let r = rs[e]; r < rs[e + 1]; r++) { ins[fill[rTo[r]]++] = r; ownerOf[r] = e; }
  const isRep = (e: number) => !complex[e] && GEOM_REPS.has(type[e]);
  const reps: number[] = [];
  for (let e = 0; e < n; e++) if (isRep(e)) reps.push(e);
  const parent = reps.map((_, i) => i);
  const find = (x: number): number => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const join = (a: number, c: number) => { const x = find(a), y = find(c); if (x !== y) parent[x] = y; };
  // an assembly's own representation (its placements) is structure: every piece keeps it whole
  const asmReps = joinMeshNodes(p, reps, join);
  const cutRef = (e: number, r: number) => {
    if (complex[e] || asmReps.has(e)) return false;
    // an assembly made of mapped items (AP203) places its parts with them: structure, not geometry
    if (rArg[r] === 1 && GEOM_REPS.has(type[e])) return type[rTo[r]] !== "MAPPED_ITEM";
    const c = CUT[type[e]];
    return c !== undefined && rArg[r] === c;
  };
  // S: what the product structure, colours and contexts need, without following representation items.
  const inS = new Uint8Array(n);
  const stack: number[] = [];
  for (let e = 0; e < n; e++) if (inCount[e + 1] === inCount[e]) { inS[e] = 1; stack.push(e); }
  while (stack.length) {
    const e = stack.pop()!;
    for (let r = rs[e]; r < rs[e + 1]; r++) {
      if (cutRef(e, r)) continue;
      const t = rTo[r];
      if (!inS[t]) { inS[t] = 1; stack.push(t); }
    }
  }
  // a placement several representations list (one origin for every part) is structure too; a shared solid is not
  // (two representations of one part list it, and that joins them into one unit as it should)
  const repRefs = new Int32Array(n);
  for (const e0 of reps) for (let r = rs[e0]; r < rs[e0 + 1]; r++) if (rArg[r] === 1) repRefs[rTo[r]]++;
  for (let e = 0; e < n; e++) if (repRefs[e] > 1 && !inS[e] && SHARED_OK.has(type[e])) { inS[e] = 1; stack.push(e); }
  while (stack.length) {
    const e = stack.pop()!;
    for (let r = rs[e]; r < rs[e + 1]; r++) { const t = rTo[r]; if (!inS[t]) { inS[t] = 1; stack.push(t); } }
  }
  // Units: the geometry each representation owns (not in S), joined when two share some.
  const unitOf = new Int32Array(n).fill(-1);
  const point = new Int32Array(reps.length).fill(-1);
  const anyPoint = new Int32Array(reps.length).fill(-1);
  for (let u = 0; u < reps.length; u++) {
    const e0 = reps[u];
    for (let r = rs[e0]; r < rs[e0 + 1]; r++) {
      if (rArg[r] !== 1) continue;
      const t = rTo[r];
      if (inS[t]) continue;
      if (unitOf[t] >= 0) { if (find(unitOf[t]) !== find(u)) parent[find(unitOf[t])] = find(u); continue; }
      unitOf[t] = u; stack.push(t);
    }
    while (stack.length) {
      const e = stack.pop()!;
      if (point[u] < 0 && type[e] === "VERTEX_POINT") for (let r = rs[e]; r < rs[e + 1]; r++) if (type[rTo[r]] === "CARTESIAN_POINT") { point[u] = rTo[r]; break; }
      if (anyPoint[u] < 0 && type[e] === "CARTESIAN_POINT") anyPoint[u] = e;
      for (let r = rs[e]; r < rs[e + 1]; r++) {
        const t = rTo[r];
        if (inS[t]) continue;
        if (unitOf[t] >= 0) { if (unitOf[t] !== u && find(unitOf[t]) !== find(u)) parent[find(unitOf[t])] = find(u); continue; }
        unitOf[t] = u; stack.push(t);
      }
    }
  }
  // weights per root unit
  const weight = new Float64Array(reps.length);
  for (let e = 0; e < n; e++) if (unitOf[e] >= 0) weight[find(unitOf[e])] += p.end[e] - p.start[e];
  const roots = reps.map((_, u) => u).filter(u => find(u) === u && weight[u] > 0);
  if (info) info.units = roots.length;
  const total = roots.reduce((s, u) => s + weight[u], 0);
  if (roots.length < o.pieces) return fail("too few shapes");
  const biggest = Math.max(...roots.map(u => weight[u]));
  if (biggest > (o.maxShare ?? 0.5) * total) return fail("one shape holds most of the geometry");
  // longest first onto the lightest piece
  const k = o.pieces;
  const pieceOf = new Int32Array(reps.length).fill(-1);
  const load = new Array<number>(k).fill(0);
  for (const u of [...roots].sort((a, c) => weight[c] - weight[a] || a - c)) {
    let best = 0;
    for (let q = 1; q < k; q++) if (load[q] < load[best]) best = q;
    pieceOf[u] = best; load[best] += weight[u];
  }
  if (info) info.plan = { pieces: k, weights: load };
  // a representation that owns geometry in some unit gets a placeholder point where it lost items
  const repIndex = new Int32Array(n).fill(-1);
  reps.forEach((e, u) => (repIndex[e] = u));
  const out: Uint8Array[] = [];
  const dec = new TextDecoder("latin1");
  const enc = (s: string) => { const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) & 255; return a; };
  for (let q = 0; q < k; q++) {
    const drop = new Uint8Array(n);
    const work: number[] = [];
    for (let e = 0; e < n; e++) if (unitOf[e] >= 0 && pieceOf[find(unitOf[e])] !== q) { drop[e] = 1; work.push(e); }
    // references to remove from kept entities, by entity
    const removed = new Map<number, number[]>();
    const take = (r: number) => {
      const e = ownerOf[r];
      if (drop[e]) return;
      if (!p.rList[r] && !(isRep(e) && rArg[r] === 1)) { drop[e] = 1; work.push(e); return; }
      let l = removed.get(e);
      if (!l) removed.set(e, (l = []));
      l.push(r);
    };
    while (work.length) {
      const e = work.pop()!;
      for (let x = inCount[e]; x < inCount[e + 1]; x++) take(ins[x]);
      // An entity whose every list item went is dropped as well (a style list, a layer), unless it is a
      // representation, which gets its placeholder.
      if (!work.length) for (const [u, l] of removed) {
        if (drop[u] || isRep(u)) continue;
        if (emptied(p, u, l)) { drop[u] = 1; work.push(u); removed.delete(u); }
      }
    }
    // write the piece
    const parts: Uint8Array[] = [b.subarray(0, p.dataStart), enc("\n")];
    let extra = p.maxId;
    let runStart = -1;
    const flush = (e: number) => { if (runStart >= 0) { parts.push(b.subarray(p.start[runStart], p.end[e - 1])); parts.push(enc("\n")); runStart = -1; } };
    for (let e = 0; e < n; e++) {
      if (drop[e]) { flush(e); continue; }
      const l = removed.get(e);
      if (!l) { if (runStart < 0) runStart = e; continue; }
      flush(e);
      const text = dec.decode(b.subarray(p.start[e], p.end[e]));
      let s = removeRefs(text, l.map(r => p.rAt[r] - p.start[e]));
      const u = repIndex[e];
      if (u >= 0) {
        // the rep keeps a point of its geometry, so its shape is not empty and doesn't change the bounding box
        const unit = find(u);
        const pe = point[u] >= 0 ? point[u] : anyPoint[u] >= 0 ? anyPoint[u] : point[unit] >= 0 ? point[unit] : anyPoint[unit];
        if (pe >= 0) {
          const pt = dec.decode(b.subarray(p.start[pe], p.end[pe])).replace(/^#\d+\s*=/, "");
          const a = ++extra, g = ++extra;
          parts.push(enc(`#${a}=${pt}\n#${g}=GEOMETRIC_SET('',(#${a}));\n`));
          s = addItem(s, g);
        }
      }
      parts.push(enc(s + "\n"));
    }
    flush(n);
    parts.push(b.subarray(p.dataEnd));
    let size = 0;
    for (const x of parts) size += x.length;
    const f = new Uint8Array(size);
    let o2 = 0;
    for (const x of parts) { f.set(x, o2); o2 += x.length; }
    out.push(f);
  }
  return out;
}

/** True when removing the references at `l` leaves a list of `u` with nothing in it. */
function emptied(p: Parsed, u: number, l: number[]) {
  // count refs per top attribute that are in lists, and how many go
  const has = new Map<number, number>();
  for (let r = p.rs[u]; r < p.rs[u + 1]; r++) if (p.rList[r]) has.set(p.rArg[r], (has.get(p.rArg[r]) ?? 0) + 1);
  const gone = new Map<number, number>();
  for (const r of l) gone.set(p.rArg[r], (gone.get(p.rArg[r]) ?? 0) + 1);
  for (const [a, g] of gone) if (g >= (has.get(a) ?? 0)) return true;
  return false;
}

/** The record with the "#n" references at these offsets taken out of their lists (with one comma each). */
export function removeRefs(s: string, at: number[]) {
  at.sort((a, c) => c - a);
  for (const i of at) {
    let j = i + 1;
    while (j < s.length && s.charCodeAt(j) >= 48 && s.charCodeAt(j) <= 57) j++;
    // the comma after (spaces allowed), else the one before
    let a = j;
    while (a < s.length && s.charCodeAt(a) <= 32) a++;
    if (s[a] === ",") { s = s.slice(0, i) + s.slice(a + 1).replace(/^\s+/, ""); continue; }
    let c = i - 1;
    while (c >= 0 && s.charCodeAt(c) <= 32) c--;
    if (s[c] === ",") s = s.slice(0, c) + s.slice(j);
    else s = s.slice(0, i) + s.slice(j);
  }
  return s;
}

/** Adds "#g" at the end of the second attribute (the items list) of a representation record. */
export function addItem(s: string, g: number) {
  // find the items list: the second attribute at depth 1
  let depth = 0, arg = 0;
  for (let i = s.indexOf("("); i < s.length; i++) {
    const c = s[i];
    if (c === "'") { i++; while (i < s.length && !(s[i] === "'" && s[i + 1] !== "'")) i += s[i] === "'" ? 2 : 1; continue; }
    if (c === "(") { depth++; continue; }
    if (c === ",") { if (depth === 1) arg++; continue; }
    if (c === ")") {
      if (depth === 2 && arg === 1) {
        let k = i - 1;
        while (k >= 0 && s.charCodeAt(k) <= 32) k--;
        const sep = s[k] === "(" ? "" : ",";
        return s.slice(0, i) + `${sep}#${g}` + s.slice(i);
      }
      depth--;
    }
  }
  return s;
}

export interface SplitTree { name: string; meshes: number[]; children: SplitTree[] }

/**
 * Joins the trees of the pieces into the tree one read gives: node by node, the meshes of each node come from the
 * piece that has them. Returns the tree with new mesh numbers and, per new mesh, [piece, mesh in that piece];
 * null when the trees differ in shape (the caller reads the whole file instead).
 */
export function joinTrees(trees: SplitTree[]): { tree: SplitTree; from: [number, number][] } | null {
  const from: [number, number][] = [];
  const walk = (ns: SplitTree[]): SplitTree | null => {
    const a = ns[0];
    for (const x of ns) if (x.children.length !== a.children.length || x.name !== a.name) return null;
    const meshes: number[] = [];
    // one piece holds a node's meshes (a shape is in one piece only); a node whose own geometry is in every piece
    // (a product that is both an assembly and a shape) takes the first piece's
    const q = ns.findIndex(x => x.meshes.length > 0);
    if (q >= 0) for (const m of ns[q].meshes) { meshes.push(from.length); from.push([q, m]); }
    const children: SplitTree[] = [];
    for (let c = 0; c < a.children.length; c++) {
      const t = walk(ns.map(x => x.children[c]));
      if (!t) return null;
      children.push(t);
    }
    return { name: a.name, meshes, children };
  };
  const tree = walk(trees);
  return tree ? { tree, from } : null;
}

/**
 * One read lists the meshes of a top-level component (a child of a root assembly), or of a root part, as one node
 * whose meshes are all its solids in order: such a product and everything under it go into one piece, so the order
 * of its meshes stays the order of one read.
 */
function joinMeshNodes(p: Parsed, reps: number[], join: (a: number, c: number) => void): Set<number> {
  const { n, rs, rTo, rArg, rList, type, complex } = p;
  const repIdx = new Map<number, number>();
  reps.forEach((e, u) => repIdx.set(e, u));
  const arg = (e: number, a: number) => { for (let r = rs[e]; r < rs[e + 1]; r++) if (rArg[r] === a && !rList[r]) return rTo[r]; return -1; };
  const pdsOf = new Map<number, number>(); // PDS → PD
  const pdReps = new Map<number, number[]>();
  const kids = new Map<number, number[]>();
  const related = new Set<number>();
  for (let e = 0; e < n; e++) {
    if (complex[e]) continue;
    const ty = type[e];
    if (ty === "PRODUCT_DEFINITION_SHAPE") { const d = arg(e, 2); if (d >= 0) pdsOf.set(e, d); }
    else if (ty === "NEXT_ASSEMBLY_USAGE_OCCURRENCE") {
      const a = arg(e, 3), c = arg(e, 4);
      if (a >= 0 && c >= 0) { (kids.get(a) ?? kids.set(a, []).get(a)!).push(c); related.add(c); }
    } else if (ty === "SHAPE_REPRESENTATION_RELATIONSHIP") {
      const a = repIdx.get(arg(e, 2)), c = repIdx.get(arg(e, 3));
      if (a !== undefined && c !== undefined) join(a, c);
    }
  }
  for (let e = 0; e < n; e++) {
    if (complex[e] || type[e] !== "SHAPE_DEFINITION_REPRESENTATION") continue;
    const pd = pdsOf.get(arg(e, 0)), u = repIdx.get(arg(e, 1));
    if (pd === undefined || u === undefined) continue;
    (pdReps.get(pd) ?? pdReps.set(pd, []).get(pd)!).push(u);
  }
  const subtree = (top: number) => {
    const seen = new Set<number>([top]), st = [top], out: number[] = [];
    while (st.length) {
      const d = st.pop()!;
      out.push(...(pdReps.get(d) ?? []));
      for (const c of kids.get(d) ?? []) if (!seen.has(c)) { seen.add(c); st.push(c); }
    }
    return out;
  };
  const asm = new Set<number>();
  for (const a of kids.keys()) for (const u of pdReps.get(a) ?? []) asm.add(reps[u]);
  const pds = new Set<number>([...pdReps.keys(), ...kids.keys()]);
  for (const r of pds) {
    if (related.has(r)) continue;
    const ks = kids.get(r);
    const tops = ks?.length ? ks : [r];
    for (const t of tops) {
      const us = subtree(t);
      for (let i = 1; i < us.length; i++) join(us[0], us[i]);
    }
  }
  return asm;
}
