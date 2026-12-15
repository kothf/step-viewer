import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { Part } from "./Viewer";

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
  invalidate(): void;
  edgeSegs(p: Part): Float32Array;
}

interface Slot { tri: number; triN: number; seg: number; segN: number }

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
    if (this.mesh) this.dress();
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
    const h = this.host;
    const parts = h.parts.filter((p, i) => this.sig[i * SIG + 19] === 1);
    if (parts.length < 1) return;
    this.inv.copy(h.modelRoot.matrixWorld).invert();
    let nv = 0, ni = 0, ns = 0;
    const segsOf = new Map<Part, Float32Array>();
    for (const p of parts) {
      nv += p.data.positions.length / 3;
      ni += p.data.index.length;
      if (p.edges.visible) { const s = h.edgeSegs(p); segsOf.set(p, s); ns += s.length / 6; }
    }
    const pos = new Float32Array(nv * 3), nrm = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const idx = new Uint32Array(ni), segs = new Float32Array(Math.max(1, ns) * 6);
    let v0 = 0, t0 = 0, s0 = 0;
    const e = this.rel.elements, n = this.nm.elements, v = this.v;
    for (const p of parts) {
      this.rel.multiplyMatrices(this.inv, p.mesh.matrixWorld);
      this.nm.getNormalMatrix(this.rel);
      const d = p.data, vc = d.colors, c = p.material.color, k = d.positions.length / 3;
      for (let i = 0; i < k; i++) {
        const x = d.positions[3 * i], y = d.positions[3 * i + 1], z = d.positions[3 * i + 2], j = 3 * (v0 + i);
        pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
        pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        v.set(d.normals[3 * i], d.normals[3 * i + 1], d.normals[3 * i + 2]);
        nrm[j] = n[0] * v.x + n[3] * v.y + n[6] * v.z;
        nrm[j + 1] = n[1] * v.x + n[4] * v.y + n[7] * v.z;
        nrm[j + 2] = n[2] * v.x + n[5] * v.y + n[8] * v.z;
        col[j] = c.r * (vc ? vc[3 * i] : 1);
        col[j + 1] = c.g * (vc ? vc[3 * i + 1] : 1);
        col[j + 2] = c.b * (vc ? vc[3 * i + 2] : 1);
      }
      for (let i = 0; i < d.index.length; i++) idx[t0 + i] = d.index[i] + v0;
      const s = segsOf.get(p);
      if (s) for (let i = 0; i < s.length; i += 3) {
        const j = s0 * 6 + i, x = s[i], y = s[i + 1], z = s[i + 2];
        segs[j] = e[0] * x + e[4] * y + e[8] * z + e[12];
        segs[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        segs[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      const segN = s ? s.length / 6 : 0;
      this.slots.set(p, { tri: t0, triN: d.index.length, seg: s0, segN });
      v0 += k; t0 += d.index.length; s0 += segN;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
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
    let segs = false;
    for (const p of parts) {
      const s = this.slots.get(p)!;
      (ix.array as Uint32Array).fill(0, s.tri, s.tri + s.triN);
      if (s.segN) { (ib.data.array as Float32Array).fill(0, s.seg * 6, (s.seg + s.segN) * 6); segs = true; }
      p.material.visible = true; p.edgeMaterial.visible = true;
      this.slots.delete(p);
    }
    ix.needsUpdate = true;
    if (segs) ib.data.needsUpdate = true;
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
  }

  /** The parts were thrown away (a new model): forget them without touching their materials. */
  forget() {
    this.slots.clear();
    this.drop();
    this.sigParts = null;
  }
}
