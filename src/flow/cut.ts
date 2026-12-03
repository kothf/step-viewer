// Flow analysis: walls that cut through the cells of the box (FL0). Each cell gets its fluid share, each face its
// open share, and each cut cell one wall: its area vector follows from the open faces (they and the wall close the
// fluid part), its distance from the cell centre from a point on the wall found along that vector.

import type { FlowGrid } from "./fv";

/** True where a point is fluid. */
export type FluidAt = (x: number, y: number, z: number) => boolean;

export interface CutCells {
  /** Fluid share of each cell's volume, 0..1. */
  vol: Float64Array;
  /** Open share of each cell's faces, `6·cell + face` (the same from both sides). */
  open: Float64Array;
  /** Wall area (m²) and unit normal out of the fluid (towards the solid) per cell; 0 = no wall inside. */
  wallA: Float64Array;
  wallN: Float64Array;
  /** Distance (m) from the cell centre to the wall, along the normal. */
  wallD: Float64Array;
}

/** Cells whose fluid share is below this are blocked (no unknowns). */
export const MIN_SHARE = 0.02;

/**
 * Fills `grid.solid` and `grid.cut` from a fluid test: k × k samples per face, k³ per cell, only in cells whose
 * corners and centre disagree or whose neighbours do (so thin walls between samples are missed: the caller keeps
 * cells several times thinner than the thinnest wall).
 */
export function cutCells(g: FlowGrid, fluid: FluidAt, k = 8): CutCells {
  const [nx, ny, nz] = g.n, N = nx * ny * nz, h = g.h, o = g.o;
  const two = [nx > 1, ny > 1, nz > 1];
  const vol = new Float64Array(N), open = new Float64Array(6 * N);
  const wallA = new Float64Array(N), wallN = new Float64Array(3 * N), wallD = new Float64Array(N);
  // Corners and centres first: a cell whose corners and centre all agree is taken as wholly one or the other.
  const cx = nx + 1, cy = ny + 1, corner = new Uint8Array(cx * cy * (nz + 1));
  for (let kk = 0; kk <= nz; kk++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const z = two[2] ? o[2] + kk * h[2] : o[2] + 0.5 * h[2];
    corner[i + cx * (j + cy * kk)] = fluid(o[0] + i * h[0], o[1] + j * h[1], z) ? 1 : 0;
  }
  const mixed = new Uint8Array(N), cen = new Float64Array(3 * N); // fluid centroids of mixed cells
  for (let kk = 0; kk < nz; kk++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = i + nx * (j + ny * kk);
    let s = 0;
    for (let d = 0; d < 8; d++) s += corner[(i + (d & 1)) + cx * ((j + ((d >> 1) & 1)) + cy * (kk + ((d >> 2) & 1)))];
    const mid = fluid(o[0] + (i + 0.5) * h[0], o[1] + (j + 0.5) * h[1], o[2] + (kk + 0.5) * h[2]) ? 1 : 0;
    if ((s === 8 && mid) || (s === 0 && !mid)) vol[c] = mid;
    else mixed[c] = 1;
  }
  const st = [1, nx, nx * ny];
  const at = (c: number) => [c % nx, Math.floor(c / nx) % ny, Math.floor(c / (nx * ny))];
  // Volume shares of mixed cells.
  for (let c = 0; c < N; c++) {
    if (!mixed[c]) continue;
    const [i, j, kk] = at(c);
    let s = 0, n = 0, mx = 0, my = 0, mz = 0;
    const kz = two[2] ? k : 1;
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) for (let e = 0; e < kz; e++) {
      n++;
      const x = o[0] + (i + (a + 0.5) / k) * h[0], y = o[1] + (j + (b + 0.5) / k) * h[1], z = o[2] + (kk + (e + 0.5) / kz) * h[2];
      if (fluid(x, y, z)) { s++; mx += x; my += y; mz += z; }
    }
    vol[c] = s / n;
    if (s) { cen[3 * c] = mx / s; cen[3 * c + 1] = my / s; cen[3 * c + 2] = mz / s; }
  }
  const blocked = (c: number) => vol[c] < MIN_SHARE;
  // Face shares: whole where both cells are whole fluid, sampled where either is mixed.
  for (let c = 0; c < N; c++) {
    if (blocked(c)) continue;
    const ijk = at(c);
    for (let a = 0; a < 3; a++) for (let s = 0; s < 2; s++) {
      const f = 2 * a + s, q = ijk[a] + (s ? 1 : -1);
      const m = q < 0 || q >= g.n[a] ? -1 : c + (s ? st[a] : -st[a]);
      if (m >= 0 && blocked(m)) { open[6 * c + f] = 0; continue; }
      if (m >= 0 && m < c && s === 0) { open[6 * c + f] = open[6 * m + f + 1]; continue; }
      if (!mixed[c] && (m < 0 || !mixed[m])) { open[6 * c + f] = 1; continue; }
      if (!two[a]) { open[6 * c + f] = vol[c]; continue; } // the face of a 2D problem's third direction
      const b1 = (a + 1) % 3, b2 = (a + 2) % 3, k1 = two[b1] ? k : 1, k2 = two[b2] ? k : 1, P = [0, 0, 0];
      let hit = 0;
      for (let u = 0; u < k1; u++) for (let v = 0; v < k2; v++) {
        P[a] = o[a] + (ijk[a] + s) * h[a];
        P[b1] = o[b1] + (ijk[b1] + (u + 0.5) / k1) * h[b1];
        P[b2] = o[b2] + (ijk[b2] + (v + 0.5) / k2) * h[b2];
        if (fluid(P[0], P[1], P[2])) hit++;
      }
      open[6 * c + f] = hit / (k1 * k2);
    }
  }
  // A cell no open face reaches is blocked too (and so on, until none is left).
  for (let changed = true; changed;) {
    changed = false;
    for (let c = 0; c < N; c++) {
      if (blocked(c)) continue;
      let any = false;
      for (let f = 0; f < 6; f++) if (two[f >> 1] && open[6 * c + f] > 0) any = true;
      if (any) continue;
      vol[c] = 0; changed = true;
      for (let f = 0; f < 6; f++) {
        open[6 * c + f] = 0;
        const a = f >> 1, ijk = at(c), q = ijk[a] + (f & 1 ? 1 : -1);
        if (q >= 0 && q < g.n[a]) open[6 * (c + (f & 1 ? st[a] : -st[a])) + (f ^ 1)] = 0;
      }
    }
  }
  // Walls: the open faces' area vectors and the wall's add up to zero.
  const A = [h[1] * h[2], h[0] * h[2], h[0] * h[1]];
  for (let c = 0; c < N; c++) {
    if (blocked(c)) continue;
    const w = [0, 0, 0], [i, j, kk] = at(c);
    for (let a = 0; a < 3; a++) {
      if (!two[a]) continue;
      w[a] = -A[a] * (open[6 * c + 2 * a + 1] - open[6 * c + 2 * a]);
    }
    const area = Math.hypot(w[0], w[1], w[2]);
    if (area < 1e-9 * Math.min(A[0], A[1], A[2])) continue;
    const n = [w[0] / area, w[1] / area, w[2] / area];
    wallA[c] = area; wallN.set(n, 3 * c);
    // A point on the wall: from the fluid centroid along the normal into the solid, by bisection.
    const ctr = mixed[c] ? [cen[3 * c], cen[3 * c + 1], cen[3 * c + 2]] : [o[0] + (i + 0.5) * h[0], o[1] + (j + 0.5) * h[1], o[2] + (kk + 0.5) * h[2]];
    const diag = Math.hypot(two[0] ? h[0] : 0, two[1] ? h[1] : 0, two[2] ? h[2] : 0);
    let lo = 0, hi = 0;
    for (let s = 1; s <= 16; s++) { hi = s * diag / 8; if (!fluid(ctr[0] + n[0] * hi, ctr[1] + n[1] * hi, ctr[2] + n[2] * hi)) break; lo = hi; }
    for (let s = 0; s < 30; s++) {
      const m = 0.5 * (lo + hi);
      if (fluid(ctr[0] + n[0] * m, ctr[1] + n[1] * m, ctr[2] + n[2] * m)) lo = m; else hi = m;
    }
    // Measured from the cell centre (where the unknowns are), which came out closer than from the centroid (cylinder
    // at Re 20: drag 1.4 % low against 2.2 % at 20 cells across).
    const t = 0.5 * (lo + hi), mid = [o[0] + (i + 0.5) * h[0], o[1] + (j + 0.5) * h[1], o[2] + (kk + 0.5) * h[2]];
    let d = 0;
    for (let a = 0; a < 3; a++) if (two[a]) d += (ctr[a] + n[a] * t - mid[a]) * n[a];
    wallD[c] = Math.max(d, 0.05 * Math.min(...h.filter((_, a) => two[a])));
  }
  const solid = new Uint8Array(N);
  for (let c = 0; c < N; c++) if (blocked(c)) solid[c] = 1;
  g.solid = solid;
  g.cut = { vol, open, wallA, wallN, wallD };
  return g.cut;
}
