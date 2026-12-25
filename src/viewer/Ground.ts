// A light shadow on the ground under the model (design review item 9). The parts are drawn once from below into a
// small picture, darker where they come close to the ground, blurred, and laid under the model; it is made again only
// when a part moves, hides or changes. Shaded views only, and never while sectioning.
import * as THREE from "three";
import type { Part } from "./Viewer";

const SIZE = 384;
/** Room round the model for the soft edge, as a share of its larger side. */
const MARGIN = 0.18;
/** Past this many triangles a moving model's shadow waits until the parts stand still. */
const LIVE_TRIS = 300_000, QUIET_MS = 250;

export interface GroundHost { parts: Part[]; scene: THREE.Scene; renderer: THREE.WebGLRenderer; invalidate(): void }

export class GroundShadow {
  enabled = true;
  /** Shadow darkness (0..1), by theme. */
  strength = 0.3;
  /** Times the picture was made (tests). */
  made = 0;
  private plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  private a: THREE.WebGLRenderTarget | null = null;
  private b: THREE.WebGLRenderTarget | null = null;
  private depth: THREE.ShaderMaterial | null = null;
  private blur: THREE.ShaderMaterial | null = null;
  private quad: THREE.Mesh | null = null;
  private sig = new Float64Array(0);
  private shown: Part[] = [];
  private stale = true;
  private changedAt = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private host: GroundHost) {}

  get visible() { return !!this.plane?.visible; }
  /** Where the ground is (tests). */
  get z() { return this.plane?.position.z ?? null; }

  /** Before each picture: `on` = the view shows a shaded, uncut model now. */
  sync(on: boolean) {
    const parts = on && this.enabled ? this.host.parts.filter(p => p.visible && p.opacity >= 1) : [];
    if (!parts.length) { if (this.plane) this.plane.visible = false; this.stale = true; return; }
    const moved = this.changed(parts), now = performance.now();
    if (moved) { this.stale = true; this.changedAt = now; }
    if (this.stale) {
      const tris = parts.reduce((n, p) => n + p.data.index.length / 3, 0);
      if (tris > LIVE_TRIS && this.made && now - this.changedAt < QUIET_MS) {
        if (this.plane) this.plane.visible = false;
        this.timer ??= setTimeout(() => { this.timer = null; this.host.invalidate(); }, QUIET_MS + 20);
        return;
      }
      this.make(parts);
      this.stale = false;
    }
    this.plane!.visible = true;
    this.plane!.material.opacity = this.strength;
  }

  private changed(parts: Part[]) {
    let diff = parts.length !== this.shown.length || parts.some((p, i) => p !== this.shown[i]);
    if (diff) { this.sig = new Float64Array(parts.length * 16); this.shown = parts; }
    parts.forEach((p, i) => {
      p.group.updateMatrixWorld();
      const e = p.mesh.matrixWorld.elements;
      for (let k = 0; k < 16; k++) if (this.sig[16 * i + k] !== e[k]) { this.sig[16 * i + k] = e[k]; diff = true; }
    });
    return diff;
  }

  private setup() {
    if (this.plane) return;
    const rt = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true, stencilBuffer: false });
    this.a = rt(); this.b = rt();
    // Seen from straight below without a camera: x, y across the picture, the lowest surface in front.
    this.depth = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, blending: THREE.NoBlending,
      uniforms: { c: { value: new THREE.Vector3() }, h: { value: new THREE.Vector3(1, 1, 1) } },
      vertexShader: "uniform vec3 c; uniform vec3 h; varying float up; void main() { vec3 q = ((modelMatrix * vec4(position, 1.0)).xyz - c) / h; up = q.z; gl_Position = vec4(q.xy, q.z * 1.98 - 0.99, 1.0); }",
      fragmentShader: "varying float up; void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, mix(1.0, 0.3, clamp(up * 1.6, 0.0, 1.0))); }",
    });
    this.blur = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { map: { value: null }, step: { value: new THREE.Vector2() } },
      vertexShader: "varying vec2 at; void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D map; uniform vec2 step; varying vec2 at; void main() { float s = 0.0, n = 0.0; for (int i = -12; i <= 12; i++) { float w = exp(-float(i * i) / 60.0); s += w * texture2D(map, at + step * float(i)).a; n += w; } gl_FragColor = vec4(0.0, 0.0, 0.0, s / n); }",
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.a.texture, transparent: true, depthWrite: false, toneMapped: false }));
    this.plane.raycast = () => {};
    this.plane.renderOrder = 1;
    this.plane.userData.ground = true;
    this.host.scene.add(this.plane);
  }

  private make(parts: Part[]) {
    this.setup();
    const box = new THREE.Box3(), one = new THREE.Box3();
    const scene = new THREE.Scene();
    for (const p of parts) {
      const g = p.mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      box.union(one.copy(g.boundingBox!).applyMatrix4(p.mesh.matrixWorld));
      const m = new THREE.Mesh(g, this.depth!);
      m.matrixAutoUpdate = false; m.matrix.copy(p.mesh.matrixWorld); m.frustumCulled = false;
      scene.add(m);
    }
    const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const half = (Math.max(s.x, s.y) * (0.5 + MARGIN)) || 1;
    this.depth!.uniforms.c.value.set(c.x, c.y, box.min.z);
    this.depth!.uniforms.h.value.set(half, half, Math.max(s.z, half * 1e-3));
    const r = this.host.renderer, was = r.getRenderTarget(), auto = r.autoClear, cam = new THREE.Camera();
    r.autoClear = true;
    try {
      r.setRenderTarget(this.a); r.render(scene, cam);
      const q = new THREE.Scene(); q.add(this.quad!);
      for (const spread of [1.6, 0.8]) for (const across of [true, false]) {
        const [from, to] = across ? [this.a!, this.b!] : [this.b!, this.a!];
        this.blur!.uniforms.map.value = from.texture;
        this.blur!.uniforms.step.value.set(across ? spread / SIZE : 0, across ? 0 : spread / SIZE);
        r.setRenderTarget(to); r.render(q, cam);
      }
    } finally { r.setRenderTarget(was); r.autoClear = auto; }
    const pl = this.plane!;
    pl.scale.set(2 * half, 2 * half, 1);
    pl.position.set(c.x, c.y, box.min.z - 1e-3 * half);
    pl.updateMatrixWorld();
    this.made++;
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    this.a?.dispose(); this.b?.dispose(); this.depth?.dispose(); this.blur?.dispose(); this.quad?.geometry.dispose();
    if (this.plane) { this.host.scene.remove(this.plane); this.plane.geometry.dispose(); this.plane.material.dispose(); this.plane = null; }
  }
}
