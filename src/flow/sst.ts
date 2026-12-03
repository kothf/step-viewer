// Flow analysis (docs/FRS-flow.md, FL0): the k-ω SST turbulence model (Menter 2003) on the octree grid, with one
// wall treatment for every wall distance: the friction velocity of each wall comes from Reichardt's law of the
// wall, which is the viscous sublayer near the wall and the log law far from it, so a grid may resolve the wall
// (y+ about 1), stand in the log layer (y+ 30 and more) or anything between. Units are SI.

import { gradient, type FlowProblem } from "./solve";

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
  private aP: Float64Array; private aN: Float64Array; private b: Float64Array;

  constructor(private pb: FlowProblem, t: Turbulence, private kind: Uint8Array, private ub: Float64Array) {
    const m = pb.mesh, { nc, nb } = m, nu = pb.mu / pb.rho;
    let speed = t.speed ?? 0;
    if (!speed) for (let i = 0; i < nb; i++) speed = Math.max(speed, Math.hypot(ub[3 * i], ub[3 * i + 1], ub[3 * i + 2]));
    this.kin = Math.max(1.5 * ((t.intensity ?? 0.05) * (speed || 1)) ** 2, 1e-12);
    this.omin = this.kin / (nu * (t.ratio ?? 10));
    this.alpha = t.alpha ?? 0.7;
    this.k = new Float64Array(nc).fill(this.kin); this.om = new Float64Array(nc).fill(this.omin);
    this.mut = new Float64Array(nc).fill(pb.rho * this.kin / this.omin);
    // Wall elements.
    const cells: number[] = [], faces: number[] = [], ys: number[] = [], ns: number[] = [], xs: number[] = [], sz: number[] = [];
    for (let i = 0; i < nb; i++) {
      if (kind[i] !== 1) continue;
      const c = m.bcell[i], a = m.baxis[i], n = [0, 0, 0];
      n[a] = m.bsign[i];
      cells.push(c); faces.push(i); ys.push(m.bd[i]); ns.push(n[0], n[1], n[2]);
      xs.push(m.bx[3 * i], m.bx[3 * i + 1], m.bx[3 * i + 2]); sz.push(Math.max(m.cs[3 * c + (a + 1) % 3] * +m.two[(a + 1) % 3], m.cs[3 * c + (a + 2) % 3] * +m.two[(a + 2) % 3]));
    }
    for (let c = 0; c < nc; c++) {
      if (!m.wallA[c]) continue;
      const d = m.wallD[c];
      cells.push(c); faces.push(-1); ys.push(d); ns.push(m.wallN[3 * c], m.wallN[3 * c + 1], m.wallN[3 * c + 2]);
      xs.push(m.cx[3 * c] + d * m.wallN[3 * c], m.cx[3 * c + 1] + d * m.wallN[3 * c + 1], m.cx[3 * c + 2] + d * m.wallN[3 * c + 2]);
      sz.push(Math.max(m.cs[3 * c] * +m.two[0], m.cs[3 * c + 1] * +m.two[1], m.cs[3 * c + 2] * +m.two[2]));
    }
    const ne = cells.length;
    this.wcell = Int32Array.from(cells); this.wface = Int32Array.from(faces); this.wy = Float64Array.from(ys); this.wn = Float64Array.from(ns);
    this.utau = new Float64Array(ne); this.prim = new Uint8Array(ne);
    // Wall distance: to each element as a flat patch of its size; a wall cell takes its own nearest wall.
    const y = this.y = new Float64Array(nc).fill(Infinity);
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
            if (d < best) best = d;
          }
        }
      }
      y[c] = Math.sqrt(best);
    }
    const own = new Float64Array(nc).fill(Infinity), first = new Int32Array(nc).fill(-1);
    for (let e = 0; e < ne; e++) if (ys[e] < own[cells[e]]) { own[cells[e]] = ys[e]; first[cells[e]] = e; }
    for (let c = 0; c < nc; c++) if (first[c] >= 0) { y[c] = own[c]; this.prim[first[c]] = 1; }
    for (let c = 0; c < nc; c++) if (!(y[c] < Infinity)) y[c] = 1e30;
    this.kFix = new Float64Array(nb).fill(NaN); this.wFix = new Float64Array(nb).fill(NaN);
    for (let i = 0; i < nb; i++) {
      if (kind[i] === 1) this.kFix[i] = 0;
      else if (kind[i] === 2) { this.kFix[i] = this.kin; this.wFix[i] = this.omin; }
    }
    this.gk = new Float64Array(3 * nc); this.gw = new Float64Array(3 * nc);
    this.S = new Float64Array(nc); this.F1 = new Float64Array(nc); this.P = new Float64Array(nc); this.omW = new Float64Array(nc);
    this.aP = new Float64Array(nc); this.aN = new Float64Array(m.ptr[nc]); this.b = new Float64Array(nc);
  }

  /** Wall distance of a wall element. */
  wallY(e: number) { return this.wy[e]; }

  /** The walls' friction: fills the wall viscosities the momentum equations use, and the wall cells' values. */
  private walls(U: Float64Array[], muB: Float64Array, muW: Float64Array) {
    const { pb, wcell, wface, wy, wn, ub } = this, mu = pb.mu, nu = mu / pb.rho;
    this.omW.fill(0);
    for (let e = 0; e < wcell.length; e++) {
      const c = wcell[e], i = wface[e], y = wy[e];
      let u0 = U[0][c], u1 = U[1][c], u2 = U[2][c];
      if (i >= 0) { u0 -= ub[3 * i]; u1 -= ub[3 * i + 1]; u2 -= ub[3 * i + 2]; }
      const un = u0 * wn[3 * e] + u1 * wn[3 * e + 1] + u2 * wn[3 * e + 2];
      const ut = Math.hypot(u0 - un * wn[3 * e], u1 - un * wn[3 * e + 1], u2 - un * wn[3 * e + 2]);
      const yp = wallYPlus(ut * y / nu), [f, fp] = reichardt(yp), ut0 = yp * nu / y;
      const muw = yp > 1e-6 ? mu * yp / f : mu;
      this.utau[e] = ut0;
      if (i >= 0) muB[i] = muw; else muW[c] = muw;
      if (this.prim[e]) {
        this.omW[c] = Math.hypot(6 * nu / (B1 * y * y), ut0 / (Math.sqrt(BSTAR) * KAPPA * y));
        const tw = pb.rho * ut0 * ut0;
        this.P[c] = tw * tw / mu * fp * (1 - fp);
        this.S[c] = ut0 * ut0 / nu * fp;
      }
    }
  }

  /** One iteration of k and ω for the present velocities and fluxes; updates the viscosities at faces and walls. */
  step(U: Float64Array[], gu: Float64Array[], flux: Float64Array, bflux: Float64Array, muF: Float64Array, muB: Float64Array, muW: Float64Array) {
    const { pb, k, om, mut, y, S, F1, P, omW, gk, gw, kind } = this, m = pb.mesh;
    const { nc, nf, nb, fo, fn, fa, fA, fd, fw, fro, frn, fskew, ptr, adj, fso, fsn } = m, { rho, mu } = pb, nu = mu / rho;
    for (let c = 0; c < nc; c++) {
      let s = 0;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const e = gu[i][3 * c + j] + gu[j][3 * c + i]; s += e * e; }
      S[c] = Math.sqrt(s / 2);
      P[c] = -1;
    }
    this.walls(U, muB, muW);
    gradient(m, k, this.kFix, 0, gk);
    gradient(m, om, this.wFix, undefined, gw);
    const cd = (c: number) => 2 * rho * SW2 / om[c] * (gk[3 * c] * gw[3 * c] + gk[3 * c + 1] * gw[3 * c + 1] + gk[3 * c + 2] * gw[3 * c + 2]);
    for (let c = 0; c < nc; c++) {
      const yy = y[c] * y[c], a = Math.min(Math.max(Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (yy * om[c])), 4 * rho * SW2 * k[c] / (Math.max(cd(c), 1e-10) * yy));
      F1[c] = Math.tanh(a ** 4);
    }
    const tan = (g: Float64Array, c: number, r: Float64Array, f: number, a: number) => {
      let s = 0;
      for (let q = 0; q < 3; q++) if (q !== a) s += g[3 * c + q] * r[3 * f + q];
      return s;
    };
    const { aP, aN, b, alpha } = this;
    for (let eq = 0; eq < 2; eq++) {
      const phi = eq ? om : k, g = eq ? gw : gk, s1 = eq ? SW1 : SK1, s2 = eq ? SW2 : SK2, inlet = eq ? this.omin : this.kin;
      aP.fill(0); b.fill(0);
      for (let f = 0; f < nf; f++) {
        const o = fo[f], n = fn[f], w = fw[f], F = flux[f];
        const so = F1[o] * s1 + (1 - F1[o]) * s2, sn = F1[n] * s1 + (1 - F1[n]) * s2;
        const D = (mu + w * so * mut[o] + (1 - w) * sn * mut[n]) * fA[f] / fd[f];
        aN[fso[f]] = D + Math.max(-F, 0); aP[o] += D + Math.max(F, 0);
        aN[fsn[f]] = D + Math.max(F, 0); aP[n] += D + Math.max(-F, 0);
        if (fskew[f]) { const e = D * (tan(g, n, frn, f, fa[f]) - tan(g, o, fro, f, fa[f])); b[o] += e; b[n] -= e; }
      }
      for (let i = 0; i < nb; i++) {
        const kd = kind[i], c = m.bcell[i], F = bflux[i];
        if (kd === 3) aP[c] += Math.max(F, 0);
        else if (kd === 2) {
          const D = (mu + (F1[c] * s1 + (1 - F1[c]) * s2) * mut[c]) * m.bA[i] / m.bd[i];
          aP[c] += D + Math.max(F, 0); b[c] += (D + Math.max(-F, 0)) * inlet;
        } else if (kd === 1 && !eq) aP[c] += mu * m.bA[i] / m.bd[i];
      }
      for (let c = 0; c < nc; c++) {
        const V = m.vol[c];
        if (!eq) {
          if (m.wallA[c]) aP[c] += mu * m.wallA[c] / m.wallD[c];
          const Pk = P[c] >= 0 ? P[c] : Math.min(mut[c] * S[c] * S[c], 10 * BSTAR * rho * k[c] * om[c]);
          b[c] += Pk * V; aP[c] += BSTAR * rho * om[c] * V;
        } else {
          const f1 = F1[c], gam = f1 * G1 + (1 - f1) * G2, beta = f1 * B1 + (1 - f1) * B2;
          // γ ρ P̃ / μt without dividing by k: P̃ / μt = min(S², 10 β* ω max(a1 ω, S F2) / a1).
          const ar = Math.max(2 * Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (y[c] * y[c] * om[c])), F2 = Math.tanh(ar * ar);
          b[c] += gam * rho * Math.min(S[c] * S[c], 10 * BSTAR * om[c] * Math.max(A1 * om[c], S[c] * F2) / A1) * V;
          aP[c] += beta * rho * om[c] * V;
          const x = (1 - f1) * cd(c) * V;
          if (x > 0) b[c] += x; else aP[c] -= x / om[c];
        }
      }
      for (let c = 0; c < nc; c++) b[c] += (1 - alpha) / alpha * aP[c] * phi[c];
      if (eq) for (let c = 0; c < nc; c++) if (omW[c]) phi[c] = omW[c];
      for (let sw = 0; sw < 3; sw++) for (let pass = 0; pass < 2; pass++) for (let cc = 0; cc < nc; cc++) {
        const c = pass ? nc - 1 - cc : cc;
        if (eq && omW[c]) continue;
        let s = b[c];
        for (let q = ptr[c]; q < ptr[c + 1]; q++) s += aN[q] * phi[adj[q]];
        phi[c] = Math.max(s * alpha / aP[c], eq ? 1e-8 : 1e-16);
      }
    }
    for (let c = 0; c < nc; c++) {
      const ar = Math.max(2 * Math.sqrt(k[c]) / (BSTAR * om[c] * y[c]), 500 * nu / (y[c] * y[c] * om[c])), F2 = Math.tanh(ar * ar);
      mut[c] = Math.min(rho * A1 * k[c] / Math.max(A1 * om[c], S[c] * F2), 1e5 * mu);
    }
    for (let f = 0; f < nf; f++) muF[f] = mu + fw[f] * mut[fo[f]] + (1 - fw[f]) * mut[fn[f]];
    for (let i = 0; i < nb; i++) if (kind[i] === 2) muB[i] = mu + mut[m.bcell[i]];
  }
}
