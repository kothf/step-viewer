/**
 * Mesh to solid, exact faces (FR-MESH-003, slice 4b): fits a cylinder or a cone to the triangles of one curved face
 * of a mesh (a group from meshGroups in src/meshFaces.ts). Only whole rounds are taken (a hole, a pin, a boss, a
 * countersink); a fillet or a part of a round stays faceted. Pure: no OpenCASCADE.
 */

export type V3 = [number, number, number];

export interface RoundFit {
  /** sph: o = the centre, r0 = the radius, t0..t1 = −r..r (d and u any). */
  kind: "cyl" | "cone" | "sph";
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
  /** sph: the box of the face's points. */
  box?: [V3, V3];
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

/**
 * A sphere through the face's points (a ball end, a dimple): least squares |p − c|² = R², then Gauss–Newton.
 * Only faces whose normals spread every way (not a cylinder or a fillet) are tried.
 */
export function fitSphere(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], N: ArrayLike<number>, A: ArrayLike<number>, tol: number): RoundFit | null {
  if (list.length < 8) return null;
  let W = 0;
  const C = [0, 0, 0, 0, 0, 0];
  for (const t of list) {
    const a = A[t], x = N[3 * t], y = N[3 * t + 1], z = N[3 * t + 2];
    W += a; C[0] += a * x * x; C[1] += a * y * y; C[2] += a * z * z; C[3] += a * x * y; C[4] += a * y * z; C[5] += a * z * x;
  }
  if (!(W > 0)) return null;
  // a sphere's normals spread in every direction: no direction they all stay square to
  if (!(Math.min(...eig3(C).vals) > 0.02 * W)) return null;
  const ids = pointsOf(tris, list);
  const P = ids.map(i => [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]] as V3);
  const M = new Float64Array(16), b = new Float64Array(4);
  for (const p of P) {
    const r = [p[0], p[1], p[2], 1], z = -(p[0] * p[0] + p[1] * p[1] + p[2] * p[2]);
    for (let i = 0; i < 4; i++) { b[i] += r[i] * z; for (let j = 0; j < 4; j++) M[4 * i + j] += r[i] * r[j]; }
  }
  const s = solveN(M, b, 4);
  if (!s) return null;
  let c: V3 = [-s[0] / 2, -s[1] / 2, -s[2] / 2];
  let R = Math.sqrt(Math.max(0, c[0] * c[0] + c[1] * c[1] + c[2] * c[2] - s[3]));
  for (let it = 0; it < 8; it++) {
    const JtJ = new Float64Array(16), Jtr = new Float64Array(4);
    for (const p of P) {
      const q = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], l = Math.hypot(q[0], q[1], q[2]) || 1e-30;
      const res = l - R, J = [-q[0] / l, -q[1] / l, -q[2] / l, -1];
      for (let i = 0; i < 4; i++) { Jtr[i] += J[i] * res; for (let j = 0; j < 4; j++) JtJ[4 * i + j] += J[i] * J[j]; }
    }
    const st = solveN(JtJ, Jtr, 4);
    if (!st) break;
    c = [c[0] - st[0], c[1] - st[1], c[2] - st[2]]; R -= st[3];
    if (Math.hypot(st[0], st[1], st[2], st[3]) < 1e-12 * (R + 1)) break;
  }
  if (!(R > 0)) return null;
  let err = 0;
  for (const p of P) err = Math.max(err, Math.abs(Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - R));
  if (err > tol) return null;
  let out = 0;
  for (const t of list) {
    const m = centroid(pts, tris, t);
    out += A[t] * ((m[0] - c[0]) * N[3 * t] + (m[1] - c[1]) * N[3 * t + 1] + (m[2] - c[2]) * N[3 * t + 2]);
  }
  const bl: V3 = [Infinity, Infinity, Infinity], bh: V3 = [-Infinity, -Infinity, -Infinity];
  for (const p of P) for (let k = 0; k < 3; k++) { bl[k] = Math.min(bl[k], p[k]); bh[k] = Math.max(bh[k], p[k]); }
  return { kind: "sph", o: c, d: [0, 0, 1], u: [1, 0, 0], r0: R, k: 0, t0: -R, t1: R, boss: out > 0, err, box: [bl, bh] };
}

/**
 * A fillet: part of a cylinder (a straight edge rounded) or of a torus (a round edge rounded, about the axis of a
 * whole round beside it). The sharp edge it replaced is `corner` (a line along d from t0 to t1 for a cylinder, a
 * circle of radius `rhoK` at height `hK` for a torus).
 */
export interface BlendFit {
  kind: "fcyl" | "torus";
  o: V3;
  d: V3;
  r: number;
  /** fcyl: the axis runs o + t·d from t0 to t1; corner = cornerAt + t·d. */
  t0: number;
  t1: number;
  cornerAt: V3;
  /** torus: the tube's centre circle (radius rho at height h) and the corner circle. */
  rho: number;
  h: number;
  rhoK: number;
  hK: number;
  /** Angle the fillet turns through. */
  span: number;
  err: number;
}

/** Largest angle a fillet may turn through (a half round is not a fillet of two faces). */
const BLEND_SPAN = (170 * Math.PI) / 180;

/** Span and middle direction of angles on a circle (the largest gap left out). */
function arcOf(angs: number[]): { span: number; mid: number } {
  const a = [...angs].sort((x, y) => x - y);
  let gap = a[0] + 2 * Math.PI - a[a.length - 1], at = a.length - 1;
  for (let i = 1; i < a.length; i++) if (a[i] - a[i - 1] > gap) { gap = a[i] - a[i - 1]; at = i - 1; }
  const start = a[(at + 1) % a.length];
  const span = 2 * Math.PI - gap;
  return { span, mid: start + span / 2 };
}

/** Circle through 2D points: Kasa, then Gauss–Newton on (cx, cy, r). */
function circle2(X: number[], Y: number[]): { cx: number; cy: number; r: number; err: number } | null {
  let [cx, cy] = kasa(X, Y);
  let r = 0;
  for (let i = 0; i < X.length; i++) r += Math.hypot(X[i] - cx, Y[i] - cy);
  r /= X.length;
  for (let it = 0; it < 10; it++) {
    const JtJ = new Float64Array(9), Jtr = new Float64Array(3);
    for (let i = 0; i < X.length; i++) {
      const dx = X[i] - cx, dy = Y[i] - cy, rr = Math.hypot(dx, dy) || 1e-30;
      const res = rr - r, J = [-dx / rr, -dy / rr, -1];
      for (let a = 0; a < 3; a++) { Jtr[a] += J[a] * res; for (let b = 0; b < 3; b++) JtJ[3 * a + b] += J[a] * J[b]; }
    }
    const s = solveN(JtJ, Jtr, 3);
    if (!s) break;
    cx -= s[0]; cy -= s[1]; r -= s[2];
    if (Math.hypot(s[0], s[1], s[2]) < 1e-12 * (r + 1)) break;
  }
  if (!(r > 0)) return null;
  let err = 0;
  for (let i = 0; i < X.length; i++) err = Math.max(err, Math.abs(Math.hypot(X[i] - cx, Y[i] - cy) - r));
  return { cx, cy, r, err };
}

/** A straight fillet: the normals all square to one direction (the axis), the points on one circle seen along it. */
export function fitBlendCyl(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], N: ArrayLike<number>, A: ArrayLike<number>, tol: number): BlendFit | null {
  if (list.length < 2) return null;
  let W = 0;
  const C = [0, 0, 0, 0, 0, 0];
  for (const t of list) {
    const a = A[t], x = N[3 * t], y = N[3 * t + 1], z = N[3 * t + 2];
    W += a; C[0] += a * x * x; C[1] += a * y * y; C[2] += a * z * z; C[3] += a * x * y; C[4] += a * y * z; C[5] += a * z * x;
  }
  if (!(W > 0)) return null;
  const { vals, vecs } = eig3(C);
  const order = [0, 1, 2].sort((i, j) => vals[i] - vals[j]);
  if (!(vals[order[0]] < 2e-4 * W) || !(vals[order[1]] > 1e-3 * W)) return null;
  const d = norm(vecs[order[0]]);
  const u = norm(cross(Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d)), v = cross(d, u);
  const ids = pointsOf(tris, list);
  const X: number[] = [], Y: number[] = [], T: number[] = [];
  for (const i of ids) { const p = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]]; X.push(dot(p, u)); Y.push(dot(p, v)); T.push(dot(p, d)); }
  const c = circle2(X, Y);
  if (!c || c.err > tol) return null;
  const arc = arcOf(X.map((x, i) => Math.atan2(Y[i] - c.cy, x - c.cx)));
  if (!(arc.span < BLEND_SPAN) || !(arc.span > 1e-3)) return null;
  const o: V3 = [c.cx * u[0] + c.cy * v[0], c.cx * u[1] + c.cy * v[1], c.cx * u[2] + c.cy * v[2]];
  const R = c.r / Math.cos(arc.span / 2), m = [Math.cos(arc.mid), Math.sin(arc.mid)];
  const cornerAt: V3 = [0, 1, 2].map(k => o[k] + R * (m[0] * u[k] + m[1] * v[k])) as V3;
  return { kind: "fcyl", o, d, r: c.r, t0: Math.min(...T), t1: Math.max(...T), cornerAt, rho: 0, h: 0, rhoK: 0, hK: 0, span: arc.span, err: c.err };
}

/** A fillet round an axis (`ax` = a whole round beside it): its points on one circle in the plane through the axis. */
export function fitBlendTorus(pts: ArrayLike<number>, tris: ArrayLike<number>, list: number[], ax: RoundFit, tol: number): BlendFit | null {
  if (ax.kind === "sph") return null;
  const ids = pointsOf(tris, list);
  const X: number[] = [], Y: number[] = [];
  for (const i of ids) { const p = [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]]; X.push(axisDist(ax, p)); Y.push(heightOf(ax, p)); }
  if (Math.max(...Y) - Math.min(...Y) < 1e-9) return null;
  const c = circle2(X, Y);
  if (!c || c.err > tol) return null;
  // a near straight run of points (the round itself seen from the side) gives a huge circle
  if (!(c.r < 10 * (Math.max(...X) - Math.min(...X) + Math.max(...Y) - Math.min(...Y)))) return null;
  const arc = arcOf(X.map((x, i) => Math.atan2(Y[i] - c.cy, x - c.cx)));
  if (!(arc.span < BLEND_SPAN) || !(arc.span > 1e-3)) return null;
  const R = c.r / Math.cos(arc.span / 2);
  return {
    kind: "torus", o: ax.o, d: ax.d, r: c.r, t0: 0, t1: 0, cornerAt: [0, 0, 0], rho: c.cx, h: c.cy,
    rhoK: c.cx + R * Math.cos(arc.mid), hK: c.cy + R * Math.sin(arc.mid), span: arc.span, err: c.err,
  };
}

/** Distance of `p` from a fillet's surface. */
export function blendDist(f: BlendFit, p: ArrayLike<number>) {
  const q: V3 = [p[0] - f.o[0], p[1] - f.o[1], p[2] - f.o[2]];
  const t = dot(q, f.d), rad = Math.hypot(q[0] - t * f.d[0], q[1] - t * f.d[1], q[2] - t * f.d[2]);
  if (f.kind === "fcyl") return Math.abs(rad - f.r);
  return Math.abs(Math.hypot(rad - f.rho, t - f.h) - f.r);
}

function pointsOf(tris: ArrayLike<number>, list: number[]) {
  const seen = new Set<number>();
  for (const t of list) for (let k = 0; k < 3; k++) seen.add(tris[3 * t + k]);
  return [...seen];
}
function centroid(pts: ArrayLike<number>, tris: ArrayLike<number>, t: number): V3 {
  const a = tris[3 * t], b = tris[3 * t + 1], c = tris[3 * t + 2];
  return [0, 1, 2].map(k => (pts[3 * a + k] + pts[3 * b + k] + pts[3 * c + k]) / 3) as V3;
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
