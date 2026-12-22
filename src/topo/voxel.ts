// Topology optimisation (docs/FRS-topology.md FR-TOP-003..006): a part and its study's supports and loads as a
// voxel problem. Elements whose centre lies inside the part are designed; elements carrying a held or loaded
// node are kept solid. Supports and loads are put on the live nodes nearest their faces (`nearNodes`),
// so a staircase grid still holds and loads the faces the study names. Anything a voxel grid cannot carry
// honestly is refused with a code, never approximated silently.
import { MeshBody } from "../sim/body";
import type { StudyProblem } from "../sim/run";
import type { TopoProblem } from "./simp";
import { nearHole, roundHoles, type RoundHole } from "./holes";

/** Supports and loads look for live nodes within this many cells along their faces' normals, */
export const RADIUS = 1.5;
/** and take those no more than this many cells farther along it than the nearest (one layer of nodes). */
export const LAYER = 0.35;
/** Rings of kept material around round holes: tried as these shares of the hole radius, widest first. */
export const RING_STEPS = [0.5, 0.25, 0];
/** The rings and other kept cells together take at most this share of what the target keeps. */
export const RING_SHARE = 0.4;
/** Milling: cells of kept material behind supports, loads and kept faces. */
export const MILL_KEPT = 3;

export type TopoCode =
  | "E-TOP-EMPTY" // no element lies inside the part at this size
  | "E-TOP-SUPPORT" // a support the voxel grid cannot carry (springs, hinges, moved, tilted sliding, edges/points)
  | "E-TOP-LOAD" // a load other than a force or pressure on faces
  | "E-TOP-BODYLOAD" // gravity, spin, inertia relief, thermal, connectors or masses
  | "E-TOP-NOSUPPORT"
  | "E-TOP-NOLOAD"
  | "E-TOP-MISS" // a support or load reached no node
  | "E-TOP-KEEP"; // the faces kept solid already hold the share to keep

export interface TopoProblemItem { code: TopoCode; id?: string }

export interface VoxelGrid {
  nx: number; ny: number; nz: number;
  h: number;
  /** Corner of node (0, 0, 0). */
  o: [number, number, number];
}

export interface Voxelised {
  grid: VoxelGrid;
  problem: TopoProblem | null;
  problems: TopoProblemItem[];
  /** Live elements, and those kept solid next to supports and loads. */
  live: number;
  kept: number;
  /** Round holes found under supports, loads and keep items, and the cells their rings added. */
  holes: number;
  rings: number;
  /** Sum of the nodal forces (N): equals the study's applied force. */
  applied: [number, number, number];
}

/** A grid over the part's box of about `budget` live elements (two tries: the first guess counts the box, not the part). */
export function gridFor(body: MeshBody, budget: number): { grid: VoxelGrid; inside: Uint8Array } {
  const lo = body.lo, hi = body.hi, span = [0, 1, 2].map((a) => Math.max(hi[a] - lo[a], 1e-9));
  let h = Math.cbrt((span[0] * span[1] * span[2]) / budget);
  let out = mark(body, lo, span, h);
  let n = count(out.inside);
  if (n > 0 && (n < 0.7 * budget || n > 1.3 * budget)) {
    h *= Math.cbrt(n / budget);
    out = mark(body, lo, span, h);
    n = count(out.inside);
  }
  // A part thinner than a cell somewhere still needs one: halve the cell until something is inside.
  for (let k = 0; n === 0 && k < 4; k++) { h /= 2; out = mark(body, lo, span, h); n = count(out.inside); }
  return out;
}

function count(a: Uint8Array): number { let n = 0; for (let i = 0; i < a.length; i++) n += a[i]; return n; }

function mark(body: MeshBody, lo: number[], span: number[], h: number): { grid: VoxelGrid; inside: Uint8Array } {
  const nx = Math.max(1, Math.ceil(span[0] / h)), ny = Math.max(1, Math.ceil(span[1] / h)), nz = Math.max(1, Math.ceil(span[2] / h));
  const o: [number, number, number] = [lo[0] - (nx * h - span[0]) / 2, lo[1] - (ny * h - span[1]) / 2, lo[2] - (nz * h - span[2]) / 2];
  const inside = new Uint8Array(nx * ny * nz);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
    if (body.inside(o[0] + (i + 0.5) * h, o[1] + (j + 0.5) * h, o[2] + (k + 0.5) * h)) inside[i + nx * (j + ny * k)] = 1;
  return { grid: { nx, ny, nz, h, o }, inside };
}

/** Live nodes: corners of inside elements. */
function liveNodes(g: VoxelGrid, inside: Uint8Array): Uint8Array {
  const { nx, ny, nz } = g, mx = nx + 1, my = ny + 1, live = new Uint8Array(mx * my * (nz + 1));
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!inside[i + nx * (j + ny * k)]) continue;
    for (let c = 0; c < 8; c++) live[i + (c & 1) + mx * (j + ((c >> 1) & 1) + my * (k + (c >> 2)))] = 1;
  }
  return live;
}

/**
 * Points on the triangles at most h/2 apart with the area each stands for, and each triangle's unit normal
 * (from its winding, outward on a closed part).
 */
export function facePoints(tris: ArrayLike<number>, h: number): { p: number[]; w: number[]; n: number[] } {
  const p: number[] = [], w: number[] = [], n: number[] = [];
  for (let t = 0; t + 8 < tris.length; t += 9) {
    const ax = tris[t], ay = tris[t + 1], az = tris[t + 2];
    const ux = tris[t + 3] - ax, uy = tris[t + 4] - ay, uz = tris[t + 5] - az;
    const vx = tris[t + 6] - ax, vy = tris[t + 7] - ay, vz = tris[t + 8] - az;
    const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, c = Math.hypot(cx, cy, cz);
    if (c === 0) continue;
    const area = c / 2, longest = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz));
    const m = Math.max(1, Math.ceil(longest / (h / 2)));
    // m² equal sub-triangles; their centroids carry area / m² each.
    const share = area / (m * m);
    for (let a = 0; a < m; a++) for (let b = 0; b < m - a; b++) {
      for (const up of b < m - a - 1 ? [0, 1] : [0]) {
        const s = up ? (a + 2 / 3) / m : (a + 1 / 3) / m, r = up ? (b + 2 / 3) / m : (b + 1 / 3) / m;
        p.push(ax + s * ux + r * vx, ay + s * uy + r * vy, az + s * uz + r * vz);
        w.push(share);
        n.push(cx / c, cy / c, cz / c);
      }
    }
  }
  return { p, w, n };
}

/**
 * The live nodes that stand for a face point with unit normal n: within one cell of it across the face, and in the
 * node layer nearest it along the normal (no more than LAYER cells beyond the nearest); weights sum to 1.
 */
function nearNodes(g: VoxelGrid, live: Uint8Array, x: number, y: number, z: number, nx0: number, ny0: number, nz0: number, out: number[], wt: number[]): void {
  out.length = 0; wt.length = 0;
  const { nx, ny, nz, h, o } = g, mx = nx + 1, my = ny + 1;
  const fi = (x - o[0]) / h, fj = (y - o[1]) / h, fk = (z - o[2]) / h;
  const dn: number[] = [];
  let dmin = Infinity;
  for (let k = Math.max(0, Math.ceil(fk - RADIUS)); k <= Math.min(nz, Math.floor(fk + RADIUS)); k++)
    for (let j = Math.max(0, Math.ceil(fj - RADIUS)); j <= Math.min(ny, Math.floor(fj + RADIUS)); j++)
      for (let i = Math.max(0, Math.ceil(fi - RADIUS)); i <= Math.min(nx, Math.floor(fi + RADIUS)); i++) {
        const q = i + mx * (j + my * k);
        if (!live[q]) continue;
        const dx = i - fi, dy = j - fj, dz = k - fk, an = Math.abs(dx * nx0 + dy * ny0 + dz * nz0);
        const at = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - an * an));
        if (at > 1 || an > RADIUS) continue;
        out.push(q); wt.push(1.001 - at); dn.push(an);
        if (an < dmin) dmin = an;
      }
  let n = 0, sum = 0;
  for (let a = 0; a < out.length; a++) if (dn[a] <= dmin + LAYER) { out[n] = out[a]; wt[n] = wt[a]; sum += wt[n]; n++; }
  out.length = n; wt.length = n;
  for (let a = 0; a < n; a++) wt[a] /= sum;
}

/** The axis a set of normals all lie along (within 1°), or -1. */
function alongAxis(n: number[]): number {
  if (!n.length) return -1;
  for (let a = 0; a < 3; a++) {
    let ok = true;
    for (let t = a; t < n.length; t += 3) if (Math.abs(n[t]) < 0.9998) { ok = false; break; }
    if (ok) return a;
  }
  return -1;
}

/**
 * The study's supports and loads on a voxel grid of the body (`budget` live elements). Kept elements: every live
 * element with a held or loaded node. E0 in MPa, lengths in mm, forces in N.
 */
export function voxelise(body: MeshBody, pb: StudyProblem, E0: number, nu: number, budget: number, ids: { supports: string[]; loads: string[] } = { supports: [], loads: [] }, keep: ArrayLike<number>[] = [], opts: { target?: number; wall?: number } = {}): Voxelised {
  const problems: TopoProblemItem[] = [];
  if (pb.gravity || pb.spin || pb.relief || pb.thermo || pb.connectors?.length || pb.masses?.length || pb.flowp?.length)
    problems.push({ code: "E-TOP-BODYLOAD" });
  const { grid, inside } = gridFor(body, budget);
  const { nx, ny, nz, h } = grid, ne = nx * ny * nz, nn = (nx + 1) * (ny + 1) * (nz + 1);
  const live = liveNodes(grid, inside);
  const held = new Uint8Array(3 * nn), f = new Float64Array(3 * nn), touched = new Uint8Array(nn);
  const near: number[] = [], wt: number[] = [];
  let nLive = 0;
  for (let e = 0; e < ne; e++) nLive += inside[e];
  if (!nLive) problems.push({ code: "E-TOP-EMPTY" });

  pb.fixed.forEach((s, at) => {
    const id = ids.supports[at];
    const mode = s.mode ?? "fixed";
    if (s.spring || s.value || s.lines?.length || s.points?.length || mode === "hinge" || mode === "tangent") { problems.push({ code: "E-TOP-SUPPORT", id }); return; }
    const fp = facePoints(s.tris, h);
    let dirs: boolean[];
    if (mode === "fixed") dirs = [true, true, true];
    else if (mode === "dirs") dirs = [...(s.dirs ?? [true, true, true])];
    else {
      const a = alongAxis(fp.n);
      if (a < 0) { problems.push({ code: "E-TOP-SUPPORT", id }); return; }
      dirs = [a === 0, a === 1, a === 2];
    }
    let hit = 0;
    for (let t = 0; t < fp.w.length; t++) {
      nearNodes(grid, live, fp.p[3 * t], fp.p[3 * t + 1], fp.p[3 * t + 2], fp.n[3 * t], fp.n[3 * t + 1], fp.n[3 * t + 2], near, wt);
      for (const q of near) { touched[q] = 1; hit++; for (let d = 0; d < 3; d++) if (dirs[d]) held[3 * q + d] = 1; }
    }
    if (!hit) problems.push({ code: "E-TOP-MISS", id });
  });

  const applied: [number, number, number] = [0, 0, 0];
  pb.loads.forEach((l, at) => {
    const id = ids.loads[at];
    if (l.moment || l.lines?.length || l.points?.length || l.torque || l.bearing || l.hydro || l.field) { problems.push({ code: "E-TOP-LOAD", id }); return; }
    const fp = facePoints(l.tris, h);
    let area = 0;
    for (const w of fp.w) area += w;
    if (!area) { problems.push({ code: "E-TOP-MISS", id }); return; }
    let hit = 0;
    for (let t = 0; t < fp.w.length; t++) {
      const px = fp.p[3 * t], py = fp.p[3 * t + 1], pz = fp.p[3 * t + 2];
      const F = [0, 0, 0];
      if (l.force) for (let d = 0; d < 3; d++) F[d] += (l.force[d] * fp.w[t]) / area;
      if (l.pressure) for (let d = 0; d < 3; d++) F[d] -= l.pressure * fp.w[t] * fp.n[3 * t + d];
      nearNodes(grid, live, px, py, pz, fp.n[3 * t], fp.n[3 * t + 1], fp.n[3 * t + 2], near, wt);
      if (!near.length) continue;
      hit++;
      for (let a = 0; a < near.length; a++) {
        const q = near[a];
        touched[q] = 1;
        for (let d = 0; d < 3; d++) { f[3 * q + d] += F[d] * wt[a]; applied[d] += F[d] * wt[a]; }
      }
    }
    if (!hit) problems.push({ code: "E-TOP-MISS", id });
  });
  // Faces kept solid: their nearest nodes count as touched.
  for (const tris of keep) {
    const fp = facePoints(tris, h);
    for (let t = 0; t < fp.w.length; t++) {
      nearNodes(grid, live, fp.p[3 * t], fp.p[3 * t + 1], fp.p[3 * t + 2], fp.n[3 * t], fp.n[3 * t + 1], fp.n[3 * t + 2], near, wt);
      for (const q of near) touched[q] = 1;
    }
  }
  if (!pb.fixed.length) problems.push({ code: "E-TOP-NOSUPPORT" });
  if (!pb.loads.length) problems.push({ code: "E-TOP-NOLOAD" });

  // Kept: live elements with a held or loaded corner.
  const kind = new Uint8Array(ne), mx = nx + 1, my = ny + 1;
  let kept = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const e = i + nx * (j + ny * k);
    if (!inside[e]) continue;
    kind[e] = 1;
    for (let c = 0; c < 8; c++) if (touched[i + (c & 1) + mx * (j + ((c >> 1) & 1) + my * (k + (c >> 2)))]) { kind[e] = 2; kept++; break; }
  }
  // A thicker kept wall (milling): one cell of 8-node elements reads far too stiff in bending, so the result
  // would hang a face on a skin that bends in the real part.
  for (let step = 1; step < (opts.wall ?? 1); step++) {
    const add: number[] = [];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const e = i + nx * (j + ny * k);
      if (kind[e] !== 1) continue;
      if ((i > 0 && kind[e - 1] === 2) || (i < nx - 1 && kind[e + 1] === 2) || (j > 0 && kind[e - nx] === 2) || (j < ny - 1 && kind[e + nx] === 2)
        || (k > 0 && kind[e - nx * ny] === 2) || (k < nz - 1 && kind[e + nx * ny] === 2)) add.push(e);
    }
    for (const e of add) kind[e] = 2;
    kept += add.length;
  }
  // Round holes under a support, a load or a keep item stay whole: a ring of material half the hole's
  // radius wide is kept around each, narrower when the rings would take most of what may be kept.
  const holes: RoundHole[] = [];
  for (const s of pb.fixed) holes.push(...roundHoles(s.tris));
  for (const l of pb.loads) holes.push(...roundHoles(l.tris));
  for (const tris of keep) holes.push(...roundHoles(tris));
  let rings = 0;
  if (holes.length) {
    const room = (opts.target ?? 1) * RING_SHARE * nLive;
    for (const share of RING_STEPS) {
      const add: number[] = [];
      for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const e = i + nx * (j + ny * k);
        if (kind[e] !== 1) continue;
        const x = grid.o[0] + (i + 0.5) * h, y = grid.o[1] + (j + 0.5) * h, z = grid.o[2] + (k + 0.5) * h;
        for (const hl of holes) if (nearHole(hl, x, y, z, Math.max(h, share * hl.r), h / 2)) { add.push(e); break; }
      }
      // The narrowest ring (one cell) is kept whatever the room: a kept hole never loses its wall.
      if (kept + add.length > room && share !== RING_STEPS[RING_STEPS.length - 1]) continue;
      for (const e of add) kind[e] = 2;
      kept += add.length; rings = add.length;
      break;
    }
  }
  const problem: TopoProblem | null = problems.length ? null : { nx, ny, nz, h, E0, nu, kind, held, f };
  return { grid, problem, problems, live: nLive, kept, applied, holes: holes.length, rings };
}
