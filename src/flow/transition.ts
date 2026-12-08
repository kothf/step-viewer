// Laminar-turbulent transition in the wind tunnel (docs/FRS-verification.md §6, method M-B, phase V5). On a wing section
// (`TunnelInput.span`) the laminar boundary layer is marched along the surface from the stagnation point on each side
// by Thwaites' method, with the edge speed the solver gives; transition is placed where the momentum-thickness
// Reynolds number reaches Abu-Ghannam & Shaw's onset for the free-stream turbulence, or where the laminar layer
// separates (Thwaites' λ below −0.09). Upstream of it the wall cells take the march's laminar shear and the turbulence
// model makes no eddy viscosity in the boundary layer (`Turbulence.laminar` in sst.ts). Checked on the flat plate in
// bench/flowplate.bench.ts (V4).
import { cellAt, wallAt, type FlowMesh } from "./mesh";
import type { Turbulence } from "./sst";

/** Abu-Ghannam & Shaw (1980): onset Reθ for free-stream turbulence `tuPct` (%) and Thwaites' λ = θ²/ν dUe/dx. */
export function onsetReTheta(tuPct: number, lam: number): number {
  const l = Math.max(-0.1, Math.min(0.1, lam));
  const F = l <= 0 ? 6.91 + 12.75 * l + 63.64 * l * l : 6.91 + 2.48 * l - 12.27 * l * l;
  return Math.max(163 + Math.exp(F - F / 6.91 * tuPct), 163);
}

/** Shape factor H of a Thwaites profile (Cebeci & Bradshaw's fit). */
export function thwaitesH(lam: number): number {
  const l = Math.max(-0.09, Math.min(0.1, lam));
  return l >= 0 ? 2.61 - 3.75 * l + 5.24 * l * l : 2.088 + 0.0731 / (l + 0.14);
}

/**
 * Drela & Giles' envelope e^N method (AIAA J. 25, 1987; the one XFOIL uses): the Reθ where waves start to grow, and
 * dN/dx of the most amplified one, for shape factor H, momentum thickness θ.
 */
export function envelope(H: number, reTheta: number, theta: number): number {
  const h1 = H - 1, lg = (1.415 / h1 - 0.489) * Math.tanh(20 / h1 - 12.9) + 3.295 / h1 + 0.44;
  if (Math.log10(Math.max(reTheta, 1)) < lg) return 0;
  const dndr = 0.01 * Math.sqrt((2.4 * H - 3.7 + 2.5 * Math.tanh(1.5 * H - 4.65)) ** 2 + 0.25);
  const l = (6.54 * H - 14.07) / (H * H), mm = (0.058 * (H - 4) ** 2 / h1 - 0.068) / l;
  return dndr * 0.5 * (mm + 1) * l / theta;
}

/** Mack's critical N for free-stream turbulence `tuPct` (%): 9 at 0.07 %. Below `ENVELOPE_TU` the envelope method places transition, above it (bypass) Abu-Ghannam & Shaw. */
export const ncrit = (tuPct: number) => -8.43 - 2.4 * Math.log(Math.max(tuPct, 1e-4) / 100);
export const ENVELOPE_TU = 1;

/** Thwaites' laminar separation. */
export const LAMINAR_SEPARATION = -0.09;
/** δ99 / θ of a Blasius layer: the band of cells kept without eddy viscosity reaches twice this far. */
const DELTA_THETA = 7.5;
/** Wall cells sample the edge speed this many of their sizes off the wall (the largest tangential speed counts). */
const EDGE_SAMPLES = [1, 2, 3, 4];
/**
 * The edge speed is smoothed, and its slope taken, over this share of the outline's length either way (and at least
 * two cell sizes): read cell by cell it is rough enough to set off separation early, on one side and not the other.
 */
const SMOOTH = 0.0125;
/**
 * A laminar layer that separates turns turbulent in the bubble, this Reynolds number (by the length from separation
 * and the edge speed there) downstream: Horton's short bubble, 4·10⁴.
 */
const BUBBLE_RE = 4e4;

/** One side of a section, from the stagnation point to the trailing edge. */
export interface TransitionSide {
  /** Transition point (m), null = laminar up to the trailing edge. */
  at: [number, number, number] | null;
  /** By laminar separation (else by the onset criterion). */
  separated: boolean;
  /** Mean outward normal of the side's laminar part (which side it is). */
  normal: [number, number, number];
  /** Run along the surface from the stagnation point to transition, and to the end (m). */
  run: number; length: number;
}

export interface TransitionResult {
  sides: TransitionSide[];
  /** Laminar share of the wall area. */
  laminar: number;
  /** Stagnation point (m). */
  stagnation: [number, number, number] | null;
}

interface Loop { /** 2D points of the closed outline in the section plane (m) and arc length at each. */ p: number[]; s: number[]; total: number }

/** The outline of a wing section: the model's triangles cut by the plane across `span` at `at` (m), chained into loops. */
export function sectionLoops(tris: ArrayLike<number>, span: number, at: number, scale = 1e-3): Loop[] {
  const a0 = span === 0 ? 1 : 0, a1 = span === 2 ? 1 : 2;
  const segs: number[] = [];
  for (let t = 0; t < tris.length; t += 9) {
    const q: number[] = [];
    for (let k = 0; k < 3; k++) {
      const i = t + 3 * k, j = t + 3 * ((k + 1) % 3);
      const di = tris[i + span] * scale - at, dj = tris[j + span] * scale - at;
      if ((di < 0) !== (dj < 0)) {
        const f = di / (di - dj);
        q.push((tris[i + a0] + f * (tris[j + a0] - tris[i + a0])) * scale, (tris[i + a1] + f * (tris[j + a1] - tris[i + a1])) * scale);
      }
    }
    if (q.length === 4) segs.push(...q);
  }
  // chain by rounded end points
  const key = (x: number, y: number) => `${Math.round(x * 1e8)},${Math.round(y * 1e8)}`;
  const ends = new Map<string, number[]>();
  const n = segs.length / 4;
  for (let k = 0; k < n; k++) for (const e of [0, 1]) {
    const kk = key(segs[4 * k + 2 * e], segs[4 * k + 2 * e + 1]);
    (ends.get(kk) ?? ends.set(kk, []).get(kk)!).push(2 * k + e);
  }
  const used = new Uint8Array(n), loops: Loop[] = [];
  for (let k0 = 0; k0 < n; k0++) {
    if (used[k0]) continue;
    const p: number[] = [segs[4 * k0], segs[4 * k0 + 1]];
    let k = k0, e = 1;
    used[k0] = 1;
    for (;;) {
      const x = segs[4 * k + 2 * e], y = segs[4 * k + 2 * e + 1];
      const next = (ends.get(key(x, y)) ?? []).find(v => !used[v >> 1]);
      p.push(x, y);
      if (next === undefined) break;
      k = next >> 1; e = 1 - (next & 1); used[k] = 1;
    }
    if (p.length < 8) continue;
    const s = [0];
    for (let i = 2; i < p.length; i += 2) s.push(s[s.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
    loops.push({ p, s, total: s[s.length - 1] });
  }
  return loops;
}

/**
 * The boundary layer of a wing section. Built once per grid; `update` marches it again from the solver's velocity,
 * `laminar` is what the turbulence model asks.
 */
export class SectionLayer {
  readonly laminar: NonNullable<Turbulence["laminar"]>;
  private readonly cells: Int32Array; private readonly sOf: Float64Array;
  private readonly tan: Float64Array; private readonly order: Int32Array[];
  private readonly tau: Float64Array; private readonly band: Uint8Array;
  private readonly near: Int32Array; private readonly nearD: Float64Array;
  private readonly theta: Float64Array; private readonly lamEl: Uint8Array;
  private last: TransitionResult = { sides: [], laminar: 0, stagnation: null };
  updates = 0;

  constructor(private readonly m: FlowMesh, private readonly loops: Loop[], private readonly span: number,
    private readonly rho: number, private readonly mu: number, private readonly tu: number, private readonly wind: readonly number[]) {
    const a0 = span === 0 ? 1 : 0, a1 = span === 2 ? 1 : 2;
    const cells: number[] = [], lo: number[] = [], so: number[] = [], tn: number[] = [];
    for (let c = 0; c < m.nc; c++) {
      if (!(m.wallA[c] > 0)) continue;
      const x = wallAt(m, c, a0), y = wallAt(m, c, a1);
      // nearest point of an outline: its loop, arc length and the outline's direction there
      let best = Infinity, bl = -1, bs = 0, tx = 0, ty = 0;
      loops.forEach((L, li) => {
        for (let i = 0; i + 3 < L.p.length; i += 2) {
          const ax = L.p[i], ay = L.p[i + 1], dx = L.p[i + 2] - ax, dy = L.p[i + 3] - ay, ll = dx * dx + dy * dy || 1e-30;
          const f = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / ll)), ex = ax + f * dx - x, ey = ay + f * dy - y, d = ex * ex + ey * ey;
          if (d < best) { best = d; bl = li; bs = L.s[i >> 1] + f * Math.sqrt(ll); const r = 1 / Math.sqrt(ll); tx = dx * r; ty = dy * r; }
        }
      });
      if (bl < 0) continue;
      cells.push(c); lo.push(bl); so.push(bs);
      const t3 = [0, 0, 0]; t3[a0] = tx; t3[a1] = ty; tn.push(...t3);
    }
    this.cells = Int32Array.from(cells); this.sOf = Float64Array.from(so); this.tan = Float64Array.from(tn);
    this.order = loops.map((_, li) => Int32Array.from(cells.map((_, e) => e).filter(e => lo[e] === li).sort((a, b) => so[a] - so[b])));
    this.tau = new Float64Array(m.nc).fill(NaN); this.band = new Uint8Array(m.nc);
    this.theta = new Float64Array(cells.length); this.lamEl = new Uint8Array(cells.length);
    // the nearest wall cell of every cell near the section (a hash of the wall points by the smallest wall cell size)
    this.near = new Int32Array(m.nc).fill(-1); this.nearD = new Float64Array(m.nc).fill(Infinity);
    let hmin = Infinity;
    for (const c of cells) hmin = Math.min(hmin, m.cs[3 * c + a0]);
    const H = 2 * hmin, grid = new Map<string, number[]>(), P: number[] = [];
    cells.forEach((c, e) => {
      const x = wallAt(m, c, a0), y = wallAt(m, c, a1); P.push(x, y);
      const k = `${Math.floor(x / H)},${Math.floor(y / H)}`;
      (grid.get(k) ?? grid.set(k, []).get(k)!).push(e);
    });
    const R = 6;
    for (let c = 0; c < m.nc; c++) {
      const x = m.cx[3 * c + a0], y = m.cx[3 * c + a1], gx = Math.floor(x / H), gy = Math.floor(y / H);
      let best = Infinity, be = -1;
      for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
        const list = grid.get(`${gx + i},${gy + j}`);
        if (list) for (const e of list) { const d = (P[2 * e] - x) ** 2 + (P[2 * e + 1] - y) ** 2; if (d < best) { best = d; be = e; } }
      }
      if (be >= 0) { this.near[c] = be; this.nearD[c] = Math.sqrt(best); }
    }
    this.laminar = { wall: (c, i) => i >= 0 ? NaN : this.tau[c], cells: this.band };
  }

  /** The tangential speed outside the boundary layer at each wall cell, signed along the outline's direction. */
  private edge(u: ArrayLike<number>, v: ArrayLike<number>, w: ArrayLike<number>): Float64Array {
    const { m, cells, tan } = this, out = new Float64Array(cells.length), U = [u, v, w];
    for (let e = 0; e < cells.length; e++) {
      const c = cells[e], h = m.cs[3 * c + (this.span === 0 ? 1 : 0)];
      let best = 0;
      for (const k of EDGE_SAMPLES) {
        const P = [0, 1, 2].map(a => wallAt(m, c, a) - k * h * m.wallN[3 * c + a]);
        if (this.span !== undefined) P[this.span] = m.cx[3 * c + this.span];
        const q = cellAt(m, P[0], P[1], P[2]);
        if (q < 0) continue;
        const ut = U[0][q] * tan[3 * e] + U[1][q] * tan[3 * e + 1] + U[2][q] * tan[3 * e + 2];
        if (Math.abs(ut) > Math.abs(best)) best = ut;
      }
      out[e] = best;
    }
    return out;
  }

  /** Marches the layer again from the current velocity. */
  update(u: ArrayLike<number>, v: ArrayLike<number>, w: ArrayLike<number>, speed: number): TransitionResult {
    const { m, cells, loops, order, sOf, rho, mu } = this, nu = mu / rho;
    const ut = this.edge(u, v, w);
    this.tau.fill(NaN); this.lamEl.fill(0);
    const sides: TransitionSide[] = [];
    let stag: [number, number, number] | null = null;
    loops.forEach((L, li) => {
      const ord = order[li], n = ord.length;
      if (n < 4) return;
      // stagnation: where the tangential speed turns from backward to forward along the outline; of several, the most upwind
      let s0 = -1, bestUp = Infinity, k0 = 0;
      for (let k = 0; k < n; k++) {
        const a = ord[(k - 1 + n) % n], b = ord[k];
        if (ut[a] < 0 && ut[b] >= 0) {
          const c = cells[b], up = [0, 1, 2].reduce((t, q) => t + wallAt(m, c, q) * this.wind[q], 0);
          if (up < bestUp) { bestUp = up; k0 = k; const f = ut[a] / (ut[a] - ut[b]); s0 = sOf[a] + f * (((sOf[b] - sOf[a]) % L.total + L.total) % L.total); }
        }
      }
      if (s0 < 0) return;
      const sc = cells[ord[k0]];
      stag = [0, 1, 2].map(q => wallAt(m, sc, q)) as [number, number, number];
      for (const dir of [1, -1]) {
        // the wall cells from the stagnation point while the flow still runs away from it
        const es: number[] = [], xs: number[] = [], us: number[] = [];
        for (let j = 0; j < n; j++) {
          const e = ord[((dir > 0 ? k0 + j : k0 - 1 - j) % n + n) % n], U = dir * ut[e];
          if (U < 0 && j > 2) break;
          es.push(e); xs.push(((dir * (sOf[e] - s0)) % L.total + L.total) % L.total); us.push(Math.max(U, 1e-3 * speed));
        }
        // the edge speed read cell by cell is rough (cut cells, the sampling): smoothed before its slope is taken
        const hs = es.map(e => Math.max(SMOOTH * L.total, 2 * m.cs[3 * cells[e] + (this.span === 0 ? 1 : 0)])), ue = us.map((_, j) => {
          let a = 0, b = 0;
          for (let k = j; k >= 0 && xs[j] - xs[k] <= hs[j]; k--) { a += us[k]; b++; }
          for (let k = j + 1; k < us.length && xs[k] - xs[j] <= hs[j]; k++) { a += us[k]; b++; }
          return a / b;
        });
        const slope = (j: number) => {
          let lo = j, hi = j;
          while (lo > 0 && xs[j] - xs[lo] < hs[j]) lo--;
          while (hi < xs.length - 1 && xs[hi] - xs[j] < hs[j]) hi++;
          return xs[hi] > xs[lo] + 1e-12 ? (ue[hi] - ue[lo]) / (xs[hi] - xs[lo]) : 0;
        };
        let N = 0;
        const nCrit = ncrit(this.tu), byN = this.tu < ENVELOPE_TU;
        let I = 0, xp = 0, Up = 0, on = false, sep = false, bubble = Infinity, at: [number, number, number] | null = null, run = 0, len = 0;
        const nrm = [0, 0, 0];
        for (let j = 0; j < es.length; j++) {
          const e = es[j], x = xs[j], Ue = ue[j];
          I += 0.5 * (Ue ** 5 + (j ? Up ** 5 : 0)) * (x - xp);
          const t2 = 0.45 * nu * Math.max(I, 1e-30) / Ue ** 6, th = Math.sqrt(t2);
          const lam = t2 * slope(j) / nu;
          len = x;
          if (!on) {
            // separated: no shear in the bubble's laminar part, turbulent at its end
            if (sep) on = x >= bubble;
            else if (lam < LAMINAR_SEPARATION && j > 2) { sep = true; bubble = x + BUBBLE_RE * nu / Ue; }
            else if (byN) { N += envelope(thwaitesH(lam), Ue * th / nu, th) * (x - xp); on = N >= nCrit; }
            else if (Ue * th / nu >= onsetReTheta(this.tu, lam)) on = true;
            if (on) { const c = cells[e]; at = [0, 1, 2].map(q => wallAt(m, c, q)) as [number, number, number]; run = x; }
          }
          if (!on) {
            const c = cells[e], ell = sep ? 0 : Math.pow(Math.max(lam + 0.09, 1e-4), 0.62);
            this.tau[c] = rho * nu * Ue * ell / th; this.theta[e] = th; this.lamEl[e] = 1;
            for (let q = 0; q < 3; q++) nrm[q] -= m.wallN[3 * c + q] * m.wallA[c];
          }
          xp = x; Up = Ue;
        }
        if (!on) run = len;
        const nn = Math.hypot(nrm[0], nrm[1], nrm[2]) || 1;
        sides.push({ at, separated: sep, normal: nrm.map(x => x / nn) as [number, number, number], run, length: len });
      }
    });
    // cells in the laminar layer: nearest wall cell laminar and within twice its δ (and the wall cell row itself)
    this.band.fill(0);
    let la = 0, wa = 0;
    for (let e = 0; e < cells.length; e++) { wa += m.wallA[cells[e]]; if (this.lamEl[e]) la += m.wallA[cells[e]]; }
    for (let c = 0; c < m.nc; c++) {
      const e = this.near[c];
      if (e < 0 || !this.lamEl[e]) continue;
      if (this.nearD[c] < 2 * DELTA_THETA * this.theta[e] + m.cs[3 * c + (this.span === 0 ? 1 : 0)]) this.band[c] = 1;
    }
    this.updates++;
    this.last = { sides, laminar: wa ? la / wa : 0, stagnation: stag };
    return this.last;
  }

  result(): TransitionResult { return this.last; }
}
