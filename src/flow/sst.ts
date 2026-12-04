// Flow analysis (docs/FRS-flow.md, FL0): the k-ω SST turbulence model (Menter 2003) on the octree grid, with one
// wall treatment for every wall distance: the friction velocity of each wall comes from Reichardt's law of the
// wall, which is the viscous sublayer near the wall and the log law far from it, so a grid may resolve the wall
// (y+ about 1), stand in the log layer (y+ 30 and more) or anything between. Units are SI.

import { cellAt } from "./mesh";
import type { FlowProblem } from "./solve";
import { op, type Team } from "./team";
import type { TeamMesh } from "./ops";

/** What the model takes from the solver: the team, the grid on it, the gradient, the cells by colour. */
export interface SstTeam {
  team: Team; tm: TeamMesh;
  grad(phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, out: Float64Array): void;
  ord: Int32Array; cp: number[];
}

/** Turbulence at inlets and at the start. */
export interface Turbulence {
  /** Turbulence intensity (share of the speed), default 0.05. */
  intensity?: number;
  /** Turbulent over molecular viscosity, default 10. */
  ratio?: number;
  /** The speed the intensity refers to; default the largest inlet (or moving wall) speed. */
  speed?: number;
  /** Under-relaxation of k and ω, default 0.7. */
  alpha?: number;
  /** Walls inside cells read the wall law this many cell sizes off the wall instead of in their own cell (0 = own cell). */
  sample?: number;
  /** ω of every cell within this many cell sizes of a wall inside cells is held at the wall law's value. */
  band?: number;
  /**
   * With `band` and `sample`: the velocity of every cell in the band is drawn to the wall law's, read `sample` cell
   * sizes off the wall on the cell's own normal (this many times the cell's own momentum terms; 0 = not).
   */
  force?: number;
  /**
   * Cut cells less full than this are tied to the neighbour away from their wall (velocities drawn together), and
   * read the wall law at the pair's distance from the wall: a sliver is then no resistor of its own between the
   * wall and the flow.
   */
  link?: number;
}

const KAPPA = 0.41, BSTAR = 0.09, A1 = 0.31;
const SK1 = 0.85, SK2 = 1, SW1 = 0.5, SW2 = 0.856, B1 = 0.075, B2 = 0.0828, G1 = 5 / 9, G2 = 0.44;

/** Reichardt's law of the wall u+ = f(y+) and its slope. */
export function reichardt(yp: number): [number, number] {
  const e11 = Math.exp(-yp / 11), e3 = Math.exp(-yp / 3);
  return [Math.log(1 + KAPPA * yp) / KAPPA + 7.8 * (1 - e11 - yp / 11 * e3),
    1 / (1 + KAPPA * yp) + 7.8 * (e11 / 11 - e3 / 11 + yp / 33 * e3)];
}

/** y+ of a point where speed × wall distance / kinematic viscosity is `Re`: y+ f(y+) = Re by Newton. */
export function wallYPlus(Re: number): number {
  if (!(Re > 1e-12)) return 0;
  let yp = Math.sqrt(Re);
  for (let i = 0; i < 40; i++) {
    const [f, fp] = reichardt(yp), d = (yp * f - Re) / (f + yp * fp);
    yp = Math.max(yp - d, 0.1 * yp);
    if (Math.abs(d) < 1e-10 * yp) break;
  }
  return yp;
}

export class Sst {
  readonly k: Float64Array; readonly om: Float64Array; readonly mut: Float64Array;
  /** Distance to the nearest wall per cell. */
  readonly y: Float64Array;
  /** Friction velocity per wall element; elements = wall boundary faces, then walls inside cells. */
  readonly utau: Float64Array; readonly wcell: Int32Array; readonly wface: Int32Array;
  private wy: Float64Array; private wn: Float64Array; private prim: Uint8Array;
  private kin: number; private omin: number; private alpha: number;
  private kFix: Float64Array; private wFix: Float64Array;
  private gk: Float64Array; private gw: Float64Array;
  private S: Float64Array; private F1: Float64Array; private P: Float64Array; private omW: Float64Array;
  private aP: Float64Array; private aN: Float64Array; private b: Float64Array; private E: Float64Array;
  private wallA: Float64Array; private wallD: Float64Array;
  /** Sampled wall model: the cell holding each wall element's sample point (−1 = none), the point less that cell's centre, its wall distance. */
  /** Cells whose velocity is drawn to `forceU` (3 per cell) with `force` times their own momentum terms. */
  forceC: Int32Array = new Int32Array(0); forceU: Float64Array = new Float64Array(0); force = 0;
  private fE = new Int32Array(0); private fQ = new Int32Array(0); private fR = new Float64Array(0); private fY = new Float64Array(0); private fD = new Float64Array(0);
  private isWallCell = new Uint8Array(0);
  /** Tied pairs: cut cell, its neighbour, and each one's slot of the other in the matrix rows. */
  linkS = new Int32Array(0); linkM = new Int32Array(0); linkKs = new Int32Array(0); linkKm = new Int32Array(0);
  private bandC: Int32Array = new Int32Array(0); private bandE: Int32Array = new Int32Array(0);
  private sc: Int32Array; private sr: Float64Array; private sy: Float64Array;

  constructor(private pb: FlowProblem, t: Turbulence, private kind: Uint8Array, private ub: Float64Array, private tc: SstTeam) {
    const m = pb.mesh, team = tc.team, { nc, nb } = m, nu = pb.mu / pb.rho;
    let speed = t.speed ?? 0;
    if (!speed) for (let i = 0; i < nb; i++) speed = Math.max(speed, Math.hypot(ub[3 * i], ub[3 * i + 1], ub[3 * i + 2]));
    this.kin = Math.max(1.5 * ((t.intensity ?? 0.05) * (speed || 1)) ** 2, 1e-12);
    this.omin = this.kin / (nu * (t.ratio ?? 10));
    this.alpha = t.alpha ?? 0.7;
    this.k = team.f64(nc).fill(this.kin); this.om = team.f64(nc).fill(this.omin);
    this.mut = team.f64(nc).fill(pb.rho * this.kin / this.omin);
    // Wall elements.
    const cells: number[] = [], faces: number[] = [], ys: number[] = [], ns: number[] = [], xs: number[] = [], sz: number[] = [];
    for (let i = 0; i < nb; i++) {
      if (kind[i] !== 1) continue;
      const c = m.bcell[i], a = m.baxis[i], n = [m.bn[3 * i], m.bn[3 * i + 1], m.bn[3 * i + 2]];
      cells.push(c); faces.push(i); ys.push(m.bd[i]); ns.push(n[0], n[1], n[2]);
      xs.push(m.bx[3 * i], m.bx[3 * i + 1], m.bx[3 * i + 2]); sz.push(Math.max(m.cs[3 * c + (a + 1) % 3] * +m.two[(a + 1) % 3], m.cs[3 * c + (a + 2) % 3] * +m.two[(a + 2) % 3]));
    }
    for (let c = 0; c < nc; c++) {
      if (!m.wallA[c]) continue;
      const d = m.wallD[c];
      cells.push(c); faces.push(-1); ys.push(m.wallT[c] || d); ns.push(m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]);
      xs.push(m.cx[3 * c] + d * m.wallN[3 * c], m.cx[3 * c + 1] + d * m.wallN[3 * c + 1], m.cx[3 * c + 2] + d * m.wallN[3 * c + 2]);
      sz.push(Math.max(m.cs[3 * c] * +m.two[0], m.cs[3 * c + 1] * +m.two[1], m.cs[3 * c + 2] * +m.two[2]));
    }
    const ne = cells.length;
    this.wcell = Int32Array.from(cells); this.wface = Int32Array.from(faces); this.wy = Float64Array.from(ys); this.wn = Float64Array.from(ns);
    this.utau = new Float64Array(ne); this.prim = new Uint8Array(ne);
    this.sc = new Int32Array(ne).fill(-1); this.sr = new Float64Array(3 * ne); this.sy = new Float64Array(ne);
    if (t.sample && !t.force) for (let e = 0; e < ne; e++) {
      if (faces[e] >= 0) continue;
      const c = cells[e];
      let h = Infinity;
      for (let a = 0; a < 3; a++) if (m.two[a]) h = Math.min(h, m.cs[3 * c + a]);
      // nearer the wall when the far point is in the wall, outside, or in another cut cell (a gap, a trailing edge)
      for (const f of [t.sample, 0.6 * t.sample]) {
        const d = f * h, x = xs[3 * e] - d * ns[3 * e], y = xs[3 * e + 1] - d * ns[3 * e + 1], z = xs[3 * e + 2] - d * ns[3 * e + 2]; // the normal points at the wall
        const q = cellAt(m, x, y, z);
        if (q < 0 || q === c || m.wallA[q]) continue;
        this.sc[e] = q; this.sy[e] = d;
        this.sr[3 * e] = x - m.cx[3 * q]; this.sr[3 * e + 1] = y - m.cx[3 * q + 1]; this.sr[3 * e + 2] = z - m.cx[3 * q + 2];
        break;
      }
    }
    // Wall distance: to each element as a flat patch of its size; a wall cell takes its own nearest wall.
    const y = this.y = team.f64(nc).fill(Infinity);
    // The elements are binned on a regular grid; a cell looks through rings of bins until no element further
    // out can be nearer (an element is at least its centre's distance less half its size away). The nearest
    // of all is the same number in whatever order the elements are seen.
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    let smax = 0;
    for (let e = 0; e < ne; e++) {
      for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], xs[3 * e + a]); hi[a] = Math.max(hi[a], xs[3 * e + a]); }
      smax = Math.max(smax, sz[e]);
    }
    let vol = 1;
    for (let a = 0; a < 3; a++) if (m.two[a]) vol *= Math.max(hi[a] - lo[a], smax, 1e-30);
    const dims = +m.two[0] + +m.two[1] + +m.two[2];
    let bin = Math.max(smax, 2 * Math.pow(vol / Math.max(ne, 1), 1 / Math.max(dims, 1)), 1e-30);
    const nbin = [1, 1, 1];
    for (;;) {
      let tot = 1;
      for (let a = 0; a < 3; a++) { nbin[a] = m.two[a] ? Math.max(1, Math.ceil((hi[a] - lo[a]) / bin + 1e-9)) : 1; tot *= nbin[a]; }
      if (tot <= 4 * ne + 64) break;
      bin *= 1.26;
    }
    const binOf = (x: number, a: number) => m.two[a] ? Math.min(nbin[a] - 1, Math.max(0, Math.floor((x - lo[a]) / bin))) : 0;
    const bptr = new Int32Array(nbin[0] * nbin[1] * nbin[2] + 1), bof = new Int32Array(ne);
    for (let e = 0; e < ne; e++) { bof[e] = (binOf(xs[3 * e], 0) * nbin[1] + binOf(xs[3 * e + 1], 1)) * nbin[2] + binOf(xs[3 * e + 2], 2); bptr[bof[e] + 1]++; }
    for (let i = 0; i < bptr.length - 1; i++) bptr[i + 1] += bptr[i];
    const bel = new Int32Array(ne), bat = bptr.slice(0, -1);
    for (let e = 0; e < ne; e++) bel[bat[bof[e]]++] = e;
    const near = new Int32Array(nc).fill(-1);
    for (let c = 0; ne && c < nc; c++) {
      let best = Infinity;
      const x0 = m.cx[3 * c], x1 = m.cx[3 * c + 1], x2 = m.cx[3 * c + 2];
      // Bin coordinates of the cell (may lie outside the elements' box) and its distance to that box.
      const ci = [0, 0, 0];
      let out = 0;
      for (let a = 0; a < 3; a++) {
        if (!m.two[a]) continue;
        const x = m.cx[3 * c + a];
        ci[a] = Math.floor((x - lo[a]) / bin);
        const o = Math.max(lo[a] - x, x - hi[a], 0);
        out = Math.max(out, o);
      }
      const rmax = Math.max(nbin[0], nbin[1], nbin[2]) + Math.ceil(out / bin) + 1;
      for (let r = 0; r <= rmax; r++) {
        // Every element not yet seen has its centre at least (r − 1) bins away along some axis.
        if (r > 0 && Math.sqrt(best) + smax / 2 <= (r - 1) * bin) break;
        const i0 = Math.max(0, ci[0] - r), i1 = Math.min(nbin[0] - 1, ci[0] + r);
        const j0 = Math.max(0, ci[1] - r), j1 = Math.min(nbin[1] - 1, ci[1] + r);
        const k0 = Math.max(0, ci[2] - r), k1 = Math.min(nbin[2] - 1, ci[2] + r);
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
          if (Math.max(m.two[0] ? Math.abs(i - ci[0]) : 0, m.two[1] ? Math.abs(j - ci[1]) : 0, m.two[2] ? Math.abs(k - ci[2]) : 0) !== r && !(r === 0)) continue;
          const b = (i * nbin[1] + j) * nbin[2] + k;
          for (let q = bptr[b]; q < bptr[b + 1]; q++) {
            const e = bel[q];
            let dn = 0, d2 = 0;
            if (m.two[0]) { const rr = x0 - xs[3 * e]; dn += rr * ns[3 * e]; d2 += rr * rr; }
            if (m.two[1]) { const rr = x1 - xs[3 * e + 1]; dn += rr * ns[3 * e + 1]; d2 += rr * rr; }
            if (m.two[2]) { const rr = x2 - xs[3 * e + 2]; dn += rr * ns[3 * e + 2]; d2 += rr * rr; }
            const tt = Math.max(Math.sqrt(Math.max(d2 - dn * dn, 0)) - sz[e] / 2, 0), d = dn * dn + tt * tt;
            if (d < best) { best = d; near[c] = e; }
          }
        }
      }
      y[c] = Math.sqrt(best);
    }
    const own = new Float64Array(nc).fill(Infinity), first = new Int32Array(nc).fill(-1);
    for (let e = 0; e < ne; e++) if (ys[e] < own[cells[e]]) { own[cells[e]] = ys[e]; first[cells[e]] = e; }
    for (let c = 0; c < nc; c++) if (first[c] >= 0) { y[c] = own[c]; this.prim[first[c]] = 1; }
    for (let c = 0; c < nc; c++) if (!(y[c] < Infinity)) y[c] = 1e30;
    if (t.link) {
      const best = new Float64Array(nc), bm = new Int32Array(nc).fill(-1), bs = new Int32Array(nc), bk = new Int32Array(nc);
      const slave = (c: number) => first[c] >= 0 && faces[first[c]] < 0 && m.share[c] < t.link!;
      for (let f = 0; f < m.nf; f++) {
        const o = m.fo[f], n = m.fn[f], a = m.fa[f];
        for (const [c, x, sg, kc, kx] of [[o, n, 1, m.fso[f], m.fsn[f]], [n, o, -1, m.fsn[f], m.fso[f]]]) {
          if (!slave(c) || slave(x)) continue;
          const sc = -sg * ns[3 * first[c] + a] * m.fA[f];
          if (sc > best[c]) { best[c] = sc; bm[c] = x; bs[c] = kc; bk[c] = kx; }
        }
      }
      const ls: number[] = [], lm: number[] = [], l1: number[] = [], l2: number[] = [];
      for (let c = 0; c < nc; c++) {
        if (bm[c] < 0) continue;
        const x = bm[c], e = first[c];
        ls.push(c); lm.push(x); l1.push(bs[c]); l2.push(bk[c]);
        const yy = (m.vol[c] * ys[e] + m.vol[x] * y[x]) / (m.vol[c] + m.vol[x]);
        this.wy[e] = yy; y[c] = yy;
      }
      this.linkS = Int32Array.from(ls); this.linkM = Int32Array.from(lm); this.linkKs = Int32Array.from(l1); this.linkKm = Int32Array.from(l2);
    }
    if (t.band) {
      const bc: number[] = [], be: number[] = [];
      for (let c = 0; c < nc; c++) {
        const e = near[c];
        if (e < 0 || faces[e] >= 0 || first[c] >= 0) continue;
        let h = Infinity;
        for (let a = 0; a < 3; a++) if (m.two[a]) h = Math.min(h, m.cs[3 * cells[e] + a]);
        if (y[c] < t.band * h) { bc.push(c); be.push(e); }
      }
      this.bandC = Int32Array.from(bc); this.bandE = Int32Array.from(be);
    }
    if (t.force && t.band && t.sample) {
      const fc: number[] = [], fe: number[] = [], fq: number[] = [], fr: number[] = [], fy: number[] = [], fd: number[] = [];
      for (let c = 0; c < nc; c++) {
        const e = first[c] >= 0 ? first[c] : near[c];
        if (e < 0 || faces[e] >= 0) continue;
        let h = Infinity;
        for (let a = 0; a < 3; a++) if (m.two[a]) h = Math.min(h, m.cs[3 * cells[e] + a]);
        const yc = first[c] >= 0 ? ys[e] : y[c];
        if (!(yc < t.band * h)) continue;
        for (const f of [t.sample, 1.4 * t.sample]) {
          const D = f * h, P = [0, 0, 0];
          for (let a = 0; a < 3; a++) P[a] = first[c] >= 0 ? xs[3 * e + a] - D * ns[3 * e + a] : m.cx[3 * c + a] - (D - yc) * ns[3 * e + a];
          const q = cellAt(m, P[0], P[1], P[2]);
          if (q < 0 || q === c || m.wallA[q] || y[q] < t.band * h) continue;
          fc.push(c); fe.push(e); fq.push(q); fy.push(yc); fd.push(D);
          for (let a = 0; a < 3; a++) fr.push(P[a] - m.cx[3 * q + a]);
          break;
        }
      }
      this.forceC = Int32Array.from(fc); this.fE = Int32Array.from(fe); this.fQ = Int32Array.from(fq);
      this.fR = Float64Array.from(fr); this.fY = Float64Array.from(fy); this.fD = Float64Array.from(fd);
      this.forceU = new Float64Array(3 * fc.length); this.force = t.force;
      this.isWallCell = Uint8Array.from(fc.map(c => +(first[c] >= 0)));
    }
    this.kFix = new Float64Array(nb).fill(NaN); this.wFix = new Float64Array(nb).fill(NaN);
    for (let i = 0; i < nb; i++) {
      if (kind[i] === 1) this.kFix[i] = 0;
      else if (kind[i] === 2) { this.kFix[i] = this.kin; this.wFix[i] = this.omin; }
    }
    this.gk = team.f64(3 * nc); this.gw = team.f64(3 * nc);
    this.S = team.f64(nc); this.F1 = team.f64(nc); this.P = team.f64(nc); this.omW = team.f64(nc);
    this.aP = team.f64(nc); this.aN = team.f64(m.ptr[nc]); this.b = team.f64(nc); this.E = team.f64(m.nf);
    this.wallA = team.f64of(m.wallA); this.wallD = team.f64of(m.wallD);
  }

  /** Wall distance of a wall element. */
  wallY(e: number) { return this.wy[e]; }

  /** The walls' friction: fills the wall viscosities the momentum equations use, and the wall cells' values. */
  private walls(U: Float64Array[], gu: Float64Array[], muB: Float64Array, muW: Float64Array) {
    const { pb, wcell, wface, wy, wn, ub, sc, sr, sy } = this, mu = pb.mu, nu = mu / pb.rho, m = pb.mesh;
    this.omW.fill(0);
    for (let e = 0; e < wcell.length; e++) {
      const c = wcell[e], i = wface[e], y = wy[e];
      if (sc[e] >= 0) {
        // The wall law read off the wall, where the grid resolves the flow; the shear it gives is put on the wall cell.
        const q = sc[e], v = [0, 0, 0];
        for (let a = 0; a < 3; a++) {
          v[a] = U[a][q];
          for (let b = 0; b < 3; b++) if (m.two[b]) v[a] += gu[a][3 * q + b] * sr[3 * e + b];
        }
        const vn = v[0] * wn[3 * e] + v[1] * wn[3 * e + 1] + v[2] * wn[3 * e + 2];
        const vt = Math.hypot(v[0] - vn * wn[3 * e], v[1] - vn * wn[3 * e + 1], v[2] - vn * wn[3 * e + 2]);
        const ys = sy[e], yp = wallYPlus(vt * ys / nu), ut0 = yp * nu / ys, tw = pb.rho * ut0 * ut0;
        const cn = U[0][c] * wn[3 * e] + U[1][c] * wn[3 * e + 1] + U[2][c] * wn[3 * e + 2];
        const ct = Math.hypot(U[0][c] - cn * wn[3 * e], U[1][c] - cn * wn[3 * e + 1], U[2][c] - cn * wn[3 * e + 2]);
        // the own cell's speed by the same law, so the shear does not hang on what the cut cell happens to hold
        const ypc = ut0 * y / nu, uc = ut0 * reichardt(ypc)[0];
        this.utau[e] = ut0;
        muW[c] = Math.max(mu, tw * m.wallD[c] / Math.max(ct, +(process.env.SST_FLOOR ?? 1) * uc, 1e-30));
        if (this.prim[e]) {
          const fp = reichardt(ypc)[1];
          this.omW[c] = Math.hypot(6 * nu / (B1 * y * y), ut0 / (Math.sqrt(BSTAR) * KAPPA * y));
          this.P[c] = tw * tw / mu * fp * (1 - fp);
          this.S[c] = ut0 * ut0 / nu * fp;
        }
        continue;
      }
      let u0 = U[0][c], u1 = U[1][c], u2 = U[2][c];
      if (i >= 0) { u0 -= ub[3 * i]; u1 -= ub[3 * i + 1]; u2 -= ub[3 * i + 2]; }
      const un = u0 * wn[3 * e] + u1 * wn[3 * e + 1] + u2 * wn[3 * e + 2];
      const ut = Math.hypot(u0 - un * wn[3 * e], u1 - un * wn[3 * e + 1], u2 - un * wn[3 * e + 2]);
      const yp = wallYPlus(ut * y / nu), [f, fp] = reichardt(yp), ut0 = yp * nu / y;
      const muw = yp > 1e-6 ? mu * yp / f : mu;
      this.utau[e] = ut0;
      // the solver takes a cell wall's shear as muW × speed / wallD: the law was read at wallT
      if (i >= 0) muB[i] = muw; else muW[c] = muw * m.wallD[c] / y;
      if (this.prim[e]) {
        this.omW[c] = Math.hypot(6 * nu / (B1 * y * y), ut0 / (Math.sqrt(BSTAR) * KAPPA * y));
        const tw = pb.rho * ut0 * ut0;
        this.P[c] = tw * tw / mu * fp * (1 - fp);
        this.S[c] = ut0 * ut0 / nu * fp;
      }
    }
    for (let i = 0; i < this.forceC.length; i++) {
      const c = this.forceC[i], e = this.fE[i], q = this.fQ[i], yc = this.fY[i], D = this.fD[i], v = [0, 0, 0], n = [wn[3 * e], wn[3 * e + 1], wn[3 * e + 2]];
      for (let a = 0; a < 3; a++) {
        v[a] = U[a][q];
        for (let b = 0; b < 3; b++) if (m.two[b]) v[a] += gu[a][3 * q + b] * this.fR[3 * i + b];
      }
      const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
      const tv = [v[0] - vn * n[0], v[1] - vn * n[1], v[2] - vn * n[2]], vt = Math.hypot(tv[0], tv[1], tv[2]);
      const yp = wallYPlus(vt * D / nu), ut0 = yp * nu / D, tw = pb.rho * ut0 * ut0, ypc = ut0 * yc / nu, [f, fp] = reichardt(ypc);
      const sp = vt > 1e-30 ? ut0 * f / vt : 0;
      for (let a = 0; a < 3; a++) this.forceU[3 * i + a] = tv[a] * sp + vn * n[a] * (yc / D);
      this.omW[c] = Math.hypot(6 * nu / (B1 * yc * yc), ut0 / (Math.sqrt(BSTAR) * KAPPA * yc));
      if (this.isWallCell[i]) {
        this.utau[e] = ut0;
        const cn = U[0][c] * n[0] + U[1][c] * n[1] + U[2][c] * n[2];
        const ct = Math.hypot(U[0][c] - cn * n[0], U[1][c] - cn * n[1], U[2][c] - cn * n[2]);
        muW[c] = Math.max(mu, tw * m.wallD[c] / Math.max(ct, ut0 * f, 1e-30));
        this.P[c] = tw * tw / mu * fp * (1 - fp);
        this.S[c] = ut0 * ut0 / nu * fp;
      }
    }
    for (let q = 0; q < this.bandC.length; q++) {
      const c = this.bandC[q], yc = this.y[c];
      if (this.force && this.omW[c]) continue;
      this.omW[c] = Math.hypot(6 * nu / (B1 * yc * yc), this.utau[this.bandE[q]] / (Math.sqrt(BSTAR) * KAPPA * yc));
    }
  }

  /** One iteration of k and ω for the present velocities and fluxes; updates the viscosities at faces and walls. */
  step(U: Float64Array[], gu: Float64Array[], flux: Float64Array, bflux: Float64Array, muF: Float64Array, muB: Float64Array, muW: Float64Array) {
    const { pb, k, om, mut, y, S, F1, P, omW, gk, gw, kind, aP, aN, b, E, alpha } = this, m = pb.mesh, { team, tm, ord, cp } = this.tc;
    const { nc, nf, nb } = m, { rho, mu } = pb, nu = mu / rho, ncl = cp.length - 1;
    team.run(SST_STRAIN, nc, [...gu, S, P]);
    this.walls(U, gu, muB, muW);
    this.tc.grad(k, this.kFix, 0, gk);
    this.tc.grad(om, this.wFix, undefined, gw);
    team.run(SST_F1, nc, [k, om, y, gk, gw, F1], [], [rho, nu]);
    for (let eq = 0; eq < 2; eq++) {
      const phi = eq ? om : k, g = eq ? gw : gk, s1 = eq ? SW1 : SK1, s2 = eq ? SW2 : SK2, inlet = eq ? this.omin : this.kin;
      team.run(SST_FACE, nf, [tm.fo, tm.fn, tm.fa, tm.fA, tm.fd, tm.fw, tm.fro, tm.frn, tm.fskew, tm.fso, tm.fsn, flux, F1, mut, g, aN, E], [], [mu, s1, s2]);
      team.run(GATHER1, nc, [tm.cfp, tm.cff, tm.fso, tm.fsn, aN, E, aP, b]);
      for (let i = 0; i < nb; i++) {
        const kd = kind[i], c = m.bcell[i], F = bflux[i];
        if (kd === 3) aP[c] += Math.max(F, 0);
        else if (kd === 2) {
          const D = (mu + (F1[c] * s1 + (1 - F1[c]) * s2) * mut[c]) * m.bA[i] / m.bd[i];
          aP[c] += D + Math.max(F, 0); b[c] += (D + Math.max(-F, 0)) * inlet;
        } else if (kd === 1 && !eq) aP[c] += mu * m.bA[i] / m.bd[i];
      }
      // Sources and relaxation; ω of the wall cells is then held at its wall value.
      if (!eq) team.run(SST_K, nc, [tm.vol, this.wallA, this.wallD, P, mut, S, k, om, aP, b], [], [mu, rho, alpha]);
      else team.run(SST_W, nc, [tm.vol, k, om, y, S, F1, gk, gw, aP, b, omW], [], [rho, nu, alpha]);
      const gs = [tm.ptr, tm.adj, aN, aP, phi, b, ord, omW], fl = eq ? 1e-8 : 1e-16;
      for (let sw = 0; sw < 3; sw++) {
        for (let c = 0; c < ncl; c++) team.run(SST_GS, cp[c + 1] - cp[c], gs, [cp[c], eq], [alpha, fl]);
        for (let c = ncl - 1; c >= 0; c--) team.run(SST_GS, cp[c + 1] - cp[c], gs, [cp[c], eq], [alpha, fl]);
      }
    }
    team.run(SST_MUT, nc, [k, om, y, S, mut], [], [rho, nu, mu]);
    team.run(MUF, nf, [tm.fo, tm.fn, tm.fw, mut, muF], [], [mu]);
    for (let i = 0; i < nb; i++) if (kind[i] === 2) muB[i] = mu + mut[m.bcell[i]];
  }
}

// The model's loops as ops of team.ts. Those that take a hyperbolic tangent have no Rust twin (a tangent of Rust's
// would not be the browser's to the last bit): they run in TypeScript on every thread.

/** Strain rate from the velocity gradients; production marked as not given by a wall. Arrays: gu0..2, S, P. */
const SST_STRAIN = op("fsststrain", 5, (A, ip, _fp, lo, hi) => {
  const S = A[ip[3]], P = A[ip[4]];
  for (let c = lo; c < hi; c++) {
    let s = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const e = A[ip[i]][3 * c + j] + A[ip[j]][3 * c + i]; s += e * e; }
    S[c] = Math.sqrt(s / 2);
    P[c] = -1;
  }
  return 0;
});
/** The blending function F1. Arrays: k, om, y, gk, gw, F1. Reals: ρ, ν. */
const SST_F1 = op("fsstf1", 6, (A, ip, fp, lo, hi) => {
  const k = A[ip[0]], om = A[ip[1]], y = A[ip[2]], gk = A[ip[3]], gw = A[ip[4]], F1 = A[ip[5]], rho = fp[0], nu = fp[1];
  for (let c = lo; c < hi; c++) {
    const cd = 2 * rho * SW2 / om[c] * (gk[3 * c] * gw[3 * c] + gk[3 * c + 1] * gw[3 * c + 1] + gk[3 * c + 2] * gw[3 * c + 2]);
    const yy = y[c] * y[c], a = Math.min(Math.max(Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (yy * om[c])), 4 * rho * SW2 * k[c] / (Math.max(cd, 1e-10) * yy));
    F1[c] = Math.tanh(a ** 4);
  }
  return 0;
});
/**
 * k or ω, per face: the two matrix entries and what the face adds to its owner's right-hand side (the neighbour
 * takes the opposite). Arrays: fo, fn, fa, fA, fd, fw, fro, frn, fskew, fso, fsn, flux, F1, mut, g, aN, E. Reals: μ, σ1, σ2.
 */
const SST_FACE = op("fsstface", 17, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fa = A[ip[2]], fA = A[ip[3]], fd = A[ip[4]], fw = A[ip[5]], fro = A[ip[6]], frn = A[ip[7]], fskew = A[ip[8]];
  const fso = A[ip[9]], fsn = A[ip[10]], flux = A[ip[11]], F1 = A[ip[12]], mut = A[ip[13]], g = A[ip[14]], aN = A[ip[15]], E = A[ip[16]];
  const mu = fp[0], s1 = fp[1], s2 = fp[2];
  for (let f = lo; f < hi; f++) {
    const o = fo[f], n = fn[f], w = fw[f], F = flux[f];
    const so = F1[o] * s1 + (1 - F1[o]) * s2, sn = F1[n] * s1 + (1 - F1[n]) * s2;
    const D = (mu + w * so * mut[o] + (1 - w) * sn * mut[n]) * fA[f] / fd[f];
    aN[fso[f]] = D + Math.max(-F, 0);
    aN[fsn[f]] = D + Math.max(F, 0);
    let e = 0;
    if (fskew[f]) {
      const a = fa[f];
      let tn = 0, to = 0;
      for (let q = 0; q < 3; q++) if (q !== a) { tn += g[3 * n + q] * frn[3 * f + q]; to += g[3 * o + q] * fro[3 * f + q]; }
      e = D * (tn - to);
    }
    E[f] = e;
  }
  return 0;
});
/** A cell's diagonal and right-hand side from its faces. Arrays: cfp, cff, fso, fsn, aN, E, aP, b. */
const GATHER1 = op("fgather1", 8, (A, ip, _fp, lo, hi) => {
  const cfp = A[ip[0]], cff = A[ip[1]], fso = A[ip[2]], fsn = A[ip[3]], aN = A[ip[4]], E = A[ip[5]], aP = A[ip[6]], b = A[ip[7]];
  for (let c = lo; c < hi; c++) {
    let d = 0, s = 0;
    for (let q = cfp[c]; q < cfp[c + 1]; q++) {
      const g = cff[q];
      if (g >= 0) { d += aN[fsn[g]]; s += E[g]; } else { d += aN[fso[~g]]; s -= E[~g]; }
    }
    aP[c] = d; b[c] = s;
  }
  return 0;
});
/** k: walls inside cells, production, destruction, relaxation. Arrays: vol, wallA, wallD, P, mut, S, k, om, aP, b. Reals: μ, ρ, α. */
const SST_K = op("fsstk", 10, (A, ip, fp, lo, hi) => {
  const vol = A[ip[0]], wallA = A[ip[1]], wallD = A[ip[2]], P = A[ip[3]], mut = A[ip[4]], S = A[ip[5]], k = A[ip[6]], om = A[ip[7]], aP = A[ip[8]], b = A[ip[9]];
  const mu = fp[0], rho = fp[1], alpha = fp[2];
  for (let c = lo; c < hi; c++) {
    const V = vol[c];
    if (wallA[c]) aP[c] += mu * wallA[c] / wallD[c];
    const Pk = P[c] >= 0 ? P[c] : Math.min(mut[c] * S[c] * S[c], 10 * BSTAR * rho * k[c] * om[c]);
    b[c] += Pk * V; aP[c] += BSTAR * rho * om[c] * V;
    b[c] += (1 - alpha) / alpha * aP[c] * k[c];
  }
  return 0;
});
/** ω: production, destruction, cross diffusion, relaxation; wall cells then take their wall value. Arrays: vol, k, om, y, S, F1, gk, gw, aP, b, omW. Reals: ρ, ν, α. */
const SST_W = op("fsstw", 11, (A, ip, fp, lo, hi) => {
  const vol = A[ip[0]], k = A[ip[1]], om = A[ip[2]], y = A[ip[3]], S = A[ip[4]], F1 = A[ip[5]], gk = A[ip[6]], gw = A[ip[7]], aP = A[ip[8]], b = A[ip[9]], omW = A[ip[10]];
  const rho = fp[0], nu = fp[1], alpha = fp[2];
  for (let c = lo; c < hi; c++) {
    const V = vol[c], f1 = F1[c], gam = f1 * G1 + (1 - f1) * G2, beta = f1 * B1 + (1 - f1) * B2;
    // γ ρ P̃ / μt without dividing by k: P̃ / μt = min(S², 10 β* ω max(a1 ω, S F2) / a1).
    const ar = Math.max(2 * Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (y[c] * y[c] * om[c])), F2 = Math.tanh(ar * ar);
    b[c] += gam * rho * Math.min(S[c] * S[c], 10 * BSTAR * om[c] * Math.max(A1 * om[c], S[c] * F2) / A1) * V;
    aP[c] += beta * rho * om[c] * V;
    const cd = 2 * rho * SW2 / om[c] * (gk[3 * c] * gw[3 * c] + gk[3 * c + 1] * gw[3 * c + 1] + gk[3 * c + 2] * gw[3 * c + 2]);
    const x = (1 - f1) * cd * V;
    if (x > 0) b[c] += x; else aP[c] -= x / om[c];
    b[c] += (1 - alpha) / alpha * aP[c] * om[c];
    if (omW[c]) om[c] = omW[c];
  }
  return 0;
});
/** Gauss-Seidel of k or ω on the cells `ord[base + lo .. base + hi)` (one colour). Arrays: ptr, adj, aN, aP, phi, b, ord, omW. Whole numbers: base, ω?. Reals: α, the least value. */
const SST_GS = op("fsstgs", 8, (A, ip, fp, lo, hi) => {
  const ptr = A[ip[0]], adj = A[ip[1]], aN = A[ip[2]], aP = A[ip[3]], phi = A[ip[4]], b = A[ip[5]], ord = A[ip[6]], omW = A[ip[7]], base = ip[8], eq = ip[9], al = fp[0], fl = fp[1];
  for (let t = lo; t < hi; t++) {
    const c = ord[base + t];
    if (eq && omW[c]) continue;
    let s = b[c];
    for (let q = ptr[c]; q < ptr[c + 1]; q++) s += aN[q] * phi[adj[q]];
    const v = s * al / aP[c];
    phi[c] = v < fl ? fl : v;
  }
  return 0;
});
/** Turbulent viscosity. Arrays: k, om, y, S, mut. Reals: ρ, ν, μ. */
const SST_MUT = op("fsstmut", 5, (A, ip, fp, lo, hi) => {
  const k = A[ip[0]], om = A[ip[1]], y = A[ip[2]], S = A[ip[3]], mut = A[ip[4]], rho = fp[0], nu = fp[1], mu = fp[2];
  for (let c = lo; c < hi; c++) {
    const ar = Math.max(2 * Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (y[c] * y[c] * om[c])), F2 = Math.tanh(ar * ar);
    mut[c] = Math.min(rho * A1 * k[c] / Math.max(A1 * om[c], S[c] * F2), 1e5 * mu);
  }
  return 0;
});
/** Viscosity at faces: μ + the cells' weighted turbulent viscosity. Arrays: fo, fn, fw, mut, muF. Real: μ. */
const MUF = op("fmuf", 5, (A, ip, fp, lo, hi) => {
  const fo = A[ip[0]], fn = A[ip[1]], fw = A[ip[2]], mut = A[ip[3]], muF = A[ip[4]], mu = fp[0];
  for (let f = lo; f < hi; f++) muF[f] = mu + fw[f] * mut[fo[f]] + (1 - fw[f]) * mut[fn[f]];
  return 0;
});
