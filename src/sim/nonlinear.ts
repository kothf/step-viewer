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

/** Numbers per volume point (element, x, y, z, weight), per face point (ea, eb, normal 3 from a to b, x, y, z, w) and per held point
 * (element, x, y, z, w, normal 3, P 9). */
const NL_LOG = typeof process !== "undefined" && !!process.env?.NL_LOG;

export const NL_VOL = 5, NL_FACE = 9, NL_HELD = 17;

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
  /** Large deflection (default true); false = small strains, so only the material is nonlinear. */
  geo?: boolean;
  /** Yield stress per element (MPa, 0 or absent = elastic) and the hardening modulus H' = E·Et/(E − Et) (0 = perfectly plastic). */
  sy?: ArrayLike<number>;
  hp?: ArrayLike<number>;
}

export interface NlOptions {
  /** Relative residual that counts as converged (default 1e-7 of the load). */
  tol?: number;
  /** Newton iterations per step (default 20). */
  maxIter?: number;
  /** Smallest load step (default 1/1024). */
  minStep?: number;
  /** Largest load step (default 1; plasticity 1/8, so the load-deflection curve is traced). */
  maxStep?: number;
  /** Called after each converged step with the history up to it, so results can be read at that load. */
  onStep?: (lambda: number, x: Float64Array, cauchyAt: NlResult["cauchyAt"], at: NlResult["at"]) => void;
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
  /**
   * The stress at a point of element e with displacement gradient H, from the nearest material point's history:
   * S (the stress conjugate to the strain: second Piola–Kirchhoff, or Cauchy with small strains) and Q = P − σ_lin(H).
   * Returns the equivalent plastic strain there.
   */
  at: (e: number, x: number, y: number, z: number, H: ArrayLike<number>, S: Float64Array, Q: Float64Array) => number;
  /** Cauchy stress (xx, yy, zz, xy, yz, zx) at a point the same way. */
  cauchyAt: (e: number, x: number, y: number, z: number, H: ArrayLike<number>, out: Float64Array | number[]) => Float64Array | number[];
  /** With plasticity: material points that have yielded, of all, and the largest equivalent plastic strain. */
  plastic?: { yielded: number; sites: number; peq: number };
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

/** Numbers of material state per material point: plastic strain (xx, yy, zz, xy, yz, zx, tensor parts) and α. */
export const NL_STATE = 7;
const MAT_E = new Float64Array(9), MAT_N = new Float64Array(9);

/**
 * The material at one point: S (conjugate to the strain: second Piola–Kirchhoff with large deflection, else the
 * small-strain stress), Q = P − σ_lin(H) and the tangent descriptor D (12 numbers: a, b, c, N 9) with
 * dS = a tr(dE) I + 2b dE − c (N:dE) N. Von Mises plasticity with linear hardening by radial return from the
 * state at st[so…] (none = elastic); with `wr` the new state goes to wr[wo…] (may be the same place).
 * Returns the plastic strain added here (Δp).
 */
export function material(H: ArrayLike<number>, geo: boolean, lam: number, mu: number, sy: number, hp: number,
  st: Float64Array | null, so: number, S: Float64Array, Q: Float64Array, D: Float64Array, wr: Float64Array | null, wo: number) {
  const E = MAT_E;
  for (let i = 0; i < 3; i++) for (let j = i; j < 3; j++) {
    let hh = 0;
    if (geo) for (let c = 0; c < 3; c++) hh += H[3 * c + i] * H[3 * c + j];
    const e = 0.5 * (H[3 * i + j] + H[3 * j + i] + hh);
    E[3 * i + j] = e; E[3 * j + i] = e;
  }
  let dp = 0;
  D[2] = 0;
  if (sy > 0 && st) {
    const p0 = st[so], p1 = st[so + 1], p2 = st[so + 2], p3 = st[so + 3], p4 = st[so + 4], p5 = st[so + 5], al = st[so + 6];
    // elastic strain
    E[0] -= p0; E[4] -= p1; E[8] -= p2;
    E[1] -= p3; E[3] -= p3; E[5] -= p4; E[7] -= p4; E[2] -= p5; E[6] -= p5;
    const kap = lam + 2 * mu / 3, tr = E[0] + E[4] + E[8];
    const N = MAT_N;
    let ss = 0;
    for (let i = 0; i < 9; i++) { const s = 2 * mu * (E[i] - (i % 4 === 0 ? tr / 3 : 0)); N[i] = s; ss += s * s; }
    const q = Math.sqrt(1.5 * ss), fy = sy + hp * al;
    let th = 1;
    if (q > fy * (1 + 1e-12)) {
      dp = (q - fy) / (3 * mu + hp);
      th = 1 - 3 * mu * dp / q;
      const sn = Math.sqrt(ss);
      D[2] = 2 * mu * (1 / (1 + hp / (3 * mu)) - (1 - th));
      for (let i = 0; i < 9; i++) { D[3 + i] = N[i] / sn; S[i] = th * N[i] + (i % 4 === 0 ? kap * tr : 0); }
      if (wr) {
        const r = Math.sqrt(1.5) * dp / sn;
        wr[wo] = p0 + r * N[0]; wr[wo + 1] = p1 + r * N[4]; wr[wo + 2] = p2 + r * N[8];
        wr[wo + 3] = p3 + r * N[1]; wr[wo + 4] = p4 + r * N[5]; wr[wo + 5] = p5 + r * N[2]; wr[wo + 6] = al + dp;
      }
    } else {
      for (let i = 0; i < 9; i++) S[i] = N[i] + (i % 4 === 0 ? kap * tr : 0);
      if (wr && wr !== st) for (let i = 0; i < NL_STATE; i++) wr[wo + i] = st[so + i];
    }
    D[0] = kap - 2 * mu * th / 3; D[1] = mu * th;
  } else {
    const tr = E[0] + E[4] + E[8];
    for (let i = 0; i < 9; i++) S[i] = 2 * mu * E[i] + (i % 4 === 0 ? lam * tr : 0);
    D[0] = lam; D[1] = mu;
  }
  const trH = H[0] + H[4] + H[8];
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) {
    let pk = S[3 * c + k];
    if (geo) for (let m = 0; m < 3; m++) pk += H[3 * c + m] * S[3 * m + k];
    Q[3 * c + k] = pk - ((c === k ? lam * trH : 0) + mu * (H[3 * c + k] + H[3 * k + c]));
  }
  return dp;
}

/** dQ for a change dH at H with the tangent descriptor D (see `material`). */
function stressDiffD(H: ArrayLike<number>, S: Float64Array, D: Float64Array, geo: boolean, dH: Float64Array, lam: number, mu: number, dQ: Float64Array) {
  const tmp = DIFF_TMP;
  let trdE = 0, nde = 0;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let a = dH[3 * i + j] + dH[3 * j + i];
    if (geo) for (let c = 0; c < 3; c++) a += dH[3 * c + i] * H[3 * c + j] + H[3 * c + i] * dH[3 * c + j];
    const de = 0.5 * a;
    tmp[3 * i + j] = 2 * D[1] * de;
    if (i === j) trdE += de;
    nde += D[3 + 3 * i + j] * de;
  }
  const c2 = D[2] * nde;
  for (let i = 0; i < 9; i++) tmp[i] += (i % 4 === 0 ? D[0] * trdE : 0) - (c2 ? c2 * D[3 + i] : 0);
  const trdH = dH[0] + dH[4] + dH[8];
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) {
    let v = tmp[3 * c + k];
    if (geo) for (let m = 0; m < 3; m++) v += dH[3 * c + m] * S[3 * m + k] + H[3 * c + m] * tmp[3 * m + k];
    dQ[3 * c + k] = v - ((c === k ? lam * trdH : 0) + mu * (dH[3 * c + k] + dH[3 * k + c]));
  }
}

const TAN_B = new Float64Array(9), TAN_FN = new Float64Array(9), TAN_F = new Float64Array(9);

/** The tangent beyond the linear one with descriptor D: At[((c·3 + k)·3 + d)·3 + m] = ∂P_ck/∂F_dm − C_ckdm. */
function tangentD(H: ArrayLike<number>, S: Float64Array, D: Float64Array, geo: boolean, lam: number, mu: number, At: Float64Array) {
  const F = TAN_F, B = TAN_B, FN = TAN_FN;
  for (let i = 0; i < 9; i++) F[i] = geo ? H[i] + (i % 4 === 0 ? 1 : 0) : (i % 4 === 0 ? 1 : 0);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    let s = 0, t = 0;
    for (let k = 0; k < 3; k++) { s += F[3 * i + k] * F[3 * j + k]; t += F[3 * i + k] * D[3 + 3 * k + j]; }
    B[3 * i + j] = s; FN[3 * i + j] = t;
  }
  let shift = 0;
  if (geo) for (let i = 0; i < 3; i++) {
    let r = S[4 * i];
    for (let j = 0; j < 3; j++) if (j !== i) r -= Math.abs(S[3 * i + j]);
    if (-r > shift) shift = -r;
  }
  const la = D[0], mp = D[1], b = D[2];
  for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) for (let m = 0; m < 3; m++) {
    const dcd = c === d ? 1 : 0, dkm = k === m ? 1 : 0;
    let full = la * F[3 * c + k] * F[3 * d + m] + mp * (F[3 * c + m] * F[3 * d + k] + B[3 * c + d] * dkm) - b * FN[3 * c + k] * FN[3 * d + m];
    if (geo) full += dcd * (S[3 * m + k] + (m === k ? shift : 0));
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
  private D = new Float64Array(12); private D2 = new Float64Array(12);
  private geo: boolean;
  /** Committed material state per point (NL_STATE each; null = elastic everywhere): volume, then face sides, then held. */
  st: Float64Array | null = null;
  readonly nV: number; readonly nF: number; readonly nH: number;
  /** Basis values and gradients per point: volume g (3ne), face va (na) ga (3na) vb (nb) gb (3nb), held v (ne) g (3ne). */
  private cv: Float64Array | null = null; private cf: Float64Array | null = null; private ch: Float64Array | null = null;
  /** Scratch when there is no cache. */
  private sv: Float64Array; private sg: Float64Array; private sv2: Float64Array; private sg2: Float64Array;
  constructor(private m: NlModel) {
    this.bas = new Basis(m.p);
    this.geo = m.geo !== false;
    this.nV = m.vol.length / NL_VOL; this.nF = m.faces.length / NL_FACE; this.nH = m.held.length / NL_HELD;
    if (m.sy && Array.from(m.sy).some(v => v > 0)) this.st = new Float64Array(NL_STATE * (this.nV + 2 * this.nF + this.nH));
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
        bas.eval(faces[o + 5], faces[o + 6], faces[o + 7], E.c, E.s, ne);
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

  /** The material at point `site` of element e (committed state; `wr` = write the new state in place). */
  mat(e: number, site: number, H: ArrayLike<number>, S: Float64Array, Q: Float64Array, D: Float64Array, wr = false) {
    const m = this.m, sy = m.sy ? m.sy[e] : 0;
    return material(H, this.geo, m.lam[e], m.mu[e], sy, m.hp ? m.hp[e] : 0, this.st, NL_STATE * site, S, Q, D, wr ? this.st : null, NL_STATE * site);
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
  apply(x: Float64Array, g: Float64Array | null, v: Float64Array | null, jv: Float64Array | null, wr = false) {
    const { vol, faces, held, nbs, lam, mu } = this.m, off = this.m.A.off;
    const { H, S, Q, dH, dQ, H2, S2, Q2, dH2, dQ2, D, D2 } = this;
    const jac = !!(v && jv);
    // volume: row (a, c) += w Σ_k Q_ck g_ak
    let cv = this.cv, k = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) {
      const e = vol[o], w = vol[o + 4], ne = nbs[e], q = off[e];
      let G: Float64Array, go: number;
      if (cv) { G = cv; go = k; k += 3 * ne; }
      else { this.evalInto(e, vol[o + 1], vol[o + 2], vol[o + 3], this.sv, this.sg); G = this.sg; go = 0; }
      this.grad(G, go, e, x, H);
      this.mat(e, o / NL_VOL, H, S, Q, D, wr);
      if (g) this.addVol(G, go, ne, q, w, Q, g);
      if (jac) {
        this.grad(G, go, e, v!, dH);
        stressDiffD(H, S, D, this.geo, dH, lam[e], mu[e], dQ);
        this.addVol(G, go, ne, q, w, dQ, jv!);
      }
    }
    // interior faces and bonded joins: t = ½(Q_a + Q_b) n, n from a to b; row a −= w N_a t, row b += w N_b t
    const cf = this.cf;
    k = 0;
    for (let o = 0; o < faces.length; o += NL_FACE) {
      const ea = faces[o], eb = faces[o + 1], n0 = faces[o + 2], n1 = faces[o + 3], n2 = faces[o + 4], w = faces[o + 8];
      const na = nbs[ea], nb2 = nbs[eb], qa = off[ea], qb = off[eb];
      let VA: Float64Array, GA: Float64Array, VB: Float64Array, GB: Float64Array, va: number, ga: number, vb: number, gb: number;
      if (cf) {
        VA = GA = VB = GB = cf;
        va = k; ga = k + na; vb = ga + 3 * na; gb = vb + nb2; k = gb + 3 * nb2;
      } else {
        this.evalInto(ea, faces[o + 5], faces[o + 6], faces[o + 7], this.sv, this.sg);
        this.evalInto(eb, faces[o + 5], faces[o + 6], faces[o + 7], this.sv2, this.sg2);
        VA = this.sv; GA = this.sg; VB = this.sv2; GB = this.sg2; va = ga = vb = gb = 0;
      }
      this.grad(GA, ga, ea, x, H); this.grad(GB, gb, eb, x, H2);
      const fs = this.nV + 2 * (o / NL_FACE); this.mat(ea, fs, H, S, Q, D, wr); this.mat(eb, fs + 1, H2, S2, Q2, D2, wr);
      if (g) {
        const t0 = 0.5 * ((Q[0] + Q2[0]) * n0 + (Q[1] + Q2[1]) * n1 + (Q[2] + Q2[2]) * n2);
        const t1 = 0.5 * ((Q[3] + Q2[3]) * n0 + (Q[4] + Q2[4]) * n1 + (Q[5] + Q2[5]) * n2);
        const t2 = 0.5 * ((Q[6] + Q2[6]) * n0 + (Q[7] + Q2[7]) * n1 + (Q[8] + Q2[8]) * n2);
        this.addVal(VA, va, na, qa, -w, t0, t1, t2, g);
        this.addVal(VB, vb, nb2, qb, w, t0, t1, t2, g);
      }
      if (jac) {
        this.grad(GA, ga, ea, v!, dH); this.grad(GB, gb, eb, v!, dH2);
        stressDiffD(H, S, D, this.geo, dH, lam[ea], mu[ea], dQ); stressDiffD(H2, S2, D2, this.geo, dH2, lam[eb], mu[eb], dQ2);
        const t0 = 0.5 * ((dQ[0] + dQ2[0]) * n0 + (dQ[1] + dQ2[1]) * n1 + (dQ[2] + dQ2[2]) * n2);
        const t1 = 0.5 * ((dQ[3] + dQ2[3]) * n0 + (dQ[4] + dQ2[4]) * n1 + (dQ[5] + dQ2[5]) * n2);
        const t2 = 0.5 * ((dQ[6] + dQ2[6]) * n0 + (dQ[7] + dQ2[7]) * n1 + (dQ[8] + dQ2[8]) * n2);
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
      this.mat(e, this.nV + 2 * this.nF + o / NL_HELD, H, S, Q, D, wr);
      const put = (M: Float64Array, out: Float64Array) => {
        const u0 = M[0] * n0 + M[1] * n1 + M[2] * n2, u1 = M[3] * n0 + M[4] * n1 + M[5] * n2, u2 = M[6] * n0 + M[7] * n1 + M[8] * n2;
        for (let c = 0; c < 3; c++) t[c] = held[o + 8 + 3 * c] * u0 + held[o + 9 + 3 * c] * u1 + held[o + 10 + 3 * c] * u2;
        this.addVal(V, vo, ne, q, -w, t[0], t[1], t[2], out);
      };
      if (g) put(Q, g);
      if (jac) {
        this.grad(G, go, e, v!, dH);
        stressDiffD(H, S, D, this.geo, dH, lam[e], mu[e], dQ);
        put(dQ, jv!);
      }
    }
  }

  /** Takes the material state at x as the committed one (after a converged step). */
  commit(x: Float64Array) { if (this.st) this.apply(x, null, null, null, true); }

  private byElem: Int32Array[] | null = null;
  /** The volume point of element e nearest (x, y, z) (−1 when it has none). */
  nearest(e: number, x: number, y: number, z: number) {
    const vol = this.m.vol;
    if (!this.byElem) {
      const lists: number[][] = [];
      for (let o = 0; o < vol.length; o += NL_VOL) (lists[vol[o]] ??= []).push(o / NL_VOL);
      this.byElem = [];
      for (let i = 0; i < lists.length; i++) if (lists[i]) this.byElem[i] = Int32Array.from(lists[i]);
    }
    const l = this.byElem[e];
    if (!l) return -1;
    let best = -1, bd = Infinity;
    for (let i = 0; i < l.length; i++) {
      const o = NL_VOL * l[i], d = (vol[o + 1] - x) ** 2 + (vol[o + 2] - y) ** 2 + (vol[o + 3] - z) ** 2;
      if (d < bd) { bd = d; best = l[i]; }
    }
    return best;
  }

  /** The material at a point of element e from the nearest volume point's committed state. Returns its plastic strain α. */
  at(e: number, x: number, y: number, z: number, H: ArrayLike<number>, S: Float64Array, Q: Float64Array) {
    const site = this.st ? this.nearest(e, x, y, z) : -1;
    if (site < 0) {
      const m = this.m;
      material(H, this.geo, m.lam[e], m.mu[e], 0, 0, null, 0, S, Q, this.D, null, 0);
      return 0;
    }
    this.mat(e, site, H, S, Q, this.D);
    return this.st![NL_STATE * site + 6];
  }

  /** Points that have yielded (volume points), of all, and the largest α. */
  plastic() {
    const st = this.st;
    if (!st) return undefined;
    let yielded = 0, peq = 0;
    for (let i = 0; i < this.nV; i++) { const a = st[NL_STATE * i + 6]; if (a > 0) { yielded++; if (a > peq) peq = a; } }
    return { yielded, sites: this.nV, peq };
  }

  get large() { return this.geo; }

  /** A copy of A with the volume tangent at x added to its diagonal blocks (symmetric). */
  tangent(x: Float64Array): BlockMatrix {
    const A = this.m.A, T = new BlockMatrix(A.nel, A.ms);
    for (const [k, B] of A.blocks) {
      const a = Math.floor(k / A.nel), b = k - a * A.nel;
      T.block(a, b).set(B);
    }
    const { vol, nbs, lam, mu } = this.m, { H, S, Q, D } = this;
    const At = new Float64Array(81), Tc = new Float64Array(27 * Math.max(...Array.from(nbs)));
    const cv = this.cv;
    let k = 0;
    for (let o = 0; o < vol.length; o += NL_VOL) {
      const e = vol[o], w = vol[o + 4], ne = nbs[e], me = 3 * ne, K = T.block(e, e);
      let G: Float64Array, go: number;
      if (cv) { G = cv; go = k; k += 3 * ne; }
      else { this.evalInto(e, vol[o + 1], vol[o + 2], vol[o + 3], this.sv, this.sg); G = this.sg; go = 0; }
      this.grad(G, go, e, x, H);
      this.mat(e, o / NL_VOL, H, S, Q, D);
      tangentD(H, S, D, this.geo, lam[e], mu[e], At);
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
    const { faces, held, nbs, lam, mu } = this.m, { H, S, Q, H2, S2, Q2, D, D2 } = this;
    const nmax = Math.max(...Array.from(nbs));
    const At = new Float64Array(81), At2 = new Float64Array(81), Wa = new Float64Array(9 * nmax), Wb = new Float64Array(9 * nmax);
    /** W[9j + 3c + d] = Σ_k n_k Σ_m At[c, k, d, m] g_jm. */
    const along = (M: Float64Array, G: Float64Array, go: number, ne: number, n0: number, n1: number, n2: number, W: Float64Array) => {
      for (let j = 0; j < ne; j++) {
        const g0 = G[go + 3 * j], g1 = G[go + 3 * j + 1], g2 = G[go + 3 * j + 2];
        for (let c = 0; c < 3; c++) for (let d = 0; d < 3; d++) {
          let v = 0;
          for (let k = 0; k < 3; k++) {
            const nk = k === 0 ? n0 : k === 1 ? n1 : n2;
            if (!nk) continue;
            const b = ((c * 3 + k) * 3 + d) * 3;
            v += nk * (M[b] * g0 + M[b + 1] * g1 + M[b + 2] * g2);
          }
          W[9 * j + 3 * c + d] = v;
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
      const ea = faces[o], eb = faces[o + 1], n0 = faces[o + 2], n1 = faces[o + 3], n2 = faces[o + 4], w = faces[o + 8];
      const na = nbs[ea], nb2 = nbs[eb];
      let VA: Float64Array, GA: Float64Array, VB: Float64Array, GB: Float64Array, va: number, ga: number, vb: number, gb: number;
      if (cf) {
        VA = GA = VB = GB = cf;
        va = k; ga = k + na; vb = ga + 3 * na; gb = vb + nb2; k = gb + 3 * nb2;
      } else {
        this.evalInto(ea, faces[o + 5], faces[o + 6], faces[o + 7], this.sv, this.sg);
        this.evalInto(eb, faces[o + 5], faces[o + 6], faces[o + 7], this.sv2, this.sg2);
        VA = this.sv; GA = this.sg; VB = this.sv2; GB = this.sg2; va = ga = vb = gb = 0;
      }
      this.grad(GA, ga, ea, x, H); this.grad(GB, gb, eb, x, H2);
      const fs = this.nV + 2 * (o / NL_FACE); this.mat(ea, fs, H, S, Q, D); this.mat(eb, fs + 1, H2, S2, Q2, D2);
      tangentD(H, S, D, this.geo, lam[ea], mu[ea], At); tangentD(H2, S2, D2, this.geo, lam[eb], mu[eb], At2);
      along(At, GA, ga, na, n0, n1, n2, Wa); along(At2, GB, gb, nb2, n0, n1, n2, Wb);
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
      this.mat(e, this.nV + 2 * this.nF + o / NL_HELD, H, S, Q, D);
      tangentD(H, S, D, this.geo, lam[e], mu[e], At);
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
  const maxStep = opts.maxStep ?? (ops.st ? 1 / 8 : 1);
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
  let dl = Math.min(maxStep, Math.max(1 / 64, ratio > 0 ? 0.05 / ratio : 1));
  const geo = ops.large, Sc = new Float64Array(9), Qc = new Float64Array(9);
  const at = (e: number, px: number, py: number, pz: number, H: ArrayLike<number>, S: Float64Array, Q: Float64Array) => ops.at(e, px, py, pz, H, S, Q);
  const cauchyAt = (e: number, px: number, py: number, pz: number, H: ArrayLike<number>, out: Float64Array | number[]) => {
    ops.at(e, px, py, pz, H, Sc, Qc);
    if (!geo) { out[0] = Sc[0]; out[1] = Sc[4]; out[2] = Sc[8]; out[3] = Sc[1]; out[4] = Sc[5]; out[5] = Sc[2]; return out; }
    const F = [H[0] + 1, H[1], H[2], H[3], H[4] + 1, H[5], H[6], H[7], H[8] + 1];
    const J = F[0] * (F[4] * F[8] - F[5] * F[7]) - F[1] * (F[3] * F[8] - F[5] * F[6]) + F[2] * (F[3] * F[7] - F[4] * F[6]);
    const s = (i: number, j: number) => {
      let v = 0;
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) v += F[3 * i + a] * Sc[3 * a + b] * F[3 * j + b];
      return v / J;
    };
    out[0] = s(0, 0); out[1] = s(1, 1); out[2] = s(2, 2); out[3] = s(0, 1); out[4] = s(1, 2); out[5] = s(2, 0);
    return out;
  };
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
    let rn = residual(x1, target, R), ok = false, its = 0, inn = 0, slow = 0;
    const lf = target * fn;
    for (; its < maxIter; its++) {
      if (rn <= tol * lf) { ok = true; break; }
      xv.set(x1);
      const b = R.map(v => -v);
      // a fresh tangent at the start of each step; Eisenstat–Walker: solve only as far as Newton can use
      if (steps.length && its === 0) refactor(x1);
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
      // past a collapse load no answer exists: give the step up once Newton stops gaining
      slow = rt > 0.7 * rn ? slow + 1 : 0;
      x1.set(xt); R.set(Rt); rn = rt;
      if (slow >= 3 && rn > 1e3 * tol * lf) break;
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
    ops.commit(x);
    steps.push({ lambda: lam, iters: its, inner: inn, x: x.slice() });
    opts.onStep?.(lam, x, cauchyAt, at);
    progress("nonlinear", lam, 1);
    if (its <= 5) dl = Math.min(maxStep, 2 * d);
    else if (its > 8) dl = Math.max(minStep, d / 2);
    else dl = d;
  }
  prec.free();
  return { x, steps, reached: lam, factors, newton, gmres: inner, at, cauchyAt, plastic: ops.plastic() };
}
