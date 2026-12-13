// Manufacturability audit (docs/FRS-ai.md AI3, FR-AI-040/041/043): kernel checks on the shown part's triangles and
// B-rep faces, no model and no key. Pure: the ray caster comes from the caller (dfmCast.ts in the page and in tests).
import type { PartData, FaceInfo } from "../topology";

type V3 = [number, number, number];
export type Process = "fdm" | "sla" | "cnc" | "sheet";
export type Level = "critical" | "warning" | "advice";
export type Kind = "wall" | "corner" | "radius" | "pocket" | "overhang" | "bend";

export interface Limits {
  /** Thinnest wall, mm. */
  wall: number;
  /** Steepest overhang from vertical, degrees. */
  overhang: number;
  /** Tool radius, mm (CNC). */
  tool: number;
  /** Deepest pocket as a multiple of its width (CNC). */
  depth: number;
  /** Smallest inside bend radius as a multiple of the thickness (sheet metal). */
  bend: number;
}

export const PROCESSES: { id: Process; label: string }[] = [
  { id: "fdm", label: "3D printing (FDM)" },
  { id: "sla", label: "3D printing (resin)" },
  { id: "cnc", label: "CNC milling, 3 axes" },
  { id: "sheet", label: "Sheet metal" },
];

/** Usual starting limits; every one can be changed in the panel. */
export const PRESETS: Record<Process, Limits> = {
  fdm: { wall: 0.8, overhang: 45, tool: 3, depth: 4, bend: 1 },
  sla: { wall: 0.6, overhang: 60, tool: 3, depth: 4, bend: 1 },
  cnc: { wall: 1, overhang: 45, tool: 3, depth: 4, bend: 1 },
  sheet: { wall: 0.8, overhang: 45, tool: 3, depth: 4, bend: 1 },
};

/** Which limits a process checks, in the panel's order. */
export const USES: Record<Process, (keyof Limits)[]> = {
  fdm: ["wall", "overhang"],
  sla: ["wall", "overhang"],
  cnc: ["wall", "tool", "depth"],
  sheet: ["bend"],
};

/** Ray from o along d (unit) up to far: distance and triangle index of the first triangle met (either side). */
export type Cast = (o: V3, d: V3, far: number) => { t: number; tri: number } | null;

export interface DfmInput {
  data: PartData;
  process: Process;
  limits: Limits;
  /** Build direction (FDM, SLA) or tool axis (CNC), unit. */
  up: V3;
  cast: Cast;
  /** Sheet metal state: thickness and bends with their inside radius; face names find each bend's faces. */
  sheet?: { T: number; bends: { id: string; r: number }[] } | null;
  names?: string[];
}

export interface Finding {
  kind: Kind;
  level: Level;
  /** The measured value: mm, degrees or (pocket) the depth. */
  value: number;
  limit: number;
  /** Pocket width, mm. */
  width?: number;
  faces: number[];
  at: V3;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const DEG = Math.PI / 180;
/** Edges and axes count as along the tool within this angle. */
const ALONG = Math.cos(5 * DEG);

class Mesh {
  readonly n: number;
  readonly faceOf: Int32Array;
  constructor(readonly d: PartData) {
    this.n = d.index.length / 3;
    this.faceOf = new Int32Array(this.n).fill(-1);
    for (const f of d.faces) for (let k = 0; k < f.triCount; k++) this.faceOf[f.triStart + k] = f.id;
  }
  v(i: number): V3 { const p = this.d.positions; return [p[3 * i], p[3 * i + 1], p[3 * i + 2]]; }
  tri(t: number): [V3, V3, V3] { const I = this.d.index; return [this.v(I[3 * t]), this.v(I[3 * t + 1]), this.v(I[3 * t + 2])]; }
  /** Outward normal (by winding) and area. */
  normal(t: number): { n: V3; area: number } {
    const [a, b, c] = this.tri(t), x = cross(sub(b, a), sub(c, a)), l = len(x);
    return { n: l ? [x[0] / l, x[1] / l, x[2] / l] : [0, 0, 0], area: l / 2 };
  }
  centroid(t: number): V3 { const [a, b, c] = this.tri(t); return [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]; }
  /** Lowest and highest point of a face along u. */
  span(f: FaceInfo, u: V3): [number, number] {
    let lo = Infinity, hi = -Infinity;
    for (let k = 0; k < f.triCount; k++) for (const p of this.tri(f.triStart + k)) { const h = dot(p, u); if (h < lo) lo = h; if (h > hi) hi = h; }
    return [lo, hi];
  }
  /** Centroid of the face's triangle nearest p. */
  nearTri(f: FaceInfo, p: V3): V3 {
    let best: V3 = f.centroid, bd = Infinity;
    for (let k = 0; k < f.triCount; k++) { const c = this.centroid(f.triStart + k), d = len(sub(c, p)); if (d < bd) { bd = d; best = c; } }
    return best;
  }
}

class Sets {
  p: number[];
  constructor(n: number) { this.p = Array.from({ length: n }, (_, i) => i); }
  find(a: number): number { while (this.p[a] !== a) a = this.p[a] = this.p[this.p[a]]; return a; }
  join(a: number, b: number) { a = this.find(a); b = this.find(b); if (a !== b) this.p[b] = a; }
}

/** Faces sharing an edge with f. */
const neighbours = (d: PartData, f: FaceInfo) => [...new Set(f.edges.map(e => d.edges[e]).filter(Boolean).flatMap(e => e.faces).filter(x => x !== f.id && x >= 0))];

/** Walls thinner than the limit (FR-AI-043). */
function walls(m: Mesh, cast: Cast, lim: number): Finding[] {
  const d = m.d, eps = 1e-3, far = lim + eps;
  const thin = new Map<number, { t: number; at: V3; area: number }>();
  const sets = new Sets(d.faces.length);
  const many = m.n > 200_000;
  for (let t = 0; t < m.n; t++) {
    const f = m.faceOf[t];
    if (f < 0) continue;
    const { n, area } = m.normal(t);
    if (area < 1e-12) continue;
    const g = m.centroid(t), pts: V3[] = many ? [g] : [g, ...m.tri(t).map(v => [(2 * g[0] + v[0]) / 3, (2 * g[1] + v[1]) / 3, (2 * g[2] + v[2]) / 3] as V3)];
    const back: V3 = [-n[0], -n[1], -n[2]];
    for (const s of pts) {
      const hit = cast([s[0] - n[0] * eps, s[1] - n[1] * eps, s[2] - n[2] * eps], back, far);
      if (!hit || hit.tri === t) continue;
      const other = m.normal(hit.tri).n;
      if (dot(other, n) > -0.5) continue;
      const th = hit.t + eps;
      if (th >= lim) continue;
      const cur = thin.get(f), a = area / pts.length;
      if (!cur) thin.set(f, { t: th, at: s, area: a });
      else { cur.area += a; if (th < cur.t) { cur.t = th; cur.at = s; } }
      const g2 = m.faceOf[hit.tri];
      if (g2 >= 0) sets.join(f, g2);
    }
  }
  const groups = new Map<number, Finding>();
  for (const [f, w] of thin) {
    const k = sets.find(f);
    const cur = groups.get(k);
    if (!cur) groups.set(k, { kind: "wall", level: "critical", value: w.t, limit: lim, faces: [f], at: w.at, ...{ area: w.area } } as Finding);
    else { cur.faces.push(f); (cur as Finding & { area: number }).area += w.area; if (w.t < cur.value) { cur.value = w.t; cur.at = w.at; } }
  }
  return [...groups.values()].filter(g => (g as Finding & { area: number }).area >= 0.05).map(g => { delete (g as Partial<{ area: number }>).area; g.faces.sort((a, b) => a - b); return g; });
}

/** Sharp inside corners and too small round ones along the tool axis (CNC). */
function corners(m: Mesh, u: V3, tool: number): Finding[] {
  const d = m.d, out: Finding[] = [];
  for (const e of d.edges) {
    if (e.type !== "line" || e.tangent || e.length < 0.1) continue;
    const dir = e.dir ?? unit(sub(e.end, e.start));
    if (Math.abs(dot(dir, u)) < ALONG) continue;
    const [fa, fb] = e.faces.map(i => d.faces[i]);
    if (!fa || !fb || fa.type !== "plane" || fb.type !== "plane" || !fa.normal || !fb.normal) continue;
    const q = m.nearTri(fb, e.mid);
    if (dot(fa.normal, sub(q, e.mid)) <= 1e-6) continue;
    out.push({ kind: "corner", level: "critical", value: 0, limit: tool, faces: [fa.id, fb.id].sort((a, b) => a - b), at: e.mid });
  }
  // Concave part cylinders along the axis, grouped by axis line and radius (a hole may come as two halves).
  const cyl = d.faces.filter(f => f.type === "cylinder" && f.axis && f.radius != null && Math.abs(dot(unit(f.axis), u)) > ALONG && f.radius < tool - 1e-6);
  const sets = new Sets(cyl.length);
  const onAxis = (f: FaceInfo, p: V3) => { const a = unit(f.axis!), w = sub(p, f.center); const k = dot(w, a); return sub(w, [a[0] * k, a[1] * k, a[2] * k]); };
  for (let i = 0; i < cyl.length; i++) for (let j = i + 1; j < cyl.length; j++)
    if (Math.abs(cyl[i].radius! - cyl[j].radius!) < 1e-4 && len(onAxis(cyl[i], cyl[j].center)) < 1e-3) sets.join(i, j);
  const groups = new Map<number, FaceInfo[]>();
  cyl.forEach((f, i) => { const k = sets.find(i); groups.set(k, [...(groups.get(k) ?? []), f]); });
  for (const fs of groups.values()) {
    const f0 = fs[0], a = unit(f0.axis!);
    const x0 = unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), y0 = cross(a, x0);
    const bins = new Array(24).fill(false);
    let inward = 0, outward = 0;
    for (const f of fs) for (let k = 0; k < f.triCount; k++) {
      const t = f.triStart + k, r = onAxis(f0, m.centroid(t)), n = m.normal(t).n;
      if (dot(n, r) < 0) inward++; else outward++;
      const ang = Math.atan2(dot(r, y0), dot(r, x0));
      bins[Math.min(23, Math.floor((ang + Math.PI) / (2 * Math.PI) * 24))] = true;
    }
    if (inward <= outward || bins.every(Boolean)) continue;
    out.push({ kind: "radius", level: "warning", value: f0.radius!, limit: tool, faces: fs.map(f => f.id).sort((p, q) => p - q), at: f0.center });
  }
  return out;
}

/** Deep narrow pockets (CNC): a floor facing the tool whose neighbours all rise above it. */
function pockets(m: Mesh, u: V3, ratio: number): Finding[] {
  const d = m.d, out: Finding[] = [], eps = 1e-3;
  const spans = d.faces.map(f => m.span(f, u));
  const upFacing = (f: FaceInfo) => f.type === "plane" && !!f.normal && dot(f.normal, u) > ALONG;
  for (const fl of d.faces) {
    if (!upFacing(fl)) continue;
    const h = spans[fl.id][0], nb = neighbours(d, fl);
    if (!nb.length || nb.some(i => spans[i][0] < h - eps || spans[i][1] < h + eps)) continue;
    // The highest point of the walls round it: through walls and rounds, up to the faces facing the tool.
    let top = h;
    const seen = new Set([fl.id]), todo = [...nb];
    while (todo.length) {
      const i = todo.pop()!;
      if (seen.has(i)) continue;
      seen.add(i);
      const f = d.faces[i];
      if (spans[i][0] < h - eps) continue;
      top = Math.max(top, spans[i][1]);
      if (!upFacing(f)) todo.push(...neighbours(d, f));
    }
    const depth = top - h;
    if (depth <= eps) continue;
    // The narrowest extent of the floor over 12 directions in its plane.
    const a = unit(u), x0 = unit(Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0])), y0 = cross(a, x0);
    let width = Infinity;
    for (let k = 0; k < 12; k++) {
      const c = Math.cos(k * 15 * DEG), s = Math.sin(k * 15 * DEG), dir: V3 = [x0[0] * c + y0[0] * s, x0[1] * c + y0[1] * s, x0[2] * c + y0[2] * s];
      let lo = Infinity, hi = -Infinity;
      for (let t = 0; t < fl.triCount; t++) for (const p of m.tri(fl.triStart + t)) { const v = dot(p, dir); if (v < lo) lo = v; if (v > hi) hi = v; }
      width = Math.min(width, hi - lo);
    }
    if (!(width > eps)) continue;
    const r = depth / width;
    const level: Level | null = r > ratio + 1e-9 ? "warning" : r > 0.75 * ratio + 1e-9 ? "advice" : null;
    if (level) out.push({ kind: "pocket", level, value: depth, width, limit: ratio, faces: [fl.id], at: fl.centroid });
  }
  return out;
}

/** Faces facing down more than the limit from vertical (FDM, SLA); the bed is left out. */
function overhangs(m: Mesh, u: V3, lim: number): Finding[] {
  const d = m.d, eps = 1e-3, tol = 0.5;
  let base = Infinity;
  for (let i = 0; i < d.positions.length / 3; i++) base = Math.min(base, dot(m.v(i), u));
  const hit = new Map<number, { a: number; area: number; at: V3 }>();
  for (let t = 0; t < m.n; t++) {
    const f = m.faceOf[t];
    if (f < 0) continue;
    const { n, area } = m.normal(t), down = -dot(n, u);
    if (down <= 0 || area < 1e-12) continue;
    const ang = Math.asin(Math.min(1, down)) / DEG;
    if (ang <= lim + tol) continue;
    if (m.tri(t).every(p => dot(p, u) < base + eps)) continue;
    const cur = hit.get(f);
    if (!cur) hit.set(f, { a: ang, area, at: m.centroid(t) });
    else { cur.area += area; if (ang > cur.a) { cur.a = ang; cur.at = m.centroid(t); } }
  }
  const sets = new Sets(d.faces.length);
  for (const f of hit.keys()) for (const g of neighbours(d, d.faces[f])) if (hit.has(g)) sets.join(f, g);
  const groups = new Map<number, Finding & { area: number }>();
  for (const [f, h] of hit) {
    const k = sets.find(f), cur = groups.get(k);
    if (!cur) groups.set(k, { kind: "overhang", level: "warning", value: h.a, limit: lim, faces: [f], at: h.at, area: h.area });
    else { cur.faces.push(f); cur.area += h.area; if (h.a > cur.value) { cur.value = h.a; cur.at = h.at; } }
  }
  return [...groups.values()].filter(g => g.area >= 0.5).map(({ area: _a, ...g }) => ({ ...g, faces: g.faces.sort((a, b) => a - b) }));
}

/** Bends with an inside radius under k × the thickness (sheet metal). */
function bends(d: PartData, sheet: DfmInput["sheet"], names: string[], k: number): Finding[] {
  if (!sheet) return [];
  const out: Finding[] = [], need = k * sheet.T;
  for (const b of sheet.bends) {
    if (b.r >= need - 1e-9) continue;
    const faces = names.map((n, i) => (n?.startsWith(b.id + ":") ? i : -1)).filter(i => i >= 0 && d.faces[i]);
    const at = faces.length ? d.faces[faces[0]].centroid : ([0, 0, 0] as V3);
    out.push({ kind: "bend", level: "warning", value: b.r, limit: need, faces, at });
  }
  return out;
}

const ORDER: Record<Level, number> = { critical: 0, warning: 1, advice: 2 };

/** Runs the checks of the process (FR-AI-040). */
export function audit(inp: DfmInput): Finding[] {
  const m = new Mesh(inp.data), u = unit(inp.up), L = inp.limits, use = USES[inp.process];
  const out: Finding[] = [];
  if (use.includes("wall")) out.push(...walls(m, inp.cast, L.wall));
  if (use.includes("tool")) out.push(...corners(m, u, L.tool));
  if (use.includes("depth")) out.push(...pockets(m, u, L.depth));
  if (use.includes("overhang")) out.push(...overhangs(m, u, L.overhang));
  if (use.includes("bend")) out.push(...bends(inp.data, inp.sheet, inp.names ?? [], L.bend));
  return out.sort((a, b) => ORDER[a.level] - ORDER[b.level] || a.kind.localeCompare(b.kind) || a.value - b.value);
}

const mm = (v: number) => v.toFixed(2);

/** The card's text as an English key and its values (FR-AI-041). */
export function findingText(f: Finding): { key: string; params: Record<string, string> } {
  switch (f.kind) {
    case "wall": return { key: "Wall {v} mm, at least {l} mm", params: { v: mm(f.value), l: mm(f.limit) } };
    case "corner": return { key: "Sharp inside corner: the tool leaves at least R {l} mm", params: { l: mm(f.limit) } };
    case "radius": return { key: "Corner radius {v} mm, at least {l} mm", params: { v: mm(f.value), l: mm(f.limit) } };
    case "pocket": return { key: "Pocket {d} mm deep, {w} mm wide: {r} × the width, at most {l} ×", params: { d: mm(f.value), w: mm(f.width ?? 0), r: (f.value / (f.width || 1)).toFixed(1), l: f.limit.toFixed(1) } };
    case "overhang": return { key: "Overhang {v}°, at most {l}° from vertical", params: { v: f.value.toFixed(0), l: f.limit.toFixed(0) } };
    case "bend": return { key: "Bend radius {v} mm, at least {l} mm", params: { v: mm(f.value), l: mm(f.limit) } };
  }
}

/** What to ask the model when a finding is to be fixed (FR-AI-041). */
export const FIX_HINT: Record<Kind, string> = {
  wall: "Make this wall at least {l} mm thick",
  corner: "Round this inside corner to at least R {l} mm",
  radius: "Make this corner radius at least {l} mm",
  pocket: "Make this pocket shallower or wider, at most {l} × its width deep",
  overhang: "Change these faces so they need no support (at most {l}° from vertical)",
  bend: "Make this bend radius at least {l} mm",
};
