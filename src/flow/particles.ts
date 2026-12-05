// Flow analysis (docs/FRS-flow.md, FL5): particle paths. A small sphere (dust, sand, a droplet) carried by a solved
// flow: drag by Schiller and Naumann's law, gravity less buoyancy, walls that catch it or throw it back. One-way:
// the particles do not change the flow, do not meet each other and do not feel the turbulence's eddies (mean flow
// only). Pure: the worker runs it on the solution it keeps, the tests on small cases.
import type { FlowField } from "./plots";
import { at, fluidCell } from "./plots";

/** What the particles are. SI units. */
export interface ParticleSpec {
  /** Diameter, m. */
  d: number;
  /** Density, kg/m³. */
  rho: number;
  /** Gravity, m/s² (3 numbers in the model's axes); absent = none. */
  g?: readonly number[];
  /** Restitution at a wall (0..1, the share of the speed into the wall it leaves with); absent = the wall catches it. */
  e?: number;
}

export interface ParticleOptions {
  /** Longest time followed, s (default: 20 passes of the fluid's box at its top speed). */
  maxTime?: number;
  /** Most steps per particle (default 4000). */
  maxSteps?: number;
  /** Step as a share of the local cell (default 0.3). */
  cfl?: number;
  /** Starting velocity: the fluid's at the seed (default) or at rest. */
  start?: "fluid" | "rest";
  /** Box faces (patch 0..5 = 2·axis + side) a particle leaves through; the others are walls. Openings (patch ≥ 6) always let it out. */
  exits?: (patch: number) => boolean;
  /** Leaving this box (m) counts as leaving the model (a wind tunnel's view). */
  within?: { lo: readonly number[]; hi: readonly number[] };
  /** Wall hits a bouncing particle may have before it counts as caught (default 200). */
  maxBounces?: number;
}

/** How a path ended. */
export const FATE_OUT = 0, FATE_WALL = 1, FATE_TIME = 2, FATE_STILL = 3;

export interface ParticlePaths {
  /** Points of all paths one after another: x, y, z (m) and the particle's speed (m/s). */
  pts: Float32Array;
  /** Time at each point, s. */
  t: Float32Array;
  /** Points per path (seeds outside the fluid give none and are left out of every list below). */
  counts: Int32Array;
  /** Per path: how it ended (FATE_*), the patch it left through (−1 = none or the box `within`), the time it took, s, and its wall hits. */
  fate: Uint8Array; exit: Int16Array; time: Float32Array; bounces: Int32Array;
  /** Where each path ended, m (3 per path). */
  end: Float32Array;
  /** Highest particle speed. */
  vmax: number;
  /** The particle's relaxation time in Stokes flow, s, and its Stokes number against the box's length and the top speed. */
  tau: number; stokes: number;
  /** Seeds outside the fluid. */
  lost: number;
}

/** Schiller and Naumann's drag: the factor on Stokes drag at particle Reynolds number re (Cd = 24/Re · factor; 0.44 above 1000). */
export function dragFactor(re: number): number {
  return re < 1000 ? 1 + 0.15 * Math.pow(re, 0.687) : 0.44 * re / 24;
}

/** Terminal velocity of a sphere settling in still fluid, m/s (Schiller and Naumann), positive = down. */
export function settling(d: number, rhoP: number, rho: number, mu: number, g = 9.81): number {
  const tau = rhoP * d * d / (18 * mu), gb = g * (1 - rho / rhoP);
  let v = gb * tau;
  for (let i = 0; i < 200; i++) { const nv = gb * tau / dragFactor(rho * Math.abs(v) * d / mu); if (Math.abs(nv - v) < 1e-14 * Math.abs(v)) { v = nv; break; } v = 0.5 * (v + nv); }
  return v;
}

/**
 * Follows a particle from each seed (3 numbers per seed, m). Each step holds the fluid's velocity and the drag
 * factor fixed and moves the particle by the exact answer of dv/dt = (u − v)/τ' + g' (τ' = τ / factor, g' = gravity
 * less buoyancy), first with the values at the start of the step, then again with those at its middle; so a light
 * particle runs on with the flow however long the step, and a uniform flow is followed exactly.
 */
export function particlePaths(f: FlowField, seeds: ArrayLike<number>, spec: ParticleSpec, opt: ParticleOptions = {}): ParticlePaths {
  const m = f.mesh, mu = f.mu ?? 1.8e-5, rho = f.rho ?? 1.2, d = spec.d, rp = spec.rho;
  const tau = rp * d * d / (18 * mu), gb = 1 - rho / rp, G = spec.g ?? [0, 0, 0], g = [G[0] * gb, G[1] * gb, G[2] * gb];
  const len = Math.hypot(f.box.hi[0] - f.box.lo[0], f.box.hi[1] - f.box.lo[1], f.box.hi[2] - f.box.lo[2]);
  const vt = Math.hypot(g[0], g[1], g[2]) * tau, vref = Math.max(f.top, vt, 1e-9);
  const maxT = opt.maxTime ?? 20 * len / vref, maxS = opt.maxSteps ?? 4000, cfl = opt.cfl ?? 0.3, maxB = opt.maxBounces ?? 200;
  const exits = opt.exits ?? (() => true), W = opt.within;
  // the opening faces of each cell: a point beyond one's plane has left the model, though it still lies in the cell's box
  const opens = new Map<number, number[]>();
  for (let b = 0; b < m.nb; b++) if (m.baxis[b] === 3) { const c = m.bcell[b], l = opens.get(c); if (l) l.push(b); else opens.set(c, [b]); }
  const beyond = (b: number, x: number, y: number, z: number) => (x - m.bx[3 * b]) * m.bn[3 * b] + (y - m.bx[3 * b + 1]) * m.bn[3 * b + 1] + (z - m.bx[3 * b + 2]) * m.bn[3 * b + 2] > 0;
  const outside = (x: number, y: number, z: number) => !!W && (x < W.lo[0] || x > W.hi[0] || y < W.lo[1] || y > W.hi[1] || z < W.lo[2] || z > W.hi[2]);
  /** The cell holding a point of the model's fluid, or −1. */
  const inFluid = (x: number, y: number, z: number) => {
    if (outside(x, y, z)) return -1;
    const c = fluidCell(m, x, y, z);
    if (c < 0) return -1;
    const l = opens.get(c);
    if (l) for (const b of l) if (beyond(b, x, y, z)) return -1;
    return c;
  };
  const o = [0, 0, 0, 0], drag = (c: number, x: number, y: number, z: number, v: readonly number[], u: number[]) => {
    at(f, c, x, y, z, o); u[0] = o[0]; u[1] = o[1]; u[2] = o[2];
    return tau / dragFactor(rho * Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) * d / mu);
  };
  /** The exact step of length h from (x, v) with the fluid velocity u and relaxation time tp into X, V. */
  const exact = (x: readonly number[], v: readonly number[], u: readonly number[], tp: number, h: number, X: number[], V: number[]) => {
    const e = Math.exp(-h / tp), s = tp * (1 - e);
    for (let k = 0; k < 3; k++) { const w = u[k] + g[k] * tp, r = v[k] - w; V[k] = w + r * e; X[k] = x[k] + w * h + r * s; }
  };
  const pts: number[] = [], ts: number[] = [], counts: number[] = [], fate: number[] = [], exit: number[] = [], time: number[] = [], bounces: number[] = [], end: number[] = [];
  let vmax = 0, lost = 0;
  const x = [0, 0, 0], v = [0, 0, 0], u = [0, 0, 0], um = [0, 0, 0], X = [0, 0, 0], V = [0, 0, 0], M = [0, 0, 0], VM = [0, 0, 0];
  for (let s = 0; s + 2 < seeds.length; s += 3) {
    x[0] = seeds[s]; x[1] = seeds[s + 1]; x[2] = seeds[s + 2];
    let c = inFluid(x[0], x[1], x[2]);
    if (c < 0) { lost++; continue; }
    at(f, c, x[0], x[1], x[2], o);
    if (opt.start === "rest") v[0] = v[1] = v[2] = 0; else { v[0] = o[0]; v[1] = o[1]; v[2] = o[2]; }
    let t = 0, n = 0, how = FATE_TIME, patch = -1, hits = 0;
    const push = () => { const sp = Math.hypot(v[0], v[1], v[2]); pts.push(x[0], x[1], x[2], sp); ts.push(t); n++; if (sp > vmax) vmax = sp; };
    push();
    while (n < maxS && t < maxT) {
      const cell = Math.min(m.cs[3 * c], m.cs[3 * c + 1], m.cs[3 * c + 2]);
      const tp0 = drag(c, x[0], x[1], x[2], v, u);
      const sp = Math.max(Math.hypot(v[0], v[1], v[2]), Math.hypot(u[0], u[1], u[2]), Math.hypot(g[0], g[1], g[2]) * tp0);
      if (!(sp > 1e-6 * vref)) { how = FATE_STILL; break; }
      const h = Math.min(cfl * cell / sp, maxT - t);
      exact(x, v, u, tp0, h, X, V);
      // again with the fluid at the middle of the step
      for (let k = 0; k < 3; k++) { M[k] = 0.5 * (x[k] + X[k]); VM[k] = 0.5 * (v[k] + V[k]); }
      const cm = inFluid(M[0], M[1], M[2]);
      if (cm >= 0) exact(x, v, um, drag(cm, M[0], M[1], M[2], VM, um), h, X, V);
      const cn = inFluid(X[0], X[1], X[2]);
      if (cn >= 0) { x[0] = X[0]; x[1] = X[1]; x[2] = X[2]; v[0] = V[0]; v[1] = V[1]; v[2] = V[2]; t += h; c = cn; push(); continue; }
      // it left the fluid during the step: find where, by halving the step
      let lo = 0, hi = 1;
      for (let i = 0; i < 30 && (hi - lo) * h * sp > 1e-4 * cell; i++) {
        const q = 0.5 * (lo + hi);
        if (inFluid(x[0] + q * (X[0] - x[0]), x[1] + q * (X[1] - x[1]), x[2] + q * (X[2] - x[2])) >= 0) lo = q; else hi = q;
      }
      const P = [x[0] + lo * (X[0] - x[0]), x[1] + lo * (X[1] - x[1]), x[2] + lo * (X[2] - x[2])], Q = [x[0] + hi * (X[0] - x[0]), x[1] + hi * (X[1] - x[1]), x[2] + hi * (X[2] - x[2])];
      const ca = Math.max(0, inFluid(P[0], P[1], P[2]) >= 0 ? inFluid(P[0], P[1], P[2]) : c);
      for (let k = 0; k < 3; k++) { v[k] = v[k] + lo * (V[k] - v[k]); x[k] = P[k]; }
      t += lo * h;
      // left through an opening, the box `within` or a box face that lets it out?
      if (outside(Q[0], Q[1], Q[2])) { how = FATE_OUT; break; }
      const l = opens.get(ca);
      let gone = -1;
      if (l) for (const b of l) if (beyond(b, Q[0], Q[1], Q[2])) { gone = m.bpatch[b]; break; }
      let nx = 0, ny = 0, nz = 0;
      if (gone < 0) {
        const bl = m.box, Qa = [Q[0], Q[1], Q[2]];
        for (let a = 0; a < 3 && gone < 0; a++) {
          const lo0 = bl.o[a], hi0 = bl.o[a] + bl.n[a] * bl.h[a];
          if (!m.two[a]) continue;
          if (Qa[a] < lo0) { if (exits(2 * a)) gone = 2 * a; else if (!nx && !ny && !nz) { if (a === 0) nx = -1; else if (a === 1) ny = -1; else nz = -1; } }
          else if (Qa[a] > hi0) { if (exits(2 * a + 1)) gone = 2 * a + 1; else if (!nx && !ny && !nz) { if (a === 0) nx = 1; else if (a === 1) ny = 1; else nz = 1; } }
        }
      }
      if (gone >= 0) { how = FATE_OUT; patch = gone; break; }
      // a wall: its normal out of the fluid
      if (!nx && !ny && !nz) {
        if (m.wallA[ca] > 0) { nx = m.wallN[3 * ca]; ny = m.wallN[3 * ca + 1]; nz = m.wallN[3 * ca + 2]; }
        else { const dx = Q[0] - P[0], dy = Q[1] - P[1], dz = Q[2] - P[2], dl = Math.hypot(dx, dy, dz) || 1; nx = dx / dl; ny = dy / dl; nz = dz / dl; }
      }
      hits++;
      const vn = v[0] * nx + v[1] * ny + v[2] * nz;
      if (spec.e === undefined || hits > maxB || !(vn > 0)) { how = FATE_WALL; push(); break; }
      const k1 = (1 + spec.e) * vn;
      v[0] -= k1 * nx; v[1] -= k1 * ny; v[2] -= k1 * nz;
      // a little off the wall, back in the fluid
      const back = 1e-3 * cell;
      if (inFluid(x[0] - back * nx, x[1] - back * ny, x[2] - back * nz) >= 0) { x[0] -= back * nx; x[1] -= back * ny; x[2] -= back * nz; }
      c = Math.max(0, inFluid(x[0], x[1], x[2]));
      if (inFluid(x[0], x[1], x[2]) < 0) { how = FATE_WALL; break; }
      push();
    }
    if (n >= maxS && how === FATE_TIME && t < maxT) how = FATE_TIME;
    counts.push(n); fate.push(how); exit.push(patch); time.push(t); bounces.push(hits); end.push(x[0], x[1], x[2]);
  }
  return {
    pts: Float32Array.from(pts), t: Float32Array.from(ts), counts: Int32Array.from(counts), fate: Uint8Array.from(fate), exit: Int16Array.from(exit),
    time: Float32Array.from(time), bounces: Int32Array.from(bounces), end: Float32Array.from(end), vmax, tau, stokes: tau * Math.max(f.top, 1e-12) / Math.max(len, 1e-12), lost,
  };
}

/** Where the particles went: per opening (patch 6 + i) how many left and their mean time, the walls, the box (a wind tunnel's faces or view), still moving. */
export interface ParticleTally {
  n: number;
  /** Per opening: count and mean time to it, s (NaN = none). */
  openings: { n: number; time: number }[];
  /** Left through a box face or out of the view (a wind tunnel), caught by a wall, still in the model when the time ran out or at rest. */
  away: number; wall: number; moving: number;
  /** Mean time of the paths that ended in the model, s (NaN = none). */
  wallTime: number;
}

export function particleTally(p: Pick<ParticlePaths, "fate" | "exit" | "time">, openings: number): ParticleTally {
  const op = Array.from({ length: openings }, () => ({ n: 0, time: 0 }));
  let away = 0, wall = 0, moving = 0, wt = 0;
  for (let i = 0; i < p.fate.length; i++) {
    const f = p.fate[i], e = p.exit[i];
    if (f === FATE_OUT && e >= 6 && e - 6 < openings) { op[e - 6].n++; op[e - 6].time += p.time[i]; }
    else if (f === FATE_OUT) away++;
    else if (f === FATE_WALL) { wall++; wt += p.time[i]; }
    else moving++;
  }
  return { n: p.fate.length, openings: op.map(o => ({ n: o.n, time: o.n ? o.time / o.n : NaN })), away, wall, moving, wallTime: wall ? wt / wall : NaN };
}
