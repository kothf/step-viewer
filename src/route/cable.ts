/**
 * Cable routes (FRS-mechanisms RT2): pure helpers. A cable route part = a 3D sketch with one spline through the ends
 * and the clips + a `route` feature of kind "cable" that sweeps the bundle's round section along it.
 */
import type { CableRow, Feature, PartDoc, RouteEnd, RouteFeature, Sketch3dFeature, SketchFeature, V3 } from "../model/types";
import { newPart } from "../model/doc";
import { splineBezierN } from "../sketch/spline";
import { PATH_ID, ROUTE_ID } from "./route";

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

// ---------- bundle diameter (FR-RTE-022) ----------

const ratios = new Map<number, number>();

/**
 * Diameter of the smallest circle round `n` equal circles of diameter 1 laid on a hexagonal lattice: the `n` lattice
 * points nearest a lattice point, the middle of a pair or the middle of a triangle, whichever gives the smallest
 * circle. 1 → 1, 2 → 2, 3 → 2.155, 7 → 3, 19 → 5, 37 → 7, 61 → 9.
 */
export function hexRatio(n: number): number {
  n = Math.max(1, Math.floor(n));
  const had = ratios.get(n);
  if (had) return had;
  const m = Math.ceil(Math.sqrt(n)) + 3, h = Math.sqrt(3) / 2;
  let best = Infinity;
  for (const [cx, cy] of [[0, 0], [0.5, 0], [0.5, h / 3]]) {
    const d: number[] = [];
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) d.push(Math.hypot(i + j / 2 - cx, j * h - cy));
    d.sort((a, b) => a - b);
    best = Math.min(best, 2 * d[n - 1] + 1);
  }
  ratios.set(n, best);
  return best;
}

/** Number of cables in the rows. */
export const cableCount = (rows: CableRow[]) => rows.reduce((s, r) => s + Math.max(1, Math.floor(r.qty ?? 1)), 0);

/** True when the rows hold cables of more than one diameter. */
export const mixedCables = (rows: CableRow[]) => rows.some(r => Math.abs(r.od - rows[0].od) > 1e-9);

/**
 * Diameter of the bundle of the cables: equal cables = the hexagonal packing's circle; cables of several diameters =
 * an estimate (the packing of as many cables of their root-mean-square diameter, never less than the two thickest
 * side by side).
 */
export function bundleDiameter(rows: CableRow[]): number {
  const ds: number[] = [];
  for (const r of rows) for (let i = 0; i < Math.max(1, Math.floor(r.qty ?? 1)); i++) ds.push(r.od);
  if (!ds.length) return 0;
  if (ds.length === 1) return ds[0];
  if (!mixedCables(rows)) return hexRatio(ds.length) * ds[0];
  const rms = Math.sqrt(ds.reduce((s, d) => s + d * d, 0) / ds.length);
  const two = [...ds].sort((a, b) => b - a);
  return Math.max(hexRatio(ds.length) * rms, two[0] + two[1]);
}

// ---------- path ----------

/** Default smallest bend radius of a cable as a multiple of its (bundle) diameter. */
export const CABLE_BEND = 6;

export const cableMinBend = (f: Pick<RouteFeature, "size" | "minBend">) => f.minBend ?? CABLE_BEND * f.size.od;

/** A clip the cable runs through: the middle of its opening and its axis. */
export interface Via { at: V3; dir: V3 }

/**
 * The points the cable's spline runs through: each end, a point straight out of it (when it has a way out), and for
 * every clip a point before, at and after its middle along its axis, turned the way the cable travels.
 */
export function cablePoints(a: RouteEnd | Via, b: RouteEnd | Via, vias: Via[], od: number): V3[] {
  const s = Math.max(3 * od, 3);
  const pts: V3[] = [a.at];
  if (len(a.dir) > 1e-9) pts.push(add(a.at, mul(unit(a.dir), s)));
  vias.forEach((v, i) => {
    const prev = i ? vias[i - 1].at : a.at, next = i + 1 < vias.length ? vias[i + 1].at : b.at;
    const z = unit(v.dir), k = dot(z, sub(next, prev)) < 0 ? -s : s;
    pts.push(add(v.at, mul(z, -k)), v.at, add(v.at, mul(z, k)));
  });
  if (len(b.dir) > 1e-9) pts.push(add(b.at, mul(unit(b.dir), s)));
  pts.push(b.at);
  const q: V3[] = [];
  for (const p of pts) if (!q.length || len(sub(p, q[q.length - 1])) > 1e-6) q.push(p);
  return q;
}

/** The path sketch: one spline through `pts`, every point fixed (two points = a line). */
export function cableSketch(id: string, name: string, pts: V3[]): Sketch3dFeature {
  const P = pts.map((p, i) => ({ id: `p${i + 1}`, p: [...p] as V3, fixed: true }));
  return { id, type: "sketch3d", name, pts: P, segs: [pts.length > 2 ? { id: "s1", t: "spline", pts: P.map(p => p.id) } : { id: "l1", t: "line", pts: P.map(p => p.id) }], rels: [], dims: [] };
}

export interface CableMetrics {
  /** Arc length of the path. */
  length: number;
  /** The tightest radius of curvature along the path and where it is (Infinity on a straight path). */
  minR: number; at: V3;
  /** Points along the path for drawing it. */
  pts: V3[];
  /** The points the spline runs through. */
  knots: V3[];
  error?: string;
}

/** Length and tightest bend of a cable path sketch (its first spline or line, as the kernel builds it). */
export function cableMetrics(sk: Sketch3dFeature): CableMetrics {
  const seg = sk.segs[0];
  const knots = (seg?.pts ?? []).map(id => sk.pts.find(p => p.id === id)?.p).filter(Boolean) as V3[];
  const none: CableMetrics = { length: 0, minR: Infinity, at: knots[0] ?? [0, 0, 0], pts: knots, knots };
  if (sk.segs.length !== 1 || knots.length < 2) return { ...none, error: "path" };
  if (seg.t !== "spline" || knots.length === 2) {
    if (seg.t !== "line" && seg.t !== "spline") return { ...none, error: "path" };
    return { ...none, length: len(sub(knots[knots.length - 1], knots[0])), pts: [knots[0], knots[knots.length - 1]] };
  }
  const B = splineBezierN(knots) as V3[];
  const N = 64, pts: V3[] = [B[0]];
  let length = 0, minR = Infinity, at = B[0], last = B[0];
  for (let s = 0; s + 3 < B.length; s += 3) {
    const [p0, p1, p2, p3] = [B[s], B[s + 1], B[s + 2], B[s + 3]];
    for (let i = 1; i <= N; i++) {
      const u = i / N, v = 1 - u;
      const p: V3 = [0, 1, 2].map(j => v * v * v * p0[j] + 3 * v * v * u * p1[j] + 3 * v * u * u * p2[j] + u * u * u * p3[j]) as V3;
      const d1: V3 = [0, 1, 2].map(j => 3 * (v * v * (p1[j] - p0[j]) + 2 * v * u * (p2[j] - p1[j]) + u * u * (p3[j] - p2[j]))) as V3;
      const d2: V3 = [0, 1, 2].map(j => 6 * (v * (p2[j] - 2 * p1[j] + p0[j]) + u * (p3[j] - 2 * p2[j] + p1[j]))) as V3;
      const c = len(cross(d1, d2)), l1 = len(d1);
      if (c > 1e-12 && l1 > 1e-12) { const r = (l1 * l1 * l1) / c; if (r < minR) { minR = r; at = p; } }
      length += len(sub(p, last));
      last = p;
      if (i % 4 === 0) pts.push(p);
    }
  }
  // chords under-read an arc by about (chord / R)² / 24: far below 1e-3 mm at 64 steps per span
  return { length, minR, at, pts, knots };
}

// ---------- lengths (FR-RTE-023) ----------

export interface Allowance { mode: "pct" | "mm"; v: number }

/** Cut length of a cable on a path of `length`: plus a share of it, or plus a length at each end. */
export const cutLength = (length: number, a?: Allowance) => (!a || !(a.v > 0) ? length : a.mode === "pct" ? length * (1 + a.v / 100) : length + 2 * a.v);

export interface CableItem { name: string; od: number; length: number; qty: number }

/** Cut list of a cable route: a row per cable row, each with the path's length plus the allowance. */
export function cableItems(f: Pick<RouteFeature, "cables" | "allow" | "size">, length: number): CableItem[] {
  const rows = f.cables?.length ? f.cables : [{ name: "Cable", od: f.size.od }];
  return rows.map(r => ({ name: r.name, od: r.od, length: cutLength(length, f.allow), qty: Math.max(1, Math.floor(r.qty ?? 1)) }));
}

/** Cut list as CSV (English, mm). */
export function cableCsv(name: string, f: Pick<RouteFeature, "cables" | "allow" | "size">, m: CableMetrics): string {
  const rows = [["Item", "Cable", "Diameter, mm", "Cut length, mm", "Qty"]];
  cableItems(f, m.length).forEach((it, i) => rows.push([String(i + 1), it.name, String(round(it.od)), it.length.toFixed(1), String(it.qty)]));
  rows.push(["", "Path length", "", m.length.toFixed(1), ""], ["", "Bundle diameter", String(round(f.size.od)), "", ""]);
  if (f.allow && f.allow.v > 0) rows.push(["", "Allowance", "", f.allow.mode === "pct" ? `${f.allow.v} %` : `${f.allow.v} mm per end`, ""]);
  return [`# ${name}`, ...rows.map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(","))].join("\n") + "\n";
}

export interface CableProblem { code: "E-RTE-SIZE" | "E-RTE-PATH" | "E-RTE-SELF"; text: string; params?: Record<string, string | number> }

/** What stops a cable route from being made, or null. A bend below the minimum is a warning, not this. */
export function cableProblem(f: Pick<RouteFeature, "size" | "cables">, m: CableMetrics | null): CableProblem | null {
  if ((f.cables ?? []).some(r => !(r.od > 0)) || !(f.size.od > 0)) return { code: "E-RTE-SIZE", text: "Every cable needs a diameter of more than 0." };
  if (m?.error) return { code: "E-RTE-PATH", text: "The cable's path must be one spline or one line." };
  if (m && m.minR < f.size.od / 2 + 1e-6) return { code: "E-RTE-SELF", text: "The path bends tighter than the cable's own radius ({r} mm). Move a clip or an end.", params: { r: round(m.minR) } };
  return null;
}

/** The bend warning (FR-RTE-020): the tightest radius when it is below the cable's minimum, else null. */
export function tightBend(f: Pick<RouteFeature, "size" | "minBend">, m: CableMetrics): { r: number; min: number; at: V3 } | null {
  const min = cableMinBend(f);
  return m.minR < min - 1e-6 ? { r: m.minR, min, at: m.at } : null;
}

/** A cable route part: the spline path and the route feature. */
export function cablePart(name: string, f: Omit<RouteFeature, "id" | "type" | "name" | "path" | "kind" | "bend">, pts: V3[]): PartDoc {
  const d = newPart(name);
  const feature: RouteFeature = { id: ROUTE_ID, type: "route", name: "Route1", path: PATH_ID, kind: "cable", bend: { mode: "bent" }, ...f };
  d.features = [cableSketch(PATH_ID, "Path1", pts), feature] as Feature[];
  return d;
}

/** The path points of a cable route feature as it stands (ends and clips). */
export const routePoints = (f: RouteFeature): V3[] => cablePoints(f.ends[0], f.ends[1], (f.via ?? []).map(v => ({ at: v.at, dir: v.dir })), f.size.od);

// ---------- clips (FR-RTE-021) ----------

export interface ClipSize { /** Opening diameter. */ d: number; /** Half the block's side: the opening's middle above the seat. */ r: number; /** Width along the cable. */ w: number }

/** A clip for a cable or bundle of diameter `d`: the opening 5 % larger (0.1 mm steps), a wall of a quarter of it (2 mm at least). */
export const clipSize = (d: number): ClipSize => clipOfOpening(Math.ceil(d * 1.05 * 10 - 1e-9) / 10);

/** The clip with an opening of `open` mm. */
export function clipOfOpening(open: number): ClipSize {
  const wall = Math.max(2, round(open / 4, 1));
  return { d: open, r: open / 2 + wall, w: Math.max(6, round(open, 1)) };
}

export const clipDocId = (s: ClipSize) => `clip:${s.d}`;
export const isClip = (d: PartDoc | undefined) => !!d?.id.startsWith("clip:");
export const clipOf = (d: PartDoc | undefined): ClipSize | null => (isClip(d) ? clipOfOpening(Number(d!.id.slice(5))) : null);

/**
 * The clip part: a square block with the opening through it. The opening's axis is Z through the origin, the block is
 * centred on the Top plane, and its seat is the face at y = −r.
 */
export function clipPart(s: ClipSize): PartDoc {
  const pd = newPart(`Cable clip ${s.d}`);
  pd.id = clipDocId(s);
  const sk: SketchFeature = { id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, ents: [{ id: "o", t: "point", x: 0, y: 0 }], rels: [{ id: "fo", t: "fix", e: ["o"] }], dims: [] };
  const c = [[-s.r, -s.r], [s.r, -s.r], [s.r, s.r], [-s.r, s.r]];
  c.forEach(([x, y], i) => sk.ents.push({ id: `r${i}`, t: "point", x, y }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.ents.push({ id: "c", t: "circle", c: "o", r: s.d / 2 });
  sk.rels.push(...c.map((_p, i) => ({ id: `f${i}`, t: "fix" as const, e: [`r${i}`] })));
  sk.dims.push({ id: "dc", name: "D1@Sketch1", t: "diameter", e: ["c"], val: { v: s.d } });
  pd.features = [sk, { id: "e1", type: "extrude", name: "Block", sketch: "s1", op: "boss", end: "blind", depth: { v: s.w }, mid: true }] as Feature[];
  pd.props = { ...(pd.props ?? {}), description: `Cable clip, opening ${s.d} mm` };
  return pd;
}

/** A clip's seat on a face: the point on the face, the face's way out and the cable's direction along the face. */
export interface ClipSeat { seat: V3; n: V3; dir: V3 }

/** A direction along the face nearest `want` (a quarter turn about the normal with `turn`). */
export function seatDir(n: V3, want: V3, turn = false): V3 {
  const z = unit(n);
  let d = sub(want, mul(z, dot(want, z)));
  if (len(d) < 1e-6) d = Math.abs(z[0]) < 0.9 ? cross(z, [1, 0, 0]) : cross(z, [0, 1, 0]);
  d = unit(d);
  return turn ? unit(cross(z, d)) : d;
}

/** Where the cable passes a clip of size `s` seated at `c`. */
export const clipCentre = (c: ClipSeat, s: ClipSize): V3 => add(c.seat, mul(unit(c.n), s.r));

/** The clip component's placement (row-major 3 × 4): its Y is the face's way out, its Z the cable's direction. */
export function clipTf(c: ClipSeat, s: ClipSize): number[] {
  const y = unit(c.n), z = unit(sub(c.dir, mul(y, dot(c.dir, y)))), x = cross(y, z), o = clipCentre(c, s);
  return [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2]];
}
