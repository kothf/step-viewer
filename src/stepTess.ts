/**
 * Tessellated STEP (AP242 TESSELLATED_SOLID / TESSELLATED_SHELL of TRIANGULATED_FACE and COMPLEX_TRIANGULATED_FACE).
 * OpenCASCADE 7.6, which occt-import-js and the native reader are built on, reads only B-rep geometry, so a file that
 * holds its shape as facets (the NIST FTC 08 "-tg" file, lightweight exports) opened empty. This reads those facets
 * into meshes in occt-import-js's result format: one mesh per tessellated solid or shell, placed through the
 * representation relationships as OpenCASCADE places B-rep parts, in millimetres, with the file's names and colours.
 * Supplemental geometry (CONSTRUCTIVE_GEOMETRY_REPRESENTATION) and PMI (tessellated curve sets) are left out.
 */

type Arg = number | string | Ref | Enum | null | Arg[];
interface Ref { r: number }
interface Enum { e: string }
interface Ent { type: string; args: Arg[]; /** complex entity: every part's name and arguments */ parts?: { type: string; args: Arg[] }[] }

export interface TessMesh {
  name: string;
  color: number[] | null;
  attributes: { position: { array: number[] }; normal?: { array: number[] } };
  index: { array: number[] };
  brep_faces: { first: number; last: number; color: number[] | null }[];
}
export interface TessResult {
  success: boolean;
  root: { name: string; meshes: number[]; children: TessResult["root"][] };
  meshes: TessMesh[];
}

const isRef = (a: Arg): a is Ref => !!a && typeof a === "object" && !Array.isArray(a) && "r" in a;
const isEnum = (a: Arg): a is Enum => !!a && typeof a === "object" && !Array.isArray(a) && "e" in a;

/** Parses the arguments of one entity: "(...)" starting at s[i] === "(". Returns the list and the index after ")". */
function parseArgs(s: string, i: number): [Arg[], number] {
  const out: Arg[] = [];
  i++;
  while (i < s.length) {
    const c = s[i];
    if (c === ")") return [out, i + 1];
    if (c === "," || c === " " || c === "\n" || c === "\r" || c === "\t") { i++; continue; }
    if (c === "(") { const [a, j] = parseArgs(s, i); out.push(a); i = j; continue; }
    if (c === "'") {
      let j = i + 1, v = "";
      for (;;) {
        const k = s.indexOf("'", j);
        if (k < 0) { j = s.length; break; }
        v += s.slice(j, k);
        if (s[k + 1] === "'") { v += "'"; j = k + 2; continue; }
        j = k + 1;
        break;
      }
      out.push(v); i = j; continue;
    }
    if (c === "#") { let j = i + 1; while (j < s.length && s[j] >= "0" && s[j] <= "9") j++; out.push({ r: +s.slice(i + 1, j) }); i = j; continue; }
    if (c === ".") { const k = s.indexOf(".", i + 1); out.push({ e: s.slice(i + 1, k) }); i = k + 1; continue; }
    if (c === "$" || c === "*") { out.push(null); i++; continue; }
    if ((c >= "A" && c <= "Z") || c === "_") {
      // a typed value, e.g. POSITIVE_LENGTH_MEASURE(2.E-2): keep the inner value
      let j = i; while (j < s.length && /[A-Z0-9_]/.test(s[j])) j++;
      while (s[j] === " ") j++;
      if (s[j] === "(") { const [a, k] = parseArgs(s, j); out.push(a.length === 1 ? a[0] : a); i = k; } else { out.push({ e: s.slice(i, j) }); i = j; }
      continue;
    }
    let j = i; while (j < s.length && !",) \n\r\t".includes(s[j])) j++;
    out.push(Number(s.slice(i, j))); i = j;
  }
  return [out, i];
}

/** The DATA section's entities by id. */
function entities(text: string): Map<number, Ent> {
  const map = new Map<number, Ent>();
  const d = text.indexOf("DATA;");
  if (d < 0) return map;
  const re = /#(\d+)\s*=\s*/g;
  re.lastIndex = d;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const id = +m[1];
    let i = re.lastIndex;
    if (text[i] === "(") {
      // complex entity: (A(...)B(...)...)
      const parts: { type: string; args: Arg[] }[] = [];
      i++;
      while (i < text.length && text[i] !== ")") {
        while (" \n\r\t".includes(text[i])) i++;
        if (text[i] === ")") break;
        let j = i; while (j < text.length && /[A-Z0-9_]/.test(text[j])) j++;
        const type = text.slice(i, j);
        while (" \n\r\t".includes(text[j])) j++;
        const [args, k] = parseArgs(text, j);
        parts.push({ type, args });
        i = k;
      }
      map.set(id, { type: parts.map(p => p.type).join(" "), args: [], parts });
      re.lastIndex = i + 1;
    } else {
      let j = i; while (j < text.length && /[A-Z0-9_]/.test(text[j])) j++;
      const type = text.slice(i, j);
      while (" \n\r\t".includes(text[j])) j++;
      if (text[j] !== "(") continue;
      const [args, k] = parseArgs(text, j);
      map.set(id, { type, args });
      re.lastIndex = k;
    }
  }
  return map;
}

type M4 = number[]; // 4 × 4 column-major
const ident = (): M4 => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a: M4, b: M4): M4 => {
  const o = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return o;
};
/** Inverse of a rigid placement (rotation + translation). */
const invRigid = (m: M4): M4 => {
  const o = ident();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[c * 4 + r] = m[r * 4 + c];
  for (let r = 0; r < 3; r++) o[12 + r] = -(o[r] * m[12] + o[4 + r] * m[13] + o[8 + r] * m[14]);
  return o;
};
const norm = (v: number[]) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/**
 * Reads a STEP file's tessellated geometry. Null when it has none (then the file truly has no shape this app reads).
 */
export function readTessellated(bytes: Uint8Array): TessResult | null {
  const text = new TextDecoder("latin1").decode(bytes);
  if (!/TRIANGULATED_FACE/.test(text)) return null;
  const E = entities(text);
  const get = (a: Arg) => (isRef(a) ? E.get(a.r) : undefined);
  const refs = (a: Arg): number[] => (Array.isArray(a) ? a.filter(isRef).map(x => x.r) : []);
  const num = (a: Arg) => (typeof a === "number" ? a : 0);

  // length unit of a representation context: the factor to millimetres
  const unitOf = (ctxId: number): number => {
    const c = E.get(ctxId);
    const g = c?.parts?.find(p => p.type === "GLOBAL_UNIT_ASSIGNED_CONTEXT");
    for (const u of refs(g?.args[0] ?? null)) {
      const e = E.get(u);
      if (!e?.parts?.some(p => p.type === "LENGTH_UNIT")) continue;
      const si = e.parts.find(p => p.type === "SI_UNIT");
      if (si) {
        const pre = isEnum(si.args[0]) ? si.args[0].e : null;
        return pre === "MILLI" ? 1 : pre === "CENTI" ? 10 : pre === "MICRO" ? 1e-3 : pre === "KILO" ? 1e6 : pre === "DECI" ? 100 : 1000;
      }
      const conv = e.parts.find(p => p.type === "CONVERSION_BASED_UNIT");
      if (conv) {
        const name = String(conv.args[0]).toUpperCase();
        if (name.startsWith("INCH")) return 25.4;
        if (name.startsWith("FOOT")) return 304.8;
        const mw = get(conv.args[1]);
        const f = Array.isArray(mw?.args[1]) ? num((mw!.args[1] as Arg[])[0]) : num(mw?.args[1] ?? null);
        const base = get(mw?.args[2] ?? null);
        const si2 = base?.parts?.find(p => p.type === "SI_UNIT");
        const bf = si2 && isEnum(si2.args[0]) && si2.args[0].e === "MILLI" ? 1 : 1000;
        if (f) return f * bf;
      }
    }
    return 1;
  };

  // colours of styled items: the first COLOUR_RGB reachable from the style
  const colourOf = new Map<number, number[]>();
  const firstRgb = (start: Arg, depth = 0): number[] | null => {
    if (depth > 8) return null;
    const out: number[] | null = null;
    const walk = (a: Arg): number[] | null => {
      if (Array.isArray(a)) { for (const x of a) { const c = walk(x); if (c) return c; } return null; }
      if (!isRef(a)) return null;
      const e = E.get(a.r);
      if (!e) return null;
      if (e.type === "COLOUR_RGB") return [num(e.args[1]), num(e.args[2]), num(e.args[3])];
      if (e.type === "DRAUGHTING_PRE_DEFINED_COLOUR") return null;
      return firstRgb(e.args, depth + 1);
    };
    return walk(start) ?? out;
  };
  for (const [, e] of E) if (e.type === "STYLED_ITEM" || e.type === "OVER_RIDING_STYLED_ITEM") {
    const item = e.args[2];
    if (isRef(item) && !colourOf.has(item.r)) { const c = firstRgb(e.args[1]); if (c) colourOf.set(item.r, c); }
  }

  // supplemental geometry stays out
  const constructive = new Set<number>();
  for (const [, e] of E) if (e.type === "CONSTRUCTIVE_GEOMETRY_REPRESENTATION") for (const r of refs(e.args[1])) constructive.add(r);

  // the representations that hold tessellated solids and shells, and which items they hold
  const bodies = new Map<number, { rep: number; item: number }>();
  const holders = [...E].filter(([, e]) => e.type === "TESSELLATED_SHAPE_REPRESENTATION");
  const pool = holders.length ? holders : [...E].filter(([, e]) => /SHAPE_REPRESENTATION$/.test(e.type) && e.type !== "CONSTRUCTIVE_GEOMETRY_REPRESENTATION");
  for (const [id, e] of pool) for (const r of refs(e.args[1])) {
    const it = E.get(r);
    if (!it || constructive.has(r) || bodies.has(r)) continue;
    if (it.type === "TESSELLATED_SOLID" || it.type === "TESSELLATED_SHELL") bodies.set(r, { rep: id, item: r });
  }
  if (!bodies.size) return null;

  // placements: representations joined by a relationship without transformation share a frame; one with an
  // ITEM_DEFINED_TRANSFORMATION places rep_1 in rep_2 (as OpenCASCADE reads assemblies)
  const parent = new Map<number, number>();
  const find = (x: number): number => { let r = x; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!; return r; };
  const union = (a: number, b: number) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  const ups: { child: number; up: number; t: M4 }[] = [];
  const placement = (a: Arg): M4 => {
    const e = get(a);
    if (!e || e.type !== "AXIS2_PLACEMENT_3D") return ident();
    const p = get(e.args[1]), z = get(e.args[2]), x = get(e.args[3]);
    const P = Array.isArray(p?.args[1]) ? (p!.args[1] as number[]) : [0, 0, 0];
    const Z = norm(Array.isArray(z?.args[1]) ? (z!.args[1] as number[]) : [0, 0, 1]);
    let X = Array.isArray(x?.args[1]) ? (x!.args[1] as number[]) : Math.abs(Z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const d = X[0] * Z[0] + X[1] * Z[1] + X[2] * Z[2];
    X = norm([X[0] - d * Z[0], X[1] - d * Z[1], X[2] - d * Z[2]]);
    const Y = cross(Z, X);
    return [X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, P[0], P[1], P[2], 1];
  };
  const unitScale = new Map<number, number>();
  const repUnit = (rep: number) => {
    if (!unitScale.has(rep)) { const e = E.get(rep); unitScale.set(rep, isRef(e?.args[2] ?? null) ? unitOf((e!.args[2] as Ref).r) : 1); }
    return unitScale.get(rep)!;
  };
  for (const [, e] of E) {
    const parts = e.parts ?? [{ type: e.type, args: e.args }];
    const rr = parts.find(p => p.type === "REPRESENTATION_RELATIONSHIP" || p.type === "SHAPE_REPRESENTATION_RELATIONSHIP");
    if (!rr || e.type.startsWith("CONSTRUCTIVE")) continue;
    const r1 = rr.args[2], r2 = rr.args[3];
    if (!isRef(r1) || !isRef(r2)) continue;
    const tr = parts.find(p => p.type === "REPRESENTATION_RELATIONSHIP_WITH_TRANSFORMATION");
    const idt = tr ? get(tr.args[0]) : undefined;
    if (idt?.type === "ITEM_DEFINED_TRANSFORMATION") {
      // a point of rep_1 at item_1's frame lands at item_2's frame in rep_2
      const s1 = repUnit(r1.r), s2 = repUnit(r2.r);
      const a = placement(idt.args[2]), b = placement(idt.args[3]);
      for (let k = 12; k < 15; k++) { a[k] *= s1; b[k] *= s2; }
      ups.push({ child: r1.r, up: r2.r, t: mul(b, invRigid(a)) });
    } else if (!tr) union(r1.r, r2.r);
  }
  // every placement of a frame in the world (frames nothing places are the world)
  const worlds = (rep: number, depth = 0): M4[] => {
    if (depth > 32) return [ident()];
    const f = find(rep);
    const mine = ups.filter(u => find(u.child) === f);
    if (!mine.length) return [ident()];
    return mine.flatMap(u => worlds(u.up, depth + 1).map(w => mul(w, u.t)));
  };

  // product names of representations (SHAPE_DEFINITION_REPRESENTATION → product definition → product)
  const nameOf = new Map<number, string>();
  for (const [, e] of E) if (e.type === "SHAPE_DEFINITION_REPRESENTATION") {
    const rep = e.args[1], pds = get(e.args[0]);
    if (!isRef(rep)) continue;
    const pd = get(pds?.args[2] ?? null), pdf = get(pd?.args[2] ?? null), prod = get(pdf?.args[2] ?? null);
    if (prod?.type === "PRODUCT" && typeof prod.args[1] === "string" && prod.args[1]) nameOf.set(find(rep.r), String(prod.args[1]));
  }

  const meshes: TessMesh[] = [];
  const coordCache = new Map<number, number[][]>();
  const coords = (a: Arg): number[][] => {
    if (!isRef(a)) return [];
    if (!coordCache.has(a.r)) { const e = E.get(a.r); coordCache.set(a.r, Array.isArray(e?.args[2]) ? (e!.args[2] as number[][]) : []); }
    return coordCache.get(a.r)!;
  };
  for (const { rep, item } of bodies.values()) {
    const body = E.get(item)!;
    const scale = repUnit(rep);
    const pos: number[] = [], idx: number[] = [], faces: TessMesh["brep_faces"] = [];
    for (const fr of refs(body.args[1])) {
      const f = E.get(fr);
      if (!f || (f.type !== "TRIANGULATED_FACE" && f.type !== "COMPLEX_TRIANGULATED_FACE")) continue;
      const C = coords(f.args[1]);
      const pn = Array.isArray(f.args[5]) ? (f.args[5] as number[]) : [];
      const at = (k: number) => C[(pn.length ? pn[k - 1] : k) - 1];
      const tris: number[][] = [];
      if (f.type === "TRIANGULATED_FACE") for (const t of (f.args[6] as number[][]) ?? []) tris.push(t);
      else {
        for (const s of (f.args[6] as number[][]) ?? []) for (let k = 2; k < s.length; k++) {
          const t = k % 2 === 0 ? [s[k - 2], s[k - 1], s[k]] : [s[k - 1], s[k - 2], s[k]];
          if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(t);
        }
        for (const s of (f.args[7] as number[][]) ?? []) for (let k = 2; k < s.length; k++) {
          const t = [s[0], s[k - 1], s[k]];
          if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) tris.push(t);
        }
      }
      if (!tris.length) continue;
      const first = idx.length / 3, local = new Map<number, number>();
      for (const t of tris) for (const k of t) {
        let v = local.get(k);
        if (v === undefined) {
          const p = at(k);
          if (!p) continue;
          v = pos.length / 3; local.set(k, v);
          pos.push(p[0] * scale, p[1] * scale, p[2] * scale);
        }
        idx.push(v);
      }
      idx.length -= idx.length % 3;
      faces.push({ first, last: idx.length / 3 - 1, color: colourOf.get(fr) ?? null });
    }
    if (!idx.length) continue;
    const color = colourOf.get(item) ?? faces.find(f => f.color)?.color ?? null;
    const name = (typeof body.args[0] === "string" && body.args[0].trim()) || nameOf.get(find(rep)) || "Part";
    for (const w of worlds(rep)) {
      const P = new Array<number>(pos.length);
      for (let i = 0; i < pos.length; i += 3) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        P[i] = w[0] * x + w[4] * y + w[8] * z + w[12];
        P[i + 1] = w[1] * x + w[5] * y + w[9] * z + w[13];
        P[i + 2] = w[2] * x + w[6] * y + w[10] * z + w[14];
      }
      meshes.push({ name, color, attributes: { position: { array: P } }, index: { array: idx.slice() }, brep_faces: faces.map(f => ({ ...f })) });
    }
  }
  if (!meshes.length) return null;
  const top = [...nameOf.values()][0] ?? "Assembly";
  return { success: true, root: { name: top, meshes: meshes.map((_, i) => i), children: [] }, meshes };
}
