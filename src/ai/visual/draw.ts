// Drawing on the model for the assistant (docs/FRS-ai.md 7.4, AIV2): circles, lines, rectangles and free strokes on
// faces, numbered, that go with the next request so "a hole here" means the circle drawn there. Points (7.6, AIV3):
// clicks one after another, so "here, here and here" means points 1, 2 and 3. Lasso (7.12, AIV6): a loop drawn round
// part of the model; the faces seen inside it are tinted and go with the request as one area. Picture (7.14, AIV7): a
// photo or sketch dropped (or clicked) on a face; it goes with the request as an image tied to that spot.
import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { Viewer } from "../../viewer/Viewer";
import type { V3 } from "../../model/types";
import { t, onLangChange } from "../../i18n";
import type { FaceSet } from "./probe";
import { type Mark, type MarkKind, type Frame, type RegionHit, faceFrame, fromUV, circleMark, rectMark, lineMark, strokeMark, pointMark, markSize, regionMark, regionFeatures, lassoSpots, loopArea, LASSO_MIN_AREA, pictureMark, MAX_PICTURES } from "./marks";
import { type Picture, loadPicture } from "./picture";

export interface DrawHost {
  viewer: Viewer;
  /** The shown part's faces and names; null while a command is open or nothing is shown. */
  shown(): FaceSet | null;
  /** The feature that made a face, by its name. */
  owner(face: string): string | null;
  /** The marks changed (added, removed, cleared). */
  changed(marks: Mark[]): void;
  /** Drawing ended (Done, Esc): the pen button lets go. */
  ended(): void;
  /** A mark was just made (voice ties it to the words being said, AIV8). */
  added?(m: Mark): void;
  /** Speaking the request while drawing (AIV8); absent = no Speak button on the bar. */
  voice?: { supported(): boolean; listening(): boolean; toggle(): void };
}

const VIOLET = 0x7048e8, VIOLET_HOT = 0x9775fa;
/** A mark shorter than this on screen (px) is a slip, not a mark. */
export const MIN_PX = 4;
/** A free stroke takes a point every this many pixels. */
const STROKE_PX = 3;
const TOOLS: MarkKind[] = ["point", "circle", "line", "rect", "stroke", "region", "picture"];
const KEYS: Record<string, MarkKind> = { p: "point", c: "circle", l: "line", r: "rect", f: "stroke", a: "region", i: "picture" };
const keyOf = (k: MarkKind) => k === "stroke" ? "F" : k === "region" ? "A" : k === "picture" ? "I" : k[0].toUpperCase();
/** A lasso takes a point every this many pixels. */
const LASSO_PX = 4;
/** On-screen size of a point (px). */
const POINT_PX = 10;

type MarkObj = Line2 | THREE.Points | THREE.Mesh;
interface Drawn { mark: Mark; obj: MarkObj; label: HTMLButtonElement | null }
interface Press { armed?: boolean; flat: boolean; stop?: () => void; cx?: number; cy?: number; kind: MarkKind; on: { face: string; feature: string | null; n: number }; frame: Frame | null; plane: THREE.Plane | null; p0: V3; n0: V3; pts: V3[]; x0: number; y0: number; xs: number; ys: number; len: number; obj: MarkObj }

/** Mark lines are drawn this wide (px) so they read on any face colour; a line being drawn or lit is wider. */
const LINE_PX = 3, LINE_HOT_PX = 4;
const lineMat = (hot = false) => new LineMaterial({ color: hot ? VIOLET_HOT : VIOLET, linewidth: hot ? LINE_HOT_PX : LINE_PX, worldUnits: false, depthTest: false, depthWrite: false, transparent: true });
/** A wide line through the points (part coordinates). */
function fatLine(pts: V3[], hot = false): Line2 {
  const l = new Line2(lineGeo(pts), lineMat(hot));
  l.computeLineDistances();
  return l;
}
function lineGeo(pts: V3[]): LineGeometry {
  const g = new LineGeometry();
  // A line geometry needs two points at least: one point (a mark just started) is drawn as nothing.
  g.setPositions(pts.length >= 2 ? pts.flat() : [0, 0, 0, 0, 0, 0]);
  return g;
}
/** How long a message by the pointer stays (ms). */
const TIP_MS = 2600;
/** A round dot (the material colours it), so a point reads as a pin, not a pixel square. */
let dotTex: THREE.Texture | null = null;
function dot(): THREE.Texture | null {
  if (dotTex || typeof document === "undefined") return dotTex;
  const c = document.createElement("canvas"); c.width = c.height = 32;
  const g = c.getContext("2d");
  if (!g) return null;
  g.beginPath(); g.arc(16, 16, 14, 0, Math.PI * 2); g.fillStyle = "#fff"; g.fill();
  return (dotTex = new THREE.CanvasTexture(c));
}
const areaMat = (hot = false) => new THREE.MeshBasicMaterial({ color: hot ? VIOLET_HOT : VIOLET, transparent: true, opacity: hot ? 0.45 : 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, side: THREE.DoubleSide });
const pointMat = (hot = false) => new THREE.PointsMaterial({ color: hot ? VIOLET_HOT : VIOLET, size: POINT_PX + 2, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true, map: dot(), alphaTest: 0.5 });

/** The tool's prompt, in the shown language. */
export function toolHint(k: MarkKind) {
  return k === "picture" ? t("Picture: click a face, then choose a photo or sketch for it")
    : k === "region" ? t("Lasso: draw a loop round the part of the model you mean")
    : k === "point" ? t("Point: click each spot in turn, they are numbered 1, 2, 3")
    : k === "circle" ? t("Circle: click the centre on the part, then click the rim (or drag)")
    : k === "rect" ? t("Rectangle: click one corner on the part, then the other (or drag)")
      : k === "line" ? t("Line: click the start on the part, then the end (or drag)")
        : t("Free: draw along the model");
}
const toolName = (k: MarkKind) => k === "picture" ? t("Picture") : k === "region" ? t("Lasso") : k === "point" ? t("Point") : k === "circle" ? t("Circle") : k === "rect" ? t("Rectangle") : k === "line" ? t("Line") : t("Free");
const kindName = (k: MarkKind) => k === "picture" ? t("picture") : k === "region" ? t("area") : k === "point" ? t("point") : k === "circle" ? t("circle") : k === "rect" ? t("rectangle") : k === "line" ? t("line") : t("free line");

/** The polyline that draws a mark, part coordinates. */
function markLine(m: Mark, f: Frame | null): V3[] {
  if (m.kind === "circle" && f && m.at && m.r != null) {
    const out: V3[] = [];
    for (let k = 0; k <= 64; k++) { const a = k / 64 * 2 * Math.PI; out.push(fromUV(f, m.at[0] + m.r * Math.cos(a), m.at[1] + m.r * Math.sin(a))); }
    return out;
  }
  if (m.kind === "circle" && m.points.length >= 3) {
    // On a curved face the circle has no place in a sketch frame: centre and two rim points a quarter turn apart.
    const c = m.points[0], p = m.points[1], q = m.points[2], out: V3[] = [];
    for (let k = 0; k <= 64; k++) {
      const a = k / 64 * 2 * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
      out.push([c[0] + ca * (p[0] - c[0]) + sa * (q[0] - c[0]), c[1] + ca * (p[1] - c[1]) + sa * (q[1] - c[1]), c[2] + ca * (p[2] - c[2]) + sa * (q[2] - c[2])]);
    }
    return out;
  }
  if (m.kind === "rect") return [...m.points, m.points[0]];
  return m.points;
}

/** Least distance between two mark labels' corners, px (24 px targets with a gap). */
const LABEL_GAP = 28;

export class AiDraw {
  private list: Drawn[] = [];
  private frames = new Map<Mark, Frame | null>();
  private group = new THREE.Group();
  private layer: HTMLElement;
  private bar: HTMLElement;
  private hook = () => this.place();
  private ray = new THREE.Raycaster();
  private press: Press | null = null;
  /** The loop being drawn (client px, flat x, y pairs) and its outline on screen. */
  private lasso: { pts: number[]; svg: SVGSVGElement; line: SVGPolylineElement } | null = null;
  /** The face ids each area tints. */
  private areas = new Map<Mark, number[]>();
  private stopped = false;
  /** Each picture mark's image (data URL): never in the mark itself, so marks stay small. */
  private pics = new Map<Mark, string>();
  /** A picture pasted or chosen that waits for a click on its face. */
  private pending: Picture | null = null;
  private file: HTMLInputElement;
  private hint: () => string;
  /** A short message by the pointer: what went wrong at a press, the next click, the size being drawn. */
  private tip: HTMLElement;
  private tipTimer = 0;
  private hoverRaf = 0;
  tool: MarkKind = "circle";
  on = false;

  constructor(private host: DrawHost) {
    const v = host.viewer;
    this.group.userData.aiMarks = true;
    this.group.matrixAutoUpdate = false;
    v.scene.add(this.group);
    this.layer = document.createElement("div");
    this.layer.className = "ai-marks";
    v.container.appendChild(this.layer);
    this.tip = document.createElement("div");
    this.tip.className = "ai-dtip";
    this.tip.dataset.v = "drawtip";
    // The bar's status line says the same for screen readers.
    this.tip.setAttribute("aria-hidden", "true");
    this.tip.hidden = true;
    this.layer.appendChild(this.tip);
    this.bar = document.createElement("div");
    this.bar.id = "ai-drawbar";
    this.bar.setAttribute("role", "toolbar");
    this.bar.hidden = true;
    this.bar.addEventListener("click", e => this.barClick(e));
    v.container.appendChild(this.bar);
    this.file = document.createElement("input");
    this.file.type = "file";
    this.file.accept = "image/png,image/jpeg,image/webp,image/gif,image/bmp";
    this.file.hidden = true;
    this.file.dataset.v = "drawpicfile";
    v.container.appendChild(this.file);
    v.beforeRender.push(this.hook);
    window.addEventListener("pointerdown", this.down, true);
    window.addEventListener("pointermove", this.hover, true);
    window.addEventListener("keydown", this.key, true);
    this.hint = () => toolHint(this.tool);
    onLangChange(() => { if (!this.stopped) { this.drawBar(); this.labels(); } });
  }

  marks(): Mark[] { return this.list.map(d => d.mark); }

  /** The pen's prompt, in the shown language. */
  prompt() { return this.hint(); }

  /** Marks and drawing state, for tests. */
  /** The last loop's corners and area (px²), for tests. */
  private lastLoop: { n: number; area: number } | null = null;

  state() {
    return { pictures: this.images().length, pending: this.pending?.name ?? null, lastLoop: this.lastLoop, on: this.on, tool: this.tool, drawing: !!this.press || !!this.lasso, hint: this.hint(), marks: this.marks(), labels: this.list.map(d => d.label?.getAttribute("aria-label") ?? ""), tip: this.tip.hidden ? "" : this.tip.textContent ?? "", armed: !!this.press?.armed, cursor: this.host.viewer.renderer.domElement.dataset.aiDraw ?? "", tinted: this.list.filter(d => this.areas.has(d.mark) && d.obj.visible && this.group.visible && (d.obj.geometry.getAttribute("position")?.count ?? 0) > 0).length };
  }

  start(tool?: MarkKind) {
    if (tool) this.tool = tool;
    this.on = true;
    this.hint = () => toolHint(this.tool);
    this.drawBar();
    this.bar.hidden = false;
    this.host.viewer.renderer.domElement.dataset.aiDraw = "1";
    this.bar.querySelector<HTMLElement>(`[data-dt=${this.tool}]`)?.focus();
  }

  /** The images of the picture marks, in mark order (picture 1 first). */
  images(): string[] {
    return this.list.filter(d => d.mark.kind === "picture").map(d => this.pics.get(d.mark) ?? "").filter(Boolean);
  }

  /** A picture dropped at a spot on the view: placed on the face there. False when no face of the part is there. */
  dropAt(at: { clientX: number; clientY: number }, pic: Picture): boolean {
    const h = this.hit(at);
    if (!h) return false;
    return this.putPicture(pic, h);
  }

  /** A picture pasted or chosen with no spot yet: the Picture tool waits for a click on its face. */
  hold(pic: Picture) {
    this.pending = pic;
    this.start("picture");
    this.hint = () => t("Click the face \"{name}\" is for", { name: pic.name });
    this.say();
  }

  private putPicture(pic: Picture, h: NonNullable<ReturnType<AiDraw["hit"]>>): boolean {
    if (this.images().length >= MAX_PICTURES) {
      this.hint = () => t("At most {n} pictures go with one request. Remove one first", { n: MAX_PICTURES });
      this.say();
      return false;
    }
    const flat = h.f.type === "plane" && !!h.f.normal;
    const on = { face: h.name, feature: h.name ? this.host.owner(h.name) : null, n: this.list.length + 1 };
    const m = pictureMark(on, flat ? faceFrame(h.f.normal!, h.p) : null, h.p, h.n, { image: 0, name: pic.name, w: pic.w, h: pic.h });
    this.pics.set(m, pic.url);
    this.add(m, flat ? faceFrame(h.f.normal!, h.p) : null);
    const n = this.list.length, where = m.feature ?? m.face;
    this.hint = () => where ? t("Picture {n} placed on {name}. Say what to take from it", { n, name: where }) : t("Picture {n} placed. Say what to take from it", { n });
    this.say();
    this.host.changed(this.marks());
    return true;
  }

  /** Picture tool: a click on a face takes the waiting picture, else asks for a file for that spot. */
  private pictureDown(e: PointerEvent) {
    const h = this.hit(e);
    if (!h) return;
    e.preventDefault(); e.stopImmediatePropagation();
    // Swallow the click that ends this press on the view, but never the file field's own click (that opens the chooser).
    const swallow = (ce: MouseEvent) => {
      if (ce.target === this.file) return;
      window.removeEventListener("click", swallow, true);
      ce.stopImmediatePropagation(); ce.preventDefault();
    };
    window.addEventListener("click", swallow, true);
    if (this.images().length >= MAX_PICTURES) {
      this.hint = () => t("At most {n} pictures go with one request. Remove one first", { n: MAX_PICTURES });
      this.say();
      return;
    }
    if (this.pending) { const pic = this.pending; this.pending = null; this.putPicture(pic, h); return; }
    this.file.value = "";
    this.file.onchange = () => {
      const f = this.file.files?.[0];
      if (!f || this.stopped) return;
      this.hint = () => t("Reading the picture…");
      this.say();
      loadPicture(f).then(pic => { if (!this.stopped) this.putPicture(pic, h); }, (err: Error) => {
        this.hint = () => t(err.message);
        this.say();
      });
    };
    this.file.click();
  }

  /** Ends drawing; the marks stay. */
  done() {
    if (!this.on) return;
    this.on = false;
    this.pending = null;
    this.cancelPress();
    this.bar.hidden = true;
    this.hideTip();
    delete this.host.viewer.renderer.domElement.dataset.aiDraw;
    this.host.ended();
    window.dispatchEvent(new Event("ai-drawing"));
  }

  setTool(k: MarkKind) {
    this.tool = k;
    if (k !== "picture") this.pending = null;
    this.hint = () => toolHint(k);
    this.drawBar();
    this.bar.querySelector<HTMLElement>(`[data-dt=${k}]`)?.focus();
  }

  removeLast() { if (this.list.length) this.remove(this.list.length - 1); }

  remove(i: number) {
    const d = this.list[i];
    if (!d) return;
    this.drop(d);
    this.list.splice(i, 1);
    this.renumber();
    this.hint = () => t("Mark removed");
    this.say();
    this.host.changed(this.marks());
  }

  clear(quiet = false) {
    if (!this.list.length) return;
    for (const d of this.list) this.drop(d);
    this.list = [];
    this.frames.clear();
    this.pics.clear();
    if (!quiet) { this.hint = () => t("Marks cleared"); this.say(); }
    this.host.changed([]);
    this.host.viewer.invalidate();
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.cancelPress();
    this.endLoop();
    for (const d of this.list) this.drop(d);
    this.list = [];
    const v = this.host.viewer, i = v.beforeRender.indexOf(this.hook);
    if (i >= 0) v.beforeRender.splice(i, 1);
    window.removeEventListener("pointerdown", this.down, true);
    window.removeEventListener("pointermove", this.hover, true);
    cancelAnimationFrame(this.hoverRaf);
    this.hideTip();
    window.removeEventListener("keydown", this.key, true);
    delete v.renderer.domElement.dataset.aiDraw;
    this.group.removeFromParent();
    this.layer.remove();
    this.bar.remove();
    this.file.remove();
    v.invalidate();
  }

  private drop(d: Drawn) {
    d.obj.geometry.dispose();
    (d.obj.material as THREE.Material).dispose();
    d.obj.removeFromParent();
    d.label?.remove();
    this.frames.delete(d.mark);
    this.areas.delete(d.mark);
    this.pics.delete(d.mark);
  }

  private drawBar() {
    const tools = TOOLS.map(k => `<button type="button" class="ai-dt" data-dt="${k}" aria-pressed="${k === this.tool}" title="${toolName(k)} (${keyOf(k)})">${toolName(k)} <kbd>${keyOf(k)}</kbd></button>`).join("");
    const n = this.list.length;
    this.bar.setAttribute("aria-label", t("Draw on the model"));
    this.bar.innerHTML = `<span class="ai-dtools" role="group" aria-label="${t("Tool")}">${tools}</span>
<button type="button" class="ai-dt" data-da="undo" ${n ? "" : `disabled aria-description="${t("Nothing drawn yet")}"`}>${t("Remove last")} <kbd>Ctrl+Z</kbd></button>
<button type="button" class="ai-dt" data-da="clear" ${n ? "" : `disabled aria-description="${t("Nothing drawn yet")}"`}>${t("Clear")}</button>
${this.voiceButton()}
<button type="button" class="ai-dt primary" data-da="done">${t("Done")} <kbd>Esc</kbd></button>
<span class="ai-dhint" role="status" data-v="drawhint"></span>`;
    this.say();
  }

  /** Speak / Stop listening on the bar (FR-AIV-082); off with a reason where the browser has no speech recognition. */
  private voiceButton() {
    const v = this.host.voice;
    if (!v) return "";
    const on = v.listening(), ok = v.supported();
    const tip = ok ? on ? t("Stop listening") : t("Speak the request while you point") : t("This browser cannot turn speech into text. Use Chrome, Edge or Safari");
    return `<button type="button" class="ai-dt ai-dvoice" data-da="voice" aria-pressed="${on}"${ok ? "" : ` aria-disabled="true" aria-description="${tip}"`} title="${tip} (S)">${on ? t("Listening…") : t("Speak")} <kbd>S</kbd></button>`;
  }

  /** Listening started or stopped: the bar's Speak button follows. */
  syncVoice() {
    const b = this.bar.querySelector("[data-da=voice]");
    if (!b || this.bar.hidden) return;
    const had = document.activeElement === b;
    b.outerHTML = this.voiceButton();
    if (had) this.bar.querySelector<HTMLElement>("[data-da=voice]")?.focus();
  }

  private say() {
    const el = this.bar.querySelector("[data-v=drawhint]");
    if (el) el.textContent = this.hint();
    window.dispatchEvent(new Event("ai-drawing"));
    for (const a of ["undo", "clear"]) {
      const b = this.bar.querySelector<HTMLButtonElement>(`[data-da=${a}]`);
      if (!b) continue;
      b.disabled = !this.list.length;
      if (this.list.length) b.removeAttribute("aria-description"); else b.setAttribute("aria-description", t("Nothing drawn yet"));
    }
  }

  private barClick(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button");
    if (!b || b.disabled) return;
    if (b.dataset.dt) this.setTool(b.dataset.dt as MarkKind);
    else if (b.dataset.da === "undo") this.removeLast();
    else if (b.dataset.da === "clear") this.clear();
    else if (b.dataset.da === "done") this.done();
    else if (b.dataset.da === "voice") this.speak();
  }

  private speak() {
    const v = this.host.voice;
    if (!v) return;
    if (!v.supported()) { this.hint = () => t("This browser cannot turn speech into text. Use Chrome, Edge or Safari"); this.say(); return; }
    v.toggle();
  }

  private key = (e: KeyboardEvent) => {
    if (!this.on || e.altKey) return;
    const el = e.target as HTMLElement | null;
    if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
    const k = e.key.toLowerCase();
    let used = true;
    if (e.key === "Escape") {
      if (this.press || this.lasso) this.cancelPress();
      else if (this.host.voice?.listening()) this.host.voice.toggle();
      else if (this.pending) { this.pending = null; this.hint = () => t("Picture not placed"); this.say(); }
      else this.done();
    }
    else if ((e.ctrlKey || e.metaKey) && k === "z" && !e.shiftKey) this.removeLast();
    else if (!e.ctrlKey && !e.metaKey && k === "s" && this.host.voice) this.speak();
    else if (!e.ctrlKey && !e.metaKey && KEYS[k]) this.setTool(KEYS[k]);
    else used = false;
    if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  /** What is under the pointer on the shown part: face id, its name, the point in part coordinates. */
  private hit(e: { clientX: number; clientY: number }) {
    const v = this.host.viewer, part = v.parts[0], set = this.host.shown();
    if (!part || !set) return null;
    this.cast(e);
    const h = this.ray.intersectObject(part.mesh, false)[0];
    if (!h || h.faceIndex == null) return null;
    const id = part.triFace[h.faceIndex];
    const f = set.data.faces[id];
    if (!f) return null;
    const p = v.toPart(part, h.point);
    const n = h.face?.normal ?? new THREE.Vector3(0, 0, 1);
    return { id, f, name: set.names[id] ?? "", p: [p.x, p.y, p.z] as V3, n: (f.type === "plane" && f.normal ? f.normal : [n.x, n.y, n.z]) as V3, world: h.point.clone() };
  }

  private cast(e: { clientX: number; clientY: number }) {
    const v = this.host.viewer, r = v.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), v.camera);
  }

  /** The pointer on the pressed face's plane, part coordinates. */
  private onFace(e: { clientX: number; clientY: number }, pr: Press): V3 | null {
    const v = this.host.viewer, part = v.parts[0];
    if (!part) return null;
    if (pr.plane) {
      this.cast(e);
      const w = this.ray.ray.intersectPlane(pr.plane, new THREE.Vector3());
      if (!w) return null;
      const p = v.toPart(part, w);
      return [p.x, p.y, p.z];
    }
    return this.hit(e)?.p ?? null;
  }

  /** Tells the pointer what a press here would do: a not-allowed cursor where a mark cannot start. */
  private hover = (e: PointerEvent) => {
    if (!this.on || this.hoverRaf) return;
    const c = this.host.viewer.renderer.domElement;
    if (e.target !== c) return;
    const at = { clientX: e.clientX, clientY: e.clientY };
    this.hoverRaf = requestAnimationFrame(() => {
      this.hoverRaf = 0;
      if (!this.on) return;
      const free = this.tool === "region" || !!this.press || !!this.lasso;
      c.dataset.aiDraw = free || this.hit(at) ? "1" : "off";
    });
  };

  /** A short message by the pointer, where the eye is; `ms` 0 keeps it until hidden. */
  private tipAt(e: { clientX: number; clientY: number }, text: string, ms = TIP_MS) {
    const c = this.host.viewer.container.getBoundingClientRect();
    clearTimeout(this.tipTimer);
    this.tip.textContent = text;
    this.tip.hidden = false;
    const x = Math.min(e.clientX - c.left + 16, Math.max(8, c.width - this.tip.offsetWidth - 8));
    const y = Math.min(e.clientY - c.top + 20, Math.max(8, c.height - this.tip.offsetHeight - 8));
    this.tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    if (ms) this.tipTimer = window.setTimeout(() => this.hideTip(), ms);
  }

  private hideTip() {
    clearTimeout(this.tipTimer);
    this.tip.hidden = true;
  }

  /** The press is the pen's: the view (box selection, Smart measure) never sees it, nor the click after it. */
  private eatClick(e: PointerEvent) {
    e.preventDefault(); e.stopImmediatePropagation();
    const up = (ev: PointerEvent) => { ev.stopImmediatePropagation(); ev.preventDefault(); };
    window.addEventListener("pointerup", up, { capture: true, once: true });
    window.addEventListener("click", ce => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
  }

  /** Says what a refused press needs, by the pointer and on the bar. */
  private refuse(e: PointerEvent, text: string) {
    this.eatClick(e);
    this.tipAt(e, text);
    this.hint = () => text;
    this.say();
  }

  private down = (e: PointerEvent) => {
    if (!this.on || e.button !== 0 || e.target !== this.host.viewer.renderer.domElement || this.lasso) return;
    if (this.press?.armed) { this.second(e); return; }
    if (this.press) return;
    if (this.tool === "region") { this.lassoDown(e); return; }
    if (this.tool === "picture") { this.pictureDown(e); return; }
    if (!this.host.shown()) { this.refuse(e, t("Nothing to draw on: show a part first")); return; }
    const h = this.hit(e);
    // Off the part: the press would start a box selection, which looks like the pen did nothing. Say where to start.
    if (!h) { this.refuse(e, t("Start on the part: press on one of its faces")); return; }
    e.preventDefault(); e.stopImmediatePropagation();
    const v = this.host.viewer, part = v.parts[0]!;
    const flat = h.f.type === "plane" && !!h.f.normal;
    // A circle or rectangle on a curved face lies in the plane touching the face where it was started.
    const planar = flat || this.tool === "circle" || this.tool === "rect";
    const frame = planar ? faceFrame(h.n, h.p) : null;
    const plane = planar ? new THREE.Plane().setFromNormalAndCoplanarPoint(v.dirToWorld(part, h.n).normalize(), h.world) : null;
    const obj: MarkObj = this.tool === "point" ? new THREE.Points(new THREE.BufferGeometry(), pointMat(true)) : fatLine([], true);
    obj.renderOrder = 2600;
    this.group.add(obj);
    const pr: Press = {
      flat, kind: this.tool, on: { face: h.name, feature: h.name ? this.host.owner(h.name) : null, n: this.list.length + 1 },
      frame, plane, p0: h.p, n0: h.n, pts: [h.p], x0: e.clientX, y0: e.clientY, xs: e.clientX, ys: e.clientY, len: 0, obj,
    };
    this.press = pr;
    const move = (ev: PointerEvent) => {
      if (this.press !== pr) return;
      // While waiting for the second click the pointer moves freely: the view still gets hovers, nothing else.
      if (!pr.armed) { ev.preventDefault(); ev.stopImmediatePropagation(); }
      pr.cx = ev.clientX; pr.cy = ev.clientY;
      const p = this.onFace(ev, pr);
      if (pr.kind === "point") { pr.len = Math.hypot(ev.clientX - pr.x0, ev.clientY - pr.y0); return; }
      if (!p) return;
      if (pr.kind === "stroke") {
        const d = Math.hypot(ev.clientX - pr.xs, ev.clientY - pr.ys);
        if (d < STROKE_PX) return;
        pr.len += d; pr.xs = ev.clientX; pr.ys = ev.clientY;
        pr.pts.push(p);
      } else { pr.pts = [pr.p0, p]; pr.len = Math.hypot(ev.clientX - pr.x0, ev.clientY - pr.y0); }
      this.preview(pr);
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      if (this.press !== pr) { window.removeEventListener("pointermove", move, true); return; }
      ev.preventDefault(); ev.stopImmediatePropagation();
      // The click that ends a press picks nothing.
      window.addEventListener("click", ce => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
      // A click without a drag starts a circle, line or rectangle; the next click ends it.
      if (ev.type !== "pointercancel" && pr.len < MIN_PX && (pr.kind === "circle" || pr.kind === "line" || pr.kind === "rect")) {
        pr.armed = true;
        const next = pr.kind === "circle" ? t("Now click the rim") : pr.kind === "rect" ? t("Now click the other corner") : t("Now click the end");
        this.hint = () => `${next}. ${t("Esc cancels")}`;
        this.say();
        this.tipAt(ev, next, 0);
        return;
      }
      window.removeEventListener("pointermove", move, true);
      this.press = null;
      this.hideTip();
      if (pr.kind === "stroke" && pr.len < MIN_PX && ev.type !== "pointercancel") {
        pr.obj.removeFromParent(); pr.obj.geometry.dispose(); (pr.obj.material as THREE.Material).dispose();
        const text = t("Hold the button down and draw along the model");
        this.tipAt(ev, text);
        this.hint = () => text;
        this.say();
        this.host.viewer.invalidate();
        return;
      }
      this.finish(pr, ev.type === "pointercancel");
    };
    pr.stop = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
    if (pr.kind === "point") this.preview(pr);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  };

  /** The second click of a circle, line or rectangle started with a click. */
  private second(e: PointerEvent) {
    const pr = this.press!;
    const p = this.onFace(e, pr);
    if (!p) { this.refuse(e, t("End the line on the part, or press Esc")); return; }
    const len = Math.hypot(e.clientX - pr.x0, e.clientY - pr.y0);
    this.eatClick(e);
    if (len < MIN_PX) { this.tipAt(e, t("Move away from the first click, then click")); return; }
    pr.pts = [pr.p0, p]; pr.len = len;
    pr.stop?.();
    this.press = null;
    this.hideTip();
    this.finish(pr, false);
  }

  private build(pr: Press): Mark | null {
    const [a, b] = [pr.pts[0], pr.pts[pr.pts.length - 1]];
    if (pr.kind === "point") return pointMark(pr.on, pr.frame, a, pr.n0);
    if (pr.kind === "circle") return circleMark(pr.on, pr.frame!, a, b, pr.flat);
    if (pr.kind === "rect") return rectMark(pr.on, pr.frame!, a, b, pr.flat);
    if (pr.kind === "line") return lineMark(pr.on, pr.frame, a, b);
    return strokeMark(pr.on, pr.frame, pr.pts);
  }

  private preview(pr: Press) {
    const m = pr.pts.length >= 2 || pr.kind === "point" ? this.build(pr) : null;
    const pts = m ? markLine(m, pr.frame) : [];
    pr.obj.geometry.dispose();
    if (pr.obj instanceof Line2) { pr.obj.geometry = lineGeo(pts); pr.obj.computeLineDistances(); }
    else pr.obj.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(...p)));
    if (m && pr.kind !== "point") {
      const size = `${toolName(pr.kind)} ${markSize(m)}`;
      this.hint = () => size; this.say();
      if (pr.cx != null && pr.cy != null) this.tipAt({ clientX: pr.cx, clientY: pr.cy }, pr.armed ? `${size} · ${t("click to finish")}` : size, 0);
    }
    this.host.viewer.invalidate();
  }

  /** A lasso starts anywhere on the view, on the part or beside it. */
  private lassoDown(e: PointerEvent) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (!this.host.shown()) { this.hint = () => t("Nothing to lasso: show a part first"); this.say(); return; }
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "ai-lasso");
    svg.setAttribute("aria-hidden", "true");
    const line = document.createElementNS(ns, "polyline");
    svg.appendChild(line);
    this.layer.appendChild(svg);
    const L = { pts: [e.clientX, e.clientY], svg, line };
    this.lasso = L;
    this.drawLoop();
    const move = (ev: PointerEvent) => {
      if (this.lasso !== L) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      // A fast hand moves further than one event per frame: the browser folds the moves between frames into one
      // event, so the loop takes every folded position, not only the last.
      const all = typeof ev.getCoalescedEvents === "function" ? ev.getCoalescedEvents() : [];
      let added = false;
      for (const q of all.length ? all : [ev]) {
        const n = L.pts.length;
        if (Math.hypot(q.clientX - L.pts[n - 2], q.clientY - L.pts[n - 1]) < LASSO_PX) continue;
        L.pts.push(q.clientX, q.clientY);
        added = true;
      }
      if (added) this.drawLoop();
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      if (this.lasso !== L) return;
      ev.preventDefault(); ev.stopImmediatePropagation();
      const n = L.pts.length;
      if (Math.hypot(ev.clientX - L.pts[n - 2], ev.clientY - L.pts[n - 1]) >= LASSO_PX) L.pts.push(ev.clientX, ev.clientY);
      this.endLoop();
      if (ev.type !== "pointercancel") this.takeLoop(L.pts);
      window.addEventListener("click", ce => { ce.stopImmediatePropagation(); ce.preventDefault(); }, { capture: true, once: true });
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
  }

  private drawLoop() {
    const L = this.lasso;
    if (!L) return;
    const c = this.host.viewer.container.getBoundingClientRect();
    const xy: string[] = [];
    for (let i = 0; i < L.pts.length; i += 2) xy.push(`${Math.round(L.pts[i] - c.left)},${Math.round(L.pts[i + 1] - c.top)}`);
    if (xy.length > 2) xy.push(xy[0]);
    L.line.setAttribute("points", xy.join(" "));
  }

  private endLoop() {
    this.lasso?.svg.remove();
    this.lasso = null;
  }

  /** The faces seen inside the loop become one area mark. */
  private takeLoop(pts: number[]) {
    this.lastLoop = { n: pts.length / 2, area: Math.round(loopArea(pts)) };
    if (pts.length < 6 || loopArea(pts) < LASSO_MIN_AREA) {
      this.hint = () => t("Draw a loop round the area, not a dot or a line");
      this.say();
      return;
    }
    const spots = lassoSpots(pts), hits: RegionHit[] = [], ids = new Set<number>();
    const owners = new Map<string, string | null>();
    for (let i = 0; i < spots.length; i += 2) {
      const h = this.hit({ clientX: spots[i], clientY: spots[i + 1] });
      if (!h) continue;
      ids.add(h.id);
      if (!owners.has(h.name)) owners.set(h.name, h.name ? this.host.owner(h.name) : null);
      hits.push({ face: h.name, feature: owners.get(h.name) ?? null, flat: h.f.type === "plane", p: h.p });
    }
    const m = regionMark(this.list.length + 1, hits);
    if (!m) {
      this.hint = () => t("Nothing of the model inside the loop. Draw it round the faces you mean");
      this.say();
      return;
    }
    this.areas.set(m, [...ids]);
    this.add(m, null);
    const n = this.list.length, names = regionFeatures(m), nf = m.faces?.length ?? 0;
    this.hint = () => t("Area {n} marked: {count} on {names}. Say what to do with it in the Assistant", { n, count: nf === 1 ? t("1 face") : t("{n} faces", { n: nf }), names: names.slice(0, 3).join(", ") + (names.length > 3 ? "…" : "") });
    this.say();
    this.host.changed(this.marks());
  }

  /** The tinted faces of an area, part coordinates. */
  private areaGeo(ids: number[]) {
    const part = this.host.viewer.parts[0], set = this.host.shown();
    const geo = new THREE.BufferGeometry();
    if (!part || !set) return geo;
    const src = part.mesh.geometry, pos = src.getAttribute("position"), idx = src.getIndex();
    const out: number[] = [];
    for (const id of ids) {
      const f = set.data.faces[id];
      if (!f) continue;
      for (let tri = f.triStart; tri < f.triStart + f.triCount; tri++)
        for (let k = 0; k < 3; k++) { const v = idx ? idx.getX(tri * 3 + k) : tri * 3 + k; out.push(pos.getX(v), pos.getY(v), pos.getZ(v)); }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
    return geo;
  }

  private cancelPress() {
    if (this.lasso) { this.endLoop(); this.hint = () => toolHint(this.tool); this.say(); }
    const pr = this.press;
    if (!pr) return;
    this.press = null;
    pr.stop?.();
    this.hideTip();
    pr.obj.geometry.dispose(); (pr.obj.material as THREE.Material).dispose(); pr.obj.removeFromParent();
    this.hint = () => toolHint(this.tool);
    this.say();
    this.host.viewer.invalidate();
  }

  private finish(pr: Press, cancelled: boolean) {
    const point = pr.kind === "point";
    // A point is a click: a press that moved is a slip, not a point.
    const m = cancelled ? null : point ? (pr.len < MIN_PX ? this.build(pr) : null) : pr.len >= MIN_PX && pr.pts.length >= 2 ? this.build(pr) : null;
    pr.obj.removeFromParent(); pr.obj.geometry.dispose(); (pr.obj.material as THREE.Material).dispose();
    if (point && !m) {
      this.hint = () => cancelled ? toolHint("point") : t("Click without dragging to place a point");
      this.say();
      this.host.viewer.invalidate();
      return;
    }
    if (!m || (m.kind === "circle" && !m.r) || (m.kind === "rect" && (!m.w || !m.h))) {
      this.hint = () => toolHint(this.tool);
      this.say();
      this.host.viewer.invalidate();
      return;
    }
    this.add(m!, pr.frame);
    const n = this.list.length;
    this.hint = () => point ? t("Point {n} placed. Click the next spot, or say what goes there", { n }) : t("Mark {n} added. Say what to do with it in the Assistant", { n });
    this.say();
    this.host.changed(this.marks());
  }

  private add(m: Mark, f: Frame | null) {
    this.frames.set(m, f);
    const area = this.areas.get(m);
    const dots = m.kind === "point" || m.kind === "picture";
    const geo = () => new THREE.BufferGeometry().setFromPoints(markLine(m, f).map(p => new THREE.Vector3(...p)));
    const obj: MarkObj = area ? new THREE.Mesh(this.areaGeo(area), areaMat()) : dots ? new THREE.Points(geo(), pointMat()) : fatLine(markLine(m, f));
    obj.renderOrder = area ? 2500 : 2600;
    obj.userData.aiMark = m.n;
    this.group.add(obj);
    const d: Drawn = { mark: m, obj, label: null };
    this.list.push(d);
    this.renumber();
    this.host.added?.(m);
  }

  private renumber() {
    let k = 0;
    this.list.forEach((d, i) => {
      d.mark.n = i + 1; d.obj.userData.aiMark = i + 1;
      if (d.mark.picture) d.mark.picture.image = ++k;
    });
    this.labels();
    this.host.viewer.invalidate();
  }

  private labels() {
    this.list.forEach((d, i) => {
      let b = d.label;
      if (!b) {
        b = document.createElement("button");
        b.type = "button";
        b.className = "ai-mark";
        b.addEventListener("keydown", e => {
          if (e.key !== "Delete" && e.key !== "Backspace") return;
          e.preventDefault(); e.stopImmediatePropagation();
          const at = this.list.findIndex(x => x.label === b);
          this.remove(at);
          (this.list[Math.min(at, this.list.length - 1)]?.label ?? this.bar.querySelector<HTMLElement>("[data-da=done]"))?.focus();
        });
        b.addEventListener("focus", () => this.light(d, true));
        b.addEventListener("blur", () => this.light(d, false));
        b.addEventListener("pointerenter", () => this.light(d, true));
        b.addEventListener("pointerleave", () => { if (document.activeElement !== b) this.light(d, false); });
        this.layer.appendChild(b);
        d.label = b;
      }
      const m = d.mark, size = m.picture ? m.picture.name : markSize(m), where = m.kind === "region" ? regionFeatures(m).join(", ") : m.feature ?? m.face;
      b.dataset.mark = String(i + 1);
      b.textContent = String(i + 1);
      const url = this.pics.get(m);
      b.classList.toggle("pic", !!url);
      if (url) { const img = document.createElement("img"); img.src = url; img.alt = ""; b.appendChild(img); }
      b.setAttribute("aria-label", t("Mark {n}: {kind}", { n: i + 1, kind: [kindName(m.kind), size, where ? t("on {name}", { name: where }) : ""].filter(Boolean).join(" ") }));
      b.title = `${t("Mark {n}: {kind}", { n: i + 1, kind: [kindName(m.kind), size].filter(Boolean).join(" ") })}. ${t("Delete removes it")}`;
    });
  }

  private light(d: Drawn, on: boolean) {
    const mat = d.obj.material as LineMaterial | THREE.PointsMaterial | THREE.MeshBasicMaterial;
    mat.color.setHex(on ? VIOLET_HOT : VIOLET);
    if (mat instanceof LineMaterial) mat.linewidth = on ? LINE_HOT_PX : LINE_PX;
    if (d.mark.kind === "region") mat.opacity = on ? 0.45 : 0.3;
    d.label?.classList.toggle("hot", on);
    this.host.viewer.invalidate();
  }

  /** Follows the part's placement and puts the numbers by their marks. */
  private place() {
    const v = this.host.viewer, part = v.parts[0];
    this.group.visible = !!part;
    if (!part) { for (const d of this.list) if (d.label) d.label.hidden = true; return; }
    this.group.matrix.copy(v.placing(part));
    this.group.matrixWorldNeedsUpdate = true;
    const r = v.renderer.domElement.getBoundingClientRect(), c = v.container.getBoundingClientRect();
    for (const o of this.group.children) if (o instanceof Line2) o.material.resolution.set(r.width, r.height);
    const taken: [number, number][] = [];
    for (const d of this.list) {
      if (!d.label) continue;
      const m = d.mark, f = this.frames.get(m);
      const at: V3 = m.at && f ? fromUV(f, m.at[0], m.at[1]) : m.points[0];
      const s = v.toWorld(part, at).project(v.camera);
      const out = s.z > 1 || Math.abs(s.x) > 1.05 || Math.abs(s.y) > 1.05;
      d.label.hidden = out;
      if (out) continue;
      const x = (s.x + 1) / 2 * r.width + r.left - c.left, y = (1 - s.y) / 2 * r.height + r.top - c.top;
      // Beside a circle's or rectangle's centre so the number does not hide it; at a line's start; a point's number
      // stands just above right of it, like a pin's head.
      // An area's number stands beside its middle too, where a pin on the mark would go.
      const dx = m.kind === "circle" || m.kind === "rect" || m.kind === "region" ? 10 : m.kind === "point" || m.kind === "picture" ? 4 : -26;
      const dy = m.kind === "point" ? 30 : m.kind === "picture" ? 50 : 26;
      // Labels are 24 px targets: one that would sit on or touch an earlier one steps down until it is clear.
      let lx = Math.round(x + dx), ly = Math.round(y - dy);
      for (let k = 0; k < 8 && taken.some(([ax, ay]) => Math.abs(ax - lx) < LABEL_GAP && Math.abs(ay - ly) < LABEL_GAP); k++) ly += LABEL_GAP;
      taken.push([lx, ly]);
      d.label.style.transform = `translate(${lx}px, ${ly}px)`;
    }
  }
}

