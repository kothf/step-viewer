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
  /** Points (m) in the fluid that start the region beside the lids: the air of a closed enclosure (FR-FHT-003). */
  seeds?: readonly (readonly [number, number, number])[];
  /** More splitting (cell centre and size in m): the band about a porous body's surface (FR-FBC-007). */
  refine?: (x: number, y: number, z: number, size: number) => boolean;
  /** The same solid test casting along each axis (absent = `solid`): lines of points along that axis use it. */
  along?: readonly (((x: number, y: number, z: number) => boolean) | undefined)[];
  /** Levels past `wallLevel` a cut cell whose fluid lies in pieces (a wall thinner than the cell) may be split; 0 = none. */
  thin?: number;
  /** Does a wall pass through this box (m)? Asked before the corner samples, which miss a wall thinner than a cell. */
  cut?: (lo: number[], hi: number[]) => boolean;
  /** See `MeshOptions.thinClose`. */
  thinClose?: boolean;
  /** Levels `refine` may split to (default the wall level). */
  maxLevel?: number;
  /** Wall crossings of a line along an axis (m), for the thin-wall test: see `MeshOptions.crossings`. */
  crossings?: (axis: number, p: readonly number[], a: number, b: number) => number;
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
  /** With porous bodies: each body's share of each cell's fluid (one array per body). */
  porous?: Float64Array[];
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
  const fluidOf = (s: (x: number, y: number, z: number) => boolean) => (x: number, y: number, z: number) => {
    if (s(x, y, z)) return false;
    for (let i = 0; i < lids.length; i++) {
      const l = lids[i], d = (x - l.o[0]) * l.n[0] + (y - l.o[1]) * l.n[1] + (z - l.o[2]) * l.n[2];
      if (d > 0 && d < thick && plate[i](x - d * l.n[0], y - d * l.n[1], z - d * l.n[2])) return false;
    }
    return true;
  };
  const fluid = fluidOf(solid), lines = o.along?.map(s => s ? fluidOf(s) : undefined);
  const openings: Opening[] = lids.map((l, i) => ({ o: l.o, n: l.n, within: on[i] }));
  const mesh = buildMesh(regionBox(o), { fluid, lines, openings, region: true, wallLevel: o.wallLevel ?? 1, k: o.k, seeds: o.seeds,
    refine: o.refine, maxLevel: o.refine ? Math.max(1, o.wallLevel ?? 1, o.maxLevel ?? 0) : undefined, thin: o.thin, thinClose: o.thinClose, cut: o.cut, crossings: o.crossings });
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
/**
 * Smaller cells about a small body (mm): cells that meet the box grown by `pad` are split until they are no larger
 * than `size`. A heat-making part smaller than a wall cell has no flow of its own on the grid otherwise.
 */
export interface FineBox { lo: readonly number[]; hi: readonly number[]; size: number; pad: number }
/** Levels below the root cells that fine boxes may ask for. */
export const FINE_LEVELS = 6;

/** Levels a cut cell holding a thin wall (fluid on both sides) may be split past the wall level before it is closed (default for assemblies). */
export const THIN_LEVELS = 3;

/** The root cell (m) `modelRegion` uses: `opt.h`, else the smallest lid's diameter / `cells` (4), else the box / 16. */
export function regionCell(lo: readonly number[], hi: readonly number[], lids: readonly LidLoop[], opt: { cells?: number; h?: number } = {}): number {
  const mm = 1e-3;
  let h = opt.h ?? Infinity;
  if (opt.h === undefined) {
    for (const l of lids) h = Math.min(h, 2 * l.r * mm / (opt.cells ?? 4));
    if (!(h < Infinity)) h = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) * mm / 16;
  }
  return h;
}

export function modelRegion(tris: Float64Array, lo: readonly number[], hi: readonly number[], lids: readonly LidLoop[], opt: { cells?: number; wallLevel?: number; h?: number; k?: number; seeds?: readonly (readonly number[])[]; porous?: readonly Float64Array[]; parts?: readonly Float64Array[]; thin?: number; /** Cells holding a wall thinner than themselves are left out, not split: the quick region check. */ close?: boolean; fine?: readonly FineBox[] } = {}): FlowRegion {
  const body = solidOf(tris, opt.parts), mm = 1e-3;
  const pbs = (opt.porous ?? []).map(t => new MeshBody(t));
  const h = regionCell(lo, hi, lids, opt);
  const solid = (x: number, y: number, z: number) => body.inside(x / mm, y / mm, z / mm);
  // the same body casting along the other axes, for lines of points along them (as the desktop app's grid)
  const along = body instanceof MeshBody ? [0, 1, 2].map(a => {
    if (a === body.rayAxis || hi[a] <= lo[a]) return undefined;
    const b = new MeshBody(tris, a);
    return (x: number, y: number, z: number) => b.inside(x / mm, y / mm, z / mm);
  }) : undefined;
  const made: Lid[] = lids.map(l => {
    const on = lidWithin(l, 1e-6 * l.r), plate = lidWithin(l, h / mm);
    return {
      o: [l.o[0] * mm, l.o[1] * mm, l.o[2] * mm], n: l.n,
      within: (x, y, z) => on(x / mm, y / mm, z / mm), cover: (x, y, z) => plate(x / mm, y / mm, z / mm),
    };
  });
  // FR-FBC-007: cells within a root cell of a porous body's surface are split, so no change of cell size touches a
  // cell the surface cuts (a partly porous cell beside smaller ones drove cross-flows of 40 % of the speed)
  const fine = opt.fine ?? [], hm = h / mm;
  const fineLevel = fine.length ? Math.min(FINE_LEVELS, Math.max(0, ...fine.map(f => Math.ceil(Math.log2(hm / f.size) - 1e-9)))) : 0;
  const refine = pbs.length || fineLevel > 0 ? (x: number, y: number, z: number, size: number) => {
    const s = size / mm, c = [x / mm, y / mm, z / mm];
    if (pbs.length && s > hm / 2 * 1.0001) {
      const r = s / 2 + hm, a = [c[0] - r, c[1] - r, c[2] - r], b = [c[0] + r, c[1] + r, c[2] + r];
      if (pbs.some(p => p.hint(a, b) !== null)) return true;
    }
    for (const f of fine) {
      if (s <= f.size * 1.0001) continue;
      const r = s / 2 + f.pad;
      if (c[0] + r > f.lo[0] && c[0] - r < f.hi[0] && c[1] + r > f.lo[1] && c[1] - r < f.hi[1] && c[2] + r > f.lo[2] && c[2] - r < f.hi[2]) return true;
    }
    return false;
  } : undefined;
  // thin walls (assemblies: a case round a board): split past the wall level, and ask the body before the corner samples
  const thin = opt.thin ?? ((opt.parts?.length ?? 0) > 1 ? THIN_LEVELS : 0);
  const rg = internalRegion(solid, made, { lo: [lo[0] * mm, lo[1] * mm, lo[2] * mm], hi: [hi[0] * mm, hi[1] * mm, hi[2] * mm], h, wallLevel: opt.wallLevel ?? 1, k: opt.k, refine, maxLevel: fineLevel || undefined, along, thin, thinClose: opt.close, cut: thin || opt.close ? (a, b) => body.hint(a.map(v => v / mm), b.map(v => v / mm)) !== null : undefined, crossings: thin || opt.close ? (axis, p, a, b) => body.crossings(axis, [p[0] / mm, p[1] / mm, p[2] / mm], a / mm, b / mm) : undefined, seeds: opt.seeds?.map(p => seedPoint(body, p, h / mm).map(v => v * mm) as [number, number, number]) });
  if (pbs.length) rg.porous = porousShares(rg.mesh, pbs, solid, opt.k ?? 8);
  return rg;
}

/** What a point-in-solid test needs. */
export interface Solid { inside(x: number, y: number, z: number): boolean; hint(lo: ArrayLike<number>, hi: ArrayLike<number>): unknown; /** Surface crossings of the line along `axis` through p strictly between a and b. */ crossings(axis: number, p: ArrayLike<number>, a: number, b: number): number }

/**
 * The solid of a triangle soup (mm). With `parts` (each body's own closed triangles, as an assembly's components
 * come) a point is solid when any body holds it: one count of crossings over bodies that touch or overlap reads a
 * point inside two of them as air.
 */
export function solidOf(tris: Float64Array, parts?: readonly Float64Array[]): Solid {
  if (!parts || parts.length < 2) { const b = new MeshBody(tris); return Object.assign(b, { crossings: (axis: number, p: ArrayLike<number>, lo: number, hi: number) => b.hitsIn(axis, p, lo, hi).length }); }
  const bodies = parts.map(t => new MeshBody(t));
  return {
    inside: (x, y, z) => { for (const b of bodies) if (b.inside(x, y, z)) return true; return false; },
    hint: (lo, hi) => { for (const b of bodies) { const h = b.hint(lo, hi); if (h) return h; } return null; },
    crossings: (axis, p, lo, hi) => { let n = 0; for (const b of bodies) n += b.hitsIn(axis, p, lo, hi).length; return n; },
  };
}

/**
 * Each porous body's share of each cell's fluid: k³ samples over the cell's box, those not in the solid counted,
 * and of them the ones inside the body. A cell the body's surface does not reach is wholly in or out of it.
 */
export function porousShares(m: FlowMesh, bodies: readonly MeshBody[], solid: (x: number, y: number, z: number) => boolean, k: number): Float64Array[] {
  const mm = 1e-3;
  return bodies.map(b => {
    const out = new Float64Array(m.nc);
    for (let c = 0; c < m.nc; c++) {
      const x = m.cx[3 * c], y = m.cx[3 * c + 1], z = m.cx[3 * c + 2];
      const sx = m.cs[3 * c], sy = m.cs[3 * c + 1], sz = m.cs[3 * c + 2];
      const lo = [(x - sx / 2) / mm, (y - sy / 2) / mm, (z - sz / 2) / mm], hi = [(x + sx / 2) / mm, (y + sy / 2) / mm, (z + sz / 2) / mm];
      if (b.hint(lo, hi) === null) { out[c] = b.inside(x / mm, y / mm, z / mm) ? 1 : 0; continue; }
      let fl = 0, in_ = 0;
      for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) for (let l = 0; l < k; l++) {
        const px = x + ((i + 0.5) / k - 0.5) * sx, py = y + ((j + 0.5) / k - 0.5) * sy, pz = z + ((l + 0.5) / k - 0.5) * sz;
        if (solid(px, py, pz)) continue;
        fl++;
        if (b.inside(px / mm, py / mm, pz / mm)) in_++;
      }
      out[c] = fl ? in_ / fl : 0;
    }
    return out;
  });
}

/**
 * A seed as a point (mm), or as a point on a face and the way into the air off it (6 numbers): then the point
 * three quarters of a root cell `h` (mm) off the face, or less when solid comes first, so it lies in a kept cell.
 */
export function seedPoint(body: Solid, p: readonly number[], h: number): [number, number, number] {
  if (p.length < 6) return [p[0], p[1], p[2]];
  let t = 0;
  for (let k = 1; k <= 6; k++) {
    const s = k * h / 8;
    if (body.inside(p[0] + s * p[3], p[1] + s * p[4], p[2] + s * p[5])) break;
    t = s;
  }
  // nothing but solid off the face: half way to the first sample
  if (!t) t = h / 16;
  return [p[0] + t * p[3], p[1] + t * p[4], p[2] + t * p[5]];
}

/**
 * FR-FHT-003: where the air of a closed enclosure may be, from a click on the model at `p` (mm) seen along `d` (the
 * view direction, unit): first the air behind the wall the click is on (a closed box seen from outside), then the air
 * in front of it (an inside face seen through a section). Each candidate lies half way across its gap of air, at
 * most a fifth of the model's size `size` (mm) in, so it stays in the air on any grid. A candidate with no air before
 * the model's end is left out of the first kind.
 */
export function airSeeds(body: Solid, p: readonly number[], d: readonly number[], size: number): [number, number, number][] {
  const step = size / 2000, n = 4000, at = (t: number) => [p[0] + t * d[0], p[1] + t * d[1], p[2] + t * d[2]] as [number, number, number];
  const solid = (t: number) => { const q = at(t); return body.inside(q[0], q[1], q[2]); };
  const out: [number, number, number][] = [];
  // behind the wall: into the solid, through it, then across the air to the next solid
  let k = 1;
  while (k < 40 && !solid(k * step)) k++;
  if (k < 40) {
    while (k < n && solid(k * step)) k++;
    const a = k * step;
    while (k < n && !solid(k * step)) k++;
    if (k < n) out.push(at(a + Math.min((k * step - a) / 2, size / 5)));
  }
  // in front of the face: back along the view ray to the next solid
  k = 1;
  while (k < n && !solid(-k * step)) k++;
  out.push(at(-Math.min(k * step / 2, size / 5)));
  return out;
}

/**
 * FR-FHT-001: which triangles (mm) the fluid region wets. The middle is moved a tenth of a root cell (`h` m) off the
 * face, out of the solid; it must lie in a fluid cell whose fluid centre it sees with no solid between (a cut cell
 * reaching past a thin wall into the air outside does not wet that outside). 1 = wetted, per triangle.
 */
export function wetTriangles(m: FlowMesh, tris: Float64Array, h: number, parts?: readonly Float64Array[]): Uint8Array {
  const body = solidOf(tris, parts), n = Math.floor(tris.length / 9), out = new Uint8Array(n), mm = 1e-3, d = 0.1 * h / mm, e = 1e-4 * h / mm;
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
