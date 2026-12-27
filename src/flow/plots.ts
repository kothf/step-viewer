// Flow analysis (docs/FRS-flow.md, FL1, FR-FRES-010/011): what the plots of a solved study are made of. A cut plane
// is a grid of speeds and pressures sampled from the cells; a streamline is a path that follows the velocity from a
// seed point. Pure: the worker calls it on the solution it keeps, the tests on small cases.
import { cellAt, type FlowMesh } from "./mesh";
import { PointGrid } from "../thermal/nearest";
import { gradient, type PlotPre } from "./solve";
import { gradientFromLinks } from "./save";

/** The fields of a finished solve on their grid (SI units). */
export interface FlowSolution { mesh: FlowMesh; /** Turbulent viscosity and turbulence energy, when the flow is turbulent. */ mut?: Float64Array; k?: Float64Array; u: Float64Array; v: Float64Array; w: Float64Array; p: Float64Array; /** Viscosity, Pa·s, and the viscosity that gives each cut cell's wall its shear (turbulent flow): for the wall shear plot. */ mu?: number; muW?: Float64Array; /** Density, kg/m³: for y⁺. */ rho?: number; /** Per cell, the boundary layer at its wall under free transition (transition.ts `BL_…`: 0 turbulent, 1 laminar, 2 separated laminar, 3 where it turns). */ bl?: Uint8Array; /** Temperature per cell (heat in the flow). */ t?: Float64Array; /** Per cell, at its wall: heat into the fluid W/m² and the wall's temperature °C (NaN = none), and the inlet temperature: for films (FR-FCPL-001). */ wq?: Float64Array; wt?: Float64Array; t0?: number; /** The model was turned to solve it (a wind tunnel at an angle): solver point = c + r · (model point − c), r row-major 3 × 3, c in m. Every sample here takes and gives model axes. */ turn?: FlowTurn; /** Gradients and limits made by the desktop app (a grid it holds: no faces here). */ plots?: PlotPre; /** A run stepped in time: the flow at these times, s (Float32 per cell). */ frames?: { t: number[]; u: Float32Array[]; v: Float32Array[]; w: Float32Array[]; p: Float32Array[] } }

/** A turn from model axes into the solver's (a rotation about `c`). */
export interface FlowTurn { r: readonly number[]; c: readonly number[] }
/** A model point into the solver's axes, into o (o may be the input). */
export function turnIn(t: FlowTurn | undefined, x: number, y: number, z: number, o: number[]) {
  if (!t) { o[0] = x; o[1] = y; o[2] = z; return o; }
  const r = t.r, c = t.c, dx = x - c[0], dy = y - c[1], dz = z - c[2];
  o[0] = c[0] + r[0] * dx + r[1] * dy + r[2] * dz; o[1] = c[1] + r[3] * dx + r[4] * dy + r[5] * dz; o[2] = c[2] + r[6] * dx + r[7] * dy + r[8] * dz;
  return o;
}
/** A solver vector (point = false) or point back into model axes, in place at v[i..i+2]. */
export function turnOut(t: FlowTurn | undefined, v: { [k: number]: number }, i = 0, point = false) {
  if (!t) return;
  const r = t.r, c = t.c, x = v[i] - (point ? c[0] : 0), y = v[i + 1] - (point ? c[1] : 0), z = v[i + 2] - (point ? c[2] : 0);
  v[i] = (point ? c[0] : 0) + r[0] * x + r[3] * y + r[6] * z; v[i + 1] = (point ? c[1] : 0) + r[1] * x + r[4] * y + r[7] * z; v[i + 2] = (point ? c[2] : 0) + r[2] * x + r[5] * y + r[8] * z;
}
/** The fluid's box in model axes (the box of the solver's box turned back). */
export function modelBox(f: FlowField): { lo: [number, number, number]; hi: [number, number, number] } {
  if (!f.turn) return f.box;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity], q = [0, 0, 0];
  for (let k = 0; k < 8; k++) {
    q[0] = k & 1 ? f.box.hi[0] : f.box.lo[0]; q[1] = k & 2 ? f.box.hi[1] : f.box.lo[1]; q[2] = k & 4 ? f.box.hi[2] : f.box.lo[2];
    turnOut(f.turn, q, 0, true);
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], q[a]); hi[a] = Math.max(hi[a], q[a]); }
  }
  return { lo, hi };
}

/** A solution with the cell gradients its samples use. */
type Nums = Float64Array | Float32Array;
export interface FlowField extends FlowSolution { g: [Nums, Nums, Nums, Nums]; /** Lowest and highest of each field over a cell and its neighbours (8 per cell): a sample never leaves them. */ lim: Nums; top: number; pmin: number; pmax: number; /** With temperatures: their gradient and range. */ gt?: Nums; tmin?: number; tmax?: number; box: { lo: [number, number, number]; hi: [number, number, number] } }

/** Blue, cyan, green, yellow, red (the colour scale of the other analyses). */
export const FLOW_RAMP: readonly (readonly [number, number, number])[] = [[0.11, 0.3, 0.85], [0.1, 0.75, 0.85], [0.25, 0.75, 0.3], [0.95, 0.85, 0.2], [0.88, 0.2, 0.15]];
/** Writes the colour of x (0..1) into out[o..o+2]. */
export function rampColor(x: number, out: Float32Array | Uint8ClampedArray | number[], o = 0, scale = 1) {
  const s = Math.min(1, Math.max(0, Number.isFinite(x) ? x : 0)) * (FLOW_RAMP.length - 1), i = Math.min(FLOW_RAMP.length - 2, Math.floor(s)), f = s - i;
  for (let k = 0; k < 3; k++) out[o + k] = (FLOW_RAMP[i][k] + (FLOW_RAMP[i + 1][k] - FLOW_RAMP[i][k]) * f) * scale;
}

/** Gradients, the highest speed and the pressure range (cells at least a quarter full) and the box of the fluid cells. */
export function fieldOf(s: FlowSolution): FlowField {
  const m = s.mesh, pre = s.plots, faces = m.nf === 0 || m.fo.length > 0;
  // a grid the desktop app holds has no faces here: its gradients come with the result, else (frames of a run in
  // time) the cells are drawn flat
  let g: FlowField["g"];
  if (pre) g = pre.g;
  else {
    const G = [0, 1, 2, 3].map(() => new Float64Array(3 * m.nc));
    // a flow read back from the model's file has no faces either, but its cells' neighbours
    if (!faces && m.adj.length) [s.u, s.v, s.w, s.p].forEach((a, k) => gradientFromLinks(m, a, k < 3, G[k]));
    if (faces) { gradient(m, s.u, null, 0, G[0]); gradient(m, s.v, null, 0, G[1]); gradient(m, s.w, null, 0, G[2]); gradient(m, s.p, null, undefined, G[3]); }
    g = G as FlowField["g"];
  }
  let top = 0, pmin = Infinity, pmax = -Infinity;
  const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let c = 0; c < m.nc; c++) {
    if (m.share[c] >= 0.25) { top = Math.max(top, Math.hypot(s.u[c], s.v[c], s.w[c])); pmin = Math.min(pmin, s.p[c]); pmax = Math.max(pmax, s.p[c]); }
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], m.cx[3 * c + a] - m.cs[3 * c + a] / 2); hi[a] = Math.max(hi[a], m.cx[3 * c + a] + m.cs[3 * c + a] / 2); }
  }
  if (!(pmin <= pmax)) pmin = pmax = 0;
  const lim = pre ? pre.lim : new Float64Array(8 * m.nc), F = [s.u, s.v, s.w, s.p];
  if (!pre) for (let c = 0; c < m.nc; c++) for (let k = 0; k < 4; k++) {
    let a = F[k][c], b = a;
    for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) { const v = F[k][m.adj[q]]; if (v < a) a = v; if (v > b) b = v; }
    // velocities fall to zero at a wall in the cell
    if (k < 3 && m.wallA[c] > 0) { if (a > 0) a = 0; if (b < 0) b = 0; }
    lim[8 * c + 2 * k] = a; lim[8 * c + 2 * k + 1] = b;
  }
  if (!s.t) return { ...s, g, lim, top, pmin, pmax, box: { lo, hi } };
  let gt: Nums | undefined = pre?.gt;
  if (!gt) { const G = new Float64Array(3 * m.nc); if (faces) gradient(m, s.t, null, undefined, G); gt = G; }
  let tmin = Infinity, tmax = -Infinity;
  for (let c = 0; c < m.nc; c++) if (m.share[c] >= 0.25) { tmin = Math.min(tmin, s.t[c]); tmax = Math.max(tmax, s.t[c]); }
  if (!(tmin <= tmax)) tmin = tmax = 0;
  return { ...s, g, lim, top, pmin, pmax, gt, tmin, tmax, box: { lo, hi } };
}

/** The fluid cell at a point; −1 in a solid, also in the solid part of a cell the wall cuts. */
export function fluidCell(m: FlowMesh, x: number, y: number, z: number): number {
  const c = cellAt(m, x, y, z);
  if (c < 0 || !(m.wallA[c] > 0)) return c;
  const d = (x - m.cx[3 * c]) * m.wallN[3 * c] + (y - m.cx[3 * c + 1]) * m.wallN[3 * c + 1] + (z - m.cx[3 * c + 2]) * m.wallN[3 * c + 2];
  return d > m.wallD[c] ? -1 : c;
}

const out4 = [0, 0, 0, 0];
/** Velocity and pressure at a point of cell c into `o`: the cell's values carried by its gradients, kept between the values of the cell and its neighbours. */
/** Temperature at a point of cell c: the cell's value carried by its gradient, kept between the values of the cell and its neighbours. */
function tempAt(f: FlowField, c: number, x: number, y: number, z: number) {
  const m = f.mesh, T = f.t!, g = f.gt!;
  let a = T[c], b = a;
  for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) { const v = T[m.adj[q]]; if (v < a) a = v; if (v > b) b = v; }
  const v = T[c] + g[3 * c] * (x - m.cx[3 * c]) + g[3 * c + 1] * (y - m.cx[3 * c + 1]) + g[3 * c + 2] * (z - m.cx[3 * c + 2]);
  return v < a ? a : v > b ? b : v;
}
export function at(f: FlowField, c: number, x: number, y: number, z: number, o: number[] = out4) {
  const m = f.mesh, dx = x - m.cx[3 * c], dy = y - m.cx[3 * c + 1], dz = z - m.cx[3 * c + 2];
  const F = [f.u, f.v, f.w, f.p];
  for (let k = 0; k < 4; k++) {
    const g = f.g[k], v = F[k][c] + g[3 * c] * dx + g[3 * c + 1] * dy + g[3 * c + 2] * dz, a = f.lim[8 * c + 2 * k], b = f.lim[8 * c + 2 * k + 1];
    o[k] = v < a ? a : v > b ? b : v;
  }
  return o;
}

export interface PlaneSlice {
  /** The plane is square to this axis at `at` (m); the grid runs along the two other axes `a` and `b`. */
  axis: number; at: number; a: number; b: number;
  /** Lower corner and upper corner along a and b (m), points along each. */
  lo: [number, number]; hi: [number, number]; na: number; nb: number;
  /** Speed (m/s) and gauge pressure (Pa) per point, row by row along b; NaN where there is no fluid. */
  speed: Float32Array; p: Float32Array;
  /** Temperature per point (heat in the flow), with its range. */
  t?: Float32Array; tmin?: number; tmax?: number;
  /** Velocity along a and b per point (arrows). */
  va: Float32Array; vb: Float32Array;
  /** Ranges over the points in the fluid; `n` = how many. */
  vmax: number; pmin: number; pmax: number; n: number;
}

/** Samples the solution on a plane square to an axis; `n` = points along the longer side; `win` = only this stretch along the two other axes (a wind tunnel is far larger than what is worth seeing). */
export function planeSlice(f: FlowField, axis: number, at0: number, n = 160, win?: { lo: readonly number[]; hi: readonly number[] }): PlaneSlice {
  const fb = modelBox(f), a = (axis + 1) % 3, b = (axis + 2) % 3, lo = [...fb.lo], hi = [...fb.hi], T = f.turn, Q = [0, 0, 0];
  if (win) { lo[a] = Math.max(lo[a], win.lo[0]); hi[a] = Math.min(hi[a], win.hi[0]); lo[b] = Math.max(lo[b], win.lo[1]); hi[b] = Math.min(hi[b], win.hi[1]); if (!(hi[a] > lo[a])) { lo[a] = fb.lo[a]; hi[a] = fb.hi[a]; } if (!(hi[b] > lo[b])) { lo[b] = fb.lo[b]; hi[b] = fb.hi[b]; } }
  const la = hi[a] - lo[a], lb = hi[b] - lo[b], step = Math.max(la, lb) / Math.max(2, n - 1);
  const na = Math.max(2, Math.round(la / step) + 1), nb = Math.max(2, Math.round(lb / step) + 1);
  const speed = new Float32Array(na * nb), p = new Float32Array(na * nb), va = new Float32Array(na * nb), vb = new Float32Array(na * nb);
  const P = [0, 0, 0];
  const tt = f.t ? new Float32Array(na * nb) : undefined;
  let vmax = 0, pmin = Infinity, pmax = -Infinity, cnt = 0, tmin = Infinity, tmax = -Infinity;
  P[axis] = at0;
  for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) {
    const k = j * na + i;
    P[a] = lo[a] + la * i / (na - 1); P[b] = lo[b] + lb * j / (nb - 1);
    turnIn(T, P[0], P[1], P[2], Q);
    const c = fluidCell(f.mesh, Q[0], Q[1], Q[2]);
    if (c < 0) { speed[k] = p[k] = va[k] = vb[k] = NaN; if (tt) tt[k] = NaN; continue; }
    if (tt) { tt[k] = tempAt(f, c, Q[0], Q[1], Q[2]); tmin = Math.min(tmin, tt[k]); tmax = Math.max(tmax, tt[k]); }
    const o = at(f, c, Q[0], Q[1], Q[2]);
    turnOut(T, o);
    speed[k] = Math.hypot(o[0], o[1], o[2]); p[k] = o[3]; va[k] = o[a]; vb[k] = o[b];
    vmax = Math.max(vmax, speed[k]); pmin = Math.min(pmin, p[k]); pmax = Math.max(pmax, p[k]); cnt++;
  }
  if (!cnt) pmin = pmax = 0;
  return { axis, at: at0, a, b, lo: [lo[a], lo[b]], hi: [hi[a], hi[b]], na, nb, speed, p, va, vb, vmax, pmin, pmax, n: cnt, ...(tt ? { t: tt, tmin: cnt ? tmin : 0, tmax: cnt ? tmax : 0 } : {}) };
}

/**
 * Seed points on a round or outlined opening: `count` points spread evenly over the disc of radius 0.92 r about
 * `o` (sunflower pattern), moved `inset` into the model (against the normal `n`, which points out). Any units.
 */
export function lidSeeds(o: readonly number[], n: readonly number[], r: number, count: number, inset: number, within?: (x: number, y: number, z: number) => boolean): number[] {
  const u = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], d = u[0] * n[0] + u[1] * n[1] + u[2] * n[2];
  for (let k = 0; k < 3; k++) u[k] -= d * n[k];
  const ul = Math.hypot(u[0], u[1], u[2]);
  for (let k = 0; k < 3; k++) u[k] /= ul;
  const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  const out: number[] = [], golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const rr = 0.92 * r * Math.sqrt((i + 0.5) / count), th = i * golden, ca = rr * Math.cos(th), sa = rr * Math.sin(th);
    const x = o[0] + ca * u[0] + sa * v[0], y = o[1] + ca * u[1] + sa * v[1], z = o[2] + ca * u[2] + sa * v[2];
    if (within && !within(x, y, z)) continue;
    out.push(x - inset * n[0], y - inset * n[1], z - inset * n[2]);
  }
  return out;
}

export interface Streamlines {
  /** Points of all lines one after another: x, y, z (m) and speed (m/s). */
  pts: Float32Array;
  /** Points per line. */
  counts: Int32Array;
  vmax: number;
}

/**
 * Follows the velocity from each seed (3 numbers per seed, m) with midpoint steps of `cfl` of the local cell,
 * until the path leaves the fluid (or the box `within`), stalls, or has `maxSteps` points. A seed outside the fluid gives no line.
 */
export function streamlines(f: FlowField, seeds: ArrayLike<number>, opt: { cfl?: number; maxSteps?: number; back?: boolean; within?: { lo: readonly number[]; hi: readonly number[] } } = {}): Streamlines {
  // the lines are followed in the solver's axes; seeds, the box `within` and the points given back are in model axes
  const T = f.turn, Q = [0, 0, 0], W = opt.within, out = (x: number, y: number, z: number) => {
    if (!W) return false;
    Q[0] = x; Q[1] = y; Q[2] = z; turnOut(T, Q, 0, true);
    return Q[0] < W.lo[0] || Q[0] > W.hi[0] || Q[1] < W.lo[1] || Q[1] > W.hi[1] || Q[2] < W.lo[2] || Q[2] > W.hi[2];
  };
  const m = f.mesh, cfl = opt.cfl ?? 0.35, max = opt.maxSteps ?? 3000, dir = opt.back ? -1 : 1, slow = 1e-4 * f.top;
  const pts: number[] = [], counts: number[] = [], o = [0, 0, 0, 0];
  let vmax = 0;
  for (let s = 0; s + 2 < seeds.length; s += 3) {
    turnIn(T, seeds[s], seeds[s + 1], seeds[s + 2], Q);
    let x = Q[0], y = Q[1], z = Q[2], c = fluidCell(m, x, y, z), n = 0;
    const start = pts.length;
    while (c >= 0 && n < max) {
      at(f, c, x, y, z, o);
      const sp = Math.hypot(o[0], o[1], o[2]);
      pts.push(x, y, z, sp); n++;
      vmax = Math.max(vmax, sp);
      if (!(sp > slow)) break;
      const h = cfl * Math.min(m.cs[3 * c], m.cs[3 * c + 1], m.cs[3 * c + 2]), k = dir * h / sp;
      const mx = x + 0.5 * k * o[0], my = y + 0.5 * k * o[1], mz = z + 0.5 * k * o[2], cm = fluidCell(m, mx, my, mz);
      if (cm >= 0) {
        at(f, cm, mx, my, mz, o);
        const sm = Math.hypot(o[0], o[1], o[2]);
        if (sm > slow) { const km = dir * h / sm; x += km * o[0]; y += km * o[1]; z += km * o[2]; }
        else { x = mx; y = my; z = mz; }
      } else { x += k * o[0]; y += k * o[1]; z += k * o[2]; }
      c = out(x, y, z) ? -1 : fluidCell(m, x, y, z);
    }
    if (n >= 2) counts.push(n); else pts.length = start;
  }
  if (T) for (let i = 0; i < pts.length; i += 4) turnOut(T, pts, i, true);
  return { pts: Float32Array.from(pts), counts: Int32Array.from(counts), vmax };
}

/** Pressure and wall shear on a model's surface (FR-FRES-012). */
export interface SurfaceValues { /** Pa per point; NaN where no fluid lies off the point. */ p: Float32Array; /** Wall shear stress, Pa. */ tau: Float32Array; pmin: number; pmax: number; tmax: number; /** y⁺ of the wall cell at each point (its distance from the wall in wall units), and the highest. */ yp: Float32Array; /** Laminar share of the boundary layer at each point, 0 to 1 (free transition; absent otherwise). */ bl?: Float32Array; ypmax: number; /** Points that got a value. */ n: number }

/**
 * Samples the wall pressure and the wall shear at points of the model's surface (`pos`, metres; `nrm` = unit normals
 * out of the solid). Each point is moved a little into the fluid along its normal until it lies in a fluid cell; the
 * pressure is that cell's carried back to the point, the shear the viscosity times the cell's velocity along the wall
 * over its distance from the wall. With `mirror`, a point below the fluid's box (the half a symmetry plane left out)
 * reads its mirror image; without it (internal flow, loads on the part) such a point gets no value.
 */
export function surfaceValues(f: FlowField, pos: ArrayLike<number>, nrm: ArrayLike<number>, mirror = true): SurfaceValues {
  const m = f.mesh, n = Math.floor(pos.length / 3), p = new Float32Array(n).fill(NaN), tau = new Float32Array(n).fill(NaN), yp = new Float32Array(n).fill(NaN), mu = f.mu ?? 0, rho = f.rho ?? 0, bl = f.bl ? new Float32Array(n).fill(NaN) : undefined, lamAt = (j: number) => (f.bl![j] === 1 || f.bl![j] === 2 ? 1 : 0);
  let hmin = Infinity;
  for (let i = 0; i < 3 * m.nc; i++) if (m.cs[i] < hmin) hmin = m.cs[i];
  const steps = [0.05, 0.35, 0.8, 1.5, 2.5, 4], x = [0, 0, 0], nn = [0, 0, 0], o = [0, 0, 0, 0];
  // per cut cell, made when first asked: its wall's point, the pressure there and the shear
  const done = new Uint8Array(m.nc), wx = new Float64Array(3 * m.nc), wp = new Float64Array(m.nc), wt = new Float64Array(m.nc), wy = new Float64Array(m.nc), g = f.g[3];
  const ensure = (j: number) => {
    if (done[j]) return;
    done[j] = 1;
    const d = m.wallD[j], a = m.wallN[3 * j], b = m.wallN[3 * j + 1], e = m.wallN[3 * j + 2];
    wx[3 * j] = m.cx[3 * j] + d * a; wx[3 * j + 1] = m.cx[3 * j + 1] + d * b; wx[3 * j + 2] = m.cx[3 * j + 2] + d * e;
    const v = f.p[j] + d * (g[3 * j] * a + g[3 * j + 1] * b + g[3 * j + 2] * e), lo = f.lim[8 * j + 6], hi = f.lim[8 * j + 7], w = hi - lo;
    // the wall may lie a little beyond the neighbours' values (a stagnation point): half their spread more is let through
    wp[j] = Math.min(hi + 0.5 * w, Math.max(lo - 0.5 * w, v));
    const un = f.u[j] * a + f.v[j] * b + f.w[j] * e;
    wt[j] = (f.muW ? f.muW[j] : mu) * Math.hypot(f.u[j] - un * a, f.v[j] - un * b, f.w[j] - un * e) / d;
    wy[j] = mu > 0 ? Math.sqrt(wt[j] * rho) * d / mu : 0;
  };
  let pmin = Infinity, pmax = -Infinity, tmax = 0, ypmax = 0, got = 0;
  for (let i = 0; i < n; i++) {
    turnIn(f.turn, pos[3 * i], pos[3 * i + 1], pos[3 * i + 2], x);
    nn[0] = nrm[3 * i]; nn[1] = nrm[3 * i + 1]; nn[2] = nrm[3 * i + 2];
    if (f.turn) { const r = f.turn.r, a0 = nn[0], a1 = nn[1], a2 = nn[2]; nn[0] = r[0] * a0 + r[1] * a1 + r[2] * a2; nn[1] = r[3] * a0 + r[4] * a1 + r[5] * a2; nn[2] = r[6] * a0 + r[7] * a1 + r[8] * a2; }
    for (let a = 0; a < 3; a++) {
      if (mirror && x[a] < f.box.lo[a] - 1e-9) { x[a] = 2 * f.box.lo[a] - x[a]; nn[a] = -nn[a]; }
    }
    let c = -1;
    // the cell the point lies in, wall or not: a cell over an edge of the model has one flat wall, and a point of the surface may lie behind it
    for (const k of steps) { c = cellAt(m, x[0] + k * hmin * nn[0], x[1] + k * hmin * nn[1], x[2] + k * hmin * nn[2]); if (c >= 0) break; }
    if (c < 0) continue;
    // a load on the part: the fluid must lie in front of the face (an end face beside an opening shares a cut cell with the bore)
    if (!mirror && (m.fluidC[3 * c] - x[0]) * nn[0] + (m.fluidC[3 * c + 1] - x[1]) * nn[1] + (m.fluidC[3 * c + 2] - x[2]) * nn[2] <= 0) continue;
    let pv: number, t: number, y: number;
    if (m.wallA[c] > 0) {
      // a cell with a wall: its wall's values blended with the neighbouring walls' by distance, so the colours do not step from cell to cell
      let sw = 0, sp = 0, st = 0, sy = 0, sb = 0;
      const add = (j: number) => {
        if (!(m.wallA[j] > 0)) return;
        ensure(j);
        const dx = wx[3 * j] - x[0], dy = wx[3 * j + 1] - x[1], dz = wx[3 * j + 2] - x[2], e = 0.35 * m.cs[3 * j], wgt = 1 / (dx * dx + dy * dy + dz * dz + e * e);
        sw += wgt; sp += wgt * wp[j]; st += wgt * wt[j]; sy += wgt * wy[j]; if (bl) sb += wgt * lamAt(j);
      };
      add(c);
      for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) add(m.adj[q]);
      pv = sp / sw; t = st / sw; y = sy / sw; if (bl) bl[i] = sb / sw;
    } else {
      at(f, c, x[0], x[1], x[2], o);
      pv = o[3];
      const d = Math.max(0.25 * Math.min(m.cs[3 * c], m.cs[3 * c + 1], m.cs[3 * c + 2]), (m.cx[3 * c] - x[0]) * nn[0] + (m.cx[3 * c + 1] - x[1]) * nn[1] + (m.cx[3 * c + 2] - x[2]) * nn[2]);
      const un = f.u[c] * nn[0] + f.v[c] * nn[1] + f.w[c] * nn[2];
      t = mu * Math.hypot(f.u[c] - un * nn[0], f.v[c] - un * nn[1], f.w[c] - un * nn[2]) / d;
      y = mu > 0 ? Math.sqrt(t * rho) * d / mu : 0;
    }
    p[i] = pv; o[3] = pv;
    tau[i] = t; yp[i] = y; got++;
    if (y > ypmax) ypmax = y;
    if (o[3] < pmin) pmin = o[3];
    if (o[3] > pmax) pmax = o[3];
    if (t > tmax) tmax = t;
  }
  if (!(pmin <= pmax)) pmin = pmax = 0;
  return { p, tau, yp, ...(bl ? { bl } : {}), pmin, pmax, tmax, ypmax, n: got };
}

/** Film coefficients and air temperatures at points of a model's surface (`filmValues`). */
export interface FilmValues { /** W/(m²·K), NaN where no heated wall is near. */ h: Float32Array; /** The air temperature the coefficient goes with, °C. */ t: Float32Array; n: number }

/** How far into the flow the air temperature of a film is read, in cells of the wall cell's smallest size. */
const FILM_PROBE = 2.5;
/** The wall-to-air difference is at least this share of the wall's difference from the inlet (a wall the air beside is as warm as gives no coefficient). */
const FILM_MIN_DT = 0.2;

/**
 * FR-FCPL-001: what the flow did to the walls, as a film a thermal study can use. Each wall cell's heat into the fluid
 * q and wall temperature Tw give an air temperature Ta (the fluid FILM_PROBE cells off the wall) and h = q / (Tw − Ta),
 * so the thermal study takes the same heat where its wall is as warm as the flow's and more or less as it is warmer or
 * cooler; points take the walls near them blended by distance, as the surface plots do. Units SI, temperatures °C.
 */
export function filmValues(f: FlowField, pos: ArrayLike<number>, nrm: ArrayLike<number>, area?: ArrayLike<number>, tw?: ArrayLike<number>): FilmValues {
  const m = f.mesh, n = Math.floor(pos.length / 3), H = new Float32Array(n).fill(NaN), TA = new Float32Array(n).fill(NaN);
  const T = f.t, wq = f.wq, wtt = f.wt;
  if (!T || !wq || !wtt) return { h: H, t: TA, n: 0 };
  const t0 = f.t0 ?? 0;
  let hmin = Infinity;
  for (let i = 0; i < 3 * m.nc; i++) if (m.cs[i] < hmin) hmin = m.cs[i];
  const steps = [0.05, 0.35, 0.8, 1.5, 2.5, 4], x = [0, 0, 0], nn = [0, 0, 0];
  const done = new Uint8Array(m.nc), wx = new Float64Array(3 * m.nc), fh = new Float64Array(m.nc), fa = new Float64Array(m.nc);
  const ensure = (j: number) => {
    if (done[j]) return;
    done[j] = 1;
    const d = m.wallD[j], a = m.wallN[3 * j], b = m.wallN[3 * j + 1], e = m.wallN[3 * j + 2];
    wx[3 * j] = m.cx[3 * j] + d * a; wx[3 * j + 1] = m.cx[3 * j + 1] + d * b; wx[3 * j + 2] = m.cx[3 * j + 2] + d * e;
    const q = wq[j], tw = wtt[j];
    if (!(q === q) || !(tw === tw)) { fh[j] = NaN; return; }
    // the air: the cell FILM_PROBE cells off the wall (wallN points into the solid)
    const off = FILM_PROBE * Math.min(m.cs[3 * j], m.cs[3 * j + 1], m.cs[3 * j + 2]);
    const k = fluidCell(m, wx[3 * j] - off * a, wx[3 * j + 1] - off * b, wx[3 * j + 2] - off * e);
    const ta = k >= 0 ? T[k] : T[j];
    let dt = tw - ta;
    const d0 = tw - t0;
    // a wall the air warms (a closed case's wall: cooler than the air beside it, heat out of the fluid) keeps its own
    // difference; only a difference that says the other way round from the heat falls back to the start's
    if (Math.abs(d0) > 1e-9 && ((dt * d0 <= 0 && dt * q <= 0) || Math.abs(dt) < FILM_MIN_DT * Math.abs(d0))) dt = FILM_MIN_DT * d0;
    if (!(Math.abs(dt) > 1e-9)) { fh[j] = NaN; return; }
    fh[j] = Math.max(0, q / dt); fa[j] = tw - dt;
  };
  let got = 0;
  // with areas: the cells each point leans on and how much (keepCellHeat)
  const at = area ? new Int32Array(n + 1) : null, lc: number[] = [], lw: number[] = [];
  for (let i = 0; i < n; i++) {
    if (at) at[i] = lc.length;
    for (let a = 0; a < 3; a++) {
      x[a] = pos[3 * i + a]; nn[a] = nrm[3 * i + a];
      if (x[a] < f.box.lo[a] - 1e-9) { x[a] = 2 * f.box.lo[a] - x[a]; nn[a] = -nn[a]; }
    }
    let c = -1;
    for (const k of steps) { c = cellAt(m, x[0] + k * hmin * nn[0], x[1] + k * hmin * nn[1], x[2] + k * hmin * nn[2]); if (c >= 0) break; }
    if (c < 0) continue;
    let sw = 0, sh = 0, sa = 0;
    const add = (j: number) => {
      if (!(m.wallA[j] > 0)) return;
      ensure(j);
      if (!(fh[j] === fh[j])) return;
      const dx = wx[3 * j] - x[0], dy = wx[3 * j + 1] - x[1], dz = wx[3 * j + 2] - x[2], e = 0.35 * m.cs[3 * j], w = 1 / (dx * dx + dy * dy + dz * dz + e * e);
      sw += w; sh += w * fh[j]; sa += w * fa[j];
      if (at) { lc.push(j); lw.push(w); }
    };
    add(c);
    for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) add(m.adj[q]);
    if (!(sw > 0)) continue;
    H[i] = sh / sw; TA[i] = sa / sw; got++;
  }
  if (at) at[n] = lc.length;
  if (area) {
    // every heated wall cell counts, also those no point stepped near
    for (let c = 0; c < m.nc; c++) if (m.wallA[c] > 0) ensure(c);
    keepCellHeat(m, H, TA, area, tw, pos, { wx, fh, fa, wt: wtt, done }, { at: at!, c: Int32Array.from(lc), w: Float64Array.from(lw) });
  }
  return { h: H, t: TA, n: got };
}

/** The share of a wall cell's area a film may stretch over at most, or shrink to at least (a model face the grid barely sees). */
const FILM_SHARE_MAX = 20, FILM_SHARE_MIN = 0.05;
/**
 * Films that keep the flow's heat. Each point stands for an area and leans on the wall cells near it with its blending
 * weights; a cell's film is scaled so the model area leaning on it takes the heat the cell gives the fluid: by its area on
 * the grid over that model area, or, with the thermal study's wall temperature at each point (`tw`), by its area × its
 * Tw − Ta over Σ area × (Tw − Ta) of the points. Fins in gaps the cells do not resolve (the grid sees their envelope,
 * at the tips' temperature) take the envelope's heat spread over their whole area and their hotter roots, not the
 * envelope's film on every fin face (that read a finned heatsink at twice the flow's heat). A heated cell no point leans
 * on hands its heat to the cell its nearest point leans on most.
 */
function keepCellHeat(m: FlowMesh, H: Float32Array, TA: Float32Array, area: ArrayLike<number>, tw: ArrayLike<number> | undefined, pos: ArrayLike<number>, c0: { wx: Float64Array; fh: Float64Array; fa: Float64Array; wt: Float64Array; done: Uint8Array }, lean: { at: Int32Array; c: Int32Array; w: Float64Array }) {
  const { wx, fh, fa, wt, done } = c0, n = H.length;
  const byArea = new Float64Array(m.nc), byHeat = new Float64Array(m.nc), top = new Int32Array(n).fill(-1);
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    if (!(H[i] === H[i]) || !(area[i] > 0)) continue;
    let W = 0, best = 0;
    for (let q = lean.at[i]; q < lean.at[i + 1]; q++) { W += lean.w[q]; if (lean.w[q] > best) { best = lean.w[q]; top[i] = lean.c[q]; } }
    const d = tw && tw[i] === tw[i] ? tw[i] - TA[i] : NaN;
    for (let q = lean.at[i]; q < lean.at[i + 1]; q++) {
      const s = area[i] * lean.w[q] / W;
      byArea[lean.c[q]] += s; byHeat[lean.c[q]] += s * d;
    }
    ids.push(i);
  }
  if (!ids.length) return;
  // what each cell must hand out: its area, and its area × its own Tw − Ta (orphans' added in heat-equal amounts)
  const wallA = new Float64Array(m.nc), wallH = new Float64Array(m.nc);
  let grid: PointGrid | null = null;
  for (let c = 0; c < m.nc; c++) {
    if (!done[c] || !(m.wallA[c] > 0) || !(fh[c] === fh[c])) continue;
    const dt = wt[c] - fa[c];
    if (byArea[c] > 0) { wallA[c] += m.wallA[c]; wallH[c] += m.wallA[c] * dt; continue; }
    if (!(fh[c] > 0)) continue;
    if (!grid) {
      let mean = 0;
      for (const i of ids) mean += Math.sqrt(area[i]);
      grid = new PointGrid(Float64Array.from(pos, v => v * 1e3), Uint32Array.from(ids), Math.max(0.5, 2e3 * mean / ids.length));
    }
    const k = grid.nearest(wx[3 * c] * 1e3, wx[3 * c + 1] * 1e3, wx[3 * c + 2] * 1e3), j = k >= 0 ? top[k] : -1;
    if (j >= 0 && fh[j] > 0) { wallA[j] += m.wallA[c] * fh[c] / fh[j]; wallH[j] += m.wallA[c] * dt * fh[c] / fh[j]; }
  }
  const share = (c: number) => {
    if (!(byArea[c] > 0)) return 1;
    const h = wallH[c], b = byHeat[c];
    // by heat where the point temperatures say the same way round as the cell's and are not far off it; where they say
    // the other way round no film can carry the cell's heat, so the least one (it would only add heat the cell does not
    // give); with no temperatures, or the points' about level with the air, by area
    if (h * b < 0) return FILM_SHARE_MIN;
    const f = h * b > 0 && Math.abs(b) >= 0.1 * Math.abs(h) * byArea[c] / Math.max(wallA[c], 1e-30) ? h / b : wallA[c] / byArea[c];
    return Math.min(FILM_SHARE_MAX, Math.max(FILM_SHARE_MIN, f));
  };
  const f = new Float64Array(m.nc).fill(NaN);
  const films = () => {
    for (const i of ids) {
      let W = 0, s = 0;
      for (let q = lean.at[i]; q < lean.at[i + 1]; q++) {
        const c = lean.c[q];
        if (!(f[c] === f[c])) f[c] = share(c);
        W += lean.w[q]; s += lean.w[q] * fh[c] * f[c];
      }
      H[i] = s / W;
    }
  };
  films();
}
