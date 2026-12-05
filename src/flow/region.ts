// Flow analysis (docs/FRS-flow.md, FL1): the internal fluid region. The model is a solid test; lids close its
// openings; the fluid is what the lids reach inside the model (FR-FSTU-010/011), and a region that runs on to the
// outside is a leak (FR-FSTU-012).

import { buildMesh, cellAt, type FlowMesh, type Opening } from "./mesh";
import { MeshBody } from "../sim/body";
import { lidWithin, type LidLoop } from "./lids";

/** A flat lid on an opening of the model. */
export interface Lid {
  /** A point on the lid (m) and the unit normal out of the model's cavity. */
  o: readonly [number, number, number]; n: readonly [number, number, number];
  /** A round lid's radius about `o`, or a test of the points of the lid's plane. */
  r?: number; within?: (x: number, y: number, z: number) => boolean;
  /** With `within`: the same test for the lid grown by a root cell over the rim (the plate that closes the opening). */
  cover?: (x: number, y: number, z: number) => boolean;
}

export interface RegionOptions {
  /** The model's box (m). */
  lo: readonly [number, number, number]; hi: readonly [number, number, number];
  /** Root cell size (m) and how many times cells at walls are halved. */
  h: number; wallLevel?: number;
  /** Samples per direction for cut cells; default 8. */
  k?: number;
}

export interface FlowRegion {
  mesh: FlowMesh;
  /** Fluid volume (m³), each lid's open area (m²) and centre. */
  volume: number; lidArea: number[]; lidCentre: [number, number, number][];
  /** Cell centres from a lid to the outside when the region is not closed (3 per point). */
  leak?: Float64Array;
  /** Closed pockets no lid reaches, and their volume. */
  pockets: number; pocketVolume: number;
  /** Lids (indices) whose fluid no other lid reaches. */
  alone: number[];
}

/** The box of root cells around a model: two cells of room on every side, shifted so that planes of the model do not fall on cell faces. */
export function regionBox(o: RegionOptions) {
  const n: [number, number, number] = [0, 0, 0], org: [number, number, number] = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    n[a] = Math.ceil((o.hi[a] - o.lo[a]) / o.h) + 5;
    org[a] = o.lo[a] - (2.37 + 0.11 * a) * o.h;
  }
  return { n, h: [o.h, o.h, o.h] as [number, number, number], o: org };
}

/** Finds the fluid region of a model closed by lids and makes its grid. */
export function internalRegion(solid: (x: number, y: number, z: number) => boolean, lids: readonly Lid[], o: RegionOptions): FlowRegion {
  const round = (l: Lid, more: number) => (x: number, y: number, z: number) => {
    const dx = x - l.o[0], dy = y - l.o[1], dz = z - l.o[2], d = dx * l.n[0] + dy * l.n[1] + dz * l.n[2];
    return dx * dx + dy * dy + dz * dz - d * d <= ((l.r ?? Infinity) + more) ** 2;
  };
  const on = lids.map(l => l.within ?? round(l, 0));
  // The lid as a plate: it also covers a root cell's width of the rim around the opening, or a cell at the rim
  // would hold fluid of both sides (inside the opening and outside beyond the wall's end).
  const plate = lids.map(l => l.cover ?? (l.within ? l.within : round(l, o.h)));
  // Beyond each lid a slab of no fluid, thicker than a root cell, so that no cell holds both of its sides.
  const thick = 2 * o.h;
  const fluid = (x: number, y: number, z: number) => {
    if (solid(x, y, z)) return false;
    for (let i = 0; i < lids.length; i++) {
      const l = lids[i], d = (x - l.o[0]) * l.n[0] + (y - l.o[1]) * l.n[1] + (z - l.o[2]) * l.n[2];
      if (d > 0 && d < thick && plate[i](x - d * l.n[0], y - d * l.n[1], z - d * l.n[2])) return false;
    }
    return true;
  };
  const openings: Opening[] = lids.map((l, i) => ({ o: l.o, n: l.n, within: on[i] }));
  const mesh = buildMesh(regionBox(o), { fluid, openings, region: true, wallLevel: o.wallLevel ?? 1, k: o.k });
  const lidArea = lids.map(() => 0), lidCentre = lids.map(() => [0, 0, 0] as [number, number, number]);
  for (let b = 0; b < mesh.nb; b++) {
    const i = mesh.bpatch[b] - 6;
    if (i < 0) continue;
    lidArea[i] += mesh.bA[b];
    for (let q = 0; q < 3; q++) lidCentre[i][q] += mesh.bA[b] * mesh.bx[3 * b + q];
  }
  lidCentre.forEach((c, i) => { if (lidArea[i]) for (let q = 0; q < 3; q++) c[q] /= lidArea[i]; });
  let volume = 0;
  for (let c = 0; c < mesh.nc; c++) volume += mesh.vol[c];
  return { mesh, volume, lidArea, lidCentre, leak: mesh.leak, pockets: mesh.pockets ?? 0, pocketVolume: mesh.pocketVolume ?? 0, alone: mesh.alone ?? [] };
}

/**
 * The fluid region of a model given as triangles in millimetres (the solver geometry of a part or assembly),
 * closed by lids found on its faces. The grid is in metres. `cells` = root cells across the smallest lid.
 */
export function modelRegion(tris: Float64Array, lo: readonly number[], hi: readonly number[], lids: readonly LidLoop[], opt: { cells?: number; wallLevel?: number; h?: number; k?: number } = {}): FlowRegion {
  const body = new MeshBody(tris), mm = 1e-3;
  let h = opt.h ?? Infinity;
  if (opt.h === undefined) {
    for (const l of lids) h = Math.min(h, 2 * l.r * mm / (opt.cells ?? 4));
    if (!(h < Infinity)) h = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * mm / 16;
  }
  const solid = (x: number, y: number, z: number) => body.inside(x / mm, y / mm, z / mm);
  const made: Lid[] = lids.map(l => {
    const on = lidWithin(l, 1e-6 * l.r), plate = lidWithin(l, h / mm);
    return {
      o: [l.o[0] * mm, l.o[1] * mm, l.o[2] * mm], n: l.n,
      within: (x, y, z) => on(x / mm, y / mm, z / mm), cover: (x, y, z) => plate(x / mm, y / mm, z / mm),
    };
  });
  return internalRegion(solid, made, { lo: [lo[0] * mm, lo[1] * mm, lo[2] * mm], hi: [hi[0] * mm, hi[1] * mm, hi[2] * mm], h, wallLevel: opt.wallLevel ?? 1, k: opt.k });
}

/**
 * FR-FHT-001: which triangles (mm) the fluid region wets. The middle is moved a tenth of a root cell (`h` m) off the
 * face, out of the solid; it must lie in a fluid cell whose fluid centre it sees with no solid between (a cut cell
 * reaching past a thin wall into the air outside does not wet that outside). 1 = wetted, per triangle.
 */
export function wetTriangles(m: FlowMesh, tris: Float64Array, h: number): Uint8Array {
  const body = new MeshBody(tris), n = Math.floor(tris.length / 9), out = new Uint8Array(n), mm = 1e-3, d = 0.1 * h / mm, e = 1e-4 * h / mm;
  for (let i = 0; i < n; i++) {
    const o = 9 * i, T = tris;
    const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (!(l > 0)) continue;
    nx /= l; ny /= l; nz /= l;
    const cx = (T[o] + T[o + 3] + T[o + 6]) / 3, cy = (T[o + 1] + T[o + 4] + T[o + 7]) / 3, cz = (T[o + 2] + T[o + 5] + T[o + 8]) / 3;
    if (body.inside(cx + e * nx, cy + e * ny, cz + e * nz)) { nx = -nx; ny = -ny; nz = -nz; }
    const px = cx + d * nx, py = cy + d * ny, pz = cz + d * nz;
    if (body.inside(px, py, pz)) continue;
    const c = cellAt(m, px * mm, py * mm, pz * mm);
    if (c < 0) continue;
    const fx = m.fluidC[3 * c] / mm, fy = m.fluidC[3 * c + 1] / mm, fz = m.fluidC[3 * c + 2] / mm;
    let clear = true;
    for (let k = 1; k < 8 && clear; k++) { const s = k / 8; if (body.inside(px + s * (fx - px), py + s * (fy - py), pz + s * (fz - pz))) clear = false; }
    if (clear) out[i] = 1;
  }
  return out;
}
