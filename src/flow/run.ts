// Flow analysis (docs/FRS-flow.md, FL1): one solve of an internal flow study. From the model's triangles, the lids
// of the openings and their conditions it makes the grid, picks laminar or turbulent flow, runs the solver and
// reads the numbers a study shows: flow rate, mean pressure and speed at every opening, the pressure drop.
// Pure: no DOM, no worker; the worker and the tests call it.
import type { LidLoop } from "./lids";
import { MeshBody } from "../sim/body";
import { PointGrid } from "../thermal/nearest";
import { wallAt, type FlowMesh } from "./mesh";
import type { FlowSolution } from "./plots";
import type { FlowHeat, HeatBc } from "./energy";
import { wallLoads, type FlowBc, type FlowProblem, type FlowResiduals, type FlowSettings, type RotatingFrame } from "./solve";
import { reynolds, plateLoss, pressureLike, pulseFactor, pulsePeriod, type FlowPulse, type OpeningType } from "./study";
import { TRANSIENT_FRAMES, TRANSIENT_FRAME_BYTES, START_SHARE } from "./tunnel";
import { modelRegionAny, nativeJump, solveFlowAny } from "./native";
import { FINE_LEVELS, type FineBox } from "./region";
import { nativeBudget, nativeOn } from "../sim/nativechol";

export interface RunOpening {
  type: OpeningType; out?: boolean;
  /** SI: m³/s, m/s, Pa. A fan or a vent: the pressure outside it, Pa. */
  value: number;
  /** A fan (blows in, or out with `out`): rows [flow m³/s, pressure rise Pa], flow rising. */
  curve?: readonly (readonly [number, number])[];
  /** A vent: loss coefficient on the speed through the whole opening, Δp = K·½ρU². */
  loss?: number;
  /** `flow` and `velocity`: how the value changes in a run in time (FL4). */
  pulse?: FlowPulse;
}

/** Pressure rise of a fan at a flow (m³/s): linear between the rows, the first row held below it, falling on past the last. */
export function fanRise(curve: readonly (readonly [number, number])[], q: number): number {
  const n = curve.length;
  if (!n) return 0;
  if (q <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < n; i++) if (q <= curve[i][0]) { const [a, pa] = curve[i - 1], [b, pb] = curve[i]; return pa + (pb - pa) * (q - a) / (b - a || 1); }
  if (n < 2) return curve[0][1];
  const [a, pa] = curve[n - 2], [b, pb] = curve[n - 1];
  return pb + (pb - pa) / (b - a || 1) * (q - b);
}

/** Loss coefficient of a thin perforated plate from its free-area ratio (Idelchik, sharp-edged holes). */
export { plateLoss };


export interface FlowRunInput {
  /** The model: triangles and box in mm. */
  tris: Float64Array; lo: readonly number[]; hi: readonly number[];
  /** Each body's own triangles (mm) when the model is several bodies that may touch or overlap (an assembly): a
   * point is solid when any of them holds it. */
  parts?: readonly Float64Array[];
  /** One lid per opening, in the openings' order. */
  lids: readonly LidLoop[];
  /** Points (mm) in the air of a closed enclosure: the region they reach, with no openings at all (FR-FHT-003). */
  seeds?: readonly (readonly number[])[];
  openings: readonly RunOpening[];
  rho: number; mu: number;
  /** Grid level 1..7 (FR-FSOL-001). */
  level: number;
  /** Fluid cells at most (the grid is coarsened to fit). */
  maxCells?: number;
  /**
   * Boxes (mm) of the bodies that make heat: about one smaller than the grid's wall cells the cells are split until
   * `FINE_ACROSS` lie across it (`fineBoxes`), within a share of the cell cap.
   */
  heated?: readonly { lo: readonly number[]; hi: readonly number[] }[];
  /**
   * Porous bodies in the fluid (FR-FBC-007): triangles in mm (not part of `tris`) and the Darcy-Forchheimer
   * resistance, pressure drop per length = a·u + b·u|u| with a in Pa·s/m² and b in kg/m⁴ (u = the superficial speed).
   */
  porous?: readonly { tris: Float64Array; a: number; b: number }[];
  iterations?: number; tol?: number;
  /** Solver settings in place of the study's own (benches). */
  tune?: Partial<FlowSettings>;
  /** Heat in the flow: fluid properties (SI), the temperature of what comes in (°C), what all walls do, gravity (m/s²) for buoyancy. */
  heat?: RunHeat;
  /**
   * Rotating parts (FL5, FR-FBC-020/021): each rotor's triangles (mm, also in `tris`), a point on its axis (mm), the
   * axis (unit) and its speed (rev/min, turning right-handed about the axis). Its walls move with it and the fluid in a
   * cylinder round it (`zone`: radius and axial span from `o` along `d`, mm; default a tenth wider than the rotor) is
   * solved in a frame turning with it (steady "frozen rotor").
   */
  rotors?: readonly RunRotor[];
  /** Benches: `LITE_OVER` instead. */
  liteOver?: number;
  /** Benches: the cell size's floor = the model's span / this (default 400, more with a larger cap). */
  floor?: number;
  /** Step the flow in time from the steady start (FL4): to `end` s, steps of `dt` (default a fortieth of the shortest pulse, else a hundredth of the run), `inner` iterations a step at most. */
  transient?: { end: number; dt?: number; inner?: number };
}

export interface RunRotor {
  tris: Float64Array; o: readonly [number, number, number]; d: readonly [number, number, number]; rpm: number;
  zone?: { r: number; a0: number; a1: number };
}

/** What the fluid does to a rotor: torque about its axis, N·m (positive = turning it on), and the power the shaft gives the fluid, W. */
export interface RotorResult { torque: number; power: number; zone: { r: number; a0: number; a1: number }; cells: number; walls: number }

/** A rotor's own Reynolds number (ρ Ω R² / μ) past which the turbulence model runs: a free disk turns turbulent about here. */
export const RE_ROTOR_TURBULENT = 3e5;

export interface RunHeat {
  cp: number; k: number; inlet: number;
  /** `field`: each wall held at the temperature of the nearest point of a thermal result (points in mm, °C): the flow and a thermal study solved together (FR-FCPL-002). */
  walls?: { kind: "temp"; T: number } | { kind: "flux"; q: number } | { kind: "power"; P: number } | { kind: "field"; pos: Float32Array; t: Float32Array };
  beta?: number; g?: readonly [number, number, number];
  /** Walls with a condition of their own (FR-FBC-022): `tri` = the item of each model triangle (-1 = none), `conds` the items' conditions. */
  items?: { tri: Int32Array; conds: { kind: "temp" | "power" | "flux" | "none"; value: number }[] };
}

/** Heat results of a run: temperatures in °C, heat in W. */
export interface RunHeatResult {
  /** Lowest, highest (cells at least a quarter full) and volume mean temperature of the fluid. */
  tmin: number; tmax: number; tmean: number;
  /** Heat the walls give the fluid, and what the flow carries out less what it brings in. */
  walls: number; carried: number;
  /** Area of the walls on the grid, m². */
  wallArea: number;
  /** Heat each wall item gives the fluid, W, in the items' order (FR-FBC-022). */
  items?: number[];
}

/** Root cells across the smallest opening per grid level (cells at walls are half that size). */
/** Velocity relaxation of a flow that warm walls alone drive. */
export const NATURAL_ALPHA_U = 0.3;
export const LEVEL_CELLS = [2, 3, 4, 5, 6, 8, 10] as const;
export const MAX_CELLS = 400000;
/** Desktop app: memory per cell of a grid and its solve in the app (measured, turbulent with heat), for its cell cap = 40 % of the machine's memory / this. */
export const NATIVE_CELL_BYTES = 3000;
/** Desktop app: grids of more cells than this stay in the app (the page holds them without their faces). */
export const LITE_OVER = 200000;
/** Pipe flow turns turbulent about here. */
export const RE_TURBULENT = 2300;
export const RUN_TOL = 1e-4, RUN_ITERATIONS = 1500;
/**
 * `FlowSettings.inertia` of every study: a flow driven by pressure openings alone runs away without it, and coarse
 * grids near Reynolds 2,000 idle at a leftover (0.05 settles in 30 to 250 iterations, 0.5 takes three times as long).
 */
const INERTIA = 0.05;
/** A porous solve whose residual grows past this many times its start is made again with the plain porous treatment. */
const POROUS_RUNAWAY = 10;
/** The hold on every cell of the calmest retry (`calm` 2). */
const CALM_INERTIA = 0.2;

export interface OpeningFlow {
  /** Volume flow into the model, m³/s (negative = out). */
  q: number;
  /** Mean static gauge pressure on the opening, Pa, and mean speed through it, m/s. */
  p: number; v: number;
  /** The opening's area on the grid, m². */
  area: number;
  /** Flow-weighted mean temperature of the fluid passing it, °C (heat in the flow). */
  t?: number;
  /** A fan: the pressure it adds at this flow, Pa. A vent: the pressure it takes, Pa. */
  jump?: number;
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
  /** Smaller cells about heat-making bodies: how many bodies got them, their smallest cell (m), and how many bodies still have under `FINE_SHORT` cells across. */
  fine?: { parts: number; size: number; short: number };
  iterations: number; converged: boolean;
  /** Largest scaled residual after each iteration. */
  history: number[];
  ms: number;
  heat?: RunHeatResult;
  time?: FlowTimeResult;
  rotors?: RotorResult[];
  /** How much calmer the solve had to be made after running away: 0 none, 1 velocity relaxed, 2 also first-order convection. */
  retried?: number;
}

/** A run stepped in time (FL4, FR-FRES-020): the openings after every step. */
export interface FlowTimeResult {
  /** Time of each reading, s; per opening the volume flow into the model, m³/s, and its mean pressure, Pa. */
  times: number[]; q: number[][]; p: number[][];
  dt: number; steps: number; end: number;
  /** Means, lowest and highest are over the readings from this time on (the second half), s. */
  from: number;
  /** Per opening: mean, lowest and highest flow from `from`, and the period of its swing, s (null = none found). */
  qMean: number[]; qMin: number[]; qMax: number[]; period: (number | null)[];
  /** Steps that used all their inner iterations. */
  hard: number;
  /** Times of the kept pictures, s. */
  frames: number[];
}

/** Period of a swing from its crossings of its mean both ways (half periods), linear between readings; null with fewer than three crossings. */
export function crossPeriod(t: readonly number[], y: readonly number[], mean: number): number | null {
  const xs: number[] = [];
  for (let i = 1; i < y.length; i++) {
    const a = y[i - 1] - mean, b = y[i] - mean;
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) xs.push(t[i - 1] + (t[i] - t[i - 1]) * (-a / (b - a || 1)));
  }
  return xs.length < 3 ? null : 2 * (xs[xs.length - 1] - xs[0]) / (xs.length - 1);
}

/** Most steps of an internal run in time (the step grows past it). */
export const FLOW_MAX_STEPS = 2000;
/** Steps per period of the shortest pulse. */
export const STEPS_PER_PERIOD = 40;

export type FlowProgress =
  | { stage: "grid" }
  | { stage: "solve"; cells: number; turbulent: boolean; iteration: number; of: number; residual: number; /** 0..1 on the way to the tolerance. */ done: number }
  /** Stepping in time (FL4): the time reached and the end, s; `done` 0..1 of the whole run (start included). */
  | { stage: "time"; cells: number; turbulent: boolean; t: number; end: number; step: number; steps: number; done: number };

const worst = (r: FlowResiduals) => Math.max(r.u, r.v, r.w, r.mass, r.t ?? 0);

/** The speed a flow or velocity opening sets, from its value and its area (m²). */
export const openingSpeed = (o: RunOpening, area: number) => o.type === "flow" ? o.value / area : o.type === "velocity" ? o.value : 0;

/** Cells wanted across a heat-making body (across its middle extent: a flat tab counts by its width, a rod by its diameter). */
export const FINE_ACROSS = 4;
/** Under this many cells across, a heat-making body counts as not resolved (`FlowRunResult.fine.short`). */
export const FINE_SHORT = 2;
/** Share of the cell cap the smaller cells about heat-making bodies may take. */
export const FINE_SHARE = 0.25;
/** How far (in the part's middle extent) the one-size-coarser cells reach round a small heat-making part. */
export const FINE_FAR = 2;

/**
 * Where the grid gets smaller cells for heat-making bodies: `h` = root cell (mm), wall cells are h/2. A body with
 * `FINE_ACROSS` wall cells across needs none. `budget` = cells these boxes may add: past it every size grows alike.
 */
export function fineBoxes(heated: readonly { lo: readonly number[]; hi: readonly number[] }[], h: number, budget: number): { boxes: FineBox[]; short: number; size: number; parts: number } {
  const want: { lo: readonly number[]; hi: readonly number[]; mid: number; size: number }[] = [];
  let short = 0;
  for (const b of heated) {
    const e = [0, 1, 2].map(a => b.hi[a] - b.lo[a]).sort((x, y) => x - y), mid = e[1];
    if (!(mid > 0)) continue;
    if (mid / FINE_ACROSS >= h / 2) continue;
    want.push({ lo: b.lo, hi: b.hi, mid, size: Math.max(mid / FINE_ACROSS, h / 2 ** FINE_LEVELS) });
  }
  const cells = (k: number) => want.reduce((n, w) => {
    const s = Math.min(h / 2, w.size * k), pad = w.mid / 2, far = w.mid * FINE_FAR;
    const vol = (p: number) => [0, 1, 2].reduce((v, a) => v * (w.hi[a] - w.lo[a] + 2 * p), 1);
    return n + vol(pad) / s ** 3 + (2 * s < h / 2 ? (vol(far) - vol(pad)) / (2 * s) ** 3 : 0);
  }, 0);
  let k = 1;
  for (let i = 0; i < 20 && cells(k) > budget; i++) k *= 1.26;
  const boxes: FineBox[] = [];
  let size = Infinity, parts = 0;
  for (const w of want) {
    // sizes are h / 2^n on the grid
    const s = h / 2 ** Math.ceil(Math.log2(h / Math.min(h / 2, w.size * k)) - 1e-9);
    if (w.mid / s < FINE_SHORT) short++;
    if (s < h / 2 * 0.999) { boxes.push({ lo: w.lo, hi: w.hi, size: s, pad: w.mid / 2 }); size = Math.min(size, s); parts++; }
    // the air between neighbouring small parts (their wakes) one size coarser, out to FINE_FAR of the part's size
    if (2 * s < h / 2 * 0.999) boxes.push({ lo: w.lo, hi: w.hi, size: 2 * s, pad: w.mid * FINE_FAR });
  }
  return { boxes, short, size: boxes.length ? size : 0, parts };
}

/**
 * Solves the study. `on` is called at each stage and iteration; returning false stops the solve (the result then
 * holds what was reached, `converged` false); `keep` gets the fields for the plots. Throws `E-FL-LEAK` when the lids do not close the region and
 * `E-FL-NOFLUID` when there is no fluid behind them.
 */
export function runFlow(inp: FlowRunInput, on: (p: FlowProgress) => boolean | void = () => {}, keep?: (s: FlowSolution) => void): FlowRunResult {
  const t0 = performance.now(), mm = 1e-3;
  on({ stage: "grid" });
  const cells = LEVEL_CELLS[Math.max(0, Math.min(6, Math.round(inp.level) - 1))];
  const ext = [0, 1, 2].map(a => inp.hi[a] - inp.lo[a]), span = Math.max(...ext);
  // across the smallest opening, or, in a closed enclosure, across its smallest side (twice as many: the air turns over in it)
  // a rotor counts like an opening of its own diameter: the flow it drives is about its size
  const rotorD = (inp.rotors ?? []).map(r => 2 * rotorReach(r).rmax).filter(x => x > 0);
  const across = Math.min(inp.lids.length ? 2 * Math.min(...inp.lids.map(l => l.r)) : Math.min(...ext) / 2, ...rotorD);
  // the desktop app holds the grid and the solve outside the page (no rotors: their spin term is not native yet; no
  // assemblies: their thin walls are split in the page's grid builder), so its cap comes from the machine's memory,
  // and the floor on the cell size falls with it
  const held = !inp.rotors?.length && (inp.parts?.length ?? 0) <= 1 && !inp.heated?.length && nativeOn();
  const cap = inp.maxCells ?? (held ? Math.max(MAX_CELLS, Math.floor(nativeBudget(0) / NATIVE_CELL_BYTES)) : MAX_CELLS);
  let h = Math.max(across / cells, span / (inp.floor ?? 400 * Math.max(1, cap / MAX_CELLS))) * mm;
  const seeds = inp.seeds;
  const porousTris = inp.porous?.length ? inp.porous.map(p => p.tris) : undefined;
  let fine: ReturnType<typeof fineBoxes> | null = null;
  const region = (close = false) => {
    fine = inp.heated?.length ? fineBoxes(inp.heated, h / mm, FINE_SHARE * cap) : null;
    return modelRegionAny(inp.tris, inp.lo, inp.hi, inp.lids, { h, wallLevel: 1, k: 6, seeds, porous: porousTris, parts: inp.parts, close, fine: fine?.boxes, ...(held && !close ? { lite: inp.liteOver ?? LITE_OVER, keep: true } : {}) });
  };
  let rg = region();
  // a wall thinner than the cells lets the fluid through on the grid: first the same cells with those that hold
  // such a wall left out (a one-part model has no thin splitting; smaller cells cost 3 to 11 times the cells)
  let closing = false;
  if (rg.leak) {
    const closed = region(true);
    if (!closed.leak && closed.volume > 0) { rg = closed; closing = true; }
  }
  // a wall thinner than the cells of a coarse level lets the fluid through on the grid: smaller cells until it holds
  for (let k = 0; k < 3 && rg.leak; k++) {
    h /= 1.5;
    rg = region();
  }
  for (let k = 0; k < 4 && rg.mesh.nc > cap && !rg.leak; k++) {
    h *= Math.cbrt(rg.mesh.nc / cap) * 1.05;
    rg = region(closing);
    // larger cells may be wider than a wall the finer ones held
    if (rg.leak && !closing) {
      const closed = region(true);
      if (!closed.leak && closed.volume > 0) { rg = closed; closing = true; }
    }
  }
  if (rg.leak) throw new Error("E-FL-LEAK");
  const g = rg.mesh, fineUsed = fine as ReturnType<typeof fineBoxes> | null;
  if (!g.nc || !(rg.volume > 0)) throw new Error("E-FL-NOFLUID");
  const { rho, mu } = inp, no = inp.openings.length;
  // conditions: a given flow or velocity is a velocity square to the lid (the lid's normal points out of the model)
  const bc: FlowBc[] = Array.from({ length: 6 }, () => ({ kind: "wall" as const }));
  let re = 0, top = 0, fin = 0, fout = 0;
  const fixedAll = inp.openings.every(o => !pressureLike(o.type));
  inp.openings.forEach((o, i) => { if (!pressureLike(o.type)) { const f = openingSpeed(o, rg.lidArea[i]) * rg.lidArea[i]; if (o.out) fout += f; else fin += f; } });
  // every opening's flow given: what leaves is made equal to what enters to the last digit (the areas on the grid
  // differ a little from the model's), or the pressure equation has no answer
  const trim = fixedAll && fout > 0 ? fin / fout : 1;
  const base = inp.openings.map((o, i) => pressureLike(o.type) ? 0 : openingSpeed(o, rg.lidArea[i]) * rg.lidArea[i]);
  // the solver works on pressures about the lowest opening's (only differences move the fluid; a gauge pressure of a bar
  // on the openings made its rounding and holds run away), and the result is put back on that level
  const pRef = inp.openings.some(o => pressureLike(o.type)) ? Math.min(...inp.openings.filter(o => pressureLike(o.type)).map(o => o.value)) : 0;
  inp.openings.forEach((o, i) => {
    const l = inp.lids[i], a = rg.lidArea[i];
    if (o.type === "pressure") { bc.push({ kind: "outlet", p: o.value - pRef, entry: "total" }); return; }
    if (o.type === "fan") {
      // the fan adds its pressure rise to the fluid it moves: blowing in raises the opening's pressure, drawing out lowers it
      const cv = o.curve ?? [], dir = o.out ? 1 : -1;
      // the curve's mean slope holds the fan's cells while the flow is far off: past either end of the curve
      // (backflow, or more than the free flow early on) its own slope is flat or wild and the solve ran away
      const n = cv.length, mean = n > 1 ? Math.abs((cv[0][1] - cv[n - 1][1]) / (cv[n - 1][0] - cv[0][0] || 1)) : 0;
      bc.push({ kind: "outlet", p: o.value - pRef, jump: nativeJump(q => -dir * fanRise(cv, dir * q), { fan: cv, dir }), slope: mean, entry: "even" });
      return;
    }
    if (o.type === "vent") {
      // the loss is taken from the fluid passing either way
      const K = o.loss ?? 0;
      bc.push({ kind: "outlet", p: o.value - pRef, jump: nativeJump(q => K * 0.5 * rho * (q / a) * Math.abs(q / a), { vent: K, rho, a }), entry: "total" });
      return;
    }
    if (!(a > 0)) throw new Error("E-FL-NOFLUID");
    const s = openingSpeed(o, a) * (o.out ? trim : 1), sign = o.out ? 1 : -1;
    bc.push({ kind: "inlet", u: [sign * s * l.n[0], sign * s * l.n[1], sign * s * l.n[2]] });
    re = Math.max(re, reynolds({ name: "", rho, mu }, s, a)); top = Math.max(top, s);
  });
  // no flow given: what moves the fluid is the warm walls (or the pressures alone)
  const natural = !top && !!inp.heat?.g && !!inp.heat.beta;
  if (!top && no) {
    // pressure openings only: the speed the pressure difference can drive (Bernoulli) sets the regime
    const ps = inp.openings.map(o => o.value), rise = Math.max(0, ...inp.openings.map(o => o.type === "fan" ? fanRise(o.curve ?? [], 0) : 0)), dp = Math.max(...ps) - Math.min(...ps) + rise;
    top = Math.sqrt(2 * dp / rho);
    re = reynolds({ name: "", rho, mu }, top, Math.min(...rg.lidArea.filter(a => a > 0)));
  }
  const rot = inp.rotors?.length ? rotorSetup(g, inp.rotors, h, rho, mu) : null;
  // a rotor's tip speed is a speed of the flow; it turns turbulent by its own Reynolds number
  if (rot) for (const r of rot.info) top = Math.max(top, r.tip);
  const turbulent = re > RE_TURBULENT || !!rot?.info.some(r => r.re > RE_ROTOR_TURBULENT);
  const tol = inp.tol ?? RUN_TOL, of = inp.iterations ?? RUN_ITERATIONS, history: number[] = [];
  let first = 0;
  let heat: FlowHeat | undefined, wallArea = 0, itemOf: Int32Array | undefined;
  if (inp.heat) {
    const x = inp.heat, w = x.walls;
    for (let c = 0; c < g.nc; c++) wallArea += g.wallA[c];
    // what comes in has the inlet's temperature; an opening the fluid is drawn out of carries its own out
    const hb: (HeatBc | undefined)[] = bc.map((b, i) => i >= 6 && b.kind === "inlet" && inp.openings[i - 6].out ? { kind: "open" as const } : undefined);
    heat = { cp: x.cp, k: x.k, t0: x.inlet, bc: hb, beta: x.g ? x.beta : undefined, g: x.g };
    if (w?.kind === "temp") heat.wallT = new Float64Array(g.nc).fill(w.T);
    else if (w?.kind === "field") heat.wallT = fieldWalls(g, w.pos, w.t, h);
    else if (w && wallArea > 0) heat.wallQ = new Float64Array(g.nc).fill(w.kind === "flux" ? w.q : w.P / wallArea);
    if (x.items?.conds.length) {
      // walls of their own: the item of the model face nearest each wall cell
      const of = itemOf = cellItems(g, inp.tris, x.items.tri, h), conds = x.items.conds;
      const wT = heat.wallT ?? new Float64Array(g.nc).fill(NaN), wQ = heat.wallQ ?? new Float64Array(g.nc);
      const area = new Float64Array(conds.length);
      for (let c = 0; c < g.nc; c++) if (of[c] >= 0) area[of[c]] += g.wallA[c];
      for (let c = 0; c < g.nc; c++) {
        const i = of[c];
        if (i < 0) continue;
        const d = conds[i];
        wT[c] = d.kind === "temp" ? d.value : NaN;
        wQ[c] = d.kind === "flux" ? d.value : d.kind === "power" && area[i] > 0 ? d.value / area[i] : 0;
      }
      heat.wallT = wT; heat.wallQ = wQ;
    }
  }
  let porous: { a: Float64Array; b: Float64Array } | undefined;
  if (inp.porous?.length && rg.porous) {
    porous = { a: new Float64Array(g.nc), b: new Float64Array(g.nc) };
    inp.porous.forEach((p, i) => { const sh = rg.porous![i]; for (let c = 0; c < g.nc; c++) { porous!.a[c] += sh[c] * p.a; porous!.b[c] += sh[c] * p.b; } });
  }
  // With porous bodies a run whose residual passes 10 × its start (or is not a number) is stopped and made again with
  // the plain porous faces (`porousPlain`): the porous treatment that keeps a slab's drop within 1 % ran some flows past
  // a body with a gap round it away at Reynolds numbers of thousands.
  // Any run whose residual passes 10 × its start after 20 iterations (or is not a number) is stopped and made again calmer
  // (`calm` 1: the velocity relaxed to 0.3; 2: also first-order convection and a stronger hold): a shaft floating in a
  // tube a cell or two thick, or turning at a cell Reynolds number of thousands, ran away at 0.8 and settled at 0.3.
  let plain = !porous, away = false, calm = 0, wild = false;
  const steady = () => solveFlowAny({ mesh: g, rho, mu, bc, turbulence: turbulent ? { speed: top } : undefined, heat, porous, ...rot?.pb }, {
    // flow driven by buoyancy alone settled only with the velocity relaxed to 0.3 (an enclosure at Ra 1e6 flipped between
    // two states for ever at 0.5 and 0.8, whatever the temperature's relaxation)
    iterations: of, tol, alphaU: natural || calm ? NATURAL_ALPHA_U : 0.8, inertia: calm > 1 ? CALM_INERTIA : INERTIA, probe: false, ...(calm > 1 ? { blend: 0 } : {}), ...(plain && porous ? { porousPlain: true } : {}), ...inp.tune,
    onIteration: (it, r, now) => {
      const w = worst(r);
      history.push(w);
      if (it < 3) first = Math.max(first, w);
      if (!plain && it > 10 && !(w < POROUS_RUNAWAY * first)) { away = true; return false; }
      if (calm < 2 && (it > 20 && !(w < POROUS_RUNAWAY * first) || !Number.isFinite(w))) { wild = true; return false; }
      const done = first > tol && w > 0 ? Math.max(0, Math.min(1, Math.log(first / w) / Math.log(first / tol))) : 0;
      return on({ stage: "solve", cells: g.nc, turbulent, iteration: it + 1, of, residual: w, done: inp.transient ? done * START_SHARE : done });
    },
  });
  let s = steady();
  if (away) { plain = true; history.length = 0; first = 0; s = steady(); }
  while (wild && calm < 2) { wild = false; calm++; away = false; history.length = 0; first = 0; s = steady(); }
  let time: FlowTimeResult | undefined, frames: FlowSolution["frames"];
  let fin2 = s;
  const TR = inp.transient;
  if (TR) {
    // the flow of each given opening at time t: its own pulse; with every flow given, what leaves follows what enters
    const share = (t: number) => {
      const f = inp.openings.map(o => pressureLike(o.type) ? 1 : pulseFactor(o.pulse, t));
      if (!fixedAll) return f;
      let a = 0, b = 0;
      inp.openings.forEach((o, i) => { if (o.out) b += base[i] * f[i]; else a += base[i] * f[i]; });
      return inp.openings.map((o, i) => o.out && b > 0 ? f[i] * a / b * fout / (fin || 1) : f[i]);
    };
    const ps = inp.openings.map(o => pulsePeriod(o.pulse)).filter((x): x is number => x !== null);
    const dt0 = TR.dt ?? (ps.length ? Math.min(...ps) / STEPS_PER_PERIOD : TR.end / 100);
    const steps = Math.max(1, Math.min(FLOW_MAX_STEPS, Math.ceil(TR.end / dt0 - 1e-9))), dt = TR.end / steps;
    const most = Math.max(2, Math.min(TRANSIENT_FRAMES, Math.floor(TRANSIENT_FRAME_BYTES / (16 * g.nc))));
    const every = Math.max(1, Math.ceil(steps / (most - 1)));
    const fr = { t: [0], u: [Float32Array.from(s.u)], v: [Float32Array.from(s.v)], w: [Float32Array.from(s.w)], p: [Float32Array.from(s.p)] };
    const inner = TR.inner ?? 20;
    let at = -1, now: number[] = [];
    fin2 = solveFlowAny({ mesh: g, rho, mu, bc, turbulence: turbulent ? { speed: top } : undefined, heat, porous, ...rot?.pb }, {
      alphaU: natural ? NATURAL_ALPHA_U : 0.8, probe: false, ...inp.tune, inertia: 0,
      start: { u: s.u, v: s.v, w: s.w, p: s.p, flux: s.flux, k: s.k, omega: s.omega, mut: s.mut },
      monitor: { openings: { count: no, pRef }, frames: every },
      transient: {
        dt, steps, inner,
        scale: (patch, t) => { if (t !== at) { at = t; now = share(t); } return patch >= 6 ? now[patch - 6] : 1; },
        onTick: (k, t) => on({ stage: "time", cells: g.nc, turbulent, t, end: TR.end, step: k, steps, done: START_SHARE + (1 - START_SHARE) * k / steps }),
      },
    });
    const mo = fin2.monitor!;
    const away = mo.stop === "away", hard = mo.hard, times = mo.times;
    const qs: number[][] = inp.openings.map(() => []), pr: number[][] = inp.openings.map(() => []);
    for (const row of mo.open) for (let i = 0; i < no; i++) {
      qs[i].push(row[3 * i]);
      pr[i].push(inp.openings[i].type === "pressure" ? inp.openings[i].value : row[3 * i + 2] ? row[3 * i + 1] / row[3 * i + 2] : 0);
    }
    const F = mo.frames;
    fr.t.push(...F.t); fr.u.push(...F.u); fr.v.push(...F.v); fr.w.push(...F.w); fr.p.push(...F.p);
    if (away || !times.length) throw new Error("E-FL-DIVERGED");
    const mean = (y: number[]) => y.reduce((a, b) => a + b, 0) / (y.length || 1);
    // the period of each opening's swing over the whole run (a swing smaller than a thousandth of the flow is rounding)
    const period = qs.map(y => {
      const m = mean(y), lo = Math.min(...y), hi = Math.max(...y);
      if (!(hi - lo > 1e-3 * Math.max(Math.abs(m), 1e-12))) return null;
      return crossPeriod(times, y, m);
    });
    // means over whole periods of the longest swing at the end (at least one, as many as fit in the second half), else the second half
    const end = times[times.length - 1], P = Math.max(0, ...period.map(x => x ?? 0));
    const from0 = P > 0 && P <= end ? end - Math.max(1, Math.floor(end / 2 / P)) * P : end / 2;
    let i0 = times.findIndex(t => t > from0 + 1e-9 * end); if (i0 < 0) i0 = 0;
    const tail = (y: number[]) => y.slice(i0);
    time = {
      times, q: qs, p: pr, dt, steps, end: TR.end, from: i0 > 0 ? times[i0 - 1] : 0, hard, frames: fr.t,
      qMean: qs.map(y => mean(tail(y))), qMin: qs.map(y => Math.min(...tail(y))), qMax: qs.map(y => Math.max(...tail(y))), period,
    };
    frames = fr;
  }
  if (TR) s = fin2;
  if (pRef) { for (let c = 0; c < s.p.length; c++) s.p[c] += pRef; if (frames) for (const fp of frames.p) for (let c = 0; c < fp.length; c++) fp[c] += pRef; }
  keep?.({ mesh: g, u: s.u, v: s.v, w: s.w, p: s.p, mu: inp.mu, rho: inp.rho, muW: s.muW, t: s.heat?.T, plots: s.plots, ...(s.heat && inp.heat ? { wq: s.heat.wq, wt: s.heat.wt, t0: inp.heat.inlet } : {}), ...(frames ? { frames } : {}) });
  // numbers at the openings
  const q = new Float64Array(no), pa = new Float64Array(no), ar = new Float64Array(no), ft = new Float64Array(no), fa = new Float64Array(no), T = s.heat?.T;
  for (let b = 0; b < g.nb; b++) {
    const k = g.bpatch[b] - 6;
    if (k < 0) continue;
    q[k] -= s.bflux[b] / rho; pa[k] += s.p[g.bcell[b]] * g.bA[b]; ar[k] += g.bA[b];
    if (T) { const f = Math.abs(s.bflux[b]); fa[k] += f; ft[k] += f * (s.bflux[b] < 0 ? inp.heat!.inlet : T[g.bcell[b]]); }
  }
  const openings: OpeningFlow[] = [];
  let qin = 0, qout = 0, pin = 0, pout = 0;
  for (let k = 0; k < no; k++) {
    const o = inp.openings[k], p = o.type === "pressure" ? o.value : ar[k] ? pa[k] / ar[k] : 0;
    const v = ar[k] ? Math.abs(q[k]) / ar[k] : 0;
    const jump = o.type === "fan" ? fanRise(o.curve ?? [], o.out ? -q[k] : q[k]) : o.type === "vent" ? (o.loss ?? 0) * 0.5 * rho * (rg.lidArea[k] ? (q[k] / rg.lidArea[k]) ** 2 : 0) : undefined;
    openings.push({ q: q[k], p, v, area: ar[k], ...(T && fa[k] > 0 ? { t: ft[k] / fa[k] } : {}), ...(jump === undefined ? {} : { jump }) });
    if (q[k] > 0) { qin += q[k]; pin += q[k] * p; } else { qout -= q[k]; pout -= q[k] * p; }
  }
  // thin slivers at an opening's rim hold values several times the flow's: they are no measure of its speed
  let maxSpeed = 0;
  for (let c = 0; c < g.nc; c++) if (g.share[c] >= 0.25) maxSpeed = Math.max(maxSpeed, Math.hypot(s.u[c], s.v[c], s.w[c]));
  let hr: RunHeatResult | undefined;
  if (T && s.heat) {
    let tmin = Infinity, tmax = -Infinity, sum = 0, vol = 0, carried = 0;
    for (let c = 0; c < g.nc; c++) { sum += T[c] * g.vol[c]; vol += g.vol[c]; if (g.share[c] >= 0.25) { tmin = Math.min(tmin, T[c]); tmax = Math.max(tmax, T[c]); } }
    for (let k = 6; k < s.heat.patch.length; k++) carried -= s.heat.patch[k];
    hr = { tmin, tmax, tmean: vol ? sum / vol : inp.heat!.inlet, walls: s.heat.walls, carried, wallArea };
    if (itemOf && inp.heat?.items) {
      const per = inp.heat.items.conds.map(() => 0);
      for (let c = 0; c < g.nc; c++) if (itemOf[c] >= 0 && s.heat.wq[c] === s.heat.wq[c]) per[itemOf[c]] += s.heat.wq[c] * g.wallA[c];
      hr.items = per;
    }
  }
  let rotors: RotorResult[] | undefined;
  if (rot) {
    const pb: FlowProblem = { mesh: g, rho, mu, bc, turbulence: turbulent ? { speed: top } : undefined, ...rot.pb };
    rotors = rot.info.map((r, i) => {
      const M = wallLoads(pb, s, r.o, c => rot.owner[c] === i, false).moment, d = inp.rotors![i].d;
      const torque = M[0] * d[0] + M[1] * d[1] + M[2] * d[2];
      return { torque, power: -torque * r.omega, zone: r.zone, cells: r.cells, walls: r.walls };
    });
  }
  return {
    heat: hr, ...(time ? { time } : {}), ...(rotors ? { rotors } : {}),
    ...(calm ? { retried: calm } : {}), openings, drop: qin > 0 && qout > 0 ? pin / qin - pout / qout : null, qin, qout, maxSpeed, re, turbulent,
    cells: g.nc, h, volume: rg.volume, ...(fineUsed && (fineUsed.boxes.length || fineUsed.short) ? { fine: { parts: fineUsed.parts, size: fineUsed.size * mm, short: fineUsed.short } } : {}), iterations: s.iterations, converged: s.converged, history, ms: performance.now() - t0,
  };
}

/** A rotor's reach from its axis and its span along it, and its box (mm). */
export function rotorReach(r: RunRotor) {
  const o = r.o, d = r.d, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let rmax = 0, amin = Infinity, amax = -Infinity;
  for (let i = 0; i < r.tris.length; i += 3) {
    const x = r.tris[i] - o[0], y = r.tris[i + 1] - o[1], z = r.tris[i + 2] - o[2], a = x * d[0] + y * d[1] + z * d[2];
    rmax = Math.max(rmax, Math.hypot(x - a * d[0], y - a * d[1], z - a * d[2])); amin = Math.min(amin, a); amax = Math.max(amax, a);
    for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], r.tris[i + k]); hi[k] = Math.max(hi[k], r.tris[i + k]); }
  }
  return { rmax, amin, amax, lo, hi };
}

/**
 * The grid's part of the rotors: which rotor owns each wall cell (a point a quarter, then three quarters of a cell into
 * the solid lies in it), the wall speed and spin there, and the cells of each rotor's turning zone.
 */
export function rotorSetup(g: FlowMesh, rotors: readonly RunRotor[], h: number, rho = 1, mu = 1) {
  const mm = 1e-3, nc = g.nc, owner = new Int32Array(nc).fill(-1), wallVel = new Float64Array(3 * nc), wallSpin = new Float64Array(3 * nc);
  const cell = new Uint8Array(nc), list: RotatingFrame[] = [];
  const info = rotors.map(r => {
    const omega = r.rpm * Math.PI / 30, d = r.d, o = r.o;
    const { rmax, amin, amax, lo, hi } = rotorReach(r);
    const hm = h / mm, pad = Math.max(0.1 * rmax, hm);
    const zone = r.zone ?? { r: rmax + pad, a0: amin - pad, a1: amax + pad };
    list.push({ omega: [omega * d[0], omega * d[1], omega * d[2]], origin: [o[0] * mm, o[1] * mm, o[2] * mm] });
    return { body: new MeshBody(r.tris), lo, hi, omega, o: [o[0] * mm, o[1] * mm, o[2] * mm] as [number, number, number], zone, rmax, tip: Math.abs(omega) * rmax * mm, re: rho * Math.abs(omega) * (rmax * mm) ** 2 / mu, cells: 0, walls: 0 };
  });
  for (let c = 0; c < nc; c++) {
    // zone cells: the first rotor whose cylinder holds the cell's centre
    for (let i = 0; i < rotors.length; i++) {
      const R = rotors[i], z = info[i].zone, x = g.cx[3 * c] / mm - R.o[0], y = g.cx[3 * c + 1] / mm - R.o[1], w = g.cx[3 * c + 2] / mm - R.o[2];
      const a = x * R.d[0] + y * R.d[1] + w * R.d[2];
      if (a >= z.a0 && a <= z.a1 && Math.hypot(x - a * R.d[0], y - a * R.d[1], w - a * R.d[2]) <= z.r) { cell[c] = i + 1; info[i].cells++; break; }
    }
    if (!g.wallA[c]) continue;
    const n = [g.wallN[3 * c], g.wallN[3 * c + 1], g.wallN[3 * c + 2]], s = g.cs[3 * c];
    let own = -1;
    for (const step of [0.25, 0.75]) {
      const p = [0, 1, 2].map(k => (wallAt(g, c, k) + step * s * n[k]) / mm);
      for (let i = 0; i < info.length && own < 0; i++) {
        const b = info[i];
        if (p.every((v, k) => v >= b.lo[k] && v <= b.hi[k]) && b.body.inside(p[0], p[1], p[2])) own = i;
      }
      if (own >= 0) break;
    }
    if (own < 0) continue;
    owner[c] = own; info[own].walls++;
    const W = list[own].omega, O = list[own].origin, x = wallAt(g, c, 0) - O[0], y = wallAt(g, c, 1) - O[1], z = wallAt(g, c, 2) - O[2];
    wallVel[3 * c] = W[1] * z - W[2] * y; wallVel[3 * c + 1] = W[2] * x - W[0] * z; wallVel[3 * c + 2] = W[0] * y - W[1] * x;
    wallSpin[3 * c] = W[0]; wallSpin[3 * c + 1] = W[1]; wallSpin[3 * c + 2] = W[2];
  }
  return { owner, info, pb: { frames: { cell, list }, wallVel, wallSpin } };
}

/** Per cell, the temperature of the wall inside it: the nearest point of a thermal result to where the wall is (NaN = no wall). */
/**
 * The wall item of each grid cell (FR-FBC-022): the item of the model triangle nearest the cell's wall point (-1 = none, or no
 * wall). Triangles (mm) are sampled at about half a cell so a large flat face is found from anywhere on it.
 */
export function cellItems(g: FlowMesh, tris: Float64Array, tri: Int32Array, h: number): Int32Array {
  // Samples and wall points both move one cell into the fluid (along the face's normal, against the wall's), so at an edge
  // the wall cell takes the face it lies along, not the face across the edge.
  const out = new Int32Array(g.nc).fill(-1), step = Math.max(1e-6, h * 1e3 / 2), off = h * 1e3, pos: number[] = [], lab: number[] = [];
  const nt = Math.min(tri.length, tris.length / 9), cap = Math.max(8, Math.min(160, Math.floor(Math.sqrt(3e6 / Math.max(1, nt)))));
  for (let t = 0; t < nt; t++) {
    const o = 9 * t, e = Math.max(Math.hypot(tris[o + 3] - tris[o], tris[o + 4] - tris[o + 1], tris[o + 5] - tris[o + 2]), Math.hypot(tris[o + 6] - tris[o + 3], tris[o + 7] - tris[o + 4], tris[o + 8] - tris[o + 5]), Math.hypot(tris[o] - tris[o + 6], tris[o + 1] - tris[o + 7], tris[o + 2] - tris[o + 8]));
    const n = Math.min(cap, Math.max(1, Math.ceil(e / step)));
    const ux = tris[o + 3] - tris[o], uy = tris[o + 4] - tris[o + 1], uz = tris[o + 5] - tris[o + 2], vx = tris[o + 6] - tris[o], vy = tris[o + 7] - tris[o + 1], vz = tris[o + 8] - tris[o + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const nl = Math.hypot(nx, ny, nz) || 1; nx *= off / nl; ny *= off / nl; nz *= off / nl;
    for (let i = 0; i < n; i++) for (let j = 0; i + j < n; j++) {
      // the middles of a split into n² small triangles (and of the flipped ones), so every sample lies inside
      for (const [a, b] of i + j < n - 1 ? [[(i + 1 / 3) / n, (j + 1 / 3) / n], [(i + 2 / 3) / n, (j + 2 / 3) / n]] : [[(i + 1 / 3) / n, (j + 1 / 3) / n]]) {
        const c = 1 - a - b;
        pos.push(c * tris[o] + a * tris[o + 3] + b * tris[o + 6] + nx, c * tris[o + 1] + a * tris[o + 4] + b * tris[o + 7] + ny, c * tris[o + 2] + a * tris[o + 5] + b * tris[o + 8] + nz);
        lab.push(tri[t]);
      }
    }
  }
  const np = lab.length;
  if (!np || !lab.some(v => v >= 0)) return out;
  const grid = new PointGrid(pos, Uint32Array.from({ length: np }, (_v, i) => i), Math.max(step, 0.5));
  for (let c = 0; c < g.nc; c++) {
    if (!(g.wallA[c] > 0)) continue;
    const d = g.wallD[c] - h, k = grid.nearest((g.cx[3 * c] + d * g.wallN[3 * c]) * 1e3, (g.cx[3 * c + 1] + d * g.wallN[3 * c + 1]) * 1e3, (g.cx[3 * c + 2] + d * g.wallN[3 * c + 2]) * 1e3);
    if (k >= 0) out[c] = lab[k];
  }
  return out;
}
export function fieldWalls(g: FlowMesh, pos: Float32Array, t: Float32Array, h: number): Float64Array {
  const n = Math.floor(Math.min(pos.length / 3, t.length)), out = new Float64Array(g.nc).fill(NaN);
  if (!n) return out;
  const grid = new PointGrid(pos, Uint32Array.from({ length: n }, (_v, i) => i), Math.max(0.5, h * 1e3));
  for (let c = 0; c < g.nc; c++) {
    if (!(g.wallA[c] > 0)) continue;
    const d = g.wallD[c] - h, k = grid.nearest((g.cx[3 * c] + d * g.wallN[3 * c]) * 1e3, (g.cx[3 * c + 1] + d * g.wallN[3 * c + 1]) * 1e3, (g.cx[3 * c + 2] + d * g.wallN[3 * c + 2]) * 1e3);
    if (k >= 0) out[c] = t[k];
  }
  return out;
}

