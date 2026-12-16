// Topology optimisation core (docs/FRS-topology.md): SIMP on a uniform voxel grid of 8-node hexahedra, solved by
// conjugate gradients with a geometric multigrid preconditioner (element matrices applied without assembly).
// Pure: no DOM, no workers. Units are the caller's (the app uses mm, N, MPa).
//
// Node (i, j, k) = i + (nx + 1)(j + (ny + 1)k); element (i, j, k) = i + nx(j + ny k); 3 unknowns per node.
// Element corners in the order (0,0,0) (1,0,0) (0,1,0) (1,1,0) (0,0,1) (1,0,1) (0,1,1) (1,1,1).

/** 24 × 24 stiffness of a unit cube of unit Young's modulus (2 × 2 × 2 Gauss points). Scales with E and with h. */
export function keHex(nu: number): Float64Array {
  const lam = nu / ((1 + nu) * (1 - 2 * nu)), mu = 1 / (2 * (1 + nu));
  const K = new Float64Array(576);
  const g = [0.5 - 0.5 / Math.sqrt(3), 0.5 + 0.5 / Math.sqrt(3)];
  const B = new Float64Array(6 * 24), DB = new Float64Array(6 * 24);
  for (const gz of g) for (const gy of g) for (const gx of g) {
    B.fill(0);
    for (let n = 0; n < 8; n++) {
      const a = n & 1, b = (n >> 1) & 1, c = (n >> 2) & 1;
      const wx = a ? gx : 1 - gx, wy = b ? gy : 1 - gy, wz = c ? gz : 1 - gz;
      const fx = (a ? 1 : -1) * wy * wz, fy = wx * (b ? 1 : -1) * wz, fz = wx * wy * (c ? 1 : -1);
      B[0 * 24 + 3 * n] = fx; B[1 * 24 + 3 * n + 1] = fy; B[2 * 24 + 3 * n + 2] = fz;
      B[3 * 24 + 3 * n] = fy; B[3 * 24 + 3 * n + 1] = fx;
      B[4 * 24 + 3 * n + 1] = fz; B[4 * 24 + 3 * n + 2] = fy;
      B[5 * 24 + 3 * n] = fz; B[5 * 24 + 3 * n + 2] = fx;
    }
    for (let c = 0; c < 24; c++) {
      const e0 = B[c], e1 = B[24 + c], e2 = B[48 + c];
      DB[c] = (lam + 2 * mu) * e0 + lam * (e1 + e2);
      DB[24 + c] = (lam + 2 * mu) * e1 + lam * (e0 + e2);
      DB[48 + c] = (lam + 2 * mu) * e2 + lam * (e0 + e1);
      DB[72 + c] = mu * B[72 + c]; DB[96 + c] = mu * B[96 + c]; DB[120 + c] = mu * B[120 + c];
    }
    for (let r = 0; r < 24; r++) for (let c = 0; c < 24; c++) {
      let s = 0;
      for (let q = 0; q < 6; q++) s += B[q * 24 + r] * DB[q * 24 + c];
      K[r * 24 + c] += s / 8;
    }
  }
  return K;
}

/** One level of the multigrid hierarchy: a box of nx × ny × nz elements of side `size`. */
export interface Level {
  nx: number; ny: number; nz: number;
  /** Element size relative to the finest (1, 2, 4, …): K scales with it. */
  size: number;
  /** Young's modulus per element (0 = no element). */
  E: Float64Array;
  /** Held unknowns (1) per dof: supports and nodes no element touches. */
  held: Uint8Array;
  /** Operator diagonal per dof. */
  diag: Float64Array;
  /** Elements with E > 0 (the loop list). */
  live: Int32Array;
  /** Dofs held by a support (not merely by having no element), passed down to coarser levels. */
  support: Uint8Array;
  /** Galerkin element matrices (576 per live element, in `live` order, already scaled) on coarse levels; absent = E × size × KE. */
  Ke?: Float64Array;
  /** 1 per free unknown, 0 per held one (set by makeDiag). */
  free?: Float64Array;
}

const OFFS = (nx: number, ny: number) => {
  const a = nx + 1, b = (nx + 1) * (ny + 1);
  return [0, 1, a, a + 1, b, b + 1, b + a, b + a + 1];
};

function elemBase(lv: Level, e: number): number {
  const i = e % lv.nx, r = (e - i) / lv.nx, j = r % lv.ny, k = (r - j) / lv.ny;
  return i + (lv.nx + 1) * (j + (lv.ny + 1) * k);
}

/** y = K x on a level (held dofs: x read as 0, y written as x so the operator stays SPD on the free space). */
export function applyK(lv: Level, KE: Float64Array, x: Float64Array, y: Float64Array, h: number): void {
  y.fill(0);
  if (lv.Ke) applyGalerkin(lv, x, y);
  else applyFine(lv, KE, x, y, h * lv.size);
  const held = lv.held;
  for (let d = 0; d < y.length; d++) if (held[d]) y[d] = x[d];
}

// Kept apart from applyGalerkin so each loop stays monomorphic (one matrix, one scale source).
function applyFine(lv: Level, K: Float64Array, x: Float64Array, y: Float64Array, scale: number): void {
  const ue = new Float64Array(24), live = lv.live, at = cornersOf(lv), free = lv.free!, E = lv.E;
  for (let t = 0, o = 0; t < live.length; t++, o += 8) {
    const s = E[live[t]] * scale;
    gather(at, o, free, x, ue);
    scatter(K, 0, ue, at, o, s, y);
  }
}

function applyGalerkin(lv: Level, x: Float64Array, y: Float64Array): void {
  const ue = new Float64Array(24), live = lv.live, at = cornersOf(lv), free = lv.free!, K = lv.Ke!;
  for (let t = 0, o = 0; t < live.length; t++, o += 8) {
    gather(at, o, free, x, ue);
    scatter(K, 576 * t, ue, at, o, 1, y);
  }
}

function gather(at: Int32Array, o: number, free: Float64Array, x: Float64Array, ue: Float64Array): void {
  for (let n = 0; n < 8; n++) {
    const d = at[o + n], c = 3 * n;
    ue[c] = free[d] * x[d]; ue[c + 1] = free[d + 1] * x[d + 1]; ue[c + 2] = free[d + 2] * x[d + 2];
  }
}

function scatter(K: Float64Array, row: number, ue: Float64Array, at: Int32Array, o: number, s: number, y: Float64Array): void {
  const u0 = ue[0], u1 = ue[1], u2 = ue[2], u3 = ue[3], u4 = ue[4], u5 = ue[5], u6 = ue[6], u7 = ue[7];
  const u8 = ue[8], u9 = ue[9], u10 = ue[10], u11 = ue[11], u12 = ue[12], u13 = ue[13], u14 = ue[14], u15 = ue[15];
  const u16 = ue[16], u17 = ue[17], u18 = ue[18], u19 = ue[19], u20 = ue[20], u21 = ue[21], u22 = ue[22], u23 = ue[23];
  for (let n = 0; n < 8; n++) {
    const d = at[o + n];
    for (let q = 0; q < 3; q++, row += 24) {
      const sum = K[row] * u0 + K[row + 1] * u1 + K[row + 2] * u2 + K[row + 3] * u3 + K[row + 4] * u4 + K[row + 5] * u5
        + K[row + 6] * u6 + K[row + 7] * u7 + K[row + 8] * u8 + K[row + 9] * u9 + K[row + 10] * u10 + K[row + 11] * u11
        + K[row + 12] * u12 + K[row + 13] * u13 + K[row + 14] * u14 + K[row + 15] * u15 + K[row + 16] * u16 + K[row + 17] * u17
        + K[row + 18] * u18 + K[row + 19] * u19 + K[row + 20] * u20 + K[row + 21] * u21 + K[row + 22] * u22 + K[row + 23] * u23;
      y[d + q] += s * sum;
    }
  }
}

/** First unknown (3 × node) of each corner of each live element, kept per level. */
const cornerCache = new WeakMap<Level, Int32Array>();
function cornersOf(lv: Level): Int32Array {
  let at = cornerCache.get(lv);
  if (at && at.length === 8 * lv.live.length) return at;
  const off = OFFS(lv.nx, lv.ny);
  at = new Int32Array(8 * lv.live.length);
  for (let t = 0; t < lv.live.length; t++) {
    const base = elemBase(lv, lv.live[t]);
    for (let n = 0; n < 8; n++) at[8 * t + n] = 3 * (base + off[n]);
  }
  cornerCache.set(lv, at);
  return at;
}

function makeDiag(lv: Level, KE: Float64Array, h: number): void {
  const off = OFFS(lv.nx, lv.ny), dg = lv.diag;
  dg.fill(0);
  lv.live.forEach((e, t) => {
    const base = elemBase(lv, e), s = lv.Ke ? 1 : lv.E[e] * h * lv.size, K = lv.Ke ? lv.Ke.subarray(576 * t) : KE;
    for (let n = 0; n < 8; n++) for (let q = 0; q < 3; q++) dg[3 * (base + off[n]) + q] += s * K[(3 * n + q) * 25];
  });
  for (let d = 0; d < dg.length; d++) if (lv.held[d] || !(dg[d] > 0)) { lv.held[d] = 1; dg[d] = 1; }
  lv.free = new Float64Array(dg.length);
  for (let d = 0; d < dg.length; d++) lv.free[d] = lv.held[d] ? 0 : 1;
}

function liveOf(E: Float64Array): Int32Array {
  let n = 0;
  for (let e = 0; e < E.length; e++) if (E[e] > 0) n++;
  const out = new Int32Array(n);
  n = 0;
  for (let e = 0; e < E.length; e++) if (E[e] > 0) out[n++] = e;
  return out;
}

/** 1D prolongation weights: fine node i → [coarse node, weight] pairs. */
function weights1(i: number): [number, number][] {
  return i % 2 === 0 ? [[i / 2, 1]] : [[(i - 1) / 2, 0.5], [(i + 1) / 2, 0.5]];
}

/** Prolongation from the next coarser level: per fine node its coarse nodes and weights (first unknowns, 3 × node). */
interface Links { fine: Int32Array; coarse: Int32Array; w: Float64Array }

function linksOf(f: Level, c: Level): Links {
  const cx = c.nx + 1, cxy = (c.nx + 1) * (c.ny + 1);
  const fine: number[] = [], coarse: number[] = [], ws: number[] = [];
  let n = 0;
  for (let k = 0; k <= f.nz; k++) for (let j = 0; j <= f.ny; j++) for (let i = 0; i <= f.nx; i++, n++) {
    const d = 3 * n;
    if (f.held[d] && f.held[d + 1] && f.held[d + 2]) continue;
    for (const [K, a] of weights1(k)) for (const [J, b] of weights1(j)) for (const [I, w0] of weights1(i)) {
      fine.push(d); coarse.push(3 * (I + cx * J + cxy * K)); ws.push(a * b * w0);
    }
  }
  return { fine: Int32Array.from(fine), coarse: Int32Array.from(coarse), w: Float64Array.from(ws) };
}

/** coarse = Pᵀ fine (restrict) or fine += P coarse; held fine unknowns take no part. */
function transfer(L: Links, free: Float64Array, fine: Float64Array, coarse: Float64Array, restrict: boolean): void {
  const fn = L.fine, cn = L.coarse, w = L.w;
  if (restrict) {
    coarse.fill(0);
    for (let t = 0; t < fn.length; t++) {
      const d = fn[t], m = cn[t], a = w[t];
      coarse[m] += a * free[d] * fine[d]; coarse[m + 1] += a * free[d + 1] * fine[d + 1]; coarse[m + 2] += a * free[d + 2] * fine[d + 2];
    }
  } else {
    for (let t = 0; t < fn.length; t++) {
      const d = fn[t], m = cn[t], a = w[t];
      fine[d] += a * free[d] * coarse[m]; fine[d + 1] += a * free[d + 1] * coarse[m + 1]; fine[d + 2] += a * free[d + 2] * coarse[m + 2];
    }
  }
}

/** The next coarser level: E averaged over the 8 children (missing ones count 0), held where any fine node it reaches is held. */
function coarsen(f: Level, KE: Float64Array, h: number): Level {
  const nx = Math.ceil(f.nx / 2), ny = Math.ceil(f.ny / 2), nz = Math.ceil(f.nz / 2);
  const E = new Float64Array(nx * ny * nz);
  for (let k = 0; k < f.nz; k++) for (let j = 0; j < f.ny; j++) for (let i = 0; i < f.nx; i++) {
    const v = f.E[i + f.nx * (j + f.ny * k)];
    if (v > 0) E[(i >> 1) + nx * ((j >> 1) + ny * (k >> 1))] += v / 8;
  }
  const nd = 3 * (nx + 1) * (ny + 1) * (nz + 1);
  const lv: Level = { nx, ny, nz, size: f.size * 2, E, held: new Uint8Array(nd), diag: new Float64Array(nd), live: liveOf(E), support: new Uint8Array(nd) };
  holdCoarse(f, lv);
  lv.Ke = galerkin(f, lv, KE, h);
  return lv;
}

/** Trilinear weights W[n * 8 + N] of coarse corner N at child corner n, for the child at (ox, oy, oz) in its parent. */
const CHILD_W: Float64Array[] = [];
for (let c = 0; c < 8; c++) {
  const o = [c & 1, (c >> 1) & 1, (c >> 2) & 1], W = new Float64Array(64);
  for (let n = 0; n < 8; n++) for (let N = 0; N < 8; N++) {
    let w = 1;
    for (let a = 0; a < 3; a++) {
      const p = (o[a] + ((n >> a) & 1)) / 2;
      w *= (N >> a) & 1 ? p : 1 - p;
    }
    W[n * 8 + N] = w;
  }
  CHILD_W.push(W);
}

/** out += Wᵀ K W with W = the 8 × 8 corner weights acting on each of the 3 components (24 × 24 blocks). */
function addTriple(K: Float64Array, ko: number, W: Float64Array, s: number, out: Float64Array, oo: number, T: Float64Array): void {
  for (let r = 0; r < 24; r++) for (let N = 0; N < 8; N++) for (let q = 0; q < 3; q++) {
    let t = 0;
    for (let n = 0; n < 8; n++) t += K[ko + r * 24 + 3 * n + q] * W[n * 8 + N];
    T[r * 24 + 3 * N + q] = t;
  }
  for (let M = 0; M < 8; M++) for (let p = 0; p < 3; p++) {
    const row = oo + (3 * M + p) * 24;
    for (let c = 0; c < 24; c++) {
      let t = 0;
      for (let m = 0; m < 8; m++) t += W[m * 8 + M] * T[(3 * m + p) * 24 + c];
      out[row + c] += s * t;
    }
  }
}

/** Child matrices Wᵀ KE W of a unit-modulus fine element, per child position (fine level's children only). */
let childG: Float64Array[] | null = null, childFor: Float64Array | null = null;

/** Galerkin coarse element matrices: the sum over each coarse element's children of Wᵀ K_child W (exactly P^T K P). */
function galerkin(f: Level, c: Level, KE: Float64Array, h: number): Float64Array {
  const out = new Float64Array(576 * c.live.length), T = new Float64Array(576);
  const slot = new Int32Array(c.E.length).fill(-1);
  c.live.forEach((e, t) => { slot[e] = t; });
  if (!f.Ke && childFor !== KE) {
    childG = CHILD_W.map(W => { const g = new Float64Array(576); addTriple(KE, 0, W, 1, g, 0, T); return g; });
    childFor = KE;
  }
  f.live.forEach((e, t) => {
    const i = e % f.nx, r = (e - i) / f.nx, j = r % f.ny, k = (r - j) / f.ny;
    const ce = (i >> 1) + c.nx * ((j >> 1) + c.ny * (k >> 1)), o = 576 * slot[ce];
    const child = (i & 1) | ((j & 1) << 1) | ((k & 1) << 2);
    if (f.Ke) addTriple(f.Ke, 576 * t, CHILD_W[child], 1, out, o, T);
    else {
      const g = childG![child], s = f.E[e] * h * f.size;
      for (let a = 0; a < 576; a++) out[o + a] += s * g[a];
    }
  });
  return out;
}

function holdCoarse(f: Level, c: Level): void {
  c.held.fill(0);
  const cx = c.nx + 1, cxy = (c.nx + 1) * (c.ny + 1);
  let n = 0;
  for (let k = 0; k <= f.nz; k++) for (let j = 0; j <= f.ny; j++) for (let i = 0; i <= f.nx; i++, n++) {
    for (let q = 0; q < 3; q++) {
      // Only supports pass down: a node with no element around it must not hold its coarse neighbours.
      if (!f.support[3 * n + q]) continue;
      for (const [K] of weights1(k)) for (const [J] of weights1(j)) for (const [I] of weights1(i))
        c.held[3 * (I + cx * J + cxy * K) + q] = 1;
    }
  }
  c.support = c.held.slice();
}


/** Dense Cholesky of the coarsest level (lower triangle in place); free dofs only. */
interface Coarse { dofs: Int32Array; L: Float64Array }

function factorCoarse(lv: Level, KE: Float64Array, h: number): Coarse {
  const nd = lv.held.length, map = new Int32Array(nd).fill(-1), dofs: number[] = [];
  for (let d = 0; d < nd; d++) if (!lv.held[d]) { map[d] = dofs.length; dofs.push(d); }
  const n = dofs.length, A = new Float64Array(n * n), off = OFFS(lv.nx, lv.ny);
  for (let t = 0; t < lv.live.length; t++) {
    const e = lv.live[t], base = elemBase(lv, e), s = lv.Ke ? 1 : lv.E[e] * h * lv.size, K = lv.Ke ? lv.Ke.subarray(576 * t) : KE;
    for (let a = 0; a < 24; a++) {
      const ra = map[3 * (base + off[a / 3 | 0]) + a % 3];
      if (ra < 0) continue;
      for (let b = 0; b < 24; b++) {
        const rb = map[3 * (base + off[b / 3 | 0]) + b % 3];
        if (rb >= 0) A[ra * n + rb] += s * K[a * 24 + b];
      }
    }
  }
  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, A[i * n + i]);
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j];
    for (let k = 0; k < j; k++) s -= A[j * n + k] * A[j * n + k];
    // A weak pivot (a corner of void elements) is held instead of breaking the factor.
    const d = s > top * 1e-14 ? Math.sqrt(s) : 0;
    A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = A[i * n + j];
      for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k];
      A[i * n + j] = d ? t / d : 0;
    }
  }
  return { dofs: Int32Array.from(dofs), L: A };
}

function solveCoarse(c: Coarse, b: Float64Array, x: Float64Array): void {
  const n = c.dofs.length, L = c.L, y = new Float64Array(n);
  x.fill(0);
  for (let i = 0; i < n; i++) {
    let s = b[c.dofs[i]];
    for (let k = 0; k < i; k++) s -= L[i * n + k] * y[k];
    y[i] = L[i * n + i] ? s / L[i * n + i] : 0;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k < n; k++) s -= L[k * n + i] * y[k];
    y[i] = L[i * n + i] ? s / L[i * n + i] : 0;
  }
  for (let i = 0; i < n; i++) x[c.dofs[i]] = y[i];
}

function mask(v: Float64Array, free: Float64Array): void {
  for (let d = 0; d < v.length; d++) v[d] *= free[d];
}

export interface SolveStats { iterations: number; residual: number }

/** Linear elasticity on a voxel grid with multigrid-preconditioned CG. Call `setE` whenever the moduli change. */
export class VoxelSolver {
  readonly KE: Float64Array;
  levels: Level[] = [];
  private coarse: Coarse | null = null;
  private links: Links[] = [];
  private work: { r: Float64Array; z: Float64Array; t: Float64Array; x: Float64Array }[] = [];
  /** Smoothing steps before and after the coarse correction, and the Jacobi damping. */
  smooth = 1;
  omega = 0.5;
  /** Largest number of free unknowns solved directly on the coarsest level. */
  coarseMax = 900;

  constructor(readonly nx: number, readonly ny: number, readonly nz: number, readonly h: number, nu: number, readonly support: Uint8Array) {
    this.KE = keHex(nu);
  }

  /** New moduli per element (0 = no element) and rebuilt coarse levels. */
  setE(E: Float64Array): void {
    const nd = 3 * (this.nx + 1) * (this.ny + 1) * (this.nz + 1);
    const fine: Level = { nx: this.nx, ny: this.ny, nz: this.nz, size: 1, E, held: this.support.slice(), diag: new Float64Array(nd), live: liveOf(E), support: this.support };
    makeDiag(fine, this.KE, this.h);
    this.levels = [fine];
    let lv = fine;
    while (this.free(lv) > this.coarseMax && (lv.nx > 1 || lv.ny > 1 || lv.nz > 1)) {
      const c = coarsen(lv, this.KE, this.h);
      makeDiag(c, this.KE, this.h);
      this.levels.push(c);
      lv = c;
    }
    this.coarse = factorCoarse(lv, this.KE, this.h);
    this.links = this.levels.slice(1).map((c, i) => linksOf(this.levels[i], c));
    this.work = this.levels.map(l => {
      const n = l.held.length;
      return { r: new Float64Array(n), z: new Float64Array(n), t: new Float64Array(n), x: new Float64Array(n) };
    });
  }

  private free(lv: Level): number {
    let n = 0;
    for (let d = 0; d < lv.held.length; d++) if (!lv.held[d]) n++;
    return n;
  }

  /** z = M⁻¹ r by one V-cycle starting at level l. */
  private vcycle(l: number, r: Float64Array, z: Float64Array): void {
    const lv = this.levels[l];
    if (l === this.levels.length - 1) { solveCoarse(this.coarse!, r, z); return; }
    const t = this.work[l].t;
    z.fill(0);
    // The first sweep from z = 0 needs no product.
    this.jacobiFirst(lv, r, z);
    for (let s = 1; s < this.smooth; s++) this.jacobi(lv, r, z, t);
    applyK(lv, this.KE, z, t, this.h);
    const free = lv.free!;
    for (let d = 0; d < z.length; d++) t[d] = free[d] * (r[d] - t[d]);
    const c = this.levels[l + 1], cw = this.work[l + 1], links = this.links[l];
    transfer(links, free, t, cw.r, true);
    mask(cw.r, c.free!);
    this.vcycle(l + 1, cw.r, cw.x);
    mask(cw.x, c.free!);
    transfer(links, free, z, cw.x, false);
    for (let s = 0; s < this.smooth; s++) this.jacobi(lv, r, z, t);
    mask(z, free);
  }

  private jacobiFirst(lv: Level, r: Float64Array, z: Float64Array): void {
    const free = lv.free!, dg = lv.diag, w = this.omega;
    for (let d = 0; d < z.length; d++) z[d] = free[d] * w * r[d] / dg[d];
  }

  private jacobi(lv: Level, r: Float64Array, z: Float64Array, t: Float64Array): void {
    applyK(lv, this.KE, z, t, this.h);
    const free = lv.free!, dg = lv.diag, w = this.omega;
    for (let d = 0; d < z.length; d++) z[d] += free[d] * w * (r[d] - t[d]) / dg[d];
  }

  /** Solves K u = f (u holds the start and the answer; held dofs are set to 0). */
  solve(f: Float64Array, u: Float64Array, tol = 1e-8, maxIt = 400): SolveStats {
    const lv = this.levels[0], n = u.length, held = lv.held;
    const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), q = new Float64Array(n);
    for (let d = 0; d < n; d++) if (held[d]) u[d] = 0;
    applyK(lv, this.KE, u, q, this.h);
    let fn = 0;
    for (let d = 0; d < n; d++) { r[d] = held[d] ? 0 : f[d] - q[d]; fn += held[d] ? 0 : f[d] * f[d]; }
    fn = Math.sqrt(fn) || 1;
    let rn = Math.sqrt(dot(r, r));
    if (rn / fn <= tol) return { iterations: 0, residual: rn / fn };
    this.vcycle(0, r, z);
    p.set(z);
    let rz = dot(r, z), it = 0;
    while (it < maxIt) {
      it++;
      applyK(lv, this.KE, p, q, this.h);
      for (let d = 0; d < n; d++) if (held[d]) q[d] = 0;
      const alpha = rz / dot(p, q);
      for (let d = 0; d < n; d++) { u[d] += alpha * p[d]; r[d] -= alpha * q[d]; }
      rn = Math.sqrt(dot(r, r));
      if (rn / fn <= tol) break;
      this.vcycle(0, r, z);
      const rz2 = dot(r, z), beta = rz2 / rz;
      rz = rz2;
      for (let d = 0; d < n; d++) p[d] = z[d] + beta * p[d];
    }
    return { iterations: it, residual: rn / fn };
  }

  /** Strain energy density uᵀ KE u per element of unit modulus (times h), for the sensitivities. */
  energies(u: Float64Array, out: Float64Array): void {
    const lv = this.levels[0], off = OFFS(lv.nx, lv.ny), KE = this.KE, ue = new Float64Array(24);
    out.fill(0);
    for (let e = 0; e < out.length; e++) {
      if (!(lv.E[e] > 0)) continue;
      const base = elemBase(lv, e);
      for (let n = 0; n < 8; n++) {
        const d = 3 * (base + off[n]);
        ue[3 * n] = u[d]; ue[3 * n + 1] = u[d + 1]; ue[3 * n + 2] = u[d + 2];
      }
      let s = 0;
      for (let a = 0; a < 24; a++) {
        let t = 0;
        for (let b = 0; b < 24; b++) t += KE[a * 24 + b] * ue[b];
        s += ue[a] * t;
      }
      out[e] = s * this.h;
    }
  }
}

function dot(a: Float64Array, b: Float64Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}
