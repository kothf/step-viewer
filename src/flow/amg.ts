// Flow analysis: the pressure equation's solver. Conjugate gradients preconditioned by one V-cycle of
// aggregation multigrid: each coarse unknown is a block of fine ones (2 × 2 × 2 cells of the box, or what the caller
// gives), the coarse matrix is the sum of the fine one over the blocks (Galerkin with constant prolongation), and
// symmetric Gauss-Seidel smooths, forward before and backward after, so the preconditioner stays symmetric.
//
// Every loop is an op of team.ts, so it runs on all threads with the same numbers as on one. Gauss-Seidel goes by
// colours for that: rows of one colour share no link, so they can be relaxed in any order or at once; the sweep
// takes the colours in turn, and backwards in reverse.

import { op, Team } from "./team";

/** A symmetric sparse matrix by rows: `diag` plus off-diagonal `col`/`val` in `ptr` ranges. */
export interface SparseSym { n: number; ptr: Int32Array; col: Int32Array; val: Float64Array; diag: Float64Array }

interface Level {
  A: SparseSym; agg: Int32Array | null; x: Float64Array; b: Float64Array; r: Float64Array;
  /** Where each off-diagonal entry of A goes in the next level's matrix: an index of its `val`, −2 = its diagonal, −1 = nowhere. */
  map: Int32Array | null;
  /** The rows of each block of the next level, in order: `kids[kp[I] .. kp[I + 1])`. */
  kp: Int32Array | null; kids: Int32Array | null;
  /** Rows by colour: `ord[cp[c] .. cp[c + 1])`. */
  ord: Int32Array; cp: number[];
}

/** Colours the rows greedily in their order (smallest colour no neighbour has); rows with no diagonal get none (unless `all`). */
export function colours(A: SparseSym, all = false): { ord: Int32Array; cp: number[] } {
  const n = A.n, col = new Int32Array(n).fill(-1), cnt: number[] = [], seen: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!all && !A.diag[i]) continue;
    for (let k = A.ptr[i]; k < A.ptr[i + 1]; k++) { const c = col[A.col[k]]; if (c >= 0) seen[c] = i; }
    let c = 0;
    while (seen[c] === i) c++;
    col[i] = c; cnt[c] = (cnt[c] ?? 0) + 1;
  }
  const cp = [0];
  for (let c = 0; c < cnt.length; c++) cp.push(cp[c] + (cnt[c] ?? 0));
  const ord = new Int32Array(cp[cp.length - 1]), at = cp.slice(0, -1);
  for (let i = 0; i < n; i++) if (col[i] >= 0) ord[at[col[i]]++] = i;
  return { ord, cp };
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

// The ops. Arrays first (`A[ip[q]]`), whole numbers after them, reals in `fp`; a chunk is the items lo .. hi.

/** Gauss-Seidel on the rows `ord[base + lo .. base + hi)` (one colour). Arrays: ptr, col, val, diag, x, b, ord. */
const GSC = op("fgsc", 7, (A, ip, _fp, lo, hi) => {
  const ptr = A[ip[0]], col = A[ip[1]], val = A[ip[2]], diag = A[ip[3]], x = A[ip[4]], b = A[ip[5]], ord = A[ip[6]], base = ip[7];
  for (let t = lo; t < hi; t++) {
    const i = ord[base + t], d = diag[i];
    if (!d) continue;
    let s = b[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s -= val[k] * x[col[k]];
    x[i] = s / d;
  }
  return 0;
});
/** r = b − A x. Arrays: ptr, col, val, diag, x, b, r. */
const RES = op("fres", 7, (A, ip, _fp, lo, hi) => {
  const ptr = A[ip[0]], col = A[ip[1]], val = A[ip[2]], diag = A[ip[3]], x = A[ip[4]], b = A[ip[5]], r = A[ip[6]];
  for (let i = lo; i < hi; i++) {
    let s = b[i] - diag[i] * x[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s -= val[k] * x[col[k]];
    r[i] = s;
  }
  return 0;
});
/** y = A x; returns x·y. Arrays: ptr, col, val, diag, x, y. */
const MUL = op("fmul", 6, (A, ip, _fp, lo, hi) => {
  const ptr = A[ip[0]], col = A[ip[1]], val = A[ip[2]], diag = A[ip[3]], x = A[ip[4]], y = A[ip[5]];
  let dot = 0;
  for (let i = lo; i < hi; i++) {
    let s = diag[i] * x[i];
    for (let k = ptr[i]; k < ptr[i + 1]; k++) s += val[k] * x[col[k]];
    y[i] = s; dot += x[i] * s;
  }
  return dot;
});
/** Coarse right-hand side: each block's sum of the fine residual. Arrays: kp, kids, r, cb. */
const RESTRICT = op("frestrict", 4, (A, ip, _fp, lo, hi) => {
  const kp = A[ip[0]], kids = A[ip[1]], r = A[ip[2]], cb = A[ip[3]];
  for (let I = lo; I < hi; I++) {
    let s = 0;
    for (let q = kp[I]; q < kp[I + 1]; q++) s += r[kids[q]];
    cb[I] = s;
  }
  return 0;
});
/** x += w × the block's coarse value. Arrays: agg, x, cx; real: w. */
const PROLONG = op("fprolong", 3, (A, ip, fp, lo, hi) => {
  const agg = A[ip[0]], x = A[ip[1]], cx = A[ip[2]], w = fp[0];
  for (let i = lo; i < hi; i++) if (agg[i] >= 0) x[i] += w * cx[agg[i]];
  return 0;
});
/** A coarse matrix's rows lo .. hi from the fine values. Arrays: kp, kids, ptr, val, diag, map, cptr, cval, cdiag. */
const REFRESH = op("frefresh", 9, (A, ip, _fp, lo, hi) => {
  const kp = A[ip[0]], kids = A[ip[1]], ptr = A[ip[2]], val = A[ip[3]], diag = A[ip[4]], map = A[ip[5]], cptr = A[ip[6]], cval = A[ip[7]], cdiag = A[ip[8]];
  for (let I = lo; I < hi; I++) {
    for (let t = cptr[I]; t < cptr[I + 1]; t++) cval[t] = 0;
    let d = 0;
    for (let q = kp[I]; q < kp[I + 1]; q++) {
      const i = kids[q];
      d += diag[i];
      for (let k = ptr[i]; k < ptr[i + 1]; k++) { const t = map[k]; if (t >= 0) cval[t] += val[k]; else if (t === -2) d += val[k]; }
    }
    cdiag[I] = d;
  }
  return 0;
});
/** r = b; returns b·b. Arrays: b, r. */
const CG_START = op("fcgstart", 2, (A, ip, _fp, lo, hi) => {
  const b = A[ip[0]], r = A[ip[1]];
  let s = 0;
  for (let i = lo; i < hi; i++) { r[i] = b[i]; s += b[i] * b[i]; }
  return s;
});
/** d = z; returns r·z. Arrays: z, d, r. */
const CG_FIRST = op("fcgfirst", 3, (A, ip, _fp, lo, hi) => {
  const z = A[ip[0]], d = A[ip[1]], r = A[ip[2]];
  let s = 0;
  for (let i = lo; i < hi; i++) { d[i] = z[i]; s += r[i] * z[i]; }
  return s;
});
/** x += α d, r −= α q; returns r·r. Arrays: x, d, r, q; real: α. */
const CG_STEP = op("fcgstep", 4, (A, ip, fp, lo, hi) => {
  const x = A[ip[0]], d = A[ip[1]], r = A[ip[2]], q = A[ip[3]], al = fp[0];
  let s = 0;
  for (let i = lo; i < hi; i++) { x[i] += al * d[i]; r[i] -= al * q[i]; s += r[i] * r[i]; }
  return s;
});
/** Returns a·b. Arrays: a, b. */
const DOT = op("fdot", 2, (A, ip, _fp, lo, hi) => {
  const a = A[ip[0]], b = A[ip[1]];
  let s = 0;
  for (let i = lo; i < hi; i++) s += a[i] * b[i];
  return s;
});
/** d = z + β d. Arrays: d, z; real: β. */
const CG_DIR = op("fcgdir", 2, (A, ip, fp, lo, hi) => {
  const d = A[ip[0]], z = A[ip[1]], be = fp[0];
  for (let i = lo; i < hi; i++) d[i] = z[i] + be * d[i];
  return 0;
});

export class Multigrid {
  /** Coarse corrections are scaled by this: constant prolongation undershoots smooth errors. */
  static overCorrect = 1.8;
  /**
   * Visits to the next coarser level from levels 1 to `deep` (2 = a W-cycle there; the first level and the
   * levels below `deep` go down once): with constant prolongation one visit leaves the smooth error mostly as
   * it was, and conjugate gradients then needed four times the steps.
   */
  static visits = 2;
  static deep = 5;
  levels: Level[] = [];
  /** `mgcg`'s four vectors, kept between solves. */
  work: Float64Array[] | null = null;
  /**
   * Builds the levels on the team's arrays (A's must be the team's). `blocks(level)` may give geometric blocks for
   * a level (the box's 2 × 2 × 2 cells); null = pairs by the strongest link (applied twice per level).
   */
  constructor(A: SparseSym, readonly team: Team, blocks: (A: SparseSym, level: number) => { agg: Int32Array; n: number } | null = () => null, minSize = 64) {
    let cur = A;
    for (let l = 0; ; l++) {
      const cl = colours(cur);
      const lv: Level = { A: cur, agg: null, x: team.f64(cur.n), b: team.f64(cur.n), r: team.f64(cur.n), map: null, kp: null, kids: null, ord: team.i32of(cl.ord), cp: cl.cp };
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
      lv.agg = team.i32of(ag.agg);
      const C = coarsen(cur, ag.agg, ag.n);
      lv.map = team.i32of(coarseMap(cur, ag.agg, C));
      const kp = team.i32(ag.n + 1), kids = team.i32(cur.n);
      for (let i = 0; i < cur.n; i++) if (ag.agg[i] >= 0) kp[ag.agg[i] + 1]++;
      for (let I = 0; I < ag.n; I++) kp[I + 1] += kp[I];
      const at = kp.slice(0, ag.n);
      for (let i = 0; i < cur.n; i++) if (ag.agg[i] >= 0) kids[at[ag.agg[i]]++] = i;
      lv.kp = kp; lv.kids = kids;
      cur = { n: C.n, ptr: team.i32of(C.ptr), col: team.i32of(C.col), val: team.f64of(C.val), diag: team.f64of(C.diag) };
    }
  }

  /**
   * The coarse matrices again from the first level's present values (same pattern, same blocks as when built):
   * each coarse entry is summed in the order `coarsen` sums it.
   */
  refresh() {
    for (let l = 0; l + 1 < this.levels.length; l++) {
      const { A, map, kp, kids } = this.levels[l], C = this.levels[l + 1].A;
      this.team.run(REFRESH, C.n, [kp!, kids!, A.ptr, A.val, A.diag, map!, C.ptr, C.val, C.diag]);
    }
  }

  /** x = M⁻¹ b by one V-cycle. */
  apply(b: Float64Array, x: Float64Array) {
    this.levels[0].b.set(b);
    this.cycle(0);
    x.set(this.levels[0].x);
  }

  private sweep(L: Level, back: boolean) {
    const A = L.A, nc = L.cp.length - 1;
    for (let t = 0; t < nc; t++) {
      const c = back ? nc - 1 - t : t;
      this.team.run(GSC, L.cp[c + 1] - L.cp[c], [A.ptr, A.col, A.val, A.diag, L.x, L.b, L.ord], [L.cp[c]]);
    }
  }

  private cycle(l: number) {
    const L = this.levels[l], A = L.A, x = L.x, b = L.b, team = this.team;
    x.fill(0);
    if (l === this.levels.length - 1) {
      for (let s = 0; s < 30; s++) { this.sweep(L, false); this.sweep(L, true); }
      return;
    }
    const C = this.levels[l + 1], visits = l >= 1 && l <= Multigrid.deep ? Multigrid.visits : 1;
    for (let v = 0; v < visits; v++) {
      this.sweep(L, false);
      team.run(RES, A.n, [A.ptr, A.col, A.val, A.diag, x, b, L.r]);
      team.run(RESTRICT, C.A.n, [L.kp!, L.kids!, L.r, C.b]);
      this.cycle(l + 1);
      team.run(PROLONG, A.n, [L.agg!, x, C.x], [], [Multigrid.overCorrect]);
      this.sweep(L, true);
    }
  }

  /** y = A x for the first level's matrix (x, y: the team's); returns x·y. */
  mul(x: Float64Array, y: Float64Array) {
    const A = this.levels[0].A;
    return this.team.run(MUL, A.n, [A.ptr, A.col, A.val, A.diag, x, y]);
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
 * Conjugate gradients with the multigrid preconditioner (b and x: the team's arrays). Rows with a zero diagonal
 * take no part; with `singular` (no fixed pressure anywhere) b's mean is taken out first and x's mean after.
 * Returns the iterations. A must be the matrix M was built on.
 */
export function mgcg(A: SparseSym, M: Multigrid, b: Float64Array, x: Float64Array, singular: boolean, tol: number, maxIt: number) {
  const n = A.n, team = M.team, w = M.work ??= [team.f64(n), team.f64(n), team.f64(n), team.f64(n)], [r, z, d, q] = w;
  const demean = (v: Float64Array) => {
    let s = 0, k = 0;
    for (let i = 0; i < n; i++) if (A.diag[i]) { s += v[i]; k++; }
    s /= k || 1;
    for (let i = 0; i < n; i++) if (A.diag[i]) v[i] -= s;
  };
  if (singular) demean(b);
  x.fill(0);
  const bn = Math.sqrt(team.run(CG_START, n, [b, r]));
  if (bn === 0) return 0;
  M.apply(r, z);
  if (singular) demean(z);
  let rz = team.run(CG_FIRST, n, [z, d, r]);
  let it = 0;
  for (; it < maxIt; it++) {
    const dq = M.mul(d, q);
    if (!(dq > 0)) break;
    const al = rz / dq;
    const rn = team.run(CG_STEP, n, [x, d, r, q], [], [al]);
    if (Math.sqrt(rn) <= tol * bn) { it++; break; }
    M.apply(r, z);
    if (singular) demean(z);
    const rz2 = team.run(DOT, n, [r, z]);
    const be = rz2 / rz;
    rz = rz2;
    team.run(CG_DIR, n, [d, z], [], [be]);
  }
  if (singular) demean(x);
  return it;
}
