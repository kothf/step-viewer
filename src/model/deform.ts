/**
 * Deform (FR-FT-106, point slice): the pure displacement field. A point `c` on the body moves `d` along
 * the unit direction `n`; every other point p moves n·d·w(|p − c| / R)·h(p), where w(t) = (1 − t²)³ for
 * t < 1 (C², 1 at the point, 0 with its first two derivatives at R) and h is 1 away from held faces and
 * 0 within `HOLD_FLAT` R of them (a C² step between), so a held face and its rim do not move at all.
 */
import type { V3 } from "./types";

export const HOLD_FLAT = 0.05;
/** Smallest allowed Jacobian along n: below it the map folds the body over itself. */
export const FOLD_MIN = 0.05;

export interface DeformMap {
  c: V3; n: V3; d: number; R: number;
  /** Points sampled on the held faces (x, y, z, …), empty = none. */
  hold: Float64Array;
}

export class DeformError extends Error {
  constructor(public code: string, msg: string) { super(msg); }
}

/** The falloff w(t). */
export const falloff = (t: number) => (t >= 1 ? 0 : (1 - t * t) ** 3);

/** The hold factor from the distance to the nearest held point over R. */
export function holdFactor(q: number): number {
  if (q <= HOLD_FLAT) return 0;
  if (q >= 1) return 1;
  const x = (q - HOLD_FLAT) / (1 - HOLD_FLAT);
  return x * x * x * (10 + x * (-15 + 6 * x));
}

/** The map for a point, a direction (any length), a distance and a radius. */
export function deformMap(c: V3, dir: V3, d: number, R: number, hold: Float64Array = new Float64Array(0)): DeformMap {
  if (!(R > 1e-9)) throw new DeformError("E-DEF-RADIUS", "The radius must be more than 0.");
  const l = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(l > 1e-12)) throw new DeformError("E-DEF-DIR", "The direction has no length.");
  const n: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  // The steepest the falloff gets is 1.717·d/R (at t = 1/√5): past that the map folds even without holds.
  if (Math.abs(d) * 1.7172 / R >= 1 - FOLD_MIN) throw new DeformError("E-FT-DEFORMFOLD", "The push is too far for the radius: the body would fold over itself. Make the radius larger or the distance smaller.");
  return { c, n, d, R, hold };
}

/** Squared distance to the nearest held point (Infinity when none). */
function holdDist(m: DeformMap, p: V3): number {
  const h = m.hold;
  let best = Infinity;
  for (let i = 0; i < h.length; i += 3) {
    const x = h[i] - p[0], y = h[i + 1] - p[1], z = h[i + 2] - p[2];
    const s = x * x + y * y + z * z;
    if (s < best) best = s;
  }
  return best;
}

/** How far along n a point moves. */
export function deformAmount(m: DeformMap, p: V3): number {
  const x = p[0] - m.c[0], y = p[1] - m.c[1], z = p[2] - m.c[2];
  const t = Math.sqrt(x * x + y * y + z * z) / m.R;
  if (t >= 1) return 0;
  let w = m.d * falloff(t);
  if (m.hold.length) w *= holdFactor(Math.sqrt(holdDist(m, p)) / m.R);
  return w;
}

/** Where a point goes. */
export function deformPoint(m: DeformMap, p: V3): V3 {
  const a = deformAmount(m, p);
  return a === 0 ? p : [p[0] + a * m.n[0], p[1] + a * m.n[1], p[2] + a * m.n[2]];
}

/** The map's Jacobian determinant at p (= 1 + ∂amount/∂n): at or below FOLD_MIN the body folds there. */
export function deformJacobian(m: DeformMap, p: V3): number {
  const e = 1e-4 * m.R;
  const at = (k: number) => deformAmount(m, [p[0] + k * m.n[0], p[1] + k * m.n[1], p[2] + k * m.n[2]]);
  return 1 + (at(e) - at(-e)) / (2 * e);
}

/** Does a box (min, max) reach into the deformed ball? */
export function deformTouches(m: DeformMap, lo: V3, hi: V3): boolean {
  let s = 0;
  for (let i = 0; i < 3; i++) { const q = Math.max(lo[i] - m.c[i], 0, m.c[i] - hi[i]); s += q * q; }
  return s < m.R * m.R;
}

// ---------- curve to curve (10b) ----------

/** Points along a polyline at equal arc length, n + 1 of them (ends kept). */
export function resample(pts: V3[], n: number): V3[] {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const tot = L[L.length - 1];
  if (!(tot > 1e-12)) throw new DeformError("E-DEF-CURVE", "A curve has no length.");
  const out: V3[] = [];
  let j = 1;
  for (let k = 0; k <= n; k++) {
    const s = (tot * k) / n;
    while (j < pts.length - 1 && L[j] < s) j++;
    const a = pts[j - 1], b = pts[j], seg = L[j] - L[j - 1];
    const t = seg > 0 ? Math.min(1, Math.max(0, (s - L[j - 1]) / seg)) : 0;
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
  }
  return out;
}

export interface CurveMap {
  /** The initial curve at equal arc length (x, y, z, …) and each point's move to the target. */
  P: Float64Array; D: Float64Array; R: number;
  hold: Float64Array;
  /** Box of the initial curve grown by R. */
  lo: V3; hi: V3;
}

/** Samples per curve. */
export const CURVE_SAMPLES = 400;

/**
 * Curve to curve: the initial curve (points in order) goes onto the target curve, matched by share of
 * length; the target is turned round when its ends lie nearer the other way, and once more when `flip`.
 */
export function curveMap(from: V3[], to: V3[], R: number, flip = false, hold: Float64Array = new Float64Array(0)): CurveMap {
  if (!(R > 1e-9)) throw new DeformError("E-DEF-RADIUS", "The radius must be more than 0.");
  const P = resample(from, CURVE_SAMPLES);
  let T = resample(to, CURVE_SAMPLES);
  const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const n = P.length - 1;
  const same = d(P[0], T[0]) + d(P[n], T[n]), back = d(P[0], T[n]) + d(P[n], T[0]);
  if (back < same !== flip) T = T.slice().reverse();
  const Pf = new Float64Array(3 * P.length), Df = new Float64Array(3 * P.length);
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  let big = 0;
  P.forEach((p, i) => {
    for (let k = 0; k < 3; k++) {
      Pf[3 * i + k] = p[k]; Df[3 * i + k] = T[i][k] - p[k];
      lo[k] = Math.min(lo[k], p[k] - R); hi[k] = Math.max(hi[k], p[k] + R);
    }
    big = Math.max(big, d(p, T[i]));
  });
  if (big * 1.7172 / R >= 1 - FOLD_MIN) throw new DeformError("E-FT-DEFORMFOLD", "The curves are too far apart for the radius: the body would fold over itself. Make the radius larger.");
  return { P: Pf, D: Df, R, hold, lo, hi };
}

/** The move of a point under a curve map. */
export function curveMove(m: CurveMap, p: V3): V3 {
  const P = m.P, n = P.length / 3 - 1, R2 = m.R * m.R;
  let best = Infinity, bi = -1, bt = 0;
  for (let i = 0; i < n; i++) {
    const ax = P[3 * i], ay = P[3 * i + 1], az = P[3 * i + 2];
    const ux = P[3 * i + 3] - ax, uy = P[3 * i + 4] - ay, uz = P[3 * i + 5] - az;
    const wx = p[0] - ax, wy = p[1] - ay, wz = p[2] - az;
    const uu = ux * ux + uy * uy + uz * uz;
    let t = uu > 0 ? (wx * ux + wy * uy + wz * uz) / uu : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const x = wx - t * ux, y = wy - t * uy, z = wz - t * uz;
    const s = x * x + y * y + z * z;
    if (s < best) { best = s; bi = i; bt = t; }
  }
  if (best >= R2) return [0, 0, 0];
  let w = falloff(Math.sqrt(best) / m.R);
  if (m.hold.length) w *= holdFactor(Math.sqrt(holdDistOf(m.hold, p)) / m.R);
  const D = m.D, i = 3 * bi;
  return [0, 1, 2].map(k => w * (D[i + k] + (D[i + 3 + k] - D[i + k]) * bt)) as V3;
}

/** Where a point goes under a curve map. */
export function curvePoint(m: CurveMap, p: V3): V3 {
  if (p[0] < m.lo[0] || p[1] < m.lo[1] || p[2] < m.lo[2] || p[0] > m.hi[0] || p[1] > m.hi[1] || p[2] > m.hi[2]) return p;
  const v = curveMove(m, p);
  return [p[0] + v[0], p[1] + v[1], p[2] + v[2]];
}

function holdDistOf(h: Float64Array, p: V3): number {
  let best = Infinity;
  for (let i = 0; i < h.length; i += 3) {
    const x = h[i] - p[0], y = h[i + 1] - p[1], z = h[i + 2] - p[2];
    const s = x * x + y * y + z * z;
    if (s < best) best = s;
  }
  return best;
}

/** Jacobian determinant of any point map at p (central differences, step e). */
export function mapJacobian(f: (p: V3) => V3, p: V3, e: number): number {
  const col = (k: number) => {
    const a: V3 = [p[0], p[1], p[2]], b: V3 = [p[0], p[1], p[2]];
    a[k] += e; b[k] -= e;
    const fa = f(a), fb = f(b);
    return [(fa[0] - fb[0]) / (2 * e), (fa[1] - fb[1]) / (2 * e), (fa[2] - fb[2]) / (2 * e)];
  };
  const [a, b, c] = [col(0), col(1), col(2)];
  return a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

/** Does a box reach the curve map's region? */
export function curveTouches(m: CurveMap, lo: V3, hi: V3): boolean {
  for (let k = 0; k < 3; k++) if (hi[k] < m.lo[k] || lo[k] > m.hi[k]) return false;
  const P = m.P, R2 = m.R * m.R;
  for (let i = 0; i < P.length; i += 3) {
    let s = 0;
    for (let k = 0; k < 3; k++) { const q = Math.max(lo[k] - P[i + k], 0, P[i + k] - hi[k]); s += q * q; }
    if (s < R2) return true;
  }
  return false;
}

// ---------- surface push (10b) ----------

/**
 * Surface push: a tool body (already grown by the clearance) is pressed into the body along n. In a frame
 * (x, y, n) the tool is a height field: at each grid node (u, v) it spans s ∈ [e0, e1] along n. A point
 * inside that span moves to e1 (the tool's far side); everything else stays.
 */
export interface PushMap {
  o: V3; x: V3; y: V3; n: V3;
  u0: number; v0: number; h: number; N: number;
  /** Per node (row-major, N + 1 squared): near and far side along n, NaN where the tool is not. */
  e0: Float64Array; e1: Float64Array;
  lo: V3; hi: V3;
}

/** Grid nodes across the tool. */
export const PUSH_GRID = 320;

/** The push map from the tool's triangles (pos = x, y, z per vertex; idx = 3 per triangle). */
export function pushMap(pos: ArrayLike<number>, idx: ArrayLike<number>, dir: V3, N = PUSH_GRID): PushMap {
  const l = Math.hypot(dir[0], dir[1], dir[2]);
  if (!(l > 1e-12)) throw new DeformError("E-DEF-DIR", "The direction has no length.");
  const n: V3 = [dir[0] / l, dir[1] / l, dir[2] / l];
  const a: V3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let x: V3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  const xl = Math.hypot(...x); x = [x[0] / xl, x[1] / xl, x[2] / xl];
  const y: V3 = [n[1] * x[2] - n[2] * x[1], n[2] * x[0] - n[0] * x[2], n[0] * x[1] - n[1] * x[0]];
  const nv = pos.length / 3;
  const U = new Float64Array(nv), V = new Float64Array(nv), S = new Float64Array(nv);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < nv; i++) {
    const p = [pos[3 * i], pos[3 * i + 1], pos[3 * i + 2]];
    U[i] = p[0] * x[0] + p[1] * x[1] + p[2] * x[2];
    V[i] = p[0] * y[0] + p[1] * y[1] + p[2] * y[2];
    S[i] = p[0] * n[0] + p[1] * n[1] + p[2] * n[2];
    u0 = Math.min(u0, U[i]); u1 = Math.max(u1, U[i]); v0 = Math.min(v0, V[i]); v1 = Math.max(v1, V[i]);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  }
  if (!nv) throw new DeformError("E-DEF-TOOL", "The tool body has no faces.");
  const h = Math.max(u1 - u0, v1 - v0) / N;
  const M = N + 1, e0 = new Float64Array(M * M).fill(NaN), e1 = new Float64Array(M * M).fill(NaN);
  for (let t = 0; t < idx.length; t += 3) {
    const A = idx[t], B = idx[t + 1], C = idx[t + 2];
    const ax = U[A], ay = V[A], bx = U[B], by = V[B], cx = U[C], cy = V[C];
    const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (Math.abs(den) < 1e-18) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - u0) / h)), i1 = Math.min(N, Math.floor((Math.max(ax, bx, cx) - u0) / h));
    const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy) - v0) / h)), j1 = Math.min(N, Math.floor((Math.max(ay, by, cy) - v0) / h));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const pu = u0 + i * h, pv = v0 + j * h;
      const w1 = ((by - cy) * (pu - cx) + (cx - bx) * (pv - cy)) / den;
      const w2 = ((cy - ay) * (pu - cx) + (ax - cx) * (pv - cy)) / den;
      const w3 = 1 - w1 - w2, eps = -1e-9;
      if (w1 < eps || w2 < eps || w3 < eps) continue;
      const s = w1 * S[A] + w2 * S[B] + w3 * S[C], k = j * M + i;
      if (!(e0[k] <= s)) e0[k] = s;
      if (!(e1[k] >= s)) e1[k] = s;
    }
  }
  return { o: [0, 0, 0], x, y, n, u0, v0, h, N, e0, e1, lo, hi };
}

/** The tool's span along n at (u, v): bilinear between the four nodes, null outside the tool. */
export function pushSpan(m: PushMap, u: number, v: number): [number, number] | null {
  const fi = (u - m.u0) / m.h, fj = (v - m.v0) / m.h;
  if (fi < 0 || fj < 0 || fi > m.N || fj > m.N) return null;
  const i = Math.min(m.N - 1, Math.floor(fi)), j = Math.min(m.N - 1, Math.floor(fj));
  const a = fi - i, b = fj - j, M = m.N + 1;
  let s0 = 0, s1 = 0, w = 0;
  for (const [di, dj, wt] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]] as const) {
    const k = (j + dj) * M + i + di;
    if (Number.isNaN(m.e0[k])) continue;
    s0 += wt * m.e0[k]; s1 += wt * m.e1[k]; w += wt;
  }
  // A cell the tool only partly covers: inside only past half of it (the rim, where the span is thin).
  if (w < 0.5) return null;
  return [s0 / w, s1 / w];
}

/** Where a point goes under a push. */
export function pushPoint(m: PushMap, p: V3): V3 {
  if (p[0] < m.lo[0] || p[1] < m.lo[1] || p[2] < m.lo[2] || p[0] > m.hi[0] || p[1] > m.hi[1] || p[2] > m.hi[2]) return p;
  const u = p[0] * m.x[0] + p[1] * m.x[1] + p[2] * m.x[2], v = p[0] * m.y[0] + p[1] * m.y[1] + p[2] * m.y[2];
  const sp = pushSpan(m, u, v);
  if (!sp) return p;
  const s = p[0] * m.n[0] + p[1] * m.n[1] + p[2] * m.n[2];
  if (s <= sp[0] || s >= sp[1]) return p;
  const k = sp[1] - s;
  return [p[0] + k * m.n[0], p[1] + k * m.n[1], p[2] + k * m.n[2]];
}

/** True when a point lies in the tool's near half (pushing it would pull it through the tool). */
export function pushTooDeep(m: PushMap, p: V3): boolean {
  if (p[0] < m.lo[0] || p[1] < m.lo[1] || p[2] < m.lo[2] || p[0] > m.hi[0] || p[1] > m.hi[1] || p[2] > m.hi[2]) return false;
  const u = p[0] * m.x[0] + p[1] * m.x[1] + p[2] * m.x[2], v = p[0] * m.y[0] + p[1] * m.y[1] + p[2] * m.y[2];
  const sp = pushSpan(m, u, v);
  if (!sp) return false;
  const s = p[0] * m.n[0] + p[1] * m.n[1] + p[2] * m.n[2];
  return s > sp[0] && s < sp[1] && s - sp[0] < sp[1] - s - 1e-9 * (1 + Math.abs(s));
}
