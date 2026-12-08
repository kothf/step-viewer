/**
 * Fully define sketch (FR-SK-045, a CAD app's Fully Define Sketch) as a pure function, shared by the sketch editor
 * and by feature recognition (FR-FT-102), which gives the sketches it makes dimensions the way other CAD apps' feature recognition does.
 */
import type { SkDim, SkEnt, SketchFeature, SkRel, V2 } from "../model/types";
import { ORIGIN, measureDim, solve, tryAdd } from "./solver";
import { uid } from "../model/doc";
import { clearSpot, labelHits, sketchPolys } from "./labelSpot";

/** The point ids an entity uses. */
export function refPts(e: SkEnt): string[] {
  if (e.t === "point") return [];
  if (e.t === "line") return [e.a, e.b];
  if (e.t === "circle") return [e.c];
  if (e.t === "arc") return [e.c, e.a, e.b];
  if (e.t === "spline") return e.pts.slice();
  if (e.t === "text") return [e.p];
  return [e.c, e.a, e.b, ...(e.p0 ? [e.p0] : []), ...(e.p1 ? [e.p1] : [])];
}

/** The first unused dimension name D1, D2, … */
export function nextDimName(sk: SketchFeature): string {
  const used = new Set(sk.dims.map(d => d.name));
  let n = 1;
  while (used.has(`D${n}`)) n++;
  return `D${n}`;
}

/**
 * Adds horizontal/vertical relations to lines within 1° of the axes, diameters of circles and radii of arcs, then
 * horizontal and vertical dimensions from the origin to each point (centres first, then curve points, then free
 * points; nearest the origin first in each), keeping only items that remove freedom, until nothing is free.
 * With `sizes` (feature recognition, as feature recognition in other CAD apps dimensions a sketch) the lengths of horizontal and vertical
 * lines come before the origin dimensions, longest first, so a rectangle gets its width and height and one corner's
 * place instead of four distances from the origin.
 * Labels go close to the geometry and off it: origin distances in short rows just outside the sketch's box, on the
 * side of the box nearer each point (shorter ones nearer the sketch), sizes beside their curve, each moved out of
 * the way of curves and other labels. `label` = half sizes of a label in sketch units (the editor passes them from
 * the zoom), else a few per cent of the sketch's size.
 * The sketch passed in is left alone; `added` = how many items the returned copy has more.
 */
export function fullyDefineSketch(sk0: SketchFeature, opts: { sizes?: boolean; label?: V2 } = {}): { sketch: SketchFeature; added: number } {
  const start = solve(sk0);
  if (start.status !== "ok" || start.dof === 0) return { sketch: sk0, added: 0 };
  let sk = sk0, dof = start.dof, added = 0;
  const take = (item: { rel?: SkRel; dim?: SkDim }) => {
    if (dof === 0) return;
    const r = tryAdd(sk, item);
    if (!r.ok || r.redundant || r.result.dof >= dof) return;
    sk = r.sketch; dof = r.result.dof; added++;
  };
  const P = (id: string): V2 => { if (id === ORIGIN) return [0, 0]; const e = sk.ents.find(x => x.id === id); return e?.t === "point" ? [e.x, e.y] : [0, 0]; };
  const tol = Math.sin(Math.PI / 180);
  for (const e of sk0.ents) {
    if (e.t !== "line" || e.cons) continue;
    if (sk.rels.some(r => (r.t === "horizontal" || r.t === "vertical") && r.e.length === 1 && r.e[0] === e.id)) continue;
    const a = P(e.a), b = P(e.b), L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-9) continue;
    if (Math.abs(b[1] - a[1]) / L < tol) take({ rel: { id: uid("r"), t: "horizontal", e: [e.id] } });
    else if (Math.abs(b[0] - a[0]) / L < tol) take({ rel: { id: uid("r"), t: "vertical", e: [e.id] } });
  }
  // Box of the sketch, to set the new dimensions out beside it.
  const pts = sk.ents.filter((x): x is SkEnt & { t: "point" } => x.t === "point");
  const xs = [0, ...pts.map(q => q.x)], ys = [0, ...pts.map(q => q.y)];
  const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
  const size = Math.max(x1 - x0, y1 - y0, 1);
  const half: V2 = opts.label ?? [size * 0.035, size * 0.012];
  const gap = Math.max(half[1] * 4, size * 0.02);
  const polys = sketchPolys(sk0);
  // Labels already in the sketch count as taken places.
  const boxes: { c: V2; h: V2 }[] = sk0.dims.filter(d => d.pos).map(d => ({ c: d.pos as V2, h: half }));
  /** A label place clear of curves and labels placed so far, looking along `dir` from `pos`. */
  const spot = (pos: V2, dir: V2): V2 => { const c = clearSpot(polys, boxes, pos, dir, half, half[1] * 2.5); boxes.push({ c, h: half }); return c; };
  const dim = (t: SkDim["t"], e: string[], pos: V2): string | undefined => {
    const d: SkDim = { id: uid("d"), name: "", t, e, val: { v: 0 }, pos };
    d.val.v = measureDim(sk, d);
    if (!isFinite(d.val.v)) return;
    // A point level with (or plumb over) the origin to round-off gets a horizontal (vertical) relation, not a
    // 0.0000004 mm dimension that shows as 0 and cannot be typed to 0 (exam #86), as a CAD app does.
    if (d.val.v < 1e-5 * size) {
      if (t === "hdistance" || t === "vdistance") take({ rel: { id: uid("r"), t: t === "hdistance" ? "vertical" : "horizontal", e: [e[0], e[1]] } });
      return;
    }
    d.name = nextDimName(sk);
    const n = added;
    take({ dim: d });
    return added > n ? d.id : undefined;
  };
  for (const e of sk0.ents) {
    if (e.cons || (e.t !== "circle" && e.t !== "arc")) continue;
    if (sk.dims.some(d => (d.t === "radius" || d.t === "diameter") && d.e[0] === e.id)) continue;
    const c = P(e.c), r = e.t === "circle" ? e.r : Math.hypot(P(e.a)[0] - c[0], P(e.a)[1] - c[1]);
    // Just outside the rim at 45°, moved further out when a curve or label is there.
    const k = r + half[0] * 1.2;
    dim(e.t === "circle" ? "diameter" : "radius", [e.id], spot([c[0] + k * Math.SQRT1_2, c[1] + k * Math.SQRT1_2], [1, 1]));
  }
  if (opts.sizes) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const hv = new Set(sk.rels.filter(r => (r.t === "horizontal" || r.t === "vertical") && r.e.length === 1).map(r => r.e[0]));
    const lines = sk0.ents.filter((e): e is SkEnt & { t: "line" } => e.t === "line" && !e.cons && hv.has(e.id))
      .map(e => { const a = P(e.a), b = P(e.b); return { e, a, b, L: Math.hypot(b[0] - a[0], b[1] - a[1]) }; })
      .sort((p, q) => q.L - p.L);
    for (const { e, a, b, L } of lines) {
      if (dof === 0) break;
      if (sk.dims.some(d => d.t === "distance" && d.e.length === 1 && d.e[0] === e.id)) continue;
      // Text beside the line's middle, on the side away from the middle of the sketch.
      const m: V2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      let n: V2 = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      if (n[0] * (m[0] - cx) + n[1] * (m[1] - cy) < 0) n = [-n[0], -n[1]];
      dim("distance", [e.id], spot([m[0] + n[0] * gap, m[1] + n[1] * gap], n));
    }
  }
  // Defining points first, as a CAD app does: arc and circle centres and the ends of construction lines
  // (a slot's centreline), then other curve points, then free points; nearest the origin first in each.
  const centres = new Set(sk.ents.flatMap(x => (x.t === "circle" || x.t === "arc") ? [x.c] : x.t === "line" && x.cons ? [x.a, x.b] : []));
  const onCurve = new Set(sk.ents.filter(x => x.t !== "point" && !x.cons).flatMap(x => refPts(x)));
  const rank = (id: string) => (centres.has(id) ? 0 : onCurve.has(id) ? 1 : 2);
  const order = pts.map(q => ({ q, k: rank(q.id), d: Math.hypot(q.x, q.y) })).sort((a, b) => a.k - b.k || a.d - b.d);
  const madeH: { d: string; q: SkEnt & { t: "point" } }[] = [], madeV: typeof madeH = [];
  for (const { q } of order) {
    if (dof === 0) break;
    // Only a dimension counts: a point level with the origin gets a relation instead, which has no label.
    const h = dim("hdistance", [ORIGIN, q.id], [q.x / 2, y0 - gap]);
    if (h) madeH.push({ d: h, q });
    const v = dim("vdistance", [ORIGIN, q.id], [x0 - gap, q.y / 2]);
    if (v) madeV.push({ d: v, q });
  }
  // Rows: a point in the upper half of the box is dimensioned above it, else below (left/right likewise), the
  // shortest dimension in the row nearest the sketch, so extension lines stay short and do not cross.
  const midX = (x0 + x1) / 2, midY = (y0 + y1) / 2, row = half[1] * 2.6, col = half[0] * 2.3;
  const place = (made: typeof madeH, horiz: boolean) => {
    // Across = the point's place across the row (y for horizontal distances), along = what is measured.
    const across = (m: (typeof made)[0]) => (horiz ? m.q.y - midY : m.q.x - midX), along = (m: (typeof made)[0]) => (horiz ? m.q.x : m.q.y);
    const reach = horiz ? y1 - y0 : x1 - x0;
    const up: typeof made = [], down: typeof made = [];
    // Clearly on one side first; points near the middle go to whichever side has fewer rows so far.
    const rows = (list: typeof made) => Math.max(list.filter(m => along(m) > 0).length, list.filter(m => along(m) < 0).length);
    const sorted = [...made].sort((a, b) => Math.abs(across(b)) - Math.abs(across(a)));
    for (const m of sorted) {
      if (Math.abs(across(m)) > 0.1 * reach) (across(m) > 0 ? up : down).push(m);
      else {
        const u = rows([...up, m]) - rows(up), d = rows([...down, m]) - rows(down);
        (u < d || (u === d && rows(up) <= rows(down)) ? up : down).push(m);
      }
    }
    for (const [side, list] of [[1, up], [-1, down]] as const) {
      // A distance to the right of the origin and one to the left share a row: their lines do not overlap.
      const slot = new Map<string, number>(), next = [0, 0];
      list.sort((a, b) => Math.abs(along(a)) - Math.abs(along(b)));
      for (const m of list) { const k = along(m) >= 0 ? 0 : 1; slot.set(m.d, next[k]++); }
      list.forEach(m => {
        const i = slot.get(m.d)!;
        const dm = sk.dims.find(d => d.id === m.d)!;
        // Its row first, the text slid along the dimension line when a label is there, then the rows further out.
        const at = (k: number, f: number): V2 => {
          const out = gap + (horiz ? row : col) * k, t = along(m) * f;
          return horiz ? [t, side > 0 ? y1 + out : y0 - out] : [side > 0 ? x1 + out : x0 - out, t];
        };
        let pos: V2 | null = null;
        for (let k = i; k < i + 6 && !pos; k++) for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) {
          const c = at(k, f);
          if (!labelHits(polys, boxes, c, half)) { pos = c; break; }
        }
        dm.pos = pos ?? at(i, 0.5);
        boxes.push({ c: dm.pos, h: half });
      });
    }
  };
  if (madeH.length || madeV.length) {
    sk = { ...sk, dims: sk.dims.map(d => ({ ...d })) };
    place(madeH, true);
    place(madeV, false);
  }
  return { sketch: sk, added };
}
