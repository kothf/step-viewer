// Flow analysis (docs/FRS-flow.md, FL0): steady incompressible laminar flow by the finite volume method on a box
// of equal cells, collocated, SIMPLEC with Rhie-Chow face velocities. Units are SI (m, kg/m³, Pa·s, m/s, Pa).
//
// This is the solver's reference in TypeScript. Walls are the box's faces or blocked cells for now; cut cells,
// the octree, turbulence and the Rust loops come in the next slices of FL0.

/** A face of the box: axis 0..2 (x, y, z), side 0 (low) or 1 (high). Index = 2·axis + side. */
export type BoxFace = 0 | 1 | 2 | 3 | 4 | 5;

/** Velocity at a point (inlet profiles, moving walls). */
export type VelocityAt = (x: number, y: number, z: number) => readonly [number, number, number];

/** What happens at a face of the box. */
export type FlowBc =
  | { kind: "wall"; u?: readonly [number, number, number] } // no slip; `u` = the wall's own velocity (a lid)
  | { kind: "inlet"; u: readonly [number, number, number] | VelocityAt } // velocity given
  | { kind: "outlet"; p: number } // static pressure given, velocity zero gradient
  | { kind: "empty" }; // nothing crosses and nothing is felt: the third direction of a 2D problem

export interface FlowGrid {
  /** Cells along x, y, z. */
  n: readonly [number, number, number];
  /** Cell size along x, y, z (m). */
  h: readonly [number, number, number];
  /** The box's low corner (m). */
  o: readonly [number, number, number];
  /** 1 = blocked cell (solid), per cell `i + nx·(j + ny·k)`. */
  solid?: Uint8Array;
  /** Walls cutting through cells (cut.ts `cutCells`, which also sets `solid`). */
  cut?: CutCells;
}

export interface FlowProblem {
  grid: FlowGrid;
  /** Density (kg/m³). */
  rho: number;
  /** Dynamic viscosity (Pa·s). */
  mu: number;
  /** One per box face, in `BoxFace` order. */
  bc: readonly [FlowBc, FlowBc, FlowBc, FlowBc, FlowBc, FlowBc];
}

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
  /** Start from these fields (same grid). */
  start?: FlowFields;
  /** Pressure by plain Jacobi-preconditioned CG instead of multigrid (tests). */
  plainCg?: boolean;
  /** Relative tolerance of each pressure solve (0.01: SIMPLE needs no more per outer iteration). */
  pTol?: number;
  /** Called after each outer iteration; return false to stop. */
  onIteration?: (it: number, res: FlowResiduals) => boolean | void;
}

export interface FlowFields { u: Float64Array; v: Float64Array; w: Float64Array; p: Float64Array }

/** Scaled residuals of one outer iteration: momentum (per component) and continuity. */
export interface FlowResiduals { u: number; v: number; w: number; mass: number }

export interface FlowResult extends FlowFields {
  /** Outward mass flux (kg/s) per cell and face, `6·cell + face`. */
  flux: Float64Array;
  iterations: number;
  converged: boolean;
  history: FlowResiduals[];
}

import { Multigrid, mgcg, type SparseSym } from "./amg";
import type { CutCells } from "./cut";

const NB_OUT = -1, NB_SOLID = -2;

/** Neighbour of each cell across each face: a cell index, `NB_OUT` (the box face) or `NB_SOLID`. */
function neighbours(g: FlowGrid) {
  const [nx, ny, nz] = g.n, N = nx * ny * nz, nb = new Int32Array(6 * N), st = [1, nx, nx * ny];
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = i + nx * (j + ny * k), ijk = [i, j, k];
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      const q = ijk[a] + (s ? 1 : -1);
      let m = q < 0 || q >= g.n[a] ? NB_OUT : c + (s ? st[a] : -st[a]);
      if (m >= 0 && g.solid?.[m]) m = NB_SOLID;
      nb[6 * c + 2 * a + s] = m;
    }
  }
  return nb;
}

/** Centre of cell c. */
export function cellCentre(g: FlowGrid, c: number): [number, number, number] {
  const [nx, ny] = g.n, i = c % nx, j = Math.floor(c / nx) % ny, k = Math.floor(c / (nx * ny));
  return [g.o[0] + (i + 0.5) * g.h[0], g.o[1] + (j + 0.5) * g.h[1], g.o[2] + (k + 0.5) * g.h[2]];
}

/** The given velocity of a wall or inlet face of cell c. */
function faceVelocity(g: FlowGrid, bc: FlowBc, c: number, f: number, out: number[]) {
  out[0] = out[1] = out[2] = 0;
  const u = bc.kind === "wall" ? bc.u : bc.kind === "inlet" ? bc.u : undefined;
  if (!u) return;
  if (typeof u === "function") {
    const x = cellCentre(g, c), a = f >> 1;
    x[a] += (f & 1 ? 0.5 : -0.5) * g.h[a];
    const r = u(x[0], x[1], x[2]);
    out[0] = r[0]; out[1] = r[1]; out[2] = r[2];
  } else { out[0] = u[0]; out[1] = u[1]; out[2] = u[2]; }
}

/**
 * Gradient of a cell field by Gauss's theorem with face values: the mean of the two cells inside, linear
 * extrapolation at walls and inlets where `fixed` is null (zero gradient when there is no cell behind), the fixed
 * value where given (`fixed[6c + f]`, NaN = not fixed), zero gradient on empty faces.
 */
function gradient(g: FlowGrid, nb: Int32Array, phi: Float64Array, fixed: Float64Array | null, out: Float64Array) {
  const N = phi.length, cut = g.cut;
  for (let c = 0; c < N; c++) {
    if (g.solid?.[c]) { out[3 * c] = out[3 * c + 1] = out[3 * c + 2] = 0; continue; }
    if (cut && cut.vol[c] < 1) {
      // Gauss over the open faces; the wall holds the cell's own value (zero gradient across it).
      for (let a = 0; a < 3; a++) {
        let s = 0;
        for (let sd = 0; sd < 2; sd++) {
          const f = 2 * a + sd, sh = cut.open[6 * c + f];
          if (!sh) continue;
          const m = nb[6 * c + f], fx = fixed ? fixed[6 * c + f] : NaN;
          const v = m >= 0 ? 0.5 * (phi[c] + phi[m]) : fx === fx ? fx : phi[c];
          s += (sd ? 1 : -1) * sh * (v - phi[c]);
        }
        out[3 * c + a] = s / (cut.vol[c] * g.h[a]);
      }
      continue;
    }
    for (let a = 0; a < 3; a++) {
      let lo = 0, hi = 0;
      for (let s = 0; s < 2; s++) {
        const f = 2 * a + s, m = nb[6 * c + f];
        let v: number;
        const fx = fixed ? fixed[6 * c + f] : NaN;
        if (m >= 0) v = 0.5 * (phi[c] + phi[m]);
        else if (fx === fx) v = fx;
        else {
          const o = nb[6 * c + (f ^ 1)];
          v = o >= 0 ? 1.5 * phi[c] - 0.5 * phi[o] : phi[c];
        }
        if (s) hi = v; else lo = v;
      }
      out[3 * c + a] = (hi - lo) / g.h[a];
    }
  }
}

/** Preconditioned conjugate gradients on the pressure correction (symmetric, maybe singular with a compatible b). */
function pcg(N: number, diag: Float64Array, off: Float64Array, nb: Int32Array, solid: Uint8Array | undefined, b: Float64Array, x: Float64Array,
  singular: boolean, tol: number, maxIt: number) {
  const r = new Float64Array(N), z = new Float64Array(N), d = new Float64Array(N), q = new Float64Array(N);
  if (singular) {
    let s = 0, n = 0;
    for (let c = 0; c < N; c++) if (!solid?.[c]) { s += b[c]; n++; }
    s /= n;
    for (let c = 0; c < N; c++) if (!solid?.[c]) b[c] -= s;
  }
  const mul = (v: Float64Array, o: Float64Array) => {
    for (let c = 0; c < N; c++) {
      if (diag[c] === 0) { o[c] = 0; continue; }
      let s = diag[c] * v[c];
      for (let f = 0; f < 6; f++) { const m = nb[6 * c + f]; if (m >= 0) s -= off[6 * c + f] * v[m]; }
      o[c] = s;
    }
  };
  x.fill(0);
  let bn = 0;
  for (let c = 0; c < N; c++) { r[c] = b[c]; bn += b[c] * b[c]; }
  bn = Math.sqrt(bn);
  if (bn === 0) return 0;
  let rz = 0;
  for (let c = 0; c < N; c++) { z[c] = diag[c] ? r[c] / diag[c] : 0; d[c] = z[c]; rz += r[c] * z[c]; }
  let it = 0;
  for (; it < maxIt; it++) {
    mul(d, q);
    let dq = 0;
    for (let c = 0; c < N; c++) dq += d[c] * q[c];
    if (!(dq > 0)) break;
    const al = rz / dq;
    let rn = 0;
    for (let c = 0; c < N; c++) { x[c] += al * d[c]; r[c] -= al * q[c]; rn += r[c] * r[c]; }
    if (Math.sqrt(rn) < tol * bn) { it++; break; }
    let rz2 = 0;
    for (let c = 0; c < N; c++) { z[c] = diag[c] ? r[c] / diag[c] : 0; rz2 += r[c] * z[c]; }
    const be = rz2 / rz;
    rz = rz2;
    for (let c = 0; c < N; c++) d[c] = z[c] + be * d[c];
  }
  if (singular) {
    let s = 0, n = 0;
    for (let c = 0; c < N; c++) if (!solid?.[c]) { s += x[c]; n++; }
    s /= n;
    for (let c = 0; c < N; c++) if (!solid?.[c]) x[c] -= s;
  }
  return it;
}

/** The pressure correction's matrix as rows (−off-diagonals). */
function pressureMatrix(N: number, diag: Float64Array, off: Float64Array, nb: Int32Array): SparseSym {
  const ptr = new Int32Array(N + 1);
  for (let c = 0; c < N; c++) { let k = 0; for (let f = 0; f < 6; f++) if (nb[6 * c + f] >= 0 && diag[c]) k++; ptr[c + 1] = ptr[c] + k; }
  const col = new Int32Array(ptr[N]), val = new Float64Array(ptr[N]);
  for (let c = 0; c < N; c++) {
    if (!diag[c]) continue;
    let k = ptr[c];
    for (let f = 0; f < 6; f++) { const m = nb[6 * c + f]; if (m >= 0) { col[k] = m; val[k] = -off[6 * c + f]; k++; } }
  }
  return { n: N, ptr, col, val, diag: diag.slice() };
}

/** 2 × 2 × 2 blocks of the box's cells (fewer along a direction with one cell); blocked cells left out. */
function boxBlocks(g: FlowGrid) {
  const [nx, ny, nz] = g.n, bx = Math.ceil(nx / 2), by = Math.ceil(ny / 2), bz = Math.ceil(nz / 2);
  const agg = new Int32Array(nx * ny * nz), used = new Int32Array(bx * by * bz).fill(-1);
  let n = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = i + nx * (j + ny * k);
    if (g.solid?.[c]) { agg[c] = -1; continue; }
    const B = (i >> 1) + bx * ((j >> 1) + by * (k >> 1));
    if (used[B] < 0) used[B] = n++;
    agg[c] = used[B];
  }
  return { agg, n };
}

/** Solves a steady laminar flow problem. */
export function solveFlow(pb: FlowProblem, set: FlowSettings = {}): FlowResult {
  const g = pb.grid, [nx, ny, nz] = g.n, N = nx * ny * nz, h = g.h, solid = g.solid;
  const { rho, mu, bc } = pb;
  const alphaU = set.alphaU ?? 0.9, maxIt = set.iterations ?? 2000, tol = set.tol ?? 1e-6, blend = set.blend ?? 1, sweeps = set.sweeps ?? 2;
  const V = h[0] * h[1] * h[2], A = [h[1] * h[2], h[0] * h[2], h[0] * h[1]];
  const nb = neighbours(g), cut = g.cut;
  // Open face areas and fluid volumes (cut cells keep their shares).
  const AF = new Float64Array(6 * N), VC = new Float64Array(N);
  for (let c = 0; c < N; c++) {
    VC[c] = V * (cut ? cut.vol[c] : 1);
    for (let f = 0; f < 6; f++) AF[6 * c + f] = A[f >> 1] * (cut ? cut.open[6 * c + f] : 1);
  }
  const U = [set.start?.u.slice() ?? new Float64Array(N), set.start?.v.slice() ?? new Float64Array(N), set.start?.w.slice() ?? new Float64Array(N)];
  const p = set.start?.p.slice() ?? new Float64Array(N);
  const flux = new Float64Array(6 * N);
  const aN = new Float64Array(6 * N), aP = new Float64Array(N), Dp = new Float64Array(N);
  const b = [new Float64Array(N), new Float64Array(N), new Float64Array(N)];
  const gp = new Float64Array(3 * N), gu = [new Float64Array(3 * N), new Float64Array(3 * N), new Float64Array(3 * N)];
  const pD = new Float64Array(N), pO = new Float64Array(6 * N), pB = new Float64Array(N), pc = new Float64Array(N);
  const ub = new Float64Array(18 * N); // given velocity of wall and inlet faces, 3 per face
  const pFix = new Float64Array(6 * N).fill(NaN); // fixed pressure (outlets)
  const uFix = [new Float64Array(6 * N).fill(NaN), new Float64Array(6 * N).fill(NaN), new Float64Array(6 * N).fill(NaN)];
  const tmp = [0, 0, 0];
  const pZero = new Float64Array(6 * N).fill(NaN); // p' is zero where p is fixed
  let open = false;
  for (let c = 0; c < N; c++) {
    if (solid?.[c]) continue;
    for (let f = 0; f < 6; f++) {
      const m = nb[6 * c + f];
      if (m >= 0) continue;
      const k = m === NB_SOLID ? "wall" : bc[f].kind;
      if (m === NB_OUT) faceVelocity(g, bc[f], c, f, tmp); else tmp[0] = tmp[1] = tmp[2] = 0;
      ub.set(tmp, 18 * c + 3 * f);
      if (k === "outlet") { pFix[6 * c + f] = (bc[f] as { p: number }).p; pZero[6 * c + f] = 0; open = true; }
      if (k === "wall" || k === "inlet") for (let q = 0; q < 3; q++) uFix[q][6 * c + f] = tmp[q];
      if (k === "inlet") {
        const a = f >> 1, sg = f & 1 ? 1 : -1;
        flux[6 * c + f] = rho * AF[6 * c + f] * sg * tmp[a];
      }
    }
  }
  // Start: face fluxes from the start velocities (inlets already set).
  for (let c = 0; c < N; c++) {
    if (solid?.[c]) continue;
    for (let f = 0; f < 6; f++) {
      const m = nb[6 * c + f], a = f >> 1, sg = f & 1 ? 1 : -1;
      if (m >= 0) flux[6 * c + f] = rho * AF[6 * c + f] * sg * 0.5 * (U[a][c] + U[a][m]);
      else if (m === NB_OUT && bc[f].kind === "outlet") flux[6 * c + f] = rho * AF[6 * c + f] * sg * U[a][c];
    }
  }
  const history: FlowResiduals[] = [];
  let converged = false, it = 0;
  let refMom = 0, refMass = 0;
  for (; it < maxIt; it++) {
    // Momentum coefficients (the same for the three components: walls hold all of them).
    gradient(g, nb, p, pFix, gp);
    for (let q = 0; q < 3; q++) gradient(g, nb, U[q], uFix[q], gu[q]);
    for (let c = 0; c < N; c++) {
      aP[c] = 0;
      b[0][c] = b[1][c] = b[2][c] = 0;
      if (solid?.[c]) continue;
      let ap = 0;
      for (let f = 0; f < 6; f++) {
        const m = nb[6 * c + f], a = f >> 1, F = flux[6 * c + f];
        aN[6 * c + f] = 0;
        if (m >= 0) {
          const D = mu * AF[6 * c + f] / h[a];
          aN[6 * c + f] = D + Math.max(-F, 0);
          ap += D + Math.max(F, 0);
          if (blend) {
            // Deferred correction: linear upwind minus upwind, on the right-hand side.
            const up = F >= 0 ? c : m, r = (F >= 0 ? 1 : -1) * (f & 1 ? 1 : -1) * 0.5 * h[a];
            for (let q = 0; q < 3; q++) b[q][c] -= blend * F * gu[q][3 * up + a] * r;
          }
          continue;
        }
        if (m === NB_SOLID && cut) continue; // the cut wall below stands for it
        const kind = m === NB_SOLID ? "wall" : bc[f].kind;
        if (kind === "empty") continue;
        if (kind === "outlet") { ap += Math.max(F, 0); continue; }
        // Wall or inlet: diffusion to the face value, second order when there is a cell behind.
        const D = 2 * mu * AF[6 * c + f] / h[a];
        ap += D;
        const o = nb[6 * c + (f ^ 1)];
        for (let q = 0; q < 3; q++) {
          const v = ub[18 * c + 3 * f + q];
          b[q][c] += D * v;
          if (o >= 0) b[q][c] += mu * AF[6 * c + f] * (2 * v - 3 * U[q][c] + U[q][o]) / (3 * h[a]);
          if (F < 0) b[q][c] -= F * v;
        }
        if (F > 0) ap += F;
      }
      if (cut && cut.wallA[c]) ap += mu * cut.wallA[c] / cut.wallD[c];
      aP[c] = ap;
    }
    // Momentum: relaxed, solved component by component by Gauss-Seidel sweeps.
    let rm = [0, 0, 0];
    for (let q = 0; q < 3; q++) {
      const u = U[q], bq = b[q];
      for (let c = 0; c < N; c++) {
        if (!aP[c]) continue;
        bq[c] += -VC[c] * gp[3 * c + q] + (1 - alphaU) / alphaU * aP[c] * u[c];
      }
      // Residual of the unrelaxed equation at the start of the solve.
      let r = 0;
      for (let c = 0; c < N; c++) {
        if (!aP[c]) continue;
        let s = bq[c] - aP[c] / alphaU * u[c];
        for (let f = 0; f < 6; f++) { const m = nb[6 * c + f]; if (m >= 0) s += aN[6 * c + f] * u[m]; }
        r += Math.abs(s);
      }
      rm[q] = r;
      for (let sw = 0; sw < sweeps; sw++) {
        for (let pass = 0; pass < 2; pass++) {
          for (let cc = 0; cc < N; cc++) {
            const c = pass ? N - 1 - cc : cc;
            if (!aP[c]) continue;
            let s = bq[c];
            for (let f = 0; f < 6; f++) { const m = nb[6 * c + f]; if (m >= 0) s += aN[6 * c + f] * u[m]; }
            u[c] = s * alphaU / aP[c];
          }
        }
      }
    }
    // SIMPLEC: D = V / (a_P/α − Σ a_N).
    for (let c = 0; c < N; c++) {
      if (!aP[c]) { Dp[c] = 0; continue; }
      let s = aP[c] / alphaU;
      for (let f = 0; f < 6; f++) if (nb[6 * c + f] >= 0) s -= aN[6 * c + f];
      Dp[c] = VC[c] / s;
    }
    // Rhie-Chow face fluxes: the mean of u + D ∇p (H/a in other codes, bounded in cut cells) less D times the
    // pressure step across the face.
    for (let c = 0; c < N; c++) {
      if (solid?.[c]) continue;
      for (let f = 1; f < 6; f += 2) {
        const m = nb[6 * c + f], a = f >> 1;
        if (m < 0) continue;
        const Df = 0.5 * (Dp[c] + Dp[m]);
        const un = 0.5 * (U[a][c] + Dp[c] * gp[3 * c + a] + U[a][m] + Dp[m] * gp[3 * m + a]) - Df * (p[m] - p[c]) / h[a];
        const F = rho * AF[6 * c + f] * un;
        flux[6 * c + f] = F; flux[6 * m + f - 1] = -F;
      }
      for (let f = 0; f < 6; f++) {
        if (nb[6 * c + f] !== NB_OUT || bc[f].kind !== "outlet") continue;
        const a = f >> 1, sg = f & 1 ? 1 : -1;
        const un = sg * U[a][c] - Dp[c] * ((pFix[6 * c + f] - p[c]) / (0.5 * h[a]) - sg * gp[3 * c + a]);
        flux[6 * c + f] = rho * AF[6 * c + f] * un;
      }
    }
    // Pressure correction.
    let mass = 0;
    for (let c = 0; c < N; c++) {
      pD[c] = 0; pB[c] = 0;
      if (solid?.[c]) continue;
      let d = 0, s = 0;
      for (let f = 0; f < 6; f++) {
        const m = nb[6 * c + f], a = f >> 1;
        pO[6 * c + f] = 0;
        s -= flux[6 * c + f];
        if (m >= 0) { const k = rho * AF[6 * c + f] * 0.5 * (Dp[c] + Dp[m]) / h[a]; pO[6 * c + f] = k; d += k; }
        else if (m === NB_OUT && bc[f].kind === "outlet") d += rho * AF[6 * c + f] * Dp[c] / (0.5 * h[a]);
      }
      pD[c] = d; pB[c] = s; mass += Math.abs(s);
    }
    if (set.plainCg) pcg(N, pD, pO, nb, solid, pB, pc, !open, 1e-4, 2000);
    else {
      const A = pressureMatrix(N, pD, pO, nb), M = new Multigrid(A, (B, l) => l === 0 ? boxBlocks(g) : null);
      mgcg(A, M, pB, pc, !open, set.pTol ?? 0.01, 200);
    }
    for (let c = 0; c < N; c++) {
      if (solid?.[c]) continue;
      for (let f = 0; f < 6; f++) {
        const m = nb[6 * c + f], a = f >> 1;
        if (m >= 0) flux[6 * c + f] += pO[6 * c + f] * (pc[c] - pc[m]);
        else if (m === NB_OUT && bc[f].kind === "outlet") flux[6 * c + f] += rho * AF[6 * c + f] * Dp[c] / (0.5 * h[a]) * pc[c];
      }
    }
    gradient(g, nb, pc, pZero, gp);
    for (let c = 0; c < N; c++) {
      if (solid?.[c]) continue;
      p[c] += pc[c];
      for (let q = 0; q < 3; q++) U[q][c] -= Dp[c] * gp[3 * c + q];
    }
    // Scaled residuals: by the first five iterations' largest (as other CFD codes do).
    if (it < 5) { refMom = Math.max(refMom, rm[0], rm[1], rm[2]); refMass = Math.max(refMass, mass); }
    const res: FlowResiduals = { u: rm[0] / (refMom || 1), v: rm[1] / (refMom || 1), w: rm[2] / (refMom || 1), mass: mass / (refMass || 1) };
    history.push(res);
    if (set.onIteration?.(it, res) === false) { it++; break; }
    if (it >= 5 && res.u < tol && res.v < tol && res.w < tol && res.mass < tol) { converged = true; it++; break; }
  }
  return { u: U[0], v: U[1], w: U[2], p, flux, iterations: it, converged, history };
}

/** Value of a cell field at a point by trilinear interpolation of cell centres (clamped to the outer centres). */
export function sampleField(g: FlowGrid, phi: Float64Array, x: number, y: number, z: number) {
  const P = [x, y, z], i0 = [0, 0, 0], t = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const s = (P[a] - g.o[a]) / g.h[a] - 0.5, n = g.n[a];
    if (n === 1) { i0[a] = 0; t[a] = 0; continue; }
    const k = Math.min(Math.max(Math.floor(s), 0), n - 2);
    i0[a] = k; t[a] = Math.min(Math.max(s - k, 0), 1);
  }
  const [nx, ny] = g.n;
  let v = 0, ws = 0;
  for (let d = 0; d < 8; d++) {
    const di = d & 1, dj = (d >> 1) & 1, dk = (d >> 2) & 1;
    const w = (di ? t[0] : 1 - t[0]) * (dj ? t[1] : 1 - t[1]) * (dk ? t[2] : 1 - t[2]);
    if (!w) continue;
    const i = Math.min(i0[0] + di, g.n[0] - 1), j = Math.min(i0[1] + dj, g.n[1] - 1), k = Math.min(i0[2] + dk, g.n[2] - 1), c = i + nx * (j + ny * k);
    if (g.solid?.[c]) continue; // blocked cells hold no value
    v += w * phi[c]; ws += w;
  }
  return ws ? v / ws : NaN;
}

/**
 * Force (N) of the fluid on the walls that cut through cells: pressure carried to the wall by the cell's gradient,
 * plus the viscous drag of the cell's velocity over the wall distance. Box faces are not counted.
 */
export function wallForce(pb: FlowProblem, r: FlowFields): [number, number, number] {
  const g = pb.grid, cut = g.cut, F: [number, number, number] = [0, 0, 0];
  if (!cut) return F;
  const N = r.p.length, nb = neighbours(g), gp = new Float64Array(3 * N);
  gradient(g, nb, r.p, null, gp);
  for (let c = 0; c < N; c++) {
    const A = cut.wallA[c];
    if (!A || g.solid?.[c]) continue;
    const d = cut.wallD[c], n = [cut.wallN[3 * c], cut.wallN[3 * c + 1], cut.wallN[3 * c + 2]];
    const pw = r.p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 1] * n[1] + gp[3 * c + 2] * n[2]);
    const U = [r.u[c], r.v[c], r.w[c]];
    for (let a = 0; a < 3; a++) F[a] += pw * A * n[a] + pb.mu * A * U[a] / d;
  }
  return F;
}
