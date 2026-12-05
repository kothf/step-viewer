// Flow analysis: the solver's loops over cells and faces as ops of team.ts (see there: chunks, sums in order, the
// same loop in Rust under the same name). A loop over faces writes only what belongs to the face (its two matrix
// entries, its flux); what a face adds to its two cells is gathered by a loop over cells, each cell taking its faces
// in the order of their numbers, which is the order a single loop over the faces would add them in.

import { op, type Team } from "./team";
import type { FlowMesh } from "./mesh";

/** The grid's arrays on the team's memory, with each cell's faces: `cff[cfp[c] .. cfp[c + 1])`, f where c owns the face, ~f where it is the neighbour. */
export interface TeamMesh {
  fo: Int32Array; fn: Int32Array; fa: Uint8Array; fA: Float64Array; fd: Float64Array; fw: Float64Array;
  fro: Float64Array; frn: Float64Array; fskew: Uint8Array; ptr: Int32Array; adj: Int32Array; fso: Int32Array; fsn: Int32Array;
  vol: Float64Array; cfp: Int32Array; cff: Int32Array;
}
export function teamMesh(t: Team, m: FlowMesh): TeamMesh {
  const cfp = t.i32(m.nc + 1), cff = t.i32(2 * m.nf);
  for (let f = 0; f < m.nf; f++) { cfp[m.fo[f] + 1]++; cfp[m.fn[f] + 1]++; }
  for (let c = 0; c < m.nc; c++) cfp[c + 1] += cfp[c];
  const at = cfp.slice(0, m.nc);
  for (let f = 0; f < m.nf; f++) { cff[at[m.fo[f]]++] = f; cff[at[m.fn[f]]++] = ~f; }
  return {
    fo: t.i32of(m.fo), fn: t.i32of(m.fn), fa: t.u8of(m.fa), fA: t.f64of(m.fA), fd: t.f64of(m.fd), fw: t.f64of(m.fw), fro: t.f64of(m.fro), frn: t.f64of(m.frn),
    fskew: t.u8of(m.fskew), ptr: t.i32of(m.ptr), adj: t.i32of(m.adj), fso: t.i32of(m.fso), fsn: t.i32of(m.fsn), vol: t.f64of(m.vol), cfp, cff,
  };
}

/** Gauss gradient, the faces' part per cell: acc (3 per cell) and den = the volume. Arrays: cfp, cff, fo, fn, fa, fA, fw, phi, vol, den, acc. */
export const GRAD_CELL = op("fgradcell", 11, (A, ip, _fp, lo, hi) => {
  const cfp = A[ip[0]], cff = A[ip[1]], fo = A[ip[2]], fn = A[ip[3]], fa = A[ip[4]], fA = A[ip[5]], fw = A[ip[6]], phi = A[ip[7]], vol = A[ip[8]], den = A[ip[9]], acc = A[ip[10]];
  for (let c = lo; c < hi; c++) {
    let a0 = 0, a1 = 0, a2 = 0;
    for (let q = cfp[c]; q < cfp[c + 1]; q++) {
      const g = cff[q], f = g < 0 ? ~g : g, v = fw[f] * phi[fo[f]] + (1 - fw[f]) * phi[fn[f]];
      const d = g < 0 ? -(fA[f] * (v - phi[c])) : fA[f] * (v - phi[c]), a = fa[f];
      if (a === 0) a0 += d; else if (a === 1) a1 += d; else a2 += d;
    }
    acc[3 * c] = a0; acc[3 * c + 1] = a1; acc[3 * c + 2] = a2;
    den[3 * c] = den[3 * c + 1] = den[3 * c + 2] = vol[c];
  }
  return 0;
});
/** out = acc / den where den is not next to nothing. Arrays: den, acc, vol, out. */
export const GRAD_SET = op("fgradset", 4, (A, ip, _fp, lo, hi) => {
  const den = A[ip[0]], acc = A[ip[1]], vol = A[ip[2]], out = A[ip[3]];
  for (let c = lo; c < hi; c++) {
    const t = 1e-9 * vol[c];
    for (let a = 0; a < 3; a++) out[3 * c + a] = den[3 * c + a] > t ? acc[3 * c + a] / den[3 * c + a] : 0;
  }
  return 0;
});

/**
 * Momentum, per face: the two matrix entries and what the face adds to its owner's right-hand side (E, per
 * component; the neighbour takes the opposite). Arrays: fo, fn, fa, fA, fd, fw, fro, frn, fskew, fso, fsn, flux,
 * muF, aN, U0..2, gu0..2, E0..2, gs0..2 (the slopes the turbulent stress takes). Whole numbers: limit, sst. Reals: blend, mu.
 */
export const MOM_FACE = op("fmomface", 26, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fa = A[ip[2]], fA = A[ip[3]], fd = A[ip[4]], fw = A[ip[5]], fro = A[ip[6]], frn = A[ip[7]], fskew = A[ip[8]];
  const fso = A[ip[9]], fsn = A[ip[10]], flux = A[ip[11]], muF = A[ip[12]], aN = A[ip[13]];
  const limit = ip[26], sst = ip[27], blend = fp[0], mu = fp[1];
  for (let f = lo; f < hi; f++) {
    const o = fo[f], n = fn[f], a = fa[f], F = flux[f], D = muF[f] * fA[f] / fd[f];
    aN[fso[f]] = D + Math.max(-F, 0);
    aN[fsn[f]] = D + Math.max(F, 0);
    const up = F >= 0 ? o : n, dn = F >= 0 ? n : o, r = F >= 0 ? fro : frn, mt = (muF[f] - mu) * fA[f], w = fw[f], sk = fskew[f];
    for (let q = 0; q < 3; q++) {
      const u = A[ip[14 + q]], g = A[ip[17 + q]];
      let e = 0;
      if (blend) {
        // Deferred correction: linear upwind minus upwind.
        let d = g[3 * up] * r[3 * f] + g[3 * up + 1] * r[3 * f + 1] + g[3 * up + 2] * r[3 * f + 2];
        if (limit) { const dv = u[dn] - u[up]; d = d * dv <= 0 ? 0 : Math.abs(d) > Math.abs(dv) ? dv : d; }
        e = -(blend * F * d);
      }
      if (sst) {
        // The other half of the turbulent stress, μt ∂u_a/∂x_q through a face along a.
        const ga = A[ip[23 + a]];
        e += mt * (w * ga[3 * o + q] + (1 - w) * ga[3 * n + q]);
      }
      if (sk) {
        // Diffusion between the points of the two cells that face each other across the face.
        const tn = g[3 * n] * frn[3 * f] + g[3 * n + 1] * frn[3 * f + 1] + g[3 * n + 2] * frn[3 * f + 2] - g[3 * n + a] * frn[3 * f + a];
        const to = g[3 * o] * fro[3 * f] + g[3 * o + 1] * fro[3 * f + 1] + g[3 * o + 2] * fro[3 * f + 2] - g[3 * o + a] * fro[3 * f + a];
        e += D * (tn - to);
      }
      A[ip[20 + q]][f] = e;
    }
  }
  return 0;
});
/** Momentum, per cell: the diagonal and right-hand sides from its faces. Arrays: cfp, cff, fso, fsn, aN, E0..2, aP, b0..2. */
export const MOM_CELL = op("fmomcell", 12, (A, ip, _fp, lo, hi) => {
  const cfp = A[ip[0]], cff = A[ip[1]], fso = A[ip[2]], fsn = A[ip[3]], aN = A[ip[4]], E0 = A[ip[5]], E1 = A[ip[6]], E2 = A[ip[7]], aP = A[ip[8]], b0 = A[ip[9]], b1 = A[ip[10]], b2 = A[ip[11]];
  for (let c = lo; c < hi; c++) {
    let d = 0, s0 = 0, s1 = 0, s2 = 0;
    for (let q = cfp[c]; q < cfp[c + 1]; q++) {
      const g = cff[q];
      if (g >= 0) { d += aN[fsn[g]]; s0 += E0[g]; s1 += E1[g]; s2 += E2[g]; }
      else { const f = ~g; d += aN[fso[f]]; s0 -= E0[f]; s1 -= E1[f]; s2 -= E2[f]; }
    }
    aP[c] = d; b0[c] = s0; b1[c] = s1; b2[c] = s2;
  }
  return 0;
});
/**
 * One component's pressure force and relaxation term onto its right-hand side; returns the sum of the equations'
 * residuals |b − A u|. Arrays: ptr, adj, aN, aP, vol, gp, u, b. Whole number: the component. Real: α.
 */
export const MOM_SRC = op("fmomsrc", 8, (A, ip, fp, lo, hi) => {
  const ptr = A[ip[0]], adj = A[ip[1]], aN = A[ip[2]], aP = A[ip[3]], vol = A[ip[4]], gp = A[ip[5]], u = A[ip[6]], b = A[ip[7]], q = ip[8], al = fp[0];
  let r = 0;
  for (let c = lo; c < hi; c++) {
    b[c] += -vol[c] * gp[3 * c + q] + (1 - al) / al * aP[c] * u[c];
    let s = b[c] - aP[c] / al * u[c];
    for (let k = ptr[c]; k < ptr[c + 1]; k++) s += aN[k] * u[adj[k]];
    r += Math.abs(s);
  }
  return r;
});
/** Gauss-Seidel of one momentum component on the cells `ord[base + lo .. base + hi)` (one colour). Arrays: ptr, adj, aN, aP, u, b, ord. Real: α. */
export const MOM_GS = op("fmomgs", 7, (A, ip, fp, lo, hi) => {
  const ptr = A[ip[0]], adj = A[ip[1]], aN = A[ip[2]], aP = A[ip[3]], u = A[ip[4]], b = A[ip[5]], ord = A[ip[6]], base = ip[7], al = fp[0];
  for (let t = lo; t < hi; t++) {
    const c = ord[base + t];
    let s = b[c];
    for (let k = ptr[c]; k < ptr[c + 1]; k++) s += aN[k] * u[adj[k]];
    u[c] = s * al / aP[c];
  }
  return 0;
});
/** SIMPLEC: D = V / (a_P/α − Σ a_N). Arrays: ptr, aN, aP, vol, Dp. Real: α. */
export const DP = op("fdp", 5, (A, ip, fp, lo, hi) => {
  const ptr = A[ip[0]], aN = A[ip[1]], aP = A[ip[2]], vol = A[ip[3]], Dp = A[ip[4]], al = fp[0];
  for (let c = lo; c < hi; c++) {
    let s = aP[c] / al;
    for (let k = ptr[c]; k < ptr[c + 1]; k++) s -= aN[k];
    Dp[c] = vol[c] / s;
  }
  return 0;
});
/**
 * Rhie-Chow face fluxes and the pressure correction's coefficients (pK, and −pK in the matrix's two entries).
 * Arrays: fo, fn, fa, fA, fd, fw, fro, frn, fskew, fso, fsn, Dp, p, gp, U0..2, gu0..2, flux, pK, val. Real: ρ.
 */
export const RC_FACE = op("frcface", 23, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fa = A[ip[2]], fA = A[ip[3]], fd = A[ip[4]], fw = A[ip[5]], fro = A[ip[6]], frn = A[ip[7]], fskew = A[ip[8]];
  const fso = A[ip[9]], fsn = A[ip[10]], Dp = A[ip[11]], p = A[ip[12]], gp = A[ip[13]], flux = A[ip[20]], pK = A[ip[21]], val = A[ip[22]], rho = fp[0];
  for (let f = lo; f < hi; f++) {
    const o = fo[f], n = fn[f], a = fa[f], w = fw[f], Df = w * Dp[o] + (1 - w) * Dp[n], u = A[ip[14 + a]];
    let dp = p[n] - p[o], um = w * (u[o] + Dp[o] * gp[3 * o + a]) + (1 - w) * (u[n] + Dp[n] * gp[3 * n + a]);
    if (fskew[f]) {
      const g = A[ip[17 + a]];
      const pn = gp[3 * n] * frn[3 * f] + gp[3 * n + 1] * frn[3 * f + 1] + gp[3 * n + 2] * frn[3 * f + 2] - gp[3 * n + a] * frn[3 * f + a];
      const po = gp[3 * o] * fro[3 * f] + gp[3 * o + 1] * fro[3 * f + 1] + gp[3 * o + 2] * fro[3 * f + 2] - gp[3 * o + a] * fro[3 * f + a];
      dp += pn - po;
      const un = g[3 * n] * frn[3 * f] + g[3 * n + 1] * frn[3 * f + 1] + g[3 * n + 2] * frn[3 * f + 2] - g[3 * n + a] * frn[3 * f + a];
      const uo = g[3 * o] * fro[3 * f] + g[3 * o + 1] * fro[3 * f + 1] + g[3 * o + 2] * fro[3 * f + 2] - g[3 * o + a] * fro[3 * f + a];
      um += w * uo + (1 - w) * un;
    }
    flux[f] = rho * fA[f] * (um - Df * dp / fd[f]);
    const k = rho * fA[f] * Df / fd[f];
    pK[f] = k; val[fso[f]] = -k; val[fsn[f]] = -k;
  }
  return 0;
});
/**
 * `RC_FACE` for grids with porous cells (FR-FBC-007): on a face where the resistance steps (`pf` 2) the face's D is
 * the harmonic mean of its cells' and the pseudo-velocity carried to the face is D_f × the mean of (u / D + ∇p). With
 * the plain mean a fluid cell's large D tied the pressure of the porous cell beside it to its own. On every other face
 * (`pf` 0 or 1) `RC_FACE`'s numbers: D differs between cells for other reasons too (sizes, cut cells), and the
 * harmonic mean on all faces of a porous body ran a flow of Reynolds number 2,000 past it away. Used with the
 * D-weighted pressure gradients of `solveFlow`. TypeScript only (no Rust twin).
 */
export const RC_FACE_POROUS = op("frcfacepor", 24, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fa = A[ip[2]], fA = A[ip[3]], fd = A[ip[4]], fw = A[ip[5]], fro = A[ip[6]], frn = A[ip[7]], fskew = A[ip[8]];
  const fso = A[ip[9]], fsn = A[ip[10]], Dp = A[ip[11]], p = A[ip[12]], gp = A[ip[13]], flux = A[ip[20]], pK = A[ip[21]], val = A[ip[22]], pf = A[ip[23]], rho = fp[0];
  for (let f = lo; f < hi; f++) {
    const o = fo[f], n = fn[f], a = fa[f], w = fw[f], u = A[ip[14 + a]];
    // faces where the resistance steps: harmonic D (the plain RC_FACE elsewhere)
    const por = pf[f] === 2;
    const Df = por ? 1 / (w / Dp[o] + (1 - w) / Dp[n]) : w * Dp[o] + (1 - w) * Dp[n];
    let dp = p[n] - p[o], um = por ? Df * (w * (u[o] / Dp[o] + gp[3 * o + a]) + (1 - w) * (u[n] / Dp[n] + gp[3 * n + a])) : w * (u[o] + Dp[o] * gp[3 * o + a]) + (1 - w) * (u[n] + Dp[n] * gp[3 * n + a]);
    if (fskew[f]) {
      const g = A[ip[17 + a]];
      const pn = gp[3 * n] * frn[3 * f] + gp[3 * n + 1] * frn[3 * f + 1] + gp[3 * n + 2] * frn[3 * f + 2] - gp[3 * n + a] * frn[3 * f + a];
      const po = gp[3 * o] * fro[3 * f] + gp[3 * o + 1] * fro[3 * f + 1] + gp[3 * o + 2] * fro[3 * f + 2] - gp[3 * o + a] * fro[3 * f + a];
      dp += pn - po;
      const un = g[3 * n] * frn[3 * f] + g[3 * n + 1] * frn[3 * f + 1] + g[3 * n + 2] * frn[3 * f + 2] - g[3 * n + a] * frn[3 * f + a];
      const uo = g[3 * o] * fro[3 * f] + g[3 * o + 1] * fro[3 * f + 1] + g[3 * o + 2] * fro[3 * f + 2] - g[3 * o + a] * fro[3 * f + a];
      um += w * uo + (1 - w) * un;
    }
    flux[f] = rho * fA[f] * (um - Df * dp / fd[f]);
    const k = rho * fA[f] * Df / fd[f];
    pK[f] = k; val[fso[f]] = -k; val[fsn[f]] = -k;
  }
  return 0;
});
/** The pressure correction's diagonal and right-hand side from a cell's faces. Arrays: cfp, cff, pK, flux, pD, pB. */
export const P_CELL = op("fpcell", 6, (A, ip, _fp, lo, hi) => {
  const cfp = A[ip[0]], cff = A[ip[1]], pK = A[ip[2]], flux = A[ip[3]], pD = A[ip[4]], pB = A[ip[5]];
  for (let c = lo; c < hi; c++) {
    let d = 0, b = 0;
    for (let q = cfp[c]; q < cfp[c + 1]; q++) {
      const g = cff[q];
      if (g >= 0) { d += pK[g]; b -= flux[g]; } else { d += pK[~g]; b += flux[~g]; }
    }
    pD[c] = d; pB[c] = b;
  }
  return 0;
});
/** Returns Σ |a|. Array: a. */
export const ABS_SUM = op("fabssum", 1, (A, ip, _fp, lo, hi) => {
  const a = A[ip[0]];
  let s = 0;
  for (let i = lo; i < hi; i++) s += Math.abs(a[i]);
  return s;
});
/** flux += pK (pc_owner − pc_neighbour). Arrays: fo, fn, pK, pc, flux. */
export const FLUX_FIX = op("ffluxfix", 5, (A, ip, _fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], pK = A[ip[2]], pc = A[ip[3]], flux = A[ip[4]];
  for (let f = lo; f < hi; f++) flux[f] += pK[f] * (pc[fo[f]] - pc[fn[f]]);
  return 0;
});
/** p += pc, u −= D ∇pc. Arrays: p, pc, Dp, gp, U0..2. */
export const CORRECT = op("fcorrect", 7, (A, ip, _fp, lo, hi) => {
  const p = A[ip[0]], pc = A[ip[1]], Dp = A[ip[2]], gp = A[ip[3]], u0 = A[ip[4]], u1 = A[ip[5]], u2 = A[ip[6]];
  for (let c = lo; c < hi; c++) {
    p[c] += pc[c];
    u0[c] -= Dp[c] * gp[3 * c]; u1[c] -= Dp[c] * gp[3 * c + 1]; u2[c] -= Dp[c] * gp[3 * c + 2];
  }
  return 0;
});
/**
 * The time term of a step (FL4): ρV (3U − 4Uⁿ + Uⁿ⁻¹) / 2Δt, or ρV (U − Uⁿ) / Δt on the first step.
 * Arrays: vol, aP, b0..2, Un0..2, Um0..2. Whole number: first step (1). Real: ρ / Δt.
 */
export const TIME_TERM = op("ftime", 11, (A, ip, fp, lo, hi) => {
  const vol = A[ip[0]], aP = A[ip[1]], first = ip[11] === 1, k = fp[0];
  const b = [A[ip[2]], A[ip[3]], A[ip[4]]], n = [A[ip[5]], A[ip[6]], A[ip[7]]], m = [A[ip[8]], A[ip[9]], A[ip[10]]];
  for (let c = lo; c < hi; c++) {
    const a = k * vol[c];
    if (first) { aP[c] += a; for (let q = 0; q < 3; q++) b[q][c] += a * n[q][c]; }
    else { aP[c] += 1.5 * a; for (let q = 0; q < 3; q++) b[q][c] += a * (2 * n[q][c] - 0.5 * m[q][c]); }
  }
  return 0;
});
/**
 * Face fluxes keep the time term's share of the cells' diagonal out of their pressure smoothing (FL4): flux +=
 * f·(Fⁿ⁺ − ρA ūⁿ⁺) with f = the time term over the SIMPLEC denominator at the face and ⁿ⁺ the levels the time term
 * uses (Fⁿ on the first step, (2Fⁿ − ½Fⁿ⁻¹)/1.5 after), so a settled flow stepped in time is the steady answer.
 * Arrays: fo, fn, fa, fA, fw, Dp, flux, Fn, Fm, Un0..2, Um0..2. Whole number: first step (1). Reals: ρ, ρ / (Δt α) (α = the momentum relaxation, which SIMPLEC divides the diagonal by).
 */
export const TIME_FLUX = op("ftimeflux", 15, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fa = A[ip[2]], fA = A[ip[3]], fw = A[ip[4]], Dp = A[ip[5]], flux = A[ip[6]], Fn = A[ip[7]], Fm = A[ip[8]];
  const Un = [A[ip[9]], A[ip[10]], A[ip[11]]], Um = [A[ip[12]], A[ip[13]], A[ip[14]]], first = ip[15] === 1, rho = fp[0], k = fp[1] * (first ? 1 : 1.5);
  for (let f = lo; f < hi; f++) {
    const o = fo[f], n = fn[f], w = fw[f], a = fa[f];
    const fr = w * k * Dp[o] + (1 - w) * k * Dp[n];
    const uo = first ? Un[a][o] : (2 * Un[a][o] - 0.5 * Um[a][o]) / 1.5, un = first ? Un[a][n] : (2 * Un[a][n] - 0.5 * Um[a][n]) / 1.5;
    const F = first ? Fn[f] : (2 * Fn[f] - 0.5 * Fm[f]) / 1.5;
    flux[f] += fr * (F - rho * fA[f] * (w * uo + (1 - w) * un));
  }
  return 0;
});
