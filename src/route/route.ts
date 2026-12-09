/**
 * Routes (FRS-mechanisms RT1): pure helpers. A route part = a 3D sketch (the centreline: lines with a sketch fillet of
 * the bend radius at every corner, both ends fixed) + a `route` feature that sweeps the hollow section along it.
 */
import type { Feature, PartDoc, RouteEnd, RouteFeature, Sk3Dim, Sk3Point, Sk3Rel, Sk3Seg, Sketch3dFeature, V3 } from "../model/types";
import { newPart } from "../model/doc";
import { chain3d, fillets3d, solve3d } from "../sketch/sketch3d";
import { sizeRow } from "./sizes";

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Default bend radius as a multiple of the outer diameter: 3 for pipe, 2 for tube. */
export const bendFactor = (kind: "pipe" | "tube" | "cable") => (kind === "pipe" ? 3 : kind === "tube" ? 2 : 6);

/** The route's bend radius (centreline, mm): the size's elbow radius with elbows (1.5 × OD for a typed size), else the typed radius or factor × OD. */
export function bendRadius(f: Pick<RouteFeature, "kind" | "size" | "bend">): number {
  if (f.bend.mode === "elbow") return sizeRow(f.kind, f.size.dn)?.elbow ?? 1.5 * f.size.od;
  return f.bend.r ?? (f.bend.factor ?? bendFactor(f.kind)) * f.size.od;
}

/** The smallest bend radius allowed: the elbow radius of a table pipe size, else one outer diameter. */
export function minRadius(f: Pick<RouteFeature, "kind" | "size">): number {
  return (f.kind === "pipe" ? sizeRow("pipe", f.size.dn)?.elbow : undefined) ?? f.size.od;
}

export interface RouteProblem { code: "E-RTE-RADIUS" | "E-RTE-WALL" | "E-RTE-SIZE"; text: string; params?: Record<string, string | number> }

/** What is wrong with a route's size or radius, or null. Texts are English keys with `{name}` parameters. */
export function routeProblem(f: Pick<RouteFeature, "kind" | "size" | "bend">): RouteProblem | null {
  const { od, wall } = f.size;
  if (!(od > 0)) return { code: "E-RTE-SIZE", text: "The outer diameter must be more than 0." };
  if (!(wall > 0) || wall >= od / 2) return { code: "E-RTE-WALL", text: "The wall must be more than 0 and less than half the outer diameter." };
  const r = bendRadius(f), min = minRadius(f);
  if (r < min - 1e-9) return { code: "E-RTE-RADIUS", text: "The bend radius {r} mm is below the minimum {min} mm for this size.", params: { r: round(r), min: round(min) } };
  return null;
}

const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

/** "Pipe 33.7 × 3.2" / "Tube 15 × 1": the BOM and cut list description (English; the words are translated when shown). */
export const routeDesc = (f: Pick<RouteFeature, "kind" | "size">) => `${f.kind === "pipe" ? "Pipe" : "Tube"} ${round(f.size.od)} × ${round(f.size.wall)}`;

const AXES: V3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const REL = ["alongX", "alongY", "alongZ"] as const;

/** The centreline sketch through `pts`: lines, ends fixed, axis relations on lines along a world axis, a fillet of `r` at each corner. */
export function pathSketch(id: string, name: string, pts: V3[], r: number): Sketch3dFeature {
  const P: Sk3Point[] = pts.map((p, i) => ({ id: `p${i + 1}`, p: [...p] as V3, ...(i === 0 || i === pts.length - 1 ? { fixed: true } : {}) }));
  const segs: Sk3Seg[] = [], rels: Sk3Rel[] = [], dims: Sk3Dim[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    segs.push({ id: `l${i + 1}`, t: "line", pts: [P[i].id, P[i + 1].id] });
    const d = unit(sub(pts[i + 1], pts[i]));
    const k = AXES.findIndex(a => Math.abs(Math.abs(dot(a, d)) - 1) < 1e-9);
    if (k >= 0) rels.push({ id: `r${i + 1}`, t: REL[k], e: [`l${i + 1}`] });
  }
  for (let i = 1; i + 1 < pts.length; i++) dims.push({ id: `f${i}`, t: "fillet", e: [P[i].id], val: { v: r } });
  return { id, type: "sketch3d", name, pts: P, segs, rels, dims };
}

/** The sketch with every corner between two lines rounded with `r` (fillets added where missing). */
export function withRadius(sk: Sketch3dFeature, r: number): Sketch3dFeature {
  const ch = chain3d(sk);
  const dims = sk.dims.map(d => (d.t === "fillet" ? { ...d, val: { v: r } } : d));
  if (!("error" in ch)) {
    let n = 1;
    const have = new Set(dims.filter(d => d.t === "fillet").map(d => d.e[0]));
    const ids = new Set(dims.map(d => d.id));
    for (let i = 0; i + 1 < ch.order.length; i++) {
      const pt = ch.order[i][ch.order[i].length - 1];
      const lines = sk.segs.filter(s => s.t === "line" && (s.pts[0] === pt || s.pts[s.pts.length - 1] === pt));
      if (have.has(pt) || lines.length !== 2) continue;
      while (ids.has(`f${n}`)) n++;
      ids.add(`f${n}`);
      dims.push({ id: `f${n}`, t: "fillet", e: [pt], val: { v: r } });
    }
  }
  return { ...sk, dims };
}

export interface RouteBend { /** Turn of the path, radians. */ angle: number; r: number; /** Arc length. */ len: number; at: V3 }
export interface RouteMetrics {
  /** Centreline length. */
  length: number;
  /** Straight pieces in path order (between bends). */
  straights: number[];
  bends: RouteBend[];
  /** The path's corner points in order, ends included. */
  pts: V3[];
  error?: string;
}

/** Lengths of a route's path: centreline, straight pieces and bends. Lines and fillets only (a spline counts as one straight of its chord). */
export function routeMetrics(sk: Sketch3dFeature): RouteMetrics {
  const none: RouteMetrics = { length: 0, straights: [], bends: [], pts: [] };
  const ch = chain3d(sk);
  if ("error" in ch) return { ...none, error: ch.error };
  const fl = fillets3d(sk);
  if (fl.error) return { ...none, error: fl.error };
  const P = (id: string): V3 => sk.pts.find(p => p.id === id)?.p ?? [0, 0, 0];
  const at = new Map(fl.list.map(x => [x.pt, x]));
  const straights: number[] = [], bends: RouteBend[] = [], pts: V3[] = [];
  ch.order.forEach((ids, i) => {
    const a = ids[0], b = ids[ids.length - 1];
    if (!i) pts.push(P(a));
    pts.push(P(b));
    const fa = at.get(a), fb = at.get(b);
    const cut = (f: typeof fa, id: string) => (f ? len(sub(f.t1, P(id))) : 0);
    straights.push(Math.max(0, len(sub(P(b), P(a))) - cut(fa, a) - cut(fb, b)));
    if (fb && i + 1 < ch.order.length) {
      const u1 = unit(sub(fb.t1, P(b))), u2 = unit(sub(fb.t2, P(b)));
      const angle = Math.PI - Math.acos(Math.max(-1, Math.min(1, dot(u1, u2))));
      bends.push({ angle, r: fb.r, len: fb.r * angle, at: P(b) });
    }
  });
  const length = straights.reduce((s, v) => s + v, 0) + bends.reduce((s, b) => s + b.len, 0);
  return { length, straights, bends, pts };
}

/**
 * An orthogonal path from `a` (leaving along `da`) to `b` (arriving against `db`, the way out of the part there): a
 * straight stub at each end, then up to three legs along the world axes; the fewest corners win, never a turn back.
 */
export function autoPath(a: V3, da: V3, b: V3, db: V3, stub: number): V3[] {
  const a1 = add(a, mul(unit(da), stub)), b1 = add(b, mul(unit(db), stub));
  const d = sub(b1, a1);
  let best: V3[] | null = null, bestScore = Infinity;
  for (const order of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const pts: V3[] = [a, a1];
    let p = a1;
    for (const k of order) { if (Math.abs(d[k]) < 1e-9) continue; p = [...p] as V3; p[k] += d[k]; pts.push(p); }
    if (len(sub(pts[pts.length - 1], b1)) > 1e-9) pts.push(b1);
    pts.push(b);
    const q = tidy(pts);
    let back = 0;
    for (let i = 1; i + 1 < q.length; i++) if (dot(unit(sub(q[i], q[i - 1])), unit(sub(q[i + 1], q[i]))) < -1e-9) back++;
    const score = back * 100 + q.length;
    if (score < bestScore) { bestScore = score; best = q; }
  }
  return best ?? [a, b];
}

/** A polyline without repeated points and without a point in the middle of a straight run. */
export function tidy(pts: V3[]): V3[] {
  const q: V3[] = [];
  for (const p of pts) if (!q.length || len(sub(p, q[q.length - 1])) > 1e-9) q.push(p);
  for (let i = 1; i + 1 < q.length;) {
    if (dot(unit(sub(q[i], q[i - 1])), unit(sub(q[i + 1], q[i]))) > 1 - 1e-12) q.splice(i, 1); else i++;
  }
  return q;
}

export const PATH_ID = "path", ROUTE_ID = "route";

/** A route part: the path sketch and the route feature. */
export function routePart(name: string, f: Omit<RouteFeature, "id" | "type" | "name" | "path">, pts: V3[]): PartDoc {
  const d = newPart(name);
  const feature: RouteFeature = { id: ROUTE_ID, type: "route", name: "Route1", path: PATH_ID, ...f };
  d.features = [pathSketch(PATH_ID, "Path1", pts, bendRadius(feature)), feature] as Feature[];
  return d;
}

/** The route feature and its path sketch in a part, or null when it is not a route part. */
export function routeOf(d: PartDoc | undefined): { f: RouteFeature; sk: Sketch3dFeature } | null {
  const f = d?.features.find(x => x.type === "route") as RouteFeature | undefined;
  const sk = f && d!.features.find(x => x.id === f.path);
  return f && sk?.type === "sketch3d" ? { f, sk } : null;
}

/** The part with its route (and path) replaced. */
export function withRoute(d: PartDoc, f: RouteFeature, sk: Sketch3dFeature): PartDoc {
  return { ...d, features: d.features.map(x => (x.id === f.id ? f : x.id === sk.id ? sk : x)) as Feature[] };
}

/**
 * The path after its ends moved to `ends` (FR-RTE-007): the two fixed end points go there and the sketch solver moves
 * the corners as little as the lines' axis relations allow. Null when nothing moved; `ok` false when it cannot follow.
 */
export function followEnds(sk: Sketch3dFeature, ends: [V3 | null, V3 | null]): { sk: Sketch3dFeature; ok: boolean } | null {
  const ch = chain3d(sk);
  if ("error" in ch) return null;
  const ids = [ch.order[0][0], ch.order[ch.order.length - 1][ch.order[ch.order.length - 1].length - 1]];
  let moved = false;
  const pts = sk.pts.map(p => {
    const k = ids.indexOf(p.id), to = k >= 0 ? ends[k] : null;
    if (!to || len(sub(to, p.p)) < 1e-7) return p;
    moved = true;
    return { ...p, p: [...to] as V3, fixed: true };
  });
  if (!moved) return null;
  const next = { ...sk, pts };
  const r = solve3d(next);
  return { sk: { ...next, pts: pts.map(p => ({ ...p, p: r.pts[p.id] ?? p.p })) }, ok: r.ok };
}

export interface RouteItem { kind: "pipe" | "elbow"; desc: string; /** Cut length of a pipe piece, mm. */ length?: number; /** Elbow angle, degrees. */ angle?: number; qty: number }

/** Cut list of a route: pipe pieces by length and, with elbows, elbows by angle; a bent route is one piece of the developed length. */
export function routeItems(f: RouteFeature, m: RouteMetrics): RouteItem[] {
  const desc = routeDesc(f), out: RouteItem[] = [];
  const push = (it: RouteItem) => {
    const same = out.find(o => o.kind === it.kind && o.desc === it.desc && Math.abs((o.length ?? 0) - (it.length ?? 0)) < 0.05 && Math.abs((o.angle ?? 0) - (it.angle ?? 0)) < 0.05);
    if (same) same.qty += it.qty; else out.push(it);
  };
  if (f.bend.mode === "bent") { if (m.length > 0) push({ kind: "pipe", desc, length: m.length, qty: 1 }); return out; }
  for (const l of m.straights) if (l > 1e-6) push({ kind: "pipe", desc, length: l, qty: 1 });
  for (const b of m.bends) push({ kind: "elbow", desc: `Elbow ${round(f.size.od)} × ${round(f.size.wall)}`, angle: (b.angle * 180) / Math.PI, qty: 1 });
  return out;
}

/** Total pipe length to buy for a route: the developed length when bent, the straight pieces with elbows. */
export const pipeLength = (f: RouteFeature, m: RouteMetrics) => (f.bend.mode === "bent" ? m.length : m.straights.reduce((s, v) => s + v, 0));

/** Cut list as CSV (English, mm and degrees). */
export function routeCsv(name: string, f: RouteFeature, m: RouteMetrics): string {
  const rows = [["Item", "Description", "Length, mm", "Angle, deg", "Qty"]];
  routeItems(f, m).forEach((it, i) => rows.push([String(i + 1), it.desc, it.length != null ? it.length.toFixed(1) : "", it.angle != null ? it.angle.toFixed(1) : "", String(it.qty)]));
  rows.push(["", "Centreline length", m.length.toFixed(1), "", ""], ["", "Bends", "", "", String(m.bends.length)]);
  return [`# ${name}`, ...rows.map(r => r.map(c => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(","))].join("\n") + "\n";
}

export type { RouteEnd };
