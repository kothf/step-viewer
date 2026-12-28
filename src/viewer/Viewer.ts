import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from "three-mesh-bvh";
import type { PartData, TreeNode, V3 } from "../topology";
import { PartTint } from "./PartTint";
import { PartBatch } from "./batch";
import { GroundShadow } from "./Ground";
import { lookColors } from "../model/looks";

/** The view counts as moving until this long after the camera last moved (so a pause of a frame in a drag does
 *  not switch the batch to full meshes and back). */
const MOVE_HOLD_MS = 150;

THREE.Mesh.prototype.raycast = acceleratedRaycast;
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

export type DisplayMode = "shadedEdges" | "shaded" | "wireframe" | "hlr" | "xray";

export interface Part {
  idx: number;
  data: PartData;
  group: THREE.Group;
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
  edges: LineSegments2;
  material: THREE.MeshStandardMaterial;
  edgeMaterial: LineMaterial;
  triFace: Uint32Array;
  baseColor: THREE.Color;
  visible: boolean;
  opacity: number;
  path: string;
  /** Explode direction at factor 1, and manual drag offset. */
  explodeVec: THREE.Vector3;
  userOffset: THREE.Vector3;
  center: THREE.Vector3;
}

export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly modelRoot = new THREE.Group();
  readonly overlay = new THREE.Group();
  readonly persp: THREE.PerspectiveCamera;
  readonly ortho: THREE.OrthographicCamera;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  readonly controls: OrbitControls;
  parts: Part[] = [];
  tree: TreeNode | null = null;
  mode: DisplayMode = "shadedEdges";
  /** Section planes shared by every model material (see Section.ts). */
  clipPlanes: THREE.Plane[] = [];
  bounds = new THREE.Box3();
  aoEnabled = false;
  /** Tangent edges drawn (gap list M7); off leaves out edges where faces meet smoothly, and seams. */
  /** Settings ▸ View and selection: smooth camera moves (false = every view change jumps). */
  animateViews = true;
  tangentEdges = (() => { try { return localStorage.getItem("mc:tangentEdges") !== "0"; } catch { return true; } })();
  edgeColor = new THREE.Color(0x111418);
  /** Big assemblies: plain parts drawn as one mesh and one edge set (batch.ts); `?nobatch` turns it off. */
  readonly batch = ((self: Viewer) => new PartBatch({
    get parts() { return self.parts; }, get modelRoot() { return self.modelRoot; }, get mode() { return self.mode; },
    get tangentEdges() { return self.tangentEdges; }, get edgeColor() { return self.edgeColor; },
    get clipPlanes() { return self.clipPlanes; }, get size() { return self.size; },
    get camera() { return self.camera; }, get moving() { return self.moving; },
    invalidate: () => self.invalidate(), edgeSegs: p => self.edgeSegsOf(p.data),
  }))(this);

  /** The light shadow on the ground under a shaded model (Ground.ts). */
  readonly ground = ((self: Viewer) => new GroundShadow({
    get parts() { return self.parts; }, get scene() { return self.scene; }, get renderer() { return self.renderer; },
    invalidate: () => self.invalidate(),
  }))(this);
  /** Set by the app where a ground shadow is in the way (a sketch). */
  groundOff: (() => boolean) | null = null;

  private dirty = true;
  private anim: ((t: number) => boolean) | null = null;
  private headlight = new THREE.DirectionalLight(0xffffff, 1.6);
  private composer: EffectComposer;
  private gtao: GTAOPass;
  private renderPass: RenderPass;
  private listeners: (() => void)[] = [];
  private resizeObs: ResizeObserver;
  readonly size = new THREE.Vector2(1, 1);

  constructor(readonly container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, stencil: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    this.persp = new THREE.PerspectiveCamera(35, 1, 0.01, 1e7);
    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -1e7, 1e7);
    this.persp.position.set(200, -300, 200);
    this.camera = this.persp;

    this.makeEnvironment();
    this.scene.environmentIntensity = 0.55;
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x404650, 0.6));
    this.scene.add(this.headlight, this.headlight.target);
    this.scene.add(this.modelRoot, this.overlay);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.18;
    this.controls.zoomToCursor = true;
    this.controls.screenSpacePanning = true;
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
    this.controls.addEventListener("change", () => this.invalidate());
    // The orbit controls also update from their own pointer handlers: every update goes through the pivot (FR-UI-100).
    const update = this.controls.update.bind(this.controls);
    this.controls.update = (dt?: number | null) => {
      const cam = this.controls.object;
      const q0 = this.pivot && !this.anim ? cam.quaternion.clone() : null;
      const moved = update(dt);
      if (q0 && moved && !this.pivotAxis) this.turnAboutPivot(q0);
      return moved;
    };
    this.bindAxisTurn();
    // A drag or wheel zoom starts from a camera Previous view can return to.
    this.controls.addEventListener("start", () => { const now = performance.now(); if (now - this.lastStart > 600) this.pushView(); this.lastStart = now; });

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, stencilBuffer: true });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.gtao = new GTAOPass(this.scene, this.camera, 1, 1);
    this.gtao.blendIntensity = 0.85;
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.gtao);
    this.composer.addPass(new OutputPass());

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
    this.renderer.setAnimationLoop(t => this.tick(t));
    // A lost WebGL context (GPU reset, driver hiccup, too much GPU memory) leaves the canvas blank while the HTML
    // labels stay. three.js restores its own state, but the environment map is rendered on the GPU and the view only
    // draws when invalidated, so both are redone here; until then the page says what happened.
    const cv = this.renderer.domElement;
    cv.addEventListener("webglcontextlost", () => { this.contextLost = true; for (const f of this.contextListeners) f(true); });
    cv.addEventListener("webglcontextrestored", () => {
      this.contextLost = false;
      this.makeEnvironment();
      this.resize();
      this.invalidate();
      for (const f of this.contextListeners) f(false);
    });
  }

  /** True while the WebGL context is lost (the view is blank until the browser gives it back). */
  contextLost = false;
  private contextListeners: ((lost: boolean) => void)[] = [];
  /** Called when the WebGL context is lost (true) and when it comes back (false). */
  onContext(fn: (lost: boolean) => void) { this.contextListeners.push(fn); }

  private makeEnvironment() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const old = this.scene.environment;
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    old?.dispose();
    pmrem.dispose();
  }

  onRender(fn: () => void) { this.listeners.push(fn); }
  private before: (() => void)[] = [];
  /** Runs at the start of every picture: for things drawn beside the parts that must stay on them while they move. */
  beforeDraw(fn: () => void) { this.before.push(fn); }
  /** The light on the parts selected in a tree. */
  readonly tint = new PartTint(this);

  /** World size of one screen pixel at a point, for the current camera. */
  pxWorld(p: THREE.Vector3) {
    const cam = this.camera;
    if (cam instanceof THREE.OrthographicCamera) return (cam.top - cam.bottom) / cam.zoom / this.size.y;
    const depth = this.pxTmp.copy(p).applyMatrix4(cam.matrixWorldInverse).z;
    return (2 * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * Math.abs(depth)) / this.size.y;
  }
  private pxTmp = new THREE.Vector3();
  invalidate() { this.dirty = true; }
  private hookFailed = false;
  /** Called each frame after the camera settles, before drawing (screen-sized overlays). */
  readonly beforeRender: (() => void)[] = [];

  private resize() {
    const w = Math.max(1, this.container.clientWidth), h = Math.max(1, this.container.clientHeight);
    this.size.set(w, h);
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.gtao.setSize(w, h);
    this.persp.aspect = w / h;
    this.persp.updateProjectionMatrix();
    this.updateOrthoFrustum();
    for (const p of this.parts) p.edgeMaterial.resolution.set(w, h);
    this.overlay.traverse(o => { const m = (o as any).material; if (m instanceof LineMaterial) m.resolution.set(w, h); });
    this.invalidate();
  }

  private updateOrthoFrustum() {
    const dist = this.ortho.position.distanceTo(this.controls?.target ?? new THREE.Vector3());
    const h = this.orthoHeight ?? dist * 2 * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
    const a = this.size.x / this.size.y;
    this.ortho.left = (-h * a) / 2; this.ortho.right = (h * a) / 2;
    this.ortho.top = h / 2; this.ortho.bottom = -h / 2;
    this.ortho.updateProjectionMatrix();
  }
  private orthoHeight: number | null = null;

  /** Last time the camera moved (a drag, wheel, damping or a view animation). */
  private lastMoveAt = -Infinity;
  private stillTimer: ReturnType<typeof setTimeout> | null = null;
  /** The view is moving now (2c: the batch draws simpler meshes); recordings are always drawn whole. */
  get moving() { return !this.bareKeep && performance.now() - this.lastMoveAt < MOVE_HOLD_MS; }

  private tick(t: number) {
    if (this.anim && !this.anim(t)) this.anim = null;
    const moved = this.controls.update();
    if (moved || this.anim) {
      this.lastMoveAt = performance.now();
      // once it stops, one more picture drawn whole
      if (this.stillTimer) clearTimeout(this.stillTimer);
      this.stillTimer = setTimeout(() => { this.stillTimer = null; this.invalidate(); }, MOVE_HOLD_MS + 20);
    }
    if (!this.dirty && !this.anim && !moved) return;
    this.dirty = false;
    this.updateClipRange();
    this.headlight.position.copy(this.camera.position);
    this.headlight.target.position.copy(this.controls.target);
    // One failing hook must not stop the view from drawing (exam bug 40: a closed part's hook froze the assembly's view).
    for (const fn of this.beforeRender) { try { fn(); } catch (err) { if (!this.hookFailed) { this.hookFailed = true; console.error(err); } } }
    this.render();
    for (const fn of this.listeners) fn();
  }

  /** Tight near/far from the model bounds keeps depth precision (and edge polygon offset) good. */
  private updateClipRange() {
    const x = this.extraBounds?.();
    const all = x && !x.isEmpty() ? this.bounds.clone().union(x) : this.bounds.clone();
    for (const fn of this.clipBounds) { const b = fn(); if (b && !b.isEmpty()) all.union(b); }
    const s = all.getBoundingSphere(new THREE.Sphere());
    const d = this.camera.position.distanceTo(s.center);
    const r = Math.max(s.radius, 1e-3) * 4;
    this.persp.near = Math.max(d - r, r * 1e-4);
    this.persp.far = d + r;
    this.persp.updateProjectionMatrix();
    this.ortho.near = d - r; this.ortho.far = d + r;
    this.ortho.updateProjectionMatrix();
  }

  /** While set (a motion recording), only the model, lights, section caps and these objects are drawn: hover and
   *  selection highlights, measurement marks, gizmos and the rotation centre stay out of the video. */
  bareKeep: Set<THREE.Object3D> | null = null;

  render() {
    if (!this.bareKeep) { this.draw(); return; }
    const hid: THREE.Object3D[] = [];
    for (const o of this.scene.children) {
      if (!o.visible || o === this.modelRoot || (o as THREE.Light).isLight || o.userData.sectionCap || this.bareKeep.has(o)) continue;
      o.visible = false;
      hid.push(o);
    }
    try { this.draw(); } finally { for (const o of hid) o.visible = true; }
  }

  private draw() {
    for (const fn of this.before) fn();
    this.batch.sync();
    const useAO = this.aoEnabled && this.clipPlanes.length === 0 && this.mode !== "xray" && this.mode !== "wireframe";
    this.ground.sync(!useAO && !this.bareKeep && this.clipPlanes.length === 0 && (this.mode === "shaded" || this.mode === "shadedEdges") && !this.groundOff?.());
    if (useAO) {
      this.renderPass.camera = this.camera;
      this.gtao.camera = this.camera;
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  // ---------- model ----------

  /** Draw parts without a colour in their material's colour or a soft tone (autoColor.ts); off = the plain grey. */
  autoColors = true;
  /** The colour a part is drawn in when nobody changes it in the view. */
  plainColor(d: PartData) { return new THREE.Color().setRGB(...(this.autoColors && d.auto ? d.auto : d.color), THREE.SRGBColorSpace); }
  private vertexColors(d: PartData) {
    return this.autoColors && d.auto && d.colors && d.faces.length ? lookColors(d, d.faces.map(f => f.color), d.auto) ?? d.colors : d.colors;
  }
  /** Puts a part back to its own colours. */
  resetColor(p: Part) {
    p.baseColor.copy(this.plainColor(p.data));
    if (p.data.colors) p.mesh.geometry.setAttribute("color", new THREE.BufferAttribute(this.vertexColors(p.data)!, 3));
    p.material.color.set(p.data.colors ? 0xffffff : p.baseColor);
    p.material.vertexColors = !!p.data.colors;
    p.material.needsUpdate = true;
  }
  setAutoColors(on: boolean) {
    if (on === this.autoColors) return;
    this.autoColors = on;
    for (const p of this.parts) this.resetColor(p);
    this.invalidate();
  }
  setGroundShadow(on: boolean) { this.ground.enabled = on; this.invalidate(); }

  clear() {
    this.tint.clear();
    for (const p of this.parts) {
      p.mesh.geometry.disposeBoundsTree();
      p.mesh.geometry.dispose();
      p.material.dispose();
      p.edges.geometry.dispose();
      p.edgeMaterial.dispose();
    }
    this.batch.forget();
    this.modelRoot.clear();
    this.overlay.clear();
    this.parts = [];
    this.tree = null;
  }

  load(partsData: PartData[], tree: TreeNode, fit = true) {
    this.clear();
    this.tree = tree;
    const paths = new Map<number, string>();
    const walk = (n: TreeNode, path: string) => {
      const p = path ? `${path} / ${n.name}` : n.name;
      n.parts.forEach(i => paths.set(i, p));
      n.children.forEach(c => walk(c, p));
    };
    walk(tree, "");

    partsData.forEach((data, idx) => {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
      geom.setAttribute("normal", new THREE.BufferAttribute(data.normals, 3));
      if (data.colors) geom.setAttribute("color", new THREE.BufferAttribute(this.vertexColors(data)!, 3));
      geom.setIndex(new THREE.BufferAttribute(data.index, 1));
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      // Indirect keeps the index buffer in B-rep face order (triangle -> face lookups rely on it).
      geom.computeBoundsTree({ indirect: true } as Parameters<typeof geom.computeBoundsTree>[0]);

      const baseColor = this.plainColor(data);
      const material = new THREE.MeshStandardMaterial({
        color: data.colors ? 0xffffff : baseColor, vertexColors: !!data.colors,
        metalness: 0.15, roughness: 0.55, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
      });
      const mesh = new THREE.Mesh(geom, material as THREE.Material);
      mesh.renderOrder = 1000; // after section caps (Section.ts)
      mesh.userData.partIdx = idx;

      const eg = new LineSegmentsGeometry();
      eg.setPositions(this.edgeSegsOf(data));
      const edgeMaterial = new LineMaterial({ color: this.edgeColor.getHex(), linewidth: 1.3, worldUnits: false });
      edgeMaterial.resolution.set(this.size.x, this.size.y);
      const edges = new LineSegments2(eg, edgeMaterial);
      edges.renderOrder = 1001;
      edges.visible = (this.tangentEdges ? data.edgeSegs.length : data.sharpSegs ?? data.edgeSegs.length) > 0;
      edges.raycast = () => {};

      const group = new THREE.Group();
      group.name = data.name;
      group.add(mesh, edges);
      this.modelRoot.add(group);

      const triFace = new Uint32Array(data.index.length / 3);
      for (const f of data.faces) triFace.fill(f.id, f.triStart, f.triStart + f.triCount);
      const center = new THREE.Vector3(...data.bboxMin).add(new THREE.Vector3(...data.bboxMax)).multiplyScalar(0.5);

      this.parts.push({
        idx, data, group, mesh, edges, material, edgeMaterial, triFace, baseColor,
        visible: true, opacity: 1, path: paths.get(idx) ?? data.name,
        explodeVec: new THREE.Vector3(), userOffset: new THREE.Vector3(), center,
      });
    });
    this.computeBounds();
    this.computeExplodeVectors();
    this.setMode(this.mode);
    if (fit) { this.fit(false); this.views = []; this.setPivot(null); }
  }

  /** Half size of the box the view fits when nothing is shown (a new part: 50 mm). */
  emptySize = 1;

  /** More to fit and keep inside the clip range besides the parts (the part editor's shown sketches and curves). */
  extraBounds: (() => THREE.Box3 | null) | null = null;
  /** Boxes (world) the clip range must also hold, though Zoom to fit ignores them (a wind tunnel around the model). */
  clipBounds: (() => THREE.Box3 | null)[] = [];

  computeBounds() {
    this.bounds.makeEmpty();
    for (const p of this.parts) if (p.visible) this.bounds.expandByObject(p.mesh);
    const x = this.extraBounds?.();
    // With no body shown the empty-part box stays the least the view fits, so a small sketch keeps the usual framing.
    if (x && !x.isEmpty()) this.bounds.union(this.bounds.isEmpty() ? x.clone().union(new THREE.Box3(new THREE.Vector3(-1, -1, -1).multiplyScalar(this.emptySize), new THREE.Vector3(1, 1, 1).multiplyScalar(this.emptySize))) : x);
    if (this.bounds.isEmpty()) this.bounds.set(new THREE.Vector3(-1, -1, -1).multiplyScalar(this.emptySize), new THREE.Vector3(1, 1, 1).multiplyScalar(this.emptySize));
    return this.bounds;
  }

  get modelSize() { return this.bounds.getSize(new THREE.Vector3()).length() || 1; }

  // ---------- display ----------

  setMode(mode: DisplayMode) {
    this.mode = mode;
    for (const p of this.parts) this.applyPartAppearance(p);
    for (const fn of this.modeListeners) fn(mode);
    this.invalidate();
  }

  /** Called after the display mode changes, for objects drawn beside the parts (an assembly's context around a part). */
  readonly modeListeners = new Set<(mode: DisplayMode) => void>();

  applyPartAppearance(p: Part) {
    const m = p.material;
    const xray = this.mode === "xray";
    const op = xray ? Math.min(0.22, p.opacity) : p.opacity;
    m.transparent = op < 1;
    m.opacity = op;
    m.depthWrite = op >= 1;
    m.colorWrite = this.mode !== "hlr";
    m.clippingPlanes = this.clipPlanes;
    p.mesh.visible = p.visible && this.mode !== "wireframe";
    p.edges.visible = p.visible && this.mode !== "shaded" && (this.tangentEdges ? p.data.edgeSegs.length : p.data.sharpSegs ?? p.data.edgeSegs.length) > 0;
    p.edgeMaterial.clippingPlanes = this.clipPlanes;
    p.edgeMaterial.color.copy(xray ? new THREE.Color(0x5a6b85) : this.edgeColor);
    p.edgeMaterial.opacity = xray ? 0.6 : 1;
    p.edgeMaterial.transparent = xray;
    m.needsUpdate = true;
    p.edgeMaterial.needsUpdate = true;
    // A surface analysis wears its own material: keep it clipped like the part's.
    const am = p.mesh.material;
    if (am !== m) { am.clippingPlanes = this.clipPlanes; am.needsUpdate = true; }
  }

  /** The edge segments drawn for a part: all, or the sharp ones only while tangent edges are off. */
  private edgeSegsOf(d: PartData): Float32Array {
    const all = d.edgeSegs, n = this.tangentEdges || d.sharpSegs == null ? all.length : d.sharpSegs;
    return n ? all.subarray(0, n) : new Float32Array(6);
  }

  setTangentEdges(on: boolean) {
    this.tangentEdges = on;
    try { localStorage.setItem("mc:tangentEdges", on ? "1" : "0"); } catch { /* view only */ }
    for (const p of this.parts) {
      (p.edges.geometry as LineSegmentsGeometry).setPositions(this.edgeSegsOf(p.data));
      this.applyPartAppearance(p);
    }
    this.invalidate();
  }

  setEdgeColor(c: THREE.ColorRepresentation) {
    this.edgeColor.set(c);
    for (const p of this.parts) this.applyPartAppearance(p);
    this.invalidate();
  }

  setProjection(kind: "perspective" | "orthographic") {
    const from = this.camera;
    const to = kind === "orthographic" ? this.ortho : this.persp;
    if (from === to) return;
    to.position.copy(from.position);
    to.quaternion.copy(from.quaternion);
    to.up.copy(from.up);
    if (to === this.ortho) {
      const dist = from.position.distanceTo(this.controls.target);
      this.orthoHeight = dist * 2 * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
      this.ortho.zoom = 1;
      this.updateOrthoFrustum();
    } else {
      const h = (this.ortho.top - this.ortho.bottom) / this.ortho.zoom;
      const dist = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
      const dir = from.position.clone().sub(this.controls.target).normalize();
      to.position.copy(this.controls.target).addScaledVector(dir, dist);
      this.orthoHeight = null;
    }
    this.camera = to;
    this.controls.object = to;
    this.controls.update();
    this.invalidate();
  }

  // ---------- camera ----------

  /** Fits the box (else everything); `along` = the view direction (target → camera) instead of the current one. */
  fit(animate = true, box?: THREE.Box3, along?: THREE.Vector3) {
    const b = box && !box.isEmpty() ? box : this.computeBounds();
    const sphere = b.getBoundingSphere(new THREE.Sphere());
    const dir = along?.clone() ?? this.camera.position.clone().sub(this.controls.target);
    if (along && Math.abs(along.clone().normalize().z) > 0.9999) dir.y -= 1e-4 * dir.length();
    if (dir.lengthSq() < 1e-12) dir.set(1, -1, 0.8);
    dir.normalize();
    this.upright();
    const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 1.05;
    this.animateTo(sphere.center, sphere.center.clone().addScaledVector(dir, dist), animate, sphere.radius * 2.2);
  }

  /** View direction = vector from target toward the camera. */
  viewFrom(dir: THREE.Vector3, animate = true, extra?: THREE.Box3 | null) {
    const d = dir.clone().normalize();
    if (Math.abs(d.z) > 0.9999) d.y -= 1e-4;
    this.upright();
    const b = this.computeBounds().clone();
    if (extra && !extra.isEmpty()) b.union(extra);
    const sphere = b.getBoundingSphere(new THREE.Sphere());
    const dist = sphere.radius / Math.sin(THREE.MathUtils.degToRad(this.persp.fov / 2)) * 1.05;
    this.animateTo(sphere.center, sphere.center.clone().addScaledVector(d.normalize(), dist), animate, sphere.radius * 2.2);
  }

  // ---------- view navigation (FRS 13.13: FR-UI-102/103) ----------

  /** Height of the view at the target, in world units. */
  viewHeight() {
    if (this.camera === this.ortho) return (this.ortho.top - this.ortho.bottom) / this.ortho.zoom;
    return this.camera.position.distanceTo(this.controls.target) * 2 * Math.tan(THREE.MathUtils.degToRad(this.persp.fov / 2));
  }

  /** Turns the view about the target: `h` about the world up axis, `v` about the screen's horizontal axis (degrees). */
  rotateView(h: number, v: number, animate = true) {
    this.upright();
    const end = this.viewEnd(), tgt = end.t;
    const r = end.p.clone().sub(tgt);
    const up = THREE.Object3D.DEFAULT_UP;
    r.applyAxisAngle(up, THREE.MathUtils.degToRad(-h));
    if (v) {
      // Over the top stops just short of the pole (the orbit keeps Z up). A positive turn about
      // up × r lowers the camera, so the turn is kept between the two poles. Looking straight down
      // or up (Top, Bottom) up × r is zero: the screen's right axis tilts the view instead.
      const right = new THREE.Vector3().crossVectors(up, r);
      if (right.lengthSq() < 1e-12 * r.lengthSq()) right.setFromMatrixColumn(this.camera.matrixWorld, 0).projectOnPlane(up);
      if (right.lengthSq() > 1e-12) {
        right.normalize();
        const polar = r.angleTo(up), lim = 1e-3;
        r.applyAxisAngle(right, THREE.MathUtils.clamp(THREE.MathUtils.degToRad(v), lim - polar, Math.PI - lim - polar));
      }
    }
    this.animateTo(tgt, tgt.clone().add(r), animate, end.h);
  }

  /** Moves the view by fractions of its height (x right, y up). */
  panView(fx: number, fy: number, animate = true) {
    const end = this.viewEnd(), h = end.h;
    // Screen axes of the camera at the end of any running move.
    const look = end.t.clone().sub(end.p).normalize();
    const camUp = this.camera.up.clone();
    const right = new THREE.Vector3().crossVectors(look, camUp);
    if (right.lengthSq() < 1e-12) right.setFromMatrixColumn(this.camera.matrixWorld, 0);
    right.normalize();
    const upv = new THREE.Vector3().crossVectors(right, look).normalize();
    const d = right.multiplyScalar(-fx * h).addScaledVector(upv, -fy * h);
    this.animateTo(end.t.clone().add(d), end.p.clone().add(d), animate, h);
  }

  /** Zooms about the view centre: factor < 1 zooms in. */
  zoomView(factor: number, animate = true) {
    const end = this.viewEnd(), tgt = end.t;
    const r = end.p.clone().sub(tgt);
    const pos = this.camera === this.ortho ? end.p : tgt.clone().addScaledVector(r, factor);
    this.animateTo(tgt, pos, animate, end.h * factor);
  }

  /** Zooms while the button that went down at y0 is held: up = closer, about 2 × per 140 px, as other CAD apps do with Shift + middle button. */
  dragZoom(y0: number, button: number) {
    this.pushView();
    let y = y0;
    const move = (e: PointerEvent) => {
      e.stopPropagation();
      if (e.clientY !== y) this.zoomView(Math.exp((e.clientY - y) * 0.005), false);
      y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (e.type === "pointerup" && e.button !== button) return;
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  }

  /** Frames a screen rectangle (canvas pixels): Zoom to area. */
  zoomToRect(x0: number, y0: number, x1: number, y1: number) {
    const w = Math.abs(x1 - x0), hh = Math.abs(y1 - y0);
    if (w < 4 || hh < 4) return;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const cam = this.camera, tgt = this.controls.target.clone();
    const ndc = new THREE.Vector2((cx / this.size.x) * 2 - 1, -(cy / this.size.y) * 2 + 1);
    this.raycaster.setFromCamera(ndc, cam);
    const n = cam.getWorldDirection(new THREE.Vector3());
    const hit = this.raycaster.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, tgt), new THREE.Vector3()) ?? tgt;
    const f = Math.max(w / this.size.x, hh / this.size.y);
    const r = cam.position.clone().sub(tgt);
    const pos = cam === this.ortho ? hit.clone().add(r) : hit.clone().addScaledVector(r, f);
    this.animateTo(hit, pos, true, this.viewHeight() * f);
  }

  private lastStart = -1e9;
  /** Forgets earlier cameras (a new model). */
  clearViews() { this.views = []; }

  /**
   * Rotation centre (FR-UI-100): orbiting turns about this point instead of the view centre. The orbit controls
   * still turn about their target; each frame the turn R they made is moved over to the pivot P by shifting
   * camera and target by (I − R)(P − T), which is exactly the difference between the two rotations.
   */
  pivot: THREE.Vector3 | null = null;
  private pivotMark: THREE.Sprite | null = null;

  /**
   * Edge pivot (FR-UI-100): with a straight edge picked, the rotate button turns the view about the edge's line
   * (through `pivot`) instead of orbiting. That turn may roll the camera, which the Z-up orbit cannot: the orbit's
   * own rotation is off meanwhile, `camera.up` turns along (pan and zoom keep it), and `upright()` puts Z up again
   * when the pivot goes or a standard view, rotate key or stored view moves the camera.
   */
  pivotAxis: THREE.Vector3 | null = null;
  private pivotLine: THREE.Line | null = null;

  setPivot(p: THREE.Vector3 | null, axis: THREE.Vector3 | null = null) {
    const hadAxis = !!this.pivotAxis;
    this.pivot = p ? p.clone() : null;
    this.pivotAxis = p && axis && axis.lengthSq() > 1e-12 ? axis.clone().normalize() : null;
    this.controls.enableRotate = !this.pivotAxis;
    if (hadAxis && !this.pivotAxis) this.upright();
    if (this.pivotLine) { this.scene.remove(this.pivotLine); this.pivotLine.geometry.dispose(); (this.pivotLine.material as THREE.Material).dispose(); this.pivotLine = null; }
    if (p && this.pivotAxis) {
      const L = this.modelSize * 0.6, a = this.pivotAxis;
      const g = new THREE.BufferGeometry().setFromPoints([p.clone().addScaledVector(a, -L), p.clone().addScaledVector(a, L)]);
      this.pivotLine = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0x0b6bcb, dashSize: L / 30, gapSize: L / 45, depthTest: false, transparent: true, opacity: 0.85 }));
      this.pivotLine.computeLineDistances();
      this.pivotLine.renderOrder = 998;
      this.pivotLine.userData.pivot = "axis";
      this.scene.add(this.pivotLine);
    }
    if (!p) { if (this.pivotMark) { this.scene.remove(this.pivotMark); this.pivotMark.material.map?.dispose(); this.pivotMark.material.dispose(); this.pivotMark = null; } this.invalidate(); return; }
    if (!this.pivotMark) {
      const c = document.createElement("canvas");
      c.width = c.height = 64;
      const g = c.getContext("2d")!;
      const ring = (w: number, col: string) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(32, 32, 18, 0, Math.PI * 2); g.moveTo(32, 4); g.lineTo(32, 60); g.moveTo(4, 32); g.lineTo(60, 32); g.stroke(); };
      ring(9, "rgba(255,255,255,0.9)");
      ring(4, "#0b6bcb");
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.pivotMark = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, sizeAttenuation: false, transparent: true }));
      this.pivotMark.scale.set(0.045, 0.045, 1);
      this.pivotMark.renderOrder = 999;
      this.pivotMark.userData.pivot = true;
      this.scene.add(this.pivotMark);
    }
    this.pivotMark.position.copy(p);
    this.invalidate();
  }

  /** Puts world Z up again after an edge pivot turn rolled the camera. */
  upright() {
    const up = THREE.Object3D.DEFAULT_UP;
    if (this.camera.up.distanceToSquared(up) < 1e-12 && this.persp.up.distanceToSquared(up) < 1e-12 && this.ortho.up.distanceToSquared(up) < 1e-12) return;
    this.persp.up.copy(up);
    this.ortho.up.copy(up);
    this.camera.lookAt(this.controls.target);
    this.invalidate();
  }

  /** Turns the camera by `ang` (radians) about the pivot edge's line: the model seems to turn by −ang. */
  turnAboutAxis(ang: number) {
    if (!this.pivot || !this.pivotAxis || !ang) return;
    const R = new THREE.Quaternion().setFromAxisAngle(this.pivotAxis, ang);
    const P = this.pivot, cam = this.camera, t = this.controls.target;
    cam.position.sub(P).applyQuaternion(R).add(P);
    t.sub(P).applyQuaternion(R).add(P);
    cam.up.applyQuaternion(R);
    cam.quaternion.premultiply(R);
    this.invalidate();
  }

  /**
   * Drag angle for an edge pivot: the model under the pointer follows the drag across the edge's line, a full
   * view height = one turn; an edge seen end-on rolls with the horizontal drag.
   */
  private axisAngle(dx: number, dy: number) {
    const a = this.pivotAxis!.clone().applyQuaternion(this.camera.quaternion.clone().invert());
    const h = Math.max(this.size.y, 1), turn = (2 * Math.PI) / h;
    const toward = new THREE.Vector3(0, 0, 1).addScaledVector(a, -a.z);
    if (toward.length() < 0.2) return -turn * dx * Math.sign(a.z || 1);
    // Velocity of the model point between the line and the camera when the model turns by +ang: a × toward.
    const w = new THREE.Vector3().crossVectors(a, toward.normalize());
    const u = new THREE.Vector2(w.x, -w.y);
    if (u.lengthSq() < 1e-12) return 0;
    u.normalize();
    return -turn * (dx * u.x + dy * u.y);
  }

  private bindAxisTurn() {
    const el = this.renderer.domElement;
    let drag: { x: number; y: number; id: number; on: boolean } | null = null;
    const ROT = THREE.MOUSE.ROTATE;
    el.addEventListener("pointerdown", e => {
      if (!this.pivotAxis || e.pointerType === "touch" || !this.controls.enabled) return;
      const mb = this.controls.mouseButtons;
      const b = e.button === 0 ? mb.LEFT : e.button === 1 ? mb.MIDDLE : e.button === 2 ? mb.RIGHT : -1;
      // The orbit controls pan instead of rotating with Ctrl, Meta or Shift held.
      if (b !== ROT || e.ctrlKey || e.metaKey || e.shiftKey) return;
      drag = { x: e.clientX, y: e.clientY, id: e.pointerId, on: false };
    });
    window.addEventListener("pointermove", e => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!this.pivotAxis || !this.controls.enabled) { drag = null; return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.on && Math.hypot(dx, dy) < 2) return;
      if (!drag.on) { drag.on = true; this.pushView(); }
      drag.x = e.clientX; drag.y = e.clientY;
      this.anim = null;
      this.turnAboutAxis(this.axisAngle(dx, dy) * this.controls.rotateSpeed);
      this.controls.dispatchEvent({ type: "change" });
    });
    const end = (e: PointerEvent) => { if (drag && e.pointerId === drag.id) drag = null; };
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }

  private turnAboutPivot(q0: THREE.Quaternion) {
    const R = this.camera.quaternion.clone().multiply(q0.invert());
    if (Math.abs(R.w) > 1 - 1e-12) return;
    const d = this.pivot!.clone().sub(this.controls.target);
    const shift = d.clone().sub(d.clone().applyQuaternion(R));
    this.controls.target.add(shift);
    this.camera.position.add(shift);
  }
  /** Earlier cameras for Previous view, newest last. */
  private views: { t: THREE.Vector3; p: THREE.Vector3; h: number }[] = [];
  /** Remembers the current camera (before a command or a drag moves it). */
  pushView() {
    const v = { t: this.controls.target.clone(), p: this.camera.position.clone(), h: this.viewHeight() };
    const last = this.views.at(-1);
    if (last && last.t.distanceTo(v.t) < 1e-9 && last.p.distanceTo(v.p) < 1e-9 && Math.abs(last.h - v.h) < 1e-9) return;
    this.views.push(v);
    if (this.views.length > 20) this.views.shift();
  }
  /** The camera as a named view stores it (FR-UI-104): where it will be once a running move ends. */
  getView(): { t: [number, number, number]; p: [number, number, number]; h: number } {
    const v = this.viewEnd();
    return { t: v.t.toArray(), p: v.p.toArray(), h: v.h };
  }
  /** Goes to a stored camera (Previous view comes back from it). */
  setView(v: { t: [number, number, number]; p: [number, number, number]; h: number }, animate = true) {
    this.upright();
    this.animateTo(new THREE.Vector3(...v.t), new THREE.Vector3(...v.p), animate, v.h);
  }
  /** A camera move is still running. */
  get animating() { return !!this.anim; }
  /** Unit direction the camera looks in once the running move ends. */
  viewDir() { const v = this.viewEnd(); return v.t.sub(v.p).normalize(); }
  /** The camera's end place as text: equal keys = nobody moved the view in between. */
  viewKey() { const v = this.viewEnd(); return [...v.t.toArray(), ...v.p.toArray(), v.h].map(x => x.toFixed(6)).join(","); }
  get canGoBack() { return this.views.length > 0; }
  /** Previous view: back to the camera before the last view change. */
  previousView() {
    const v = this.views.pop();
    if (!v) return false;
    this.upright();
    this.animateTo(v.t, v.p, true, v.h, false);
    return true;
  }

  /** Where the running camera move ends: a key pressed meanwhile turns/pans/zooms from there, not from mid-flight. */
  private animEnd: { t: THREE.Vector3; p: THREE.Vector3; h: number } | null = null;
  /** The camera as it will be once the running move ends (now when none runs). */
  private viewEnd() {
    if (this.anim && this.animEnd) return { t: this.animEnd.t.clone(), p: this.animEnd.p.clone(), h: this.animEnd.h };
    return { t: this.controls.target.clone(), p: this.camera.position.clone(), h: this.viewHeight() };
  }

  private animateTo(target: THREE.Vector3, pos: THREE.Vector3, animate: boolean, orthoH: number, remember = true) {
    if (remember) this.pushView();
    this.animEnd = { t: target.clone(), p: pos.clone(), h: orthoH };
    // Reduced motion or Settings ▸ View: camera changes apply in one frame.
    if (!this.animateViews) animate = false;
    if (animate && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) animate = false;
    const cam = this.camera;
    const t0 = this.controls.target.clone(), p0 = cam.position.clone();
    const h0 = cam === this.ortho ? (this.ortho.top - this.ortho.bottom) / this.ortho.zoom : orthoH;
    const r0 = p0.clone().sub(t0), r1 = pos.clone().sub(target);
    const len0 = r0.length(), len1 = r1.length();
    const q = new THREE.Quaternion().setFromUnitVectors(r0.clone().normalize(), r1.clone().normalize());
    const apply = (k: number) => {
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      const tgt = t0.clone().lerp(target, e);
      const qi = new THREE.Quaternion().slerp(q, e);
      const r = r0.clone().normalize().applyQuaternion(qi).multiplyScalar(THREE.MathUtils.lerp(len0, len1, e));
      this.controls.target.copy(tgt);
      cam.position.copy(tgt).add(r);
      if (cam === this.ortho) {
        this.orthoHeight = THREE.MathUtils.lerp(h0, orthoH, e);
        this.ortho.zoom = 1;
        this.updateOrthoFrustum();
      }
      cam.lookAt(tgt);
      this.invalidate();
    };
    if (!animate) { apply(1); return; }
    let start = -1;
    this.anim = t => {
      if (start < 0) start = t;
      const k = Math.min(1, (t - start) / 300);
      apply(k);
      return k < 1;
    };
  }

  // ---------- picking ----------

  readonly raycaster = new THREE.Raycaster();

  pickMeshes(ndc: THREE.Vector2) {
    this.raycaster.setFromCamera(ndc, this.camera);
    const meshes = this.parts.filter(p => p.visible).map(p => p.mesh);
    (this.raycaster as any).firstHitOnly = this.clipPlanes.length === 0;
    const hits = this.raycaster.intersectObjects(meshes, false);
    return hits.find(h => this.clipPlanes.every(pl => pl.distanceToPoint(h.point) >= -1e-6)) ?? null;
  }

  partOf(obj: THREE.Object3D) { return this.parts[obj.userData.partIdx as number]; }

  /** A point in the part's own coordinates where the part is shown (its group may be moved and turned). */
  toWorld(p: Part, v: V3 | THREE.Vector3) {
    const w = Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : v.clone();
    return w.applyMatrix4(this.placing(p));
  }

  /** A direction in the part's own coordinates as shown (turned with the part's group, unit length). */
  dirToWorld(p: Part, v: V3 | THREE.Vector3) {
    const w = Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : v.clone();
    return w.transformDirection(this.placing(p));
  }

  /** A shown point back in the part's own coordinates. */
  toPart(p: Part, v: THREE.Vector3) {
    return v.clone().applyMatrix4(new THREE.Matrix4().copy(this.placing(p)).invert());
  }

  /** The part's placement: its group's position, rotation and scale. */
  placing(p: Part) {
    p.group.updateMatrix();
    return p.group.matrix;
  }

  // ---------- explode ----------

  explodeFactor = 0;

  computeExplodeVectors() {
    if (!this.tree) return;
    const centerOf = (n: TreeNode): THREE.Vector3 | null => {
      const b = new THREE.Box3();
      const add = (m: TreeNode) => { m.parts.forEach(i => { const d = this.parts[i].data; b.expandByPoint(new THREE.Vector3(...d.bboxMin)); b.expandByPoint(new THREE.Vector3(...d.bboxMax)); }); m.children.forEach(add); };
      add(n);
      return b.isEmpty() ? null : b.getCenter(new THREE.Vector3());
    };
    const walk = (n: TreeNode, acc: THREE.Vector3, parentCenter: THREE.Vector3) => {
      const c = centerOf(n) ?? parentCenter;
      const here = acc.clone().add(c.clone().sub(parentCenter));
      for (const i of n.parts) this.parts[i].explodeVec.copy(here).add(this.parts[i].center.clone().sub(c));
      for (const ch of n.children) walk(ch, here, c);
    };
    const root = centerOf(this.tree) ?? new THREE.Vector3();
    walk(this.tree, new THREE.Vector3(), root);
  }

  setExplode(f: number) {
    this.explodeFactor = f;
    this.updatePartPositions();
  }

  updatePartPositions() {
    for (const p of this.parts) p.group.position.copy(p.explodeVec).multiplyScalar(this.explodeFactor * 1.2).add(p.userOffset);
    this.modelRoot.updateMatrixWorld(true);
    this.invalidate();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.resizeObs.disconnect();
    this.clear();
    this.ground.dispose();
    this.renderer.dispose();
  }
}
