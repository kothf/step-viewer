// Flow analysis: the pressure equation's solver. Conjugate gradients preconditioned by one V-cycle of
// aggregation multigrid: each coarse unknown is a block of fine ones (2 × 2 × 2 cells of the box, or what the caller
// gives), the coarse matrix is the sum of the fine one over the blocks (Galerkin with constant prolongation), and
// symmetric Gauss-Seidel smooths, forward before and backward after, so the preconditioner stays symmetric.

import { plainArena, type Arena, type FlowKernel } from "./kernel";

/** A symmetric sparse matrix by rows: `diag` plus off-diagonal `col`/`val` in `ptr` ranges. */
export interface SparseSym { n: number; ptr: Int32Array; col: Int32Array; val: Float64Array; diag: Float64Array }

interface Level {
  A: SparseSym; agg: Int32Array | null; x: Float64Array; b: Float64Array; r: Float64Array;
  /** Where each off-diagonal entry of A goes in the next level's matrix: an index of its `val`, −2 = its diagonal, −1 = nowhere. */
  map: Int32Array | null;
  /** The kernel, when every array of the level is in its memory. */
  k: FlowKernel | null;
}

/** Where the entries of A go in its coarse matrix C (see `Level.map`). */
function coarseMap(A: SparseSym, agg: Int32Array, C: SparseSym): Int32Array {
  const map = new Int32Array(A.col.length).fill(-1);
  for (let i = 0; i < A.n; i++) {
    const I = agg[i];
    if (I < 0) continue;
    for (let k = A.ptr[i]; k < A.ptr[i + 1]; k++) {
      const J = agg[A.col[k]];
      if (J < 0) continue;
      if (J === I) { map[k] = -2; continue; }
      let lo = C.ptr[I], hi = C.ptr[I + 1] - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (C.col[mid] < J) lo = mid + 1; else hi = mid; }
      map[k] = lo;
    }
  }
  return map;
}

/** The sum of A over blocks (`agg[i]` = block of row i, −1 = row left out). */
export function coarsen(A: SparseSym, agg: Int32Array, nc: number): SparseSym {
  // Fine rows of each block (counting sort), then each block's row summed in a dense scratch row.
  const cnt = new Int32Array(nc + 1);
  for (let i = 0; i < A.n; i++) if (agg[i] >= 0) cnt[agg[i] + 1]++;
  for (let I = 0; I < nc; I++) cnt[I + 1] += cnt[I];
  const rows = new Int32Array(cnt[nc]), at = cnt.slice(0, nc);
  for (let i = 0; i < A.n; i++) if (agg[i] >= 0) rows[at[agg[i]]++] = i;
  const diag = new Float64Array(nc), acc = new Float64Array(nc), mark = new Int32Array(nc).fill(-1), touched: number[] = [];
  const ptr = new Int32Array(nc + 1);
  let col = new Int32Array(Math.max(16, A.col.length)), val = new Float64Array(col.length), nnz = 0;
  for (let I = 0; I < nc; I++) {
    touched.length = 0;
    for (let r = cnt[I]; r < cnt[I + 1]; r++) {
      const i = rows[r];
      diag[I] += A.diag[i];
      for (let k = A.ptr[i]; k < A.ptr[i + 1]; k++) {
        const J = agg[A.col[k]];
        if (J < 0) continue;
        if (J === I) { diag[I] += A.val[k]; continue; }
        if (mark[J] !== I) { mark[J] = I; acc[J] = 0; touched.push(J); }
        acc[J] += A.val[k];
      }
    }
    touched.sort((a, b) => a - b);
    if (nnz + touched.length > col.length) {
      const c2 = new Int32Array(2 * (nnz + touched.length)), v2 = new Float64Array(c2.length);
      c2.set(col.subarray(0, nnz)); v2.set(val.subarray(0, nnz)); col = c2; val = v2;
    }
    for (const J of touched) { col[nnz] = J; val[nnz] = acc[J]; nnz++; }
    ptr[I + 1] = nnz;
  }
  return { n: nc, ptr, col: col.slice(0, nnz), val: val.slice(0, nnz), diag };
}

/** Pairs of neighbouring blocks merged greedily by the strongest link (when no geometric blocks are given). */
export function pairAggregates(A: SparseSym): { agg: Int32Array; n: number } {
  const agg = new Int32Array(A.n).fill(-1);
  let n = 0;
  for (let i = 0; i < A.n; i++) {
    if (agg[i] >= 0 || A.diag[i] === 0) continue;
    let best = -1, bv = 0;
    for (let k = A.ptr[i]; k < A.ptr[i + 1]; k++) {
      const j = A.col[k];
      if (agg[j] < 0 && j !== i && -A.val[k] > bv) { bv = -A.val[k]; best = j; }
    }
    agg[i] = n;
    if (best >= 0) agg[best] = n;
    n++;
  }
  return { agg, n };
}

export class Multigrid {
  /** Coarse corrections are scaled by this: constant prolongation undershoots smooth errors. */
  static overCorrect = 1.8;
  levels: Level[] = [];
  /** `mgcg`'s four vectors, kept between solves. */
  work: Float64Array[] | null = null;
  /**
   * Builds the levels. `blocks(level)` may give geometric blocks for a level (the box's 2 × 2 × 2 cells);
   * null = pairs by the strongest link (applied twice per level).
   */
  constructor(A: SparseSym, blocks: (A: SparseSym, level: number) => { agg: Int32Array; n: number } | null = () => null, minSize = 64, arena: Arena = plainArena) {
    let cur = A;
    const mem = arena.k?.memory.buffer, inside = (...a: ArrayBufferView[]) => !!mem && a.every(v => v.buffer === mem);
    for (let l = 0; ; l++) {
      const lv: Level = { A: cur, agg: null, x: arena.f64(cur.n), b: arena.f64(cur.n), r: arena.f64(cur.n), map: null, k: null };
      if (inside(cur.ptr, cur.col, cur.val, cur.diag, lv.x, lv.b, lv.r)) lv.k = arena.k;
      this.levels.push(lv);
      if (cur.n <= minSize || l > 20) break;
      let ag = blocks(cur, l);
      if (!ag) {
        const a1 = pairAggregates(cur), c1 = coarsen(cur, a1.agg, a1.n), a2 = pairAggregates(c1);
        const agg = new Int32Array(cur.n);
        for (let i = 0; i < cur.n; i++) agg[i] = a1.agg[i] < 0 ? -1 : a2.agg[a1.agg[i]];
        ag = { agg, n: a2.n };
      }
      if (ag.n >= cur.n * 0.9) break;
      lv.agg = ag.agg;
      const C = coarsen(cur, ag.agg, ag.n);
      lv.map = coarseMap(cur, ag.agg, C);
      const ptr = arena.i32(C.n + 1), col = arena.i32(C.col.length), val = arena.f64(C.val.length), diag = arena.f64(C.n);
      ptr.set(C.ptr); col.set(C.col); val.set(C.val); diag.set(C.diag);
      cur = { n: C.n, ptr, col, val, diag };
    }
  }

  /**
   * The coarse matrices again from the first level's present values (same pattern, same blocks as when built):
   * each coarse entry is summed in the order `coarsen` sums it.
   */
  refresh() {
    for (let l = 0; l + 1 < this.levels.length; l++) {
      const { A, agg, map } = this.levels[l], C = this.levels[l + 1].A;
      C.val.fill(0); C.diag.fill(0);
      for (let i = 0; i < A.n; i++) {
        const I = agg![i];
        if (I < 0) continue;
        C.diag[I] += A.diag[i];
        for (let k = A.ptr[i]; k < A.ptr[i + 1]; k++) {
          const t = map![k];
          if (t >= 0) C.val[t] += A.val[k]; else if (t === -2) C.diag[I] += A.val[k];
        }
      }
    }
  }

  /** x = M⁻¹ b by one V-cycle. */
  apply(b: Float64Array, x: Float64Array) {
    this.levels[0].b.set(b);
    this.cycle(0);
    x.set(this.levels[0].x);
  }

  private cycle(l: number) {
    const L = this.levels[l], A = L.A, x = L.x, b = L.b;
    x.fill(0);
    if (l === this.levels.length - 1) {
      for (let s = 0; s < 30; s++) { sweep(L, false); sweep(L, true); }
      return;
    }
    sweep(L, false);
    if (L.k) L.k.fres(A.n, A.ptr.byteOffset, A.col.byteOffset, A.val.byteOffset, A.diag.byteOffset, x.byteOffset, b.byteOffset, L.r.byteOffset);
    else residual(A, x, b, L.r);
    const C = this.levels[l + 1], agg = L.agg!;
    C.b.fill(0);
    for (let i = 0; i < A.n; i++) if (agg[i] >= 0) C.b[agg[i]] += L.r[i];
    this.cycle(l + 1);
    const w = Multigrid.overCorrect;
    for (let i = 0; i < A.n; i++) if (agg[i] >= 0) x[i] += w * C.x[agg[i]];
    sweep(L, true);
  }

  /** y = A x for the first level's matrix. */
  mul(x: Float64Array, y: Float64Array) {
    const L = this.levels[0], A = L.A;
    if (L.k && x.buffer === L.k.memory.buffer && y.buffer === x.buffer) L.k.fmul(A.n, A.ptr.byteOffset, A.col.byteOffset, A.val.byteOffset, A.diag.byteOffset, x.byteOffset, y.byteOffset);
    else mulSym(A, x, y);
  }
}

function sweep(L: Level, back: boolean) {
  const A = L.A;
  if (L.k) L.k.fgs(A.n, A.ptr.byteOffset, A.col.byteOffset, A.val.byteOffset, A.diag.byteOffset, L.x.byteOffset, L.b.byteOffset, back ? 1 : 0);
  else gs(A, L.x, L.b, back);
}

function gs(A: SparseSym, x: Float64Array, b: Float64Array, back: boolean) {
  const n = A.n, { ptr, col, val, diag } = A;
  for (let t = 0; t < n; t++) {
    const i = back ? n - 1 - t : t, d = diag[i];
    if (!d) continue;
    let s = b[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s -= val[k] * x[col[k]];
    x[i] = s / d;
  }
}

function residual(A: SparseSym, x: Float64Array, b: Float64Array, r: Float64Array) {
  const n = A.n, { ptr, col, val, diag } = A;
  for (let i = 0; i < n; i++) {
    let s = b[i] - diag[i] * x[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s -= val[k] * x[col[k]];
    r[i] = s;
  }
}

export function mulSym(A: SparseSym, x: Float64Array, y: Float64Array) {
  const n = A.n, { ptr, col, val, diag } = A;
  for (let i = 0; i < n; i++) {
    let s = diag[i] * x[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s += val[k] * x[col[k]];
    y[i] = s;
  }
}

/**
 * Conjugate gradients with the multigrid preconditioner. `active` = rows taking part (diag ≠ 0); with `singular`
 * (no fixed pressure anywhere) b's mean is taken out first and x's mean after. Returns the iterations. A must be
 * the matrix M was built on.
 */
export function mgcg(A: SparseSym, M: Multigrid, b: Float64Array, x: Float64Array, singular: boolean, tol: number, maxIt: number, arena: Arena = plainArena) {
  const n = A.n, w = M.work ??= [arena.f64(n), arena.f64(n), arena.f64(n), arena.f64(n)], [r, z, d, q] = w;
  const demean = (v: Float64Array) => {
    let s = 0, k = 0;
    for (let i = 0; i < n; i++) if (A.diag[i]) { s += v[i]; k++; }
    s /= k || 1;
    for (let i = 0; i < n; i++) if (A.diag[i]) v[i] -= s;
  };
  if (singular) demean(b);
  x.fill(0);
  let bn = 0;
  for (let i = 0; i < n; i++) { r[i] = b[i]; bn += b[i] * b[i]; }
  bn = Math.sqrt(bn);
  if (bn === 0) return 0;
  M.apply(r, z);
  if (singular) demean(z);
  let rz = 0;
  for (let i = 0; i < n; i++) { d[i] = z[i]; rz += r[i] * z[i]; }
  let it = 0;
  for (; it < maxIt; it++) {
    M.mul(d, q);
    let dq = 0;
    for (let i = 0; i < n; i++) dq += d[i] * q[i];
    if (!(dq > 0)) break;
    const al = rz / dq;
    let rn = 0;
    for (let i = 0; i < n; i++) { x[i] += al * d[i]; r[i] -= al * q[i]; rn += r[i] * r[i]; }
    if (Math.sqrt(rn) <= tol * bn) { it++; break; }
    M.apply(r, z);
    if (singular) demean(z);
    let rz2 = 0;
    for (let i = 0; i < n; i++) rz2 += r[i] * z[i];
    const be = rz2 / rz;
    rz = rz2;
    for (let i = 0; i < n; i++) d[i] = z[i] + be * d[i];
  }
  if (singular) demean(x);
  return it;
}
