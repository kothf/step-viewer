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
