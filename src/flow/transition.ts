// Laminar-turbulent transition in the wind tunnel (docs/FRS-verification.md §6, method M-B, phase V5). The laminar
// boundary layer is marched over the body's wall cells from the stagnation points along the edge velocity the solver
// gives, by Thwaites' method; it turns turbulent where the amplification reaches Mack's N for the free-stream
// turbulence (envelope e^N, below 1 %), where the momentum-thickness Reynolds number reaches Abu-Ghannam & Shaw's
// onset (above it), or a bubble length after the laminar layer separates (Thwaites' λ below −0.09). Upstream of it
// the wall cells take the march's laminar shear and the turbulence model makes no eddy viscosity in the boundary
// layer (`Turbulence.laminar` in sst.ts). Checked on the flat plate in bench/flowplate.bench.ts (V4) and on NACA
// sections against XFOIL in bench/flownaca.bench.ts (NACA_TU).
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
  /** Share of the transition points that came by laminar separation (the rest by the onset criterion). */
  separated: number;
  /**
   * Length of the bubble behind a laminar separation over the model's length (`BUBBLE_RE` / Re). Where most of the
   * layer separates and this is large the flow of a blunt body does not close again in reality: its drag reads low.
   */
  bubble?: number;
  /** Stagnation point (m). */
  stagnation: [number, number, number] | null;
}

/**
 * Smoothing of the edge speed over the wall cells, in wall cell sizes: the standard deviation of the repeated
 * neighbour averaging. Read cell by cell the edge speed is rough enough to set off separation early; with 3 the
 * NACA sections' transition came 0.1 chord early, with 9 the cambered ones' lower side came late.
 */
const SMOOTH_CELLS = 5.5;
/** A stagnation point: the edge speed under this share of the wind's, lowest among its neighbours, facing the wind. */
const ROOT_SPEED = 0.3;
/** Wall cells this many of their sizes apart are neighbours (when their normals are less than 90° apart). */
const NEIGHBOUR = 1.6;
/** A wall cell lies downstream of a neighbour when the line from it is within 60° of their mean edge velocity. */
const DOWNSTREAM = 0.5;

/** State of a wall cell in `SurfaceLayer.state`. */
export const BL_TURBULENT = 0, BL_LAMINAR = 1, BL_BUBBLE = 2, BL_FRONT = 3;

/**
 * The boundary layer on any body in the tunnel: the laminar layer is marched along the surface streamlines from each
 * stagnation point (Thwaites on each line as if it were two-dimensional: no spreading of the stream lines), on the
 * cut cells' walls. A wall cell's upstream neighbour is the one its edge velocity comes from; the march runs over that
 * tree in order of the run from the stagnation point (Dijkstra). Wall cells no stagnation point reaches are turbulent.
 */
export class SurfaceLayer {
  readonly laminar: NonNullable<Turbulence["laminar"]>;
  /** Per cell: `BL_…` of its wall (0 for cells without one). */
  readonly state: Uint8Array;
  private readonly cells: Int32Array; private readonly P: Float64Array; private readonly h: Float64Array;
  private readonly nbPtr: Int32Array; private readonly nb: Int32Array;
  private readonly tau: Float64Array; private readonly band: Uint8Array;
  private readonly near: Int32Array; private readonly nearD: Float64Array;
  private readonly theta: Float64Array; private readonly lamEl: Uint8Array;
  private readonly passes: number;
  private last: TransitionResult = { sides: [], laminar: 0, separated: 0, stagnation: null };
  updates = 0;

  constructor(private readonly m: FlowMesh, private readonly rho: number, private readonly mu: number,
    private readonly tu: number, private readonly wind: readonly number[], span?: number) {
    const cells: number[] = [];
    for (let c = 0; c < m.nc; c++) if (m.wallA[c] > 0) cells.push(c);
    const E = cells.length, P = new Float64Array(3 * E), h = new Float64Array(E);
    let hmax = 0;
    cells.forEach((c, e) => {
      for (let a = 0; a < 3; a++) P[3 * e + a] = a === span ? m.cx[3 * c + a] : wallAt(m, c, a);
      let s = Infinity;
      for (let a = 0; a < 3; a++) if (a !== span) s = Math.min(s, m.cs[3 * c + a]);
      h[e] = s; hmax = Math.max(hmax, s);
    });
    // neighbours: wall points within NEIGHBOUR cell sizes whose normals are less than 90° apart (not the other side of a thin edge)
    const H = NEIGHBOUR * hmax || 1, grid = new Map<string, number[]>();
    const keyOf = (e: number) => `${Math.floor(P[3 * e] / H)},${Math.floor(P[3 * e + 1] / H)},${Math.floor(P[3 * e + 2] / H)}`;
    for (let e = 0; e < E; e++) { const k = keyOf(e); (grid.get(k) ?? grid.set(k, []).get(k)!).push(e); }
    const lists: number[][] = [];
    let total = 0;
    for (let e = 0; e < E; e++) {
      const gx = Math.floor(P[3 * e] / H), gy = Math.floor(P[3 * e + 1] / H), gz = Math.floor(P[3 * e + 2] / H), list: number[] = [], ce = cells[e];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        for (const n of grid.get(`${gx + i},${gy + j},${gz + k}`) ?? []) {
          if (n === e) continue;
          const cn = cells[n], r = NEIGHBOUR * Math.max(h[e], h[n]);
          const d2 = (P[3 * n] - P[3 * e]) ** 2 + (P[3 * n + 1] - P[3 * e + 1]) ** 2 + (P[3 * n + 2] - P[3 * e + 2]) ** 2;
          if (d2 > r * r) continue;
          if (m.wallN[3 * ce] * m.wallN[3 * cn] + m.wallN[3 * ce + 1] * m.wallN[3 * cn + 1] + m.wallN[3 * ce + 2] * m.wallN[3 * cn + 2] <= 0) continue;
          list.push(n);
        }
      }
      lists.push(list); total += list.length;
    }
    this.nbPtr = new Int32Array(E + 1); this.nb = new Int32Array(total);
    for (let e = 0, k = 0; e < E; e++) { this.nbPtr[e] = k; for (const n of lists[e]) this.nb[k++] = n; this.nbPtr[e + 1] = k; }
    // how many averaging passes make the smoothing SMOOTH_CELLS wide: each pass spreads by the mean squared step
    let v = 0, vn = 0;
    for (let e = 0; e < E; e++) {
      let s = 0;
      for (let k = this.nbPtr[e]; k < this.nbPtr[e + 1]; k++) { const n = this.nb[k]; s += ((P[3 * n] - P[3 * e]) ** 2 + (P[3 * n + 1] - P[3 * e + 1]) ** 2 + (P[3 * n + 2] - P[3 * e + 2]) ** 2) / (h[e] * h[e]); }
      v += s / (this.nbPtr[e + 1] - this.nbPtr[e] + 1); vn++;
    }
    this.passes = Math.max(1, Math.min(200, Math.ceil(SMOOTH_CELLS * SMOOTH_CELLS / Math.max(v / Math.max(vn, 1), 0.05))));
    this.cells = Int32Array.from(cells); this.P = P; this.h = h;
    this.tau = new Float64Array(m.nc).fill(NaN); this.band = new Uint8Array(m.nc); this.state = new Uint8Array(m.nc);
    this.theta = new Float64Array(E); this.lamEl = new Uint8Array(E);
    // the nearest wall point of every cell within 12 wall cell sizes of one: spread from the wall cells over the cell links
    this.near = new Int32Array(m.nc).fill(-1); this.nearD = new Float64Array(m.nc).fill(Infinity);
    let queue: number[] = [];
    cells.forEach((c, e) => { this.near[c] = e; this.nearD[c] = 0; queue.push(c); });
    while (queue.length) {
      const next: number[] = [];
      for (const c of queue) {
        const e = this.near[c];
        for (let k = m.ptr[c]; k < m.ptr[c + 1]; k++) {
          const q = m.adj[k];
          const d = Math.hypot(m.cx[3 * q] - P[3 * e], m.cx[3 * q + 1] - P[3 * e + 1], m.cx[3 * q + 2] - P[3 * e + 2]);
          if (d < this.nearD[q] && d < 12 * h[e]) { this.nearD[q] = d; this.near[q] = e; next.push(q); }
        }
      }
      queue = next;
    }
    this.laminar = { wall: (c, i) => i >= 0 ? NaN : this.tau[c], cells: this.band };
  }

  /** The velocity outside the boundary layer at each wall point, along the wall (m/s, 3 numbers each). */
  private edge(u: ArrayLike<number>, v: ArrayLike<number>, w: ArrayLike<number>): Float64Array {
    const { m, cells, P, h } = this, out = new Float64Array(3 * cells.length), U = [u, v, w];
    for (let e = 0; e < cells.length; e++) {
      const c = cells[e], n0 = m.wallN[3 * c], n1 = m.wallN[3 * c + 1], n2 = m.wallN[3 * c + 2];
      let best = -1;
      for (const k of EDGE_SAMPLES) {
        const x = P[3 * e] - k * h[e] * n0, y = P[3 * e + 1] - k * h[e] * n1, z = P[3 * e + 2] - k * h[e] * n2;
        const q = cellAt(m, x, y, z);
        if (q < 0) continue;
        const a = U[0][q], b = U[1][q], d = U[2][q], un = a * n0 + b * n1 + d * n2;
        const t0 = a - un * n0, t1 = b - un * n1, t2 = d - un * n2, s = t0 * t0 + t1 * t1 + t2 * t2;
        if (s > best) { best = s; out[3 * e] = t0; out[3 * e + 1] = t1; out[3 * e + 2] = t2; }
      }
    }
    return out;
  }

  /** Marches the layer again from the current velocity. */
  update(u: ArrayLike<number>, v: ArrayLike<number>, w: ArrayLike<number>, speed: number): TransitionResult {
    const { m, cells, P, h, nbPtr, nb, rho, mu } = this, nu = mu / rho, E = cells.length;
    const ue = this.edge(u, v, w), U = new Float64Array(E);
    for (let e = 0; e < E; e++) U[e] = Math.hypot(ue[3 * e], ue[3 * e + 1], ue[3 * e + 2]);
    // two neighbours share a side when their edge velocities do not oppose
    const same = (e: number, n: number) => ue[3 * e] * ue[3 * n] + ue[3 * e + 1] * ue[3 * n + 1] + ue[3 * e + 2] * ue[3 * n + 2] > 0;
    // the edge speed smoothed by repeated averaging with the neighbours on its side
    let Us = Float64Array.from(U), tmp = new Float64Array(E);
    for (let p = 0; p < this.passes; p++) {
      for (let e = 0; e < E; e++) {
        let s = Us[e], k = 1;
        for (let j = nbPtr[e]; j < nbPtr[e + 1]; j++) { const n = nb[j]; if (same(e, n)) { s += Us[n]; k++; } }
        tmp[e] = s / k;
      }
      [Us, tmp] = [tmp, Us];
    }
    // its slope along the flow: least squares over the neighbours on the side
    const dir = new Float64Array(3 * E), slope = new Float64Array(E);
    for (let e = 0; e < E; e++) {
      const r = U[e] > 1e-12 ? 1 / U[e] : 0;
      for (let a = 0; a < 3; a++) dir[3 * e + a] = ue[3 * e + a] * r;
    }
    for (let e = 0; e < E; e++) {
      let a = 0, b = 0;
      for (let j = nbPtr[e]; j < nbPtr[e + 1]; j++) {
        const n = nb[j];
        if (!same(e, n)) continue;
        const s = (P[3 * n] - P[3 * e]) * dir[3 * e] + (P[3 * n + 1] - P[3 * e + 1]) * dir[3 * e + 1] + (P[3 * n + 2] - P[3 * e + 2]) * dir[3 * e + 2];
        a += (Us[n] - Us[e]) * s; b += s * s;
      }
      slope[e] = b > 0 ? a / b : 0;
    }
    // stagnation points: facing the wind, slow, every neighbour's edge velocity running away from them
    const W = this.wind, s = new Float64Array(E).fill(Infinity), parent = new Int32Array(E).fill(-1), heap: number[] = [];
    const push = (e: number) => {
      heap.push(e);
      for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (s[heap[p]] <= s[heap[i]]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
    };
    const pop = () => {
      const top = heap[0], last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = 2 * i + 1, r = l + 1;
          let k = i;
          if (l < heap.length && s[heap[l]] < s[heap[k]]) k = l;
          if (r < heap.length && s[heap[r]] < s[heap[k]]) k = r;
          if (k === i) break;
          [heap[k], heap[i]] = [heap[i], heap[k]]; i = k;
        }
      }
      return top;
    };
    let stag: [number, number, number] | null = null, stagUp = Infinity;
    for (let e = 0; e < E; e++) {
      const c = cells[e];
      if (U[e] >= ROOT_SPEED * speed || m.wallN[3 * c] * W[0] + m.wallN[3 * c + 1] * W[1] + m.wallN[3 * c + 2] * W[2] <= 0) continue;
      let low = nbPtr[e + 1] > nbPtr[e];
      for (let j = nbPtr[e]; j < nbPtr[e + 1] && low; j++) {
        const n = nb[j];
        if (ue[3 * n] * (P[3 * n] - P[3 * e]) + ue[3 * n + 1] * (P[3 * n + 1] - P[3 * e + 1]) + ue[3 * n + 2] * (P[3 * n + 2] - P[3 * e + 2]) <= 0) low = false;
      }
      if (!low) continue;
      s[e] = 0; push(e);
      const up = P[3 * e] * W[0] + P[3 * e + 1] * W[1] + P[3 * e + 2] * W[2];
      if (up < stagUp) { stagUp = up; stag = [P[3 * e], P[3 * e + 1], P[3 * e + 2]]; }
    }
    // the run from the stagnation points along the edge velocity (Dijkstra over the downstream links)
    const order: number[] = [], done = new Uint8Array(E);
    while (heap.length) {
      const e = pop();
      if (done[e]) continue;
      done[e] = 1; order.push(e);
      for (let j = nbPtr[e]; j < nbPtr[e + 1]; j++) {
        const n = nb[j];
        if (done[n] || !same(e, n)) continue;
        const dx = P[3 * n] - P[3 * e], dy = P[3 * n + 1] - P[3 * e + 1], dz = P[3 * n + 2] - P[3 * e + 2], d = Math.hypot(dx, dy, dz);
        const vx = ue[3 * e] + ue[3 * n], vy = ue[3 * e + 1] + ue[3 * n + 1], vz = ue[3 * e + 2] + ue[3 * n + 2];
        if (dx * vx + dy * vy + dz * vz <= DOWNSTREAM * d * Math.hypot(vx, vy, vz)) continue;
        if (s[e] + d < s[n]) { s[n] = s[e] + d; parent[n] = e; push(n); }
      }
    }
    // Thwaites along the tree
    this.tau.fill(NaN); this.lamEl.fill(0); this.state.fill(0);
    const I = new Float64Array(E), N = new Float64Array(E), depth = new Int32Array(E), bubble = new Float64Array(E).fill(Infinity);
    const flag = new Uint8Array(E); // 1 laminar, 2 separated (in the bubble), 3 turbulent
    const nCrit = ncrit(this.tu), byN = this.tu < ENVELOPE_TU, fronts: TransitionSide[] = [];
    for (const e of order) {
      const p = parent[e], c = cells[e], Ue = Math.max(Us[e], 1e-3 * speed);
      let lamV: number, t2: number;
      if (p < 0) {
        // a stagnation point (Thwaites at x → 0 with Ue = a x: θ² = 0.075 ν / a)
        const a = Math.max(slope[e], Ue / h[e], 1e-9);
        t2 = 0.075 * nu / a; lamV = 0.075; flag[e] = 1;
      } else {
        const Up = Math.max(Us[p], 1e-3 * speed), ds = s[e] - s[p];
        I[e] = I[p] + 0.5 * (Up ** 5 + Ue ** 5) * ds; N[e] = N[p]; depth[e] = depth[p] + 1; bubble[e] = bubble[p];
        t2 = 0.45 * nu * Math.max(I[e], 1e-300) / Ue ** 6;
        lamV = t2 * slope[e] / nu;
        const th = Math.sqrt(t2);
        let f = flag[p];
        if (f === 1 || f === 2) {
          let on = false;
          if (f === 2) on = s[e] >= bubble[e];
          else if (lamV < LAMINAR_SEPARATION && depth[e] > 2) { f = 2; bubble[e] = s[e] + BUBBLE_RE * nu / Ue; }
          else if (byN) { N[e] += envelope(thwaitesH(lamV), Ue * th / nu, th) * ds; on = N[e] >= nCrit; }
          else if (Ue * th / nu >= onsetReTheta(this.tu, lamV)) on = true;
          if (on) {
            this.state[c] = BL_FRONT;
            fronts.push({ at: [P[3 * e], P[3 * e + 1], P[3 * e + 2]], separated: flag[p] === 2 || f === 2, normal: [-m.wallN[3 * c], -m.wallN[3 * c + 1], -m.wallN[3 * c + 2]], run: s[e], length: s[e] });
            f = 3;
          }
        }
        flag[e] = f;
      }
      if (flag[e] === 1 || flag[e] === 2) {
        const th = Math.sqrt(t2), ell = flag[e] === 2 ? 0 : Math.pow(Math.max(lamV + 0.09, 1e-4), 0.62);
        this.tau[c] = rho * nu * Ue * ell / th; this.theta[e] = th; this.lamEl[e] = 1;
        this.state[c] = flag[e] === 2 ? BL_BUBBLE : BL_LAMINAR;
      }
    }
    this.band.fill(0);
    let la = 0, wa = 0;
    for (let e = 0; e < E; e++) { wa += m.wallA[cells[e]]; if (this.lamEl[e]) la += m.wallA[cells[e]]; }
    for (let c = 0; c < m.nc; c++) {
      const e = this.near[c];
      if (e < 0 || !this.lamEl[e]) continue;
      if (this.nearD[c] < 2 * DELTA_THETA * this.theta[e] + h[e]) this.band[c] = 1;
    }
    this.updates++;
    this.last = { sides: fronts, laminar: wa ? la / wa : 0, separated: fronts.length ? fronts.filter(f => f.separated).length / fronts.length : 0, stagnation: stag };
    return this.last;
  }

  result(): TransitionResult { return this.last; }

  /** Laminar share of each body's wall area (`owner` per cell as `wallOwners` gives it, −1 = none). */
  shares(owner: ArrayLike<number>, n: number): number[] {
    const la = new Float64Array(n), wa = new Float64Array(n), m = this.m;
    for (let e = 0; e < this.cells.length; e++) {
      const c = this.cells[e], o = owner[c];
      if (o < 0) continue;
      wa[o] += m.wallA[c]; if (this.lamEl[e]) la[o] += m.wallA[c];
    }
    return Array.from(la, (x, i) => (wa[i] ? x / wa[i] : 0));
  }
}

/** The bubble length's Reynolds number (for `TransitionResult.bubble`). */
export const bubbleRe = () => BUBBLE_RE;
