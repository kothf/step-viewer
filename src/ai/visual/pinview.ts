// Pins on faces (docs/FRS-ai.md 7.10, AIV5), on screen: a numbered violet pin on each place the answer names.
// Hover or focus shows the remark and tints the place; a click lights up its chip in the answer.
import * as THREE from "three";
import type { Viewer } from "../../viewer/Viewer";
import type { PartDoc } from "../../model/types";
import { t, onLangChange } from "../../i18n";
import { type FaceSet, facesByName } from "./probe";
import type { Mark } from "./marks";
import { type Pin, type Spot, featureFaces, pinSpot } from "./pins";

export interface PinHost {
  viewer: Viewer;
  doc(): PartDoc | null;
  shown(): FaceSet | null;
  /** A pin was clicked: its chip in the answer lights up. */
  chip(n: number): void;
  /** Words for a pin's place ("Fillet1", "Mark 2"). */
  label(p: Pin): string;
}

const VIOLET_HOT = 0x9775fa;
/** How far a pin stands off its face on screen, px. */
const LIFT_PX = 10;

interface Shown {
  pin: Pin;
  /** World place and outward direction; null = not on the model now. */
  at: THREE.Vector3 | null;
  dir: THREE.Vector3;
  faces: string[];
  /** Mark points (world), for a mark pin's tint. */
  line: THREE.Vector3[];
  el: HTMLButtonElement;
  behind: boolean;
}

export class AiPins {
  private list: Shown[] = [];
  private group = new THREE.Group();
  private layer: HTMLElement;
  private tip: HTMLElement;
  private hook = () => this.place();
  private hotN: number | null = null;
  private hotMesh: THREE.Object3D | null = null;
  private ray = new THREE.Raycaster();
  private stopped = false;
  hidden = false;

  constructor(private host: PinHost, pins: Pin[], private marks: Mark[]) {
    const v = host.viewer;
    this.group.userData.aiPins = true;
    v.scene.add(this.group);
    this.layer = document.createElement("div");
    this.layer.className = "ai-pins";
    this.layer.setAttribute("role", "group");
    this.tip = document.createElement("div");
    this.tip.className = "ai-pintip";
    this.tip.setAttribute("role", "tooltip");
    this.tip.id = "ai-pintip";
    this.tip.hidden = true;
    this.layer.appendChild(this.tip);
    v.container.appendChild(this.layer);
    v.beforeRender.push(this.hook);
    for (const p of pins) this.add(p);
    this.words();
    onLangChange(() => { if (!this.stopped) this.words(); });
    this.rebuilt();
  }

  private add(pin: Pin) {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "ai-pin";
    el.dataset.pin = String(pin.n);
    el.textContent = String(pin.n);
    el.addEventListener("click", () => { this.host.chip(pin.n); this.flash(pin.n); });
    el.addEventListener("pointerenter", () => this.setHot(pin.n));
    el.addEventListener("pointerleave", () => { if (document.activeElement !== el) this.setHot(null); });
    el.addEventListener("focus", () => this.setHot(pin.n));
    el.addEventListener("blur", () => { if (this.hotN === pin.n) this.setHot(null); });
    el.addEventListener("keydown", e => { if (e.key === "Escape") { el.blur(); this.setHot(null); } });
    this.layer.appendChild(el);
    this.list.push({ pin, at: null, dir: new THREE.Vector3(0, 0, 1), faces: [], line: [], el, behind: false });
  }

  private words() {
    this.layer.setAttribute("aria-label", t("Pins from the answer"));
    for (const s of this.list) s.el.setAttribute("aria-label", t("Pin {n}: {place}. {remark}", { n: s.pin.n, place: this.host.label(s.pin), remark: s.pin.remark }));
    if (this.hotN != null) this.showTip(this.hotN);
  }

  /** The part was built again: pins onto the faces shown now. */
  rebuilt() {
    if (this.stopped) return;
    const set = this.host.shown(), part = this.host.viewer.parts[0], doc = this.host.doc();
    const faces = set ? facesByName(set) : null;
    for (const s of this.list) {
      let spot: Spot | null = null;
      const r = s.pin.ref;
      s.line = [];
      if (r.kind === "mark") {
        const m = this.marks.find(x => x.n === r.n);
        s.faces = [];
        if (m?.points.length && part) {
          const c = m.kind === "circle" || m.kind === "rect" ? m.points[0] : m.points[Math.floor((m.points.length - 1) / 2)];
          spot = { at: c, normal: m.normal ?? this.faceNormal(faces, m.face) ?? [0, 0, 1], face: m.face };
          s.line = m.points.map(p => this.host.viewer.toWorld(part, p));
        }
      } else if (faces && set) {
        const id = r.kind === "feature" ? (doc?.features.find(f => f.id === r.id)?.id ?? null) : null;
        s.faces = r.kind === "face" ? (faces.has(r.face) ? [r.face] : []) : id ? featureFaces(faces.keys(), id) : [];
        spot = pinSpot(s.faces.map(name => ({ name, f: faces.get(name)! })), set.data.positions, set.data.index);
      } else s.faces = [];
      if (spot && part) {
        s.at = this.host.viewer.toWorld(part, spot.at);
        s.dir = this.host.viewer.dirToWorld(part, spot.normal).normalize();
      } else s.at = null;
      s.el.classList.toggle("gone", !s.at);
    }
    if (this.hotN != null) this.setHot(this.hotN);
    this.host.viewer.invalidate();
  }

  private faceNormal(faces: Map<string, { normal?: number[] }> | null, face: string): [number, number, number] | null {
    const n = faces?.get(face)?.normal;
    return n && n.length === 3 ? [n[0], n[1], n[2]] : null;
  }

  /** Each frame: pins follow their places; a pin the model hides is dimmed. */
  private place() {
    const v = this.host.viewer, r = v.container.getBoundingClientRect(), cam = v.camera, part = v.parts[0];
    const meshes = part ? [part.mesh] : [];
    (this.ray as unknown as { firstHitOnly: boolean }).firstHitOnly = v.clipPlanes.length === 0;
    for (const s of this.list) {
      if (!s.at || this.hidden) { s.el.hidden = true; continue; }
      const lift = s.at.clone().addScaledVector(s.dir, v.pxWorld(s.at) * LIFT_PX);
      const p = lift.clone().project(cam);
      const x = (p.x + 1) / 2 * r.width, y = (1 - p.y) / 2 * r.height;
      const off = p.z > 1 || x < 0 || y < 0 || x > r.width || y > r.height;
      s.el.hidden = off;
      if (off) continue;
      s.el.style.transform = `translate(${Math.round(x - 12)}px, ${Math.round(y - 12)}px)`;
      // Hidden by the model: something lies between the camera and the place (a little short of it).
      const from = cam.position.clone(), to = s.at.clone().addScaledVector(s.dir, v.pxWorld(s.at) * 2);
      const d = to.clone().sub(from), len = d.length();
      if ((cam as THREE.Camera & { isOrthographicCamera?: boolean }).isOrthographicCamera) {
        const look = new THREE.Vector3(); cam.getWorldDirection(look);
        from.copy(to).addScaledVector(look, -1e6);
        this.ray.set(from, look); this.ray.far = 1e6;
      } else { this.ray.set(from, d.normalize()); this.ray.far = len; }
      const behind = meshes.length > 0 && this.ray.intersectObjects(meshes, false).length > 0;
      if (behind !== s.behind) { s.behind = behind; s.el.classList.toggle("behind", behind); }
    }
    if (this.hotN != null && !this.tip.hidden) this.placeTip(this.hotN);
  }

  private showTip(n: number) {
    const s = this.list.find(x => x.pin.n === n);
    if (!s || s.el.hidden) { this.tip.hidden = true; return; }
    this.tip.textContent = "";
    const head = document.createElement("b");
    head.textContent = `${n} · ${this.host.label(s.pin)}`;
    head.setAttribute("translate", "no");
    const body = document.createElement("span");
    body.textContent = s.pin.remark;
    this.tip.append(head, body);
    if (s.behind) { const b = document.createElement("i"); b.textContent = t("Behind the model from here"); this.tip.append(b); }
    this.tip.hidden = false;
    s.el.setAttribute("aria-describedby", "ai-pintip");
    this.placeTip(n);
  }

  private placeTip(n: number) {
    const s = this.list.find(x => x.pin.n === n);
    if (!s) return;
    const m = /translate\((-?\d+)px, (-?\d+)px\)/.exec(s.el.style.transform);
    if (!m) return;
    const w = this.layer.clientWidth, tw = this.tip.offsetWidth;
    const x = Math.min(Math.max(4, +m[1] + 30), Math.max(4, w - tw - 4));
    this.tip.style.transform = `translate(${x}px, ${+m[2] - 4}px)`;
  }

  /** Lights up a pin, its place and its tooltip (`null` = none). */
  setHot(n: number | null) {
    this.hotN = n != null && this.list.some(s => s.pin.n === n) ? n : null;
    for (const s of this.list) { s.el.classList.toggle("hot", s.pin.n === this.hotN); if (s.pin.n !== this.hotN) s.el.removeAttribute("aria-describedby"); }
    this.tint(this.list.find(s => s.pin.n === this.hotN) ?? null);
    if (this.hotN == null) this.tip.hidden = true; else this.showTip(this.hotN);
    this.host.viewer.invalidate();
  }

  /** The place of a pin, tinted while it is hot: its faces, or a mark's line. */
  private tint(s: Shown | null) {
    if (this.hotMesh) { this.hotMesh.traverse(o => (o as THREE.Mesh).geometry?.dispose()); this.hotMesh.removeFromParent(); this.hotMesh = null; }
    if (!s || !s.at) return;
    const set = this.host.shown(), part = this.host.viewer.parts[0];
    if (s.faces.length && set && part) {
      const faces = facesByName(set), P = set.data.positions, I = set.data.index, pts: number[] = [];
      for (const name of s.faces) {
        const f = faces.get(name);
        if (!f) continue;
        for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) {
          const w = this.host.viewer.toWorld(part, [P[3 * I[k]], P[3 * I[k] + 1], P[3 * I[k] + 2]]);
          pts.push(w.x, w.y, w.z);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: VIOLET_HOT, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
      m.renderOrder = 2500;
      this.hotMesh = m;
    } else if (s.line.length > 1) {
      const g = new THREE.BufferGeometry().setFromPoints(s.line);
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: VIOLET_HOT, depthTest: false, transparent: true }));
      l.renderOrder = 2500;
      this.hotMesh = l;
    }
    if (this.hotMesh) { this.hotMesh.userData.aiPinFace = s.pin.n; this.group.add(this.hotMesh); }
  }

  /** A short pulse on a pin (its chip in the answer was clicked); the view turns to it when the model hides it or it is off screen. */
  flash(n: number) {
    const s = this.list.find(x => x.pin.n === n);
    if (!s?.at) return false;
    if (s.behind || s.el.hidden) this.host.viewer.viewFrom(s.dir.clone(), true);
    s.el.classList.remove("flash");
    void s.el.offsetWidth;
    s.el.classList.add("flash");
    this.setHot(n);
    return true;
  }

  /** The pin's button (focus goes there from its chip). */
  button(n: number) { return this.list.find(x => x.pin.n === n)?.el ?? null; }
  /** Pins placed on the model now, by number. */
  placed(n: number) { return !!this.list.find(x => x.pin.n === n)?.at; }

  setHidden(on: boolean) {
    this.hidden = on;
    if (on) { this.setHot(null); for (const s of this.list) s.el.hidden = true; }
    this.group.visible = !on;
    this.host.viewer.invalidate();
  }

  state() {
    return {
      hidden: this.hidden, hot: this.hotN, tip: this.tip.hidden ? null : this.tip.textContent,
      pins: this.list.map(s => ({ n: s.pin.n, ref: s.pin.ref, remark: s.pin.remark, faces: s.faces, placed: !!s.at, shown: !s.el.hidden, behind: s.behind, at: s.at?.toArray() ?? null, label: s.el.getAttribute("aria-label") })),
    };
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    const v = this.host.viewer, i = v.beforeRender.indexOf(this.hook);
    if (i >= 0) v.beforeRender.splice(i, 1);
    this.tint(null);
    this.group.removeFromParent();
    this.layer.remove();
    this.list = [];
    v.invalidate();
  }
}
