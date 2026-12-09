// Flow analysis (docs/FRS-flow.md, FL2, FR-FTUN-001..005, FR-FRES-006): the wind tunnel. A box of air around the
// model with the wind blowing along one of its axes, an optional ground under the model, and the forces the flow
// puts on the model: drag, lift, side force and their coefficients. Pure: no DOM, no worker.
import { MeshBody } from "../sim/body";
import { buildMesh, type FlowMesh } from "./mesh";
import type { FlowSolution } from "./plots";
import type { FlowProgress } from "./run";
import { wallLoads, type FlowResult, type WallLoads, type FlowBc, type FlowResiduals, type FlowSettings } from "./solve";
import { solveFlowAny } from "./native";
import { curvedSurface } from "./curved";
import { SurfaceLayer, bubbleRe, type TransitionResult } from "./transition";

/** A direction along a model axis: axis 0..2 and sign. */
export interface AxisDir { axis: number; sign: 1 | -1 }

export type Ground = "none" | "fixed" | "moving";

/** Room around the model in model lengths (its largest size): ahead of it, behind it, to each side and above (and below without a ground). */
export interface TunnelSize { ahead: number; behind: number; side: number; above: number }
export const TUNNEL_SIZE: TunnelSize = { ahead: 3, behind: 8, side: 3, above: 3 };
/** Blockage (frontal area over the tunnel's section) above this needs a larger tunnel (FR-FTUN-002). */
export const BLOCKAGE_LIMIT = 0.03;
/** Wind speed over the speed of sound above this is no longer incompressible flow (FR-FTUN-004). */
export const MACH_LIMIT = 0.3;

export interface TunnelSetup {
  /** The way the wind blows. */
  wind: AxisDir;
  /** Up: lift is counted along it and the ground lies against it. Square to the wind. */
  up: AxisDir;
  ground: Ground;
  size: TunnelSize;
  /**
   * A plane of symmetry of the model and the flow (FR-FTUN-003): square to `axis` at `at` (the model's length
   * unit). Only the half on the + side is solved, and the forces count for both halves. Its axis is neither the
   * wind's nor, with a ground, up's.
   */
  symmetry?: { axis: number; at: number };
  /**
   * A wing section: the model runs from wall to wall along this axis (neither the wind's nor up's) and the flow is
   * solved in one layer of cells across it, so nothing flows around the model's ends. Forces are those on the
   * layer, the reference area its thickness times the length along the wind.
   */
  span?: number;
  /**
   * The wind turned off its axis (FR-FTUN-001), degrees: `attack` towards up (the wind comes from below the nose),
   * `slip` towards up × wind (it comes from the side). The tunnel's box stays along the axes: the wind then also
   * enters and leaves through its side faces. No angle of attack over a ground.
   */
  angle?: { attack: number; slip: number };
  /**
   * Free transition (phase V5, docs/FRS-verification.md §6): the laminar boundary layer is marched
   * from the stagnation point and turns turbulent where the onset criterion for `tu` (free-stream turbulence, %) says
   * or where it separates.
   */
  transition?: { tu: number };
}

/** The largest angle of attack or side-slip, degrees: beyond it the wake leaves through the tunnel's side too near the model. */
export const ANGLE_LIMIT = 45;

const rad = Math.PI / 180;
/** The angles of a set-up, degrees (0 when none). */
export const anglesOf = (s: Pick<TunnelSetup, "angle">): { attack: number; slip: number } => ({ attack: s.angle?.attack || 0, slip: s.angle?.slip || 0 });

/**
 * The wind's own axes (unit vectors in model axes): `wind` the way it blows, `lift` square to it in the plane of
 * the wind and up, `side` = lift × wind. Without an angle they are the wind axis, up and up × wind.
 */
export function windAxes(s: Pick<TunnelSetup, "wind" | "up" | "angle">): { wind: [number, number, number]; lift: [number, number, number]; side: [number, number, number] } {
  const w0 = unitOf(s.wind), u0 = unitOf(s.up), s0 = cross(u0, w0), { attack, slip } = anglesOf(s);
  if (!attack && !slip) return { wind: w0, lift: u0, side: s0 };
  const ca = Math.cos(attack * rad), sa = Math.sin(attack * rad), cb = Math.cos(slip * rad), sb = Math.sin(slip * rad);
  const wind = [0, 1, 2].map(a => ca * cb * w0[a] + sa * u0[a] + ca * sb * s0[a]) as [number, number, number];
  const k = wind[0] * u0[0] + wind[1] * u0[1] + wind[2] * u0[2];
  let lift = [0, 1, 2].map(a => u0[a] - k * wind[a]) as [number, number, number];
  const n = Math.hypot(lift[0], lift[1], lift[2]) || 1;
  lift = [lift[0] / n, lift[1] / n, lift[2] / n];
  return { wind, lift, side: cross(lift, wind) };
}

/** Why the wind's angles cannot be used with this set-up, or "". */
export function angleProblem(s: TunnelSetup): "" | "range" | "ground" {
  const { attack, slip } = anglesOf(s);
  if (!Number.isFinite(attack) || !Number.isFinite(slip) || Math.abs(attack) > ANGLE_LIMIT || Math.abs(slip) > ANGLE_LIMIT) return "range";
  return attack && s.ground !== "none" ? "ground" : "";
}

const cross = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unitOf = (d: AxisDir): [number, number, number] => { const v: [number, number, number] = [0, 0, 0]; v[d.axis] = d.sign; return v; };

/** Why a symmetry plane cannot be used with this set-up, or "". */
export function symmetryProblem(s: TunnelSetup, lo: readonly number[], hi: readonly number[]): "" | "wind" | "ground" | "outside" {
  const y = s.symmetry;
  if (!y) return "";
  if (y.axis === s.wind.axis) return "wind";
  if (y.axis === s.up.axis && s.ground !== "none") return "ground";
  // a wind that crosses the plane has no mirror image in it
  if (Math.abs(windAxes(s).wind[y.axis]) > 1e-9) return "wind";
  return y.at < hi[y.axis] - 1e-9 * (hi[y.axis] - lo[y.axis]) ? "" : "outside";
}

/** The triangles on the + side of a plane square to an axis (cut ones clipped). */
export function clipTris(tris: Float64Array, axis: number, at: number): Float64Array {
  const out: number[] = [];
  for (let t = 0; t < tris.length; t += 9) {
    const P = [0, 1, 2].map(i => [tris[t + 3 * i], tris[t + 3 * i + 1], tris[t + 3 * i + 2]]), poly: number[][] = [];
    for (let i = 0; i < 3; i++) {
      const a = P[i], b = P[(i + 1) % 3], da = a[axis] - at, db = b[axis] - at;
      if (da >= 0) poly.push(a);
      if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const f = da / (da - db); poly.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1]), a[2] + f * (b[2] - a[2])]); }
    }
    for (let i = 1; i + 1 < poly.length; i++) out.push(...poly[0], ...poly[i], ...poly[i + 1]);
  }
  return new Float64Array(out);
}

/** Up for a wind: +Z, or +Y when the wind blows along Z. */
export const defaultUp = (wind: AxisDir): AxisDir => ({ axis: wind.axis === 2 ? 1 : 2, sign: 1 });

/** The tunnel's box around a model's box (any length unit): each face's distance from the model in model lengths. */
/** The model's largest size; of a wing section, across the span left out. */
export function modelLength(lo: readonly number[], hi: readonly number[], span?: number): number {
  return Math.max(...[0, 1, 2].filter(a => a !== span).map(a => hi[a] - lo[a]));
}

export function tunnelBox(lo: readonly number[], hi: readonly number[], s: TunnelSetup): { lo: [number, number, number]; hi: [number, number, number]; length: number } {
  const L = modelLength(lo, hi, s.span);
  const blo: [number, number, number] = [0, 0, 0], bhi: [number, number, number] = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    // a wing section: the layer lies at the middle of the span (the grid gives it its thickness)
    if (a === s.span) { blo[a] = bhi[a] = 0.5 * (lo[a] + hi[a]); continue; }
    let below = s.size.side, above = s.size.side;
    if (a === s.wind.axis) { below = s.wind.sign > 0 ? s.size.ahead : s.size.behind; above = s.wind.sign > 0 ? s.size.behind : s.size.ahead; }
    else if (a === s.up.axis) {
      const under = s.ground === "none" ? s.size.above : 0;
      below = s.up.sign > 0 ? under : s.size.above; above = s.up.sign > 0 ? s.size.above : under;
    }
    // a wind at an angle carries the wake towards a side face: that face stands as far off as the wake needs
    const wa = windAxes(s).wind[a];
    if (a !== s.wind.axis && Math.abs(wa) > 1e-9 && !(a === s.up.axis && s.ground !== "none")) {
      if (wa > 0) { above = Math.max(above, s.size.behind * wa); below = Math.max(below, s.size.ahead * wa); }
      else { below = Math.max(below, -s.size.behind * wa); above = Math.max(above, -s.size.ahead * wa); }
    }
    blo[a] = lo[a] - below * L; bhi[a] = hi[a] + above * L;
    if (s.symmetry?.axis === a) blo[a] = s.symmetry.at;
  }
  return { lo: blo, hi: bhi, length: L };
}

/**
 * The area of a model's shadow along an axis (the frontal area for a wind along it), in the triangles' unit
 * squared: the triangles are painted on a grid of `n` points along the longer side and the covered points counted.
 */
export function frontalArea(tris: Float64Array, axis: number, n = 2048): number {
  const a = (axis + 1) % 3, b = (axis + 2) % 3;
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (let i = 0; i < tris.length; i += 3) { a0 = Math.min(a0, tris[i + a]); a1 = Math.max(a1, tris[i + a]); b0 = Math.min(b0, tris[i + b]); b1 = Math.max(b1, tris[i + b]); }
  if (!(a1 > a0) || !(b1 > b0)) return 0;
  const step = Math.max(a1 - a0, b1 - b0) / n, na = Math.max(1, Math.ceil((a1 - a0) / step)), nb = Math.max(1, Math.ceil((b1 - b0) / step));
  const on = new Uint8Array(na * nb);
  for (let i = 0; i + 8 < tris.length; i += 9) {
    const x0 = (tris[i + a] - a0) / step, y0 = (tris[i + b] - b0) / step, x1 = (tris[i + 3 + a] - a0) / step, y1 = (tris[i + 3 + b] - b0) / step, x2 = (tris[i + 6 + a] - a0) / step, y2 = (tris[i + 6 + b] - b0) / step;
    const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (!det) continue;
    const j0 = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), j1 = Math.min(nb - 1, Math.floor(Math.max(y0, y1, y2) - 0.5));
    for (let j = j0; j <= j1; j++) {
      // the stretch of this row of points inside the triangle
      const y = j + 0.5;
      let lo = Infinity, hi = -Infinity;
      const edge = (xa: number, ya: number, xb: number, yb: number) => {
        if ((ya <= y) === (yb <= y)) return;
        const x = xa + (y - ya) / (yb - ya) * (xb - xa);
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      };
      edge(x0, y0, x1, y1); edge(x1, y1, x2, y2); edge(x2, y2, x0, y0);
      if (!(hi >= lo)) continue;
      const i0 = Math.max(0, Math.ceil(lo - 0.5)), i1 = Math.min(na - 1, Math.floor(hi - 0.5));
      for (let k = i0; k <= i1; k++) on[j * na + k] = 1;
    }
  }
  let count = 0;
  for (let k = 0; k < on.length; k++) count += on[k];
  return count * step * step;
}

/** Triangles in axes whose third is `dir` (a unit vector): the shadow along `dir` is then the shadow along axis 2. */
export function turnedTo(tris: Float64Array, dir: readonly number[]): Float64Array {
  const k = Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let e1 = cross(k, dir);
  const n = Math.hypot(e1[0], e1[1], e1[2]);
  e1 = [e1[0] / n, e1[1] / n, e1[2] / n];
  const e2 = cross(dir, e1), out = new Float64Array(tris.length);
  for (let i = 0; i < tris.length; i += 3) {
    const x = tris[i], y = tris[i + 1], z = tris[i + 2];
    out[i] = x * e1[0] + y * e1[1] + z * e1[2]; out[i + 1] = x * e2[0] + y * e2[1] + z * e2[2]; out[i + 2] = x * dir[0] + y * dir[1] + z * dir[2];
  }
  return out;
}

/** The frontal area and the length along the wind of a model for a set-up's wind (the triangles' units). */
export function windShadow(tris: Float64Array, s: Pick<TunnelSetup, "wind" | "up" | "angle">, n = 2048): { area: number; length: number } {
  const { attack, slip } = anglesOf(s);
  const t = attack || slip ? turnedTo(tris, windAxes(s).wind) : tris, axis = attack || slip ? 2 : s.wind.axis;
  let lo = Infinity, hi = -Infinity;
  for (let i = axis; i < t.length; i += 3) { if (t[i] < lo) lo = t[i]; if (t[i] > hi) hi = t[i]; }
  return { area: frontalArea(t, axis, n), length: hi > lo ? hi - lo : 0 };
}

export interface TunnelInput extends TunnelSetup {
  /** The model: triangles and box in mm. */
  tris: Float64Array; lo: readonly number[]; hi: readonly number[];
  /** Wind speed, m/s. */
  speed: number;
  rho: number; mu: number;
  /** Grid level 1..7. */
  level: number;
  maxCells?: number;
  iterations?: number; tol?: number;
  /** Reference area (m²) and length (m) in place of the frontal area and the model's length along the wind. */
  area?: number; length?: number;
  /** The point moments are taken about, mm; absent = the middle of the model's box. */
  about?: readonly number[];
  tune?: Partial<FlowSettings>;
  /** The model's bodies (triangles in mm): with two or more the forces are also given for each. */
  bodies?: { name: string; tris: Float64Array }[];
  /** Step the flow in time after a short steady start (FL4): `end` s of flow time, `dt` s (absent = from the surface
   * cells' Courant number), `out` s between kept pictures of the flow (absent = `end` / 60). */
  transient?: TunnelTransient;
  /** Grid choices in place of the tunnel's own (benches): splits from the root cells to the surface, cells kept at each size beside a wall, the near box's margin and the wake's length in model lengths, samples per cell direction. */
  grid?: { /** Surface cells across the model, in place of the level's own number. */ cells?: number; splits?: number; /** Surface cells are split this many more times than the cells around the model (boundary layers of streamlined bodies). */ wall?: number; buffer?: number; near?: number; wake?: number; k?: number; band?: number; link?: number; /** true = wall friction also read from the wall cell's turbulence (`Turbulence.kwall`; off by default, benches). */ kwall?: boolean; /** Wall cells of a wall inside cut cells read the law over this many cells along the wall (`Turbulence.even`); 0 = off. */ even?: number; /** false = the wall law without the pressure change along the wall (`Turbulence.pgrad`). */ pgrad?: boolean; /** Benches: a box [x0, y0, z0, x1, y1, z1] in metres whose cells are split `levels` more times. */ zone?: { box: number[]; levels: number }; /** Most extra split levels where the surface curves sharply against its cells (`curvedSurface`); 0 = none. */ curve?: number; };
}

/** Cells at the model's surface across its largest size, per grid level. */
export const TUNNEL_CELLS = [12, 16, 24, 32, 48, 64, 96] as const;
/** Splits from the tunnel's root cells down to the cells at the model. */
export const TUNNEL_SPLITS = 4;
export const TUNNEL_MAX_CELLS = 1200000;
/** A flow around a body is taken as turbulent above this Reynolds number of its length. */
export const RE_TUNNEL_TURBULENT = 2000;
/** Turbulent runs: extra splits of the surface cells beyond the level's own (`grid.wall` overrides). */
export const TUNNEL_WALL = 1;
export const TUNNEL_TOL = 1e-4, TUNNEL_ITERATIONS = 1500;
/** Above this Reynolds number (model length) the wake of a bluff body sheds: no steady answer, forces are means. */
export const RE_STEADY = 200;
/** `FlowSettings.inertia` of a flow that sheds or is turbulent: coarse grids ran away without it. */
export const TUNNEL_INERTIA = 0.05;
/** When a try runs away (the residual `RUNAWAY_FACTOR` times its start after `RUNAWAY_AFTER` iterations): the second-order share of convection of the second try, the damping of the third (first-order). */
/** Velocity under-relaxation of a turbulent tunnel run (thin wings at Re 1e6 did not settle with the solver's usual one). */
/** The oncoming air of a tunnel: turbulence intensity and eddy viscosity over the air's own. A pipe's defaults (5 %,
 * 10) made the air around a wing ten to twenty times as viscous as it is, and its boundary layer several times too thick. */
export const TUNNEL_INTENSITY = 0.01, TUNNEL_RATIO = 1;
/** Free transition: the laminar layer is marched again every this many iterations, from this one on (the flow round the section must have formed first). */
const TRANSITION_EVERY = 10, TRANSITION_FROM = 30;
export const TUNNEL_ALPHA_U = 0.5, TUNNEL_SLIVER = 0.5;
/** Turbulent tunnel runs: ω held at the wall law within this many cells of the surface, and cut cells less full than the second tied to their neighbour (friction then does not depend on how the surface crosses the cells). */
export const TUNNEL_BAND = 2.5, TUNNEL_LINK = 0.5;
/**
 * Turbulent runs: up to this many more split levels where the surface curves sharply against its cells (a wing's
 * nose: about 1 % more cells, pressure drag of a 12 % section at 48 cells per chord 0.0059 → 0.0037). One level
 * only: with two or more a swept, tapering nose in 3D (an airplane's fin) kept a spot of runaway speed in its
 * finest sliver cells.
 */
export const TUNNEL_CURVE = 1;
/** Turbulent runs: wall cells of a slanted wall take the wall law's distance evenly over this many cells along it (`Turbulence.even`; 0 = off). */
export const TUNNEL_EVEN = 2.5;
export const RETRY_BLEND = 0.5, TUNNEL_INERTIA_STRONG = 0.2, RUNAWAY_FACTOR = 10, RUNAWAY_AFTER = 20;
/** Forces are read every so many iterations; the last `FORCE_KEEP` readings make the mean of a flow that does not settle. */
export const FORCE_EVERY = 5, FORCE_KEEP = 40;
/** A solve ends when its residual is under the tolerance and the force over the kept readings moves less than
 * `FORCE_STEADY` of its size (damping makes residuals small long before the wake and the lift have built up), or,
 * for a flow that keeps swinging, when the mean of the later half of the readings is within `FORCE_STEADY_MEAN`
 * of the earlier half's. */
export const FORCE_STEADY = 2e-3, FORCE_STEADY_MEAN = 5e-4;
/** Whether the force of the kept readings has stopped moving: the means of their two halves within `rel` of its size. */
export function forcesSteady(seen: readonly WallLoads[], rel: number): boolean {
  if (seen.length < FORCE_KEEP) return false;
  const h = seen.length >> 1, a = [0, 0, 0], b = [0, 0, 0];
  seen.forEach((x, i) => { const t = i < h ? a : b, n = i < h ? h : seen.length - h; for (let q = 0; q < 3; q++) t[q] += (x.pressure[q] + x.friction[q]) / n; });
  const size = Math.hypot(...b), d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return size > 0 && d <= rel * size;
}

export interface TunnelResult {
  /** Free transition (`TunnelInput.transition`): where each side of the section turned turbulent. */
  transition?: TransitionResult;
  /** Force of the air on the model in model axes (N), its pressure and friction parts, the moment about `about` (N·m). */
  force: [number, number, number]; pressure: [number, number, number]; friction: [number, number, number]; moment: [number, number, number];
  /** Along the wind, along up, and along up × wind (N). */
  drag: number; lift: number; side: number;
  /** Coefficients on the reference area (and length for the moments, in the drag / lift / side directions). */
  cd: number; cl: number; cs: number; cm: [number, number, number];
  /** The pressure and the friction part of the drag coefficient. */
  cdPressure: number; cdFriction: number;
  /** Reference area (m²) and length (m) used, the frontal area found (m²). */
  area: number; length: number; frontal: number;
  /** Dynamic pressure ½ρU² (Pa), Reynolds number of the reference length. */
  q: number; re: number; turbulent: boolean;
  /** Frontal area over the tunnel's section. */
  blockage: number;
  /** The tunnel's box, mm. */
  box: { lo: [number, number, number]; hi: [number, number, number] };
  /** Closed cavities inside the model left out. */
  pockets: number;
  maxSpeed: number;
  cells: number; h: number;
  iterations: number; converged: boolean;
  /** Not converged: the forces are the mean over this many last iterations (0 = the last iteration's), and the drag coefficient swings this far about its mean. */
  averaged: number; cdSwing: number;
  /** With several bodies: the force on each (N, model axes; along the wind, up and up × wind), its coefficients on the study's reference area, its share of the wall area found (m²). */
  bodies?: BodyLoad[];
  /** Solved as one half beside a symmetry plane (the forces are for the whole model). */
  half: boolean;
  /** Tries that ran away before this result: 0, 1 (half of the convection first-order) or 2 (all first-order, stronger damping). */
  retried: number;
  /** The point the moments are about, mm. */
  about: [number, number, number];
  /** Turbulent flow: the highest y⁺ of the wall cells and the shares of the wall area with y⁺ between 5 and 30 and above 300 (FR-FSOL-015). */
  yplus?: { max: number; between: number; over: number };
  /** A run stepped in time: its force history and what it gives; the forces above are then the means from `from`. */
  time?: TunnelTimeResult;
  history: number[];
  ms: number;
}

export interface TunnelTransient { end: number; dt?: number; out?: number; /** Iterations within a step (default 20). */ inner?: number }

/** Steady iterations before a transient run starts stepping. */
export const TRANSIENT_START = 300;
/** Courant number of the surface cells that sets the time step, and the most steps a run takes (dt grows past it). */
export const TRANSIENT_CFL = 1, TRANSIENT_MAX_STEPS = 4000;
/** Pictures of the flow kept over a run: at most this many, within this many bytes (4 numbers per cell as Float32). */
export const TRANSIENT_FRAMES = 121, START_SHARE = 0.1, TRANSIENT_FRAME_BYTES = 400e6;
/** Cross speed (share of the wind) given to the start's wake, one model length behind the model: a steady start is
 * mirror-even, and from it a cylinder at Re 100 took 100 diameters of flow to begin shedding in a wide tunnel. */
export const TRANSIENT_KICK = 0.1;

/** What a transient tunnel run gives besides the means (FR-FRES-020). */
export interface TunnelTimeResult {
  /** Time of each reading, s, and the coefficients then. */
  times: number[]; cd: number[]; cl: number[]; cs: number[];
  /** The means are over the readings from this time on (the second half of the run), s. */
  from: number;
  /** Lowest and highest of the drag and lift coefficients from `from`, and the lift's standard deviation. */
  cdMin: number; cdMax: number; clMin: number; clMax: number; clRms: number;
  /** Frequency of the lift's swing, Hz, and the Strouhal number on the reference length (null = it does not swing). */
  freq: number | null; st: number | null;
  dt: number; steps: number; end: number;
  /** Steps that used all their inner iterations (the step may be too long). */
  hard: number;
  /** Times of the kept pictures, s. */
  frames: number[];
}

/**
 * Frequency of a swinging signal from its crossings of its mean: whole periods between the first and the last
 * upward crossing, linear between readings. Null with fewer than two periods.
 */
export function swingFrequency(t: readonly number[], y: readonly number[], mean: number): number | null {
  const ups: number[] = [];
  for (let i = 1; i < y.length; i++) {
    const a = y[i - 1] - mean, b = y[i] - mean;
    if (a < 0 && b >= 0) ups.push(t[i - 1] + (t[i] - t[i - 1]) * (-a / (b - a || 1)));
  }
  if (ups.length < 3) return null;
  return (ups.length - 1) / (ups[ups.length - 1] - ups[0]);
}

export interface BodyLoad { name: string; force: [number, number, number]; drag: number; lift: number; side: number; cd: number; cl: number; cs: number; wall: number; /** Laminar share of its wall area (free transition). */ laminar?: number }

/**
 * The body each wall inside a cell belongs to (−1 = no wall): the wall's point moved a little into the solid lies
 * in one of the bodies; a point in none (a sliver, a coarse cell) goes to the body whose box is nearest.
 */
export function wallOwners(g: FlowMesh, bodies: { tris: Float64Array }[]): Int32Array {
  const mm = 1e-3, own = new Int32Array(g.nc).fill(-1);
  const B = bodies.map(b => {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < b.tris.length; i++) { const a = i % 3; if (b.tris[i] < lo[a]) lo[a] = b.tris[i]; if (b.tris[i] > hi[a]) hi[a] = b.tris[i]; }
    return { body: new MeshBody(b.tris), lo, hi };
  });
  const away = (b: typeof B[number], p: number[]) => Math.hypot(...[0, 1, 2].map(a => Math.max(b.lo[a] - p[a], 0, p[a] - b.hi[a])));
  for (let c = 0; c < g.nc; c++) {
    if (!g.wallA[c]) continue;
    const n = [g.wallN[3 * c], g.wallN[3 * c + 1], g.wallN[3 * c + 2]], d = g.wallD[c], h = g.cs[3 * c] ?? 0;
    let best = -1;
    // into the solid by a quarter, then three quarters of a cell
    for (const step of [0.25, 0.75]) {
      const p = [0, 1, 2].map(a => (g.cx[3 * c + a] + (d + step * h) * n[a]) / mm);
      for (let i = 0; i < B.length && best < 0; i++) if (away(B[i], p) === 0 && B[i].body.inside(p[0], p[1], p[2])) best = i;
      if (best >= 0) break;
    }
    if (best < 0) {
      const p = [0, 1, 2].map(a => (g.cx[3 * c + a] + d * n[a]) / mm);
      let near = Infinity;
      for (let i = 0; i < B.length; i++) { const r = away(B[i], p); if (r < near) { near = r; best = i; } }
    }
    own[c] = best;
  }
  return own;
}

const worst = (r: FlowResiduals) => Math.max(r.u, r.v, r.w, r.mass);

/** Length of the fine wake, model lengths, in a run in time: shed vortices keep their spacing only on fine cells (cylinder Re 100, 24 cells across: St 0.145 / 0.163 / 0.165 / 0.166 with 2 / 4 / 6 / 8 lengths, 0.165 measured). */
export const TRANSIENT_WAKE = 4;

const curveWants = (levels: number, past: number): boolean => levels > 0 && past < levels;

/** The tunnel's grid around a model (metres): root cells of `h × 2^splits`, split down to `h` at the model, one size coarser in its wake. */
export function tunnelMesh(inp: Pick<TunnelInput, "tris" | "lo" | "hi" | "wind" | "up" | "ground" | "size" | "grid" | "symmetry" | "angle" | "span" | "transient">, h: number, splits = inp.grid?.splits ?? TUNNEL_SPLITS): { mesh: FlowMesh; box: { lo: [number, number, number]; hi: [number, number, number] } } {
  const mm = 1e-3, G = inp.grid ?? {}, body = new MeshBody(inp.tris), tb = tunnelBox(inp.lo, inp.hi, inp), H = h * (1 << splits);
  const n: [number, number, number] = [0, 0, 0], o: [number, number, number] = [0, 0, 0], top: [number, number, number] = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const lo = tb.lo[a] * mm, hi = tb.hi[a] * mm;
    // one layer of root cells across a wing section's span: cells are never split along it
    if (a === inp.span) { n[a] = 1; o[a] = lo - H / 2; top[a] = o[a] + H; continue; }
    n[a] = Math.max(2, Math.ceil((hi - lo) / H));
    // the ground stays where it is; other faces move out to whole cells, a little off the model's planes
    const grounded = inp.ground !== "none" && a === inp.up.axis;
    const extra = n[a] * H - (hi - lo);
    o[a] = inp.symmetry?.axis === a ? lo : grounded ? (inp.up.sign > 0 ? lo : lo - extra) : lo - extra * (0.5 + 0.013 * (a + 1));
    top[a] = o[a] + n[a] * H;
  }
  // around the model (three quarters of its length each way: with less the drag of a sphere read 10 % high) and in
  // its wake, two lengths long, cells stay one size above the surface cells
  const L = tb.length * mm, wlo = [0, 0, 0], whi = [0, 0, 0], wd = windAxes(inp).wind, wake = G.wake ?? (inp.transient ? TRANSIENT_WAKE : 2), near = G.near ?? 0.75;
  for (let a = 0; a < 3; a++) {
    if (a === inp.span) { wlo[a] = -Infinity; whi[a] = Infinity; continue; }
    wlo[a] = inp.lo[a] * mm - near * L; whi[a] = inp.hi[a] * mm + near * L;
    // the wake runs with the wind, also sideways when the wind blows at an angle
    if (wd[a] > 0) whi[a] = Math.max(whi[a], inp.hi[a] * mm + wake * L * wd[a]); else if (wd[a] < 0) wlo[a] = Math.min(wlo[a], inp.lo[a] * mm + wake * L * wd[a]);
  }
  // a wing's nose, a rounded edge: cells finer than the rest of the surface's where it turns within a few of them
  const wallLevel = splits + (G.wall ?? 0), curved = G.curve ? curvedSurface(inp.tris, h / (1 << (G.wall ?? 0)) / mm, G.curve) : null, bent = curved?.levels.length ? curved : null;
  const mesh = buildMesh({ n, h: [H, H, H], o }, {
    fluid: (x, y, z) => !body.inside(x / mm, y / mm, z / mm), outside: true, cut: (lo, hi) => body.hint(lo.map(v => v / mm), hi.map(v => v / mm)) !== null, wallLevel, maxLevel: wallLevel + Math.max(G.zone?.levels ?? 0, bent ? G.curve! : 0), buffer: G.buffer ?? 2, k: G.k ?? 6,
    refine: (x, y, z, s, level) => (!!bent && level >= splits - 1 && curveWants(bent.at(x / mm, y / mm, z / mm, s / mm), level - wallLevel)) || (level < splits - 1 && x > wlo[0] && x < whi[0] && y > wlo[1] && y < whi[1] && z > wlo[2] && z < whi[2]) || (!!G.zone && x > G.zone.box[0] && y > G.zone.box[1] && z > G.zone.box[2] && x < G.zone.box[3] && y < G.zone.box[4] && z < G.zone.box[5]),
  });
  return { mesh, box: { lo: [o[0] / mm, o[1] / mm, o[2] / mm], hi: [top[0] / mm, top[1] / mm, top[2] / mm] } };
}

/**
 * Blows the wind over the model. `on` is called at each stage and iteration (false stops the solve), `keep` gets
 * the fields for the plots. Throws `E-FL-NOFLUID` when no air is left around the model, `E-FL-SYMMETRY` for a symmetry plane that does not fit the set-up.
 */
/**
 * Rotation (row-major, model → solver axes) that turns the model so the wind's own axes land on the unturned wind,
 * up and up × wind, and the point it turns about (mm): the middle of the model's box, on the symmetry plane.
 */
export function windTurn(inp: TunnelInput): { r: number[]; c: [number, number, number] } {
  const { wind, lift, side } = windAxes(inp), w0 = unitOf(inp.wind), u0 = unitOf(inp.up), s0 = cross(u0, w0), r: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r.push(w0[i] * wind[j] + u0[i] * lift[j] + s0[i] * side[j]);
  const c = [0, 1, 2].map(a => 0.5 * (inp.lo[a] + inp.hi[a])) as [number, number, number];
  if (inp.symmetry) c[inp.symmetry.axis] = inp.symmetry.at;
  return { r, c };
}

/**
 * The air on the model in a tunnel. A wind at an angle is solved by turning the model the other way in a tunnel
 * whose wind runs along its axis (one inlet, one outlet): with the wind tilted across the box's faces the flow
 * settled about ten times slower and a wing's lift read a quarter low after the usual iterations. Forces, moments
 * and every plot come back in model axes.
 */
export function runTunnel(inp: TunnelInput, on: (p: FlowProgress) => boolean | void = () => {}, keep?: (s: FlowSolution) => void): TunnelResult {
  if (angleProblem(inp)) throw new Error("E-FL-ANGLE");
  const { attack, slip } = anglesOf(inp);
  if (!attack && !slip) return solveTunnel(inp, on, keep);
  if (symmetryProblem(inp, inp.lo, inp.hi)) throw new Error("E-FL-SYMMETRY");
  const { r, c } = windTurn(inp);
  const fwd = (v: readonly number[]): [number, number, number] => [0, 1, 2].map(i => r[3 * i] * v[0] + r[3 * i + 1] * v[1] + r[3 * i + 2] * v[2]) as [number, number, number];
  const back = (v: readonly number[]): [number, number, number] => [0, 1, 2].map(j => r[j] * v[0] + r[3 + j] * v[1] + r[6 + j] * v[2]) as [number, number, number];
  const turn = (t: Float64Array): Float64Array => {
    const o = new Float64Array(t.length);
    for (let i = 0; i < t.length; i += 3) { const q = fwd([t[i] - c[0], t[i + 1] - c[1], t[i + 2] - c[2]]); o[i] = c[0] + q[0]; o[i + 1] = c[1] + q[1]; o[i + 2] = c[2] + q[2]; }
    return o;
  };
  const tris = turn(inp.tris), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], tris[i + a]); hi[a] = Math.max(hi[a], tris[i + a]); }
  const about = inp.about ? [...inp.about] : [0, 1, 2].map(a => 0.5 * (inp.lo[a] + inp.hi[a]));
  if (!inp.about && inp.symmetry) about[inp.symmetry.axis] = inp.symmetry.at;
  const a2 = fwd([about[0] - c[0], about[1] - c[1], about[2] - c[2]]).map((x, a) => c[a] + x);
  const cm = [c[0] * 1e-3, c[1] * 1e-3, c[2] * 1e-3];
  const res = solveTunnel({ ...inp, angle: undefined, tris, lo, hi, about: a2, bodies: inp.bodies?.map(b => ({ name: b.name, tris: turn(b.tris) })) }, on, keep ? s => keep({ ...s, turn: { r, c: cm } }) : undefined);
  return {
    ...res, force: back(res.force), pressure: back(res.pressure), friction: back(res.friction), moment: back(res.moment),
    box: turnedBox(res.box, back, c), about: about as [number, number, number], bodies: res.bodies?.map(b => ({ ...b, force: back(b.force) })),
    ...(res.transition ? { transition: turnedLayer(res.transition, back, cm) } : {}),
  };
}

/** Transition points and normals (m) turned back about c (m) into model axes. */
function turnedLayer(t: TransitionResult, back: (v: readonly number[]) => [number, number, number], c: readonly number[]): TransitionResult {
  const pt = (p: readonly number[]) => back([p[0] - c[0], p[1] - c[1], p[2] - c[2]]).map((x, a) => x + c[a]) as [number, number, number];
  return { ...t, stagnation: t.stagnation && pt(t.stagnation), sides: t.sides.map(s => ({ ...s, at: s.at && pt(s.at), normal: back(s.normal) })) };
}

/** The box (in model axes) that holds a box of the solver's axes turned back about c. */
function turnedBox(b: { lo: number[]; hi: number[] }, back: (v: readonly number[]) => number[], c: readonly number[]): TunnelResult["box"] {
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < 8; k++) {
    const p = back([0, 1, 2].map(a => ((k >> a) & 1 ? b.hi[a] : b.lo[a]) - c[a]));
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a] + p[a]); hi[a] = Math.max(hi[a], c[a] + p[a]); }
  }
  return { lo, hi };
}

function solveTunnel(inp: TunnelInput, on: (p: FlowProgress) => boolean | void, keep?: (s: FlowSolution) => void): TunnelResult {
  const t0 = performance.now(), mm = 1e-3;
  if (symmetryProblem(inp, inp.lo, inp.hi)) throw new Error("E-FL-SYMMETRY");
  on({ stage: "grid" });
  const L = modelLength(inp.lo, inp.hi, inp.span) * mm;
  const cap = inp.maxCells ?? TUNNEL_MAX_CELLS;
  // with a symmetry plane: the shadow of the half that is solved, twice (so a model drawn as its half counts right)
  const sym = inp.symmetry, shadow = windShadow(sym ? clipTris(inp.tris, sym.axis, sym.at) : inp.tris, inp), frontal = (sym ? 2 : 1) * shadow.area * mm * mm;
  const length = inp.length ?? shadow.length * mm;
  const re = inp.rho * inp.speed * length / inp.mu, turbulent = re > RE_TUNNEL_TURBULENT;
  // turbulent runs: the surface cells split once more than the level's own (a thin boundary layer; cheaper and
  // closer than the next level for streamlined bodies)
  const gin: TunnelInput = turbulent ? { ...inp, grid: { ...inp.grid, wall: inp.grid?.wall ?? TUNNEL_WALL, curve: inp.grid?.curve ?? TUNNEL_CURVE } } : inp;
  let h = L / (inp.grid?.cells ?? TUNNEL_CELLS[Math.max(0, Math.min(6, Math.round(inp.level) - 1))]);
  let made = tunnelMesh(gin, h);
  for (let k = 0; k < 4 && made.mesh.nc > cap; k++) { h *= Math.cbrt(made.mesh.nc / cap) * 1.05; made = tunnelMesh(gin, h); }
  const g = made.mesh;
  if (!g.nc) throw new Error("E-FL-NOFLUID");
  const { rho, mu, speed } = inp, axes = windAxes(inp), wind = axes.wind, up = axes.lift, side = axes.side;
  const U: [number, number, number] = [wind[0] * speed, wind[1] * speed, wind[2] * speed];
  // the box's faces: the wind enters through the faces it blows into and leaves through the ones it blows out of
  // (with no angle: one each); the ground is a wall (moving with the wind or not), every face the wind runs along
  // lets nothing through and holds nothing back
  const bc: FlowBc[] = [];
  for (let f = 0; f < 6; f++) {
    const a = f >> 1, hiSide = f & 1, out = hiSide ? wind[a] : -wind[a];
    if (inp.symmetry?.axis === a && !hiSide) bc.push({ kind: "empty" });
    else if (a === inp.up.axis && inp.ground !== "none" && (inp.up.sign > 0) === !hiSide) bc.push(inp.ground === "moving" ? { kind: "wall", u: U } : { kind: "wall" });
    else if (out < -1e-9) bc.push({ kind: "inlet", u: U });
    else if (out > 1e-9) bc.push({ kind: "outlet", p: 0 });
    else bc.push({ kind: "empty" });
  }
  const area = inp.area ?? (inp.span === undefined ? frontal : length * (made.box.hi[inp.span] - made.box.lo[inp.span]) * mm);
  const tol = inp.tol ?? TUNNEL_TOL, of = inp.iterations ?? TUNNEL_ITERATIONS, history: number[] = [];
  let first = 0;
  // free transition: the march of the laminar layer over the wall cells
  const layer = turbulent && inp.transition
    ? new SurfaceLayer(g, rho, mu, inp.transition.tu, wind, inp.span)
    : undefined;
  const pb = { mesh: g, rho, mu, bc, turbulence: turbulent ? { speed, intensity: TUNNEL_INTENSITY, ratio: TUNNEL_RATIO, band: inp.grid?.band ?? TUNNEL_BAND, link: inp.grid?.link ?? TUNNEL_LINK, kwall: inp.grid?.kwall ?? false, even: (inp.grid?.even ?? TUNNEL_EVEN) || undefined, pgrad: inp.grid?.pgrad ?? true, ...(layer ? { laminar: layer.laminar } : {}) } : undefined };
  // above this Reynolds number a wake sheds and nothing is steady: the probe wall shear (more accurate in creeping
  // and slow flow) would run away there, and the forces are read as a mean over the last iterations
  const probe = !turbulent && re < RE_STEADY;
  const about = inp.about ? inp.about.map(x => x * mm) : [0, 1, 2].map(a => 0.5 * (inp.lo[a] + inp.hi[a]) * mm);
  if (sym) about[sym.axis] = sym.at * mm;
  // both halves together: forces in the plane twice, none across it; of the moments only the one about the plane's normal, twice
  const whole = (l: WallLoads): WallLoads => {
    if (!sym) return l;
    const f = (v: [number, number, number]) => v.map((x, a) => a === sym.axis ? 0 : 2 * x) as [number, number, number];
    return { pressure: f(l.pressure), friction: f(l.friction), moment: l.moment.map((x, a) => a === sym.axis ? 2 * x : 0) as [number, number, number] };
  };
  const seen: WallLoads[] = [], seenAt: number[] = [], seenParts: WallLoads[][] = [];
  const nb = inp.bodies && inp.bodies.length > 1 ? inp.bodies.length : 0, owner = nb ? wallOwners(g, inp.bodies!) : undefined;
  const zero = (): WallLoads => ({ pressure: [0, 0, 0], friction: [0, 0, 0], moment: [0, 0, 0] });
  // the solver reads the loads itself (both halves together with a symmetry plane), so the desktop app's does the same
  const loads = { every: FORCE_EVERY, keep: FORCE_KEEP, about, probe, parts: nb, ...(owner ? { owner } : {}), ...(sym ? { sym: sym.axis } : {}) };
  /** The loads on the whole model and, with several bodies, on each. */
  const read = (f: Parameters<typeof wallLoads>[1]) => {
    const parts = owner ? Array.from({ length: nb }, zero) : [];
    const all = whole(wallLoads(pb, f, about, undefined, probe, owner ? { owner, parts } : undefined));
    return { all, parts: parts.map(whole) };
  };
  /** One reading of the monitor: the whole model, then each body. */
  const unpack = (x: number[]) => {
    const at = (k: number): WallLoads => ({ pressure: [x[9 * k], x[9 * k + 1], x[9 * k + 2]], friction: [x[9 * k + 3], x[9 * k + 4], x[9 * k + 5]], moment: [x[9 * k + 6], x[9 * k + 7], x[9 * k + 8]] });
    return { all: at(0), parts: Array.from({ length: nb }, (_, b) => at(b + 1)) };
  };
  // a tight tunnel or a coarse grid can run away with the usual damping: the residual climbs instead of falling.
  // Such a run is stopped early and made again with half of the convection first-order (more numerical diffusion,
  // which holds it), and if that runs away too, all first-order with stronger damping
  let steady = false;
  const attempt = (inertia: number, blend: number | undefined, last: boolean) => {
    steady = false; history.length = 0; seen.length = 0; seenAt.length = 0; seenParts.length = 0; first = 0;
    const r = solveFlowAny(pb, {
      iterations: startOf, tol: turbulent ? 0 : tol, probe, inertia, ...(turbulent ? { alphaU: TUNNEL_ALPHA_U, sliver: TUNNEL_SLIVER } : {}), ...(blend === undefined ? {} : { blend }), ...inp.tune,
      monitor: {
        loads, ...(last ? {} : { runaway: { after: RUNAWAY_AFTER, factor: RUNAWAY_FACTOR } }),
        ...(turbulent ? { steady: { tol, rel: FORCE_STEADY, relMean: FORCE_STEADY_MEAN } } : {}),
      },
      onIteration: (it, r, now) => {
        if (layer && it % TRANSITION_EVERY === 0 && it >= TRANSITION_FROM) layer.update(now.u, now.v, now.w, speed);
        const w = worst(r);
        if (it < 3) first = Math.max(first, w);
        const done = first > tol && w > 0 ? Math.max(0, Math.min(1, Math.log(first / w) / Math.log(first / tol))) : 0;
        return on({ stage: "solve", cells: g.nc, turbulent, iteration: it + 1, of: startOf, residual: w, done: T ? Math.max(done, (it + 1) / startOf) * START_SHARE : done });
      },
    });
    const mo = r.monitor!;
    for (const x of r.history) history.push(worst(x));
    mo.loads.forEach((x, i) => { const u = unpack(x); seen.push(u.all); seenParts.push(u.parts); seenAt.push(mo.at[i]); });
    if (mo.stop === "steady") steady = mo.worst < tol;
    return { r, away: mo.stop === "away" || ![r.u[0], r.p[0]].every(Number.isFinite) };
  };
  const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const sum3 = (a: readonly number[], b: readonly number[]): [number, number, number] => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  /** Steps the flow in time from the steady start `r0`, reading the loads after every step (FR-FSOL-004, FR-FRES-020). */
  const stepTunnel = (tr: TunnelTransient, r0: FlowResult) => {
    const qa = 0.5 * rho * speed * speed * area || 1;
    const dt0 = tr.dt ?? TRANSIENT_CFL * h / speed;
    const steps = Math.max(1, Math.min(TRANSIENT_MAX_STEPS, Math.ceil(tr.end / dt0 - 1e-9))), dt = tr.end / steps;
    // pictures: evenly in time, as many as asked within the budget
    const most = Math.max(2, Math.min(TRANSIENT_FRAMES, Math.floor(TRANSIENT_FRAME_BYTES / (16 * g.nc))));
    const every = Math.max(1, Math.ceil(Math.max(steps / (most - 1), (tr.out ?? tr.end / 60) / dt - 1e-9)));
    const frames = { t: [0] as number[], u: [Float32Array.from(r0.u)], v: [Float32Array.from(r0.v)], w: [Float32Array.from(r0.w)], p: [Float32Array.from(r0.p)] };
    // a push across the wake, so a flow that sheds starts doing it (a flow that does not settles again)
    const ku = Float64Array.from(r0.u), kv = Float64Array.from(r0.v), kw = Float64Array.from(r0.w), kick = [ku, kv, kw];
    const kd = sym && Math.abs(up[sym.axis]) > 0.5 ? side : up, mlo = inp.lo.map(x => x * mm), mhi = inp.hi.map(x => x * mm);
    for (let c = 0; c < g.nc; c++) {
      let inWake = true;
      for (let a = 0; a < 3 && inWake; a++) {
        const x = g.cx[3 * c + a], ext = wind[a] * length;
        inWake = x >= mlo[a] + Math.min(0, ext) && x <= mhi[a] + Math.max(0, ext);
      }
      if (inWake) for (let a = 0; a < 3; a++) kick[a][c] += TRANSIENT_KICK * speed * kd[a];
    }
    const r = solveFlowAny(pb, {
      probe, ...(turbulent ? { alphaU: TUNNEL_ALPHA_U, sliver: TUNNEL_SLIVER } : {}), ...inp.tune, inertia: 0,
      start: { u: ku, v: kv, w: kw, p: r0.p, flux: r0.flux, k: r0.k, omega: r0.omega, mut: r0.mut },
      monitor: { loads, frames: every },
      transient: {
        dt, steps, inner: tr.inner,
        onTick: (k, t) => on({ stage: "time", cells: g.nc, turbulent, t, end: tr.end, step: k, steps, done: START_SHARE + (1 - START_SHARE) * k / steps }),
      },
    });
    const mo = r.monitor!, away = mo.stop === "away", hard = mo.hard, times = mo.times;
    const cd: number[] = [], cl: number[] = [], cs: number[] = [], all: WallLoads[] = [], parts: WallLoads[][] = [];
    for (const x of mo.stepLoads) {
      const u = unpack(x), f = sum3(u.all.pressure, u.all.friction);
      cd.push(dot(f, wind) / qa); cl.push(dot(f, up) / qa); cs.push(dot(f, side) / qa); all.push(u.all); parts.push(u.parts);
    }
    for (let i = 0; i < mo.frames.t.length; i++) { frames.t.push(mo.frames.t[i]); frames.u.push(mo.frames.u[i]); frames.v.push(mo.frames.v[i]); frames.w.push(mo.frames.w[i]); frames.p.push(mo.frames.p[i]); }
    if (away || !times.length) throw new Error("E-FL-DIVERGED");
    // the means over the second half: the first carries the start's leftovers
    const from = times[times.length - 1] / 2;
    let i0 = times.findIndex(t => t >= from); if (i0 < 0) i0 = 0;
    const n = times.length - i0, avg = (xs: WallLoads[]): WallLoads => {
      const m = zero();
      for (let i = i0; i < xs.length; i++) for (let a = 0; a < 3; a++) { m.pressure[a] += xs[i].pressure[a] / n; m.friction[a] += xs[i].friction[a] / n; m.moment[a] += xs[i].moment[a] / n; }
      return m;
    };
    const mean = { all: avg(all), parts: (parts[0] ?? []).map((_, b) => avg(parts.map(p => p[b]))) };
    const tail = (y: number[]) => y.slice(i0), clT = tail(cl), clMean = clT.reduce((a, b) => a + b, 0) / n;
    const clRms = Math.sqrt(clT.reduce((a, b) => a + (b - clMean) ** 2, 0) / n);
    // a swing smaller than this share of the drag is rounding, not shedding
    const freq = clRms > 1e-3 * Math.max(1e-6, Math.abs(cd[cd.length - 1])) ? swingFrequency(tail(times), clT, clMean) : null;
    const time: TunnelTimeResult = {
      times, cd, cl, cs, from: times[i0],
      cdMin: Math.min(...tail(cd)), cdMax: Math.max(...tail(cd)), clMin: Math.min(...clT), clMax: Math.max(...clT), clRms,
      freq, st: freq === null ? null : freq * length / speed, dt, steps, end: tr.end, hard, frames: frames.t,
    };
    return { r, time, mean, frames };
  };
  const T = inp.transient, startOf = T && inp.iterations === undefined ? Math.min(of, TRANSIENT_START) : of;
  let run = attempt(probe ? 0 : TUNNEL_INERTIA, undefined, false), retried = 0;
  if (run.away) { retried = 1; run = attempt(probe ? 0 : TUNNEL_INERTIA, RETRY_BLEND, false); }
  if (run.away) { retried = 2; run = attempt(TUNNEL_INERTIA_STRONG, 0, true); }
  let s = run.r;
  if (!turbulent) steady = s.converged;
  let time: TunnelTimeResult | undefined, timeMean: { all: WallLoads; parts: WallLoads[] } | undefined;
  let frames: FlowSolution["frames"];
  if (T) {
    const stepped = stepTunnel(T, s);
    s = stepped.r; time = stepped.time; timeMean = stepped.mean; frames = stepped.frames;
  }
  keep?.({ mesh: g, u: s.u, v: s.v, w: s.w, p: s.p, mu: inp.mu, rho: inp.rho, muW: s.muW, mut: s.mut, k: s.k, ...(layer ? { bl: layer.state } : {}), ...(frames ? { frames } : {}) });
  const end = timeMean ?? read(s);
  let l = end.all, lp = end.parts, swing = 0, averaged = 0;
  if (time) steady = time.hard === 0;
  else if (!steady && seen.length >= 4) {
    // not settled to the tolerance: the mean over the last readings, and how far the drag swings about it
    const mean: WallLoads = { pressure: [0, 0, 0], friction: [0, 0, 0], moment: [0, 0, 0] };
    let dlo = Infinity, dhi = -Infinity;
    for (const x of seen) {
      for (let a = 0; a < 3; a++) { mean.pressure[a] += x.pressure[a] / seen.length; mean.friction[a] += x.friction[a] / seen.length; mean.moment[a] += x.moment[a] / seen.length; }
      const d = dot(sum3(x.pressure, x.friction), wind);
      dlo = Math.min(dlo, d); dhi = Math.max(dhi, d);
    }
    lp = lp.map((_, i) => {
      const m = zero();
      for (const x of seenParts) for (let a = 0; a < 3; a++) { m.pressure[a] += x[i].pressure[a] / seenParts.length; m.friction[a] += x[i].friction[a] / seenParts.length; m.moment[a] += x[i].moment[a] / seenParts.length; }
      return m;
    });
    l = mean; swing = (dhi - dlo) / 2; averaged = s.iterations - seenAt[0] + FORCE_EVERY;
  }
  const force: [number, number, number] = [l.pressure[0] + l.friction[0], l.pressure[1] + l.friction[1], l.pressure[2] + l.friction[2]];
  const q = 0.5 * rho * speed * speed, qa = q * area || 1;
  let maxSpeed = 0;
  for (let c = 0; c < g.nc; c++) if (g.share[c] >= 0.25) maxSpeed = Math.max(maxSpeed, Math.hypot(s.u[c], s.v[c], s.w[c]));
  // the tunnel's section as the wind sees it: each pair of faces counts by how squarely the wind meets it
  const bs = [0, 1, 2].map(a => (made.box.hi[a] - made.box.lo[a]) * mm), section = Math.abs(wind[0]) * bs[1] * bs[2] + Math.abs(wind[1]) * bs[0] * bs[2] + Math.abs(wind[2]) * bs[0] * bs[1];
  const drag = dot(force, wind), lift = dot(force, up), sideF = dot(force, side);
  let bodies: BodyLoad[] | undefined;
  if (owner) {
    const wall = new Float64Array(nb);
    for (let c = 0; c < g.nc; c++) if (owner[c] >= 0) wall[owner[c]] += g.wallA[c] * (sym ? 2 : 1);
    const lam = layer?.shares(owner, nb);
    bodies = lp.map((x, i) => {
      const f = sum3(x.pressure, x.friction), d = dot(f, wind), li = dot(f, up), si = dot(f, side);
      return { name: inp.bodies![i].name, force: f, drag: d, lift: li, side: si, cd: d / qa, cl: li / qa, cs: si / qa, wall: wall[i], ...(lam ? { laminar: lam[i] } : {}) };
    });
  }
  let yplus: TunnelResult["yplus"];
  if (s.yPlus) {
    let all = 0, between = 0, over = 0, max = 0;
    for (let c = 0; c < g.nc; c++) {
      const a = g.wallA[c], y = s.yPlus[c];
      if (!(a > 0) || !(y > 0)) continue;
      all += a; if (y > max) max = y;
      if (y > 300) over += a; else if (y > 5 && y < 30) between += a;
    }
    if (all > 0) yplus = { max, between: between / all, over: over / all };
  }
  return {
    about: about.map(x => x / mm) as [number, number, number], ...(yplus ? { yplus } : {}),
    force, pressure: l.pressure, friction: l.friction, moment: l.moment, drag, lift, side: sideF,
    cd: drag / qa, cl: lift / qa, cs: sideF / qa, cm: [dot(l.moment, wind) / (qa * length), dot(l.moment, up) / (qa * length), dot(l.moment, side) / (qa * length)],
    cdPressure: dot(l.pressure, wind) / qa, cdFriction: dot(l.friction, wind) / qa,
    area, length, frontal, q, re, turbulent, blockage: section > 0 ? frontal / (sym ? 2 : 1) / section : 0, half: !!sym, box: made.box, pockets: g.pockets ?? 0,
    ...(bodies ? { bodies } : {}), ...(time ? { time } : {}), ...(layer ? { transition: { ...layer.result(), bubble: bubbleRe() / re } } : {}), maxSpeed, cells: g.nc, h, iterations: s.iterations, converged: steady, averaged, cdSwing: swing / qa, retried, history, ms: performance.now() - t0,
  };
}
