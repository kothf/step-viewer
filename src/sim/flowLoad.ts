// Surface samples of a flow (FR-FCPL-001 films, FR-FCPL-010 pressure as a structural load). Pure.

/** Triangles a film is read on: cut along their longest side until no side is over 1/`FILM_PIECES` of the set's box (at most `FILM_PIECES_MAX` triangles). */
const FILM_PIECES = 50, FILM_PIECES_MAX = 120_000;
export function filmPieces(t: ArrayLike<number>, from?: number[]): Float64Array {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i++) { const a = i % 3; if (t[i] < lo[a]) lo[a] = t[i]; if (t[i] > hi[a]) hi[a] = t[i]; }
  const lim = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / FILM_PIECES, l2 = lim * lim;
  const out: number[] = [], todo: number[][] = [], src: number[] = [];
  for (let i = 0; i + 9 <= t.length; i += 9) { todo.push(Array.from({ length: 9 }, (_, j) => t[i + j])); src.push(i / 9); }
  // breadth first, so when the cap is reached every face has been cut about as finely
  let count = todo.length;
  for (let at = 0; at < todo.length; at++) {
    const q = todo[at];
    const d = (a: number, b: number) => (q[3 * a] - q[3 * b]) ** 2 + (q[3 * a + 1] - q[3 * b + 1]) ** 2 + (q[3 * a + 2] - q[3 * b + 2]) ** 2;
    const e = [d(0, 1), d(1, 2), d(2, 0)], k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2;
    if (e[k] <= l2 || count >= FILM_PIECES_MAX) { out.push(...q); from?.push(src[at]); continue; }
    const a = k, b = (k + 1) % 3, c = (k + 2) % 3, m = [0, 1, 2].map(j => (q[3 * a + j] + q[3 * b + j]) / 2), P = (v: number) => q.slice(3 * v, 3 * v + 3);
    // both halves keep the winding: (a, m, c) and (m, b, c)
    const h1 = [...P(a), ...m, ...P(c)], h2 = [...m, ...P(b), ...P(c)];
    todo.push(h1, h2); src.push(src[at], src[at]); count++;
  }
  return Float64Array.from(out);
}

/** The middle and outward unit normal (from the winding) of each triangle of `T` (9 numbers each), mm. */
export function pieceSamples(T: ArrayLike<number>): { pos: Float32Array; nrm: Float32Array } {
  const n = Math.floor(T.length / 9), pos = new Float32Array(3 * n), nrm = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const o = 9 * i;
    for (let a = 0; a < 3; a++) pos[3 * i + a] = (T[o + a] + T[o + 3 + a] + T[o + 6 + a]) / 3;
    const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, l = Math.hypot(cx, cy, cz) || 1;
    nrm[3 * i] = cx / l; nrm[3 * i + 1] = cy / l; nrm[3 * i + 2] = cz / l;
  }
  return { pos, nrm };
}

/**
 * A structural load's pressure field (FR-FCPL-010) from wall pressures `p` (Pa, NaN = no fluid) at sample points
 * `pos` (mm): MPa, against the outward normal. `ref` = the pressure around the part, Pa (the flow's are gauge to it).
 */
export function pressureField(pos: ArrayLike<number>, p: ArrayLike<number>, ref = 0, pieces?: ArrayLike<number>): { pos: Float64Array; p: Float64Array; wet: number; cell?: number; reach?: number } {
  const n = p.length, q = new Float64Array(n);
  let wet = 0;
  for (let i = 0; i < n; i++) { const v = p[i]; if (v === v) { q[i] = (v - ref) * 1e-6; wet++; } else q[i] = NaN; }
  const out: { pos: Float64Array; p: Float64Array; wet: number; cell?: number; reach?: number } = { pos: Float64Array.from(pos), p: q, wet };
  // the samples' spacing, from the pieces they were read on: the lookup grid's cell, and how far a point may be from one
  const e = pieces ? pieceSize(pieces) : 0;
  if (e > 0) { out.cell = e; out.reach = 3 * e; }
  return out;
}

/** Mean edge length of triangles `T` (9 numbers each), mm. */
export function pieceSize(T: ArrayLike<number>): number {
  let s = 0, k = 0;
  for (let o = 0; o + 9 <= T.length; o += 9) for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3;
    s += Math.hypot(T[o + 3 * a] - T[o + 3 * b], T[o + 3 * a + 1] - T[o + 3 * b + 1], T[o + 3 * a + 2] - T[o + 3 * b + 2]); k++;
  }
  return k ? s / k : 0;
}
