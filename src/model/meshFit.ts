/**
 * Mesh to solid, exact faces (FR-MESH-003, slice 4b): fits a cylinder or a cone to the triangles of one curved face
 * of a mesh (a group from meshGroups in src/meshFaces.ts). Only whole rounds are taken (a hole, a pin, a boss, a
 * countersink); a fillet or a part of a round stays faceted. Pure: no OpenCASCADE.
 */

export type V3 = [number, number, number];

export interface RoundFit {
  kind: "cyl" | "cone";
  /** A point on the axis at t = 0, the axis direction and a direction square to it. */
  o: V3;
  d: V3;
  u: V3;
  /** Radius at t: r0 + k·t. */
  r0: number;
  k: number;
  /** The face runs from t0 to t1 along d. */
  t0: number;
  t1: number;
  /** Material outside the surface (a pin, a boss) rather than inside it (a hole). */
  boss: boolean;
  /** Largest distance of a vertex from the fitted surface. */
  err: number;
}

/** A gap in the normals' directions round the axis wider than this means the face is not a whole round. */
const ROUND_GAP = (60 * Math.PI) / 180;

/**
 * `pts` = x y z per point, `tris` = 3 point indices per triangle, `list` = the face's triangles, `N`/`A` = unit
 * normal and area per triangle (meshGroups gives both). `tol` = how far a vertex may lie off the surface.
 */
export function fitRound(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], N: ArrayLike<number>, A: ArrayLike<number>, tol: number): RoundFit | null {
  if (list.length < 6) return null;
  // the axis: the direction along which the normals do not change (smallest spread of the centred normals)
  let W = 0, mx = 0, my = 0, mz = 0;
  for (const t of list) { const a = A[t]; W += a; mx += a * N[3 * t]; my += a * N[3 * t + 1]; mz += a * N[3 * t + 2]; }
  if (!(W > 0)) return null;
  mx /= W; my /= W; mz /= W;
  const C = [0, 0, 0, 0, 0, 0]; // xx yy zz xy yz zx
  for (const t of list) {
    const a = A[t], x = N[3 * t] - mx, y = N[3 * t + 1] - my, z = N[3 * t + 2] - mz;
    C[0] += a * x * x; C[1] += a * y * y; C[2] += a * z * z; C[3] += a * x * y; C[4] += a * y * z; C[5] += a * z * x;
  }
  const { vals, vecs } = eig3(C);
  let i0 = 0;
  for (let i = 1; i < 3; i++) if (vals[i] < vals[i0]) i0 = i;
  const others = vals.filter((_, i) => i !== i0);
  // a whole round spreads its normals both ways square to the axis
  if (!(Math.min(...others) > 4 * Math.max(vals[i0], 1e-12))) return null;
  let d = norm(vecs[i0]);
  const u = norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);

  // whole round: the normals go all the way round the axis
  const angs: number[] = [];
  for (const t of list) angs.push(Math.atan2(N[3 * t] * v[0] + N[3 * t + 1] * v[1] + N[3 * t + 2] * v[2], N[3 * t] * u[0] + N[3 * t + 1] * u[1] + N[3 * t + 2] * u[2]));
  angs.sort((a, b) => a - b);
  let gap = angs[0] + 2 * Math.PI - angs[angs.length - 1];
  for (let i = 1; i < angs.length; i++) gap = Math.max(gap, angs[i] - angs[i - 1]);
  if (gap > ROUND_GAP) return null;

  // the face's points in (x, y, t) about the first point
  const seen = new Set<number>();
  for (const t of list) for (let k = 0; k < 3; k++) seen.add(tris[3 * t + k]);
  const ids = [...seen];
  const p0: V3 = [pts[3 * ids[0]], pts[3 * ids[0] + 1], pts[3 * ids[0] + 2]];
  const X: number[] = [], Y: number[] = [], Tt: number[] = [];
  for (const i of ids) {
    const q: V3 = [pts[3 * i] - p0[0], pts[3 * i + 1] - p0[1], pts[3 * i + 2] - p0[2]];
    X.push(dot(q, u)); Y.push(dot(q, v)); Tt.push(dot(q, d));
  }
  const n = ids.length;
  // centre: least squares circle (Kasa) through all points seen along the axis; coaxial circles share it
  let [cx, cy] = kasa(X, Y);
  // radius against height
  let st = 0, sr = 0, stt = 0, str = 0;
  for (let i = 0; i < n; i++) { const r = Math.hypot(X[i] - cx, Y[i] - cy); st += Tt[i]; sr += r; stt += Tt[i] * Tt[i]; str += Tt[i] * r; }
  const den = n * stt - st * st;
  let k = den > 1e-18 ? (n * str - st * sr) / den : 0;
  let r0 = (sr - k * st) / n;
  // Gauss–Newton on (cx, cy, r0, k)
  for (let it = 0; it < 8; it++) {
    const JtJ = new Float64Array(16), Jtr = new Float64Array(4);
    for (let i = 0; i < n; i++) {
      const dx = X[i] - cx, dy = Y[i] - cy, rr = Math.hypot(dx, dy) || 1e-30;
      const res = rr - (r0 + k * Tt[i]);
      const J = [-dx / rr, -dy / rr, -1, -Tt[i]];
      for (let a = 0; a < 4; a++) { Jtr[a] += J[a] * res; for (let b = 0; b < 4; b++) JtJ[4 * a + b] += J[a] * J[b]; }
    }
    const s = solve4(JtJ, Jtr);
    if (!s) break;
    cx -= s[0]; cy -= s[1]; r0 -= s[2]; k -= s[3];
    if (Math.hypot(s[0], s[1], s[2]) < 1e-12 * (Math.abs(r0) + 1)) break;
  }
  let lo = Infinity, hi = -Infinity;
  for (const t of Tt) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
  const len = hi - lo;
  if (!(len > 0) || !(r0 + k * lo > 0) || !(r0 + k * hi > 0)) return null;
  // a cone whose radius hardly changes is a cylinder
  let kind: "cyl" | "cone" = "cone";
  if (Math.abs(k) * len < tol) {
    kind = "cyl";
    r0 = r0 + k * (lo + hi) / 2;
    k = 0;
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.hypot(X[i] - cx, Y[i] - cy);
    r0 = s / n;
  }
  let err = 0;
  for (let i = 0; i < n; i++) err = Math.max(err, Math.abs(Math.hypot(X[i] - cx, Y[i] - cy) - (r0 + k * Tt[i])));
  if (err > tol) return null;
  // hole or boss: do the normals point away from the axis?
  let out = 0;
  const o: V3 = [p0[0] + cx * u[0] + cy * v[0], p0[1] + cx * u[1] + cy * v[1], p0[2] + cx * u[2] + cy * v[2]];
  for (const t of list) {
    const a = tris[3 * t], b = tris[3 * t + 1], c = tris[3 * t + 2];
    const m: V3 = [(pts[3 * a] + pts[3 * b] + pts[3 * c]) / 3 - o[0], (pts[3 * a + 1] + pts[3 * b + 1] + pts[3 * c + 1]) / 3 - o[1], (pts[3 * a + 2] + pts[3 * b + 2] + pts[3 * c + 2]) / 3 - o[2]];
    const ax = dot(m, d);
    const rad: V3 = [m[0] - ax * d[0], m[1] - ax * d[1], m[2] - ax * d[2]];
    out += A[t] * (rad[0] * N[3 * t] + rad[1] * N[3 * t + 1] + rad[2] * N[3 * t + 2]);
  }
  // t measured from o, which is at the first point's height
  return { kind, o, d, u, r0, k, t0: lo, t1: hi, boss: out > 0, err };
}

export function radiusAt(f: RoundFit, t: number) { return f.r0 + f.k * t; }

/** Two fits share an axis (within `tol` at both ends of each). */
export function coaxial(a: RoundFit, b: RoundFit, tol: number) {
  if (Math.abs(dot(a.d, b.d)) < 1 - 1e-6) return false;
  for (const t of [b.t0, b.t1]) {
    const p: V3 = [b.o[0] + t * b.d[0], b.o[1] + t * b.d[1], b.o[2] + t * b.d[2]];
    if (axisDist(a, p) > tol) return false;
  }
  return true;
}

/** Distance of `p` from the axis of `f`, and its height along it. */
export function axisDist(f: RoundFit, p: ArrayLike<number>) {
  const q: V3 = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]];
  const t = dot(q, f.d);
  return Math.hypot(q[0] - t * f.d[0], q[1] - t * f.d[1], q[2] - t * f.d[2]);
}
export function heightOf(f: RoundFit, p: ArrayLike<number>) {
  return (p[0] - f.o[0]) * f.d[0] + (p[1] - f.o[1]) * f.d[1] + (p[2] - f.o[2]) * f.d[2];
}

function kasa(X: number[], Y: number[]): [number, number] {
  // minimise Σ (x² + y² + D x + E y + F)²
  const M = new Float64Array(9), b = new Float64Array(3);
  for (let i = 0; i < X.length; i++) {
    const r = [X[i], Y[i], 1], z = -(X[i] * X[i] + Y[i] * Y[i]);
    for (let a = 0; a < 3; a++) { b[a] += r[a] * z; for (let c = 0; c < 3; c++) M[3 * a + c] += r[a] * r[c]; }
  }
  const s = solveN(M, b, 3);
  return s ? [-s[0] / 2, -s[1] / 2] : [0, 0];
}

function solve4(M: Float64Array, b: Float64Array) { return solveN(M, b, 4); }

function solveN(M0: Float64Array, b0: Float64Array, n: number): number[] | null {
  const M = Array.from(M0), b = Array.from(b0);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r * n + c]) > Math.abs(M[p * n + c])) p = r;
    if (Math.abs(M[p * n + c]) < 1e-300) return null;
    if (p !== c) { for (let k = 0; k < n; k++) [M[c * n + k], M[p * n + k]] = [M[p * n + k], M[c * n + k]]; [b[c], b[p]] = [b[p], b[c]]; }
    for (let r = c + 1; r < n; r++) {
      const f = M[r * n + c] / M[c * n + c];
      for (let k = c; k < n; k++) M[r * n + k] -= f * M[c * n + k];
      b[r] -= f * b[c];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= M[r * n + k] * x[k];
    x[r] = s / M[r * n + r];
  }
  return x.every(Number.isFinite) ? x : null;
}

/** Eigenvalues and eigenvectors of a symmetric 3×3 matrix (xx yy zz xy yz zx), by Jacobi rotations. */
export function eig3(c: number[]): { vals: number[]; vecs: V3[] } {
  const a = [[c[0], c[3], c[5]], [c[3], c[1], c[4]], [c[5], c[4], c[2]]];
  const v = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = Math.abs(a[0][1]) + Math.abs(a[0][2]) + Math.abs(a[1][2]);
    if (off < 1e-300) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) {
      if (Math.abs(a[p][q]) < 1e-300) continue;
      const th = (a[q][q] - a[p][p]) / (2 * a[p][q]);
      const t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1));
      const cs = 1 / Math.sqrt(t * t + 1), sn = t * cs;
      for (let k = 0; k < 3; k++) { const x = a[k][p], y = a[k][q]; a[k][p] = cs * x - sn * y; a[k][q] = sn * x + cs * y; }
      for (let k = 0; k < 3; k++) { const x = a[p][k], y = a[q][k]; a[p][k] = cs * x - sn * y; a[q][k] = sn * x + cs * y; }
      for (let k = 0; k < 3; k++) { const x = v[k][p], y = v[k][q]; v[k][p] = cs * x - sn * y; v[k][q] = sn * x + cs * y; }
    }
  }
  return { vals: [a[0][0], a[1][1], a[2][2]], vecs: [0, 1, 2].map(i => [v[0][i], v[1][i], v[2][i]] as V3) };
}

const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: ArrayLike<number>): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
