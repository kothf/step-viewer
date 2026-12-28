// The assembly's planes in the view, the tree and the Plane panel (FR-ASM-044): which are drawn, what a click on one or
// on its row means, and the command that makes or edits one from up to three references with a live preview.
import * as THREE from "three";
import { t } from "../i18n";
import { icon } from "../icons";
import { wireClearBox } from "../boxClearUi";
import { keepPlace } from "../keepFocus";
import { autoStep } from "../sketch/grid";
import { arrowArt, bindPlaneResize, cornerArt, disposeArt, planeArt, PLANE_COLORS, type SizedPlane } from "../viewer/planeArt";
import type { Viewer } from "../viewer/Viewer";
import { panelLack, toast } from "../ui";
import { viewItemShown } from "../viewItems";
import { guessHows, HOW_ICON, HOW_LABEL, howsOf, type PlaneHow, type PlanePlace, type RefGeo } from "../refPlane";
import { entryAt } from "../docLinks";
import { stdLabel } from "../stdLabel";
import type { V3 } from "../model/types";
import { ASM_HOME, frameOfGeo, planeIdOf, planeName, placePlanes, planeRef, stdKeyOf, stdPlace, STD_PLANES, worldRef, type PartGeo, type PlacedPlane } from "./planes";
import { originOf, refKind } from "./refGeo";
import type { Geo } from "./solver";
import type { AsmDoc, AsmPlane, AsmPlaneRef, Component, MateRef, Tf } from "./types";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const uid = () => `pl_${Math.random().toString(36).slice(2, 10)}`;
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;

const SLOTS = ["First reference", "Second reference", "Third reference"];
/** One reference in the panel; `auto`: its condition still follows from the picks. */
type DraftRef = AsmPlaneRef & { auto?: boolean };
export interface PlaneDraft { edit?: string; name: string; refs: (DraftRef | null)[]; focus: number; count: number; bad?: { i: number | "n"; text: string; msg: string } }

export interface PlaneHost {
  viewer: Viewer;
  doc(): AsmDoc | null;
  geo: PartGeo;
  find(id: string): Component | undefined;
  change(fn: (d: AsmDoc) => void): void;
  selected(): string | null;
  select(id: string | null): void;
  refText(r: MateRef): string;
  /** The open command takes a plane: the standard ones show so they can be clicked. */
  wantsPlane(): boolean;
  /** Planes picked in the open command, with the colour of their box. */
  marks(): [MateRef, number][];
  partAt(x: number, y: number): unknown;
  /** The viewer's parts that make up a component. */
  shown(comp: string): number[];
  renderPanel(): void;
  close(): void;
  /** No command is open: planes can be resized and pulled. */
  free(): boolean;
  /** Opens the Plane command with a first reference. */
  startFrom(r: MateRef): void;
  /** A plane Ctrl+clicked in the view: picked for the next mate. */
  ctrlClicked(key: string): void;
}

/** A tree row's reference: `std:XY`, `origin`, a plane's id, or `cp:<component>|<face>` for a component's own planes. */
export function rowRef(doc: AsmDoc, id: string): MateRef | null {
  if (id === "origin") return { comp: ASM_HOME, face: "@o:O" };
  if (id.startsWith("std:")) { const s = STD_PLANES.find(x => x[0] === id.slice(4)); return s ? { comp: ASM_HOME, face: s[1] } : null; }
  if (id.startsWith("cp:")) { const k = id.indexOf("|"); return { comp: id.slice(3, k), face: id.slice(k + 1) }; }
  return doc.planes?.some(p => p.id === id) ? planeRef(id) : null;
}
/** The other way round: the row that shows a plane reference. */
export function refRow(r: MateRef): string {
  if (r.comp !== ASM_HOME) return `cp:${r.comp}|${r.face}`;
  if (r.face === "@o:O") return "origin";
  return planeIdOf(r.face) ?? `std:${STD_PLANES.find(s => s[1] === r.face)?.[0] ?? "XY"}`;
}

/** The tree row of a feature of a component's part: `cf:<component>|<feature>`; `cg:` for one of the part's folders. */
export const featRow = (comp: string, feature: string) => `cf:${comp}|${feature}`;
/** What a `cf:` or `cg:` row stands for, or a component's own reference plane (`cp:<component>|@pl:<feature>`). */
export function rowFeature(id: string | null): { comp: string; feature: string } | null {
  if (!id) return null;
  const k = id.indexOf("|"), rest = id.slice(k + 1);
  if (id.startsWith("cf:")) return { comp: id.slice(3, k), feature: rest };
  return id.startsWith("cp:") && rest.startsWith("@pl:") ? { comp: id.slice(3, k), feature: rest.slice(4) } : null;
}

/** A component's own planes for its tree rows and names (as shown): the standard ones, its origin and its reference planes. */
export function componentPlanes(doc: AsmDoc, c: Component): { face: string; label: string; std: boolean }[] {
  const e = entryAt(doc, c.part) ?? entryAt(doc, c.part.replace(/~m\d$/, "")), from = e?.asm ?? e?.doc;
  const own = e?.asm ? (e.asm.planes ?? []).map(p => ({ id: p.id, name: p.name })) : (e?.doc.features ?? []).filter(f => f.type === "plane" && !f.suppressed).map(f => ({ id: f.id, name: f.name }));
  return [...STD_PLANES.map(([k, face]) => ({ face, label: stdLabel(from, k), std: true })), { face: "@o:O", label: stdLabel(from, "O"), std: true }, ...own.map(p => ({ face: `@pl:${p.id}`, label: p.name, std: false }))];
}

export class PlaneTool {
  draft: PlaneDraft | null = null;
  /** The row the pointer is over: its plane shows faintly. */
  hover: string | null = null;
  private group = new THREE.Group();
  private arrow: { obj: THREE.Group; base: THREE.Vector3; dir: THREE.Vector3; ref: DraftRef; sign: number } | null = null;
  private drag: { from: number; v: number } | null = null;
  private sized: SizedPlane | null = null;
  private resizing: { id: string; half: number } | null = null;
  /** Ctrl+pressed plane: a drag pulls a new plane off it. */
  private pull: { x: number; y: number; key: string } | null = null;

  constructor(private host: PlaneHost) {
    host.viewer.scene.add(this.group);
    bindPlaneResize(host.viewer, () => (host.doc() && host.free() ? this.sized : null), (id, half) => { this.resizing = half === null ? null : { id, half }; this.draw(); },
      (id, half) => host.change(d => { const p = d.planes?.find(x => x.id === id); if (p) p.size = half; }));
    window.addEventListener("pointerdown", e => this.down(e), true);
    window.addEventListener("pointermove", e => this.move(e), true);
    window.addEventListener("pointerup", e => this.up(e), true);
  }

  placed(doc = this.host.doc()): Map<string, PlacedPlane> { return doc?.planes?.length ? placePlanes(doc, this.host.geo, id => this.host.find(id)) : new Map(); }

  /** A reference's geometry where it stands now. */
  world(r: MateRef, doc = this.host.doc()): Geo | null { return doc ? worldRef(doc, this.host.geo, r, this.placed(doc), id => this.host.find(id)) : null; }

  /** The frame of a plane reference, or null when it is no plane or cannot be placed. */
  frame(r: MateRef): PlanePlace | null {
    if (r.comp === ASM_HOME) { const s = STD_PLANES.find(x => x[1] === r.face); if (s) return stdPlace(s[0]); const id = planeIdOf(r.face); if (id) return this.placed().get(id)?.world ?? null; }
    const g = this.world(r);
    // Front looks along -Y, as in a part (`placePlanes`).
    if (g?.k === "plane" && originOf(r.face) === "ZX") return frameOfGeo({ ...g, n: [-g.n[0], -g.n[1], -g.n[2]] });
    return g?.k === "plane" ? frameOfGeo(g) : null;
  }

  name(r: MateRef): string {
    const doc = this.host.doc(), std = stdKeyOf(r.face);
    if (r.comp === ASM_HOME && std) return stdLabel(doc, std);
    if (r.comp === ASM_HOME) return doc?.planes?.find(p => p.id === planeIdOf(r.face))?.name ?? t("Missing plane");
    const c = this.host.find(r.comp);
    return (doc && c && componentPlanes(doc, c).find(p => p.face === r.face)?.label) || (std ? stdLabel(null, std) : t("Missing plane"));
  }

  // ---------- the view ----------

  clear() {
    for (const o of [...this.group.children]) { this.group.remove(o); disposeArt(o); }
    this.arrow = null;
    this.sized = null;
  }

  /** Draws the planes that show now: the ones turned on, the selected or hovered row's, the picks and the draft. `tfs` = where a drag has the components. */
  draw(tfs?: Record<string, Tf>) {
    this.clear();
    const v = this.host.viewer, doc0 = this.host.doc();
    if (!doc0) { v.invalidate(); return; }
    const doc = tfs ? { ...doc0, components: doc0.components.map(c => (tfs[c.id] ? { ...c, tf: tfs[c.id] } : c)) } : doc0;
    const box = v.parts.length ? v.bounds : null, ok = !!box && !box.isEmpty();
    const S = ok ? Math.max(box!.getSize(new THREE.Vector3()).length() * 0.36, 20) : 60;
    const mid = ok ? box!.getCenter(new THREE.Vector3()) : new THREE.Vector3();
    const onPlane = (f: PlanePlace, c = mid) => { const n = new THREE.Vector3(...f.n); return c.clone().addScaledVector(n, new THREE.Vector3(...f.o).sub(c).dot(n)); };
    const sel = this.host.selected(), wants = this.host.wantsPlane(), on = viewItemShown("planes");
    const marks = new Map(this.host.marks().map(([r, c]) => [refRow(r), c]));
    const add = (key: string, f: PlanePlace, name: string, shown: boolean, base: number, centre: THREE.Vector3, s = S) => {
      const mark = marks.get(key), isSel = sel === key, hov = this.hover === key;
      if (!shown && !isSel && !hov && mark === undefined) return;
      const color = mark ?? (isSel ? PLANE_COLORS.on : base), strong = isSel || mark !== undefined;
      this.group.add(planeArt(v, f, { centre, half: [s, s], color, opacity: strong ? 0.16 : hov ? 0.12 : wants ? 0.09 : 0.05, width: strong ? 2 : 1.2, name, key, depth: !strong && !hov && !wants }));
      marks.delete(key);
    };
    for (const [k] of STD_PLANES) add(`std:${k}`, stdPlace(k), stdLabel(doc, k), wants || (on && !!doc.stdShown?.includes(k)), PLANE_COLORS[k], new THREE.Vector3());
    const find = (id: string) => { const c = this.host.find(id); return c && tfs?.[id] ? { ...c, tf: tfs[id] } : c; };
    const placed = doc.planes?.length ? placePlanes(doc, this.host.geo, find) : new Map<string, PlacedPlane>();
    for (const p of doc.planes ?? []) {
      const w = placed.get(p.id)?.world;
      if (w && p.id !== this.draft?.edit) add(p.id, w, p.name, on && !p.hidden, PLANE_COLORS.other, onPlane(w), this.resizing?.id === p.id ? this.resizing.half : p.size ?? S);
      // The selected plane's corners resize it.
      if (w && sel === p.id && !this.draft) { this.sized = { id: p.id, frame: w, centre: onPlane(w), half: this.resizing?.id === p.id ? this.resizing.half : p.size ?? S }; this.group.add(cornerArt(this.sized)); }
    }
    if (sel === "origin" || this.hover === "origin") {
      const dot = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0], 3)), new THREE.PointsMaterial({ color: PLANE_COLORS.on, size: 13, sizeAttenuation: false, depthTest: false, transparent: true }));
      dot.renderOrder = 2600;
      this.group.add(dot);
    }
    // A component's own planes show only while their row is selected, hovered or picked; sized to the component.
    for (const key of new Set([sel, this.hover, ...marks.keys()])) {
      const r = key?.startsWith("cp:") ? rowRef(doc, key) : null;
      if (!r || refKind(r.face) === "origin" && r.face === "@o:O") continue;
      const f = this.frame(r), b = this.boxOf(r.comp);
      if (f) add(key!, f, `${this.host.find(r.comp)?.name ?? ""}: ${this.name(r)}`, false, PLANE_COLORS.other, onPlane(f, b?.getCenter(new THREE.Vector3())), b ? Math.max(b.getSize(new THREE.Vector3()).length() * 0.6, 5) : S);
    }
    if (this.draft) this.drawDraft(S, onPlane);
    v.invalidate();
  }

  private boxOf(comp: string): THREE.Box3 | null {
    const b = new THREE.Box3();
    for (const i of this.host.shown(comp)) { const m = this.host.viewer.parts[i]?.mesh; if (m) b.expandByObject(m); }
    return b.isEmpty() ? null : b;
  }

  private drawDraft(S: number, onPlane: (f: PlanePlace) => THREE.Vector3) {
    const d = this.draft!, got = this.place();
    if (!got.world) return;
    const f = got.world, at = onPlane(f), off = d.refs.find(r => r?.how === "offset");
    const val = off ? `  ${r6(off.v ?? 0)} mm` : "";
    this.group.add(planeArt(this.host.viewer, f, { centre: at, half: [S, S], color: PLANE_COLORS.on, opacity: 0.18, width: 2, name: `${d.name}${val}` }));
    if (!off) return;
    // The arrow runs along the way the offset is measured, from the reference to the plane.
    const base = this.frame(off);
    if (!base) return;
    const n = new THREE.Vector3(...base.n), sign = off.flip ? -1 : 1, dir = n.clone().multiplyScalar(sign);
    const foot = at.clone().addScaledVector(dir, -(off.v ?? 0));
    const obj = arrowArt(this.host.viewer, at, dir);
    this.group.add(obj);
    this.arrow = { obj, base: foot, dir, ref: off, sign };
    if (d.count > 1) for (let k = 2; k <= Math.min(d.count, 40); k++) {
      const c = at.clone().addScaledVector(dir, (off.v ?? 0) * (k - 1));
      this.group.add(planeArt(this.host.viewer, f, { centre: c, half: [S, S], color: PLANE_COLORS.on, opacity: 0.05 }));
    }
  }

  private ray(e: { clientX: number; clientY: number }): THREE.Raycaster {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), v.camera);
    return rc;
  }

  /** The shown plane under a screen point (its row's id), when no component is in the way. */
  planeAt(x: number, y: number): string | null {
    if (!this.group.children.length) return null;
    const fills: THREE.Object3D[] = [];
    this.group.traverse(o => { if (typeof o.userData.plane === "string") fills.push(o); });
    const hit = fills.length ? this.ray({ clientX: x, clientY: y }).intersectObjects(fills, false)[0] : undefined;
    return hit && !this.host.partAt(x, y) ? (hit.object.userData.plane as string) : null;
  }

  /** Where along the arrow's line the pointer is (mm from the reference), or null when looking straight along it. */
  private along(e: PointerEvent): number | null {
    const a = this.arrow!, rc = this.ray(e), o = rc.ray.origin.clone().sub(a.base), u = a.dir, w = rc.ray.direction;
    const b = u.dot(w), k = 1 - b * b;
    return k < 1e-4 ? null : (o.dot(u) - b * o.dot(w)) / k;
  }

  private down(e: PointerEvent) {
    this.pull = null;
    if (e.button === 0 && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.target === this.host.viewer.renderer.domElement && this.host.doc() && this.host.free()) {
      const key = this.planeAt(e.clientX, e.clientY);
      if (key) { e.stopImmediatePropagation(); e.preventDefault(); this.host.viewer.controls.enabled = false; this.pull = { x: e.clientX, y: e.clientY, key }; return; }
    }
    if (!this.arrow || !this.draft || e.button !== 0 || e.target !== this.host.viewer.renderer.domElement) return;
    const pick = this.arrow.obj.userData.pick as THREE.Mesh;
    pick.updateWorldMatrix(true, false);
    if (!this.ray(e).intersectObject(pick, false).length) return;
    const at = this.along(e);
    if (at == null) return;
    e.stopPropagation();
    e.preventDefault();
    this.host.viewer.controls.enabled = false;
    this.drag = { from: at, v: this.arrow.ref.v ?? 0 };
  }

  private move(e: PointerEvent) {
    const q = this.pull;
    if (q && Math.hypot(e.clientX - q.x, e.clientY - q.y) >= 4) {
      this.pull = null;
      this.host.startFrom(rowRef(this.host.doc()!, q.key)!);
      // The new plane's arrow is held from here on: the distance follows the pointer from 0.
      const at = this.arrow ? this.along(e) : null;
      if (at != null) this.drag = { from: at, v: 0 };
    }
    const d = this.drag, a = this.arrow;
    if (!d || !a) return;
    e.stopPropagation();
    const at = this.along(e);
    if (at == null) return;
    const step = autoStep(this.host.viewer.pxWorld(a.base), 4), v = r6(Math.round((d.v + at - d.from) / step) * step);
    if (v === (a.ref.v ?? 0)) return;
    // Past the reference the plane goes on to the other side: the sign stays with the drag, so it can come back.
    a.ref.v = v;
    const keep = this.arrow!;
    this.draw();
    // The line of the drag stays the one it started on.
    if (this.arrow) { this.arrow.base = keep.base; this.arrow.dir = keep.dir; }
    this.host.renderPanel();
  }

  private up(e: PointerEvent) {
    if (this.pull) { const { key } = this.pull; this.pull = null; this.host.viewer.controls.enabled = true; this.host.ctrlClicked(key); }
    if (!this.drag) return;
    e.stopPropagation();
    this.drag = null;
    this.host.viewer.controls.enabled = true;
    const r = this.draft?.refs.find(x => x?.how === "offset");
    if (r && (r.v ?? 0) < 0) { r.v = -r.v!; r.flip = !r.flip || undefined; }
    this.draw();
    this.host.renderPanel();
  }

  // ---------- the Plane command ----------

  start(edit?: AsmPlane, first?: MateRef) {
    const doc = this.host.doc()!;
    this.draft = edit ? { edit: edit.id, name: edit.name, refs: [0, 1, 2].map(i => (edit.refs[i] ? { ...edit.refs[i] } : null)), focus: Math.min(edit.refs.length, 2), count: 1 }
      : { name: planeName(doc), refs: [null, null, null], focus: 0, count: 1 };
    if (first) this.take(first);
  }

  private refs() { return this.draft!.refs.filter((r): r is DraftRef => !!r); }
  private clean(r: DraftRef): AsmPlaneRef { const { auto: _auto, ...x } = r; if (!x.flip) delete x.flip; if (x.how !== "offset" && x.how !== "angle") delete x.v; return x; }

  /** The draft where it would be made: in place of the plane edited, else after the others. */
  private withDraft(): AsmDoc {
    const doc = this.host.doc()!, d = this.draft!, p: AsmPlane = { id: d.edit ?? "draft", name: d.name, refs: this.refs().map(r => this.clean(r)) };
    return { ...doc, planes: d.edit ? (doc.planes ?? []).map(x => (x.id === d.edit ? p : x)) : [...(doc.planes ?? []), p] };
  }
  place(): PlacedPlane { return this.placed(this.withDraft()).get(this.draft!.edit ?? "draft") ?? { home: ASM_HOME, local: null, world: null }; }

  private geoRef(r: MateRef): RefGeo | null {
    const g = this.world(r);
    return g?.k === "plane" ? { k: "plane", p: g.p, n: g.n } : g?.k === "axis" ? { k: "axis", p: g.p, d: g.d, r: g.r, ...(g.c ? { c: true } : {}) } : g?.k === "point" ? { k: "point", p: g.p } : null;
  }

  /** A picked reference goes into the box in focus, or takes itself out again when it is in one. */
  take(ref: MateRef): boolean {
    const d = this.draft!, doc = this.host.doc()!;
    const j = ref.comp === ASM_HOME ? planeIdOf(ref.face) : null;
    if (j && d.edit) {
      const at = (id: string) => (doc.planes ?? []).findIndex(p => p.id === id);
      if (at(j) >= at(d.edit)) { toast(t("A plane can only stand on planes above it in the tree."), true); return false; }
    }
    const same = d.refs.findIndex(r => r && r.comp === ref.comp && r.face === ref.face);
    if (same >= 0) { this.drop(same); return true; }
    if (!this.geoRef(ref)) { toast(t("Pick a plane, a flat or round face, a straight or round edge, or a vertex."), true); return false; }
    const slot = !d.refs[d.focus] ? d.focus : d.refs.findIndex(r => !r) >= 0 ? d.refs.findIndex(r => !r) : d.focus;
    d.refs[slot] = { comp: ref.comp, face: ref.face, how: "coincident", auto: true };
    this.guess();
    const free = d.refs.findIndex(r => !r);
    d.focus = free >= 0 ? free : slot;
    return true;
  }

  drop(i: number) {
    const d = this.draft!;
    d.refs.splice(i, 1);
    d.refs.push(null);
    d.focus = Math.min(i, this.refs().length);
    d.bad = undefined;
    this.guess();
  }

  /** The conditions that nobody chose follow from what is picked together. */
  private guess() {
    const rs = this.refs(), gs = rs.map(r => this.geoRef(r));
    if (gs.some(g => !g)) return;
    const hows = guessHows(gs as RefGeo[]);
    rs.forEach((r, i) => { if (r.auto) this.setHow(r, hows[i]); });
  }

  private setHow(r: DraftRef, how: PlaneHow) {
    r.how = how;
    if (how === "offset") r.v ??= 10;
    else if (how === "angle") r.v = r.v !== undefined && r.v < 7 ? r.v : Math.PI / 4;
    else r.v = undefined;
    if (how === "coincident" || how === "parallel" || how === "perpendicular") r.flip = undefined;
  }

  /** Makes or changes the plane; false when the references do not give one. */
  ok(): boolean {
    const d = this.draft!, got = this.place();
    if (d.bad) { panelLack(document.querySelector<HTMLElement>("#asm-pm")!, d.bad.msg); return false; }
    if (!got.world) { panelLack(document.querySelector<HTMLElement>("#asm-pm")!, t(got.error?.message ?? "Pick a plane, a face, an edge or a point.")); return false; }
    const refs = this.refs().map(r => this.clean(r));
    this.draft = null;
    // Nothing stays selected: a plane left selected would be the next command's first reference unasked.
    this.host.select(null);
    this.host.change(doc => {
      doc.planes ??= [];
      if (d.edit) { const p = doc.planes.find(x => x.id === d.edit); if (p) p.refs = refs; return; }
      const n = refs.length === 1 && refs[0].how === "offset" ? d.count : 1;
      for (let k = 1; k <= n; k++) { doc.planes.push({ id: uid(), name: k === 1 ? d.name : planeName(doc), refs: k === 1 ? refs : [{ ...refs[0], v: (refs[0].v ?? 0) * k }] }); }
    });
    return true;
  }

  renderPanel(pm: HTMLElement) {
    pm.hidden = false;
    pm.dataset.id = "plane";
    keepPlace(pm, () => this.draw0(pm));
  }

  private draw0(pm: HTMLElement) {
    const d = this.draft!, rs = this.refs(), got = this.place();
    const okBtn = `<span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span>`;
    const state = !rs.length ? t("Click a face, an edge, a vertex or a plane in the view or the tree.") : got.world ? t("The plane is fully defined.") : t(got.error?.message ?? "");
    const slot = (i: number) => {
      const r = d.refs[i], g = r && this.geoRef(r), hows = g ? howsOf(g) : [], bad = d.bad?.i === i ? d.bad : null;
      const how = (h: PlaneHow) => `<button class="btn small${r!.how === h ? " on" : ""}" data-how="${h}" data-i="${i}" aria-pressed="${r!.how === h}"><span aria-hidden="true">${icon(HOW_ICON[h])}</span> ${esc(t(HOW_LABEL[h]))}</button>`;
      const deg = r?.how === "angle";
      return `<fieldset class="pm-group" data-slot="${i}"><legend>${esc(t(SLOTS[i]))}</legend>`
        + `<div class="pm-field pm-wide"><button class="pm-box${d.focus === i ? " focus" : ""}" data-pref="${i}" aria-label="${esc(t(SLOTS[i]))}${r ? `: ${esc(this.host.refText(r))}` : ""}" translate="no">${esc(r ? this.host.refText(r) : "")}</button></div>`
        + (r && g ? `<div class="pm-mates" role="group" aria-label="${esc(t("Condition"))}">${hows.map(how).join("")}</div>` : "")
        + (r && (r.how === "offset" || deg) ? `<label class="pm-field"><span>${esc(t(deg ? "Angle" : "Distance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-pv="${i}" value="${esc(bad ? bad.text : String(r6(deg ? ((r.v ?? 0) * 180) / Math.PI : r.v ?? 0)))}" spellcheck="false"${bad ? ` aria-invalid="true" aria-describedby="pl-bad"` : ""} /><span class="muted">${deg ? "°" : "mm"}</span></span></label>`
          + (bad ? `<p class="pm-err" id="pl-bad" role="alert">${esc(bad.msg)}</p>` : "") : "")
        + (r && ["offset", "angle", "tangent", "mid"].includes(r.how) && !(r.how === "mid" && i > 0) ? `<label class="pm-field pm-check"><input type="checkbox" data-pflip="${i}"${r.flip ? " checked" : ""} /> ${esc(t("Reverse"))}</label>` : "")
        + (d.count > 1 || (i === 0 && rs.length === 1 && r?.how === "offset" && !d.edit) ? (i === 0 ? `<label class="pm-field"><span>${esc(t("Number of planes"))}</span><input type="text" inputmode="numeric" data-pn value="${esc(d.bad?.i === "n" ? d.bad.text : String(d.count))}" spellcheck="false"${d.bad?.i === "n" ? ' aria-invalid="true" aria-describedby="pl-bad"' : ""} /></label>${d.bad?.i === "n" ? `<p class="pm-err" id="pl-bad" role="alert">${esc(d.bad.msg)}</p>` : ""}` : "") : "")
        + `</fieldset>`;
    };
    pm.innerHTML = `<div class="pm-head pm-top"><h3>${esc(d.edit ? t("Edit plane") : t("Plane"))}</h3>${okBtn}</div>`
      + `<p class="${rs.length && !got.world && got.error?.code !== "E-PLN-MORE" ? "pm-err" : "pm-help"}" role="status" data-v="plstate">${esc(state)}</p>`
      + [0, 1, 2].filter(i => i <= rs.length).map(slot).join("");
    pm.querySelector("[data-a=ok]")!.addEventListener("click", () => { if (this.ok()) this.host.close(); });
    pm.querySelector("[data-a=cancel]")!.addEventListener("click", () => this.host.close());
    const again = () => { this.draw(); this.host.renderPanel(); };
    pm.querySelectorAll<HTMLElement>("[data-pref]").forEach(b => {
      const i = Number(b.dataset.pref);
      b.addEventListener("click", () => { d.focus = i; this.host.renderPanel(); });
      wireClearBox(b, { key: `pl${i}`, name: t(SLOTS[i]), filled: !!d.refs[i], clear: () => { this.drop(i); again(); }, pick: () => { d.focus = i; this.host.renderPanel(); } });
    });
    pm.querySelectorAll<HTMLElement>("[data-how]").forEach(b => b.addEventListener("click", () => {
      const i = Number(b.dataset.i), r = d.refs[i]!, was = r.how, how = b.dataset.how as PlaneHow;
      r.auto = undefined;
      this.setHow(r, how);
      // A mid plane is a condition on both; leaving it, the other reference keeps the plane's direction.
      const o = this.refs().find(x => x !== r && this.geoRef(x)?.k === "plane");
      if (o && how === "mid") { this.setHow(o, "mid"); o.auto = undefined; }
      else if (o && was === "mid") {
        const a = this.geoRef(r), c = this.geoRef(o), par = a?.k === "plane" && c?.k === "plane" && Math.abs(a.n[0] * c.n[0] + a.n[1] * c.n[1] + a.n[2] * c.n[2]) > 1 - 1e-6;
        this.setHow(o, par ? "parallel" : "perpendicular");
      }
      d.bad = undefined;
      again();
    }));
    pm.querySelectorAll<HTMLInputElement>("[data-pv]").forEach(inp => {
      const i = Number(inp.dataset.pv), r = d.refs[i]!;
      const take = () => {
        const text = inp.value.trim().replace(",", "."), v = Number(text);
        if (text === "" || !Number.isFinite(v)) { d.bad = { i, text: inp.value, msg: r.how === "angle" ? t("Type an angle in degrees, for example 45.") : t("Type a distance in mm, for example 10.") }; this.host.renderPanel(); return false; }
        d.bad = undefined;
        // A negative value goes to the other side, as Reverse does.
        if (v < 0) r.flip = !r.flip || undefined;
        r.v = r.how === "angle" ? (Math.abs(v) * Math.PI) / 180 : Math.abs(v);
        r.auto = undefined;
        again();
        return true;
      };
      inp.addEventListener("change", take);
      inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (take() && this.ok()) this.host.close(); } });
    });
    const ni = pm.querySelector<HTMLInputElement>("[data-pn]");
    if (ni) {
      const take = () => {
        const n = Number(ni.value.trim());
        if (!Number.isInteger(n) || n < 1 || n > 100) { d.bad = { i: "n", text: ni.value, msg: t("Type a whole number from 1 to 100.") }; this.host.renderPanel(); return false; }
        d.bad = undefined; d.count = n;
        again();
        return true;
      };
      ni.addEventListener("change", take);
      ni.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); if (take() && this.ok()) this.host.close(); } });
    }
    pm.querySelectorAll<HTMLInputElement>("[data-pflip]").forEach(b => b.addEventListener("change", () => { d.refs[Number(b.dataset.pflip)]!.flip = b.checked || undefined; again(); }));
  }

  /** For tests and the debug handle: what is drawn and where. */
  state() {
    const drawn: { key: string; name: string }[] = [];
    this.group.traverse(o => { if (o.userData.plane !== undefined && o.parent) drawn.push({ key: o.userData.plane as string, name: (o.parent.children.find(c => c.userData.planeName)?.userData.planeName as string) ?? "" }); });
    return { drawn, draft: this.draft ? { ...this.draft, world: this.place().world, error: this.place().error?.code ?? null } : null, placed: Object.fromEntries([...this.placed()].map(([k, p]) => [k, { home: p.home, world: p.world, error: p.error?.code ?? null }])), arrow: this.arrow ? this.arrow.obj.position.toArray() as V3 : null };
  }
}
