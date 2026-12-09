// Flow analysis (docs/FRS-flow.md, FL0): the k-ω SST turbulence model (Menter 2003) on the octree grid, with one
// wall treatment for every wall distance: the friction velocity of each wall comes from Reichardt's law of the
// wall, which is the viscous sublayer near the wall and the log law far from it, so a grid may resolve the wall
// (y+ about 1), stand in the log layer (y+ 30 and more) or anything between. Units are SI.

import type { FlowProblem } from "./solve";
import { op, type Team } from "./team";
import type { TeamMesh } from "./ops";
import { timeTerm, type TimeLevels } from "./energy";

/** What the model takes from the solver: the team, the grid on it, the gradient, the cells by colour. */
export interface SstTeam {
  team: Team; tm: TeamMesh;
  grad(phi: Float64Array, fixed: Float64Array | null, wall: number | undefined, out: Float64Array): void;
  ord: Int32Array; cp: number[];
}

/** `Turbulence.pgrad`: applies above this y⁺ and fades in over `PG_FADE` more (the sublayer and buffer keep the plain
 *  law); 1 + y (dp/ds) / τw is kept within `PG_MIN`..`PG_MAX`, the speed the plain law is read with is at least
 *  `PG_FLOOR` of the cell's, and the friction speed is found in `PG_STEPS` fixed-point steps. */
const PG_YPLUS = 11, PG_FADE = 30, PG_MIN = 0.25, PG_MAX = 9, PG_FLOOR = 0.3, PG_STEPS = 4;
/** `Turbulence.pgrad`: the pressure gradient is read this many cells off the wall, each step to the neighbour most
 *  nearly along the wall's normal (at least `PG_AWAY` = cosine). */
const PG_UP = 2, PG_AWAY = 0.5;
/** Share of a wall cell's reach along the wall's normal at which the law is read (`Turbulence.even`). */
const WALL_REACH = 0.5;
/** Wall cells whose normals differ by more than this (cosine) do not share a law distance. */
const EVEN_COS = 0.9;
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
  /** ω of every cell within this many cell sizes of a wall inside cells is held at the wall law's value. */
  band?: number;
  /**
   * Cut cells less full than this are tied to the neighbour away from their wall (velocities drawn together), and
   * read the wall law at the pair's distance from the wall: a sliver is then no resistor of its own between the
   * wall and the flow.
   */
  link?: number;
  /**
   * Wall friction is the lower of the wall law read from the cell's speed and the law read with the friction speed
   * of the cell's own turbulence, √(√β* k) (Launder & Spalding): on a thin boundary layer a wall cell reaches
   * beyond the log layer, where the speed alone reads the friction high. Off in the app: where the boundary layer is
   * thinner than the wall cell (coarse grids, long bodies) the cell's k is far too low and the friction reads 7 to
   * 27 % low on a flat plate (docs/verification-manual.md VM-F39). Benches only.
   */
  kwall?: boolean;
  /** Wall cells inside cut cells read the law at half their reach along the wall's normal, evened over the wall
   *  cells within this many cells along the wall (0 or absent = each at its own distance). */
  even?: number;
  /** The wall law allows for the pressure changing along the wall: with the shear τw + y dp/ds across the wall cell
   *  the speed at y is (uτ/κ)(2(s − 1) − 2 ln((s + 1)/2)) above the plain law's, s² = 1 + y (dp/ds)/τw. A wall cell
   *  that reaches into the outer layer of a slowing flow (the rear of a wing) reads its friction too high without. */
  pgrad?: boolean;
  /**
   * Laminar region (transition spike, bench only for now): `wall` gives a wall element's laminar shear stress (Pa)
   * from a boundary-layer march, NaN where the layer is turbulent (c = its cell, i = its boundary face or −1, ut =
   * the cell's speed along the wall, y = its distance from the wall); `cells` = 1 where the turbulence model makes
   * no eddy viscosity (inside the laminar layer).
   */
  laminar?: { wall(c: number, i: number, ut: number, y: number): number; cells?: Uint8Array };
}

const KAPPA = 0.41, BSTAR = 0.09, A1 = 0.31;
const SK1 = 0.85, SK2 = 1, SW1 = 0.5, SW2 = 0.856, B1 = 0.075, B2 = 0.0828, G1 = 5 / 9, G2 = 0.44;
/** Laminar wall cells (free transition): the wall viscosity that gives the march's shear is held to this many times μ. */
const LAMINAR_MU_CAP = 10;
/** `Turbulence.kwall` reads the law with the cell's own k only above this y⁺ (below it the sublayer rules). */
const KWALL_MIN = 11;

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
  /** Time stepping (FL4): levels of k and of ω. */
  time: [TimeLevels, TimeLevels] | null = null;
  /** Distance to the nearest wall per cell. */
  readonly y: Float64Array;
  /** Friction velocity per wall element; elements = wall boundary faces, then walls inside cells. */
  readonly utau: Float64Array; readonly wcell: Int32Array; readonly wface: Int32Array;
  private wy: Float64Array; private wn: Float64Array; private prim: Uint8Array;
  private kin: number; private omin: number; private alpha: number; private lam?: Turbulence["laminar"]; private kwall = false;
  private kFix: Float64Array; private wFix: Float64Array;
  private gk: Float64Array; private gw: Float64Array;
  private S: Float64Array; private F1: Float64Array; private P: Float64Array; private omW: Float64Array;
  private aP: Float64Array; private aN: Float64Array; private b: Float64Array; private E: Float64Array;
  private wallA: Float64Array; private wallD: Float64Array;
  /** Tied pairs: cut cell, its neighbour, and each one's slot of the other in the matrix rows. */
  linkS = new Int32Array(0); linkM = new Int32Array(0); linkKs = new Int32Array(0); linkKm = new Int32Array(0);
  private bandC: Int32Array = new Int32Array(0); private bandE: Int32Array = new Int32Array(0);
  private wyl: Float64Array = new Float64Array(0);
  /** With `even`: the wall elements about element e are nbOf[nbAt[e]..nbAt[e + 1]). */
  private nbAt: Int32Array | null = null;
  private nbOf: Int32Array | null = null;
  /** With `pgrad`: per wall element the cell `PG_UP` steps off the wall whose pressure gradient it reads. */
  private pgc: Int32Array = new Int32Array(0);

  constructor(private pb: FlowProblem, t: Turbulence, private kind: Uint8Array, private ub: Float64Array, private tc: SstTeam) {
    const m = pb.mesh, team = tc.team, { nc, nb } = m, nu = pb.mu / pb.rho;
    let speed = t.speed ?? 0;
    if (!speed) for (let i = 0; i < nb; i++) speed = Math.max(speed, Math.hypot(ub[3 * i], ub[3 * i + 1], ub[3 * i + 2]));
    const iu = (t.intensity ?? 0.05) * (speed || 1);
    this.kin = Math.max(1.5 * (iu * iu), 1e-12);
    this.omin = this.kin / (nu * (t.ratio ?? 10));
    this.alpha = t.alpha ?? 0.7;
    this.lam = t.laminar; this.kwall = !!t.kwall;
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
    // exp(log) rather than pow: the desktop solver has V8's exp and log (fdlibm), not its pow
    let bin = Math.max(smax, 2 * Math.exp(Math.log(vol / Math.max(ne, 1)) / Math.max(dims, 1)), 1e-30);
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
    const near = new Int32Array(nc).fill(-1), two0 = !!m.two[0], two1 = !!m.two[1], two2 = !!m.two[2], ci = [0, 0, 0];
    for (let c = 0; ne && c < nc; c++) {
      let best = Infinity;
      const x0 = m.cx[3 * c], x1 = m.cx[3 * c + 1], x2 = m.cx[3 * c + 2];
      // Bin coordinates of the cell (may lie outside the elements' box) and its distance to that box.
      ci[0] = ci[1] = ci[2] = 0;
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
        // only the shell of bins r away (looping over the whole cube and skipping its inside made a cell far from
        // the walls cost r⁴ bins: 33 s of a pipe's set-up in WebKit, 2 s now), in the same order as before
        for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
          const side = r === 0 || (two0 && Math.abs(i - ci[0]) === r) || (two1 && Math.abs(j - ci[1]) === r);
          const ka = side ? k0 : ci[2] - r, kb = side ? k1 : ci[2] + r, ks = side ? 1 : 2 * r;
          if (!side && !two2) continue;
          for (let k = ka; k <= kb; k += ks) {
          if (k < k0 || k > k1) continue;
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
    this.wyl = this.wy;
    if (t.even) {
      // A wall at an angle to the grid. Neighbouring wall cells carry about one speed whatever their own distance
      // (the flow passes from one to the next), and that speed belongs to the whole layer of wall cells, not to a
      // cut cell's own centre. So the law is read at half the cell's reach along the wall's normal (with the cell a
      // sliver is tied to), and at the largest such distance among the wall cells within `even` cells along the
      // wall. A wall along the grid keeps its distances: all of this changes nothing there.
      const wyl = this.wyl = Float64Array.from(this.wy);
      const master = new Int32Array(nc).fill(-1);
      for (let q = 0; q < this.linkS.length; q++) master[this.linkS[q]] = this.linkM[q];
      let hm = Infinity;
      for (let e = 0; e < ne; e++) {
        if (faces[e] >= 0) continue;
        if (sz[e] < hm) hm = sz[e];
        let far = 0;
        for (let pass = 0; pass < 2; pass++) {
          const c = pass ? master[cells[e]] : cells[e];
          if (c < 0) continue;
          for (let k = 0; k < 8; k++) {
            let d = 0;
            for (let a = 0; a < 3; a++) if (m.two[a]) d -= (m.cx[3 * c + a] + ((k >> a & 1) - 0.5) * m.cs[3 * c + a] - xs[3 * e + a]) * ns[3 * e + a];
            if (d > far) far = d;
          }
        }
        if (WALL_REACH * far > wyl[e]) wyl[e] = WALL_REACH * far;
      }
      const base = Float64Array.from(wyl), R = t.even, bin = 4 * R * hm, map = new Map<number, number[]>();
      const key = (i: number, j: number, k: number) => (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) | 0;
      const at = (e: number, a: number) => Math.floor(xs[3 * e + a] / bin);
      for (let e = 0; e < ne; e++) {
        if (faces[e] >= 0) continue;
        const kk = key(at(e, 0), at(e, 1), at(e, 2));
        let l = map.get(kk);
        if (!l) map.set(kk, l = []);
        l.push(e);
      }
      // the wall cells about each wall cell (itself too), by element number: also what the pressure's change along
      // the wall is averaged over (`pgrad`)
      const nbAt = this.nbAt = new Int32Array(ne + 1), nb: number[] = [], own: number[] = [];
      for (let e = 0; e < ne; e++) {
        nbAt[e] = nb.length;
        if (faces[e] >= 0) continue;
        const r = R * sz[e], bi = at(e, 0), bj = at(e, 1), bk = at(e, 2);
        own.length = 0;
        for (let i = bi - 1; i <= bi + 1; i++) for (let j = bj - 1; j <= bj + 1; j++) for (let k = bk - 1; k <= bk + 1; k++) {
          const l = map.get(key(i, j, k));
          if (!l) continue;
          for (const o of l) {
            if (sz[o] > 1.5 * sz[e] || sz[o] < sz[e] / 1.5) continue;
            const dx = xs[3 * o] - xs[3 * e], dy = xs[3 * o + 1] - xs[3 * e + 1], dz = xs[3 * o + 2] - xs[3 * e + 2];
            if (dx * dx + dy * dy + dz * dz > r * r) continue;
            if (ns[3 * o] * ns[3 * e] + ns[3 * o + 1] * ns[3 * e + 1] + ns[3 * o + 2] * ns[3 * e + 2] < EVEN_COS) continue;
            if (!own.includes(o)) own.push(o);
          }
        }
        own.sort((a, b) => a - b);
        let mx = base[e];
        for (const o of own) { nb.push(o); if (base[o] > mx) mx = base[o]; }
        wyl[e] = mx;
      }
      nbAt[ne] = nb.length;
      this.nbOf = Int32Array.from(nb);
    }
    if (t.pgrad) {
      const pgc = this.pgc = Int32Array.from(cells);
      for (let e = 0; e < ne; e++) {
        let c = cells[e];
        for (let k = 0; k < PG_UP; k++) {
          let best = PG_AWAY, to = -1;
          for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) {
            const x = m.adj[q], dx = m.cx[3 * x] - m.cx[3 * c], dy = m.cx[3 * x + 1] - m.cx[3 * c + 1], dz = m.cx[3 * x + 2] - m.cx[3 * c + 2];
            const sc = -(dx * ns[3 * e] + dy * ns[3 * e + 1] + dz * ns[3 * e + 2]) / Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (sc > best) { best = sc; to = x; }
          }
          if (to < 0) break;
          c = to;
        }
        pgc[e] = c;
      }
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
  private walls(U: Float64Array[], gu: Float64Array[], muB: Float64Array, muW: Float64Array, gp: Float64Array | null) {
    const { pb, wcell, wface, wy, wn, ub, nbAt, nbOf, pgc } = this, mu = pb.mu, nu = mu / pb.rho, m = pb.mesh;
    this.omW.fill(0);
    for (let e = 0; e < wcell.length; e++) {
      const c = wcell[e], i = wface[e], y = wy[e];
      let u0 = U[0][c], u1 = U[1][c], u2 = U[2][c];
      if (i >= 0) { u0 -= ub[3 * i]; u1 -= ub[3 * i + 1]; u2 -= ub[3 * i + 2]; }
      else if (pb.wallVel) { u0 -= pb.wallVel[3 * c]; u1 -= pb.wallVel[3 * c + 1]; u2 -= pb.wallVel[3 * c + 2]; }
      const un = u0 * wn[3 * e] + u1 * wn[3 * e + 1] + u2 * wn[3 * e + 2];
      const ut = Math.hypot(u0 - un * wn[3 * e], u1 - un * wn[3 * e + 1], u2 - un * wn[3 * e + 2]);
      const tl = this.lam ? this.lam.wall(c, i, ut, y) : NaN;
      if (tl === tl) {
        // laminar: the shear of the boundary-layer march, no production; ω at its sublayer value
        // (at most LAMINAR_MU_CAP × μ: a wall cell nearly at rest under a laminar shear made it stiff enough to run away)
        const muw = Math.min(ut > 1e-12 ? tl * y / ut : mu, LAMINAR_MU_CAP * mu);
        this.utau[e] = Math.sqrt(Math.max(tl, 0) / pb.rho);
        if (i >= 0) muB[i] = muw; else muW[c] = muw * m.wallD[c] / y;
        if (this.prim[e]) { this.omW[c] = 6 * nu / (B1 * y * y); this.P[c] = 0; this.S[c] = Math.abs(tl) / mu; }
        continue;
      }
      const yl = this.wyl[e];
      let yp = wallYPlus(ut * yl / nu), [f, fp] = reichardt(yp), ut0 = yp * nu / yl;
      let muw = yp > 1e-6 ? mu * yp / f : mu;
      if (yl !== y) muw = muw * y / yl;
      if (gp && yp > PG_YPLUS && ut > 1e-12) {
        // shear that changes along the normal as the pressure does along the wall: τ(y) = τw + y dp/ds, mixing length κy
        // (the pressure's gradient taken in the cells `PG_UP` steps off the wall, as the mean over the wall cells about
        // this one: in cut cells themselves it is rough where the wall crosses the grid at an angle)
        let g0: number, g1: number, g2: number;
        if (nbAt && nbOf && nbAt[e + 1] > nbAt[e]) {
          g0 = g1 = g2 = 0;
          for (let q = nbAt[e]; q < nbAt[e + 1]; q++) { const o = pgc[nbOf[q]]; g0 += gp[3 * o]; g1 += gp[3 * o + 1]; g2 += gp[3 * o + 2]; }
          const n = nbAt[e + 1] - nbAt[e]; g0 /= n; g1 /= n; g2 /= n;
        } else { const o = pgc[e]; g0 = gp[3 * o]; g1 = gp[3 * o + 1]; g2 = gp[3 * o + 2]; }
        const b = (g0 * (u0 - un * wn[3 * e]) + g1 * (u1 - un * wn[3 * e + 1]) + g2 * (u2 - un * wn[3 * e + 2])) / (ut * pb.rho);
        let uq = ut0;
        for (let k = 0; k < PG_STEPS; k++) {
          const sq = Math.sqrt(Math.min(PG_MAX, Math.max(PG_MIN, 1 + b * yl / (uq * uq))));
          const fb = Math.min(1, (uq * yl / nu - PG_YPLUS) / PG_FADE);
          const ue = Math.max(PG_FLOOR * ut, ut - uq / KAPPA * (2 * (sq - 1) - 2 * Math.log(0.5 * (sq + 1))) * Math.max(0, fb));
          uq = wallYPlus(ue * yl / nu) * nu / yl;
        }
        ut0 = uq; muw = pb.rho * ut0 * ut0 * y / ut;
      }
      if (yl !== y || gp) { yp = ut0 * y / nu; [f, fp] = reichardt(yp); }
      if (this.kwall) {
        // the law read with the friction speed of the cell's own turbulence (Launder & Spalding), where that gives
        // less: a wall cell reaching beyond the log layer over-reads the law from its speed alone
        const uk = Math.sqrt(Math.sqrt(BSTAR) * Math.max(this.k[c], 0)), ys = uk * y / nu;
        if (ys > KWALL_MIN) { const mk = mu * ys / reichardt(ys)[0]; if (mk < muw) muw = mk; }
      }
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
    for (let q = 0; q < this.bandC.length; q++) {
      const c = this.bandC[q], yc = this.y[c];
      this.omW[c] = Math.hypot(6 * nu / (B1 * yc * yc), this.utau[this.bandE[q]] / (Math.sqrt(BSTAR) * KAPPA * yc));
    }
  }

  /** One iteration of k and ω for the present velocities and fluxes; updates the viscosities at faces and walls. */
  step(U: Float64Array[], gu: Float64Array[], flux: Float64Array, bflux: Float64Array, muF: Float64Array, muB: Float64Array, muW: Float64Array, corr?: Float64Array | null, gp?: Float64Array | null) {
    const { pb, k, om, mut, y, S, F1, P, omW, gk, gw, kind, aP, aN, b, E, alpha } = this, m = pb.mesh, { team, tm, ord, cp } = this.tc;
    const { nc, nf, nb } = m, { rho, mu } = pb, nu = mu / rho, ncl = cp.length - 1;
    team.run(SST_STRAIN, nc, [...gu, S, P]);
    this.walls(U, gu, muB, muW, gp ?? null);
    this.tc.grad(k, this.kFix, 0, gk);
    this.tc.grad(om, this.wFix, undefined, gw);
    team.run(SST_F1, nc, [k, om, y, gk, gw, F1], [], [rho, nu]);
    for (let eq = 0; eq < 2; eq++) {
      const phi = eq ? om : k, g = eq ? gw : gk, s1 = eq ? SW1 : SK1, s2 = eq ? SW2 : SK2, inlet = eq ? this.omin : this.kin;
      team.run(SST_FACE, nf, [tm.fo, tm.fn, tm.fa, tm.fA, tm.fd, tm.fw, tm.fro, tm.frn, tm.fskew, tm.fso, tm.fsn, flux, F1, mut, g, aN, E], [], [mu, s1, s2]);
      team.run(GATHER1, nc, [tm.cfp, tm.cff, tm.fso, tm.fsn, aN, E, aP, b]);
      // a turning frame's or a moving wall's share of the net flux out (see solveFlow)
      if (corr) for (let c = 0; c < nc; c++) aP[c] += corr[c];
      for (let i = 0; i < nb; i++) {
        const kd = kind[i], c = m.bcell[i], F = bflux[i];
        // what comes in through a pressure opening carries the turbulence of the surroundings, as at an inlet
        if (kd === 3) { aP[c] += Math.max(F, 0); b[c] += Math.max(-F, 0) * inlet; }
        else if (kd === 2) {
          const D = (mu + (F1[c] * s1 + (1 - F1[c]) * s2) * mut[c]) * m.bA[i] / m.bd[i];
          aP[c] += D + Math.max(F, 0); b[c] += (D + Math.max(-F, 0)) * inlet;
        } else if (kd === 1 && !eq) aP[c] += mu * m.bA[i] / m.bd[i];
      }
      if (this.time) timeTerm(this.time[eq], c => rho * m.vol[c], nc, aP, b);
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
    const lc = this.lam?.cells;
    if (lc) for (let c = 0; c < nc; c++) if (lc[c]) mut[c] = 0;
    team.run(MUF, nf, [tm.fo, tm.fn, tm.fw, mut, muF], [], [mu]);
    for (let i = 0; i < nb; i++) if (kind[i] === 2) muB[i] = mu + mut[m.bcell[i]];
  }
}

// The model's loops as ops of team.ts, each with its Rust twin in native/sim-kernel/src/flowops.rs. The ones with a
// hyperbolic tangent use flowops.rs's port of fdlibm's tanh, which is V8's: the same number to the last bit (other
// engines may round theirs differently, so a turbulent solve in WebKit can differ from the shell's in the last digits).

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
    const a2 = a * a;
    F1[c] = Math.tanh(a2 * a2);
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
