// Paths for the path mate (FR-MMT-004): a chain of model edges turned into one smooth curve in part
// coordinates. The edges' display polylines go through a centripetal Catmull-Rom spline sampled 16 times
// per span, so the point follows the true edge far closer than the chords do (a helix drawn every 5° stays
// within about 1e-4 of its radius). Queries take world points and the curve's placement.
import { applyDir, applyPoint, invert } from "./math";
import type { Tf } from "./types";
import type { V3 } from "../model/types";

export interface PathCurve {
  /** Dense points x, y, z in part coordinates. */
  pts: Float64Array;
  /** Arc length from the start at each point (mm). */
  s: Float64Array;
  closed: boolean;
  /** Total length (mm). */
  length: number;
}

export const SPAN_SAMPLES = 16;

/** Joins polylines end to end (each may be reversed), in the given order. Null when they do not chain. */
export function chainPolylines(lines: V3[][], tol: number): { pts: V3[]; closed: boolean } | null {
  if (!lines.length) return null;
  const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  let out = lines[0].slice();
  if (lines.length > 1) {
    const nx = lines[1], end = out[out.length - 1], st = out[0];
    const near = (p: V3) => Math.min(d(p, nx[0]), d(p, nx[nx.length - 1]));
    if (near(st) < near(end)) out.reverse();
  }
  for (let i = 1; i < lines.length; i++) {
    const l = lines[i], end = out[out.length - 1];
    if (d(end, l[0]) <= tol) out = out.concat(l.slice(1));
    else if (d(end, l[l.length - 1]) <= tol) out = out.concat(l.slice(0, -1).reverse());
    else return null;
  }
  const closed = out.length > 3 && d(out[0], out[out.length - 1]) <= tol;
  if (closed) out.pop();
  return { pts: out, closed };
}

/** Centripetal Catmull-Rom through the points, sampled densely, with arc lengths. */
export function makePath(pts0: V3[], closed: boolean): PathCurve {
  // Drop repeated points: they make zero spans.
  const pts: V3[] = [];
  for (const p of pts0) { const q = pts[pts.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-9) pts.push(p); }
  const n = pts.length;
  const get = (i: number): V3 => {
    if (closed) return pts[((i % n) + n) % n];
    if (i < 0) return [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1], 2 * pts[0][2] - pts[1][2]];
    if (i >= n) return [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1], 2 * pts[n - 1][2] - pts[n - 2][2]];
    return pts[i];
  };
  const spans = closed ? n : n - 1;
  const out: number[] = [];
  if (n < 2) { out.push(...(pts[0] ?? [0, 0, 0])); }
  for (let i = 0; i < spans && n >= 2; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const dt = (a: V3, b: V3) => Math.max(1e-12, Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])));
    const t1 = dt(p0, p1), t2 = t1 + dt(p1, p2), t3 = t2 + dt(p2, p3);
    for (let k = 0; k < SPAN_SAMPLES; k++) {
      const t = t1 + ((t2 - t1) * k) / SPAN_SAMPLES;
      const q: V3 = [0, 0, 0];
      for (let c = 0; c < 3; c++) {
        const a1 = ((t1 - t) * p0[c] + t * p1[c]) / t1;
        const a2 = ((t2 - t) * p1[c] + (t - t1) * p2[c]) / (t2 - t1);
        const a3 = ((t3 - t) * p2[c] + (t - t2) * p3[c]) / (t3 - t2);
        const b1 = ((t2 - t) * a1 + t * a2) / t2;
        const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
        q[c] = ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
      }
      out.push(q[0], q[1], q[2]);
    }
  }
  if (n >= 2) { const last = closed ? pts[0] : pts[n - 1]; out.push(last[0], last[1], last[2]); }
  const P = new Float64Array(out), m = P.length / 3, s = new Float64Array(m);
  for (let i = 1; i < m; i++) s[i] = s[i - 1] + Math.hypot(P[3 * i] - P[3 * i - 3], P[3 * i + 1] - P[3 * i - 2], P[3 * i + 2] - P[3 * i - 1]);
  return { pts: P, s, closed, length: s[m - 1] };
}

/** The curve's point and unit tangent at arc length s (part coordinates); closed curves wrap, open ones clamp. */
export function pathAt(c: PathCurve, s0: number): { p: V3; t: V3 } {
  const L = c.length, m = c.s.length;
  const s = c.closed && L > 0 ? s0 - L * Math.floor(s0 / L) : Math.min(L, Math.max(0, s0));
  // Binary search for the span.
  let lo = 0, hi = m - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c.s[mid] <= s) lo = mid; else hi = mid; }
  const ds = c.s[hi] - c.s[lo] || 1, u = (s - c.s[lo]) / ds, P = c.pts;
  const p: V3 = [P[3 * lo] + (P[3 * hi] - P[3 * lo]) * u, P[3 * lo + 1] + (P[3 * hi + 1] - P[3 * lo + 1]) * u, P[3 * lo + 2] + (P[3 * hi + 2] - P[3 * lo + 2]) * u];
  return { p, t: tangentAt(c, lo, hi, u) };
}

/** Unit tangent at share u of the dense span lo..hi: the central-difference tangents at its two ends blended. */
function tangentAt(c: PathCurve, lo: number, hi: number, u = 0.5): V3 {
  const a = nodeTangent(c, lo), b = nodeTangent(c, hi);
  const v: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}
function nodeTangent(c: PathCurve, i: number): V3 {
  const P = c.pts, m = c.s.length;
  let a = i - 1, b = i + 1;
  if (c.closed) { a = (a + m - 1) % (m - 1); b = b % (m - 1); if (i === m - 1) { a = m - 2; b = 1; } }
  else { a = Math.max(0, a); b = Math.min(m - 1, b); }
  const v: V3 = [P[3 * b] - P[3 * a], P[3 * b + 1] - P[3 * a + 1], P[3 * b + 2] - P[3 * a + 2]];
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** The nearest point of the curve to a point (part coordinates): arc length, point and tangent. */
export function pathNearest(c: PathCurve, q: V3): { s: number; p: V3; t: V3 } {
  const P = c.pts, m = c.s.length;
  let best = Infinity, bs = 0, bp: V3 = [P[0], P[1], P[2]], bi = 0, bu = 0;
  for (let i = 0; i + 1 < m; i++) {
    const ax = P[3 * i], ay = P[3 * i + 1], az = P[3 * i + 2];
    const ex = P[3 * i + 3] - ax, ey = P[3 * i + 4] - ay, ez = P[3 * i + 5] - az;
    const ll = ex * ex + ey * ey + ez * ez;
    let u = ll > 0 ? ((q[0] - ax) * ex + (q[1] - ay) * ey + (q[2] - az) * ez) / ll : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    const x = ax + ex * u, y = ay + ey * u, z = az + ez * u;
    const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2;
    if (d < best) { best = d; bs = c.s[i] + (c.s[i + 1] - c.s[i]) * u; bp = [x, y, z]; bi = i; bu = u; }
  }
  return { s: bs, p: bp, t: m > 1 ? tangentAt(c, bi, bi + 1, bu) : [0, 0, 1] };
}

/** World versions through the curve's placement. */
export function pathNearestWorld(c: PathCurve, t: Tf, q: V3) {
  const r = pathNearest(c, applyPoint(invert(t), q));
  return { s: r.s, p: applyPoint(t, r.p), t: applyDir(t, r.t) };
}
export function pathAtWorld(c: PathCurve, t: Tf, s: number) {
  const r = pathAt(c, s);
  return { p: applyPoint(t, r.p), t: applyDir(t, r.t) };
}

/** The arc length a path mate asks for: Distance (mm) or Percent (0..100) from the start, or from the end when flipped. */
export function pathTarget(c: PathCurve, mode: "dist" | "pct", value: number, flip?: boolean): number {
  const s = mode === "pct" ? (c.length * value) / 100 : value;
  return flip ? c.length - s : s;
}
