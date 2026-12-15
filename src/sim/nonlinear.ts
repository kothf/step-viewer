// Large-deflection static solve (FR-SOL-040, improvement program item 11a): total Lagrangian kinematics with a
// St Venant–Kirchhoff material on the same cells, basis and Nitsche terms as the linear solve.
//
// The first Piola–Kirchhoff stress is P = F S with F = I + H (H = ∇u), E = ½(FᵀF − I), S = λ tr E I + 2μ E.
// It is split into the linear stress σ(H) = λ tr H I + μ (H + Hᵀ) and the rest Q = P − σ(H), so the linear
// stiffness A (volume, interior faces, supports, everything the linear solve made) stays and only Q is added:
//   R(x) = A x + g(x) − λ f,   g = ∫ Q : ∇v  −  Σ faces ∫ {Q n}·[v]  −  Σ held faces ∫ (P_s Q n)·v
// The symmetric Nitsche terms keep the linear σ(v): consistent, since the exact solution makes the jumps zero.
// Loads are dead loads (they keep their direction and size as the body deforms).
//
// Newton's method with a line search; each step's linear system J δ = −R is solved by restarted GMRES, right-
// preconditioned by a factored tangent (A plus the volume part of the geometric and material tangent), which
// is kept while GMRES needs few iterations. The load goes on in steps that grow when Newton converges quickly
// and halve when it does not.

import { Basis } from "./basis";
import { BlockMatrix } from "./sparse";
import { BlockCholesky } from "./blockchol";
import { pcgSolver } from "./pcg";
import { progress } from "./progress";

/** Numbers per volume point (element, x, y, z, weight), per face point (ea, eb, axis, x, y, z, w) and per held point
 * (element, x, y, z, w, normal 3, P 9). */
const NL_LOG = typeof process !== "undefined" && !!process.env?.NL_LOG;

export const NL_VOL = 5, NL_FACE = 7, NL_HELD = 17;

export interface NlModel {
  /** The linear stiffness (not changed) and the load at factor 1. */
  A: BlockMatrix;
  f: Float64Array;
  /** The linear solution at factor 1. */
  x0: Float64Array;
  /** Highest degree, functions per element, where each element's unknowns start. */
  p: number;
  nbs: ArrayLike<number>;
  elems: { c: ArrayLike<number>; s: number }[];
  /** Lamé constants per element. */
  lam: ArrayLike<number>;
  mu: ArrayLike<number>;
  /** Points grouped by element (volume) or element pair (faces) or support run (held). */
  vol: Float64Array;
  faces: Float64Array;
  held: Float64Array;
  /** A⁻¹ b with the factor the linear solve made. */
  solve: (b: Float64Array) => Float64Array;
  /** Large models: precondition with conjugate gradients on the tangent instead of factoring it. */
  iterative?: boolean;
}

export interface NlOptions {
  /** Relative residual that counts as converged (default 1e-7 of the load). */
  tol?: number;
  /** Newton iterations per step (default 20). */
  maxIter?: number;
  /** Smallest load step (default 1/1024). */
  minStep?: number;
}

export interface NlStep {
  /** Load factor reached (0..1). */
  lambda: number;
  /** Newton iterations and GMRES iterations in all. */
  iters: number;
  inner: number;
  /** Coefficients at this factor (layout of A). */
  x: Float64Array;
}

export interface NlResult {
  x: Float64Array;
  steps: NlStep[];
  /** The load factor reached: 1 unless a step failed after some had converged. */
  reached: number;
  /** Tangent factorisations made. */
  factors: number;
  /** Newton and GMRES iterations in all. */
  newton: number;
  gmres: number;
}

const norm = (v: Float64Array) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; return Math.sqrt(s); };
const dot = (a: Float64Array, b: Float64Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

/**
 * The second Piola–Kirchhoff stress S and the part Q of P = F S beyond the linear stress, from H = ∇u
 * (H[3c + k] = ∂u_c/∂x_k). `S` and `Q` get 9 numbers each.
 */
export function stressParts(H: ArrayLike<number>, lam: number, mu: number, S: Float64Array, Q: Float64Array) {
  // E = ½(H + Hᵀ + HᵀH)
  let trE = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let hh = 0;
    for (let c = 0; c < 3; c++) hh += H[3 * c + i] * H[3 * c + j];
    const e = 0.5 * (H[3 * i + j] + H[3 * j + i] + hh);
    S[3 * i + j] = 2 * mu * e;
    if (i === j) trE += e;
  }
  S[0] += lam * trE; S[4] += lam * trE; S[8] += lam * trE;
  const trH = H[0] + H[4] + H[8];
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) {
    // P = (I + H) S
    let pk = S[3 * c + k];
    for (let m = 0; m < 3; m++) pk += H[3 * c + m] * S[3 * m + k];
    const lin = (c === k ? lam * trH : 0) + mu * (H[3 * c + k] + H[3 * k + c]);
    Q[3 * c + k] = pk - lin;
  }
}

/** Cauchy stress σ = (1/J) F S Fᵀ (6 numbers xx, yy, zz, xy, yz, zx) from H, for the results. */
export function cauchy(H: ArrayLike<number>, lam: number, mu: number, out: Float64Array | number[]) {
  const S = new Float64Array(9), Q = new Float64Array(9), F = new Float64Array(9);
  stressParts(H, lam, mu, S, Q);
  for (let i = 0; i < 9; i++) F[i] = H[i] + (i % 4 === 0 ? 1 : 0);
  const J = F[0] * (F[4] * F[8] - F[5] * F[7]) - F[1] * (F[3] * F[8] - F[5] * F[6]) + F[2] * (F[3] * F[7] - F[4] * F[6]);
  const s = (i: number, j: number) => {
    let v = 0;
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) v += F[3 * i + a] * S[3 * a + b] * F[3 * j + b];
    return v / (J || 1);
  };
  out[0] = s(0, 0); out[1] = s(1, 1); out[2] = s(2, 2); out[3] = s(0, 1); out[4] = s(1, 2); out[5] = s(2, 0);
  return out;
}

const DIFF_TMP = new Float64Array(9);

/** dQ for a change dH at H (both 9 numbers). */
function stressDiff(H: ArrayLike<number>, S: Float64Array, dH: Float64Array, lam: number, mu: number, dQ: Float64Array) {
  // dE = ½(dHᵀF + FᵀdH), F = I + H
  let trdE = 0;
  const dS = dQ, tmp = DIFF_TMP;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let a = 0;
    for (let c = 0; c < 3; c++) {
      const Fci = H[3 * c + i] + (c === i ? 1 : 0), Fcj = H[3 * c + j] + (c === j ? 1 : 0);
      a += dH[3 * c + i] * Fcj + Fci * dH[3 * c + j];
    }
    const de = 0.5 * a;
    tmp[3 * i + j] = 2 * mu * de;
    if (i === j) trdE += de;
  }
  tmp[0] += lam * trdE; tmp[4] += lam * trdE; tmp[8] += lam * trdE;
  const trdH = dH[0] + dH[4] + dH[8];
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) {
    // dP = dH S + F dS
    let v = tmp[3 * c + k];
    for (let m = 0; m < 3; m++) v += dH[3 * c + m] * S[3 * m + k] + H[3 * c + m] * tmp[3 * m + k];
    dS[3 * c + k] = v - ((c === k ? lam * trdH : 0) + mu * (dH[3 * c + k] + dH[3 * k + c]));
  }
}

/** The tangent beyond the linear one: A'[((c·3 + k)·3 + d)·3 + m] = ∂P_ck/∂F_dm − C_ckdm. */
function tangentPart(H: ArrayLike<number>, S: Float64Array, lam: number, mu: number, At: Float64Array) {
  const F = (i: number, j: number) => H[3 * i + j] + (i === j ? 1 : 0);
  const B = new Float64Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += F(i, k) * F(j, k); B[3 * i + j] = s; }
  // the preconditioner only: compressive stress lowered to zero by a Gershgorin shift, so the
  // geometric part cannot make the factored tangent indefinite (Newton itself uses the exact product)
  let shift = 0;
  for (let i = 0; i < 3; i++) {
    let r = S[4 * i];
    for (let j = 0; j < 3; j++) if (j !== i) r -= Math.abs(S[3 * i + j]);
    if (-r > shift) shift = -r;
  }
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) for (let m = 0; m < 3; m++) {
    const dcd = c === d ? 1 : 0, dkm = k === m ? 1 : 0;
    const full = dcd * (S[3 * m + k] + (m === k ? shift : 0)) + lam * F(c, k) * F(d, m) + mu * F(c, m) * F(d, k) + mu * B[3 * c + d] * dkm;
    const lin = lam * (c === k ? 1 : 0) * (d === m ? 1 : 0) + mu * (c === m ? 1 : 0) * (d === k ? 1 : 0) + mu * dcd * dkm;
    At[((c * 3 + k) * 3 + d) * 3 + m] = full - lin;
  }
}

/** Numbers the basis cache may hold (8 bytes each); past it the basis is evaluated at every point each time. */
const NL_CACHE = 32e6;

class NlOps {
  private bas: Basis;
  private H = new Float64Array(9); private H2 = new Float64Array(9);
  private S = new Float64Array(9); private S2 = new Float64Array(9);
  private Q = new Float64Array(9); private Q2 = new Float64Array(9);
  private dH = new Float64Array(9); private dH2 = new Float64Array(9);
  private dQ = new Float64Array(9); private dQ2 = new Float64Array(9);
  private t3 = new Float64Array(3);
  /** Basis values and gradients per point: volume g (3ne), face va (na) ga (3na) vb (nb) gb (3nb), held v (ne) g (3ne). */
  private cv: Float64Array | null = null; private cf: Float64Array | null = null; private ch: Float64Array | null = null;
  /** Scratch when there is no cache. */
  private sv: Float64Array; private sg: Float64Array; private sv2: Float64Array; private sg2: Float64Array;
  constructor(private m: NlModel) {
    this.bas = new Basis(m.p);
    const n = this.bas.n;
    this.sv = new Float64Array(n); this.sg = new Float64Array(3 * n); this.sv2 = new Float64Array(n); this.sg2 = new Float64Array(3 * n);
    const { vol, faces, held, nbs } = m;
    let size = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) size += 3 * nbs[vol[o]];
    for (let o = 0; o < faces.length; o += NL_FACE) size += 4 * (nbs[faces[o]] + nbs[faces[o + 1]]);
    for (let o = 0; o < held.length; o += NL_HELD) size += 4 * nbs[held[o]];
    if (size > NL_CACHE) return;
    const bas = this.bas, el = m.elems;
    const cv = new Float64Array(this.count(vol, NL_VOL, e => 3 * nbs[e]));
    let k = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) {
      const e = vol[o], E = el[e], ne = nbs[e];
      bas.eval(vol[o + 1], vol[o + 2], vol[o + 3], E.c, E.s, ne);
      cv.set(bas.g.subarray(0, 3 * ne), k); k += 3 * ne;
    }
    const cf = new Float64Array(this.count(faces, NL_FACE, (ea, eb) => 4 * (nbs[ea] + nbs[eb])));
    k = 0;
    for (let o = 0; o < faces.length; o += NL_FACE) {
      for (const e of [faces[o], faces[o + 1]]) {
        const E = el[e], ne = nbs[e];
        bas.eval(faces[o + 3], faces[o + 4], faces[o + 5], E.c, E.s, ne);
        cf.set(bas.v.subarray(0, ne), k); k += ne;
        cf.set(bas.g.subarray(0, 3 * ne), k); k += 3 * ne;
      }
    }
    const ch = new Float64Array(this.count(held, NL_HELD, e => 4 * nbs[e]));
    k = 0;
    for (let o = 0; o < held.length; o += NL_HELD) {
      const e = held[o], E = el[e], ne = nbs[e];
      bas.eval(held[o + 1], held[o + 2], held[o + 3], E.c, E.s, ne);
      ch.set(bas.v.subarray(0, ne), k); k += ne;
      ch.set(bas.g.subarray(0, 3 * ne), k); k += 3 * ne;
    }
    this.cv = cv; this.cf = cf; this.ch = ch;
  }

  private count(a: Float64Array, stride: number, per: (e: number, e2: number) => number) {
    let s = 0;
    for (let o = 0; o < a.length; o += stride) s += per(a[o], a[o + 1]);
    return s;
  }

  /** Values and gradients of element e's functions at (x, y, z) into the scratch (no cache). */
  private evalInto(e: number, x: number, y: number, z: number, v: Float64Array, g: Float64Array) {
    const E = this.m.elems[e], ne = this.m.nbs[e];
    this.bas.eval(x, y, z, E.c, E.s, ne);
    v.set(this.bas.v.subarray(0, ne)); g.set(this.bas.g.subarray(0, 3 * ne));
  }

  /** ∇ of the field `x` in element e, gradients at G[go…]. */
  private grad(G: Float64Array, go: number, e: number, x: Float64Array, H: Float64Array) {
    const o = this.m.A.off[e], ne = this.m.nbs[e];
    H.fill(0);
    for (let a = 0; a < ne; a++) {
      const g0 = G[go + 3 * a], g1 = G[go + 3 * a + 1], g2 = G[go + 3 * a + 2];
      for (let c = 0; c < 3; c++) {
        const v = x[o + 3 * a + c];
        if (!v) continue;
        H[3 * c] += v * g0; H[3 * c + 1] += v * g1; H[3 * c + 2] += v * g2;
      }
    }
  }

  /** out[q + 3a + c] += w Σ_k M_ck g_ak. */
  private addVol(G: Float64Array, go: number, ne: number, q: number, w: number, M: Float64Array, out: Float64Array) {
    for (let a = 0; a < ne; a++) {
      const g0 = G[go + 3 * a], g1 = G[go + 3 * a + 1], g2 = G[go + 3 * a + 2];
      out[q + 3 * a] += w * (M[0] * g0 + M[1] * g1 + M[2] * g2);
      out[q + 3 * a + 1] += w * (M[3] * g0 + M[4] * g1 + M[5] * g2);
      out[q + 3 * a + 2] += w * (M[6] * g0 + M[7] * g1 + M[8] * g2);
    }
  }

  /** out[q + 3a + c] += s V_a t_c. */
  private addVal(V: Float64Array, vo: number, ne: number, q: number, s: number, t0: number, t1: number, t2: number, out: Float64Array) {
    for (let a = 0; a < ne; a++) { const u = s * V[vo + a]; out[q + 3 * a] += u * t0; out[q + 3 * a + 1] += u * t1; out[q + 3 * a + 2] += u * t2; }
  }

  /**
   * g(x) into `g` (when given) and dg(x; v) into `jv` (when v is given). Both are added to what the arrays hold.
   */
  apply(x: Float64Array, g: Float64Array | null, v: Float64Array | null, jv: Float64Array | null) {
    const { vol, faces, held, nbs, lam, mu } = this.m, off = this.m.A.off;
    const { H, S, Q, dH, dQ, H2, S2, Q2, dH2, dQ2 } = this;
    const jac = !!(v && jv);
    // volume: row (a, c) += w Σ_k Q_ck g_ak
    let cv = this.cv, k = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) {
      const e = vol[o], w = vol[o + 4], ne = nbs[e], q = off[e];
      let G: Float64Array, go: number;
      if (cv) { G = cv; go = k; k += 3 * ne; }
      else { this.evalInto(e, vol[o + 1], vol[o + 2], vol[o + 3], this.sv, this.sg); G = this.sg; go = 0; }
      this.grad(G, go, e, x, H);
      stressParts(H, lam[e], mu[e], S, Q);
      if (g) this.addVol(G, go, ne, q, w, Q, g);
      if (jac) {
        this.grad(G, go, e, v!, dH);
        stressDiff(H, S, dH, lam[e], mu[e], dQ);
        this.addVol(G, go, ne, q, w, dQ, jv!);
      }
    }
    // interior faces: t = ½(Q_a + Q_b) n, n = e_axis from a to b; row a −= w N_a t, row b += w N_b t
    const cf = this.cf;
    k = 0;
    for (let o = 0; o < faces.length; o += NL_FACE) {
      const ea = faces[o], eb = faces[o + 1], ax = faces[o + 2], w = faces[o + 6];
      const na = nbs[ea], nb2 = nbs[eb], qa = off[ea], qb = off[eb];
      let VA: Float64Array, GA: Float64Array, VB: Float64Array, GB: Float64Array, va: number, ga: number, vb: number, gb: number;
      if (cf) {
        VA = GA = VB = GB = cf;
        va = k; ga = k + na; vb = ga + 3 * na; gb = vb + nb2; k = gb + 3 * nb2;
      } else {
        this.evalInto(ea, faces[o + 3], faces[o + 4], faces[o + 5], this.sv, this.sg);
        this.evalInto(eb, faces[o + 3], faces[o + 4], faces[o + 5], this.sv2, this.sg2);
        VA = this.sv; GA = this.sg; VB = this.sv2; GB = this.sg2; va = ga = vb = gb = 0;
      }
      this.grad(GA, ga, ea, x, H); this.grad(GB, gb, eb, x, H2);
      stressParts(H, lam[ea], mu[ea], S, Q); stressParts(H2, lam[eb], mu[eb], S2, Q2);
      if (g) {
        const t0 = 0.5 * (Q[ax] + Q2[ax]), t1 = 0.5 * (Q[3 + ax] + Q2[3 + ax]), t2 = 0.5 * (Q[6 + ax] + Q2[6 + ax]);
        this.addVal(VA, va, na, qa, -w, t0, t1, t2, g);
        this.addVal(VB, vb, nb2, qb, w, t0, t1, t2, g);
      }
      if (jac) {
        this.grad(GA, ga, ea, v!, dH); this.grad(GB, gb, eb, v!, dH2);
        stressDiff(H, S, dH, lam[ea], mu[ea], dQ); stressDiff(H2, S2, dH2, lam[eb], mu[eb], dQ2);
        const t0 = 0.5 * (dQ[ax] + dQ2[ax]), t1 = 0.5 * (dQ[3 + ax] + dQ2[3 + ax]), t2 = 0.5 * (dQ[6 + ax] + dQ2[6 + ax]);
        this.addVal(VA, va, na, qa, -w, t0, t1, t2, jv!);
        this.addVal(VB, vb, nb2, qb, w, t0, t1, t2, jv!);
      }
    }
    // held faces: row a −= w N_a (P Q n)
    const ch = this.ch, t = this.t3;
    k = 0;
    for (let o = 0; o < held.length; o += NL_HELD) {
      const e = held[o], w = held[o + 4], ne = nbs[e], q = off[e];
      const n0 = held[o + 5], n1 = held[o + 6], n2 = held[o + 7];
      let V: Float64Array, G: Float64Array, vo: number, go: number;
      if (ch) { V = G = ch; vo = k; go = k + ne; k += 4 * ne; }
      else { this.evalInto(e, held[o + 1], held[o + 2], held[o + 3], this.sv, this.sg); V = this.sv; G = this.sg; vo = go = 0; }
      this.grad(G, go, e, x, H);
      stressParts(H, lam[e], mu[e], S, Q);
      const put = (M: Float64Array, out: Float64Array) => {
        const u0 = M[0] * n0 + M[1] * n1 + M[2] * n2, u1 = M[3] * n0 + M[4] * n1 + M[5] * n2, u2 = M[6] * n0 + M[7] * n1 + M[8] * n2;
        for (let c = 0; c < 3; c++) t[c] = held[o + 8 + 3 * c] * u0 + held[o + 9 + 3 * c] * u1 + held[o + 10 + 3 * c] * u2;
        this.addVal(V, vo, ne, q, -w, t[0], t[1], t[2], out);
      };
      if (g) put(Q, g);
      if (jac) {
        this.grad(G, go, e, v!, dH);
        stressDiff(H, S, dH, lam[e], mu[e], dQ);
        put(dQ, jv!);
      }
    }
  }

  /** A copy of A with the volume tangent at x added to its diagonal blocks (symmetric). */
  tangent(x: Float64Array): BlockMatrix {
    const A = this.m.A, T = new BlockMatrix(A.nel, A.ms);
    for (const [k, B] of A.blocks) {
      const a = Math.floor(k / A.nel), b = k - a * A.nel;
      T.block(a, b).set(B);
    }
    const { vol, nbs, lam, mu } = this.m, { H, S, Q } = this;
    const At = new Float64Array(81), Tc = new Float64Array(27 * Math.max(...Array.from(nbs)));
    const cv = this.cv;
    let k = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) {
      const e = vol[o], w = vol[o + 4], ne = nbs[e], me = 3 * ne, K = T.block(e, e);
      let G: Float64Array, go: number;
      if (cv) { G = cv; go = k; k += 3 * ne; }
      else { this.evalInto(e, vol[o + 1], vol[o + 2], vol[o + 3], this.sv, this.sg); G = this.sg; go = 0; }
      this.grad(G, go, e, x, H);
      stressParts(H, lam[e], mu[e], S, Q);
      tangentPart(H, S, lam[e], mu[e], At);
      // Tc[a][c][d][m] = Σ_k g_ak A'_ckdm
      for (let a = 0; a < ne; a++) {
        const g0 = G[go + 3 * a], g1 = G[go + 3 * a + 1], g2 = G[go + 3 * a + 2];
        for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) for (let m = 0; m < 3; m++)
          Tc[27 * a + 9 * c + 3 * d + m] = g0 * At[((c * 3) * 3 + d) * 3 + m] + g1 * At[((c * 3 + 1) * 3 + d) * 3 + m] + g2 * At[((c * 3 + 2) * 3 + d) * 3 + m];
      }
      for (let a = 0; a < ne; a++) for (let c = 0; c < 3; c++) {
        const row = (3 * a + c) * me, to = 27 * a + 9 * c;
        for (let b = 0; b < ne; b++) {
          const h0 = G[go + 3 * b], h1 = G[go + 3 * b + 1], h2 = G[go + 3 * b + 2];
          for (let d = 0; d < 3; d++) K[row + 3 * b + d] += w * (Tc[to + 3 * d] * h0 + Tc[to + 3 * d + 1] * h1 + Tc[to + 3 * d + 2] * h2);
        }
      }
    }
    this.surfaceTangent(x, T);
    return T;
  }

  /**
   * The face and held-face parts of the tangent (the {dQ n}·[v] consistency terms), made symmetric (½(K + Kᵀ)), so
   * the preconditioner follows the body's rotation across faces too; GMRES works with the true operator.
   */
  private surfaceTangent(x: Float64Array, T: BlockMatrix) {
    const { faces, held, nbs, lam, mu } = this.m, { H, S, Q, H2, S2, Q2 } = this;
    const nmax = Math.max(...Array.from(nbs));
    const At = new Float64Array(81), At2 = new Float64Array(81), Wa = new Float64Array(9 * nmax), Wb = new Float64Array(9 * nmax);
    /** W[9j + 3c + d] = Σ_m At[c, ax, d, m] g_jm. */
    const along = (M: Float64Array, G: Float64Array, go: number, ne: number, ax: number, W: Float64Array) => {
      for (let j = 0; j < ne; j++) {
        const g0 = G[go + 3 * j], g1 = G[go + 3 * j + 1], g2 = G[go + 3 * j + 2];
        for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) {
          const b = ((c * 3 + ax) * 3 + d) * 3;
          W[9 * j + 3 * c + d] = M[b] * g0 + M[b + 1] * g1 + M[b + 2] * g2;
        }
      }
    };
    /** Rows of element r (values V at vo, factor s) against columns of element t (W): half into (r, t), half into (t, r). */
    const put = (r: number, V: Float64Array, vo: number, s: number, t: number, W: Float64Array) => {
      const nr = nbs[r], nt = nbs[t], mr = 3 * nr, mt = 3 * nt, B = T.block(r, t), Bt = T.block(t, r);
      for (let i = 0; i < nr; i++) {
        const u = 0.5 * s * V[vo + i];
        if (!u) continue;
        for (let c = 0; c < 3; c++) {
          const row = 3 * i + c;
          for (let j = 0; j < nt; j++) for (let d = 0; d < 3; d++) {
            const val = u * W[9 * j + 3 * c + d], col = 3 * j + d;
            B[row * mt + col] += val;
            Bt[col * mr + row] += val;
          }
        }
      }
    };
    const cf = this.cf;
    let k = 0;
    for (let o = 0; o < faces.length; o += NL_FACE) {
      const ea = faces[o], eb = faces[o + 1], ax = faces[o + 2], w = faces[o + 6];
      const na = nbs[ea], nb2 = nbs[eb];
      let VA: Float64Array, GA: Float64Array, VB: Float64Array, GB: Float64Array, va: number, ga: number, vb: number, gb: number;
      if (cf) {
        VA = GA = VB = GB = cf;
        va = k; ga = k + na; vb = ga + 3 * na; gb = vb + nb2; k = gb + 3 * nb2;
      } else {
        this.evalInto(ea, faces[o + 3], faces[o + 4], faces[o + 5], this.sv, this.sg);
        this.evalInto(eb, faces[o + 3], faces[o + 4], faces[o + 5], this.sv2, this.sg2);
        VA = this.sv; GA = this.sg; VB = this.sv2; GB = this.sg2; va = ga = vb = gb = 0;
      }
      this.grad(GA, ga, ea, x, H); this.grad(GB, gb, eb, x, H2);
      stressParts(H, lam[ea], mu[ea], S, Q); stressParts(H2, lam[eb], mu[eb], S2, Q2);
      tangentPart(H, S, lam[ea], mu[ea], At); tangentPart(H2, S2, lam[eb], mu[eb], At2);
      along(At, GA, ga, na, ax, Wa); along(At2, GB, gb, nb2, ax, Wb);
      // row a −= w N_a ½(dQ_a + dQ_b) n, row b += the same
      put(ea, VA, va, -0.5 * w, ea, Wa); put(ea, VA, va, -0.5 * w, eb, Wb);
      put(eb, VB, vb, 0.5 * w, ea, Wa); put(eb, VB, vb, 0.5 * w, eb, Wb);
    }
    const ch = this.ch;
    k = 0;
    for (let o = 0; o < held.length; o += NL_HELD) {
      const e = held[o], w = held[o + 4], ne = nbs[e];
      const n = [held[o + 5], held[o + 6], held[o + 7]];
      let V: Float64Array, G: Float64Array, vo: number, go: number;
      if (ch) { V = G = ch; vo = k; go = k + ne; k += 4 * ne; }
      else { this.evalInto(e, held[o + 1], held[o + 2], held[o + 3], this.sv, this.sg); V = this.sv; G = this.sg; vo = go = 0; }
      this.grad(G, go, e, x, H);
      stressParts(H, lam[e], mu[e], S, Q);
      tangentPart(H, S, lam[e], mu[e], At);
      // M[c', d, m] = Σ_k At[c', k, d, m] n_k, then W[j][c][d] = Σ_c' P[c, c'] Σ_m M[c', d, m] g_jm
      Wb.fill(0);
      for (let j = 0; j < ne; j++) {
        const g = [G[go + 3 * j], G[go + 3 * j + 1], G[go + 3 * j + 2]];
        for (let cp = 0; cp < 3; cp++) for (let d = 0; d < 3; d++) {
          let u = 0;
          for (let kk = 0; kk < 3; kk++) for (let m = 0; m < 3; m++) u += At[((cp * 3 + kk) * 3 + d) * 3 + m] * n[kk] * g[m];
          for (let c = 0; c < 3; c++) Wb[9 * j + 3 * c + d] += held[o + 8 + 3 * c + cp] * u;
        }
      }
      put(e, V, vo, -w, e, Wb);
    }
  }
}

type Prec = { solve: (b: Float64Array) => Float64Array; free: () => void };

/**
 * Restarted GMRES, right-preconditioned, for J δ = b from δ = 0. Returns δ, the iterations and whether the
 * residual fell below `tol` · |b|.
 */
function gmres(J: (v: Float64Array, out: Float64Array) => void, M: (v: Float64Array) => Float64Array, b: Float64Array, tol: number, restart: number, maxIt: number) {
  const n = b.length, x = new Float64Array(n), bn = norm(b);
  let its = 0;
  if (!(bn > 0)) return { x, its, ok: true };
  const r = b.slice(), w = new Float64Array(n);
  for (;;) {
    let beta = norm(r);
    if (beta <= tol * bn || its >= maxIt) return { x, its, ok: beta <= tol * bn };
    const V: Float64Array[] = [r.map(v => v / beta)], Z: Float64Array[] = [];
    const Hh = new Float64Array((restart + 1) * restart), cs = new Float64Array(restart), sn = new Float64Array(restart), s = new Float64Array(restart + 1);
    s[0] = beta;
    let k = 0;
    for (; k < restart && its < maxIt; k++, its++) {
      const z = M(V[k]);
      Z.push(z);
      J(z, w);
      for (let i = 0; i <= k; i++) { const h = dot(w, V[i]); Hh[i * restart + k] = h; for (let j = 0; j < n; j++) w[j] -= h * V[i][j]; }
      const hn = norm(w);
      Hh[(k + 1) * restart + k] = hn;
      V.push(w.map(v => v / (hn || 1)));
      for (let i = 0; i < k; i++) {
        const a = Hh[i * restart + k], c = Hh[(i + 1) * restart + k];
        Hh[i * restart + k] = cs[i] * a + sn[i] * c; Hh[(i + 1) * restart + k] = -sn[i] * a + cs[i] * c;
      }
      const a = Hh[k * restart + k], c = Hh[(k + 1) * restart + k], d = Math.hypot(a, c) || 1;
      cs[k] = a / d; sn[k] = c / d;
      Hh[k * restart + k] = d; Hh[(k + 1) * restart + k] = 0;
      s[k + 1] = -sn[k] * s[k]; s[k] = cs[k] * s[k];
      if (Math.abs(s[k + 1]) <= tol * bn || !(hn > 0)) { k++; its++; break; }
    }
    // back substitution, then x += Z y
    const y = new Float64Array(k);
    for (let i = k - 1; i >= 0; i--) { let v = s[i]; for (let j = i + 1; j < k; j++) v -= Hh[i * restart + j] * y[j]; y[i] = v / (Hh[i * restart + i] || 1); }
    for (let i = 0; i < k; i++) for (let j = 0; j < n; j++) x[j] += y[i] * Z[i][j];
    // true residual for the restart
    J(x, w);
    for (let j = 0; j < n; j++) r[j] = b[j] - w[j];
  }
}

/** The large-deflection solve. Throws E-SIM-NLSTEP when not even the smallest first step converges. */
export function solveNonlinear(model: NlModel, opts: NlOptions = {}): NlResult {
  const ops = new NlOps(model), A = model.A, f = model.f, n = f.length;
  const tol = opts.tol ?? 1e-7, maxIter = opts.maxIter ?? 20, minStep = opts.minStep ?? 1 / 1024;
  const fn = norm(f) || 1;
  const Ax = new Float64Array(n), gx = new Float64Array(n);
  /** R = A x + g(x) − λ f. */
  const residual = (x: Float64Array, lambda: number, R: Float64Array) => {
    A.mul(x, Ax); gx.fill(0); ops.apply(x, gx, null, null);
    for (let i = 0; i < n; i++) R[i] = Ax[i] + gx[i] - lambda * f[i];
    return norm(R);
  };
  let factors = 0, newton = 0, inner = 0;
  // the preconditioner: A⁻¹ at first, a factored tangent once GMRES needs many iterations
  let prec: Prec = { solve: model.solve, free: () => {} };
  const refactor = (x: Float64Array) => {
    const T = ops.tangent(x);
    let next: Prec | null = null;
    try {
      if (model.iterative) {
        const S = pcgSolver(T, { coarse: 3 * 4, tol: 1e-6 });
        next = { solve: b => S.solve(b).x, free: () => {} };
      } else {
        const L = new BlockCholesky(T);
        next = { solve: b => L.solve(b), free: () => L.release() };
      }
      factors++;
    } catch (e) {
      if (!String((e as Error).message).startsWith("E-SIM-SINGULAR")) throw e;
      // the face terms under large turns can leave the tangent indefinite: keep the one before
      if (NL_LOG) console.log("nl tangent not positive: kept the preconditioner before");
    }
    if (next) { prec.free(); prec = next; }
  };
  const xv = new Float64Array(n);
  const J = (v: Float64Array, out: Float64Array) => { A.mul(v, out); ops.apply(xv, null, v, out); };

  // how far from linear the full load is: the first step's size
  const g0 = new Float64Array(n);
  ops.apply(model.x0, g0, null, null);
  const ratio = norm(g0) / fn;
  let dl = Math.min(1, Math.max(1 / 64, ratio > 0 ? 0.05 / ratio : 1));
  const steps: NlStep[] = [];
  let x = new Float64Array(n), lam = 0, prevX: Float64Array | null = null, prevDl = 0;
  const R = new Float64Array(n), Rt = new Float64Array(n), xt = new Float64Array(n);
  while (lam < 1 - 1e-12) {
    const target = Math.min(1, lam + dl), d = target - lam;
    // predictor: the linear solution on the first step, else the secant through the last two
    const x1 = new Float64Array(n);
    if (!steps.length) for (let i = 0; i < n; i++) x1[i] = target * model.x0[i];
    else if (prevX) for (let i = 0; i < n; i++) x1[i] = x[i] + (x[i] - prevX[i]) * (d / prevDl);
    else x1.set(x);
    let rn = residual(x1, target, R), ok = false, its = 0, inn = 0;
    const lf = target * fn;
    for (; its < maxIter; its++) {
      if (rn <= tol * lf) { ok = true; break; }
      xv.set(x1);
      const b = R.map(v => -v);
      // a fresh tangent at the start of each step; Eisenstat–Walker: solve only as far as Newton can use
      if (its === 0 && steps.length) refactor(x1);
      const eta = Math.min(1e-2, Math.max(1e-6, rn / lf));
      let r = gmres(J, prec.solve, b, eta, 40, 200);
      inn += r.its;
      if (!r.ok || r.its > 10) {
        refactor(x1);
        if (!r.ok) { r = gmres(J, prec.solve, b, eta, 40, 200); inn += r.its; }
      }
      // line search on |R|
      let t = 1, rt = 0;
      for (let k = 0; k < 8; k++, t *= 0.5) {
        for (let i = 0; i < n; i++) xt[i] = x1[i] + t * r.x[i];
        rt = residual(xt, target, Rt);
        if (rt < (1 - 1e-4 * t) * rn) break;
      }
      if (!(rt < rn)) break;
      x1.set(xt); R.set(Rt); rn = rt;
      if (NL_LOG) console.log(`nl λ ${target.toFixed(4)} it ${its} |R|/|f| ${(rn / lf).toExponential(2)} t ${t} gmres ${r.its}`);
      const dx = norm(r.x) * t, xn = norm(x1);
      if (dx <= 1e-10 * xn && rn <= 1e3 * tol * lf) { ok = true; its++; break; }
    }
    newton += its; inner += inn;
    if (!ok || !(rn === rn)) {
      if (d / 2 < minStep) {
        if (!steps.length) { prec.free(); throw new Error("E-SIM-NLSTEP"); }
        break;
      }
      dl = d / 2;
      continue;
    }
    prevX = x; prevDl = d;
    x = x1; lam = target;
    steps.push({ lambda: lam, iters: its, inner: inn, x: x.slice() });
    progress("nonlinear", lam, 1);
    if (its <= 5) dl = Math.min(1, 2 * d);
    else if (its > 8) dl = Math.max(minStep, d / 2);
    else dl = d;
  }
  prec.free();
  return { x, steps, reached: lam, factors, newton, gmres: inner };
}
