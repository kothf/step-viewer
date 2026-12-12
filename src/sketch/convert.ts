/**
 * Convert Entities (FR-SK-035) helpers, pure: model edges grouped into the loops of a face (outer loop first),
 * projected sketch geometry as a polyline for the preview, and a curve of another sketch as a model edge in 3D.
 */
import type { EdgeRef, Frame, SkEnt, SketchFeature, V2, V3 } from "../model/types";
import type { ExtGeo, ModelEdge } from "./external";
import { bezPts } from "./spline";
import { entBezier } from "./conic";
import { ellOf, ellParam, ellPts, ellSweep } from "./ellipse";
import { circleEdge, lineEdge } from "./silhouette";

/** One thing picked for Convert Entities: an edge, a face (its loops, outer first), a chain or a curve of another sketch. */
export interface ConvItem {
  key: string;
  kind: "edge" | "face" | "chain" | "sketch";
  /** What the list shows: "Edge", "Face", "Chain of 4 edges", "Sketch2: line"… (already in the UI language). */
  label: string;
  /** Loops of edges with their references; a face's outer loop comes first. */
  loops: { ed: ModelEdge; ref: EdgeRef | null }[][];
}

/** What `edgeLoops` reads of an edge (model edges and context component edges both have it). */
export type EdgeLike = { start: V3; end: V3; mid: V3; closed: boolean; center?: V3; radius?: number; pts?: ArrayLike<number> };

const d3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * The edges of a face joined end to end into loops; the outer loop (the one whose box is largest) first.
 * An edge whose ends meet no other edge is a loop of its own. `tol` = how near two ends must be (mm).
 */
export function edgeLoops<T extends EdgeLike>(edges: T[], tol?: number): T[][] {
  if (!edges.length) return [];
  let size = 0;
  for (const e of edges) size = Math.max(size, d3(e.start, e.end), (e.radius ?? 0) * 2);
  const eps = tol ?? Math.max(1e-6, 1e-5 * size);
  const parent = edges.map((_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i];
    if (a.closed) continue;
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (b.closed) continue;
      if (d3(a.start, b.start) < eps || d3(a.start, b.end) < eps || d3(a.end, b.start) < eps || d3(a.end, b.end) < eps) parent[find(i)] = find(j);
    }
  }
  const groups = new Map<number, T[]>();
  edges.forEach((e, i) => { const k = find(i); if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(e); });
  const extent = (g: T[]) => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    const take = (p: number[]) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } };
    for (const e of g) {
      take(e.start); take(e.end); take(e.mid);
      if (e.center && e.radius) for (let k = 0; k < 3; k++) { const C = e.center, R = e.radius; take(C.map((c, m) => c + (m === k ? R : 0))); take(C.map((c, m) => c - (m === k ? R : 0))); }
      const P = e.pts;
      if (P) for (let k = 0; k + 2 < P.length; k += 3) take([P[k], P[k + 1], P[k + 2]]);
    }
    return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  };
  return [...groups.values()].sort((a, b) => extent(b) - extent(a));
}

/** The loop of `edges` that holds `edge` (same object), or null. */
export function loopOf<T extends EdgeLike>(edges: T[], edge: T): T[] | null {
  return edgeLoops(edges).find(l => l.includes(edge)) ?? null;
}

/** Points along projected geometry, for drawing it. */
export function extPoly(g: ExtGeo): V2[] {
  const arc = (c: V2, r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => [c[0] + r * Math.cos(a0 + ((a1 - a0) * i) / n), c[1] + r * Math.sin(a0 + ((a1 - a0) * i) / n)] as V2);
  if (g.t === "line") return [g.a, g.b];
  if (g.t === "circle") return arc(g.c, g.r, 0, Math.PI * 2, 72);
  if (g.t === "arc") {
    const a0 = Math.atan2(g.a[1] - g.c[1], g.a[0] - g.c[0]);
    let a1 = Math.atan2(g.b[1] - g.c[1], g.b[0] - g.c[0]);
    while (a1 <= a0) a1 += Math.PI * 2;
    return arc(g.c, Math.hypot(g.a[0] - g.c[0], g.a[1] - g.c[1]), a0, a1, 48);
  }
  return g.closed ? [...g.pts, g.pts[0]] : g.pts.slice();
}

/** A sketch curve as a model edge in 3D (where the sketch's frame puts it); null for points, text and missing curves. */
export function sketchEntEdge(sk: SketchFeature, id: string, f: Frame): ModelEdge | null {
  const e = sk.ents.find(x => x.id === id);
  const pt = (pid: string): V2 | null => { const p = sk.ents.find(x => x.id === pid); return p?.t === "point" ? [p.x, p.y] : null; };
  const W = (q: V2): V3 => [0, 1, 2].map(k => f.o[k] + f.x[k] * q[0] + f.y[k] * q[1]) as V3;
  if (!e) return null;
  const poly = (P: V2[], closed: boolean): ModelEdge | null => {
    if (P.length < 2) return null;
    const pts = P.flatMap(q => W(q));
    return { type: "curve", start: W(P[0]), end: W(P[P.length - 1]), mid: W(P[Math.floor(P.length / 2)]), closed, pts };
  };
  if (e.t === "line") { const a = pt(e.a), b = pt(e.b); return a && b ? lineEdge(W(a), W(b)) : null; }
  if (e.t === "circle") { const c = pt(e.c); return c ? circleEdge(W(c), f.n, e.r) : null; }
  if (e.t === "arc") {
    const c = pt(e.c), a = pt(e.a), b = pt(e.b);
    if (!c || !a || !b) return null;
    const r = Math.hypot(a[0] - c[0], a[1] - c[1]), a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
    let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
    while (a1 <= a0) a1 += Math.PI * 2;
    const at = (s: number): V2 => [c[0] + r * Math.cos(s), c[1] + r * Math.sin(s)];
    const pts: number[] = [];
    for (let k = 0; k <= 64; k++) pts.push(...W(at(a0 + ((a1 - a0) * k) / 64)));
    return { type: "arc", start: W(a), end: W(at(a1)), mid: W(at((a0 + a1) / 2)), closed: false, center: W(c), axis: f.n.slice() as V3, radius: r, pts };
  }
  if (e.t === "spline") {
    const ok = e.pts.every(p => pt(p));
    if (!ok) return null;
    return poly(bezPts(entBezier(e, p => pt(p)!), 16), !!e.closed);
  }
  if (e.t === "ellipse") {
    const c = pt(e.c), a = pt(e.a), b = pt(e.b);
    if (!c || !a || !b) return null;
    const E = ellOf(c, a, b);
    if (e.p0 && e.p1) {
      const p0 = pt(e.p0), p1 = pt(e.p1);
      if (!p0 || !p1) return null;
      const t0 = ellParam(E, p0);
      return poly(ellPts(E, t0, ellSweep(t0, ellParam(E, p1)), 64), false);
    }
    return poly(ellPts(E).slice(0, -1), true);
  }
  return null;
}

/** What kind of sketch curve an id names, for the list ("line", "arc"…); "" when it is no curve. */
export function sketchEntKind(e: SkEnt | undefined): string {
  return !e || e.t === "point" || e.t === "text" ? "" : e.t;
}

/**
 * The edges a set of picks converts, each once: a face gives all its loops, or only the outer one when
 * `inner` is off; the same edge picked twice (a face and one of its edges, two faces sharing it) counts once.
 */
export function pickedEdges(items: ConvItem[], inner: boolean): { ed: ModelEdge; ref: EdgeRef | null }[] {
  const out: { ed: ModelEdge; ref: EdgeRef | null }[] = [];
  const seen = new Set<string>();
  const keyOf = (x: { ed: ModelEdge; ref: EdgeRef | null }) => {
    const r = x.ref;
    if (r?.sk) return `sk:${r.sk.sketch}:${r.sk.ent}`;
    const m = x.ed.mid, s = x.ed.start;
    return `${x.ed.type}|${m.map(v => Math.round(v * 1e5)).join(",")}|${s.map(v => Math.round(v * 1e5)).join(",")}`;
  };
  for (const it of items) {
    const loops = it.kind === "face" && !inner ? it.loops.slice(0, 1) : it.loops;
    for (const l of loops) for (const x of l) {
      const k = keyOf(x);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(x);
    }
  }
  return out;
}
