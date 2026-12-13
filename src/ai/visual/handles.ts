// Handles on the result under review (docs/FRS-ai.md 7, AIV1): each length variable the result added gets a violet
// arrow on the face it moves. Dragging the arrow, or the keys on its label, changes the variable: no request goes out.
import * as THREE from "three";
import type { Viewer } from "../../viewer/Viewer";
import type { PartDoc } from "../../model/types";
import { t, onLangChange } from "../../i18n";
import { ModifyBox } from "../../modifyBox";
import { type Mover, type FaceSet, type Measured, literalLength, lengthText, UNIT_MM, facesByName, newProblem, niceStep, anchorOf, dragValue } from "./probe";
export { niceStep, anchorOf, dragValue };

export interface HandleHost {
  viewer: Viewer;
  doc(): PartDoc | null;
  /** The shown part's faces and their names; null while a command is open or nothing is shown. */
  shown(): FaceSet | null;
  /** Failing features of the shown build, "Feature: message". */
  problems(): string[];
  building(): boolean;
  /** Where each variable's handle goes (builds the part off screen). */
  measure(doc: PartDoc, names: string[]): Promise<Measured[]>;
  /** Sets a variable as one undo step; gives an error text or "". */
  set(name: string, expr: string): string;
  mark(): number | null;
  collapse(mark: number, label: string): void;
  /** A handle is hovered or focused (null = none): the Parameters row lights up with it. */
  hot(name: string | null): void;
  /** The status line under the parameters; a function, so it can be written again in another language. */
  status(text: () => string): void;
  /** Esc on a label: focus goes to Keep. */
  focusKeep(): void;
}

const VIOLET = 0x7048e8, VIOLET_HOT = 0x9775fa;
/** Arrow length on screen, px. */
const ARROW_PX = 56;
/** One drag step: about this many pixels (Shift: one). */
const STEP_PX = 6;
/** Rebuilds while dragging, at most one per this many ms. */
const DRAG_MS = 150;

interface Handle {
  name: string;
  mover: Mover;
  unit: string;
  bare: boolean;
  /** The value shown (mm), and the last one known to build. */
  mm: number;
  good: number;
  /** World place and direction of the arrow (unit), null when its face is not shown. */
  at: THREE.Vector3 | null;
  dir: THREE.Vector3;
  /** Where the arrow is drawn: `at` + the drag's preview offset. */
  shift: number;
  arrow: THREE.Group;
  pick: THREE.Mesh;
  label: HTMLElement;
}

const mats = new Map<number, THREE.MeshBasicMaterial>();
const mat = (c: number) => {
  let m = mats.get(c);
  if (!m) { m = new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true }); mats.set(c, m); }
  return m;
};
const SHAFT = new THREE.CylinderGeometry(0.05, 0.05, 0.72, 10).translate(0, 0.36, 0);
const HEAD = new THREE.ConeGeometry(0.16, 0.28, 16).translate(0, 0.86, 0);
const PICK = new THREE.CylinderGeometry(0.28, 0.28, 1.1, 8).translate(0, 0.5, 0);
const PICK_MAT = new THREE.MeshBasicMaterial({ visible: false });

export class AiHandles {
  private list: Handle[] = [];
  private group = new THREE.Group();
  private layer: HTMLElement;
  private hook = () => this.place();
  private measuring = true;
  private stopped = false;
  private hotName: string | null = null;
  private hotFace: THREE.Mesh | null = null;
  private drag: { h: Handle; mark: number | null; s0: number; v0: number; at: THREE.Vector3; last: number; timer: number; sent: string } | null = null;
  /** A value set and not yet seen built: put back to `good` when its build brings a new problem. */
  private checking: { name: string; before: string[] } | null = null;
  private box: ModifyBox | null = null;
  private ray = new THREE.Raycaster();

  constructor(private host: HandleHost, private names: string[]) {
    const v = host.viewer;
    this.group.userData.aiHandles = true;
    v.scene.add(this.group);
    this.layer = document.createElement("div");
    this.layer.className = "ai-hdls";
    v.container.appendChild(this.layer);
    v.beforeRender.push(this.hook);
    window.addEventListener("pointerdown", this.down, true);
    v.renderer.domElement.addEventListener("pointermove", this.hover);
    v.renderer.domElement.addEventListener("pointerleave", this.leave);
    host.status(() => t("Finding handles on the model…"));
    onLangChange(() => { if (!this.stopped) for (const h of this.list) this.text(h); });
    void this.measure(names);
  }

  /** Handles as shown, for tests. */
  state() {
    return {
      measuring: this.measuring,
      hot: this.hotName,
      dragging: this.drag?.h.name ?? null,
      handles: this.list.map(h => ({
        name: h.name, face: h.mover.face, kind: h.mover.kind, rate: h.mover.rate, value: lengthText(h.mm, h.unit, h.bare), shown: !!h.at,
        at: h.at ? h.at.toArray() : null, dir: h.dir.toArray(), label: h.label.textContent,
      })),
    };
  }

  private async measure(names: string[]) {
    const doc = this.host.doc();
    const got = doc ? await this.host.measure(doc, names).catch(() => [] as Measured[]) : [];
    if (this.stopped) return;
    this.measuring = false;
    for (const m of got) if (m.mover) this.add(m.name, m.mover);
    this.rebuilt();
    this.host.status(() => this.list.length ? t("Drag a violet arrow on the model or type a value.") : "");
  }

  private add(name: string, mover: Mover) {
    const v = this.host.doc()?.vars?.find(x => x.name === name), lit = v && literalLength(v.expr);
    if (!lit) return;
    const arrow = new THREE.Group(), shaft = new THREE.Mesh(SHAFT, mat(VIOLET)), head = new THREE.Mesh(HEAD, mat(VIOLET)), pick = new THREE.Mesh(PICK, PICK_MAT);
    for (const m of [shaft, head]) m.renderOrder = 2600;
    pick.userData.aiHandle = name;
    arrow.add(shaft, head, pick);
    arrow.userData.aiHandle = name;
    this.group.add(arrow);
    const label = document.createElement("div");
    label.className = "ai-hdl";
    label.tabIndex = 0;
    label.setAttribute("role", "spinbutton");
    label.setAttribute("translate", "no");
    label.dataset.hdl = name;
    label.addEventListener("keydown", e => this.key(e, h));
    label.addEventListener("click", () => this.modify(h));
    label.addEventListener("pointerenter", () => this.setHot(name));
    label.addEventListener("pointerleave", () => { if (document.activeElement !== label) this.setHot(null); });
    label.addEventListener("focus", () => this.setHot(name));
    label.addEventListener("blur", () => { if (this.hotName === name) this.setHot(null); });
    this.layer.appendChild(label);
    const h: Handle = { name, mover, unit: lit.unit, bare: lit.bare, mm: lit.mm, good: lit.mm, at: null, dir: new THREE.Vector3(0, 0, 1), shift: 0, arrow, pick, label };
    this.list.push(h);
    this.text(h);
  }

  private text(h: Handle) {
    const v = lengthText(h.mm, h.unit, h.bare), shown = h.bare ? `${v} ${h.unit}` : v;
    h.label.textContent = `${h.name} ${shown}`;
    h.label.setAttribute("aria-label", h.name);
    h.label.setAttribute("aria-valuenow", String(+(h.mm / UNIT_MM[h.unit]).toFixed(6)));
    h.label.setAttribute("aria-valuetext", shown);
    h.label.setAttribute("aria-description", t("Drag the arrow or use the arrow keys. Enter types a value"));
  }

  /** The part was built again (or its document changed): values from the document, arrows onto the faces shown. */
  rebuilt() {
    if (this.stopped || this.measuring) return;
    const doc = this.host.doc(), set = this.host.shown(), part = this.host.viewer.parts[0];
    const faces = set ? facesByName(set) : null;
    for (const h of [...this.list]) {
      const lit = literalLength(doc?.vars?.find(x => x.name === h.name)?.expr ?? "");
      if (!lit) { this.drop(h); continue; }
      if (this.drag?.h !== h) { h.mm = lit.mm; h.unit = lit.unit; h.bare = lit.bare; h.shift = 0; this.text(h); }
      const f = faces?.get(h.mover.face), a = f && set && part ? anchorOf(f, h.mover, set.data.positions, set.data.index) : null;
      if (a && part) {
        h.at = this.host.viewer.toWorld(part, a.at);
        h.dir = this.host.viewer.dirToWorld(part, a.dir).normalize();
        if (this.drag?.h === h) {
          // The face moved under the pointer: measure the drag from where it is now, so the value keeps following the pointer.
          this.drag.s0 -= h.at.clone().sub(this.drag.at).dot(h.dir);
          this.drag.at.copy(h.at);
          h.shift = (h.mm - lit.mm) * Math.abs(h.mover.rate);
        }
      } else if (this.drag?.h !== h) h.at = null;
    }
    this.check();
    if (this.hotName) this.setHot(this.hotName);
    this.host.viewer.invalidate();
  }

  /** A value was set from the Parameters card: its build is checked like a drag's. */
  noteSet(name: string) {
    if (this.list.some(h => h.name === name)) this.checking = { name, before: this.host.problems() };
  }

  private check() {
    const c = this.checking;
    if (!c || this.host.building() || this.drag) return;
    const h = this.list.find(x => x.name === c.name);
    this.checking = null;
    if (!h) return;
    const bad = newProblem(c.before, this.host.problems());
    if (!bad) { h.good = h.mm; return; }
    const tried = lengthText(h.mm, h.unit, h.bare), back = lengthText(h.good, h.unit, h.bare);
    if (Math.abs(h.mm - h.good) < 1e-9) return;
    this.host.set(h.name, back);
    const problem = bad.replace(/[.\s]+$/, "");
    this.host.status(() => t("{name} = {value} does not build: {problem}. Put back {good}.", { name: h.name, value: tried, problem, good: back }));
  }

  private drop(h: Handle) {
    h.arrow.removeFromParent();
    h.label.remove();
    this.list = this.list.filter(x => x !== h);
    if (this.hotName === h.name) this.setHot(null);
  }

  /** Each frame: arrows keep their size on screen, labels follow their tips. */
  private place() {
    const v = this.host.viewer, r = v.container.getBoundingClientRect(), cam = v.camera;
    for (const h of this.list) {
      if (!h.at) { h.arrow.visible = false; h.label.hidden = true; continue; }
      const base = h.at.clone().addScaledVector(h.dir, h.shift);
      const s = v.pxWorld(base) * ARROW_PX;
      h.arrow.visible = true;
      h.arrow.position.copy(base);
      h.arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), h.dir);
      h.arrow.scale.setScalar(s);
      const tip = base.clone().addScaledVector(h.dir, s * 1.15).project(cam);
      const x = (tip.x + 1) / 2 * r.width, y = (1 - tip.y) / 2 * r.height;
      const off = tip.z > 1 || x < 0 || y < 0 || x > r.width || y > r.height;
      h.label.hidden = off;
      if (!off) h.label.style.transform = `translate(${Math.round(x + 6)}px, ${Math.round(y - 12)}px)`;
    }
  }

  private hitAt(e: { clientX: number; clientY: number }): Handle | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    if (!this.list.length) return null;
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), v.camera);
    const hits = this.ray.intersectObjects(this.list.filter(h => h.arrow.visible).map(h => h.pick), false);
    const name = hits[0]?.object.userData.aiHandle as string | undefined;
    return name ? this.list.find(h => h.name === name) ?? null : null;
  }

  private hover = (e: PointerEvent) => {
    if (this.drag) return;
    const h = this.hitAt(e);
    this.host.viewer.renderer.domElement.style.cursor = h ? "grab" : "";
    if ((h?.name ?? null) !== this.hotName && !(this.hotName && document.activeElement === this.labelOf(this.hotName))) this.setHot(h?.name ?? null);
  };

  private leave = () => {
    if (this.drag) return;
    this.host.viewer.renderer.domElement.style.cursor = "";
    if (this.hotName && document.activeElement !== this.labelOf(this.hotName)) this.setHot(null);
  };

  private labelOf(name: string) { return this.list.find(h => h.name === name)?.label ?? null; }

  /** Lights up a handle, its face and its Parameters row (`null` = none). */
  setHot(name: string | null) {
    this.hotName = name && this.list.some(h => h.name === name) ? name : null;
    for (const h of this.list) {
      const on = h.name === this.hotName;
      h.label.classList.toggle("hot", on);
      for (const m of h.arrow.children) if (m !== h.pick) (m as THREE.Mesh).material = mat(on ? VIOLET_HOT : VIOLET);
    }
    this.faceMark(this.list.find(h => h.name === this.hotName) ?? null);
    this.host.hot(this.hotName);
    this.host.viewer.invalidate();
  }

  /** The face a handle moves, tinted while the handle is hot. */
  private faceMark(h: Handle | null) {
    if (this.hotFace) { this.hotFace.geometry.dispose(); this.hotFace.removeFromParent(); this.hotFace = null; }
    const set = h && this.host.shown(), part = this.host.viewer.parts[0];
    const f = set && h ? facesByName(set).get(h.mover.face) : null;
    if (!f || !set || !part) return;
    const P = set.data.positions, I = set.data.index, pts: number[] = [];
    for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) {
      const w = this.host.viewer.toWorld(part, [P[3 * I[k]], P[3 * I[k] + 1], P[3 * I[k] + 2]]);
      pts.push(w.x, w.y, w.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: VIOLET_HOT, transparent: true, opacity: 0.35, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }));
    m.renderOrder = 2500;
    m.userData.aiHandleFace = h!.name;
    this.group.add(m);
    this.hotFace = m;
  }

  /** The point along the arrow's line nearest the pointer's ray (signed distance from `at`); null when they are near parallel. */
  private along(e: { clientX: number; clientY: number }, at: THREE.Vector3, dir: THREE.Vector3): number | null {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), v.camera);
    const o = this.ray.ray.origin, d = this.ray.ray.direction;
    const w = at.clone().sub(o), b = dir.dot(d), den = 1 - b * b;
    if (den < 1e-4) return null;
    return (b * d.dot(w) - dir.dot(w)) / den;
  }

  /** Step of a drag in mm: about STEP_PX on screen (Shift: one pixel), 1-2-5 in the variable's own unit. */
  private stepOf(h: Handle, at: THREE.Vector3, fine: boolean) {
    const u = UNIT_MM[h.unit];
    return niceStep(this.host.viewer.pxWorld(at) * (fine ? 1 : STEP_PX) / Math.abs(h.mover.rate || 1) / u) * u;
  }

  private down = (e: PointerEvent) => {
    if (e.button !== 0 || e.target !== this.host.viewer.renderer.domElement || this.drag) return;
    const h = this.hitAt(e);
    if (!h || !h.at) return;
    const s0 = this.along(e, h.at, h.dir);
    if (s0 == null) return;
    e.preventDefault(); e.stopImmediatePropagation();
    this.box?.close(false);
    this.drag = { h, mark: this.host.mark(), s0, v0: h.mm, at: h.at.clone(), last: 0, timer: 0, sent: lengthText(h.mm, h.unit, h.bare) };
    this.checking = null;
    const before = this.host.problems();
    this.host.viewer.renderer.domElement.style.cursor = "grabbing";
    this.setHot(h.name);
    const move = (ev: PointerEvent) => {
      const d = this.drag;
      if (!d) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      const s = this.along(ev, d.at, h.dir);
      if (s == null) return;
      h.mm = dragValue(d.v0, s - d.s0, h.mover.rate, this.stepOf(h, d.at, ev.shiftKey));
      h.shift = (h.mm - d.v0) * Math.abs(h.mover.rate);
      this.text(h);
      this.host.viewer.invalidate();
      const now = performance.now();
      if (now - d.last >= DRAG_MS) this.send(); else if (!d.timer) d.timer = window.setTimeout(() => this.send(), DRAG_MS - (now - d.last));
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      const d = this.drag;
      if (!d) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      this.send();
      clearTimeout(d.timer);
      this.drag = null;
      this.host.viewer.renderer.domElement.style.cursor = "grab";
      if (d.mark != null && Math.abs(h.mm - d.v0) > 1e-9) this.host.collapse(d.mark, t("Change {name}", { name: h.name }));
      this.checking = { name: h.name, before };
      this.check();
      // The click that ends a drag picks nothing.
      window.addEventListener("click", ce => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
      setTimeout(() => this.host.viewer.invalidate(), 0);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };

  /** Sends the dragged value as a rebuild, unless it is the one sent last. */
  private send() {
    const d = this.drag;
    if (!d) return;
    clearTimeout(d.timer); d.timer = 0;
    d.last = performance.now();
    const text = lengthText(d.h.mm, d.h.unit, d.h.bare);
    if (text === d.sent) return;
    d.sent = text;
    this.host.set(d.h.name, text);
  }

  /** Sets a handle's value from the keyboard or the Modify box: one undo step, checked once built. */
  private setValue(h: Handle, mm: number) {
    if (!(mm > 0) || Math.abs(mm - h.mm) < 1e-9) return;
    const before = this.host.problems();
    const err = this.host.set(h.name, lengthText(mm, h.unit, h.bare));
    if (err) { this.host.status(() => err); return; }
    h.mm = mm;
    this.text(h);
    this.checking = { name: h.name, before };
  }

  private key(e: KeyboardEvent, h: Handle) {
    const u = UNIT_MM[h.unit], k = e.key;
    let step = 0;
    if (k === "ArrowUp" || k === "ArrowRight") step = 1;
    else if (k === "ArrowDown" || k === "ArrowLeft") step = -1;
    else if (k === "PageUp") step = 10;
    else if (k === "PageDown") step = -10;
    if (step) {
      e.preventDefault(); e.stopPropagation();
      const by = (e.shiftKey && Math.abs(step) === 1 ? 0.1 : 1) * step * u;
      const next = Math.round((h.mm + by) / u * 1e6) / 1e6 * u;
      this.setValue(h, next > 0 ? next : h.mm);
      return;
    }
    if (k === "Enter" || k === " ") { e.preventDefault(); e.stopPropagation(); this.modify(h); return; }
    if (k === "Escape") { e.preventDefault(); e.stopPropagation(); this.host.focusKeep(); return; }
    if (k !== "Tab") e.stopPropagation();
  }

  /** Types a value in the Modify box by the label. */
  private modify(h: Handle) {
    if (this.drag) return;
    this.box?.close(false);
    const r = h.label.getBoundingClientRect();
    this.box = new ModifyBox({
      at: { x: r.left, y: r.bottom + 4 },
      title: h.name,
      value: lengthText(h.mm, h.unit, h.bare),
      accept: text => {
        const lit = literalLength(text);
        if (!lit || !(lit.mm > 0)) return false;
        this.setValue(h, lit.mm);
        return true;
      },
      cancel: () => h.label.focus(),
    });
  }

  /** Focus to the first handle's label (from the Parameters card). */
  focusFirst() { this.list.find(h => !h.label.hidden)?.label.focus(); }

  get count() { return this.list.length; }

  /** A handle is (or may be, while measuring) on the model for this variable. */
  has(name: string) { return this.measuring ? this.names.includes(name) : this.list.some(h => h.name === name); }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.box?.close(false);
    const v = this.host.viewer, i = v.beforeRender.indexOf(this.hook);
    if (i >= 0) v.beforeRender.splice(i, 1);
    window.removeEventListener("pointerdown", this.down, true);
    v.renderer.domElement.removeEventListener("pointermove", this.hover);
    v.renderer.domElement.removeEventListener("pointerleave", this.leave);
    v.renderer.domElement.style.cursor = "";
    this.faceMark(null);
    this.group.removeFromParent();
    this.layer.remove();
    this.list = [];
    this.host.hot(null);
    this.host.status(() => "");
    v.invalidate();
  }
}
