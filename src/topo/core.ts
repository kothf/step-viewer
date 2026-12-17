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
  /** Assembled node stencil (see assemble), its node per row, and scratch for the masked input. */
  S?: Float64Array; rows?: Int32Array; xm?: Float64Array;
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
  if (!lv.S) assemble(lv, KE, h);
  applyStencil(lv, x, y);
  const held = lv.held;
  for (let d = 0; d < y.length; d++) if (held[d]) y[d] = x[d];
}

/**
 * The level's operator as a 27-point node stencil: per node with an element around it, 27 blocks of 3 × 3
 * (neighbour (di, dj, dk) at 9 · ((di + 1) + 3 (dj + 1) + 9 (dk + 1))). About 2.4 times fewer products than
 * applying the 24 × 24 element matrices, and one pass over the elements to build.
 */
function assemble(lv: Level, KE: Float64Array, h: number): void {
  const ax = lv.nx + 1, axy = ax * (lv.ny + 1), nn = axy * (lv.nz + 1);
  const at = new Int32Array(nn).fill(-1), rows: number[] = [];
  const live = lv.live, off = OFFS(lv.nx, lv.ny);
  for (let t = 0; t < live.length; t++) {
    const base = elemBase(lv, live[t]);
    for (let n = 0; n < 8; n++) { const m = base + off[n]; if (at[m] < 0) { at[m] = rows.length; rows.push(m); } }
  }
  const S = new Float64Array(243 * rows.length);
  for (let t = 0; t < live.length; t++) {
    const e = live[t], base = elemBase(lv, e);
    const K = lv.Ke ?? KE, ko = lv.Ke ? 576 * t : 0, s = lv.Ke ? 1 : lv.E[e] * h * lv.size;
    for (let a = 0; a < 8; a++) {
      const ro = 243 * at[base + off[a]];
      for (let b = 0; b < 8; b++) {
        const nb = ((b & 1) - (a & 1) + 1) + 3 * (((b >> 1) & 1) - ((a >> 1) & 1) + 1) + 9 * (((b >> 2) & 1) - ((a >> 2) & 1) + 1);
        const bo = ro + 9 * nb;
        for (let q = 0; q < 3; q++) for (let r = 0; r < 3; r++) S[bo + 3 * q + r] += s * K[ko + (3 * a + q) * 24 + 3 * b + r];
      }
    }
  }
  lv.S = S; lv.rows = Int32Array.from(rows); lv.xm = new Float64Array(3 * nn);
}

function applyStencil(lv: Level, x: Float64Array, y: Float64Array): void {
  const S = lv.S!, rows = lv.rows!, xm = lv.xm!, free = lv.free!;
  const ax = lv.nx + 1, axy = ax * (lv.ny + 1), mx = lv.nx, my = lv.ny, mz = lv.nz;
  for (let d = 0; d < x.length; d++) xm[d] = free[d] * x[d];
  y.fill(0);
  const nb = nbOffsets(ax, axy);
  for (let t = 0; t < rows.length; t++) {
    const n = rows[t], i = n % ax, r = (n - i) / ax, j = r % (my + 1), k = (r - j) / (my + 1);
    const so = 243 * t, d = 3 * n;
    let y0 = 0, y1 = 0, y2 = 0;
    if (i > 0 && i < mx && j > 0 && j < my && k > 0 && k < mz) {
      // Inside the box: all 27 neighbours, no bounds.
      for (let q = 0, bo = so; q < 27; q++, bo += 9) {
        const m = d + nb[q], x0 = xm[m], x1 = xm[m + 1], x2 = xm[m + 2];
        y0 += S[bo] * x0 + S[bo + 1] * x1 + S[bo + 2] * x2;
        y1 += S[bo + 3] * x0 + S[bo + 4] * x1 + S[bo + 5] * x2;
        y2 += S[bo + 6] * x0 + S[bo + 7] * x1 + S[bo + 8] * x2;
      }
    } else {
      const i0 = i > 0 ? -1 : 0, i1 = i < mx ? 1 : 0, j0 = j > 0 ? -1 : 0, j1 = j < my ? 1 : 0, k0 = k > 0 ? -1 : 0, k1 = k < mz ? 1 : 0;
      for (let dk = k0; dk <= k1; dk++) for (let dj = j0; dj <= j1; dj++) for (let di = i0; di <= i1; di++) {
        const q = (di + 1) + 3 * (dj + 1) + 9 * (dk + 1), bo = so + 9 * q, m = d + nb[q];
        const x0 = xm[m], x1 = xm[m + 1], x2 = xm[m + 2];
        y0 += S[bo] * x0 + S[bo + 1] * x1 + S[bo + 2] * x2;
        y1 += S[bo + 3] * x0 + S[bo + 4] * x1 + S[bo + 5] * x2;
        y2 += S[bo + 6] * x0 + S[bo + 7] * x1 + S[bo + 8] * x2;
      }
    }
    y[d] = y0; y[d + 1] = y1; y[d + 2] = y2;
  }
}

/** Dof offset of each of the 27 stencil neighbours. */
const nbCache = new Map<string, Int32Array>();
function nbOffsets(ax: number, axy: number): Int32Array {
  const key = ax + "," + axy;
  let o = nbCache.get(key);
  if (!o) {
    o = new Int32Array(27);
    for (let q = 0; q < 27; q++) o[q] = 3 * ((q % 3 - 1) + ax * (((q / 3) | 0) % 3 - 1) + axy * (((q / 9) | 0) - 1));
    nbCache.set(key, o);
  }
  return o;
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


/**
 * Banded Cholesky of the coarsest level (free dofs only). The dofs are numbered with the box's longest axis
 * outermost, so the band is about 3 × the node count of the smallest cross-section.
 */
interface Coarse { dofs: Int32Array; L: Float64Array; w: number }

function factorCoarse(lv: Level, KE: Float64Array, h: number): Coarse {
  const ax = lv.nx + 1, ay = lv.ny + 1, az = lv.nz + 1, dims = [ax, ay, az];
  // Axis order innermost first: shortest to longest.
  const ord = [0, 1, 2].sort((p, q) => dims[p] - dims[q]);
  const key = (d: number) => {
    const n = (d / 3) | 0, i = n % ax, j = ((n - i) / ax) % ay, k = (n - i - ax * j) / (ax * ay), c = [i, j, k];
    return (c[ord[0]] + dims[ord[0]] * (c[ord[1]] + dims[ord[1]] * c[ord[2]])) * 3 + d % 3;
  };
  const nd = lv.held.length, list: number[] = [];
  for (let d = 0; d < nd; d++) if (!lv.held[d]) list.push(d);
  list.sort((p, q) => key(p) - key(q));
  const map = new Int32Array(nd).fill(-1);
  list.forEach((d, i) => { map[d] = i; });
  const n = list.length, off = OFFS(lv.nx, lv.ny);
  let w = 0;
  for (let t = 0; t < lv.live.length; t++) {
    const base = elemBase(lv, lv.live[t]);
    let lo = n, hi = -1;
    for (let a = 0; a < 24; a++) { const r = map[3 * (base + off[a / 3 | 0]) + a % 3]; if (r >= 0) { lo = Math.min(lo, r); hi = Math.max(hi, r); } }
    if (hi >= 0) w = Math.max(w, hi - lo);
  }
  // Row i holds columns i - w … i at L[i * (w + 1) + (j - i + w)].
  const W = w + 1, A = new Float64Array(n * W);
  for (let t = 0; t < lv.live.length; t++) {
    const e = lv.live[t], base = elemBase(lv, e), s = lv.Ke ? 1 : lv.E[e] * h * lv.size, K = lv.Ke ? lv.Ke.subarray(576 * t) : KE;
    for (let a = 0; a < 24; a++) {
      const ra = map[3 * (base + off[a / 3 | 0]) + a % 3];
      if (ra < 0) continue;
      for (let b = 0; b < 24; b++) {
        const rb = map[3 * (base + off[b / 3 | 0]) + b % 3];
        if (rb >= 0 && rb <= ra) A[ra * W + rb - ra + w] += s * K[a * 24 + b];
      }
    }
  }
  let top = 0;
  for (let i = 0; i < n; i++) top = Math.max(top, A[i * W + w]);
  for (let j = 0; j < n; j++) {
    const jo = j * W - j + w, k0 = Math.max(0, j - w);
    let s = A[jo + j];
    for (let k = k0; k < j; k++) s -= A[jo + k] * A[jo + k];
    // A weak pivot (a corner of void elements) is held instead of breaking the factor.
    const d = s > top * 1e-14 ? Math.sqrt(s) : 0;
    A[jo + j] = d;
    for (let i = j + 1; i <= Math.min(n - 1, j + w); i++) {
      const io = i * W - i + w;
      let t = A[io + j];
      for (let k = Math.max(k0, i - w); k < j; k++) t -= A[io + k] * A[jo + k];
      A[io + j] = d ? t / d : 0;
    }
  }
  return { dofs: Int32Array.from(list), L: A, w };
}

function solveCoarse(c: Coarse, b: Float64Array, x: Float64Array): void {
  const n = c.dofs.length, L = c.L, w = c.w, W = w + 1, y = new Float64Array(n);
  x.fill(0);
  for (let i = 0; i < n; i++) {
    const io = i * W - i + w;
    let s = b[c.dofs[i]];
    for (let k = Math.max(0, i - w); k < i; k++) s -= L[io + k] * y[k];
    y[i] = L[io + i] ? s / L[io + i] : 0;
  }
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k <= Math.min(n - 1, i + w); k++) s -= L[k * W - k + w + i] * y[k];
    const io = i * W - i + w;
    y[i] = L[io + i] ? s / L[io + i] : 0;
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
