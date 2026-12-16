// Topology optimisation (FR-TOP-009): the kept material as a closed triangle mesh. Densities per element become
// values per node (mean over the live elements around it, 0 beyond the part), the node grid is padded with a layer
// of zeros so the surface always closes, and marching cubes cuts it at the threshold.
import { edgeTable as ET, triTable as TT } from "three/examples/jsm/objects/MarchingCubes.js";

// The published types call them arrays of arrays; they are flat Int32Arrays (256 and 256 × 16).
const edgeTable = ET as unknown as Int32Array, triTable = TT as unknown as Int32Array;
import type { VoxelGrid } from "./voxel";

/** Node values from element densities; `kind` 0 elements do not count. Padded by one node on every side. */
export function nodeField(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>): { f: Float32Array; mx: number; my: number; mz: number } {
  const { nx, ny, nz } = g, mx = nx + 3, my = ny + 3, mz = nz + 3;
  const s = new Float32Array(mx * my * mz), c = new Uint8Array(mx * my * mz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const e = i + nx * (j + ny * k);
    if (!kind[e]) continue;
    const v = kind[e] === 2 ? 1 : x[e];
    for (let q = 0; q < 8; q++) {
      const n = i + 1 + (q & 1) + mx * (j + 1 + ((q >> 1) & 1) + my * (k + 1 + (q >> 2)));
      s[n] += v; c[n]++;
    }
  }
  for (let n = 0; n < s.length; n++) if (c[n]) s[n] /= c[n];
  return { f: s, mx, my, mz };
}

/** Marching cubes at `iso` (material where the value is above it). Triangles as 9 numbers each, outward winding. */
export function isoSurface(g: VoxelGrid, x: ArrayLike<number>, kind: ArrayLike<number>, iso = 0.5): Float32Array {
  const { f, mx, my, mz } = nodeField(g, x, kind), h = g.h;
  const ox = g.o[0] - h, oy = g.o[1] - h, oz = g.o[2] - h;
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
