import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { Part } from "./Viewer";
import type { PartData } from "../topology";

/** Batched drawing of big assemblies (FR-ASM-040).
 *
 *  With many parts on screen the cost is the draw calls (a mesh and an edge set per part), not the triangles. Parts
 *  that look plain (opaque, own material, no highlight, shaded modes) are merged into one mesh and one edge set,
 *  and their own materials are turned off with `material.visible`, so every part object stays where it was:
 *  picking, bounds, sections and the code that reads `p.mesh` keep working on them.
 *
 *  Each frame a part's look (placement, colour, visibility, edges) is compared with what it was. A batched part
 *  that changed leaves at once (its triangles and edges are made empty and its own material comes back), so the
 *  picture is always right; once nothing has changed for `QUIET_MS` the batch is made again with everything plain. */

export const BATCH_FROM = 150;
/** While the view turns (2c, FR-ASM-042): parts under this radius on screen (px) are left out, parts under
 *  `COARSE_PX` are drawn from a simpler mesh, and only parts from `EDGE_PX` up keep their edges. A still view is
 *  always drawn in full. */
export const TINY_PX = 2;
export const COARSE_PX = 40;
export const EDGE_PX = 60;
/** Vertex clustering grid of the simpler mesh: cells across the part's box diagonal. */
const CLUSTER_CELLS = 14;
const QUIET_MS = 400;
/** More parts than this share leaving in one frame (an explode, a motion frame) = drop the whole batch. */
const LEAVE_ALL = 0.25;
const SIG = 22;

export interface BatchHost {
  parts: Part[];
  modelRoot: THREE.Group;
  mode: string;
  tangentEdges: boolean;
  edgeColor: THREE.Color;
  clipPlanes: THREE.Plane[];
  size: THREE.Vector2;
  camera: THREE.Camera;
  /** The view is turning, panning or zooming now. */
  moving: boolean;
  invalidate(): void;
  edgeSegs(p: Part): Float32Array;
}

interface Slot { tri: number; triN: number; seg: number; segN: number; ctri: number; ctriN: number; i: number }

/** Simpler triangles of a part (vertex clustering in part coordinates): an index into the part's own vertices,
 *  each vertex replaced by the first one in its grid cell; triangles that fold to a line go. Kept per part data,
 *  so every instance of a part shares it. */
const coarseOf = new WeakMap<PartData, Uint32Array>();
export function coarseIndex(d: PartData, cells = CLUSTER_CELLS): Uint32Array {
  const known = coarseOf.get(d);
  if (known) return known;
  const pos = d.positions, n = pos.length / 3, idx = d.index;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const h = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / cells || 1;
  const map = new Map<number, number>(), rep = new Uint32Array(n);
  const H = Math.ceil((y1 - y0) / h) + 1, D = Math.ceil((z1 - z0) / h) + 1;
  for (let i = 0; i < n; i++) {
    const k = (Math.floor((pos[3 * i] - x0) / h) * H + Math.floor((pos[3 * i + 1] - y0) / h)) * D + Math.floor((pos[3 * i + 2] - z0) / h);
    const r = map.get(k);
    if (r === undefined) { map.set(k, i); rep[i] = i; } else rep[i] = r;
  }
  const out: number[] = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = rep[idx[t]], b = rep[idx[t + 1]], c = rep[idx[t + 2]];
    if (a !== b && b !== c && a !== c) out.push(a, b, c);
  }
  const res = Uint32Array.from(out);
  coarseOf.set(d, res);
  return res;
}
export class PartBatch {
  enabled = true;
  /** Times the batch was made, and parts in it now (tests, debug). */
  builds = 0;
  private mesh: THREE.Mesh | null = null;
  private edges: LineSegments2 | null = null;
  private slots = new Map<Part, Slot>();
  private sig = new Float64Array(0);
  private sigParts: Part[] | null = null;
  private key = "";
  private lastChange = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tmp = new Float64Array(SIG);
  private inv = new THREE.Matrix4();
  private rel = new THREE.Matrix4();
  private nm = new THREE.Matrix3();
  private v = new THREE.Vector3();
  /** Full and simpler triangles of the batch, and its edges, as made (the drawn buffers are rewritten while moving). */
  private full = new Uint32Array(0);
  private coarse = new Uint32Array(0);
  private segsFull = new Float32Array(0);
  /** Bounding sphere per slot in model coordinates: x, y, z, r. */
  private spheres = new Float32Array(0);
  private slotParts: (Part | null)[] = [];
  /** What each slot is drawn as while moving (0 out, 1 simpler, 2 full; 3 = full with edges); "" = still. */
  private levels = new Uint8Array(0);
  private drawn: "still" | "moving" = "still";
  private stale = false;
  /** While moving: triangles and edges drawn (tests, debug). */
  lod = { tris: 0, segs: 0, out: 0, coarse: 0, frames: 0 };
  /** Simpler meshes while turning (2c); false = always full. */
  lodEnabled = true;

  get count() { return this.slots.size; }
  get active() { return !!this.mesh; }

  constructor(private host: BatchHost) {}

  private globalKey() {
    const h = this.host;
    return `${h.mode}|${h.tangentEdges}|${h.edgeColor.getHex()}|${h.parts.length}`;
  }

  private shadedMode() { return this.host.mode === "shaded" || this.host.mode === "shadedEdges"; }

  /** Whether the part can be drawn by the batch as it looks now. */
  private plain(p: Part): boolean {
    const m = p.material;
    if (p.mesh.material !== m || !p.visible || !p.mesh.visible || m.transparent || m.opacity < 1 || !m.colorWrite || !m.depthWrite) return false;
    if (m.emissive.r || m.emissive.g || m.emissive.b) return false;
    for (let o: THREE.Object3D | null = p.group; o && o !== this.host.modelRoot; o = o.parent) if (!o.visible) return false;
    if (p.edges.visible && !p.edgeMaterial.color.equals(this.host.edgeColor)) return false;
    return true;
  }

  private signature(p: Part, out: Float64Array) {
    const e = p.mesh.matrixWorld.elements;
    for (let i = 0; i < 16; i++) out[i] = e[i];
    const c = p.material.color;
    out[16] = c.r; out[17] = c.g; out[18] = c.b;
    out[19] = this.plain(p) ? 1 : 0;
    out[20] = p.edges.visible ? 1 : 0;
    out[21] = p.mesh.geometry.id;
  }

  /** Called before every frame is drawn. */
  sync(now = performance.now()) {
    const h = this.host;
    if (!this.enabled || h.parts.length < BATCH_FROM || !this.shadedMode()) { this.drop(); this.sigParts = null; return; }
    const key = this.globalKey();
    if (key !== this.key || this.sigParts !== h.parts) {
      this.drop();
      this.key = key;
      this.sigParts = h.parts;
      this.sig = new Float64Array(h.parts.length * SIG).fill(NaN);
      this.lastChange = now;
    }
    h.modelRoot.updateMatrixWorld();
    const leaving: Part[] = [];
    let plainOut = 0;
    h.parts.forEach((p, i) => {
      this.signature(p, this.tmp);
      const o = i * SIG;
      let same = true;
      for (let k = 0; k < SIG; k++) if (this.sig[o + k] !== this.tmp[k]) { same = false; break; }
      if (!same) { this.sig.set(this.tmp, o); this.lastChange = now; if (this.slots.has(p)) leaving.push(p); }
      if (this.tmp[19] && !this.slots.has(p)) plainOut++;
    });
    if (this.mesh) {
      if (leaving.length > this.slots.size * LEAVE_ALL) this.drop();
      else if (leaving.length) this.leave(leaving);
    }
    if (this.mesh) { this.dress(); this.lodFrame(); }
    if (plainOut > 0) {
      const wait = this.lastChange + QUIET_MS - now;
      if (wait <= 0) { if (plainOut >= BATCH_FROM || this.mesh) this.build(); }
      else this.later(wait);
    }
  }

  private later(ms: number) {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; this.host.invalidate(); }, ms + 10);
  }

  /** Materials follow the view: clipping planes and line resolution. */
  private dress() {
    const h = this.host;
    const mm = this.mesh!.material as THREE.MeshStandardMaterial, em = this.edges!.material as LineMaterial;
    if (mm.clippingPlanes !== h.clipPlanes) { mm.clippingPlanes = h.clipPlanes; em.clippingPlanes = h.clipPlanes; mm.needsUpdate = em.needsUpdate = true; }
    em.resolution.set(h.size.x, h.size.y);
    em.color.copy(h.edgeColor);
  }

  private build() {
    this.drop();
    this.slotParts = [];
    const h = this.host;
    const parts = h.parts.filter((p, i) => this.sig[i * SIG + 19] === 1);
    if (parts.length < 1) return;
    this.inv.copy(h.modelRoot.matrixWorld).invert();
    let nv = 0, ni = 0, ns = 0, nc = 0;
    const segsOf = new Map<Part, Float32Array>();
    for (const p of parts) {
      nv += p.data.positions.length / 3;
      ni += p.data.index.length;
      nc += coarseIndex(p.data).length;
      if (p.edges.visible) { const s = h.edgeSegs(p); segsOf.set(p, s); ns += s.length / 6; }
    }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const idx = new Uint32Array(ni), segs = new Float32Array(Math.max(1, ns) * 6), cidx = new Uint32Array(nc);
    const spheres = new Float32Array(parts.length * 4);
    let v0 = 0, t0 = 0, s0 = 0, c0 = 0;
    const e = this.rel.elements, n = this.nm.elements, v = this.v;
    for (const p of parts) {
      this.rel.multiplyMatrices(this.inv, p.mesh.matrixWorld);
      this.nm.getNormalMatrix(this.rel);
      const d = p.data, vc = d.colors, c = p.material.color, k = d.positions.length / 3;
      let bx0 = Infinity, by0 = Infinity, bz0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity;
      for (let i = 0; i < k; i++) {
        const x = d.positions[3 * i], y = d.positions[3 * i + 1], z = d.positions[3 * i + 2], j = 3 * (v0 + i);
        pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        if (pos[j] < bx0) bx0 = pos[j]; if (pos[j] > bx1) bx1 = pos[j];
        if (pos[j + 1] < by0) by0 = pos[j + 1]; if (pos[j + 1] > by1) by1 = pos[j + 1];
        if (pos[j + 2] < bz0) bz0 = pos[j + 2]; if (pos[j + 2] > bz1) bz1 = pos[j + 2];
        v.set(d.normals[3 * i], d.normals[3 * i + 1], d.normals[3 * i + 2]);
        nrm[j] = n[0] * v.x + n[3] * v.y + n[6] * v.z;
        nrm[j + 1] = n[1] * v.x + n[4] * v.y + n[7] * v.z;
        nrm[j + 2] = n[2] * v.x + n[5] * v.y + n[8] * v.z;
        col[j] = c.r * (vc ? vc[3 * i] : 1);
        col[j + 1] = c.g * (vc ? vc[3 * i + 1] : 1);
        col[j + 2] = c.b * (vc ? vc[3 * i + 2] : 1);
      }
      for (let i = 0; i < d.index.length; i++) idx[t0 + i] = d.index[i] + v0;
      const ci = coarseIndex(d);
      for (let i = 0; i < ci.length; i++) cidx[c0 + i] = ci[i] + v0;
      const si = this.slotParts.length;
      spheres[4 * si] = (bx0 + bx1) / 2; spheres[4 * si + 1] = (by0 + by1) / 2; spheres[4 * si + 2] = (bz0 + bz1) / 2;
      spheres[4 * si + 3] = k ? Math.hypot(bx1 - bx0, by1 - by0, bz1 - bz0) / 2 : 0;
      this.slotParts.push(p);
      const s = segsOf.get(p);
      if (s) for (let i = 0; i < s.length; i += 3) {
        const j = s0 * 6 + i, x = s[i], y = s[i + 1], z = s[i + 2];
        segs[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
        segs[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        segs[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const segN = s ? s.length / 6 : 0;
      this.slots.set(p, { tri: t0, triN: d.index.length, seg: s0, segN, ctri: c0, ctriN: ci.length, i: si });
      v0 += k; t0 += d.index.length; s0 += segN; c0 += ci.length;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.full = idx; this.coarse = cidx; this.segsFull = segs.slice(); this.spheres = spheres;
    this.levels = new Uint8Array(parts.length);
    this.drawn = "still"; this.stale = false;
    g.setIndex(new THREE.BufferAttribute(idx.slice(), 1));
    g.computeBoundingSphere();
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, metalness: 0.15, roughness: 0.55, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    const mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 1000;
    mesh.raycast = () => {};
    mesh.userData.batch = "mesh";
    const eg = new LineSegmentsGeometry();
    eg.setPositions(segs);
    const em = new LineMaterial({ color: h.edgeColor.getHex(), linewidth: 1.3, worldUnits: false });
    const edges = new LineSegments2(eg, em);
    edges.renderOrder = 1001;
    edges.raycast = () => {};
    edges.visible = ns > 0;
    edges.userData.batch = "edges";
    this.mesh = mesh; this.edges = edges;
    h.modelRoot.add(mesh, edges);
    for (const p of parts) { p.material.visible = false; p.edgeMaterial.visible = false; }
    this.dress();
    this.builds++;
  }

  /** Parts that changed leave the batch: their triangles and edges there become empty. */
  private leave(parts: Part[]) {
    const g = this.mesh!.geometry, ix = g.index!;
    const ib = this.edges!.geometry.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute;
    const still = this.drawn === "still";
    let segs = false;
    for (const p of parts) {
      const s = this.slots.get(p)!;
      this.full.fill(0, s.tri, s.tri + s.triN);
      this.coarse.fill(0, s.ctri, s.ctri + s.ctriN);
      if (still) (ix.array as Uint32Array).fill(0, s.tri, s.tri + s.triN);
      if (s.segN) {
        this.segsFull.fill(0, s.seg * 6, (s.seg + s.segN) * 6);
        if (still) { (ib.data.array as Float32Array).fill(0, s.seg * 6, (s.seg + s.segN) * 6); segs = true; }
      }
      p.material.visible = true; p.edgeMaterial.visible = true;
      this.slotParts[s.i] = null;
      this.slots.delete(p);
    }
    if (still) { ix.needsUpdate = true; if (segs) ib.data.needsUpdate = true; }
    else this.stale = true;
  }

  /** Radius on screen (px) of a sphere in model coordinates. */
  private screenRadius(cam: THREE.Camera, i: number, wm: THREE.Matrix4, h: number): number {
    const s = this.spheres, v = this.v.set(s[4 * i], s[4 * i + 1], s[4 * i + 2]).applyMatrix4(wm);
    const r = s[4 * i + 3] * wm.getMaxScaleOnAxis();
    if ((cam as THREE.OrthographicCamera).isOrthographicCamera) {
      const o = cam as THREE.OrthographicCamera;
      return r * h * o.zoom / (o.top - o.bottom);
    }
    const pc = cam as THREE.PerspectiveCamera;
    const d = v.distanceTo(pc.position);
    if (d <= r) return Infinity;
    return r / (d * Math.tan(THREE.MathUtils.degToRad(pc.fov / 2))) * h / 2;
  }

  /** While the view moves, small parts are drawn simpler or left out and edges kept only on big ones; once it
   *  stops the whole batch is drawn again. Buffers are written only when what is drawn changes. */
  private lodFrame() {
    const h = this.host, g = this.mesh!.geometry, ix = g.index!;
    const ea = this.edges!.geometry as LineSegmentsGeometry;
    const ib = ea.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute;
    const moving = this.lodEnabled && h.moving;
    if (!moving) {
      if (this.drawn === "still") return;
      (ix.array as Uint32Array).set(this.full);
      ix.clearUpdateRanges(); ix.needsUpdate = true;
      g.setDrawRange(0, Infinity);
      (ib.data.array as Float32Array).set(this.segsFull);
      ib.data.clearUpdateRanges(); ib.data.needsUpdate = true;
      ea.instanceCount = this.segsFull.length / 6;
      this.drawn = "still";
      return;
    }
    const wm = h.modelRoot.matrixWorld, cam = h.camera, H = h.size.y;
    let changed = this.drawn !== "moving" || this.stale;
    const lv = this.levels;
    for (let i = 0; i < this.slotParts.length; i++) {
      if (!this.slotParts[i]) { if (lv[i]) { lv[i] = 0; changed = true; } continue; }
      const r = this.screenRadius(cam, i, wm, H);
      const l = r < TINY_PX ? 0 : r < COARSE_PX ? 1 : r < EDGE_PX ? 2 : 3;
      if (l !== lv[i]) { lv[i] = l; changed = true; }
    }
    if (!changed) return;
    const out = ix.array as Uint32Array, so = ib.data.array as Float32Array;
    let n = 0, m = 0, nOut = 0, nCoarse = 0;
    for (const s of this.slots.values()) {
      const l = lv[s.i];
      if (l === 0) { nOut++; continue; }
      if (l === 1) { out.set(this.coarse.subarray(s.ctri, s.ctri + s.ctriN), n); n += s.ctriN; nCoarse++; }
      else out.set(this.full.subarray(s.tri, s.tri + s.triN), n), n += s.triN;
      if (l === 3 && s.segN) { so.set(this.segsFull.subarray(s.seg * 6, (s.seg + s.segN) * 6), m * 6); m += s.segN; }
    }
    ix.clearUpdateRanges(); ix.addUpdateRange(0, Math.max(n, 1)); ix.needsUpdate = true;
    g.setDrawRange(0, n);
    ib.data.clearUpdateRanges(); ib.data.addUpdateRange(0, Math.max(m * 6, 1)); ib.data.needsUpdate = true;
    ea.instanceCount = m;
    this.drawn = "moving"; this.stale = false;
    this.lod = { tris: n / 3, segs: m, out: nOut, coarse: nCoarse, frames: this.lod.frames + 1 };
  }

  /** Back to drawing every part by itself. */
  drop() {
    if (!this.mesh) return;
    for (const p of this.slots.keys()) { p.material.visible = true; p.edgeMaterial.visible = true; }
    this.slots.clear();
    for (const o of [this.mesh, this.edges!]) {
      o.removeFromParent();
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
    this.mesh = null; this.edges = null;
    this.slotParts = []; this.drawn = "still";
  }

  /** The parts were thrown away (a new model): forget them without touching their materials. */
  forget() {
    this.slots.clear();
    this.drop();
    this.sigParts = null;
  }
}
