// Flow analysis (docs/FRS-flow.md, FL0): steady incompressible laminar flow on the octree grid of mesh.ts by the
// finite volume method: collocated, SIMPLEC with Rhie-Chow face velocities, linear upwind convection by deferred
// correction, faces between cells of different sizes corrected by the cells' gradients. Units are SI.
//
// Turbulence: the k-ω SST model of sst.ts, when the problem asks for it. This is the solver's reference in
// TypeScript; the Rust loops come in the next slices of FL0.

import { Multigrid, mgcg, type SparseSym } from "./amg";
import { flowArena } from "./kernel";
import { cellAt, type FlowMesh } from "./mesh";
import { Sst, type Turbulence } from "./sst";

/** Velocity at a point (inlet profiles, moving walls). */
export type VelocityAt = (x: number, y: number, z: number) => readonly [number, number, number];

/** What happens at a patch of the grid's boundary. */
export type FlowBc =
  | { kind: "wall"; u?: readonly [number, number, number] } // no slip; `u` = the wall's own velocity (a lid)
  | { kind: "inlet"; u: readonly [number, number, number] | VelocityAt } // velocity given
  | { kind: "outlet"; p: number } // static pressure given, velocity zero gradient
  | { kind: "empty" }; // nothing crosses and nothing is felt: a symmetry plane

export interface FlowSettings {
  /** Under-relaxation of velocity (SIMPLEC; pressure takes the whole correction). */
  alphaU?: number;
  /** Outer iterations at most. */
  iterations?: number;
  /** Stop when every scaled residual is below this. */
  tol?: number;
  /** Share of the second-order (linear upwind) convection, 0 = first-order upwind. */
  blend?: number;
  /** Gauss-Seidel sweeps per momentum solve. */
  sweeps?: number;
  /** Keep the second-order face values of convection between the two cells' values (default true). */
  limit?: boolean;
  /** Start from these fields (same grid). */
  start?: FlowFields;
  /** Relative tolerance of each pressure solve (0.01: SIMPLE needs no more per outer iteration). */
  pTol?: number;
  /** Velocity gradients take the walls inside cells as holding zero (default: the cell's own value). */
  wallGradient?: boolean;
  /** Called after each outer iteration; return false to stop. */
  onIteration?: (it: number, res: FlowResiduals) => boolean | void;
}

export interface FlowFields { u: Float64Array; v: Float64Array; w: Float64Array; p: Float64Array }

/** Scaled residuals of one outer iteration: momentum (per component) and continuity. */
export interface FlowResiduals { u: number; v: number; w: number; mass: number }

export interface FlowProblem {
  mesh: FlowMesh;
  /** Density (kg/m³) and dynamic viscosity (Pa·s). */
  rho: number; mu: number;
  /** One per patch of the grid's boundary faces (a box: its six faces in `BoxFace` order). */
  bc: readonly FlowBc[];
  /** Turbulent flow by the k-ω SST model; absent = laminar. */
  turbulence?: Turbulence;
}

export interface FlowResult extends FlowFields {
  /** Mass flux (kg/s) through each internal face, owner to neighbour, and out of each boundary face. */
  flux: Float64Array; bflux: Float64Array;
  iterations: number;
  converged: boolean;
  history: FlowResiduals[];
  /** Viscosity that gives each wall its shear over the wall distance: walls inside cells, boundary faces. */
  muW: Float64Array; muB: Float64Array;
  /** Turbulent flow: k (m²/s²), ω (1/s), turbulent viscosity (Pa·s) per cell, y+ of each wall cell (0 elsewhere). */
  k?: Float64Array; omega?: Float64Array; mut?: Float64Array; yPlus?: Float64Array;
}

/**
 * Gradient of a cell field by Gauss's theorem. Face values: the two cells' weighted mean, the fixed value on
 * boundary faces that have one (`fixed[b]`, NaN = none), else the cell's own line carried to the face in whole
 * cells and its own value in cut cells. Walls inside cells hold `wall` (a velocity) or the cell's own value
 * (undefined: pressure). Where a small cell meets a larger one, the larger one's value is carried sideways to the
 * small cell's line by the larger one's gradient: level by level from the largest cells, so a linear field's
 * gradient is exact in one go (the larger cell's own sum does not change: its small faces' shifts cancel).
 */
export function gradient(m: FlowMesh, phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, out: Float64Array) {
  const { nc, nf, nb, fo, fn, fa, fA, fw, fro, frn, skew, skewAt } = m;
  // Two work arrays per grid, kept: a solve takes eight gradients per iteration.
  let w = gradWork.get(m);
  if (!w) gradWork.set(m, w = [new Float64Array(3 * nc), new Float64Array(3 * nc)]);
  const [den, acc] = w;
  acc.fill(0);
  for (let c = 0; c < nc; c++) den[3 * c] = den[3 * c + 1] = den[3 * c + 2] = m.vol[c];
  for (let f = 0; f < nf; f++) {
    const o = fo[f], n = fn[f], a = fa[f], v = fw[f] * phi[o] + (1 - fw[f]) * phi[n];
    acc[3 * o + a] += fA[f] * (v - phi[o]);
    acc[3 * n + a] -= fA[f] * (v - phi[n]);
  }
  for (let b = 0; b < nb; b++) {
    const c = m.bcell[b], a = m.baxis[b], fx = fixed ? fixed[b] : NaN;
    if (fx === fx) acc[3 * c + a] += m.bsign[b] * m.bA[b] * (fx - phi[c]);
    else if (m.share[c] === 1) den[3 * c + a] -= m.bA[b] * m.bd[b];
  }
  if (wall !== undefined) {
    for (let c = 0; c < nc; c++) {
      const A = m.wallA[c];
      if (!A) continue;
      const d = A * (wall - phi[c]);
      acc[3 * c] += d * m.wallN[3 * c]; acc[3 * c + 1] += d * m.wallN[3 * c + 1]; acc[3 * c + 2] += d * m.wallN[3 * c + 2];
    }
  }
  const set = (c: number) => { for (let a = 0; a < 3; a++) out[3 * c + a] = den[3 * c + a] > 1e-9 * m.vol[c] ? acc[3 * c + a] / den[3 * c + a] : 0; };
  for (let c = 0; c < nc; c++) set(c);
  for (let l = 0; l + 1 < skewAt.length; l++) {
    for (let i = skewAt[l]; i < skewAt[l + 1]; i++) {
      const f = skew[i], o = fo[f], n = fn[f], a = fa[f], small = m.level[o] > m.level[n];
      const big = small ? n : o, r = small ? frn : fro, W = small ? 1 - fw[f] : fw[f];
      let d = 0;
      for (let q = 0; q < 3; q++) if (q !== a) d += out[3 * big + q] * r[3 * f + q];
      if (small) acc[3 * o + a] += fA[f] * W * d; else acc[3 * n + a] -= fA[f] * W * d;
    }
    for (let i = skewAt[l]; i < skewAt[l + 1]; i++) { const f = skew[i]; set(m.level[fo[f]] > m.level[fn[f]] ? fo[f] : fn[f]); }
  }
}

const gradWork = new WeakMap<FlowMesh, [Float64Array, Float64Array]>();

/** Solves a steady flow problem on an octree grid. */
export function solveFlow(pb: FlowProblem, set: FlowSettings = {}): FlowResult {
  const m = pb.mesh, { nc, nf, nb, fo, fn, fa, fA, fd, fw, fro, frn, fskew, ptr, adj, fso, fsn } = m;
  const { rho, mu, bc } = pb;
  const muF = new Float64Array(nf).fill(mu), muB = new Float64Array(nb).fill(mu), muW = new Float64Array(nc).fill(mu);
  const alphaU = set.alphaU ?? 0.9, maxIt = set.iterations ?? 2000, tol = set.tol ?? 1e-6, blend = set.blend ?? 1, sweeps = set.sweeps ?? 2;
  const wallU = set.wallGradient ? 0 : undefined, limit = set.limit !== false;
  const U = [set.start?.u.slice() ?? new Float64Array(nc), set.start?.v.slice() ?? new Float64Array(nc), set.start?.w.slice() ?? new Float64Array(nc)];
  const p = set.start?.p.slice() ?? new Float64Array(nc);
  const flux = new Float64Array(nf), bflux = new Float64Array(nb);
  const aN = new Float64Array(ptr[nc]), aP = new Float64Array(nc), Dp = new Float64Array(nc);
  const b = [new Float64Array(nc), new Float64Array(nc), new Float64Array(nc)];
  const gp = new Float64Array(3 * nc), gu = [new Float64Array(3 * nc), new Float64Array(3 * nc), new Float64Array(3 * nc)];
  // The pressure matrix and its solver's arrays live in the WebAssembly kernel's memory when there is one.
  const arena = flowArena(2.5 * (12 * m.ptr[nc] + 16 * nc) + 80 * nc + 65536);
  const pD = arena.f64(nc), pK = new Float64Array(nf), pB = new Float64Array(nc), pc = new Float64Array(nc);
  // Boundary faces: kind (0 empty, 1 wall, 2 inlet, 3 outlet), given velocity, fixed values.
  const kind = new Uint8Array(nb), ub = new Float64Array(3 * nb);
  const pFix = new Float64Array(nb).fill(NaN), pZero = new Float64Array(nb).fill(NaN);
  const uFix = [new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN)];
  let open = false;
  for (let i = 0; i < nb; i++) {
    const c = bc[m.bpatch[i]];
    kind[i] = c.kind === "wall" ? 1 : c.kind === "inlet" ? 2 : c.kind === "outlet" ? 3 : 0;
    const u = c.kind === "wall" || c.kind === "inlet" ? c.u : undefined;
    if (u) {
      const r = typeof u === "function" ? u(m.bx[3 * i], m.bx[3 * i + 1], m.bx[3 * i + 2]) : u;
      ub[3 * i] = r[0]; ub[3 * i + 1] = r[1]; ub[3 * i + 2] = r[2];
    }
    if (kind[i] === 3) { pFix[i] = (c as { p: number }).p; pZero[i] = 0; open = true; }
    if (kind[i] === 1 || kind[i] === 2) for (let q = 0; q < 3; q++) uFix[q][i] = ub[3 * i + q];
    if (kind[i] === 2) bflux[i] = rho * m.bA[i] * m.bsign[i] * ub[3 * i + m.baxis[i]];
    else if (kind[i] === 3) bflux[i] = rho * m.bA[i] * m.bsign[i] * U[m.baxis[i]][m.bcell[i]];
  }
  for (let f = 0; f < nf; f++) flux[f] = rho * fA[f] * (fw[f] * U[fa[f]][fo[f]] + (1 - fw[f]) * U[fa[f]][fn[f]]);
  // The pressure correction's matrix shares the cells' links.
  const PA: SparseSym = { n: nc, ptr: arena.i32(nc + 1), col: arena.i32(ptr[nc]), val: arena.f64(ptr[nc]), diag: pD };
  PA.ptr.set(ptr); PA.col.set(adj);
  // The box's 2 × 2 × 2 blocks coarsen every direction alike, which stalls on stretched cells (a long pipe took
  // 70 iterations per pressure solve instead of 6): there the blocks follow the strongest links instead.
  let stretch = 1;
  for (let a = 0; a < 3; a++) for (let q = 0; q < 3; q++) if (m.two[a] && m.two[q]) stretch = Math.max(stretch, m.cs[a] / m.cs[q]);
  const blocks = stretch > 1.5 ? null : { agg: m.agg, n: m.nagg };
  // One multigrid for the whole solve: its blocks and patterns are those of the first matrix, later matrices only
  // bring new values.
  let mg: Multigrid | null = null;
  const solveP = (singular: boolean, tol: number, maxIt: number) => {
    if (mg) mg.refresh(); else mg = new Multigrid(PA, (_A, l) => l === 0 ? blocks : null, 64, arena);
    return mgcg(PA, mg, pB, pc, singular, tol, maxIt, arena);
  };
  const dot = (g: Float64Array, c: number, r: Float64Array, f: number) => g[3 * c] * r[3 * f] + g[3 * c + 1] * r[3 * f + 1] + g[3 * c + 2] * r[3 * f + 2];
  /** The same without the part along the face's axis. */
  const tan = (g: Float64Array, c: number, r: Float64Array, f: number, a: number) => dot(g, c, r, f) - g[3 * c + a] * r[3 * f + a];
  const probe = !pb.turbulence;
  const sst = pb.turbulence ? new Sst(pb, pb.turbulence, kind, ub) : null;
  if (!set.start && open) {
    // Start from the potential flow of the inlets (from rest, the first momentum step of a fast flow has next to
    // no diagonal and throws the velocities far off): a flux field that already conserves mass.
    pD.fill(0); pB.fill(0);
    for (let f = 0; f < nf; f++) {
      const k = fA[f] / fd[f];
      PA.val[fso[f]] = -k; PA.val[fsn[f]] = -k; pD[fo[f]] += k; pD[fn[f]] += k;
    }
    let any = false;
    for (let i = 0; i < nb; i++) {
      const c = m.bcell[i];
      if (kind[i] === 2) { pB[c] -= bflux[i] / rho; any = any || bflux[i] !== 0; } else if (kind[i] === 3) pD[c] += m.bA[i] / m.bd[i];
    }
    if (any) {
      solveP(false, 1e-8, 500);
      for (let f = 0; f < nf; f++) flux[f] = rho * fA[f] / fd[f] * (pc[fo[f]] - pc[fn[f]]);
      for (let i = 0; i < nb; i++) if (kind[i] === 3) bflux[i] = rho * m.bA[i] / m.bd[i] * pc[m.bcell[i]];
      const fix = new Float64Array(nb).fill(NaN);
      for (let i = 0; i < nb; i++) if (kind[i] === 3) fix[i] = 0; else if (kind[i] === 2) fix[i] = pc[m.bcell[i]] + bflux[i] / rho * m.bd[i] / m.bA[i] ;
      gradient(m, pc, fix, undefined, gp);
      for (let c = 0; c < nc; c++) for (let q = 0; q < 3; q++) U[q][c] = -gp[3 * c + q];
      pc.fill(0);
    }
  }
  const history: FlowResiduals[] = [];
  let converged = false, it = 0, refMom = 0, refMass = 0;
  for (; it < maxIt; it++) {
    gradient(m, p, pFix, undefined, gp);
    // With turbulence the velocity gradients were made at the end of the iteration before, from these velocities.
    if (!sst || it === 0) for (let q = 0; q < 3; q++) gradient(m, U[q], uFix[q], wallU, gu[q]);
    aP.fill(0); aN.fill(0); b[0].fill(0); b[1].fill(0); b[2].fill(0);
    for (let f = 0; f < nf; f++) {
      const o = fo[f], n = fn[f], a = fa[f], F = flux[f], D = muF[f] * fA[f] / fd[f];
      aN[fso[f]] = D + Math.max(-F, 0); aP[o] += D + Math.max(F, 0);
      aN[fsn[f]] = D + Math.max(F, 0); aP[n] += D + Math.max(-F, 0);
      if (blend) {
        // Deferred correction: linear upwind minus upwind, on the right-hand side.
        const up = F >= 0 ? o : n, r = F >= 0 ? fro : frn;
        const dn = F >= 0 ? n : o;
        for (let q = 0; q < 3; q++) {
          let d = dot(gu[q], up, r, f);
          if (limit) { const dv = U[q][dn] - U[q][up]; d = d * dv <= 0 ? 0 : Math.abs(d) > Math.abs(dv) ? dv : d; }
          const e = blend * F * d;
          b[q][o] -= e; b[q][n] += e;
        }
      }
      if (sst) {
        // The other half of the turbulent stress, μt ∂u_a/∂x_q through a face along a (nothing when μ is uniform).
        const mt = (muF[f] - mu) * fA[f], w = fw[f];
        for (let q = 0; q < 3; q++) { const e = mt * (w * gu[a][3 * o + q] + (1 - w) * gu[a][3 * n + q]); b[q][o] += e; b[q][n] -= e; }
      }
      if (fskew[f]) {
        // Diffusion between the points of the two cells that face each other across the face.
        for (let q = 0; q < 3; q++) { const e = D * (tan(gu[q], n, frn, f, a) - tan(gu[q], o, fro, f, a)); b[q][o] += e; b[q][n] -= e; }
      }
    }
    for (let i = 0; i < nb; i++) {
      const k = kind[i], c = m.bcell[i], F = bflux[i];
      if (!k) continue;
      if (k === 3) { aP[c] += Math.max(F, 0); continue; }
      // Wall or inlet: diffusion to the face value, second order when there are cells behind.
      const a = m.baxis[i], h = 2 * m.bd[i], D = muB[i] * m.bA[i] / m.bd[i];
      aP[c] += D;
      for (let q = 0; q < 3; q++) {
        const v = ub[3 * i + q];
        b[q][c] += D * v;
        if (m.bopp[i] && muB[i] <= 1.02 * mu) b[q][c] += mu * m.bA[i] * 2 * (2 * (v - U[q][c]) - h * m.bsign[i] * gu[q][3 * c + a]) / (3 * h);
        if (F < 0) b[q][c] -= F * v;
      }
      if (F > 0) aP[c] += F;
    }
    for (let c = 0; c < nc; c++) {
      if (!m.wallA[c]) continue;
      // A cell whose centre lies at or behind the wall holds the field carried on to there, so its own value over a
      // clamped distance is no wall shear (a pipe cut out of the grid came out 2 % low on friction at every grid
      // size): the shear comes from the velocity at a point off the wall in the cell further in. Written as the
      // implicit term plus the difference, which keeps the diagonal.
      const pc = probe ? m.wallP[c] : -1;
      if (pc < 0) { aP[c] += muW[c] * m.wallA[c] / m.wallD[c]; continue; }
      const D = muW[c] * m.wallA[c] / m.wallH[c];
      aP[c] += D;
      for (let q = 0; q < 3; q++) {
        const g = gu[q];
        let v = U[q][pc] + g[3 * pc] * m.wallR[3 * c] + g[3 * pc + 1] * m.wallR[3 * c + 1] + g[3 * pc + 2] * m.wallR[3 * c + 2];
        b[q][c] += D * U[q][c] - D * v;
      }
    }
    // Momentum: relaxed, solved component by component by Gauss-Seidel sweeps.
    const rm = [0, 0, 0];
    for (let q = 0; q < 3; q++) {
      const u = U[q], bq = b[q];
      for (let c = 0; c < nc; c++) bq[c] += -m.vol[c] * gp[3 * c + q] + (1 - alphaU) / alphaU * aP[c] * u[c];
      let r = 0;
      for (let c = 0; c < nc; c++) {
        let s = bq[c] - aP[c] / alphaU * u[c];
        for (let k = ptr[c]; k < ptr[c + 1]; k++) s += aN[k] * u[adj[k]];
        r += Math.abs(s);
      }
      rm[q] = r;
      for (let sw = 0; sw < sweeps; sw++) for (let pass = 0; pass < 2; pass++) for (let cc = 0; cc < nc; cc++) {
        const c = pass ? nc - 1 - cc : cc;
        let s = bq[c];
        for (let k = ptr[c]; k < ptr[c + 1]; k++) s += aN[k] * u[adj[k]];
        u[c] = s * alphaU / aP[c];
      }
    }
    // SIMPLEC: D = V / (a_P/α − Σ a_N).
    for (let c = 0; c < nc; c++) {
      let s = aP[c] / alphaU;
      for (let k = ptr[c]; k < ptr[c + 1]; k++) s -= aN[k];
      Dp[c] = m.vol[c] / s;
    }
    // Rhie-Chow face fluxes: the mean of u + D ∇p less D times the pressure step across the face.
    for (let f = 0; f < nf; f++) {
      const o = fo[f], n = fn[f], a = fa[f], w = fw[f], Df = w * Dp[o] + (1 - w) * Dp[n];
      let dp = p[n] - p[o], um = w * (U[a][o] + Dp[o] * gp[3 * o + a]) + (1 - w) * (U[a][n] + Dp[n] * gp[3 * n + a]);
      if (fskew[f]) {
        dp += tan(gp, n, frn, f, a) - tan(gp, o, fro, f, a);
        um += w * tan(gu[a], o, fro, f, a) + (1 - w) * tan(gu[a], n, frn, f, a);
      }
      flux[f] = rho * fA[f] * (um - Df * dp / fd[f]);
      pK[f] = rho * fA[f] * Df / fd[f];
    }
    for (let i = 0; i < nb; i++) {
      if (kind[i] !== 3) continue;
      const c = m.bcell[i], a = m.baxis[i], sg = m.bsign[i];
      bflux[i] = rho * m.bA[i] * (sg * U[a][c] - Dp[c] * ((pFix[i] - p[c]) / m.bd[i] - sg * gp[3 * c + a]));
    }
    // Pressure correction.
    pD.fill(0); pB.fill(0);
    for (let f = 0; f < nf; f++) {
      const o = fo[f], n = fn[f], k = pK[f];
      PA.val[fso[f]] = -k; PA.val[fsn[f]] = -k;
      pD[o] += k; pD[n] += k; pB[o] -= flux[f]; pB[n] += flux[f];
    }
    for (let i = 0; i < nb; i++) {
      const c = m.bcell[i];
      pB[c] -= bflux[i];
      if (kind[i] === 3) pD[c] += rho * m.bA[i] * Dp[c] / m.bd[i];
    }
    let mass = 0;
    for (let c = 0; c < nc; c++) mass += Math.abs(pB[c]);
    solveP(!open, set.pTol ?? 0.01, 200);
    for (let f = 0; f < nf; f++) flux[f] += pK[f] * (pc[fo[f]] - pc[fn[f]]);
    for (let i = 0; i < nb; i++) if (kind[i] === 3) bflux[i] += rho * m.bA[i] * Dp[m.bcell[i]] / m.bd[i] * pc[m.bcell[i]];
    gradient(m, pc, pZero, undefined, gp);
    for (let c = 0; c < nc; c++) {
      p[c] += pc[c];
      for (let q = 0; q < 3; q++) U[q][c] -= Dp[c] * gp[3 * c + q];
    }
    if (sst) {
      for (let q = 0; q < 3; q++) gradient(m, U[q], uFix[q], wallU, gu[q]);
      sst.step(U, gu, flux, bflux, muF, muB, muW);
    }
    // Scaled residuals: by the first five iterations' largest (as other CFD codes do).
    if (it < 5) { refMom = Math.max(refMom, rm[0], rm[1], rm[2]); refMass = Math.max(refMass, mass); }
    const res: FlowResiduals = { u: rm[0] / (refMom || 1), v: rm[1] / (refMom || 1), w: rm[2] / (refMom || 1), mass: mass / (refMass || 1) };
    history.push(res);
    if (set.onIteration?.(it, res) === false) { it++; break; }
    if (it >= 5 && res.u < tol && res.v < tol && res.w < tol && res.mass < tol) { converged = true; it++; break; }
  }
  const out: FlowResult = { u: U[0], v: U[1], w: U[2], p, flux, bflux, iterations: it, converged, history, muW, muB };
  if (sst) {
    const yp = new Float64Array(nc);
    for (let e = 0; e < sst.wcell.length; e++) yp[sst.wcell[e]] = Math.max(yp[sst.wcell[e]], sst.utau[e] * sst.wallY(e) * rho / mu);
    out.k = sst.k; out.omega = sst.om; out.mut = sst.mut; out.yPlus = yp;
  }
  return out;
}

/** A sampler of a cell field: the value at a point from the cell that holds it and its gradient (NaN outside). */
export function sampler(m: FlowMesh, phi: Float64Array, wall?: number) {
  const g = new Float64Array(3 * m.nc);
  gradient(m, phi, null, wall, g);
  return (x: number, y: number, z: number) => {
    const c = cellAt(m, x, y, z);
    if (c < 0) return NaN;
    let v = phi[c];
    const P = [x, y, z];
    for (let a = 0; a < 3; a++) if (m.two[a]) v += g[3 * c + a] * (P[a] - m.cx[3 * c + a]);
    return v;
  };
}

/**
 * Force (N) of the fluid on the walls inside cells: pressure carried to the wall by the cell's gradient, plus the
 * viscous drag of the cell's velocity over the wall distance. The box's own faces are not counted.
 */
export function wallForce(pb: FlowProblem, r: FlowFields & { muW?: Float64Array }): [number, number, number] {
  const m = pb.mesh, F: [number, number, number] = [0, 0, 0], gp = new Float64Array(3 * m.nc);
  gradient(m, r.p, null, undefined, gp);
  const probe = !pb.turbulence, U = [r.u, r.v, r.w], gu = U.map(u => new Float64Array(3 * m.nc));
  if (probe) for (let a = 0; a < 3; a++) gradient(m, U[a], null, undefined, gu[a]);
  for (let c = 0; c < m.nc; c++) {
    const A = m.wallA[c];
    if (!A) continue;
    const d = m.wallD[c], n = [m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]];
    const pw = r.p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 1] * n[1] + gp[3 * c + 2] * n[2]);
    const pc = probe ? m.wallP[c] : -1;
    for (let a = 0; a < 3; a++) {
      let u = U[a][c] / d;
      if (pc >= 0) {
        const g = gu[a];
        let v = U[a][pc] + g[3 * pc] * m.wallR[3 * c] + g[3 * pc + 1] * m.wallR[3 * c + 1] + g[3 * pc + 2] * m.wallR[3 * c + 2];
        u = v / m.wallH[c];
      }
      F[a] += pw * A * n[a] + (r.muW ? r.muW[c] : pb.mu) * A * u;
    }
  }
  return F;
}
