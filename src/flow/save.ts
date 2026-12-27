// A solved flow kept with the model (docs/FRS-flow.md): what its plots, films, wall pressures and particle paths read,
// and nothing the solver alone needs, so a study opened again shows and hands on its results without solving again.
// About 70 bytes per cell before compression, 64 more for one a wall cuts: the four fields as 32-bit floats, their gradients as 16-bit shares of
// the largest change over a cell, the walls of the cut cells only, and the cells' places instead of their centres.
// Pure: the flow worker packs and unpacks it.
import { cellKey, type FlowMesh, type MeshBox } from "./mesh";
import type { PlotPre } from "./solve";
import type { FlowSolution, FlowTurn } from "./plots";

/** Values as whole numbers of `s` (a flat one: `s` 0). */
interface Packed16 { q: Int16Array; s: number }
export interface FlowSaved {
  v: 1;
  box: { n: number[]; h: number[]; o: number[] }; two: boolean[]; nc: number;
  level: Uint8Array; ci: Int32Array;
  u: Float32Array; vv: Float32Array; w: Float32Array; p: Float32Array; t?: Float32Array;
  /** Gradients × the cell's size, of u, v, w, p (and t). */
  g: Packed16[]; gt?: Packed16;
  /** Neighbours with a higher number: how many per cell, and how far ahead each is. Absent: `lim` instead. */
  links?: { n: Uint8Array; d: Int32Array }; lim?: Packed16[];
  /** Cells a wall or an opening cuts, and per such cell: fluid share, wall area, normal, distance, fluid centroid less the cell's centre in cells. */
  cut: Int32Array; share: Float32Array; wallA: Float64Array; wallN: Float32Array; wallD: Float64Array; fluidC: Float32Array;
  muW?: Float64Array; wq?: Float32Array; wt?: Float32Array; bl?: Uint8Array;
  /** Pieces of the openings: cell, opening's patch, centre, normal. */
  open: { c: Int32Array; patch: Int32Array; x: Float64Array; n: Float64Array };
  /** Taken off every pressure: a flow at 1 bar whose pressures differ by a few pascals keeps its digits. */
  p0: number;
  mu?: number; rho?: number; t0?: number; turn?: FlowTurn;
  /** A run stepped in time: its times and, per time, u, v, w, p as shares of each field's largest value over the run. */
  frames?: { t: number[]; s: number[]; q: Int16Array[] };
}

/** The most a saved flow takes before compression, bytes: pictures of a run in time go first, then the fields. */
export const FLOW_SAVE_LIMIT = 128 * 2 ** 20;

function pack16(a: ArrayLike<number>, scale?: (i: number) => number): Packed16 {
  const n = a.length, q = new Int16Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) { const x = Math.abs(scale ? a[i] * scale(i) : a[i]); if (x > m && x < Infinity) m = x; }
  const s = m / 32767;
  if (s > 0) for (let i = 0; i < n; i++) { const x = (scale ? a[i] * scale(i) : a[i]) / s; q[i] = Number.isFinite(x) ? Math.round(x) : 0; }
  return { q, s };
}
const unpack16 = (p: Packed16, scale?: (i: number) => number): Float32Array => { const o = new Float32Array(p.q.length); for (let i = 0; i < o.length; i++) o[i] = p.q[i] * p.s * (scale ? scale(i) : 1); return o; };

/** Which of `n` pictures are kept when at most `room` fit: evenly spaced, with the first and the last. */
export function keepFrames(n: number, room: number): number[] {
  if (n <= room) return Array.from({ length: n }, (_, i) => i);
  if (room < 2) return [];
  return Array.from({ length: room }, (_, i) => Math.round(i * (n - 1) / (room - 1)));
}

/**
 * Packs a solution whose plot gradients `pre` are known (`fieldOf`). `frames` = the pictures kept, by their index in
 * the run (absent when it had none). Null when the grid alone passes `limit`: only the study's numbers are kept then.
 */
export function packFlow(sol: FlowSolution, pre: PlotPre | { g: readonly ArrayLike<number>[]; lim: ArrayLike<number>; gt?: ArrayLike<number> }, limit = FLOW_SAVE_LIMIT): { saved: FlowSaved; frames?: number[] } | null {
  const m = sol.mesh, nc = m.nc, linked = m.ptr.length === nc + 1;
  const size = (i: number) => m.cs[i], list: number[] = [];
  for (let c = 0; c < nc; c++) if (m.wallA[c] > 0 || m.share[c] !== 1) list.push(c);
  const one = nc * (1 + 12 + 16 + 24 + (sol.t ? 10 : 0) + (linked ? 13 : 16)) + list.length * 64;
  if (one > limit) return null;
  const cut = Int32Array.from(list), k = cut.length;
  const of1 = <T extends Float32Array | Float64Array | Uint8Array>(a: ArrayLike<number>, out: T): T => { for (let i = 0; i < k; i++) out[i] = a[cut[i]]; return out; };
  const of3 = (a: ArrayLike<number>) => { const out = new Float32Array(3 * k); for (let i = 0; i < k; i++) for (let e = 0; e < 3; e++) out[3 * i + e] = a[3 * cut[i] + e]; return out; };
  const fluidC = new Float32Array(3 * k);
  for (let i = 0; i < k; i++) for (let e = 0; e < 3; e++) { const c = 3 * cut[i] + e; fluidC[3 * i + e] = (m.fluidC[c] - m.cx[c]) / m.cs[c]; }
  let links: FlowSaved["links"];
  if (linked) {
    const n = new Uint8Array(nc), d: number[] = [];
    for (let c = 0; c < nc; c++) {
      const up: number[] = [];
      for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) if (m.adj[q] > c) up.push(m.adj[q] - c);
      up.sort((a, b) => a - b);
      n[c] = up.length;
      for (const x of up) d.push(x);
    }
    links = { n, d: Int32Array.from(d) };
  }
  const ob: number[] = [];
  for (let b = 0; b < m.nb; b++) if (m.baxis[b] === 3) ob.push(b);
  const bv = (a: Float64Array) => { const out = new Float64Array(3 * ob.length); ob.forEach((b, i) => { for (let e = 0; e < 3; e++) out[3 * i + e] = a[3 * b + e]; }); return out; };
  const f32 = (a: ArrayLike<number>) => Float32Array.from(a);
  let pa = Infinity, pb = -Infinity;
  for (let c = 0; c < nc; c++) { const x = sol.p[c]; if (x < pa) pa = x; if (x > pb) pb = x; }
  const p0 = pa <= pb ? (pa + pb) / 2 : 0, off = [0, 0, 0, p0];
  const saved: FlowSaved = {
    v: 1, box: { n: [...m.box.n], h: [...m.box.h], o: [...m.box.o] }, two: [...m.two], nc, level: m.level.slice(), ci: m.ci.slice(),
    u: f32(sol.u), vv: f32(sol.v), w: f32(sol.w), p: Float32Array.from(sol.p, x => x - p0), p0, ...(sol.t ? { t: f32(sol.t) } : {}),
    g: pre.g.map(a => pack16(a, size)), ...(pre.gt ? { gt: pack16(pre.gt, size) } : {}),
    ...(links ? { links } : { lim: [0, 1, 2, 3].map(f => { const a = new Float64Array(2 * nc); for (let c = 0; c < nc; c++) { a[2 * c] = pre.lim[8 * c + 2 * f] - off[f]; a[2 * c + 1] = pre.lim[8 * c + 2 * f + 1] - off[f]; } return pack16(a); }) }),
    cut, share: of1(m.share, new Float32Array(k)), wallA: of1(m.wallA, new Float64Array(k)), wallN: of3(m.wallN), wallD: of1(m.wallD, new Float64Array(k)), fluidC,
    ...(sol.muW ? { muW: of1(sol.muW, new Float64Array(k)) } : {}), ...(sol.wq ? { wq: of1(sol.wq, new Float32Array(k)) } : {}), ...(sol.wt ? { wt: of1(sol.wt, new Float32Array(k)) } : {}), ...(sol.bl ? { bl: of1(sol.bl, new Uint8Array(k)) } : {}),
    open: { c: Int32Array.from(ob, b => m.bcell[b]), patch: Int32Array.from(ob, b => m.bpatch[b]), x: bv(m.bx), n: bv(m.bn) },
    ...(sol.mu !== undefined ? { mu: sol.mu } : {}), ...(sol.rho !== undefined ? { rho: sol.rho } : {}), ...(sol.t0 !== undefined ? { t0: sol.t0 } : {}),
    ...(sol.turn ? { turn: { r: [...sol.turn.r], c: [...sol.turn.c] } } : {}),
  };
  const F = sol.frames;
  if (!F?.t.length) return { saved };
  const keep = keepFrames(F.t.length, Math.floor((limit - one) / (8 * nc))), of = [F.u, F.v, F.w, F.p];
  if (keep.length) {
    const top = of.map((l, f) => { let a = 0; for (const i of keep) { const x = l[i]; for (let c = 0; c < nc; c++) { const y = Math.abs(x[c] - off[f]); if (y > a && y < Infinity) a = y; } } return a / 32767; });
    saved.frames = { t: keep.map(i => F.t[i]), s: top, q: keep.map(i => { const q = new Int16Array(4 * nc); of.forEach((l, f) => { if (top[f] > 0) for (let c = 0; c < nc; c++) q[f * nc + c] = Math.round((l[i][c] - off[f]) / top[f]); }); return q; }) };
  }
  return { saved, frames: keep };
}

/** The solution back: a grid without the solver's faces, with the gradients the plots need. */
export function unpackFlow(s: FlowSaved): FlowSolution {
  const nc = s.nc, two = s.two as unknown as FlowMesh["two"], box = s.box as unknown as MeshBox;
  const cx = new Float64Array(3 * nc), cs = new Float64Array(3 * nc), index = new Map<number, number>();
  for (let c = 0; c < nc; c++) {
    const l = s.level[c], at = [s.ci[3 * c], s.ci[3 * c + 1], s.ci[3 * c + 2]];
    for (let e = 0; e < 3; e++) { const h = two[e] ? box.h[e] / (1 << l) : box.h[e]; cs[3 * c + e] = h; cx[3 * c + e] = box.o[e] + (at[e] + 0.5) * h; }
    index.set(cellKey(l, at[0], at[1], at[2]), c);
    // the cells it came from by splitting
    for (let q = l - 1; q >= 0; q--) {
      for (let e = 0; e < 3; e++) if (two[e]) at[e] >>= 1;
      const key = cellKey(q, at[0], at[1], at[2]);
      if (index.has(key)) break;
      index.set(key, -1);
    }
  }
  const k = s.cut.length, share = new Float64Array(nc).fill(1), wallA = new Float64Array(nc), wallN = new Float64Array(3 * nc), wallD = new Float64Array(nc), fluidC = cx.slice();
  const spread = (a: ArrayLike<number> | undefined, fill: number) => { if (!a) return undefined; const o = new Float64Array(nc).fill(fill); for (let i = 0; i < k; i++) o[s.cut[i]] = a[i]; return o; };
  for (let i = 0; i < k; i++) {
    const c = s.cut[i];
    share[c] = s.share[i]; wallA[c] = s.wallA[i]; wallD[c] = s.wallD[i];
    for (let e = 0; e < 3; e++) { wallN[3 * c + e] = s.wallN[3 * i + e]; fluidC[3 * c + e] = cx[3 * c + e] + s.fluidC[3 * i + e] * cs[3 * c + e]; }
  }
  const ptr = new Int32Array(nc + 1);
  let adj = new Int32Array(0);
  if (s.links) {
    const { n, d } = s.links;
    for (let c = 0, q = 0; c < nc; c++) for (let i = 0; i < n[c]; i++, q++) { ptr[c + 1]++; ptr[c + d[q] + 1]++; }
    for (let c = 0; c < nc; c++) ptr[c + 1] += ptr[c];
    adj = new Int32Array(ptr[nc]);
    const at = ptr.slice(0, nc);
    for (let c = 0, q = 0; c < nc; c++) for (let i = 0; i < n[c]; i++, q++) { const b = c + d[q]; adj[at[c]++] = b; adj[at[b]++] = c; }
  }
  const per = (i: number) => 1 / cs[i], f64 = (a: Float32Array) => Float64Array.from(a), p = Float64Array.from(s.p, x => x + s.p0), F = [s.u, s.vv, s.w, p], off = [0, 0, 0, s.p0];
  const lim = new Float64Array(8 * nc);
  if (s.lim) s.lim.forEach((x, f) => { const a = unpack16(x); for (let c = 0; c < nc; c++) { lim[8 * c + 2 * f] = a[2 * c] + off[f]; lim[8 * c + 2 * f + 1] = a[2 * c + 1] + off[f]; } });
  else for (let c = 0; c < nc; c++) for (let f = 0; f < 4; f++) {
    let a = F[f][c], b = a;
    for (let q = ptr[c]; q < ptr[c + 1]; q++) { const v = F[f][adj[q]]; if (v < a) a = v; if (v > b) b = v; }
    // velocities fall to zero at a wall in the cell (as in `fieldOf`)
    if (f < 3 && wallA[c] > 0) { if (a > 0) a = 0; if (b < 0) b = 0; }
    lim[8 * c + 2 * f] = a; lim[8 * c + 2 * f + 1] = b;
  }
  const f = new Float64Array(0), i4 = new Int32Array(0), u1 = new Uint8Array(0), nb = s.open.c.length;
  const mesh: FlowMesh = {
    box, two, nc, cx, cs, level: s.level, ci: s.ci, vol: f, share,
    // the grid has faces, but they are not here (as one the desktop app holds)
    nf: 1, fo: i4, fn: i4, fa: u1, fA: f, fd: f, fw: f, fro: f, frn: f, fskew: u1, skew: i4, skewAt: i4,
    nb, bcell: s.open.c, bpatch: s.open.patch, baxis: new Uint8Array(nb).fill(3), bsign: new Int8Array(nb), bA: f, bd: f, bx: s.open.x, bn: s.open.n, bopp: u1,
    wallA, wallN, wallD, wallT: f, fluidC, wallP: i4, wallR: f, wallH: f, hanging: false, ptr, adj, fso: i4, fsn: i4, agg: i4, nagg: 0, index,
  };
  let bl: Uint8Array | undefined;
  if (s.bl) { bl = new Uint8Array(nc); for (let i = 0; i < k; i++) bl[s.cut[i]] = s.bl[i]; }
  const Q = s.frames, frame = (q: Int16Array, e: number) => { const o = new Float32Array(nc); for (let c = 0; c < nc; c++) o[c] = q[e * nc + c] * Q!.s[e] + off[e]; return o; };
  const muW = spread(s.muW, s.mu ?? 0), wq = spread(s.wq, NaN), wt = spread(s.wt, NaN);
  return {
    mesh, u: f64(s.u), v: f64(s.vv), w: f64(s.w), p, ...(s.t ? { t: f64(s.t) } : {}),
    plots: { g: s.g.map(x => unpack16(x, per)) as PlotPre["g"], lim, ...(s.gt ? { gt: unpack16(s.gt, per) } : {}) },
    ...(s.mu !== undefined ? { mu: s.mu } : {}), ...(s.rho !== undefined ? { rho: s.rho } : {}), ...(s.t0 !== undefined ? { t0: s.t0 } : {}),
    ...(muW ? { muW } : {}), ...(wq ? { wq } : {}), ...(wt ? { wt } : {}), ...(bl ? { bl } : {}), ...(s.turn ? { turn: s.turn } : {}),
    ...(Q ? { frames: { t: Q.t, u: Q.q.map(q => frame(q, 0)), v: Q.q.map(q => frame(q, 1)), w: Q.q.map(q => frame(q, 2)), p: Q.q.map(q => frame(q, 3)) } } : {}),
  };
}

/**
 * Gradient of a field on a grid without faces, from each cell's neighbours (least squares over their centres): the
 * pictures of a run in time opened again. `wall`: the field is zero at the walls inside cells (a velocity).
 */
export function gradientFromLinks(m: FlowMesh, a: ArrayLike<number>, wall: boolean, out: Float64Array) {
  for (let c = 0; c < m.nc; c++) {
    let xx = 0, yy = 0, zz = 0, xy = 0, yz = 0, zx = 0, bx = 0, by = 0, bz = 0;
    const add = (x: number, y: number, z: number, d: number) => { const w = 1 / (x * x + y * y + z * z || 1); xx += w * x * x; yy += w * y * y; zz += w * z * z; xy += w * x * y; yz += w * y * z; zx += w * z * x; bx += w * x * d; by += w * y * d; bz += w * z * d; };
    for (let q = m.ptr[c]; q < m.ptr[c + 1]; q++) { const b = m.adj[q]; add(m.cx[3 * b] - m.cx[3 * c], m.cx[3 * b + 1] - m.cx[3 * c + 1], m.cx[3 * b + 2] - m.cx[3 * c + 2], a[b] - a[c]); }
    if (wall && m.wallA[c] > 0) { const d = Math.max(m.wallD[c], 0.05 * m.cs[3 * c]); add(d * m.wallN[3 * c], d * m.wallN[3 * c + 1], d * m.wallN[3 * c + 2], -a[c]); }
    // a direction with no neighbour gets no slope
    const e = 1e-6 * (xx + yy + zz) || 1; xx += e; yy += e; zz += e;
    const A = yy * zz - yz * yz, B = zx * yz - xy * zz, C = xy * yz - zx * yy, D = xx * A + xy * B + zx * C;
    if (!(Math.abs(D) > 0)) continue;
    out[3 * c] = (A * bx + B * by + C * bz) / D;
    out[3 * c + 1] = (B * bx + (xx * zz - zx * zx) * by + (zx * xy - xx * yz) * bz) / D;
    out[3 * c + 2] = (C * bx + (zx * xy - xx * yz) * by + (xx * yy - xy * xy) * bz) / D;
  }
}
