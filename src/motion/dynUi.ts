// The dynamics side of a motion study (FRS-mechanisms DY1): set-up rows (gravity, springs, forces, torques, masses),
// the run in a worker with progress and Stop, and the results (motor torque and power, spring and joint forces,
// energies) as plots and CSV. The manager owns the pane and playback; it asks this panel for the frames to show.
import { iconSet } from "../icons";
import * as THREE from "three";
import { t, tAs } from "../i18n";

/** A result unit as shown (Russian has its own letters; "W" alone is a width elsewhere, hence the keys). */
const unitText = (u: string) => tAs(u, `unit:${u}`);
import { toast } from "../ui";
import { uid } from "../model/doc";
import { applyPoint, invert } from "../asm/math";
import { download } from "../tools/exporters";
import type { AsmController } from "../asm/controller";
import type { Tf } from "../asm/types";
import type { V3 } from "../model/types";
import { TRACE_COLORS, plotSvg } from "./trace";
import { AXIS_DIRS, CONTACT_MATERIALS, DEFAULT_CONTACT, axisVec, contactPairs, dynAccuracy, dynCsv, dynSeries, dynStudyKey, setupOf, type DynJob, type DynSeries } from "./dynStudy";
import type { DynFrame, DynResult } from "./dynamics";
import type { DynReply, DynRequest } from "./dyn.worker";
import DynWorker from "./dyn.worker?worker";
import type { AxisDir, DynContact, DynItem, DynRef, DynSetup, MotionStudy } from "./types";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmt = (v: number, d = 2) => String(Math.round(v * 10 ** d) / 10 ** d);
const num = (s: string) => Number(s.trim().replace(",", "."));
/** Three significant digits, for results whose size is not known beforehand. */
const sig = (v: number) => (v === 0 || !Number.isFinite(v) ? String(v) : String(Number(v.toPrecision(3))));
const ICON: Record<DynItem["kind"], string> = iconSet({ spring: "spring", force: "force", torque: "moment", contact: "contact" }, 16);
const KIND: Record<DynItem["kind"], string> = { spring: "Spring", force: "Force", torque: "Torque", contact: "Contact" };

/** What the panel needs from the motion study manager. */
export interface DynHost {
  readonly study: MotionStudy;
  edit(fn: (s: MotionStudy) => void): void;
  /** Everything the solved frames of an animation depend on (the assembly's mates and components). */
  baseKey(): string;
  /** Component transforms as shown now. */
  tfsNow(): Record<string, Tf>;
  time(): number;
  render(): void;
  showAt(tq: number): void;
  setStatus(s: string): void;
  fileBase(): string;
  compName(id: string): string;
  /** Selecting a set-up item clears the key and trace selection. */
  clearOtherSel(): void;
  pane: HTMLElement;
  /** The scene the set-up items are drawn in, and the assembly's size (mm) to scale arrows by. */
  scene: THREE.Object3D;
  size(): number;
}

interface Run {
  key: string;
  state: "running" | "done" | "stopped" | "error";
  frames: DynFrame[];
  meta?: Omit<DynResult, "frames">;
  message?: string;
  started: number;
  ms?: number;
  size: number;
}

export class DynPanel {
  /** The selected set-up item (its row and properties), or null (the panel shows the summary). */
  sel: string | null = null;
  /** Waiting for clicks on the model to place a new item. */
  picking: { kind: DynItem["kind"]; a?: DynRef } | null = null;
  /** The plotted result series. */
  series = "";
  private run: Run | null = null;
  private worker: Worker | null = null;
  private reqId = 0;
  private waiters: ((ok: boolean) => void)[] = [];
  /** Bumped when the assembly is rebuilt (materials and shapes change masses). */
  private gen = 0;
  private massMemo: { key: string; kg: Record<string, number | null>; job: Omit<DynJob, "study"> | null; free: string[] } | null = null;
  private seriesMemo: { run: Run; n: number; list: DynSeries[] } | null = null;

  constructor(private host: DynHost, private asm: AsmController) {}

  get on() { return this.host.study.type === "dynamics"; }
  private get setup(): DynSetup { return setupOf(this.host.study); }
  private key() { return JSON.stringify([this.host.baseKey(), dynStudyKey(this.host.study), this.gen]); }
  /** Is the last run for the study as it is now. */
  private fresh() { return !!this.run && this.run.key === this.key(); }
  get running() { return this.run?.state === "running"; }
  /** Frames are there to play (a run that ended, stopped or failed part-way). */
  complete() { return this.fresh() && this.run!.state !== "running"; }
  /** The solved frames to show (empty when there is no run for the study as it is now). */
  frames(): DynFrame[] { return this.fresh() ? this.run!.frames : []; }
  /** A count that changes whenever frames arrive (for the manager's frame cache). */
  stamp() { return this.fresh() ? `${this.run!.key}|${this.run!.frames.length}|${this.run!.state}` : ""; }

  /** The assembly was rebuilt: masses may have changed. */
  rebuilt() { this.gen++; this.massMemo = null; }

  /** Stops a run when the study closes or another one is shown. */
  close() { this.stop(); this.cancelPick(); this.clearMarks(); }

  // ---------- marks in the view ----------

  private marks = new THREE.Group();

  private clearMarks() {
    for (const c of [...this.marks.children]) {
      c.removeFromParent();
      c.traverse(o => { const m = o as THREE.Line; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); });
    }
    this.marks.removeFromParent();
  }

  /** Springs as zigzags, forces as arrows and torques as rings with an arrow, where the components are at `tfs`. */
  draw(tfs: Record<string, Tf>) {
    this.clearMarks();
    if (!this.on) return;
    const items = this.setup.items.filter(i => !i.off);
    if (!items.length) return;
    // Where components touch at the frame shown (contact sets, DY2).
    const fr = this.frames(), f = fr.length ? fr[Math.min(fr.length - 1, Math.max(0, Math.round(this.host.time() * this.host.study.fps)))] : undefined;
    if (f?.touch?.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(f.touch, 3));
      const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xe8590c, size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
      pts.renderOrder = 3101; pts.userData.dynTouch = f.touch.length / 3;
      this.marks.add(pts);
    }
    const L = Math.max(1, this.host.size()) * 0.12;
    const world = (r: DynRef): THREE.Vector3 => { const tf = tfs[r.comp]; const p = tf ? applyPoint(tf, r.p) : r.p; return new THREE.Vector3(p[0], p[1], p[2]); };
    const line = (pts: THREE.Vector3[], color: number) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
      l.renderOrder = 3100; this.marks.add(l);
    };
    for (const it of items) {
      if (it.kind === "contact") continue;
      const color = it.id === this.sel ? 0xe8590c : it.kind === "spring" ? 0x2f9e44 : 0x1971c2;
      if (it.kind === "spring") {
        const a = world(it.a), b = world(it.b), d = b.clone().sub(a), len = d.length();
        if (len < 1e-9) continue;
        const u = d.clone().normalize(), side = new THREE.Vector3(1, 0, 0).cross(u);
        if (side.lengthSq() < 1e-6) side.set(0, 1, 0).cross(u);
        side.normalize().multiplyScalar(Math.min(L * 0.15, len * 0.12));
        const pts = [a.clone(), a.clone().addScaledVector(u, len * 0.15)], n = 10;
        for (let k = 0; k < n; k++) pts.push(a.clone().addScaledVector(u, len * (0.15 + (0.7 * (k + 0.5)) / n)).addScaledVector(side, k % 2 ? -1 : 1));
        pts.push(a.clone().addScaledVector(u, len * 0.85), b.clone());
        line(pts, color);
      } else if (it.kind === "force") {
        const p = world(it.at), tf = tfs[it.at.comp], v = axisVec(it.dir);
        const dv = it.moving && tf ? [tf[0] * v[0] + tf[1] * v[1] + tf[2] * v[2], tf[4] * v[0] + tf[5] * v[1] + tf[6] * v[2], tf[8] * v[0] + tf[9] * v[1] + tf[10] * v[2]] : v;
        const dir = new THREE.Vector3(dv[0], dv[1], dv[2]).normalize();
        const arrow = new THREE.ArrowHelper(dir, p.clone().addScaledVector(dir, -L), L, color, L * 0.25, L * 0.12);
        arrow.traverse(o => { o.renderOrder = 3100; const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) { m.depthTest = false; m.transparent = true; } });
        this.marks.add(arrow);
      } else if (it.kind === "torque") {
        const tf = tfs[it.comp];
        if (!tf) continue;
        const v = axisVec(it.dir), ax = new THREE.Vector3(v[0], v[1], v[2]).normalize();
        const c = new THREE.Vector3(tf[3], tf[7], tf[11]);
        const e1 = new THREE.Vector3(1, 0, 0).cross(ax); if (e1.lengthSq() < 1e-6) e1.set(0, 1, 0).cross(ax);
        e1.normalize(); const e2 = ax.clone().cross(e1), r = L * 0.5, pts: THREE.Vector3[] = [];
        for (let k = 0; k <= 30; k++) { const a = (k / 30) * Math.PI * 1.6; pts.push(c.clone().addScaledVector(e1, r * Math.cos(a)).addScaledVector(e2, r * Math.sin(a))); }
        const end = pts[pts.length - 1], tan = e2.clone().multiplyScalar(Math.cos(Math.PI * 1.6)).addScaledVector(e1, -Math.sin(Math.PI * 1.6));
        const back = tan.clone().multiplyScalar(-r * 0.3), out = end.clone().sub(c).normalize().multiplyScalar(r * 0.15);
        pts.push(end.clone().add(back).add(out), end.clone(), end.clone().add(back).sub(out));
        line(pts, color);
      }
    }
    this.host.scene.add(this.marks);
  }

  // ---------- run ----------

  /** Starts a run unless one for the study as it is is running or done; resolves true once frames can be played. */
  calculate(): Promise<boolean> {
    if (this.complete()) return Promise.resolve(true);
    if (!(this.running && this.fresh())) { if (!this.start()) return Promise.resolve(false); }
    return new Promise(r => this.waiters.push(r));
  }

  private settle(ok: boolean) { for (const w of this.waiters.splice(0)) w(ok); }

  /** Starts the worker; false (with the reason on the panel) when the study cannot run. */
  start(): boolean {
    this.stop();
    const st = this.setup, job = this.asm.motionDyn(st.masses ?? {}, st.items.some(i => i.kind === "contact" && !i.off));
    const key = this.key();
    if (!job) return false;
    if (job.noMass.length) {
      this.run = { key, state: "error", frames: [], started: performance.now(), size: job.size, message: t("No mass for {names}: give the part a material or type its mass under Masses.", { names: job.noMass.map(id => this.host.compName(id)).join(", ") }) };
      this.afterChange();
      return false;
    }
    if (!Object.keys(job.bodies).length) {
      this.run = { key, state: "error", frames: [], started: performance.now(), size: job.size, message: t("Nothing can move: every component is fixed.") };
      this.afterChange();
      return false;
    }
    const { noMass: _n, ...rest } = job;
    const id = ++this.reqId, w = new DynWorker();
    const run: Run = { key, state: "running", frames: [], started: performance.now(), size: job.size };
    this.run = run;
    this.worker = w;
    w.onmessage = (e: MessageEvent<DynReply>) => {
      const m = e.data;
      if (m.id !== id || this.run !== run) return;
      if (m.kind === "frames") { run.frames.splice(m.from, m.frames.length, ...m.frames); this.progress(); return; }
      w.terminate();
      if (this.worker === w) this.worker = null;
      run.ms = performance.now() - run.started;
      if (m.kind === "done") { run.meta = m.result; run.state = m.result.error ? "error" : "done"; }
      else { run.state = "error"; run.message = m.message; }
      this.afterChange();
      this.settle(run.frames.length > 0);
    };
    w.onerror = () => { if (this.run !== run) return; run.state = "error"; run.message = t("The simulation stopped unexpectedly."); w.terminate(); this.worker = null; this.afterChange(); this.settle(run.frames.length > 0); };
    const req: DynRequest = { id, job: { ...rest, study: JSON.parse(JSON.stringify(this.host.study)) as MotionStudy } };
    w.postMessage(req);
    this.afterChange();
    return true;
  }

  /** Ends a running simulation and keeps the frames computed so far. */
  stop() {
    if (this.worker) { this.worker.terminate(); this.worker = null; }
    if (this.run?.state === "running") { this.run.state = "stopped"; this.run.ms = performance.now() - this.run.started; this.afterChange(); this.settle(this.run.frames.length > 0); }
  }

  private afterChange() { this.seriesMemo = null; this.host.render(); this.host.showAt(this.host.time()); }

  /** Updates the progress text while frames arrive (no re-render: the pane stays usable). */
  private progress() {
    const el = this.host.pane.querySelector<HTMLElement>("[data-dyn=state]"), r = this.run;
    if (el && r) el.textContent = this.stateText(r);
  }

  private stateText(r: Run | null): string {
    const d = this.host.study.duration;
    if (!r) return t("Not calculated yet.");
    if (r.key !== this.key()) return r.state === "running" ? t("Simulating…") : t("The study changed since the last run: calculate again.");
    const last = r.frames.length ? r.frames[r.frames.length - 1].t : 0;
    if (r.state === "running") return t("Simulating: {t} of {d} s…", { t: fmt(last), d: fmt(d) });
    if (r.state === "stopped") return t("Stopped at {t} s.", { t: fmt(last) });
    if (r.state === "error") {
      if (r.meta?.error?.code === "E-DYN-LOCK") return t("The joints could not be kept at {t} s; the run stopped there.", { t: fmt(r.meta.error.t) });
      return r.message ?? t("The simulation failed.");
    }
    return t("Calculated in {s} s.", { s: fmt((r.ms ?? 0) / 1000, 1) });
  }

  // ---------- set-up ----------

  private editSetup(fn: (st: DynSetup) => void) {
    this.host.edit(s => { const st = (s.dyn ??= { items: [] }); fn(st); });
    this.draw(this.host.tfsNow());
  }

  setType(dyn: boolean) {
    this.host.edit(s => { if (dyn) { s.type = "dynamics"; s.dyn ??= { items: [] }; } else delete s.type; });
    if (!dyn) { this.stop(); this.sel = null; }
    this.draw(this.host.tfsNow());
  }

  /** Waits for clicks on the model for a new spring (two points), force (one point) or torque (one component). */
  startPick(kind: DynItem["kind"]) {
    this.picking = { kind };
    this.host.setStatus(kind === "spring" ? t("Click the spring's first end on the model (Esc cancels).") : kind === "force" ? t("Click the point the force acts on (Esc cancels).") : t("Click the component the torque turns (Esc cancels)."));
    this.asmCanvas().style.cursor = "crosshair";
  }

  cancelPick() {
    if (!this.picking) return;
    this.picking = null;
    this.asmCanvas().style.cursor = "";
    this.host.setStatus("");
  }

  private asmCanvas() { return (this.host.pane.ownerDocument.querySelector("#viewport canvas") as HTMLElement | null) ?? document.body; }

  /** A click while picking: the component under it and the point in its coordinates at the frame shown. */
  pick(x: number, y: number) {
    const p = this.picking;
    if (!p) return;
    const hit = this.asm.shownAt(x, y), tfs = this.host.tfsNow();
    const comp = hit && (tfs[hit.id] ? hit.id : tfs[hit.top] ? hit.top : null);
    if (!hit || !comp) { toast(t("Click a component of the assembly."), "warn"); return; }
    const ref: DynRef = { comp, p: applyPoint(invert(tfs[comp]), hit.point) as [number, number, number] };
    const items = this.setup.items, n = (k: DynItem["kind"]) => items.filter(i => i.kind === k).length + 1;
    if (p.kind === "spring" && !p.a) {
      p.a = ref;
      this.host.setStatus(t("Click the spring's other end (Esc cancels)."));
      return;
    }
    this.cancelPick();
    const id = uid("dy_");
    let item: DynItem;
    if (p.kind === "spring") item = { id, kind: "spring", name: t("Spring {n}", { n: n("spring") }), a: p.a!, b: ref, k: 1, c: 0 };
    else if (p.kind === "force") item = { id, kind: "force", name: t("Force {n}", { n: n("force") }), at: ref, dir: "-Z", f: 10 };
    else item = { id, kind: "torque", name: t("Torque {n}", { n: n("torque") }), comp, dir: "+Z", m: 1000 };
    this.host.clearOtherSel();
    this.sel = id;
    this.editSetup(st => st.items.push(item));
  }

  // ---------- HTML ----------

  /** The dynamics toolbar under the transport row. */
  barHtml(): string {
    const st = this.setup, g = st.gravity, running = this.running && this.fresh();
    const dirOpts = (v: AxisDir) => AXIS_DIRS.map(d => `<option${d === v ? " selected" : ""}>${d}</option>`).join("");
    return `<div class="mo-head mo-dyn" role="toolbar" aria-label="${esc(t("Dynamics"))}">`
      + (running ? `<button class="btn small" data-dyn="stop">${esc(t("Stop simulation"))}</button>` : `<button class="btn small primary" data-dyn="calc" title="${esc(t("Simulate the motion from masses, gravity, springs, forces and motors"))}">${esc(t("Calculate"))}</button>`)
      + `<span class="mo-dyn-state${this.run?.state === "error" && this.fresh() ? " bad" : ""}" data-dyn="state" role="status">${esc(this.stateText(this.run))}</span>`
      + `<label class="mo-f"><input type="checkbox" data-dyn="gon"${g?.off ? "" : " checked"} /><span>${esc(t("Gravity"))}</span></label>`
      + `<label class="mo-f"><select data-dyn="gdir" aria-label="${esc(t("Gravity direction"))}" title="${esc(t("Gravity direction"))}"${g?.off ? " disabled" : ""}>${dirOpts(g?.dir ?? "-Z")}</select></label>`
      + `<label class="mo-f"><input type="text" inputmode="decimal" class="mo-n" data-dyn="g" value="${esc(fmt(g?.g ?? 9.80665, 5))}" aria-label="${esc(t("Gravity, m/s²"))}"${g?.off ? " disabled" : ""} /><span class="muted">${esc(unitText("m/s²"))}</span></label>`
      + `<button class="btn small" data-dyn="add:spring" title="${esc(t("Add a spring or damper between two points"))}">${esc(t("Spring"))}</button>`
      + `<button class="btn small" data-dyn="add:force" title="${esc(t("Add a force at a point"))}">${esc(t("Force"))}</button>`
      + `<button class="btn small" data-dyn="add:torque" title="${esc(t("Add a torque on a component"))}">${esc(t("Torque"))}</button>`
      + `<button class="btn small" data-dyn="add:contact" title="${esc(t("Keep components from passing into each other, with bounce and friction"))}">${esc(t("Contact"))}</button>`
      + `<button class="btn small" data-dyn="summary"${this.sel ? "" : " aria-pressed=\"true\""}>${esc(t("Results"))}</button>`
      + `</div>`;
  }

  /** Rows of the set-up items in the names column. */
  namesHtml(): string {
    return this.setup.items.map(it => `<div class="mo-name mo-dynitem${this.sel === it.id ? " sel" : ""}${it.off ? " off" : ""}" data-dyn-item="${esc(it.id)}"><span class="mo-ico" aria-hidden="true">${ICON[it.kind]}</span>${it.name.toLowerCase().startsWith(t(KIND[it.kind]).toLowerCase()) ? "" : `<span class="mo-kind">${esc(t(KIND[it.kind]))}</span>`}<span class="mo-tn" translate="no">${esc(it.name)}</span>`
      + `<span class="mo-acts"><input type="checkbox" data-dyn-on="${esc(it.id)}"${it.off ? "" : " checked"} title="${esc(t("Item on"))}" aria-label="${esc(t("Item on"))}" /><button class="icon mo-ib" data-dyn="del:${esc(it.id)}" title="${esc(t("Delete item"))}" aria-label="${esc(t("Delete item"))}">✕</button></span></div>`).join("");
  }

  lanesHtml(): string { return this.setup.items.map(it => `<div class="mo-tlane mo-dlane${it.off ? " off" : ""}" data-dlane="${esc(it.id)}"></div>`).join(""); }

  /** The properties panel: the selected item, else the run's summary and results. */
  propsHtml(): string {
    const it = this.sel ? this.setup.items.find(i => i.id === this.sel) : undefined;
    return it ? this.itemHtml(it) : this.summaryHtml();
  }

  private itemHtml(it: DynItem): string {
    const f = (label: string, key: string, v: string, unitTxt = "") => `<label class="mo-f"><span>${esc(label)}</span><input type="text" inputmode="decimal" class="mo-n" data-di="${key}" value="${esc(v)}" />${unitTxt ? `<span class="muted">${esc(unitTxt)}</span>` : ""}</label>`;
    const name = `<label class="mo-f"><span>${esc(t("Name"))}</span><input type="text" data-di="name" value="${esc(it.name)}" translate="no" spellcheck="false" /></label>`;
    const dir = (v: AxisDir, moving: boolean | undefined) => `<label class="mo-f"><span>${esc(t("Direction"))}</span><select data-di="dir">${AXIS_DIRS.map(d => `<option${d === v ? " selected" : ""}>${d}</option>`).join("")}</select></label>`
      + `<label class="mo-f"><input type="checkbox" data-di="moving"${moving ? " checked" : ""} /><span>${esc(t("Turns with the component"))}</span></label>`;
    const on = (r: DynRef) => `<span class="muted" translate="no">${esc(this.host.compName(r.comp))}</span>`;
    if (it.kind === "spring") {
      return name + f(t("Stiffness"), "k", fmt(it.k, 4), "N/mm") + f(t("Damping"), "c", fmt(it.c, 4), "N·s/mm")
        + f(t("Free length"), "free", it.free == null ? "" : fmt(it.free, 3), "mm").replace("/>", `placeholder="${esc(t("as placed"))}" />`)
        + f(t("Preload"), "preload", fmt(it.preload ?? 0, 3), "N")
        + `<span class="mo-f"><span>${esc(t("Ends"))}</span>${on(it.a)} ↔ ${on(it.b)}</span>`
        + `<span class="muted mo-hint">${esc(t("Damping alone (stiffness 0) makes a damper."))}</span>`;
    }
    if (it.kind === "force") return name + f(t("Force"), "f", fmt(it.f, 4), "N") + dir(it.dir, it.moving) + `<span class="mo-f"><span>${esc(t("On"))}</span>${on(it.at)}</span>`;
    if (it.kind === "torque") return name + f(t("Torque"), "m", fmt(it.m, 4), "N·mm") + dir(it.dir, it.moving) + `<span class="mo-f"><span>${esc(t("On"))}</span><span class="muted" translate="no">${esc(this.host.compName(it.comp))}</span></span>`;
    return name + this.contactHtml(it, f);
  }

  /** A contact set: material pair (or typed values) and the components it covers. */
  private contactHtml(it: DynContact, f: (label: string, key: string, v: string, unitTxt?: string) => string): string {
    const mats = CONTACT_MATERIALS.map(m => `<option value="${m.id}"${it.mat === m.id ? " selected" : ""}>${esc(t(m.name))}</option>`).join("")
      + `<option value=""${it.mat && CONTACT_MATERIALS.some(m => m.id === it.mat) ? "" : " selected"}>${esc(t("Typed values"))}</option>`;
    const ids = this.componentIds(), all = !it.comps.length;
    const boxes = ids.map(id => `<label class="mo-f mo-dc"><input type="checkbox" data-dc="${esc(id)}"${all || it.comps.includes(id) ? " checked" : ""}${all ? " disabled" : ""} /><span translate="no">${esc(this.host.compName(id))}</span></label>`).join("");
    const n = this.pairCount(it);
    const pairs = n > 0 ? `<span class="muted mo-hint" data-dyn="pairs">${esc(t("Pairs of components checked: {n}.", { n }))}</span>`
      : `<span class="mo-hint mo-warn" data-dyn="pairs">${esc(t("No pair to check: pick two or more components, at least one of them free to move."))}</span>`;
    return `<label class="mo-f"><span>${esc(t("Materials"))}</span><select data-di="mat">${mats}</select></label>`
      + f(t("Restitution"), "e", fmt(it.e, 3)) + f(t("Static friction"), "mus", fmt(it.mus, 3)) + f(t("Kinetic friction"), "muk", fmt(it.muk, 3))
      + `<fieldset class="mo-dyn-comps"><legend>${esc(t("Components"))}</legend><label class="mo-f"><input type="checkbox" data-di="all"${all ? " checked" : ""} /><span>${esc(t("All components"))}</span></label>${boxes}</fieldset>`
      + pairs + `<span class="muted mo-hint">${esc(t("Mated components are left out: they touch by design."))}</span>`
      + `<span class="muted mo-hint">${esc(t("Restitution 0 stops dead, 1 bounces back at full speed. The material values are typical; type your own when you know them."))}</span>`;
  }

  /** The solver's components that are not suppressed (contact sets pick from them). */
  private componentIds(): string[] {
    this.computedMasses();
    return (this.massMemo?.job?.doc.components ?? []).filter(c => !c.suppressed).map(c => c.id);
  }

  /** How many pairs a contact item makes as the assembly is now (the run takes them the same way). */
  private pairCount(it: DynContact): number {
    this.computedMasses();
    const job = this.massMemo?.job;
    if (!job) return 0;
    const meshes = Object.fromEntries(job.doc.components.map(c => [c.id, { pos: [], index: [] }]));
    const study: MotionStudy = { ...this.host.study, dyn: { ...this.setup, items: [{ ...it, off: false }] } };
    // A free component still waiting for its mass moves all the same once it has one.
    const bodies = { ...job.bodies };
    for (const id of this.massMemo?.free ?? []) bodies[id] ??= { mass: 1 } as (typeof bodies)[string];
    return contactPairs({ ...job, study, meshes, bodies }).pairs.length;
  }

  private addContact() {
    const items = this.setup.items, id = uid("dy_"), m = DEFAULT_CONTACT;
    const item: DynContact = { id, kind: "contact", name: t("Contact {n}", { n: items.filter(i => i.kind === "contact").length + 1 }), comps: [], e: m.e, mus: m.mus, muk: m.muk, mat: m.id };
    this.host.clearOtherSel();
    this.sel = id;
    this.editSetup(st => st.items.push(item));
  }

  /** Mass of each moving component from its material (kg), null when it has none; memoised per assembly state. */
  private computedMasses(): Record<string, number | null> {
    const key = JSON.stringify([this.host.baseKey(), this.gen]);
    if (this.massMemo?.key === key) return this.massMemo.kg;
    const job = this.asm.motionDyn({});
    const kg: Record<string, number | null> = {};
    if (job) { for (const [id, b] of Object.entries(job.bodies)) kg[id] = b.mass; for (const id of job.noMass) kg[id] = null; }
    this.massMemo = { key, kg, job: job ? (({ noMass: _n, ...rest }) => rest)(job) : null, free: job?.noMass ?? [] };
    return kg;
  }

  private seriesList(): DynSeries[] {
    const r = this.fresh() ? this.run! : null;
    if (!r || !r.frames.length) return [];
    if (this.seriesMemo?.run === r && this.seriesMemo.n === r.frames.length) return this.seriesMemo.list;
    const s = this.host.study, mates = this.asm.doc?.mates ?? [];
    const list = dynSeries(r.frames, {
      drive: id => { const k = s.tracks.find(x => x.id === id); const m = k && k.kind === "motor" ? mates.find(x => x.id === k.mate) : undefined; return { name: m?.name ?? id, rotary: !!k && k.kind === "motor" && k.motion === "rotary" }; },
      load: id => { const it = this.setup.items.find(x => x.id === id); return { name: it?.name ?? id, kind: it?.kind ?? "force" }; },
      mate: id => mates.find(x => x.id === id)?.name ?? id,
    });
    this.seriesMemo = { run: r, n: r.frames.length, list };
    return list;
  }

  private summaryHtml(): string {
    const st = this.setup, kg = this.computedMasses(), typed = st.masses ?? {};
    const rows = Object.keys(kg).map(id => `<tr data-dyn-mass="${esc(id)}"><td translate="no">${esc(this.host.compName(id))}</td>`
      + `<td><input type="text" inputmode="decimal" class="mo-n" data-dyn="mass" data-c="${esc(id)}" value="${typed[id] ? esc(sig(typed[id])) : ""}" placeholder="${esc(kg[id] == null ? t("none") : sig(kg[id]!))}" aria-label="${esc(t("Mass of {name}, kg", { name: this.host.compName(id) }))}" /> <span class="muted">kg</span></td>`
      + `<td class="muted">${esc(typed[id] ? t("typed") : kg[id] == null ? t("no material") : t("from material"))}</td></tr>`).join("");
    const masses = rows ? `<details class="mo-dyn-mass"${Object.values(kg).some(v => v == null) ? " open" : ""}><summary>${esc(t("Masses"))}</summary><table><thead><tr><th>${esc(t("Component"))}</th><th>${esc(t("Mass"))}</th><th>${esc(t("Source"))}</th></tr></thead><tbody>${rows}</tbody></table></details>` : "";
    const limits = (this.asm.doc?.mates ?? []).some(m => !m.suppressed && (m.type === "limitdist" || m.type === "limitangle"));
    const stop = limits ? `<label class="mo-f"><span>${esc(t("Limit stops bounce"))}</span><input type="text" inputmode="decimal" class="mo-n" data-dyn="stope" value="${esc(fmt(st.stopE ?? 0, 3))}" aria-describedby="mo-stope-h" /><span class="muted" id="mo-stope-h">${esc(t("restitution at a limit mate's ends: 0 stops dead, 1 bounces back"))}</span></label>` : "";
    const r = this.fresh() ? this.run! : null;
    let res = stop;
    if (r?.meta) {
      const a = dynAccuracy(r.meta, r.size);
      res += `<span class="mo-f${a.warn ? " mo-warn" : ""}" data-dyn="accuracy">${esc(t("Joints kept within {e} mm", { e: sig(a.mate) }))}${a.drift != null ? esc("; " + t("energy drift {d} %", { d: sig(a.drift) })) : ""}${a.warn ? esc(" — " + t("results may be off: lower the tolerance or shorten the study")) : ""}</span>`;
      if (r.meta.impacts || r.meta.pen > 0) res += `<span class="mo-f${r.meta.pen > 1e-3 * Math.max(1, r.size) ? " mo-warn" : ""}" data-dyn="contacts">${esc(t("Impacts: {n}; deepest overlap {p} mm", { n: r.meta.impacts, p: sig(r.meta.pen) }))}</span>`;
      if (r.meta.missing.length) res += `<span class="mo-f mo-warn">${esc(t("Left out of the simulation: {names}", { names: r.meta.missing.join(", ") }))}</span>`;
    }
    const list = this.seriesList();
    if (list.length) {
      if (!list.some(x => x.key === this.series)) this.series = (list.find(x => x.key.startsWith("drive:")) ?? list.find(x => x.key.startsWith("load:")) ?? list[0]).key;
      res += `<label class="mo-f"><span>${esc(t("Plot"))}</span><select data-dyn="series">${list.map(x => `<option value="${esc(x.key)}"${x.key === this.series ? " selected" : ""}>${esc(this.seriesLabel(x))}</option>`).join("")}</select></label>`
        + `<button class="btn small" data-dyn="csv" title="${esc(t("Save every result over time as CSV"))}">CSV</button>`
        + `<div class="mo-dyn-plot">${this.plotHtml()}</div>`;
    } else if (!r) res += `<span class="muted">${esc(t("Add masses, gravity, springs or forces, then press Calculate (or Play)."))}</span>`;
    return masses + res;
  }

  private seriesLabel(x: DynSeries) { const w = t(x.what); return `${x.name ? `${x.name}: ${w}` : w}, ${unitText(x.unit)}`; }

  private plotHtml(): string {
    const x = this.seriesList().find(k => k.key === this.series);
    return x ? plotSvg(x.values, this.host.study.fps, this.host.time(), unitText(x.unit), TRACE_COLORS[2], esc(this.seriesLabel(x))) : "";
  }

  /** Moves the plot's playhead. */
  updatePlot() { const box = this.host.pane.querySelector<HTMLElement>(".mo-dyn-plot"); if (box) box.innerHTML = this.plotHtml(); }

  /** Values of a result series over the run (tests). */
  values(key: string) { return this.seriesList().find(x => x.key === key)?.values ?? []; }
  state() {
    const r = this.fresh() ? this.run : null;
    return { on: this.on, running: this.running, fresh: this.fresh(), state: r?.state ?? null, frames: r?.frames.length ?? 0, meta: r?.meta ?? null, message: r?.message ?? null, series: this.seriesList().map(x => x.key), items: this.setup.items.length };
  }

  // ---------- events ----------

  bind(on: (sel: string, ev: string, fn: (e: Event, el: HTMLElement) => void) => void) {
    on("[data-dyn]", "click", (_e, el) => {
      if (el.tagName !== "BUTTON") return;
      const a = el.dataset.dyn!;
      if (a === "calc") void this.calculate();
      else if (a === "stop") this.stop();
      else if (a === "add:contact") this.addContact();
      else if (a.startsWith("add:")) this.startPick(a.slice(4) as DynItem["kind"]);
      else if (a === "summary") { this.sel = null; this.host.render(); this.draw(this.host.tfsNow()); }
      else if (a === "csv") { const r = this.run; if (r) download(new Blob([dynCsv(r.frames, this.seriesList())], { type: "text/csv" }), `${this.host.fileBase()}-dynamics.csv`); }
      else if (a.startsWith("del:")) { const id = a.slice(4); if (this.sel === id) this.sel = null; this.editSetup(st => { st.items = st.items.filter(i => i.id !== id); }); }
    });
    on(".mo-name[data-dyn-item]", "click", (e, el) => { if ((e.target as HTMLElement).closest("input, button")) return; this.host.clearOtherSel(); this.sel = el.dataset.dynItem!; this.host.render(); this.draw(this.host.tfsNow()); });
    on("input[data-dyn-on]", "change", (_e, el) => { const id = el.dataset.dynOn!, v = (el as HTMLInputElement).checked; this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it) { if (v) delete it.off; else it.off = true; } }); });
    on("[data-dyn=gon]", "change", (_e, el) => { const v = (el as HTMLInputElement).checked; this.editSetup(st => { st.gravity ??= {}; if (v) delete st.gravity.off; else st.gravity.off = true; }); });
    on("[data-dyn=gdir]", "change", (_e, el) => { const v = (el as HTMLSelectElement).value as AxisDir; this.editSetup(st => { (st.gravity ??= {}).dir = v; }); });
    on("[data-dyn=g]", "change", (_e, el) => {
      const v = num((el as HTMLInputElement).value);
      if (!Number.isFinite(v) || v < 0 || v > 1000) { this.bad(el, t("Type gravity between 0 and 1000 m/s².")); return; }
      this.editSetup(st => { (st.gravity ??= {}).g = v; });
    });
    on("input[data-dc]", "change", (_e, el) => {
      const id = this.sel, c = el.dataset.dc!, v = (el as HTMLInputElement).checked;
      if (!id) return;
      this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it?.kind !== "contact") return; const s = new Set(it.comps); if (v) s.add(c); else s.delete(c); it.comps = [...s]; });
      this.host.render();
    });
    on("[data-dyn=stope]", "change", (_e, el) => {
      const v = num((el as HTMLInputElement).value);
      if (!Number.isFinite(v) || v < 0 || v > 1) { this.bad(el, t("Type a restitution from 0 to 1.")); return; }
      this.editSetup(st => { if (v) st.stopE = v; else delete st.stopE; });
    });
    on("[data-dyn=series]", "change", (_e, el) => { this.series = (el as HTMLSelectElement).value; this.updatePlot(); });
    on("[data-dyn=mass]", "change", (_e, el) => {
      const id = el.dataset.c!, raw = (el as HTMLInputElement).value.trim(), v = num(raw);
      if (raw && !(v > 0 && Number.isFinite(v))) { this.bad(el, t("Type a mass above 0 kg, or leave it empty to use the material.")); return; }
      this.editSetup(st => { st.masses ??= {}; if (raw) st.masses[id] = v; else delete st.masses[id]; if (!Object.keys(st.masses).length) delete st.masses; });
    });
    on("[data-di]", "change", (_e, el) => {
      const id = this.sel, k = el.dataset.di!;
      if (!id) return;
      const inp = el as HTMLInputElement, raw = inp.value.trim();
      if (k === "name") { if (raw) this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it) it.name = raw; }); return; }
      if (k === "dir") { this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it && (it.kind === "force" || it.kind === "torque")) it.dir = inp.value as AxisDir; }); return; }
      if (k === "moving") { this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it && (it.kind === "force" || it.kind === "torque")) { if (inp.checked) it.moving = true; else delete it.moving; } }); return; }
      if (k === "mat") {
        const m = CONTACT_MATERIALS.find(x => x.id === inp.value);
        this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it?.kind !== "contact") return; if (m) { it.mat = m.id; it.e = m.e; it.mus = m.mus; it.muk = m.muk; } else delete it.mat; });
        this.host.render();
        return;
      }
      if (k === "all") {
        const ids = this.componentIds();
        this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it?.kind === "contact") it.comps = inp.checked ? [] : ids; });
        this.host.render();
        return;
      }
      if (k === "e" || k === "mus" || k === "muk") {
        const v = num(raw), it = this.setup.items.find(i => i.id === id);
        if (it?.kind !== "contact") return;
        if (!Number.isFinite(v) || v < 0 || (k === "e" && v > 1)) { this.bad(el, k === "e" ? t("Type a restitution from 0 to 1.") : t("Type a friction coefficient of 0 or more.")); return; }
        if ((k === "muk" && v > it.mus) || (k === "mus" && v < it.muk)) { this.bad(el, t("Kinetic friction cannot be above static friction.")); return; }
        this.editSetup(st => { const c = st.items.find(i => i.id === id); if (c?.kind === "contact") { c[k] = v; delete c.mat; } });
        this.host.render();
        return;
      }
      const v = num(raw);
      if (k === "free" && !raw) { this.editSetup(st => { const it = st.items.find(i => i.id === id); if (it?.kind === "spring") delete it.free; }); return; }
      const ok = Number.isFinite(v) && (k === "f" || k === "m" || k === "preload" ? true : k === "free" ? v > 0 : v >= 0);
      if (!ok) { this.bad(el, k === "free" ? t("Type a length above 0 mm, or leave it empty for the length as placed.") : t("Type a number of 0 or more.")); return; }
      this.editSetup(st => {
        const it = st.items.find(i => i.id === id);
        if (!it) return;
        if (it.kind === "spring" && (k === "k" || k === "c" || k === "free" || k === "preload")) it[k] = v;
        else if (it.kind === "force" && k === "f") it.f = v;
        else if (it.kind === "torque" && k === "m") it.m = v;
      });
    });
  }

  /** Marks a refused value on its field (the field keeps the text so it can be corrected). */
  private bad(el: HTMLElement, msg: string) {
    el.setAttribute("aria-invalid", "true");
    el.title = msg;
    this.host.setStatus(msg);
    (el as HTMLInputElement).focus();
  }

  /** The point of a reference in the world at the frame shown (tests). */
  worldPoint(r: DynRef): V3 | null { const tf = this.host.tfsNow()[r.comp]; return tf ? applyPoint(tf, r.p) : null; }
}
