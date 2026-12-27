// Topology optimisation (docs/FRS-topology.md, TO1): the topology study's side of the Simulation tab. The
// SimController keeps the bar, the Study tab's Material, Supports and Loads sections and the document; while the open
// study is a topology study it hands this class the Lighten section with the results, the solve, the shape drawn on
// the model and its legend (the threshold the shape is drawn at).
import * as THREE from "three";
import { keyHash } from "../sim/resultsFile";
import { t } from "../i18n";
import { toast } from "../ui";
import type { Viewer } from "../viewer/Viewer";
import type { SimModel } from "../sim/model";
import { nextId, type Study } from "../sim/types";
import type { FaceRef } from "../model/types";
import { TopoClient, TOPO_STOPPED } from "./client";
import { isoSurface, largestPiece, matchIso, meshVolume, nodeField, shareAt } from "./iso";
import { millPockets, millShare, type MillResult } from "./mill";
import type { TopoInput, TopoOutcome, TopoShape } from "./run";
import { DEFAULT_DIA, DIA_MAX, DIA_MIN, LEVEL_CELLS, LEVEL_LABEL, TARGET_MAX, TARGET_MIN, TOPO_MAX_IT, millAxes, parseDia, parseTarget, topoOf, type TopoLevel } from "./study";

export interface TopoHost {
  viewer: Viewer;
  model(): SimModel | null;
  /** The open study when it is a topology study and the Simulation tab shows it. */
  study(): Study | null;
  /** One undo step on the open study. */
  change(label: string, fn: (st: Study) => void): void;
  running(on: boolean): void;
  progress(text: string, done: number): void;
  render(): void;
  legend(): void;
  /** What the result depends on: a result made for another key is out of date. */
  keyOf(st: Study): string;
  /** The open document's id: study ids repeat across documents ("s1" in every part), so results are kept by both. */
  docId(): string;
  /** A finished result, to be kept with the model. */
  kept?(st: Study, key: string, at: string, data: object): void;
  /** The shape went on or off the model (the part's planes are left off while it shows). */
  shapeShown?(on: boolean): void;
  /** A new part from the kept shape (triangles in part mm) with a static study to check it; false = none made. */
  makePart?(tris: Float32Array, st: Study): Promise<boolean>;
  /** The same for milling: a new part with the pockets cut through it. */
  makeMilled?(mill: MillResult | MillResult[], st: Study): Promise<boolean>;
  /** Round holes nothing in the study keeps yet: how many, and their faces. */
  holes?(st: Study): { n: number; faces: FaceRef[] };
  /** What the study still lacks before it can be solved, in the order to add it; each a short phrase such as "a support". */
  needs?(st: Study): string[];
  /** The name a new Keep solid item gets. */
  keepName?(st: Study): string;
}

interface Kept {
  key: string;
  out: TopoOutcome;
  ms: number;
  /** Volume of the part, mm³, and its density, g/cm³ (null = no material density). */
  partVol: number;
  density: number | null;
  /** When it was solved (ISO time). */
  at?: string;
  /** Read from a file: the fingerprint of the state it was solved for, `key` being "" until it is known to fit. */
  hash?: string; tried?: string;
  data?: object;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (v: number, digits = 3) => String(Number(v.toPrecision(digits)));
const pct = (v: number) => `${Math.round(v * 100)} %`;
const LEVELS: TopoLevel[] = ["coarse", "medium", "fine"];
export const ISO_MIN = 0.2, ISO_MAX = 0.8, ISO_DEFAULT = 0.5;
/** Cells the kept shape grows by before it becomes a part: the part's own faces then cut it back exactly. */
export const PART_GROW = 2;
const SHAPE_COLOR = 0x5b8def;

/** Mass in kg of a volume in mm³ at a density in g/cm³. */
const kg = (v: number, rho: number) => v * rho * 1e-6;
const mass = (m: number) => (m >= 1 ? `${num(m, 3)} kg` : `${num(m * 1000, 3)} g`);

export class TopoView {
  private client = new TopoClient();
  private results = new Map<string, Kept>();
  /** The study being solved and the shape so far (drawn while it runs). */
  private solving: string | null = null;
  /** A part is being made from the result. */
  private making = false;
  private live: TopoShape | null = null;
  private step = 0;
  private bad = new Map<string, { text: string; msg: string }>();
  /** Shown on the model: the result's shape, at this threshold. */
  private shown = true;
  private iso = ISO_DEFAULT;
  private mesh: THREE.Mesh | null = null;
  private ghosts: { m: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
  private drawnFor = "";
  private shapeVol = 0;
  /** Share of the part inside the shown surface (the surface itself stands half a cell out of the part). */
  private shapeShare = 0;
  private solves = 0;

  constructor(private host: TopoHost) {}

  get busy() { return !!this.solving; }
  get isShown() { return this.shown; }

  /** The kept result of a study, fresh or not. */
  /** A study's place in `results` and `solving`: the document and the study. */
  private sid(st: Study) { return `${this.host.docId()}|${st.id}`; }
  private kept(st: Study): Kept | null { return this.results.get(this.sid(st)) ?? null; }
  private fresh(st: Study): Kept | null { const k = this.kept(st); return k && this.isFresh(k, st) ? k : null; }
  private isFresh(k: Kept, st: Study): boolean {
    const now = this.host.keyOf(st);
    if (k.key) return k.key === now;
    if (k.tried === now) return false;
    if (keyHash(now) === k.hash) { k.key = now; return true; }
    k.tried = now;
    return false;
  }

  // ---------- results kept with the model (sim/resultsFile.ts) ----------

  savedOf(docId: string, id: string): { key: string; at: string; data: object } | null { const k = this.results.get(`${docId}|${id}`); return k?.data ? { key: k.hash!, at: k.at!, data: k.data } : null; }
  take(docId: string, id: string, key: string, at: string, data: unknown): boolean {
    const k = (data as { topo?: Pick<Kept, "out" | "ms" | "partVol" | "density"> } | null)?.topo;
    if (!k?.out?.grid || !k.out.x) return false;
    this.results.set(`${docId}|${id}`, { key: "", hash: key, out: k.out, ms: k.ms, partVol: k.partVol, density: k.density, at, data: data as object });
    if (docId === this.host.docId()) { this.fitIso(k.out); this.sync(); }
    return true;
  }
  copyResults(from: string, to: string) { const d = this.host.docId(), k = this.results.get(`${d}|${from}`); if (k) this.results.set(`${d}|${to}`, { ...k }); }
  forget(id: string) { this.results.delete(`${this.host.docId()}|${id}`); this.sync(); }
  storedIds(docId: string): string[] { return [...this.results.keys()].filter(k => k.startsWith(`${docId}|`)).map(k => k.slice(docId.length + 1)); }
  /** Shows a result at the threshold that holds its kept volume. */
  private fitIso(o: TopoShape) { this.shown = true; this.iso = matchIso(o.grid, o.x, o.kind, ISO_MIN, ISO_MAX); this.drawnFor = ""; }

  /** The Lighten section (target, grid) and the Results section, under the shared Material, Supports and Loads. */
  treeHtml(st: Study): string {
    const tp = topoOf(st), dis = this.solving ? " disabled" : "";
    const bt = this.bad.get("topotarget");
    const target = `<label class="pm-field"><span>${esc(t("Keep"))}</span><span class="sim-unit"><input type="text" inputmode="decimal" data-k="topotarget" value="${esc(bt?.text ?? String(Math.round(tp.target * 100)))}" aria-label="${esc(t("Share of the volume to keep, %"))}"${bt ? ` aria-invalid="true" aria-describedby="topo-bad"` : ""}${dis} /><i>%</i></span></label>`
      + (bt ? `<p class="sim-fbad" id="topo-bad" data-v="topobad">${esc(bt.msg)}</p>` : "")
      + `<p class="sim-help muted">${esc(t("Of the part's volume. Less is lighter, but less stiff."))}</p>`;
    const level = `<label class="pm-field"><span>${esc(t("Grid"))}</span><select data-k="topolevel"${dis}>${LEVELS.map(l => `<option value="${l}"${l === tp.level ? " selected" : ""}>${esc(t(LEVEL_LABEL[l]))}</option>`).join("")}</select></label>`
      + `<p class="sim-help muted" data-v="topocells">${esc(t("About {n} cells", { n: LEVEL_CELLS[tp.level].toLocaleString() }))}</p>`;
    const bd = this.bad.get("topodia"), ml = tp.mill;
    const opt = (v: string, label: string, on: boolean) => `<option value="${v}"${on ? " selected" : ""}>${esc(label)}</option>`;
    let make = `<label class="pm-field"><span>${esc(t("Made by"))}</span><select data-k="topomake"${dis}>${opt("print", t("3D printing"), !ml)}${opt("mill", t("Milling"), !!ml)}</select></label>`;
    const axes = ml ? millAxes(ml) : [], ab = this.bad.get("topoax");
    if (ml) make += `<fieldset class="sim-axes" data-k="topoaxis"${ab ? ` aria-describedby="topo-ax-bad"` : ""}><legend>${esc(t("Tool along"))}</legend>${["X", "Y", "Z"].map((a, i) => `<label><input type="checkbox" data-k="topoax" data-i="${i}"${axes.includes(i as 0 | 1 | 2) ? " checked" : ""}${dis} /> ${a}</label>`).join("")}</fieldset>`
      + (ab ? `<p class="sim-fbad" id="topo-ax-bad" data-v="topoaxbad">${esc(ab.msg)}</p>` : "")
      + `<label class="pm-field"><span>${esc(t("Cutter"))}</span><span class="sim-unit"><input type="text" inputmode="decimal" data-k="topodia" value="${esc(bd?.text ?? String(ml.dia))}" aria-label="${esc(t("Cutter diameter, mm"))}"${bd ? ` aria-invalid="true" aria-describedby="topo-dia-bad"` : ""}${dis} /><i>${esc(t("mm"))}</i></span></label>`
      + (bd ? `<p class="sim-fbad" id="topo-dia-bad" data-v="topodiabad">${esc(bd.msg)}</p>` : "")
      + `<p class="sim-help muted" data-v="topomillhelp">${esc(axes.length > 1 ? t("Pockets go straight through along each ticked axis, one sketch per axis. Material stays only where no cutter takes it.") : t("Pockets go straight through along this axis. Their inside corners get the cutter's radius. Tick more axes for a part cut from several sides."))}</p>`;
    const loose = this.host.holes?.(st).n ?? 0;
    return `<div class="sim-sec sim-topo"><h4>${esc(t("Lighten"))}</h4>${target}${level}${make}`
      + (loose ? `<p class="sim-note" data-v="topoholes">${esc(t("Round holes left free to change: {n}", { n: loose }))} <button class="btn small" data-a="topokeepholes"${dis}>${esc(t("Keep them all"))}</button></p>` : "")
      + `</div>`
      + this.resultsHtml(st);
  }

  private resultsHtml(st: Study): string {
    const head = `<div class="sim-sec sim-topores"><h4>${esc(t("Results"))}</h4>`;
    if (this.solving === this.sid(st)) {
      return head + `<p class="sim-run"><i class="spin" aria-hidden="true"></i><span class="sim-run-t" role="status">${esc(this.progressText())}</span> <button class="btn small" data-a="stop">${esc(t("Stop"))}</button></p></div>`;
    }
    const go = (label: string, primary: boolean) => `<button class="btn small${primary ? " primary" : ""}" data-a="toposolve"${this.solving ? " disabled" : ""}>${esc(t(label))}</button>`;
    const k = this.kept(st);
    if (!k) {
      const needs = this.host.needs?.(st) ?? [];
      if (needs.length) return head + `<p class="sim-note muted" data-v="toponone">${esc(t("Not solved yet."))}</p>`
        + `<p class="sim-note" data-v="toponeeds">${esc(t("Before solving, add: {list}.", { list: needs.join(", ") }))}</p>`
        + `<button class="btn small" data-a="toposolve" disabled title="${esc(t("Before solving, add: {list}.", { list: needs.join(", ") }))}">${esc(t("Solve"))}</button></div>`;
      return head + `<p class="sim-note muted" data-v="toponone">${esc(t("Not solved yet."))}</p>${go("Solve", true)}</div>`;
    }
    const stale = !this.isFresh(k, st), o = k.out;
    let html = head;
    if (stale) html += `<p class="sim-prob" data-v="topostale">${esc(t("Out of date: the model or the study changed."))}</p>`;
    if (!o.converged) html += `<p class="sim-note sim-warn" data-v="topoopen">${esc(t("Stopped after {n} steps before the shape settled: take it as rough.", { n: o.steps.length }))}</p>`;
    const dd = (key: string, label: string, v: string, title = "") => `<dt>${esc(label)}</dt><dd data-v="${key}"${title ? ` title="${esc(title)}"` : ""}>${esc(v)}</dd>`;
    const before = k.density != null ? kg(k.partVol, k.density) : null;
    html += `<dl class="sim-kv${stale ? " stale" : ""}">`
      + dd("topokept", t("Volume kept"), pct(o.vol), t("Share of the part's volume the result keeps"))
      + (before != null ? dd("topomass", t("Mass"), t("{a} → {b}", { a: mass(before), b: mass(before * o.vol) })) : "")
      + dd("topostiff", t("Stiffness"), t("{p} of the whole part", { p: pct(o.cFull / o.c) }), t("For these loads: how little the result gives under them, against the part as it is"))
      + dd("toposteps", t("Steps"), String(o.steps.length))
      + `</dl>`;
    html += `<p class="sim-note muted" data-v="topogrid">${esc(t("{n} cells of {h} mm, {s} s", { n: o.live.toLocaleString(), h: num(o.grid.h, 3), s: num(k.ms / 1000, 3) }))}</p>`;
    const mill = topoOf(st).mill;
    html += `<p class="sim-note muted" data-v="topoadvice">${esc(mill
      ? t("Opens a new document with the pockets cut through and a static study to check it. They are one sketch, so they can be edited.")
      : t("Opens this shape in a new document with a static study to check it. Its surface is faceted, so model the finished design over it."))}</p>`;
    const partWhy = !this.host.makePart || (mill && !this.host.makeMilled) ? t("Only a part can be made from a part's study.") : stale ? t("Solve again first: the result is out of date.") : this.making ? t("A part is being made.") : "";
    const part = `<button class="btn small${stale ? "" : " primary"}" data-a="topopart"${partWhy || this.solving ? ` disabled title="${esc(partWhy)}"` : ""}>${esc(t(this.making ? "Making the part…" : "Make a part"))}</button>`;
    if (stale) html += `<p class="sim-note muted" data-v="topopartwhy">${esc(t("Make a part is off until the study is solved again."))}</p>`;
    html += `<p class="sim-acts">${part} <button class="btn small" data-a="toposhow" aria-pressed="${this.shown}">${esc(t(this.shown ? "Hide the shape" : "Show the shape"))}</button> ${go("Solve again", stale)}</p>`;
    return html + `</div>`;
  }

  private progressText(): string {
    return this.step ? t("Step {n}", { n: this.step }) : t("Reading the geometry…");
  }

  /** A field of the Lighten section changed; true when it was one of them. */
  treeChange(el: HTMLInputElement | HTMLSelectElement): boolean {
    const st = this.host.study();
    if (!st) return false;
    const k = el.dataset.k;
    if (k === "topotarget") {
      const v = parseTarget(el.value);
      if (v == null) {
        this.bad.set(k, { text: el.value, msg: t("Type a share from {a} to {b} %.", { a: TARGET_MIN * 100, b: TARGET_MAX * 100 }) });
        this.host.render(); this.refocus(k);
        return true;
      }
      this.bad.delete(k);
      if (v !== topoOf(st).target) this.host.change(t("Share to keep"), s => { s.topo = { ...topoOf(s), target: v }; });
      else this.host.render();
      this.refocus(k);
      return true;
    }
    if (k === "topomake") {
      const on = el.value === "mill";
      if (on !== !!topoOf(st).mill) {
        const along = this.thinAxis();
        this.bad.delete("topodia");
        this.host.change(t(on ? "Made by milling" : "Made by 3D printing"), s => {
          const { mill: _, ...rest } = topoOf(s);
          s.topo = on ? { ...rest, mill: { along, dia: DEFAULT_DIA } } : rest;
        });
      }
      this.refocus(k);
      return true;
    }
    if (k === "topoax") {
      const i = Number(el.dataset.i) as 0 | 1 | 2, m = topoOf(st).mill;
      if (!m) return true;
      const now = new Set(millAxes(m));
      if ((el as HTMLInputElement).checked) now.add(i); else now.delete(i);
      if (!now.size) this.bad.set(k, { text: "", msg: t("The cutter needs at least one direction.") });
      else {
        this.bad.delete(k);
        const list = [...now].sort() as (0 | 1 | 2)[];
        this.host.change(t("Tool direction"), s => {
          const { axes: _, ...rest } = m;
          s.topo = { ...topoOf(s), mill: { ...rest, along: list[0], ...(list.length > 1 ? { axes: list } : {}) } };
        });
      }
      this.host.render();
      queueMicrotask(() => document.querySelector<HTMLElement>(`#sim-tree [data-k="topoax"][data-i="${i}"]`)?.focus());
      return true;
    }
    if (k === "topodia") {
      const v = parseDia(el.value), m = topoOf(st).mill;
      if (!m) return true;
      if (v == null) {
        this.bad.set(k, { text: el.value, msg: t("Type a diameter from {a} to {b} mm.", { a: DIA_MIN, b: DIA_MAX }) });
        this.host.render(); this.refocus(k);
        return true;
      }
      this.bad.delete(k);
      if (v !== m.dia) this.host.change(t("Cutter diameter"), s => { s.topo = { ...topoOf(s), mill: { ...m, dia: v } }; });
      else this.host.render();
      this.refocus(k);
      return true;
    }
    if (k === "topolevel") {
      const v = el.value as TopoLevel;
      if (LEVELS.includes(v)) this.host.change(t("Grid"), s => { s.topo = { ...topoOf(s), level: v }; });
      this.refocus(k);
      return true;
    }
    return false;
  }

  /** The axis the part is thinnest along: the usual way to lay a plate on the machine's table. */
  private thinAxis(): 0 | 1 | 2 {
    const g = this.host.model()?.geometry;
    if (!g) return 2;
    g.computeBoundingBox();
    const s = g.boundingBox!.getSize(new THREE.Vector3()).toArray();
    return s[0] < s[1] && s[0] < s[2] ? 0 : s[1] < s[2] ? 1 : 2;
  }

  private refocus(k: string) {
    queueMicrotask(() => document.querySelector<HTMLElement>(`#sim-tree [data-k="${k}"]`)?.focus());
  }

  /** A button of the Results section; true when it was one of them. */
  treeClick(a: string | undefined): boolean {
    if (a === "toposhow") { this.shown = !this.shown; this.sync(); this.host.render(); this.host.legend(); return true; }
    if (a === "topopart") { void this.makePart(); return true; }
    if (a === "topokeepholes") {
      const st = this.host.study(), got = st ? this.host.holes?.(st) : null;
      if (!st || !got?.n || this.solving) return true;
      const name = this.host.keepName?.(st) ?? "Keep solid";
      this.host.change("Keep all holes", s => { (s.refine ??= []).push({ id: nextId(s, "r"), name, type: "keep", faces: got.faces, level: 1 }); });
      this.host.render();
      return true;
    }
    return false;
  }

  /**
   * TO2 (FR-TOP-008): the kept shape at the shown threshold, grown two cells so the part's own faces cut it back
   * (the common keeps them exact), handed to the host to make the new part.
   */
  private async makePart() {
    const st = this.host.study(), k = st ? this.kept(st) : null;
    if (!st || !k || this.making || !this.host.makePart || !this.isFresh(k, st)) return;
    this.making = true; this.host.render();
    try {
      const m = topoOf(st).mill;
      if (m && this.host.makeMilled) {
        const ax = millAxes(m), f = k.out.fields;
        // several axes: each axis' own field gives that axis' pockets (its share is the field's own)
        const mills = ax.length > 1 && f && f.length === ax.length
          ? ax.map((along, q) => millPockets(k.out.grid, f[q], k.out.kind, { along, radius: m.dia / 2 }))
          : millPockets(k.out.grid, k.out.x, k.out.kind, { along: m.along, radius: m.dia / 2, target: topoOf(st).target });
        if (Array.isArray(mills)) {
          // what all the pockets together leave, for the message after the part is made
          const share = millShare(k.out.grid, k.out.kind, mills);
          for (const x of mills) { x.share = share; x.target = topoOf(st).target; }
        }
        await this.host.makeMilled(mills, st);
        return;
      }
      const tris = largestPiece(isoSurface(k.out.grid, k.out.x, k.out.kind, this.iso, PART_GROW));
      await this.host.makePart(tris, st);
    } finally { this.making = false; this.host.render(); }
  }

  /** Runs the optimiser on an input made by `topoInput`. Throws the error codes for the caller to show. */
  async solve(st: Study, input: TopoInput, density: number | null): Promise<void> {
    const key = this.host.keyOf(st), t0 = performance.now();
    this.solving = this.sid(st); this.live = null; this.step = 0; this.solves++;
    this.host.running(true);
    this.host.progress(this.progressText(), 0);
    try {
      const r = await this.client.run(input, (s, shape) => {
        this.step = s.it;
        if (shape) { this.live = shape; this.sync(); }
        this.host.progress(t("Step {n} · {v} kept · change {c}", { n: s.it, v: pct(s.vol), c: num(s.change, 2) }), Math.min(0.95, s.it / TOPO_MAX_IT));
        const el = document.querySelector("#sim-tree .sim-topores .sim-run-t");
        if (el) el.textContent = this.progressText();
      });
      if ("problems" in r) {
        const p = r.problems[0];
        throw Object.assign(new Error(p.id ? `${p.code}: ${p.id}` : p.code), { problems: r.problems });
      }
      const kept = { out: r.outcome, ms: performance.now() - t0, partVol: meshVolume(f32(input.tris)), density }, at = new Date().toISOString(), data = { topo: kept };
      this.results.set(this.sid(st), { key, hash: keyHash(key), at, data, ...kept });
      this.fitIso(r.outcome);
      this.host.kept?.(st, key, at, data);
    } finally {
      this.solving = null; this.live = null; this.step = 0;
      this.host.running(false);
      this.sync(); this.host.legend();
    }
  }

  cancel(): boolean {
    if (!this.solving) return false;
    this.client.cancel();
    return true;
  }

  /** The shape on the model: the live one while solving, else the open study's result when shown. */
  sync() {
    const st = this.host.study(), model = this.host.model();
    const k = st ? this.kept(st) : null;
    const shape: TopoShape | null = this.solving && st && this.sid(st) === this.solving ? this.live : k && this.shown ? k.out : null;
    if (!shape || !model) { this.clear(); return; }
    const id = `${this.solves}|${this.sid(st!)}|${shape === this.live ? "live" : "done"}|${this.iso}|${shape.x.length}|${shape === this.live ? this.step : k!.ms}`;
    if (id === this.drawnFor && this.mesh?.parent === model.frame) return;
    const had = !!this.mesh;
    this.clear(true);
    const tris = isoSurface(shape.grid, shape.x, shape.kind, this.iso);
    this.shapeVol = meshVolume(tris);
    this.shapeShare = shareAt(shape.grid, shape.kind, nodeField(shape.grid, shape.x, shape.kind), this.iso);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(tris, 3));
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ color: SHAPE_COLOR, side: THREE.DoubleSide, metalness: 0.1, roughness: 0.6, clippingPlanes: this.host.viewer.clipPlanes });
    const m = new THREE.Mesh(g, mat);
    m.userData.topo = true;
    m.renderOrder = 2;
    model.frame.add(m);
    this.mesh = m;
    const ghost = new THREE.MeshBasicMaterial({ color: 0x8a8f98, transparent: true, opacity: 0.15, depthWrite: false, side: THREE.DoubleSide, clippingPlanes: this.host.viewer.clipPlanes });
    for (const pm of model.meshes) { this.ghosts.push({ m: pm, mat: pm.material }); pm.material = ghost; }
    this.drawnFor = id;
    this.host.viewer.render();
    if (!had) this.host.shapeShown?.(true);
  }

  /** Takes the shape off the model and gives the part its own look back. */
  clear(quiet = false) {
    const had = !!this.mesh;
    if (this.mesh) { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh = null; }
    if (this.ghosts.length) {
      const used = new Set<THREE.Material>();
      for (const g of this.ghosts) { used.add(g.m.material as THREE.Material); g.m.material = g.mat; }
      for (const u of used) u.dispose();
      this.ghosts = [];
    }
    this.drawnFor = "";
    if (had && !quiet) this.host.shapeShown?.(false);
  }

  /** A shape is on the model. */
  get drawn() { return !!this.mesh; }

  /** The legend: the threshold the shape is drawn at and the volume it holds. Null when no shape is shown. */
  legendHtml(): string | null {
    const st = this.host.study(), k = st ? this.kept(st) : null;
    if (!k || !this.shown || this.solving) return null;
    const share = this.shapeShare;
    return `<div class="ana-head"><strong>${esc(t("Topology result"))}</strong><button class="sim-ib" data-a="topoclose" title="${esc(t("Hide the shape"))}" aria-label="${esc(t("Hide the shape"))}">×</button></div>`
      + `<label class="ana-row"><span>${esc(t("Threshold"))}</span><input type="range" data-k="topoiso" min="${ISO_MIN}" max="${ISO_MAX}" step="0.01" value="${this.iso}" aria-valuetext="${num(this.iso, 2)}" /><output data-v="topoiso">${num(this.iso, 2)}</output></label>`
      + `<p class="ana-note" data-v="toposhown">${esc(t("Shown: {p} of the volume", { p: pct(share) }))}</p>`
      + `<p class="ana-note muted">${esc(t("Higher keeps only the surest material."))}</p>`;
  }

  /** The threshold slider: moved live (`input`) or let go (`change`). True when it was this legend's. */
  legendChange(el: HTMLInputElement): boolean {
    if (el.dataset.k !== "topoiso") return false;
    const v = Math.min(ISO_MAX, Math.max(ISO_MIN, Number(el.value)));
    if (!isFinite(v)) return true;
    this.iso = Math.round(v * 100) / 100;
    this.sync();
    const out = el.parentElement?.querySelector("[data-v=topoiso]");
    if (out) out.textContent = num(this.iso, 2);
    const st = this.host.study(), k = st ? this.kept(st) : null, shown = document.querySelector("#sim-legend [data-v=toposhown]");
    if (k && shown) shown.textContent = t("Shown: {p} of the volume", { p: pct(this.shapeShare) });
    el.setAttribute("aria-valuetext", num(this.iso, 2));
    return true;
  }

  legendClick(a: string | undefined): boolean {
    if (a === "topoclose") { this.shown = false; this.sync(); this.host.render(); this.host.legend(); return true; }
    return false;
  }

  /** For the tests (`__sv.sim.state().topo`). */
  state() {
    const st = this.host.study(), k = st ? this.kept(st) : null;
    return {
      solving: this.solving, step: this.step, shown: this.shown, iso: this.iso, drawn: !!this.mesh, shapeVol: this.shapeVol, shapeShare: this.shapeShare, solves: this.solves,
      result: k ? { stale: !st || !this.isFresh(k, st), vol: k.out.vol, c: k.out.c, cFull: k.out.cFull, steps: k.out.steps.length, converged: k.out.converged, live: k.out.live, kept: k.out.kept, h: k.out.grid.h, partVol: k.partVol, density: k.density, ms: k.ms } : null,
    };
  }

  /** Was the stop this view's own error? */
  static stopped(msg: string) { return msg === TOPO_STOPPED; }

  freshOf(st: Study) { return this.fresh(st); }
  noteToast(msg: string) { toast(msg, "warn"); }
}

function f32(a: Float64Array): Float32Array { return Float32Array.from(a); }
