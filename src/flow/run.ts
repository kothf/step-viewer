// Flow analysis (docs/FRS-flow.md, FL1): one solve of an internal flow study. From the model's triangles, the lids
// of the openings and their conditions it makes the grid, picks laminar or turbulent flow, runs the solver and
// reads the numbers a study shows: flow rate, mean pressure and speed at every opening, the pressure drop.
// Pure: no DOM, no worker; the worker and the tests call it.
import type { LidLoop } from "./lids";
import { modelRegion } from "./region";
import type { FlowSolution } from "./plots";
import { solveFlow, type FlowBc, type FlowResiduals, type FlowSettings } from "./solve";
import { reynolds, type OpeningType } from "./study";

export interface RunOpening { type: OpeningType; out?: boolean; /** SI: m³/s, m/s, Pa. */ value: number }

export interface FlowRunInput {
  /** The model: triangles and box in mm. */
  tris: Float64Array; lo: readonly number[]; hi: readonly number[];
  /** One lid per opening, in the openings' order. */
  lids: readonly LidLoop[];
  openings: readonly RunOpening[];
  rho: number; mu: number;
  /** Grid level 1..7 (FR-FSOL-001). */
  level: number;
  /** Fluid cells at most (the grid is coarsened to fit). */
  maxCells?: number;
  iterations?: number; tol?: number;
  /** Solver settings in place of the study's own (benches). */
  tune?: Partial<FlowSettings>;
}

/** Root cells across the smallest opening per grid level (cells at walls are half that size). */
export const LEVEL_CELLS = [2, 3, 4, 5, 6, 8, 10] as const;
export const MAX_CELLS = 400000;
/** Pipe flow turns turbulent about here. */
export const RE_TURBULENT = 2300;
export const RUN_TOL = 1e-4, RUN_ITERATIONS = 1500;
/**
 * `FlowSettings.inertia` of every study: a flow driven by pressure openings alone runs away without it, and coarse
 * grids near Reynolds 2,000 idle at a leftover (0.05 settles in 30 to 250 iterations, 0.5 takes three times as long).
 */
const INERTIA = 0.05;

export interface OpeningFlow {
  /** Volume flow into the model, m³/s (negative = out). */
  q: number;
  /** Mean static gauge pressure on the opening, Pa, and mean speed through it, m/s. */
  p: number; v: number;
  /** The opening's area on the grid, m². */
  area: number;
}

export interface FlowRunResult {
  openings: OpeningFlow[];
  /** Mean pressure where the fluid enters less where it leaves (flow weighted), Pa; null with nothing entering. */
  drop: number | null;
  /** Flow in and out, m³/s. */
  qin: number; qout: number;
  /** Highest speed in the fluid, m/s. */
  maxSpeed: number;
  /** Reynolds number of the fastest opening and whether the turbulence model ran. */
  re: number; turbulent: boolean;
  cells: number; h: number; volume: number;
  iterations: number; converged: boolean;
  /** Largest scaled residual after each iteration. */
  history: number[];
  ms: number;
}

export type FlowProgress =
  | { stage: "grid" }
  | { stage: "solve"; cells: number; turbulent: boolean; iteration: number; of: number; residual: number; /** 0..1 on the way to the tolerance. */ done: number };

const worst = (r: FlowResiduals) => Math.max(r.u, r.v, r.w, r.mass);

/** The speed a flow or velocity opening sets, from its value and its area (m²). */
export const openingSpeed = (o: RunOpening, area: number) => o.type === "flow" ? o.value / area : o.type === "velocity" ? o.value : 0;

/**
 * Solves the study. `on` is called at each stage and iteration; returning false stops the solve (the result then
 * holds what was reached, `converged` false); `keep` gets the fields for the plots. Throws `E-FL-LEAK` when the lids do not close the region and
 * `E-FL-NOFLUID` when there is no fluid behind them.
 */
export function runFlow(inp: FlowRunInput, on: (p: FlowProgress) => boolean | void = () => {}, keep?: (s: FlowSolution) => void): FlowRunResult {
  const t0 = performance.now(), mm = 1e-3;
  on({ stage: "grid" });
  const rmin = Math.min(...inp.lids.map(l => l.r)), cells = LEVEL_CELLS[Math.max(0, Math.min(6, Math.round(inp.level) - 1))];
  const span = Math.max(inp.hi[0] - inp.lo[0], inp.hi[1] - inp.lo[1], inp.hi[2] - inp.lo[2]);
  let h = Math.max(2 * rmin / cells, span / 400) * mm;
  const cap = inp.maxCells ?? MAX_CELLS;
  let rg = modelRegion(inp.tris, inp.lo, inp.hi, inp.lids, { h, wallLevel: 1, k: 6 });
  // a wall thinner than the cells of a coarse level lets the fluid through on the grid: smaller cells until it holds
  for (let k = 0; k < 3 && rg.leak; k++) {
    h /= 1.5;
    rg = modelRegion(inp.tris, inp.lo, inp.hi, inp.lids, { h, wallLevel: 1, k: 6 });
  }
  for (let k = 0; k < 4 && rg.mesh.nc > cap && !rg.leak; k++) {
    h *= Math.cbrt(rg.mesh.nc / cap) * 1.05;
    rg = modelRegion(inp.tris, inp.lo, inp.hi, inp.lids, { h, wallLevel: 1, k: 6 });
  }
  if (rg.leak) throw new Error("E-FL-LEAK");
  const g = rg.mesh;
  if (!g.nc || !(rg.volume > 0)) throw new Error("E-FL-NOFLUID");
  const { rho, mu } = inp, no = inp.openings.length;
  // conditions: a given flow or velocity is a velocity square to the lid (the lid's normal points out of the model)
  const bc: FlowBc[] = Array.from({ length: 6 }, () => ({ kind: "wall" as const }));
  let re = 0, top = 0, fin = 0, fout = 0;
  const fixedAll = inp.openings.every(o => o.type !== "pressure");
  inp.openings.forEach((o, i) => { if (o.type !== "pressure") { const f = openingSpeed(o, rg.lidArea[i]) * rg.lidArea[i]; if (o.out) fout += f; else fin += f; } });
  // every opening's flow given: what leaves is made equal to what enters to the last digit (the areas on the grid
  // differ a little from the model's), or the pressure equation has no answer
  const trim = fixedAll && fout > 0 ? fin / fout : 1;
  inp.openings.forEach((o, i) => {
    const l = inp.lids[i], a = rg.lidArea[i];
    if (o.type === "pressure") { bc.push({ kind: "outlet", p: o.value }); return; }
    if (!(a > 0)) throw new Error("E-FL-NOFLUID");
    const s = openingSpeed(o, a) * (o.out ? trim : 1), sign = o.out ? 1 : -1;
    bc.push({ kind: "inlet", u: [sign * s * l.n[0], sign * s * l.n[1], sign * s * l.n[2]] });
    re = Math.max(re, reynolds({ name: "", rho, mu }, s, a)); top = Math.max(top, s);
  });
  if (!top) {
    // pressure openings only: the speed the pressure difference can drive (Bernoulli) sets the regime
    const ps = inp.openings.map(o => o.value), dp = Math.max(...ps) - Math.min(...ps);
    top = Math.sqrt(2 * dp / rho);
    re = reynolds({ name: "", rho, mu }, top, Math.min(...rg.lidArea.filter(a => a > 0)));
  }
  const turbulent = re > RE_TURBULENT;
  const tol = inp.tol ?? RUN_TOL, of = inp.iterations ?? RUN_ITERATIONS, history: number[] = [];
  let first = 0;
  const s = solveFlow({ mesh: g, rho, mu, bc, turbulence: turbulent ? { speed: top } : undefined }, {
    iterations: of, tol, alphaU: 0.8, inertia: INERTIA, probe: false, ...inp.tune,
    onIteration: (it, r) => {
      const w = worst(r);
      history.push(w);
      if (it < 3) first = Math.max(first, w);
      const done = first > tol && w > 0 ? Math.max(0, Math.min(1, Math.log(first / w) / Math.log(first / tol))) : 0;
      return on({ stage: "solve", cells: g.nc, turbulent, iteration: it + 1, of, residual: w, done });
    },
  });
  keep?.({ mesh: g, u: s.u, v: s.v, w: s.w, p: s.p, mu: inp.mu, muW: s.muW });
  // numbers at the openings
  const q = new Float64Array(no), pa = new Float64Array(no), ar = new Float64Array(no);
  for (let b = 0; b < g.nb; b++) {
    const k = g.bpatch[b] - 6;
    if (k < 0) continue;
    q[k] -= s.bflux[b] / rho; pa[k] += s.p[g.bcell[b]] * g.bA[b]; ar[k] += g.bA[b];
  }
  const openings: OpeningFlow[] = [];
  let qin = 0, qout = 0, pin = 0, pout = 0;
  for (let k = 0; k < no; k++) {
    const o = inp.openings[k], p = o.type === "pressure" ? o.value : ar[k] ? pa[k] / ar[k] : 0;
    openings.push({ q: q[k], p, v: ar[k] ? Math.abs(q[k]) / ar[k] : 0, area: ar[k] });
    if (q[k] > 0) { qin += q[k]; pin += q[k] * p; } else { qout -= q[k]; pout -= q[k] * p; }
  }
  // thin slivers at an opening's rim hold values several times the flow's: they are no measure of its speed
  let maxSpeed = 0;
  for (let c = 0; c < g.nc; c++) if (g.share[c] >= 0.25) maxSpeed = Math.max(maxSpeed, Math.hypot(s.u[c], s.v[c], s.w[c]));
  return {
    openings, drop: qin > 0 && qout > 0 ? pin / qin - pout / qout : null, qin, qout, maxSpeed, re, turbulent,
    cells: g.nc, h, volume: rg.volume, iterations: s.iterations, converged: s.converged, history, ms: performance.now() - t0,
  };
}
