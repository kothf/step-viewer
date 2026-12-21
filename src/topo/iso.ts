// Topology optimisation (FR-TOP-009): the kept material as a closed triangle mesh. Densities per element become
// values per node (mean over the live elements around it, 0 beyond the part), the node grid is padded with a layer
// of zeros so the surface always closes, and marching cubes cuts it at the threshold.
import { edgeTable as ET, triTable as TT } from "three/examples/jsm/objects/MarchingCubes.js";

// The published types call them arrays of arrays; they are flat Int32Arrays (256 and 256 × 16).
const edgeTable = ET as unknown as Int32Array, triTable = TT as unknown as Int32Array;
import type { VoxelGrid } from "./voxel";

/** Node values from element densities; `kind` 0 elements do not count. Padded by one node on every side. */
export function nodeField(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>, grow = 0): { f: Float32Array; mx: number; my: number; mz: number; pad: number } {
  const { nx, ny, nz } = g, pad = 1 + grow, mx = nx + 1 + 2 * pad, my = ny + 1 + 2 * pad, mz = nz + 1 + 2 * pad;
  const s = new Float32Array(mx * my * mz), c = new Uint8Array(mx * my * mz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const e = i + nx * (j + ny * k);
    if (!kind[e]) continue;
    const v = kind[e] === 2 ? 1 : x[e];
    for (let q = 0; q < 8; q++) {
      const n = i + pad + (q & 1) + mx * (j + pad + ((q >> 1) & 1) + my * (k + pad + (q >> 2)));
      s[n] += v; c[n]++;
    }
  }
  for (let n = 0; n < s.length; n++) if (c[n]) s[n] /= c[n];
  // Kept cells are solid to their corners, whatever the cells beside them hold: the surface never cuts into them.
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (kind[i + nx * (j + ny * k)] !== 2) continue;
    for (let q = 0; q < 8; q++) s[i + pad + (q & 1) + mx * (j + pad + ((q >> 1) & 1) + my * (k + pad + (q >> 2)))] = 1;
  }
  // Grown field: nodes beyond the part take the largest value of their face neighbours, `grow` layers out, so a
  // surface that ends at the part's boundary runs on past it (a Boolean common with the part then trims it exactly).
  const st = [1, mx, mx * my];
  for (let r = 0; r < grow; r++) {
    const add: number[] = [];
    for (let k = 1; k < mz - 1; k++) for (let j = 1; j < my - 1; j++) for (let i = 1; i < mx - 1; i++) {
      const n = i + mx * (j + my * k);
      if (c[n]) continue;
      let m = -1;
      for (const d of st) { if (c[n - d] && s[n - d] > m) m = s[n - d]; if (c[n + d] && s[n + d] > m) m = s[n + d]; }
      if (m >= 0) add.push(n, m);
    }
    for (let a = 0; a < add.length; a += 2) { s[add[a]] = add[a + 1]; c[add[a]] = 1; }
  }
  return { f: s, mx, my, mz, pad };
}

/** Marching cubes at `iso` (material where the value is above it). Triangles as 9 numbers each, outward winding. */
export function isoSurface(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>, iso = 0.5, grow = 0): Float32Array {
  const { f, mx, my, mz, pad } = nodeField(g, x, kind, grow), h = g.h;
  const ox = g.o[0] - pad * h, oy = g.o[1] - pad * h, oz = g.o[2] - pad * h;
  const out: number[] = [], vert = new Float64Array(36);
  // Corners in marching-cubes order (bit b of the case = corner b below iso).
  const CX = [0, 1, 1, 0, 0, 1, 1, 0], CY = [0, 0, 1, 1, 0, 0, 1, 1], CZ = [0, 0, 0, 0, 1, 1, 1, 1];
  const EA = [0, 1, 2, 3, 4, 5, 6, 7, 0, 1, 2, 3], EB = [1, 2, 3, 0, 5, 6, 7, 4, 4, 5, 6, 7];
  const val = new Float64Array(8);
  for (let k = 0; k < mz - 1; k++) for (let j = 0; j < my - 1; j++) for (let i = 0; i < mx - 1; i++) {
    let cube = 0;
    for (let c = 0; c < 8; c++) {
      const v = f[i + CX[c] + mx * (j + CY[c] + my * (k + CZ[c]))];
      val[c] = v;
      if (v < iso) cube |= 1 << c;
    }
    const bits = edgeTable[cube];
    if (!bits) continue;
    for (let e = 0; e < 12; e++) {
      if (!(bits & (1 << e))) continue;
      const a = EA[e], b = EB[e], t = (iso - val[a]) / (val[b] - val[a]);
      vert[3 * e] = ox + (i + CX[a] + t * (CX[b] - CX[a])) * h;
      vert[3 * e + 1] = oy + (j + CY[a] + t * (CY[b] - CY[a])) * h;
      vert[3 * e + 2] = oz + (k + CZ[a] + t * (CZ[b] - CZ[a])) * h;
    }
    for (let t = cube * 16; triTable[t] !== -1; t += 3)
      for (const e of [triTable[t], triTable[t + 1], triTable[t + 2]]) out.push(vert[3 * e], vert[3 * e + 1], vert[3 * e + 2]);
  }
  return Float32Array.from(out);
}

/** Enclosed volume of a closed triangle soup (divergence theorem); positive for outward winding. */
export function meshVolume(t: ArrayLike<number>): number {
  let v = 0;
  for (let a = 0; a + 8 < t.length; a += 9)
    v += t[a] * (t[a + 4] * t[a + 8] - t[a + 5] * t[a + 7]) - t[a + 1] * (t[a + 3] * t[a + 8] - t[a + 5] * t[a + 6]) + t[a + 2] * (t[a + 3] * t[a + 7] - t[a + 4] * t[a + 6]);
  return v / 6;
}

/** The largest closed piece of a triangle soup (by enclosed volume), with the voids lying inside it:
 *  a shape cut at a high threshold falls apart, and a part needs one solid. */
export function largestPiece(t: Float32Array): Float32Array {
  const n = Math.floor(t.length / 9);
  if (n === 0) return t;
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < t.length; i++) { if (t[i] < lo) lo = t[i]; if (t[i] > hi) hi = t[i]; }
  const q = Math.max(hi - lo, 1e-9) * 1e-6;
  const ids = new Map<string, number>();
  const vid = new Int32Array(3 * n);
  for (let v = 0; v < 3 * n; v++) {
    const key = `${Math.round(t[3 * v] / q)},${Math.round(t[3 * v + 1] / q)},${Math.round(t[3 * v + 2] / q)}`;
    let id = ids.get(key);
    if (id === undefined) { id = ids.size; ids.set(key, id); }
    vid[v] = id;
  }
  const par = new Int32Array(ids.size).map((_, i) => i);
  const find = (a: number): number => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
  for (let f = 0; f < n; f++) {
    const a = find(vid[3 * f]), b = find(vid[3 * f + 1]), c = find(vid[3 * f + 2]);
    par[b] = a; par[find(c)] = a;
  }
  type Piece = { tris: number[]; vol: number; box: number[] };
  const pieces = new Map<number, Piece>();
  for (let f = 0; f < n; f++) {
    const r = find(vid[3 * f]);
    let p = pieces.get(r);
    if (!p) { p = { tris: [], vol: 0, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] }; pieces.set(r, p); }
    p.tris.push(f);
    const o = 9 * f;
    p.vol += (t[o] * (t[o + 4] * t[o + 8] - t[o + 5] * t[o + 7]) - t[o + 1] * (t[o + 3] * t[o + 8] - t[o + 5] * t[o + 6]) + t[o + 2] * (t[o + 3] * t[o + 7] - t[o + 4] * t[o + 6])) / 6;
    for (let k = 0; k < 9; k++) { const d = k % 3; if (t[o + k] < p.box[d]) p.box[d] = t[o + k]; if (t[o + k] > p.box[d + 3]) p.box[d + 3] = t[o + k]; }
  }
  if (pieces.size === 1) return t;
  let main: Piece | null = null;
  for (const p of pieces.values()) if (p.vol > 0 && (!main || p.vol > main.vol)) main = p;
  if (!main) return t;
  const keep: number[] = [];
  for (const p of pieces.values()) {
    const inside = p === main || (p.vol < 0 && p.box.every((v, d) => d < 3 ? v >= main!.box[d] : v <= main!.box[d]));
    if (inside) keep.push(...p.tris);
  }
  keep.sort((a, b) => a - b);
  const out = new Float32Array(9 * keep.length);
  keep.forEach((f, i) => out.set(t.subarray(9 * f, 9 * f + 9), 9 * i));
  return out;
}

/**
 * Share of the part's cells that lies inside the surface at a threshold: every live cell is sampled at 3 × 3 × 3
 * points of the trilinear node field. Unlike the surface's own volume it does not count the half cell the surface
 * stands out of the part, which a Boolean common with the part trims anyway.
 */
export function shareAt(g: VoxelGrid, kind: ArrayLike<number>, field: { f: Float32Array; mx: number; my: number; pad: number }, iso: number): number {
  const { nx, ny, nz } = g, { f, mx, my, pad } = field, S = 3;
  let live = 0, inside = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!kind[i + nx * (j + ny * k)]) continue;
    live++;
    const n = i + pad + mx * (j + pad + my * (k + pad));
    const v000 = f[n], v100 = f[n + 1], v010 = f[n + mx], v110 = f[n + mx + 1];
    const m = n + mx * my, v001 = f[m], v101 = f[m + 1], v011 = f[m + mx], v111 = f[m + mx + 1];
    const lo = Math.min(v000, v100, v010, v110, v001, v101, v011, v111);
    if (lo > iso) { inside++; continue; }
    if (Math.max(v000, v100, v010, v110, v001, v101, v011, v111) <= iso) continue;
    let c = 0;
    for (let a = 0; a < S; a++) for (let b = 0; b < S; b++) for (let d = 0; d < S; d++) {
      const u = (a + 0.5) / S, v = (b + 0.5) / S, w = (d + 0.5) / S;
      const lowZ = (v000 * (1 - u) + v100 * u) * (1 - v) + (v010 * (1 - u) + v110 * u) * v;
      const highZ = (v001 * (1 - u) + v101 * u) * (1 - v) + (v011 * (1 - u) + v111 * u) * v;
      if (lowZ * (1 - w) + highZ * w > iso) c++;
    }
    inside += c / (S * S * S);
  }
  return live ? inside / live : 0;
}

/**
 * The threshold at which the surface holds the volume the optimisation kept (Σ density over the part's cells), by
 * bisection between `lo` and `hi`. A fixed 0.5 cuts grey thin members thinner than their density says.
 */
export function matchIso(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>, lo = 0.2, hi = 0.8): number {
  let live = 0, sum = 0;
  for (let e = 0; e < kind.length; e++) if (kind[e]) { live++; sum += kind[e] === 2 ? 1 : x[e]; }
  if (!live) return 0.5;
  const want = sum / live, field = nodeField(g, x, kind);
  if (shareAt(g, kind, field, lo) <= want) return lo;
  if (shareAt(g, kind, field, hi) >= want) return hi;
  let a = lo, b = hi;
  for (let it = 0; it < 14; it++) {
    const m = (a + b) / 2;
    if (shareAt(g, kind, field, m) > want) a = m; else b = m;
  }
  return Math.round(((a + b) / 2) * 100) / 100;
}
