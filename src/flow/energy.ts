// Flow analysis (FL3): heat in the flow. The temperature of the fluid is carried by the mass fluxes of the flow
// solve and spread by conduction (the fluid's own, plus the turbulent part by a turbulent Prandtl number); with a
// thermal expansion coefficient and gravity the warm fluid rises (Boussinesq). Units SI: K or °C alike (only
// differences count), W, J/(kg·K), W/(m·K).
import type { FlowMesh } from "./mesh";

/** What a patch of the grid's boundary does to heat. Absent = nothing crosses by conduction (an inlet brings the start temperature). */
export type HeatBc =
  | { kind: "temp"; T: number } // a wall held at a temperature, or the temperature of what an inlet brings
  | { kind: "flux"; q: number } // W/m² into the fluid through a wall
  | { kind: "open" }; // an opening the fluid leaves through: it carries its own temperature out

export interface FlowHeat {
  /** Specific heat J/(kg·K) and conductivity W/(m·K) of the fluid. */
  cp: number; k: number;
  /** Turbulent Prandtl number (0.85). */
  prt?: number;
  /** Temperature the fluid starts at, that comes in where none is given, and that buoyancy is measured from. */
  t0: number;
  /** Thermal expansion 1/K and gravity m/s²: both given = buoyancy. */
  beta?: number; g?: readonly [number, number, number];
  /** One per patch, as `FlowProblem.bc`. */
  bc?: readonly (HeatBc | undefined)[];
  /** Walls inside cells, per cell: a temperature the wall is held at (NaN = none) and a heat flux into the fluid, W/m². */
  wallT?: Float64Array; wallQ?: Float64Array;
  /** Under-relaxation of the temperature (1) and Gauss-Seidel sweeps per iteration (4). */
  alpha?: number; sweeps?: number;
}

export interface HeatResult {
  T: Float64Array;
  /** Heat into the fluid, W: through each patch (conduction, and what the flow brings measured from `t0`), through the walls inside cells. */
  patch: Float64Array; walls: number;
  /** Per cell, at the wall inside it: the heat into the fluid, W/m², and the wall's temperature (NaN = no wall or no heat
   * there). What a film coefficient taken from the flow is made of (FR-FCPL-001). */
  wq: Float64Array; wt: Float64Array;
}

/** Cells less full than this take what flows in at its upwind value: second-order face values there sent temperatures past the wall's. */
/** Second-order convection of heat only between whole cells: in cut cells its correction took the fluid past the wall's temperature (a tube at 60 °C read 61.9). */
const WHOLE = 0.999;

type Grad = (phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, out: Float64Array) => void;

/** The temperature equation of one flow solve: `step` once per outer iteration, after the fluxes are made. */
export class Energy {
  readonly T: Float64Array;
  private gT: Float64Array; private fix: Float64Array;
  private aP: Float64Array; private aN: Float64Array; private b: Float64Array;
  private prt: number; private ref = 0;
  /** Time stepping (FL4): 1 / Δt, the first step, the last two steps' temperatures. */
  time: TimeLevels | null = null;

  constructor(private m: FlowMesh, private h: FlowHeat, private rho: number, private mu: number, private kind: Uint8Array,
    alloc: (n: number) => Float64Array, private grad: Grad) {
    const { nc, nb } = m;
    this.T = alloc(nc).fill(h.t0); this.gT = alloc(3 * nc);
    this.aP = new Float64Array(nc); this.aN = new Float64Array(m.ptr[nc]); this.b = new Float64Array(nc);
    this.prt = h.prt ?? 0.85;
    this.fix = new Float64Array(nb).fill(NaN);
    for (let i = 0; i < nb; i++) {
      const c = h.bc?.[m.bpatch[i]];
      if (kind[i] === 2) { if (c?.kind !== "open") this.fix[i] = c?.kind === "temp" ? c.T : h.t0; }
      else if (kind[i] === 1 && c?.kind === "temp") this.fix[i] = c.T;
    }
  }

  /** Conductivity that goes with a viscosity `mu + turbulent part` (Reynolds analogy). */
  private cond(muEff: number) { return this.h.k + this.h.cp * Math.max(0, muEff - this.mu) / this.prt; }

  /** One iteration of the temperature with the flow's fluxes; returns the scaled residual. */
  step(flux: Float64Array, bflux: Float64Array, muF: Float64Array, muB: Float64Array, muW: Float64Array, blend: number): number {
    const m = this.m, { nc, nf, nb, fo, fn, fa, fA, fd, fro, frn, fskew, fso, fsn, ptr, adj } = m, { cp } = this.h, T = this.T, g = this.gT, aP = this.aP, aN = this.aN, b = this.b;
    this.grad(T, this.fix, undefined, g);
    aP.fill(0); b.fill(0);
    for (let f = 0; f < nf; f++) {
      const o = fo[f], n = fn[f], a = fa[f], F = cp * flux[f], D = this.cond(muF[f]) * fA[f] / fd[f];
      const ao = D + Math.max(-F, 0), an = D + Math.max(F, 0);
      aN[fso[f]] = ao; aN[fsn[f]] = an; aP[o] += ao; aP[n] += an;
      let e = 0;
      if (blend && m.share[o] >= WHOLE && m.share[n] >= WHOLE) {
        // second order by deferred correction: linear upwind less upwind, kept between the two cells' values
        const up = F >= 0 ? o : n, dn = F >= 0 ? n : o, r = F >= 0 ? fro : frn;
        let d = g[3 * up] * r[3 * f] + g[3 * up + 1] * r[3 * f + 1] + g[3 * up + 2] * r[3 * f + 2];
        const dv = T[dn] - T[up];
        d = d * dv <= 0 ? 0 : Math.abs(d) > Math.abs(dv) ? dv : d;
        e = -(blend * F * d);
      }
      if (fskew[f]) {
        const tn = g[3 * n] * frn[3 * f] + g[3 * n + 1] * frn[3 * f + 1] + g[3 * n + 2] * frn[3 * f + 2] - g[3 * n + a] * frn[3 * f + a];
        const to = g[3 * o] * fro[3 * f] + g[3 * o + 1] * fro[3 * f + 1] + g[3 * o + 2] * fro[3 * f + 2] - g[3 * o + a] * fro[3 * f + a];
        e += D * (tn - to);
      }
      b[o] += e; b[n] -= e;
    }
    for (let i = 0; i < nb; i++) {
      const k = this.kind[i], c = m.bcell[i], F = cp * bflux[i];
      if (!k) continue;
      if (k === 3) { if (F < 0) { aP[c] -= F; b[c] -= F * this.h.t0; } continue; }
      const tw = this.fix[i];
      if (tw === tw) {
        const kB = this.cond(muB[i]), D = kB * m.bA[i] / m.bd[i];
        aP[c] += D; b[c] += D * tw;
        // second order at a wall with cells behind, as the momentum's
        if (k === 1 && m.bopp[i] && muB[i] <= 1.02 * this.mu) { const hh = 2 * m.bd[i]; b[c] += this.h.k * m.bA[i] * 2 * (2 * (tw - T[c]) - hh * m.bsign[i] * g[3 * c + m.baxis[i]]) / (3 * hh); }
        if (F < 0) { aP[c] -= F; b[c] -= F * tw; }
      } else {
        const q = this.h.bc?.[m.bpatch[i]];
        if (q?.kind === "flux") b[c] += q.q * m.bA[i];
      }
    }
    const wT = this.h.wallT, wQ = this.h.wallQ;
    if (wT || wQ) for (let c = 0; c < nc; c++) {
      if (!m.wallA[c]) continue;
      const tw = wT ? wT[c] : NaN;
      if (tw === tw) { const D = this.cond(muW[c]) * m.wallA[c] / m.wallD[c]; aP[c] += D; b[c] += D * tw; }
      else if (wQ) b[c] += wQ[c] * m.wallA[c];
    }
    if (this.time) timeTerm(this.time, T => this.rho * cp * m.vol[T], nc, aP, b);
    // residual before the sweeps, scaled by the first iterations' largest
    let res = 0;
    for (let c = 0; c < nc; c++) {
      let s = b[c] - aP[c] * T[c];
      for (let q = ptr[c]; q < ptr[c + 1]; q++) s += aN[q] * T[adj[q]];
      res += Math.abs(s);
    }
    const al = this.h.alpha ?? 1, sweeps = this.h.sweeps ?? 4;
    const one = (c: number) => {
      if (!(aP[c] > 0)) return;
      let s = b[c];
      for (let q = ptr[c]; q < ptr[c + 1]; q++) s += aN[q] * T[adj[q]];
      T[c] += al * (s / aP[c] - T[c]);
    };
    for (let sw = 0; sw < sweeps; sw++) {
      for (let c = 0; c < nc; c++) one(c);
      for (let c = nc - 1; c >= 0; c--) one(c);
    }
    if (res > this.ref) this.ref = res;
    return this.ref ? res / this.ref : 0;
  }

  /** Adds the buoyancy force to the momentum's right-hand sides. */
  buoyancy(b: readonly Float64Array[]) {
    const { beta, g, t0 } = this.h;
    if (!beta || !g) return;
    const m = this.m, T = this.T, k = -this.rho * beta;
    for (let c = 0; c < m.nc; c++) {
      const s = k * (T[c] - t0) * m.vol[c];
      b[0][c] += s * g[0]; b[1][c] += s * g[1]; b[2][c] += s * g[2];
    }
  }

  /** The heat flows of the settled field. */
  result(bflux: Float64Array, muB: Float64Array, muW: Float64Array, patches: number): HeatResult {
    const m = this.m, T = this.T, { cp, t0 } = this.h, patch = new Float64Array(patches);
    for (let i = 0; i < m.nb; i++) {
      const k = this.kind[i], c = m.bcell[i], F = cp * bflux[i], pa = m.bpatch[i];
      if (!k) continue;
      const tw = this.fix[i];
      if (k === 3) { patch[pa] -= F * ((F > 0 ? T[c] : t0) - t0); continue; }
      if (tw === tw) {
        patch[pa] += this.cond(muB[i]) * m.bA[i] / m.bd[i] * (tw - T[c]);
        if (k === 1 && m.bopp[i] && muB[i] <= 1.02 * this.mu) { const hh = 2 * m.bd[i]; patch[pa] += this.h.k * m.bA[i] * 2 * (2 * (tw - T[c]) - hh * m.bsign[i] * this.gT[3 * c + m.baxis[i]]) / (3 * hh); }
        patch[pa] -= F * (tw - t0);
      } else { const q = this.h.bc?.[pa]; if (q?.kind === "flux") patch[pa] += q.q * m.bA[i]; patch[pa] -= F * (T[c] - t0); }
    }
    let walls = 0;
    const wT = this.h.wallT, wQ = this.h.wallQ, wq = new Float64Array(m.nc).fill(NaN), wt = new Float64Array(m.nc).fill(NaN);
    if (wT || wQ) for (let c = 0; c < m.nc; c++) {
      if (!m.wallA[c]) continue;
      const tw = wT ? wT[c] : NaN, kc = this.cond(muW[c]);
      if (tw === tw) { const q = kc / m.wallD[c] * (tw - T[c]); walls += q * m.wallA[c]; wq[c] = q; wt[c] = tw; }
      else if (wQ) { walls += wQ[c] * m.wallA[c]; wq[c] = wQ[c]; wt[c] = T[c] + wQ[c] * m.wallD[c] / kc; }
    }
    return { T: T.slice(), patch, walls, wq, wt };
  }
}

/** The levels a time-stepped equation keeps (FL4): 1 / Δt, whether this is the first step, the last two steps' values. */
export interface TimeLevels { inv: number; first: boolean; n: Float64Array; m: Float64Array }

/** Adds the time term c·(3φ − 4φⁿ + φⁿ⁻¹)/2Δt (backward Euler on the first step) to a cell equation, c = `cap(cell)`. */
export function timeTerm(t: TimeLevels, cap: (c: number) => number, nc: number, aP: Float64Array, b: Float64Array) {
  for (let c = 0; c < nc; c++) {
    const a = cap(c) * t.inv;
    if (t.first) { aP[c] += a; b[c] += a * t.n[c]; } else { aP[c] += 1.5 * a; b[c] += a * (2 * t.n[c] - 0.5 * t.m[c]); }
  }
}

/** Levels for a field at the start of time stepping. */
export function levelsOf(phi: Float64Array, dt: number): TimeLevels { return { inv: 1 / dt, first: true, n: phi.slice(), m: phi.slice() }; }

/** After a step: the levels move on. */
export function nextLevel(t: TimeLevels, phi: Float64Array) { t.m.set(t.n); t.n.set(phi); t.first = false; }
