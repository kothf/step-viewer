// Flow analysis (docs/FRS-flow.md, FL0): steady incompressible laminar flow on the octree grid of mesh.ts by the
// finite volume method: collocated, SIMPLEC with Rhie-Chow face velocities, linear upwind convection by deferred
// correction, faces between cells of different sizes corrected by the cells' gradients. Units are SI.
//
// Turbulence: the k-ω SST model of sst.ts, when the problem asks for it. This is the solver's reference in
// TypeScript; the Rust loops come in the next slices of FL0.

import { Multigrid, colours, mgcg, type SparseSym } from "./amg";
import { Team } from "./team";
import { ABS_SUM, CORRECT, RC_FACE_POROUS, DP, TIME_FLUX, TIME_TERM, FLUX_FIX, GRAD_CELL, GRAD_SET, MOM_CELL, MOM_FACE, MOM_GS, MOM_SRC, P_CELL, RC_FACE, teamMesh } from "./ops";
import { cellAt, wallAt, type FlowMesh } from "./mesh";
import { Sst, type Turbulence } from "./sst";
import { Energy, levelsOf, nextLevel, type FlowHeat, type HeatResult } from "./energy";

/** Velocity at a point (inlet profiles, moving walls). */
export type VelocityAt = (x: number, y: number, z: number) => readonly [number, number, number];

/** What happens at a patch of the grid's boundary. */
export type FlowBc =
  | { kind: "wall"; u?: readonly [number, number, number] } // no slip; `u` = the wall's own velocity (a lid)
  | { kind: "inlet"; u: readonly [number, number, number] | VelocityAt } // velocity given
  // static pressure given, velocity zero gradient; `jump` = the pressure a fan or a grille in the opening sets
  // against the flow out through it (Pa, at the volume flow out of the region, m³/s, negative = in); `slope` =
  // the least slope of the jump (Pa per m³/s) the solver steadies itself with while the flow is still far off
  // `entry` = what the fluid coming in through the opening meets: "total" = it starts from rest at p outside, so
  // each face's pressure is lower by its own dynamic pressure (without it nothing holds a faster column of
  // inflow back and the solve runs away at Reynolds numbers of thousands); "even" = the same less the patch's
  // mean dynamic pressure (a fan's discharge: its static pressure is given, its total pressure is even).
  | { kind: "outlet"; p: number; jump?: (q: number) => number; slope?: number; entry?: "total" | "even" }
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
  /** Start from these fields (same grid); with turbulence also its k and ω when given. */
  start?: FlowFields & { k?: Float64Array; omega?: Float64Array; mut?: Float64Array; /** Face mass fluxes of the start (a transient run's first step). */ flux?: Float64Array };
  /** Relative tolerance of each pressure solve (0.01: SIMPLE needs no more per outer iteration). */
  pTol?: number;
  /** Velocity gradients take the walls inside cells as holding zero (default: the cell's own value). */
  wallGradient?: boolean;
  /**
   * Gradients take the velocity along a wall face of the box as the cell's own (default: with turbulence). A wall
   * function's profile is flat down to the cell's centre, so the wall's own speed in the gradient gives the cell a
   * slope it does not have; where cells of two sizes meet at the wall that slope took momentum from the lower small
   * cell, and a slow zone grew for 12 heights ahead of a block on a fixed ground (its drag read a third).
   */
  freeWalls?: boolean;
  /** Hold on cut cells under half full, as a share of a whole cell's convection (default 0.05, 0 = none): see `solveFlow`. */
  hold?: number;
  /** A stronger hold on cut cells under `SLIVER` full, growing as 1 / share (default 0). */
  sliver?: number;
  /** Friction between a cut cell and its neighbours over the distance between their fluid's middles (default off). */
  nearSlivers?: boolean;
  /** Cut cells' viscous stress takes least-squares slopes over the neighbours (default off: it raised the pressure drag of wings). */
  cutLsq?: boolean;
  /**
   * Porous bodies with the plain Rhie-Chow faces and no carried face pressures at their surface (default off): steadier
   * where the porous treatment runs away, a few per cent off in the drop across a body (11 % on a slab in a plug flow).
   */
  porousPlain?: boolean;
  /** The same hold on every cell, as a share of a whole cell's convection (default 0): for flows driven by pressure openings alone. */
  inertia?: number;
  /**
   * Wall shear of cut cells whose centre is at or behind the wall from a point further in (default true; laminar
   * only). It leaves such a cell's own velocity without a wall term, and where convection rules (cell Reynolds
   * numbers of tens, pipes near Reynolds 2,000) those cells flip for ever or run away: false = the cell's own value
   * over its clamped distance, which settles and reads a developed pipe 2 % low.
   */
  probe?: boolean;
  /** Called after each outer iteration; return false to stop. `now` = the fields as they stand (the solver's own arrays: read, do not keep). */
  onIteration?: (it: number, res: FlowResiduals, now: FlowFields & { muW: Float64Array }) => boolean | void;
  /**
   * Time stepping (FL4): `steps` steps of `dt` seconds, second order backward in time (the first step backward
   * Euler), each solved by up to `inner` outer iterations (default 20) until its residuals fall `innerDrop` (default
   * 1e-3) below the step's first. `start` is the state at t = 0. `onStep` is called after each step with the fields as
   * they stand (read, do not keep); return false to stop. Without it the solve is steady.
   */
  transient?: FlowTransient;
  /** What the solver itself reads and decides as it goes (wind tunnel, flows in time): kept as data, so the desktop app's solver does the same. */
  monitor?: FlowMonitor;
}

/**
 * Readings the solver takes and stops it makes by itself. `loads` = `wallLoads` every `every` iterations of a steady
 * run (the last `keep` kept) and after every time step, about `about`, with `owner` → per body, and `sym` = the axis of a
 * symmetry plane (forces in the plane doubled, none across it; of the moments only the one about its normal, doubled).
 * `runaway`: a steady run stops when its worst residual (u, v, w, mass) is not finite or passes `factor` × its largest of
 * the first three iterations after `after` iterations. `steady`: a steady run stops when the kept readings' force settles
 * (`forcesSteady` with `rel` while the worst residual is under `tol`, else `relMean`). Time runs: `openings` = per opening
 * (patch 6 + i) the volume flow out, Σ (p + pRef)·A and Σ A after each step; `frames` = the fields (Float32) every so many
 * steps and after the last. A step whose first velocity or pressure is not finite stops the run (`stop` "away").
 */
export interface FlowMonitor {
  loads?: { every: number; keep: number; about: readonly number[]; probe: boolean; owner?: Int32Array; parts: number; sym?: number };
  runaway?: { after: number; factor: number };
  steady?: { tol: number; rel: number; relMean: number };
  openings?: { count: number; pRef: number };
  frames?: number;
}
/** What `FlowMonitor` gathered. `loads`/`stepLoads`: per reading 9 numbers (pressure, friction, moment) for the whole model, then 9 per body. */
export interface FlowMonitorResult {
  at: number[]; loads: number[][]; stop: "" | "away" | "steady"; worst: number; hard: number;
  times: number[]; stepLoads: number[][]; open: number[][];
  frames: { t: number[]; u: Float32Array[]; v: Float32Array[]; w: Float32Array[]; p: Float32Array[] };
}

/** Whether the force of the kept readings (9 numbers each, `FlowMonitorResult.loads`) has stopped moving: the means of their two halves within `rel` of its size. */
export function readingsSteady(seen: readonly number[][], keep: number, rel: number): boolean {
  if (seen.length < keep) return false;
  const h = seen.length >> 1, a = [0, 0, 0], b = [0, 0, 0];
  seen.forEach((x, i) => { const t = i < h ? a : b, n = i < h ? h : seen.length - h; for (let q = 0; q < 3; q++) t[q] += (x[q] + x[3 + q]) / n; });
  const size = Math.hypot(...b), d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return size > 0 && d <= rel * size;
}

export interface FlowTransient {
  dt: number; steps: number; inner?: number; innerDrop?: number;
  /** Inlet speeds of patch `patch` times this at time t (end of the step), for inlets that change in time (default 1). */
  scale?: (patch: number, t: number) => number;
  /** Called after each step with no fields (progress); return false to stop. */
  onTick?: (step: number, t: number, iterations: number) => boolean | void;
  onStep?: (step: number, t: number, now: FlowFields & { muW: Float64Array; flux: Float64Array; /** Boundary face mass fluxes, kg/s, positive out. */ bflux: Float64Array }, iterations: number) => boolean | void;
}

export interface FlowFields { u: Float64Array; v: Float64Array; w: Float64Array; p: Float64Array }

/** Scaled residuals of one outer iteration: momentum (per component) and continuity. */
export interface FlowResiduals { u: number; v: number; w: number; mass: number; /** Temperature, with heat in the flow. */ t?: number }

export interface FlowProblem {
  mesh: FlowMesh;
  /** Density (kg/m³) and dynamic viscosity (Pa·s). */
  rho: number; mu: number;
  /** One per patch of the grid's boundary faces (a box: its six faces in `BoxFace` order). */
  bc: readonly FlowBc[];
  /** Turbulent flow by the k-ω SST model; absent = laminar. */
  turbulence?: Turbulence;
  /** Heat in the flow: the temperature is solved with it, and with `beta` and `g` the warm fluid rises. */
  heat?: FlowHeat;
  /**
   * Porous media (FR-FBC-007, Darcy-Forchheimer): per cell the body force −(a + b |u|) u per volume, a = μ/K
   * (Pa·s/m²), b = ½ ρ C (kg/m⁴), each already times the share of the cell that is porous. Zero elsewhere.
   */
  porous?: { a: Float64Array; b: Float64Array };
  /**
   * Rotating regions (FR-FBC-020, multiple reference frames, steady "frozen rotor"): `cell[c]` = 0 for cells at rest,
   * k for cells turning with `list[k − 1]` (`omega` rad/s about `origin`, m). The velocity stays the absolute one;
   * inside a region convection takes the flux relative to the turning frame and the Coriolis force ρ Ω × u acts.
   */
  frames?: { cell: Uint8Array; list: readonly RotatingFrame[] };
  /** Velocity of the walls inside cells, m/s, 3 per cell (absent = at rest): a turning part's walls move at Ω × r. */
  wallVel?: Float64Array;
  /**
   * Turn rate (rad/s, 3 per cell) of the walls inside cells that move as a turning body: the wall's own shear then
   * counts μ (∇u)ᵀn, which a wall sliding round a curve has (a turning cylinder's torque read 38 % low without it).
   */
  wallSpin?: Float64Array;
}

export interface RotatingFrame { omega: readonly [number, number, number]; origin: readonly [number, number, number] }

/** Ω × (x − o). */
export function frameVelocity(F: RotatingFrame, x: number, y: number, z: number): [number, number, number] {
  const [a, b, c] = F.omega, rx = x - F.origin[0], ry = y - F.origin[1], rz = z - F.origin[2];
  return [b * rz - c * ry, c * rx - a * rz, a * ry - b * rx];
}

/** Gradients of u, v, w, p (3 per cell each), each field's lowest and highest over a cell and its neighbours (8 per cell) and T's gradient: plots.ts `fieldOf`'s work. */
/** Single precision: for drawing only. */
export interface PlotPre { g: [Float32Array, Float32Array, Float32Array, Float32Array]; lim: Float32Array | Float64Array; gt?: Float32Array }

export interface FlowResult extends FlowFields {
  /** What plots need, from the desktop app for a grid it holds (`FlowMesh.native`): the page cannot make gradients without the faces. */
  plots?: PlotPre;
  /** Mass flux (kg/s) through each internal face, owner to neighbour, and out of each boundary face. */
  flux: Float64Array; bflux: Float64Array;
  iterations: number;
  converged: boolean;
  history: FlowResiduals[];
  /** Viscosity that gives each wall its shear over the wall distance: walls inside cells, boundary faces. */
  muW: Float64Array; muB: Float64Array;
  /** Turbulent flow: k (m²/s²), ω (1/s), turbulent viscosity (Pa·s) per cell, y+ of each wall cell (0 elsewhere). */
  k?: Float64Array; omega?: Float64Array; mut?: Float64Array; yPlus?: Float64Array;
  /** With heat in the flow: temperatures and heat flows. */
  heat?: HeatResult;
  /** With `FlowSettings.monitor`. */
  monitor?: FlowMonitorResult;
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
  const { nc, nf, fo, fn, fa, fA, fw } = m;
  // Two work arrays per grid, kept.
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
  gradientEdges(m, phi, fixed, wall, den, acc);
  for (let c = 0; c < nc; c++) for (let a = 0; a < 3; a++) out[3 * c + a] = den[3 * c + a] > 1e-9 * m.vol[c] ? acc[3 * c + a] / den[3 * c + a] : 0;
  gradientSkew(m, den, acc, out);
}

/** The gradient's sums at boundary faces and at walls inside cells. */
function gradientEdges(m: FlowMesh, phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, den: Float64Array, acc: Float64Array) {
  const { nc, nb } = m;
  for (let b = 0; b < nb; b++) {
    const c = m.bcell[b], a = m.baxis[b], fx = fixed ? fixed[b] : NaN;
    if (a === 3) {
      // A face on an opening inside the box: any direction.
      if (fx === fx) for (let q = 0; q < 3; q++) acc[3 * c + q] += m.bn[3 * b + q] * m.bA[b] * (fx - phi[c]);
    } else if (fx === fx) acc[3 * c + a] += m.bsign[b] * m.bA[b] * (fx - phi[c]);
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
}

/** The gradient's correction where cells of different sizes meet, level by level from the largest. */
function gradientSkew(m: FlowMesh, den: Float64Array, acc: Float64Array, out: Float64Array) {
  const { fo, fn, fa, fA, fw, fro, frn, skew, skewAt } = m;
  const set = (c: number) => { for (let a = 0; a < 3; a++) out[3 * c + a] = den[3 * c + a] > 1e-9 * m.vol[c] ? acc[3 * c + a] / den[3 * c + a] : 0; };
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
/** Cut cells less full than this count as slivers for `FlowSettings.sliver`. */
export const SLIVER = 0.2;
export function solveFlow(pb: FlowProblem, set: FlowSettings = {}): FlowResult {
  const m = pb.mesh, { nc, nf, nb, fo, fn, fa, fA, fd, fw, ptr, fso, fsn } = m;
  const { rho, mu, bc } = pb;
  const muB = new Float64Array(nb).fill(mu), muW = new Float64Array(nc).fill(mu);
  const alphaU = set.alphaU ?? 0.9, maxIt = set.iterations ?? 2000, tol = set.tol ?? 1e-6, blend = set.blend ?? 1, sweeps = set.sweeps ?? 2;
  const wallU = set.wallGradient ? 0 : undefined, limit = set.limit !== false;
  // The arrays the loops work on are the team's: in the WebAssembly memory its threads share.
  const team = new Team(180 * nf + 70 * ptr[nc] + 840 * nc + (1 << 20), Math.max(ptr[nc], nf, nc));
  try {
  const tm = teamMesh(team, m);
  const U = [team.f64(nc), team.f64(nc), team.f64(nc)], p = team.f64(nc);
  if (set.start) { U[0].set(set.start.u); U[1].set(set.start.v); U[2].set(set.start.w); p.set(set.start.p); }
  const flux = team.f64(nf), bflux = new Float64Array(nb), muF = team.f64(nf).fill(mu), pK = team.f64(nf);
  if (set.start?.flux) flux.set(set.start.flux);
  const aN = team.f64(ptr[nc]), aP = team.f64(nc), Dp = team.f64(nc);
  const b = [team.f64(nc), team.f64(nc), team.f64(nc)], E = [team.f64(nf), team.f64(nf), team.f64(nf)];
  const gp = team.f64(3 * nc), gu = [team.f64(3 * nc), team.f64(3 * nc), team.f64(3 * nc)], den = team.f64(3 * nc), acc = team.f64(3 * nc);
  const pD = team.f64(nc), pB = team.f64(nc), pc = team.f64(nc);
  /** `gradient` with the faces' part and the division on the team. */
  // the pressure's own gradient for the wall law (`Turbulence.pgrad`), taken after the pressure is corrected
  const gpl = pb.turbulence?.pgrad ? team.f64(3 * nc) : null;
  const grad = (phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, out: Float64Array, w = tm.fw) => {
    team.run(GRAD_CELL, nc, [tm.cfp, tm.cff, tm.fo, tm.fn, tm.fa, tm.fA, w, phi, tm.vol, den, acc]);
    gradientEdges(m, phi, fixed, wall, den, acc);
    team.run(GRAD_SET, nc, [den, acc, tm.vol, out]);
    gradientSkew(m, den, acc, out);
  };
  // Boundary faces: kind (0 empty, 1 wall, 2 inlet, 3 outlet), given velocity, fixed values.
  const freeWalls = set.freeWalls ?? !!pb.turbulence;
  const kind = new Uint8Array(nb), ub = new Float64Array(3 * nb);
  const pFix = new Float64Array(nb).fill(NaN), pZero = new Float64Array(nb).fill(NaN);
  const uFix = [new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN)];
  // the same with the velocity along a wall face left to the cell (`freeWalls`): what convection's gradients take
  const uFree = [new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN), new Float64Array(nb).fill(NaN)];
  const bn = m.bn;
  let open = false;
  // openings with a fan or a grille: patch, its area, the jump and its slope at the flow of the iteration before
  const jumps: number[] = [], jumpA = new Float64Array(bc.length), jumpJ = new Float64Array(bc.length), jumpS = new Float64Array(bc.length);
  for (let i = 0; i < nb; i++) jumpA[m.bpatch[i]] += m.bA[i];
  bc.forEach((c, k) => { if (c.kind === "outlet" && c.jump) jumps.push(k); });
  const entries = bc.some(c => c.kind === "outlet" && c.entry);
  for (let i = 0; i < nb; i++) {
    const c = bc[m.bpatch[i]];
    kind[i] = c.kind === "wall" ? 1 : c.kind === "inlet" ? 2 : c.kind === "outlet" ? 3 : 0;
    const u = c.kind === "wall" || c.kind === "inlet" ? c.u : undefined;
    if (u) {
      const r = typeof u === "function" ? u(m.bx[3 * i], m.bx[3 * i + 1], m.bx[3 * i + 2]) : u;
      ub[3 * i] = r[0]; ub[3 * i + 1] = r[1]; ub[3 * i + 2] = r[2];
    }
    if (kind[i] === 3) { pFix[i] = (c as { p: number }).p; pZero[i] = 0; open = true; }
    if (kind[i] === 1 || kind[i] === 2) for (let q = 0; q < 3; q++) { uFix[q][i] = ub[3 * i + q]; if (!(kind[i] === 1 && q !== m.baxis[i])) uFree[q][i] = ub[3 * i + q]; }
    if (kind[i] === 2) bflux[i] = rho * m.bA[i] * (bn[3 * i] * ub[3 * i] + bn[3 * i + 1] * ub[3 * i + 1] + bn[3 * i + 2] * ub[3 * i + 2]);
    else if (kind[i] === 3) { const c = m.bcell[i]; bflux[i] = rho * m.bA[i] * (bn[3 * i] * U[0][c] + bn[3 * i + 1] * U[1][c] + bn[3 * i + 2] * U[2][c]); }
  }
  for (let f = 0; f < nf; f++) flux[f] = rho * fA[f] * (fw[f] * U[fa[f]][fo[f]] + (1 - fw[f]) * U[fa[f]][fn[f]]);
  // Rotating regions and moving walls. `ffz` = the mass flux the turning frame itself passes through a face inside a
  // region (convection there takes flux − ffz); `ffw` = what a moving wall inside a cell passes out of it. Momentum
  // and k, ω take the conservative form, which counts the net flux out of a cell times its own value: `corr` puts back
  // what these two add to that sum, so the cell's own coefficient follows the absolute flux's continuity.
  const fr = pb.frames, vw = pb.wallVel;
  let cflux = flux;
  const ffz = fr ? new Float64Array(nf) : null, corr = fr || vw ? new Float64Array(nc) : null, ffw = vw ? new Float64Array(nc) : null;
  const zone: number[] = [];
  if (fr && ffz && corr) {
    cflux = team.f64(nf);
    for (let f = 0; f < nf; f++) {
      const o = fo[f], n = fn[f], k = fr.cell[o];
      if (!k || k !== fr.cell[n]) continue;
      const w = frameVelocity(fr.list[k - 1], m.cx[3 * o] + m.fro[3 * f], m.cx[3 * o + 1] + m.fro[3 * f + 1], m.cx[3 * o + 2] + m.fro[3 * f + 2]);
      ffz[f] = rho * fA[f] * w[fa[f]]; corr[o] += ffz[f]; corr[n] -= ffz[f];
    }
    for (let c = 0; c < nc; c++) if (fr.cell[c]) zone.push(c);
  }
  if (vw && ffw && corr) {
    // a turning body passes no fluid on the whole (∮(Ω×r)·n dA = 0), but its walls as the cells cut them (faceted,
    // normals from the open faces) leave a little over, which a closed region cannot get rid of: it is taken back
    // evenly over the moving walls' area
    let S = 0, A = 0;
    for (let c = 0; c < nc; c++) {
      if (!m.wallA[c]) continue;
      const d = vw[3 * c] * m.wallN[3 * c] + vw[3 * c + 1] * m.wallN[3 * c + 1] + vw[3 * c + 2] * m.wallN[3 * c + 2];
      const moving = vw[3 * c] !== 0 || vw[3 * c + 1] !== 0 || vw[3 * c + 2] !== 0;
      if (!moving) continue;
      ffw[c] = rho * m.wallA[c] * d; S += ffw[c]; A += m.wallA[c];
    }
    for (let c = 0; c < nc; c++) {
      if (!m.wallA[c] || !(vw[3 * c] !== 0 || vw[3 * c + 1] !== 0 || vw[3 * c + 2] !== 0)) continue;
      ffw[c] -= m.wallA[c] * S / A; corr[c] += ffw[c];
    }
  }
  const relative = () => { if (ffz) for (let f = 0; f < nf; f++) cflux[f] = flux[f] - ffz[f]; };
  // The pressure correction's matrix shares the cells' links.
  const PA: SparseSym = { n: nc, ptr: tm.ptr, col: tm.adj, val: team.f64(ptr[nc]), diag: pD };
  // Gauss-Seidel takes the cells colour by colour (cells of one colour share no face), forwards and back.
  const cl = colours(PA, true), ord = team.i32of(cl.ord), ncl = cl.cp.length - 1;
  // The box's 2 × 2 × 2 blocks coarsen every direction alike, which stalls on stretched cells (a long pipe took
  // 70 iterations per pressure solve instead of 6): there the blocks follow the strongest links instead.
  let stretch = 1;
  for (let a = 0; a < 3; a++) for (let q = 0; q < 3; q++) if (m.two[a] && m.two[q]) stretch = Math.max(stretch, m.cs[a] / m.cs[q]);
  const blocks = stretch > 1.5 ? null : { agg: m.agg, n: m.nagg };
  // One multigrid for the whole solve: its blocks and patterns are those of the first matrix, later matrices only
  // bring new values.
  let mg: Multigrid | null = null;
  const solveP = (singular: boolean, tol: number, maxIt: number) => {
    if (mg) mg.refresh(); else mg = new Multigrid(PA, team, (_A, l) => l === 0 ? blocks : null);
    return mgcg(PA, mg, pB, pc, singular, tol, maxIt);
  };
  const probe = !pb.turbulence && set.probe !== false;
  // cells at an opening keep the plain wall formula: with the point further in, a rim cell of an outlet ran away
  const atOpening = new Uint8Array(m.nc);
  for (let i = 0; i < m.nb; i++) if (m.bpatch[i] >= 6) atOpening[m.bcell[i]] = 1;
  const sst = pb.turbulence ? new Sst(pb, pb.turbulence, kind, ub, { team, tm, grad, ord, cp: cl.cp }) : null;
  if (sst && set.start?.k && set.start.omega) { sst.k.set(set.start.k); sst.om.set(set.start.omega); if (set.start.mut) sst.mut.set(set.start.mut); }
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
  const energy = pb.heat ? new Energy(m, pb.heat, rho, mu, kind, n => team.f64(n), grad) : null;
  const history: FlowResiduals[] = [];
  let converged = false, it = 0, refMom = 0, refMass = 0, jumpStep = 0;
  // Cut cells under half full get a little inertia: a diagonal term T with T × their velocity before on the right,
  // which is nothing once the flow has settled. The convection through a sliver's small open faces follows its own
  // velocity, so without it the diagonal of a cell that slows down goes with the velocity and the next pressure
  // gradient throws it far off: rows of slivers along a pipe of cube cells flipped between −0.6 and +0.6 of the
  // mean speed for ever.
  const pa = pb.porous?.a, pbq = pb.porous?.b;
  const porousCells = pa && pbq ? Int32Array.from({ length: nc }, (_, c) => c).filter(c => pa[c] > 0 || pbq[c] > 0) : null;
  const porous = porousCells?.length ? { cells: porousCells } : null;
  /** Face weights of the pressure gradients: the geometric ones, D-weighted with porous cells. */
  const pw = porous ? team.f64of(m.fw) : tm.fw;
  /** With porous cells: the faces between porous and plain cells (found once D is known) and the pressure gradient before. */
  const iface: number[] = [], gpPrev = new Float64Array(porous ? 3 * nc : 0);
  const gain = new Float64Array(porous ? 3 * nc : 0), GAIN_MAX = 0.5;
  // faces of a porous cell (D-weighted pressures: 1) and, of them, faces where the resistance changes (also harmonic D: 2)
  const pFace = porous ? team.u8(nf) : tm.fa;
  if (porous) {
    const near = (x: number, y: number) => Math.abs(x - y) <= 0.05 * Math.max(x, y);
    for (let f = 0; f < nf; f++) {
      const o = m.fo[f], n = m.fn[f];
      if (!(pa![o] > 0 || pbq![o] > 0 || pa![n] > 0 || pbq![n] > 0)) continue;
      pFace[f] = 1;
      if (!near(pa![o], pa![n]) || !near(pbq![o], pbq![n])) { iface.push(f); pFace[f] = 2; }
    }
  }
  const sliver = set.sliver ?? 0;
  const hold = set.hold ?? 0.05, smallCells: number[] = [], smallT: number[] = [];
  if (hold || set.inertia) {
    let uRef = 0;
    for (let c = 0; c < nc; c++) uRef = Math.max(uRef, Math.hypot(U[0][c], U[1][c], U[2][c]));
    for (let i = 0; i < nb; i++) uRef = Math.max(uRef, Math.hypot(ub[3 * i], ub[3 * i + 1], ub[3 * i + 2]));
    if (!uRef) {
      // nothing moves yet and no speed is given: the speed the pressure openings' difference can drive, a fan's rise at
      // standstill counted (without it a fan blowing against a 0 Pa outlet got no hold at all and ran away)
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < nb; i++) if (kind[i] === 3) {
        const o = bc[m.bpatch[i]] as { jump?: (q: number) => number }, v = pFix[i] + (o.jump ? o.jump(0) : 0);
        lo = Math.min(lo, v); hi = Math.max(hi, v);
      }
      if (hi > lo) uRef = Math.sqrt(2 * (hi - lo) / rho);
    }
    // `inertia`: every cell gets such a term (a flow driven by pressures alone has nothing else that holds its speed
    // between iterations: at 0.8 relaxation it ran away from the first iteration on).
    const all = set.inertia ?? 0;
    for (let c = 0; c < nc; c++) if (all || m.share[c] < 0.5) {
      const A = Math.min(m.cs[3 * c] * m.cs[3 * c + 1], m.cs[3 * c + 1] * m.cs[3 * c + 2], m.cs[3 * c] * m.cs[3 * c + 2]);
      smallCells.push(c); smallT.push(rho * uRef * A * (all + (m.share[c] < 0.5 ? hold * (1 - 2 * m.share[c]) : 0) + sliver * Math.max(0, SLIVER / m.share[c] - 1)));
    }
  }
  // Friction between a cut cell and its neighbour acts over the distance between their fluid's middles, not the
  // boxes' (a sliver's fluid lies right at the face: with the box distance it was tied to the flow above half as
  // strongly as it is, and stalled in a rising pressure).
  let fdV = tm.fd;
  if (set.nearSlivers ?? false) {
    fdV = team.f64of(m.fd);
    for (let f = 0; f < nf; f++) {
      const o = m.fo[f], n = m.fn[f], a = m.fa[f];
      if (m.share[o] < 1 || m.share[n] < 1) fdV[f] = Math.max(0.2 * m.fd[f], Math.min(m.fd[f], Math.abs(m.fluidC[3 * n + a] - m.fluidC[3 * o + a])));
    }
  }
  const uConv = freeWalls ? uFree : uFix;
  // Viscous stress in cut cells: Gauss sums over partly open faces are off by about 1 / share there (the unknowns
  // sit at the box centres), and with an eddy viscosity that error feeds itself. Those terms take least-squares
  // slopes over the cell's neighbours instead; convection keeps the Gauss ones (they give less false drag).
  const cutLsq = set.cutLsq ?? false, lsqC: number[] = [], lsqP: number[] = [0], lsqN: number[] = [], lsqK: number[] = [];
  if (cutLsq) for (let c = 0; c < nc; c++) {
    if (!(m.share[c] < 1)) continue;
    const M = [0, 0, 0, 0, 0, 0, 0, 0, 0], rs: number[] = [];
    for (let j = m.ptr[c]; j < m.ptr[c + 1]; j++) {
      const n = m.adj[j], r = [m.cx[3 * n] - m.cx[3 * c], m.cx[3 * n + 1] - m.cx[3 * c + 1], m.cx[3 * n + 2] - m.cx[3 * c + 2]], w = 1 / (r[0] * r[0] + r[1] * r[1] + r[2] * r[2]);
      for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) M[3 * x + y] += w * r[x] * r[y];
      rs.push(n, w * r[0], w * r[1], w * r[2]);
    }
    const tr = M[0] + M[4] + M[8]; if (!(tr > 0)) continue;
    for (let x = 0; x < 3; x++) M[4 * x] += 1e-9 * tr;
    const [a0, a1, a2, b0, b1, b2, c0, c1, c2] = M, det = a0 * (b1 * c2 - b2 * c1) - a1 * (b0 * c2 - b2 * c0) + a2 * (b0 * c1 - b1 * c0);
    const I = [(b1 * c2 - b2 * c1) / det, (a2 * c1 - a1 * c2) / det, (a1 * b2 - a2 * b1) / det, (b2 * c0 - b0 * c2) / det, (a0 * c2 - a2 * c0) / det, (a2 * b0 - a0 * b2) / det, (b0 * c1 - b1 * c0) / det, (a1 * c0 - a0 * c1) / det, (a0 * b1 - a1 * b0) / det];
    // a direction with no neighbour keeps no slope
    for (let x = 0; x < 3; x++) if (M[4 * x] <= 2e-9 * tr) for (let y = 0; y < 3; y++) I[3 * x + y] = I[3 * y + x] = 0;
    lsqC.push(c);
    for (let i = 0; i < rs.length; i += 4) { lsqN.push(rs[i]); for (let x = 0; x < 3; x++) lsqK.push(I[3 * x] * rs[i + 1] + I[3 * x + 1] * rs[i + 2] + I[3 * x + 2] * rs[i + 3]); }
    lsqP.push(lsqN.length);
  }
  const gs = cutLsq ? [team.f64(3 * nc), team.f64(3 * nc), team.f64(3 * nc)] : gu;
  const stressSlopes = () => {
    if (!cutLsq) return;
    for (let q = 0; q < 3; q++) {
      const phi = U[q], out = gs[q]; out.set(gu[q]);
      for (let i = 0; i < lsqC.length; i++) {
        const c = lsqC[i]; let g0 = 0, g1 = 0, g2 = 0;
        for (let j = lsqP[i]; j < lsqP[i + 1]; j++) { const d = phi[lsqN[j]] - phi[c]; g0 += lsqK[3 * j] * d; g1 += lsqK[3 * j + 1] * d; g2 += lsqK[3 * j + 2] * d; }
        out[3 * c] = g0; out[3 * c + 1] = g1; out[3 * c + 2] = g2;
      }
    }
  };
  const live = { u: U[0], v: U[1], w: U[2], p, muW };
  const mon = set.monitor;
  const mo: FlowMonitorResult | undefined = mon ? { at: [], loads: [], stop: "", worst: 0, hard: 0, times: [], stepLoads: [], open: [], frames: { t: [], u: [], v: [], w: [], p: [] } } : undefined;
  let monFirst = 0;
  const readLoads = (): number[] => {
    const L = mon!.loads!, sym = L.sym ?? -1;
    const parts: WallLoads[] = Array.from({ length: L.parts }, () => ({ pressure: [0, 0, 0], friction: [0, 0, 0], moment: [0, 0, 0] }));
    const all = wallLoads(pb, live, L.about, undefined, L.probe, L.owner && L.parts ? { owner: L.owner, parts } : undefined);
    const out: number[] = [];
    for (const l of [all, ...parts]) {
      for (const v of [l.pressure, l.friction]) for (let a = 0; a < 3; a++) out.push(sym < 0 ? v[a] : a === sym ? 0 : 2 * v[a]);
      for (let a = 0; a < 3; a++) out.push(sym < 0 ? l.moment[a] : a === sym ? 2 * l.moment[a] : 0);
    }
    return out;
  };
  /** The monitor after a steady iteration: false = stop. */
  const watchIteration = (it: number, res: FlowResiduals): boolean => {
    if (!mon || !mo) return true;
    const w = Math.max(res.u, res.v, res.w, res.mass);
    if (it < 3) monFirst = Math.max(monFirst, w);
    if (mon.runaway && (!Number.isFinite(w) || (it >= mon.runaway.after && w > mon.runaway.factor * monFirst))) { mo.stop = "away"; mo.worst = w; return false; }
    const L = mon.loads;
    if (L && it % L.every === L.every - 1) {
      mo.loads.push(readLoads()); mo.at.push(it + 1);
      if (mo.loads.length > L.keep) { mo.loads.shift(); mo.at.shift(); }
      if (mon.steady && readingsSteady(mo.loads, L.keep, w < mon.steady.tol ? mon.steady.rel : mon.steady.relMean)) { mo.stop = "steady"; mo.worst = w; return false; }
    }
    return true;
  };
  /** The monitor after a time step: false = stop. */
  const watchStep = (k: number, t: number, n: number, inner: number, steps: number): boolean => {
    if (!mon || !mo) return true;
    if (!Number.isFinite(U[0][0]) || !Number.isFinite(p[0])) { mo.stop = "away"; return false; }
    if (n >= inner) mo.hard++;
    mo.times.push(t);
    if (mon.loads) mo.stepLoads.push(readLoads());
    if (mon.openings) {
      const no = mon.openings.count, pRef = mon.openings.pRef, q = new Float64Array(no), pa = new Float64Array(no), ar = new Float64Array(no);
      for (let b = 0; b < nb; b++) { const i = m.bpatch[b] - 6; if (i < 0 || i >= no) continue; q[i] -= bflux[b] / rho; pa[i] += (p[m.bcell[b]] + pRef) * m.bA[b]; ar[i] += m.bA[b]; }
      const row: number[] = [];
      for (let i = 0; i < no; i++) row.push(q[i], pa[i], ar[i]);
      mo.open.push(row);
    }
    if (mon.frames && (k % mon.frames === 0 || k === steps)) {
      const F = mo.frames;
      F.t.push(t); F.u.push(Float32Array.from(U[0])); F.v.push(Float32Array.from(U[1])); F.w.push(Float32Array.from(U[2])); F.p.push(Float32Array.from(p));
    }
    return true;
  };
  // Time stepping: the velocities of the last two steps.
  const Un = [team.f64(nc), team.f64(nc), team.f64(nc)], Um = [team.f64(nc), team.f64(nc), team.f64(nc)], Fn = team.f64(nf), Fm = team.f64(nf);
  let tr: { dt: number; first: boolean } | null = null;
  /** One outer iteration: momentum, pressure correction, turbulence and heat; the scaled residuals. */
  const iterate = (): FlowResiduals => {
    if (jumps.length || entries) {
      // A fan or a grille: the opening's pressure is the one outside plus the jump at the flow the patch passed in
      // the iteration before.
      const q = new Float64Array(bc.length);
      for (let i = 0; i < nb; i++) if (kind[i] === 3) q[m.bpatch[i]] += bflux[i] / rho;
      jumpStep = 0; let scale = 1e-30;
      for (const k of jumps) {
        const o = bc[k] as { jump: (q: number) => number; slope?: number }, f = o.jump, dq = Math.max(1e-14, 1e-4 * Math.abs(q[k])), J = f(q[k]);
        jumpStep = Math.max(jumpStep, Math.abs(J - jumpJ[k])); scale = Math.max(scale, Math.abs(J), Math.abs(jumpJ[k]));
        jumpJ[k] = J;
        jumpS[k] = Math.max(o.slope ?? 0, (f(q[k] + dq) - f(q[k] - dq)) / (2 * dq), q[k] ? (J - f(0)) / q[k] : 0);
      }
      jumpStep /= scale;
      // the dynamic pressure fluid coming in loses at its opening is a slope against the flow as well
      bc.forEach((o, k) => { if (o.kind === "outlet" && o.entry && q[k] < 0) jumpS[k] = Math.max(jumpS[k], rho * -q[k] / (jumpA[k] * jumpA[k])); });
      for (let i = 0; i < nb; i++) {
        if (kind[i] !== 3) continue;
        const k = m.bpatch[i], o = bc[k] as { p: number; jump?: unknown; entry?: "total" | "even" };
        if (!o.jump && !o.entry) continue;
        let pf = o.p + jumpJ[k];
        if (o.entry && bflux[i] < 0) {
          const vn = bflux[i] / (rho * m.bA[i]), vm = o.entry === "even" && q[k] < 0 ? q[k] / jumpA[k] : 0;
          pf -= 0.5 * rho * (vn * vn - vm * vm);
        }
        // half way from the pressure before: the face's own speed answers the pressure it is given
        pFix[i] = o.entry ? 0.5 * (pFix[i] + pf) : pf;
      }
    }
    grad(p, pFix, undefined, gp, pw);
    if (porous && it > 0 && !set.porousPlain) {
      // Where a face's D weights differ from the geometric ones (a porous cell beside a fluid one), each side's
      // pressure is carried to the face with its own gradient of the iteration before: the D-weighted value alone
      // put the fluid cell's centre pressure on the face, which halved its gradient and the plain cells beside a
      // porous slab ran 13 % fast for ever (at any grid size).
      // A cell carried to several such faces by its own gradient feeds that gradient back into itself; past a gain of ½
      // along an axis (a partly porous cell between two with other shares, a cut cell) the feedback ran away at
      // Reynolds numbers of thousands, so each cell's part is cut to that gain.
      gain.fill(0);
      for (const f of iface) {
        const o = m.fo[f], n = m.fn[f], a = m.fa[f], w = m.fw[f], d = m.fd[f], q = pw[f];
        gain[3 * o + a] += m.fA[f] * q * (1 - w) * d / m.vol[o];
        gain[3 * n + a] += m.fA[f] * (1 - q) * w * d / m.vol[n];
      }
      for (const f of iface) {
        const o = m.fo[f], n = m.fn[f], a = m.fa[f], w = m.fw[f], d = m.fd[f], q = pw[f];
        const so = Math.min(1, GAIN_MAX / gain[3 * o + a]), sn = Math.min(1, GAIN_MAX / gain[3 * n + a]);
        const D = so * q * gpPrev[3 * o + a] * (1 - w) * d - sn * (1 - q) * gpPrev[3 * n + a] * w * d;
        gp[3 * o + a] += m.fA[f] * D / m.vol[o];
        gp[3 * n + a] -= m.fA[f] * D / m.vol[n];
      }
    }
    if (porous) gpPrev.set(gp);
    // With turbulence the velocity gradients were made at the end of the iteration before, from these velocities.
    if (!sst || it === 0) for (let q = 0; q < 3; q++) grad(U[q], uConv[q], wallU, gu[q]);
    if (!sst || it === 0) stressSlopes();
    relative();
    team.run(MOM_FACE, nf, [tm.fo, tm.fn, tm.fa, tm.fA, fdV, tm.fw, tm.fro, tm.frn, tm.fskew, tm.fso, tm.fsn, cflux, muF, aN, ...U, ...gu, ...E, ...gs], [limit ? 1 : 0, sst ? 1 : 0], [blend, mu]);
    team.run(MOM_CELL, nc, [tm.cfp, tm.cff, tm.fso, tm.fsn, aN, ...E, aP, ...b]);
    if (corr) for (let c = 0; c < nc; c++) aP[c] += corr[c];
    // the Coriolis force of a turning frame, −ρV Ω × u (explicit)
    for (const c of zone) {
      const [ox, oy, oz] = fr!.list[fr!.cell[c] - 1].omega, V = rho * m.vol[c], u = U[0][c], v = U[1][c], w = U[2][c];
      b[0][c] -= V * (oy * w - oz * v); b[1][c] -= V * (oz * u - ox * w); b[2][c] -= V * (ox * v - oy * u);
    }
    for (let i = 0; i < nb; i++) {
      const k = kind[i], c = m.bcell[i], F = bflux[i];
      if (!k) continue;
      if (k === 3) {
        // Fluid that comes in through a pressure opening comes square to it, at the speed of its flux (without
        // this it would bring no momentum, and a flow driven by two pressures runs away).
        if (F > 0) aP[c] += F;
        else if (F < 0) { const v = F / (rho * m.bA[i]); for (let q = 0; q < 3; q++) b[q][c] -= F * v * bn[3 * i + q]; }
        continue;
      }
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
      const pc = probe && !atOpening[c] ? m.wallP[c] : -1;
      if (pc < 0) {
        const D = muW[c] * m.wallA[c] / m.wallD[c];
        aP[c] += D;
        if (vw) for (let q = 0; q < 3; q++) b[q][c] += D * vw[3 * c + q];
        continue;
      }
      const D = muW[c] * m.wallA[c] / m.wallH[c];
      aP[c] += D;
      for (let q = 0; q < 3; q++) {
        const g = gu[q];
        const v = U[q][pc] + g[3 * pc] * m.wallR[3 * c] + g[3 * pc + 1] * m.wallR[3 * c + 1] + g[3 * pc + 2] * m.wallR[3 * c + 2];
        b[q][c] += D * U[q][c] - D * v + (vw ? D * vw[3 * c + q] : 0);
      }
    }
    if (tr) {
      // the time term: ρV (3U − 4Uⁿ + Uⁿ⁻¹) / 2Δt (backward Euler on the first step)
      team.run(TIME_TERM, nc, [tm.vol, aP, ...b, ...Un, ...Um], [tr.first ? 1 : 0], [rho / tr.dt]);
    }
    for (let i = 0; i < smallCells.length; i++) {
      const c = smallCells[i], T = smallT[i];
      aP[c] += T;
      for (let q = 0; q < 3; q++) b[q][c] += T * U[q][c];
    }
    // porous cells: the Darcy part implicit, the Forchheimer part b|u|u by Newton about the speed before
    // (2b|u| on the diagonal, b|u|u on the right: the same once settled; Picard's b|u| alone went round a
    // two-iteration cycle on a plug flow through a slab)
    if (porous) for (let i = 0; i < porous.cells.length; i++) {
      const c = porous.cells[i], V = m.vol[c], s = Math.hypot(U[0][c], U[1][c], U[2][c]), B = V * pbq![c] * s;
      aP[c] += V * pa![c] + 2 * B;
      for (let q = 0; q < 3; q++) b[q][c] += B * U[q][c];
    }
    for (let i = 0; (jumps.length || entries) && i < nb; i++) {
      // half the slope of a fan's or a grille's jump (or of an entry's dynamic pressure) as a hold on the cells at its opening (with the same on the right:
      // nothing once settled), so a loss that grows with the flow cannot run ahead of it
      const k = m.bpatch[i];
      if (kind[i] !== 3 || !jumpS[k]) continue;
      const c = m.bcell[i], C = 0.5 * jumpS[k] * jumpA[k] * m.bA[i];
      aP[c] += C;
      for (let d = 0; d < 3; d++) b[d][c] += C * U[d][c];
    }
    if (sst) for (let i = 0; i < sst.linkS.length; i++) {
      const c = sst.linkS[i], x = sst.linkM[i], G = 10 * aP[c];
      aP[c] += G; aN[sst.linkKs[i]] += G; aP[x] += G; aN[sst.linkKm[i]] += G;
    }
    energy?.buoyancy(b);
    // Momentum: relaxed, solved component by component by Gauss-Seidel sweeps.
    const rm = [0, 0, 0];
    for (let q = 0; q < 3; q++) {
      rm[q] = team.run(MOM_SRC, nc, [tm.ptr, tm.adj, aN, aP, tm.vol, gp, U[q], b[q]], [q], [alphaU]);
      const gs = [tm.ptr, tm.adj, aN, aP, U[q], b[q], ord];
      for (let sw = 0; sw < sweeps; sw++) {
        for (let c = 0; c < ncl; c++) team.run(MOM_GS, cl.cp[c + 1] - cl.cp[c], gs, [cl.cp[c]], [alphaU]);
        for (let c = ncl - 1; c >= 0; c--) team.run(MOM_GS, cl.cp[c + 1] - cl.cp[c], gs, [cl.cp[c]], [alphaU]);
      }
    }
    // SIMPLEC: D = V / (a_P/α − Σ a_N).
    team.run(DP, nc, [tm.ptr, aN, aP, tm.vol, Dp], [], [alphaU]);
    if (porous) {
      // Pressure gradients with porous cells take each face's pressure weighted by its cells' D (the value that
      // passes the same flow from both sides): with the plain mean a fluid cell beside a porous one felt the
      // porous cell's pressure, and the first and last porous cells carried half their drop (velocities off by
      // half there), and the velocity correction kicked the fluid cells beside the slab until the solve ran away.
      for (let f = 0; f < nf; f++) {
        if (!pFace[f]) continue;
        const a = m.fw[f] * Dp[m.fo[f]], c = (1 - m.fw[f]) * Dp[m.fn[f]];
        pw[f] = a + c > 0 ? a / (a + c) : m.fw[f];
      }
    }
    // Rhie-Chow face fluxes: the mean of u + D ∇p less D times the pressure step across the face; with them the
    // pressure correction's coefficients.
    team.run(porous && !set.porousPlain ? RC_FACE_POROUS : RC_FACE, nf, [tm.fo, tm.fn, tm.fa, tm.fA, tm.fd, tm.fw, tm.fro, tm.frn, tm.fskew, tm.fso, tm.fsn, Dp, p, gp, ...U, ...gu, flux, pK, PA.val, ...(porous && !set.porousPlain ? [pFace] : [])], [], [rho]);
    if (tr) team.run(TIME_FLUX, nf, [tm.fo, tm.fn, tm.fa, tm.fA, tm.fw, Dp, flux, Fn, Fm, ...Un, ...Um], [tr.first ? 1 : 0], [rho, rho / (tr.dt * alphaU)]);
    for (let i = 0; i < nb; i++) {
      if (kind[i] !== 3) continue;
      const c = m.bcell[i], n0 = bn[3 * i], n1 = bn[3 * i + 1], n2 = bn[3 * i + 2];
      bflux[i] = rho * m.bA[i] * (n0 * U[0][c] + n1 * U[1][c] + n2 * U[2][c] - Dp[c] * ((pFix[i] - p[c]) / m.bd[i] - (n0 * gp[3 * c] + n1 * gp[3 * c + 1] + n2 * gp[3 * c + 2])));
    }
    // Pressure correction.
    team.run(P_CELL, nc, [tm.cfp, tm.cff, pK, flux, pD, pB]);
    for (let i = 0; i < nb; i++) {
      const c = m.bcell[i];
      pB[c] -= bflux[i];
      if (kind[i] === 3) pD[c] += rho * m.bA[i] * Dp[c] / m.bd[i];
    }
    if (ffw) for (let c = 0; c < nc; c++) pB[c] -= ffw[c];
    const mass = team.run(ABS_SUM, nc, [pB]);
    solveP(!open, set.pTol ?? 0.01, 200);
    team.run(FLUX_FIX, nf, [tm.fo, tm.fn, pK, pc, flux]);
    for (let i = 0; i < nb; i++) if (kind[i] === 3) bflux[i] += rho * m.bA[i] * Dp[m.bcell[i]] / m.bd[i] * pc[m.bcell[i]];
    grad(pc, pZero, undefined, gp, pw);
    team.run(CORRECT, nc, [p, pc, Dp, gp, ...U]);
    if (sst) {
      for (let q = 0; q < 3; q++) grad(U[q], uFix[q], wallU, gu[q]);
      relative();
      if (gpl) grad(p, pFix, undefined, gpl, pw);
      sst.step(U, gu, cflux, bflux, muF, muB, muW, corr, gpl);
      // the model wants the true slope at a wall; convection of the next iteration the cell's own
      if (freeWalls) for (let q = 0; q < 3; q++) grad(U[q], uFree[q], wallU, gu[q]);
      stressSlopes();
    }
    relative();
    const rt = energy ? energy.step(cflux, bflux, muF, muB, muW, blend) : 0;
    // Scaled residuals: by the first five iterations' largest (as other CFD codes do).
    if (it < 5) { refMom = Math.max(refMom, rm[0], rm[1], rm[2]); refMass = Math.max(refMass, mass); }
    const res: FlowResiduals = { u: rm[0] / (refMom || 1), v: rm[1] / (refMom || 1), w: rm[2] / (refMom || 1), mass: mass / (refMass || 1) };
    if (energy) res.t = rt;
    return res;
  };
  if (!set.transient) {
    for (; it < maxIt; it++) {
      const res = iterate(), rt = res.t ?? 0;
      history.push(res);
      if (!watchIteration(it, res)) { it++; break; }
      if (set.onIteration?.(it, res, live) === false) { it++; break; }
      if (it >= 5 && res.u < tol && res.v < tol && res.w < tol && res.mass < tol && rt < tol && jumpStep < 10 * tol) { converged = true; it++; break; }
    }
  } else {
    const T = set.transient, inner = T.inner ?? 20, drop = T.innerDrop ?? 1e-3;
    tr = { dt: T.dt, first: true };
    for (let q = 0; q < 3; q++) { Un[q].set(U[q]); Um[q].set(U[q]); }
    Fn.set(flux); Fm.set(flux);
    if (energy) energy.time = levelsOf(energy.T, T.dt);
    if (sst) sst.time = [levelsOf(sst.k, T.dt), levelsOf(sst.om, T.dt)];
    converged = true;
    const ub0 = T.scale ? ub.slice() : null;
    for (let s = 0; s < T.steps; s++) {
      if (ub0 && T.scale) for (let i = 0; i < nb; i++) {
        if (kind[i] !== 2) continue;
        const f = T.scale(m.bpatch[i], (s + 1) * T.dt);
        for (let q = 0; q < 3; q++) { ub[3 * i + q] = f * ub0[3 * i + q]; uFix[q][i] = uFree[q][i] = ub[3 * i + q]; }
        bflux[i] = rho * m.bA[i] * (bn[3 * i] * ub[3 * i] + bn[3 * i + 1] * ub[3 * i + 1] + bn[3 * i + 2] * ub[3 * i + 2]);
      }
      let first: FlowResiduals | null = null, n = 0, done = false;
      for (; n < inner; n++, it++) {
        const res = iterate();
        history.push(res);
        if (set.onIteration?.(it, res, live) === false) { done = true; it++; break; }
        if (!first) { first = res; continue; }
        const big = (r: FlowResiduals) => Math.max(r.u, r.v, r.w);
        if (big(res) <= drop * (big(first) || 1) && res.mass <= drop * (first.mass || 1)) { n++; it++; break; }
      }
      if (n >= inner) converged = false;
      for (let q = 0; q < 3; q++) { Um[q].set(Un[q]); Un[q].set(U[q]); }
      Fm.set(Fn); Fn.set(flux);
      tr.first = false;
      if (energy?.time) nextLevel(energy.time, energy.T);
      if (sst?.time) { nextLevel(sst.time[0], sst.k); nextLevel(sst.time[1], sst.om); }
      if (done || !watchStep(s + 1, (s + 1) * T.dt, n, inner, T.steps) || T.onStep?.(s + 1, (s + 1) * T.dt, { ...live, flux, bflux }, n) === false || T.onTick?.(s + 1, (s + 1) * T.dt, n) === false) break;
    }
  }
  // The team's memory goes to the next solve: the result takes copies.
  const out: FlowResult = { u: U[0].slice(), v: U[1].slice(), w: U[2].slice(), p: p.slice(), flux: flux.slice(), bflux, iterations: it, converged, history, muW, muB, ...(mo ? { monitor: mo } : {}) };
  if (sst) {
    const yp = new Float64Array(nc);
    for (let e = 0; e < sst.wcell.length; e++) yp[sst.wcell[e]] = Math.max(yp[sst.wcell[e]], sst.utau[e] * sst.wallY(e) * rho / mu);
    out.k = sst.k.slice(); out.omega = sst.om.slice(); out.mut = sst.mut.slice(); out.yPlus = yp;
  }
  if (energy) out.heat = energy.result(bflux, muB, muW, bc.length);
  return out;
  } finally { team.stop(); }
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

/** What the fluid does to the walls inside cells: the pressure and the friction part of the force (N) and the moment about a point (N·m). */
export interface WallLoads { pressure: [number, number, number]; friction: [number, number, number]; moment: [number, number, number] }

/**
 * Loads of the fluid on the walls inside cells: pressure carried to the wall by the cell's gradient, plus the
 * viscous drag of the cell's velocity over the wall distance. The box's own faces are not counted. `only` = the
 * cells to count (absent = all).
 */
export function wallLoads(pb: FlowProblem, r: FlowFields & { muW?: Float64Array }, about: readonly number[] = [0, 0, 0], only?: (c: number) => boolean, probed = true, by?: { owner: Int32Array; parts: WallLoads[] }): WallLoads {
  const m = pb.mesh, P: [number, number, number] = [0, 0, 0], V: [number, number, number] = [0, 0, 0], M: [number, number, number] = [0, 0, 0], gp = new Float64Array(3 * m.nc);
  gradient(m, r.p, null, undefined, gp);
  const probe = probed && !pb.turbulence, U = [r.u, r.v, r.w], gu = U.map(u => new Float64Array(3 * m.nc));
  if (probe) for (let a = 0; a < 3; a++) gradient(m, U[a], null, undefined, gu[a]);
  const f = [0, 0, 0], x = [0, 0, 0];
  for (let c = 0; c < m.nc; c++) {
    const A = m.wallA[c];
    if (!A || (only && !only(c))) continue;
    const d = m.wallD[c], n = [m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]];
    const pw = r.p[c] + d * (gp[3 * c] * n[0] + gp[3 * c + 1] * n[1] + gp[3 * c + 2] * n[2]);
    const pc = probe ? m.wallP[c] : -1, part = by && by.owner[c] >= 0 ? by.parts[by.owner[c]] : undefined;
    for (let a = 0; a < 3; a++) {
      const uw = pb.wallVel ? pb.wallVel[3 * c + a] : 0;
      let u = (U[a][c] - uw) / d;
      if (pc >= 0) {
        const g = gu[a];
        const v = U[a][pc] + g[3 * pc] * m.wallR[3 * c] + g[3 * pc + 1] * m.wallR[3 * c + 1] + g[3 * pc + 2] * m.wallR[3 * c + 2];
        u = (v - uw) / m.wallH[c];
      }
      const fp = pw * A * n[a]; let fv = (r.muW ? r.muW[c] : pb.mu) * A * u;
      if (pb.wallSpin) {
        // −μ (∇u)ᵀn of the wall's own turning: (∇u)ᵀn = n × Ω for u = Ω × r
        const S = pb.wallSpin, s0 = S[3 * c], s1 = S[3 * c + 1], s2 = S[3 * c + 2];
        fv -= pb.mu * A * (a === 0 ? n[1] * s2 - n[2] * s1 : a === 1 ? n[2] * s0 - n[0] * s2 : n[0] * s1 - n[1] * s0);
      }
      P[a] += fp; V[a] += fv; f[a] = fp + fv;
      if (part) { part.pressure[a] += fp; part.friction[a] += fv; }
      x[a] = wallAt(m, c, a) - about[a];
    }
    const m0 = x[1] * f[2] - x[2] * f[1], m1 = x[2] * f[0] - x[0] * f[2], m2 = x[0] * f[1] - x[1] * f[0];
    M[0] += m0; M[1] += m1; M[2] += m2;
    if (part) { part.moment[0] += m0; part.moment[1] += m1; part.moment[2] += m2; }
  }
  return { pressure: P, friction: V, moment: M };
}

/** Force (N) of the fluid on the walls inside cells (see `wallLoads`). */
export function wallForce(pb: FlowProblem, r: FlowFields & { muW?: Float64Array }): [number, number, number] {
  const l = wallLoads(pb, r);
  return [l.pressure[0] + l.friction[0], l.pressure[1] + l.friction[1], l.pressure[2] + l.friction[2]];
}
