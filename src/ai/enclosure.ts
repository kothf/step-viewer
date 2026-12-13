// Board in enclosure (docs/FRS-ai.md AI6, FR-AI-042): clearance between a board, the parts on it and the enclosure,
// parts entering the enclosure, and what stands under each mounting hole. Works on the meshes the assembly shows.
// Limits named at the start: the board lies square to X, Y or Z; a part wholly inside an enclosure wall (no faces
// crossing) is not found; distances are measured on the display meshes (chord error of the import's quality).
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { PartData } from "../topology";
import { penetrates } from "../asm/clash";

export type V3 = [number, number, number];
export interface EncMesh { geo: THREE.BufferGeometry; m: THREE.Matrix4; data: PartData }
export interface EncComp { id: string; name: string; meshes: EncMesh[] }
export interface EncRoles { board: string; enclosure: string[] }

export interface Plate {
  /** Axis index the board lies square to, and the faces' offsets along it (mm). */
  axis: 0 | 1 | 2; top: number; bottom: number; t: number;
  /** +1 = the enclosure's floor is on the side of `bottom` (lower offset), −1 = on the side of `top`. */
  down: 1 | -1;
  centre: V3;
}
export type HoleStatus = "seated" | "short" | "needs" | "none";
export interface HoleCheck {
  /** Hole centre on the board face looking at the floor (world mm), its diameter, the screw that fits. */
  at: V3; d: number; screw: string;
  /** Room between the board and what is under the hole (mm), null = nothing under it. */
  h: number | null; status: HoleStatus;
}
export type EncLevel = "critical" | "warning";
export interface EncFinding {
  level: EncLevel; kind: "clash" | "gap" | "edge";
  comp: string; name: string;
  /** Gap (mm) and the two nearest points (on the component, on the enclosure); a clash has no gap, and its point twice = where it goes through. */
  d: number | null; pts: [V3, V3] | null;
}
export interface EncResult {
  plate: Plate; findings: EncFinding[]; holes: HoleCheck[];
  /** Smallest gap of any board-side component, the board's own edge gap, the tallest part and the room above it. */
  nearest: { name: string; d: number; pts: [V3, V3] } | null;
  edge: { d: number; pts: [V3, V3] } | null;
  tallest: { name: string; h: number; room: number | null; at: V3 } | null;
  /** Room between the board and the floor at the board's middle (mm), null = no floor under it. */
  floor: number | null;
}

/** Fine clearance holes (ISO 273) → the screw; the largest screw whose hole is not wider than the one found. */
const SCREWS: [number, string][] = [[1.8, "M1.6"], [2.2, "M2"], [2.7, "M2.5"], [3.2, "M3"], [4.3, "M4"], [5.3, "M5"]];
export function screwFor(d: number): string {
  let s = "";
  for (const [hole, name] of SCREWS) if (hole <= d + 0.05) s = name;
  return s;
}

const bvhs = new WeakMap<THREE.BufferGeometry, MeshBVH>();
function bvhOf(g: THREE.BufferGeometry): MeshBVH {
  const own = (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree;
  if (own) return own;
  let b = bvhs.get(g);
  if (!b) { b = new MeshBVH(g, { indirect: true } as never); bvhs.set(g, b); }
  return b;
}
const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);

function worldBox(c: EncComp) {
  const b = new THREE.Box3();
  for (const x of c.meshes) {
    const bb = new THREE.Box3(vec(x.data.bboxMin), vec(x.data.bboxMax)).applyMatrix4(x.m);
    b.union(bb);
  }
  return b;
}

/**
 * The board plate: the two largest flat faces facing away from each other along one world axis, at most 6 mm apart
 * (the largest such pair wins). Null when the component has none.
 */
export function plateOf(c: EncComp): Omit<Plate, "down"> | null {
  type F = { axis: 0 | 1 | 2; s: number; off: number; area: number };
  const fs: F[] = [];
  const nm = new THREE.Matrix3();
  for (const x of c.meshes) {
    nm.getNormalMatrix(x.m);
    for (const f of x.data.faces) {
      if (f.type !== "plane" || !f.normal) continue;
      const n = vec(f.normal).applyMatrix3(nm).normalize(), p = vec(f.centroid).applyMatrix4(x.m);
      const a = [n.x, n.y, n.z].findIndex(q => Math.abs(q) > 0.999);
      if (a < 0) continue;
      const s = Math.sign([n.x, n.y, n.z][a]);
      fs.push({ axis: a as 0 | 1 | 2, s, off: [p.x, p.y, p.z][a], area: f.area });
    }
  }
  let best: { axis: 0 | 1 | 2; top: number; bottom: number; area: number } | null = null;
  for (const axis of [0, 1, 2] as const) {
    const up = fs.filter(f => f.axis === axis && f.s > 0).sort((a, b) => b.area - a.area)[0];
    if (!up) continue;
    const dn = fs.filter(f => f.axis === axis && f.s < 0 && up.off - f.off > 0.05 && up.off - f.off <= 6).sort((a, b) => b.area - a.area)[0];
    if (!dn) continue;
    const area = Math.min(up.area, dn.area);
    if (!best || area > best.area) best = { axis, top: up.off, bottom: dn.off, area };
  }
  if (!best) return null;
  const box = worldBox(c), mid = box.getCenter(new THREE.Vector3());
  const centre = v3(mid);
  centre[best.axis] = (best.top + best.bottom) / 2;
  return { axis: best.axis, top: best.top, bottom: best.bottom, t: best.top - best.bottom, centre };
}

/** First hit of a ray (world) on any of the meshes: its distance, or null. */
function rayHit(meshes: EncMesh[], o: V3, dir: V3, far = Infinity): number | null {
  let best: number | null = null;
  const inv = new THREE.Matrix4(), ray = new THREE.Ray();
  for (const x of meshes) {
    inv.copy(x.m).invert();
    ray.origin.set(o[0], o[1], o[2]).applyMatrix4(inv);
    // the direction through the linear part only, kept unscaled so the hit point maps back
    const end = vec(o).add(vec(dir)).applyMatrix4(inv);
    ray.direction.copy(end).sub(ray.origin).normalize();
    const hit = bvhOf(x.geo).raycastFirst(ray, THREE.DoubleSide);
    if (!hit) continue;
    const d = hit.point.clone().applyMatrix4(x.m).distanceTo(vec(o));
    if (d <= far && (best === null || d < best)) best = d;
  }
  return best;
}

/** Nearest points between two meshes (world): [distance, on a, on b], or null over `max`. */
function nearestPair(a: EncMesh, b: EncMesh, max: number): [number, V3, V3] | null {
  const ba = bvhOf(a.geo), m = new THREE.Matrix4().copy(a.m).invert().multiply(b.m);
  const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  const hit = ba.closestPointToGeometry(b.geo, m, t1, t2, 1e-4, max);
  if (!hit) return null;
  return [hit.distance, v3(t1.point.clone().applyMatrix4(a.m)), v3(t2.point.clone().applyMatrix4(b.m))];
}

/** The board's outline walls only (faces square to the board, no hole walls), as one world-coordinate mesh. */
/** Where a clashing component goes through the enclosure: the middle of its box where enclosure triangles cross it. */
function clashSpot(box: THREE.Box3, meshes: EncMesh[]): [V3, V3] | null {
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), tb = new THREE.Box3(), sum = new THREE.Vector3();
  let n = 0;
  for (const x of meshes) {
    const pos = x.geo.getAttribute("position"), idx = x.geo.getIndex(), nt = idx ? idx.count / 3 : pos.count / 3;
    for (let t = 0; t < nt; t++) {
      const k = (q: number) => idx ? idx.getX(3 * t + q) : 3 * t + q;
      a.fromBufferAttribute(pos, k(0)).applyMatrix4(x.m); b.fromBufferAttribute(pos, k(1)).applyMatrix4(x.m); c.fromBufferAttribute(pos, k(2)).applyMatrix4(x.m);
      tb.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c);
      if (!tb.intersectsBox(box)) continue;
      tb.intersect(box).getCenter(a);
      sum.add(a); n++;
    }
  }
  if (!n) return null;
  const p = v3(sum.divideScalar(n));
  return [p, p];
}

function edgeMesh(c: EncComp, axis: number): EncMesh | null {
  const pos: number[] = [];
  const nm = new THREE.Matrix3(), p = new THREE.Vector3();
  for (const x of c.meshes) {
    nm.getNormalMatrix(x.m);
    const P = x.data.positions, I = x.data.index;
    for (const f of x.data.faces) {
      if (isHole(f, x, axis)) continue;
      if (f.type === "plane") {
        const n = vec(f.normal ?? [0, 0, 0]).applyMatrix3(nm).normalize();
        if (Math.abs([n.x, n.y, n.z][axis]) > 0.1) continue;
      }
      for (let t = f.triStart; t < f.triStart + f.triCount; t++) for (let k = 0; k < 3; k++) {
        const i = I[t * 3 + k];
        p.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(x.m);
        pos.push(p.x, p.y, p.z);
      }
    }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  const data = { positions: new Float32Array(pos), faces: [], bboxMin: [0, 0, 0], bboxMax: [0, 0, 0] } as unknown as PartData;
  return { geo, m: new THREE.Matrix4(), data };
}

/** A round face of the board along its axis whose material is outside it (a hole), in the mesh's own coordinates. */
function isHole(f: PartData["faces"][number], x: EncMesh, axis: number): boolean {
  if (f.type !== "cylinder" || !f.axis || !f.radius || f.radius > 4) return false;
  const nm = new THREE.Matrix3().getNormalMatrix(x.m), a = vec(f.axis).applyMatrix3(nm).normalize();
  if (Math.abs([a.x, a.y, a.z][axis]) < 0.999) return false;
  // a hole goes all the way round (a rounded outline corner turns a quarter); split halves of one hole each cover
  // half, so the face's own sweep is not asked: its points must reach every twelfth of the turn around the axis,
  // counting all round faces of the board on the same axis line.
  return roundAll(x, f);
}

function roundAll(x: EncMesh, f: PartData["faces"][number]): boolean {
  const P = x.data.positions, I = x.data.index;
  const ax = vec(f.axis!).normalize(), c = vec(f.center);
  const u = new THREE.Vector3(1, 0, 0);
  if (Math.abs(u.dot(ax)) > 0.9) u.set(0, 1, 0);
  u.sub(ax.clone().multiplyScalar(u.dot(ax))).normalize();
  const w = ax.clone().cross(u);
  let bins = 0;
  for (const g of x.data.faces) {
    if (g.type !== "cylinder" || !g.axis || Math.abs((g.radius ?? 0) - f.radius!) > 1e-3) continue;
    const d = vec(g.center).sub(c);
    if (d.sub(ax.clone().multiplyScalar(d.dot(ax))).length() > 1e-3) continue;
    for (let t = g.triStart * 3; t < (g.triStart + g.triCount) * 3; t++) {
      const i = I[t], r = new THREE.Vector3(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).sub(c);
      const a = Math.atan2(r.dot(w), r.dot(u));
      bins |= 1 << Math.min(11, Math.floor(((a + Math.PI) / (2 * Math.PI)) * 12));
    }
  }
  return bins === 0xfff;
}

/** Mounting holes of the board (world centre on the plate's mid-plane, diameter), one per hole. */
export function holesOf(c: EncComp, plate: Omit<Plate, "down">): { c: V3; d: number }[] {
  const out: { c: V3; d: number }[] = [];
  for (const x of c.meshes) for (const f of x.data.faces) {
    if (!isHole(f, x, plate.axis)) continue;
    const w = v3(vec(f.center).applyMatrix4(x.m));
    w[plate.axis] = (plate.top + plate.bottom) / 2;
    const d = 2 * f.radius!;
    if (out.some(h => Math.hypot(h.c[0] - w[0], h.c[1] - w[1], h.c[2] - w[2]) < 0.1 && Math.abs(h.d - d) < 0.05)) continue;
    out.push({ c: w, d });
  }
  return out.sort((a, b) => a.c[0] - b.c[0] || a.c[1] - b.c[1] || a.c[2] - b.c[2]);
}

/** Components that are probably the board (thinnest plate) and the enclosure (largest box holding the board). */
export function guessRoles(comps: EncComp[]): EncRoles {
  let board = "", area = 0;
  for (const c of comps) {
    const p = plateOf(c);
    if (!p) continue;
    const b = worldBox(c), s = b.getSize(new THREE.Vector3()), e = [s.x, s.y, s.z];
    // a board is the plate alone: nothing of it stands far off its faces (a box's floor is a plate too)
    if (e[p.axis] > 1.5 * p.t + 0.5) continue;
    e.splice(p.axis, 1);
    const a = e[0] * e[1];
    if (e[0] >= 5 * p.t && e[1] >= 5 * p.t && a > area) { area = a; board = c.id; }
  }
  const bb = comps.find(c => c.id === board);
  const bBox = bb ? worldBox(bb) : null;
  const holds = comps.filter(c => c.id !== board).map(c => ({ c, b: worldBox(c) }))
    .filter(o => !bBox || o.b.clone().expandByScalar(0.5).containsBox(bBox))
    .sort((a, b) => b.b.getSize(new THREE.Vector3()).lengthSq() - a.b.getSize(new THREE.Vector3()).lengthSq());
  return { board, enclosure: holds.length ? [holds[0].c.id] : [] };
}

/** The whole check: board plate, clashes, gaps under `limit` (mm), the board's edge gap, tallest part, holes. */
export function checkEnclosure(comps: EncComp[], roles: EncRoles, limit: number): EncResult | { problem: string; params?: Record<string, string> } {
  const board = comps.find(c => c.id === roles.board);
  if (!board) return { problem: "Choose the board" };
  const enc = comps.filter(c => roles.enclosure.includes(c.id));
  if (!enc.length) return { problem: "Choose the enclosure" };
  const p0 = plateOf(board);
  if (!p0) return { problem: "{name} has no flat board square to X, Y or Z", params: { name: board.name } };
  const encMeshes = enc.flatMap(c => c.meshes);
  // The floor: the enclosure side nearer the board's middle along its axis.
  const dir = (s: number): V3 => { const d: V3 = [0, 0, 0]; d[p0.axis] = s; return d; };
  const from = (s: number): V3 => { const o: V3 = [...p0.centre]; o[p0.axis] = s < 0 ? p0.bottom : p0.top; return o; };
  const below = rayHit(encMeshes, from(-1), dir(-1)), above = rayHit(encMeshes, from(1), dir(1));
  const down: 1 | -1 = below === null && above !== null ? -1 : below !== null && above !== null && above < below ? -1 : 1;
  const plate: Plate = { ...p0, down };
  const floor = down === 1 ? below : above;
  const sideIds = new Set(comps.filter(c => c.id !== board.id && !roles.enclosure.includes(c.id)).map(c => c.id));
  const findings: EncFinding[] = [];
  let nearest: EncResult["nearest"] = null;
  // Clashes and gaps of every board-side component (the board itself: clashes only, its edge measured apart).
  const encSize = enc.map(c => worldBox(c)).reduce((a, b) => a.union(b), new THREE.Box3());
  for (const c of [board, ...comps.filter(x => sideIds.has(x.id))]) {
    const cb = worldBox(c);
    if (!cb.clone().expandByScalar(limit + 0.01).intersectsBox(encSize)) continue;
    const tol = Math.max(0.005, 1e-3 * (cb.min.distanceTo(cb.max) + encSize.min.distanceTo(encSize.max)));
    let clash = false;
    for (const a of c.meshes) for (const b of encMeshes) {
      if (clash) break;
      const m = new THREE.Matrix4().copy(a.m).invert().multiply(b.m);
      if (bvhOf(a.geo).intersectsGeometry(b.geo, m) && penetrates(bvhOf(a.geo), bvhOf(b.geo), m, tol)) clash = true;
    }
    if (clash) { findings.push({ level: "critical", kind: "clash", comp: c.id, name: c.name, d: null, pts: clashSpot(cb, encMeshes) }); continue; }
    if (c === board) continue;
    let best: [number, V3, V3] | null = null;
    for (const a of c.meshes) for (const b of encMeshes) {
      const r = nearestPair(a, b, best ? best[0] : Infinity);
      if (r && (!best || r[0] < best[0])) best = r;
    }
    if (!best) continue;
    if (!nearest || best[0] < nearest.d) nearest = { name: c.name, d: best[0], pts: [best[1], best[2]] };
    if (best[0] < limit) findings.push({ level: "warning", kind: "gap", comp: c.id, name: c.name, d: best[0], pts: [best[1], best[2]] });
  }
  // The board's outline against the walls (its faces resting on posts are not a gap).
  let edge: EncResult["edge"] = null;
  const em = edgeMesh(board, plate.axis);
  if (em) for (const b of encMeshes) {
    const r = nearestPair(em, b, edge ? edge.d : Infinity);
    if (r && (!edge || r[0] < edge.d)) edge = { d: r[0], pts: [r[1], r[2]] };
  }
  if (edge && edge.d < limit && !findings.some(f => f.comp === board.id)) findings.push({ level: "warning", kind: "edge", comp: board.id, name: board.name, d: edge.d, pts: edge.pts });
  // The tallest part on the board (on the side away from the floor) and the room above it.
  let tallest: EncResult["tallest"] = null;
  const face = down === 1 ? plate.top : plate.bottom;
  for (const c of comps.filter(x => sideIds.has(x.id))) {
    const b = worldBox(c), lo = b.min.getComponent(plate.axis), hi = b.max.getComponent(plate.axis);
    const h = down === 1 ? hi - face : face - lo;
    if (h <= 0 || (tallest && h <= tallest.h)) continue;
    const at = v3(b.getCenter(new THREE.Vector3()));
    at[plate.axis] = down === 1 ? hi : lo;
    tallest = { name: c.name, h, room: null, at };
  }
  if (tallest) tallest.room = rayHit(encMeshes, tallest.at, dir(down));
  // What stands under each mounting hole: the median of 8 rays on a ring just outside the hole.
  const holes: HoleCheck[] = holesOf(board, plate).map(hc => {
    const o: V3 = [...hc.c];
    o[plate.axis] = down === 1 ? plate.bottom : plate.top;
    const r = hc.d / 2 + 1, u = (plate.axis + 1) % 3, v = (plate.axis + 2) % 3;
    const ds: number[] = [];
    for (let k = 0; k < 8; k++) {
      const q: V3 = [...o], a = (k * Math.PI) / 4;
      q[u] += r * Math.cos(a); q[v] += r * Math.sin(a);
      // start a hair inside the board, so a post touching it is met at 0
      q[plate.axis] += 0.01 * down;
      const hit = rayHit(encMeshes, q, dir(-down));
      if (hit !== null) ds.push(Math.max(0, hit - 0.01));
    }
    ds.sort((a, b) => a - b);
    const h = ds.length >= 4 ? ds[Math.floor(ds.length / 2)] : null;
    const status: HoleStatus = h === null ? "none" : h <= 0.2 ? "seated" : floor !== null && h < floor - 0.5 ? "short" : "needs";
    return { at: o, d: hc.d, screw: screwFor(hc.d), h, status };
  });
  findings.sort((a, b) => (a.level === b.level ? (a.d ?? -1) - (b.d ?? -1) : a.level === "critical" ? -1 : 1));
  return { plate, findings, holes, nearest, edge, tallest, floor };
}
