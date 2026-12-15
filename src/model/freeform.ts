/**
 * Freeform (FR-FT-107, slice 10c): a face moved by a grid of control points.
 *
 * The grid spans the face's UV box (n × m points at equal fractions). Each moved point carries a
 * displacement d in part axes; the face moves by D(s, t) = Σ L_i(s) · L_j(t) · d_ij, where L_k are the
 * cardinal cubic splines through the grid fractions (L_k = 1 at point k, 0 at the others). Border points
 * never move, so the face's edges stay where they are (G0). With `g1` the splines also start and end
 * flat, so the face keeps its tangent plane along its edges and stays smooth with its neighbours (G1).
 */

export type V3 = [number, number, number];

export interface FreeMove { i: number; j: number; d: V3 }

export const GRID_MIN = 3;
export const GRID_MAX = 9;
export const GRID_DEFAULT = 5;

/** Second derivatives of the cubic spline through y at knots 0, h, 2h … (natural or flat ends). */
function secondDerivs(y: number[], h: number, g1: boolean): number[] {
  const n = y.length;
  // Tridiagonal system a M_{k-1} + b M_k + c M_{k+1} = r.
  const a = new Array(n).fill(0), b = new Array(n).fill(0), c = new Array(n).fill(0), r = new Array(n).fill(0);
  for (let k = 1; k < n - 1; k++) { a[k] = 1; b[k] = 4; c[k] = 1; r[k] = (6 / (h * h)) * (y[k - 1] - 2 * y[k] + y[k + 1]); }
  if (g1) {
    b[0] = 2; c[0] = 1; r[0] = (6 / h) * ((y[1] - y[0]) / h);
    a[n - 1] = 1; b[n - 1] = 2; r[n - 1] = (6 / h) * (-(y[n - 1] - y[n - 2]) / h);
  } else {
    b[0] = 1; b[n - 1] = 1;
  }
  // Thomas algorithm.
  for (let k = 1; k < n; k++) {
    const w = a[k] / b[k - 1];
    b[k] -= w * c[k - 1];
    r[k] -= w * r[k - 1];
  }
  const M = new Array(n).fill(0);
  M[n - 1] = r[n - 1] / b[n - 1];
  for (let k = n - 2; k >= 0; k--) M[k] = (r[k] - c[k] * M[k + 1]) / b[k];
  return M;
}

/** The cardinal splines of an n-point grid: `at(s)` gives L_0(s) … L_{n−1}(s) for s in [0, 1]. */
export interface Cardinal { n: number; at(s: number): number[]; slope(s: number): number[] }

export function cardinal(n: number, g1: boolean): Cardinal {
  const h = 1 / (n - 1);
  const Ms = Array.from({ length: n }, (_x, i) => secondDerivs(Array.from({ length: n }, (_y, k) => (k === i ? 1 : 0)), h, g1));
  const seg = (s: number) => {
    const x = Math.min(1, Math.max(0, s));
    const k = Math.min(n - 2, Math.floor(x / h));
    const A = ((k + 1) * h - x) / h, B = (x - k * h) / h;
    return { k, A, B };
  };
  return {
    n,
    at(s) {
      const { k, A, B } = seg(s);
      return Ms.map((M, i) => {
        const y0 = k === i ? 1 : 0, y1 = k + 1 === i ? 1 : 0;
        return A * y0 + B * y1 + ((A * A * A - A) * M[k] + (B * B * B - B) * M[k + 1]) * (h * h) / 6;
      });
    },
    slope(s) {
      const { k, A, B } = seg(s);
      return Ms.map((M, i) => {
        const y0 = k === i ? 1 : 0, y1 = k + 1 === i ? 1 : 0;
        return (y1 - y0) / h - ((3 * A * A - 1) / 6) * h * M[k] + ((3 * B * B - 1) / 6) * h * M[k + 1];
      });
    },
  };
}

/** The displacement field of a freeform: D(s, t) in part axes. */
export interface FreeField { du: Cardinal; dv: Cardinal; moves: FreeMove[]; at(s: number, t: number): V3 }

export function freeField(nu: number, nv: number, moves: FreeMove[], g1: boolean): FreeField {
  const du = cardinal(nu, g1), dv = cardinal(nv, g1);
  const live = moves.filter(m => inner(m, nu, nv) && (m.d[0] || m.d[1] || m.d[2]));
  return {
    du, dv, moves: live,
    at(s, t) {
      if (!live.length) return [0, 0, 0];
      const Lu = du.at(s), Lv = dv.at(t);
      const out: V3 = [0, 0, 0];
      for (const m of live) {
        const w = Lu[m.i] * Lv[m.j];
        out[0] += w * m.d[0]; out[1] += w * m.d[1]; out[2] += w * m.d[2];
      }
      return out;
    },
  };
}

/** A grid point that may move (not on the border). */
export const inner = (m: { i: number; j: number }, nu: number, nv: number) => m.i > 0 && m.j > 0 && m.i < nu - 1 && m.j < nv - 1;

/** Grid fraction of point k of n. */
export const fraction = (k: number, n: number) => k / (n - 1);

/** Grid size from the feature, clamped. */
export function gridOf(grid?: [number, number]): [number, number] {
  const c = (x: number | undefined) => Math.min(GRID_MAX, Math.max(GRID_MIN, Math.round(x ?? GRID_DEFAULT)));
  return [c(grid?.[0]), c(grid?.[1])];
}

/** Moves kept after the grid changes: only those still inside, others dropped. */
export function keepMoves(moves: FreeMove[] | undefined, nu: number, nv: number): FreeMove[] {
  return (moves ?? []).filter(m => inner(m, nu, nv));
}

/** Set (or clear, with a zero vector) the move of one point. */
export function setMove(moves: FreeMove[] | undefined, i: number, j: number, d: V3): FreeMove[] {
  const rest = (moves ?? []).filter(m => m.i !== i || m.j !== j);
  return d[0] || d[1] || d[2] ? [...rest, { i, j, d }].sort((a, b) => a.j - b.j || a.i - b.i) : rest;
}

export const moveOf = (moves: FreeMove[] | undefined, i: number, j: number): V3 => moves?.find(m => m.i === i && m.j === j)?.d ?? [0, 0, 0];

/** Spans per direction for the mapped surface: a multiple of the grid gaps, at least 16. */
export function freeSpans(nu: number, nv: number): number {
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const l = ((nu - 1) * (nv - 1)) / g(nu - 1, nv - 1);
  let n = l;
  while (n < 16) n += l;
  return Math.min(n, 64);
}
