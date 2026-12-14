// The Assistant page's "Lighten my part" section (docs/FRS-ai.md AI13, FR-AI-110..113): finds pockets or windows
// in a flat plate of the open part where its solved static study says the stress is low, cuts them as a result under
// review (one undo step on Keep), and after the study is solved again shows the safety factor and mass before and
// after. Works without a key: the cut is a fixed macro.
import { t } from "../i18n";
import { castOf } from "./dfmCast";
import type { DfmFacts } from "./dfmPanel";
import { DEFAULT_SETTINGS, findPlates, lightenScript, planLighten, SHARE_STEP, type LightenInput, type LightenPlan, type LightenSettings, type LightenStyle, type Plate } from "./lighten";

/** What the open study gives (sim ui `aiStress`). */
export interface LightenStress { why: string; key?: string; pos?: ArrayLike<number>; vm?: ArrayLike<number>; sy?: number; density?: number; sf?: number | null; busy?: string[] }

export interface LightenHost {
  facts(): DfmFacts | null;
  stress(): LightenStress;
  /** Why nothing can be lightened now ("" = a part is shown). */
  why(): string;
  /** Why the pockets cannot be cut now ("" = they can). */
  applyWhy(): string;
  /** Cuts them as a result under review; false when nothing was made. */
  apply(script: string, label: string): Promise<boolean>;
  /** Opens the study on the Simulation tab and solves it. */
  solve(): void;
  /** Picks these faces in the view. */
  locate(faces: number[]): void;
}

const STORE = "mc:aiLight";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const num = (s: string) => Number(s.trim().replace(",", "."));
const r1 = (x: number) => (Math.round(x * 10) / 10).toString();
const r2 = (x: number) => (Math.round(x * 100) / 100).toString();

interface Saved { open: boolean; target: number; style: LightenStyle; rib: string; floor: string }
function load(): Saved {
  const d: Saved = { open: false, target: DEFAULT_SETTINGS.target, style: "pocket", rib: "", floor: "" };
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Saved>;
    return {
      open: !!s.open,
      target: typeof s.target === "number" && s.target >= 1 && s.target <= 20 ? s.target : d.target,
      style: s.style === "window" ? "window" : "pocket",
      rib: typeof s.rib === "string" ? s.rib : "", floor: typeof s.floor === "string" ? s.floor : "",
    };
  } catch { return d; }
}

/** Why a typed value is refused ("" = taken). */
export function lightenFieldProblem(k: "target" | "rib" | "floor", text: string): string {
  const s = text.trim();
  if (!s && k !== "target") return "";
  const v = num(s);
  if (!Number.isFinite(v)) return "Type a number";
  if (k === "target") return v < 1 ? "Type 1 or more" : v > 20 ? "Type 20 or less" : "";
  if (k === "rib") return v < 1 ? "Type 1 mm or more, or leave it empty" : "";
  return v < 0.2 ? "Type 0.2 mm or more, or leave it empty" : "";
}

interface Found { plan: LightenPlan; key: string; token: object; share: number; face: string | null; sig: string }
interface Applied { fromKey: string; sf: number | null; volume: number; density: number; target: number }

export class LightenSection {
  private s = load();
  private bad: Record<string, { text: string; msg: string }> = {};
  private found: Found | null = null;
  private share = DEFAULT_SETTINGS.share;
  /** Face asked for (null = the largest free plate face). */
  private face: string | null = null;
  private plates: Plate[] = [];
  private applied: Applied | null = null;
  private working = false;

  constructor(private host: LightenHost) {}

  private save() { try { localStorage.setItem(STORE, JSON.stringify(this.s)); } catch { /* full */ } }

  settings(): LightenSettings {
    const rib = this.s.rib.trim() ? num(this.s.rib) : null, floor = this.s.floor.trim() ? num(this.s.floor) : null;
    return { target: this.s.target, style: this.s.style, rib, floor, face: this.face, share: this.share };
  }
  private setSig() { return JSON.stringify([this.s.target, this.s.style, this.s.rib, this.s.floor, this.face, this.share]); }

  /** The found plan, when it still fits the part, the study and the settings shown. */
  private fresh(): Found | null {
    const f = this.found, st = this.host.stress(), facts = this.host.facts();
    if (!f || st.why || st.key !== f.key || !facts || facts.token !== f.token || f.sig !== this.setSig()) return null;
    return f;
  }

  /** What the section shows, for tests. */
  state() {
    const f = this.found, st = this.host.stress();
    return {
      open: this.s.open, settings: this.settings(), why: this.host.why() || st.why, plates: this.plates.map(p => p.face),
      plan: f ? { ...f.plan, plates: f.plan.plates.length, plate: f.plan.plate?.face ?? null } : null,
      fresh: !!this.fresh(), applied: this.applied, compare: this.compare(), script: f && !f.plan.why ? lightenScript(f.plan, this.s.style) : "",
    };
  }
  /** What a rebuild or a solve can change: redraw the section when this differs. */
  sig() {
    const st = this.host.stress(), facts = this.host.facts();
    return `${this.host.why()}|${st.why}|${st.key ?? ""}|${facts ? facts.data.volume : ""}|${this.host.applyWhy()}`;
  }

  /** Before and after, once the study was solved again after the pockets were kept. */
  compare(): { sfBefore: number | null; sfNow: number | null; grams: number; below: boolean } | null {
    const a = this.applied, st = this.host.stress(), facts = this.host.facts();
    if (!a || st.why || !st.key || st.key === a.fromKey || !facts) return null;
    const grams = Math.max(0, (a.volume - facts.data.volume) * a.density / 1000);
    const sf = st.sf ?? null;
    return { sfBefore: a.sf, sfNow: sf, grams, below: sf != null && sf < a.target };
  }

  private field(key: "target" | "rib" | "floor", label: string, value: string, unit: string, ph = "") {
    const b = this.bad[key], id = `ai-lightbad-${key}`;
    return `<label class="ai-dfmlim"><span>${label}</span><span class="ai-dfmin"><input type="text" inputmode="decimal" data-light="${key}" value="${esc(b ? b.text : value)}"${ph ? ` placeholder="${esc(ph)}"` : ""} aria-invalid="${b ? "true" : "false"}" aria-describedby="${id}" spellcheck="false" />${unit ? `<span class="muted">${esc(unit)}</span>` : ""}</span><span class="ai-pbad" id="${id}" data-v="lightbad">${b ? esc(b.msg) : ""}</span></label>`;
  }

  html(): string {
    const why = this.host.why(), st = why ? null : this.host.stress();
    const f = this.fresh(), cmp = this.compare();
    const head = f && !f.plan.why ? ` <span class="ai-dfmn muted" data-v="lighthead">${esc(t("{n} g lighter", { n: r1(f.plan.grams) }))}</span>` : "";
    let body: string;
    if (why) body = `<p class="muted" data-v="lightwhy" role="status">${esc(t(why))}</p>`;
    else if (st!.why) {
      const solve = /solve it|Solve the static/.test(st!.why);
      body = `<p class="muted" data-v="lightwhy" role="status">${esc(t(st!.why))}</p>${solve ? `<div class="row"><button class="btn small" data-light="solve">${t("Solve the study")}</button></div>` : ""}${this.compareHtml(cmp)}`;
    } else body = this.formHtml(st!) + this.resultHtml(f) + this.compareHtml(cmp);
    return `<details class="ai-light"${this.s.open ? " open" : ""}><summary>${t("Lighten my part")}${head}</summary>
<div class="ai-dfmbody">
  <p class="muted ai-dfmhelp">${t("Cuts pockets in a flat plate where the solved static study says the stress is low. No key needed")}</p>
  ${body}
</div></details>`;
  }

  private formHtml(st: LightenStress) {
    const plateOpts = this.plates.map(p => `<option value="${esc(p.face)}"${this.face === p.face ? " selected" : ""}${p.busy ? " disabled" : ""}>${esc(t("Face {name}, {t} mm plate", { name: p.face, t: r1(p.t) }))}${p.busy ? esc(` (${t("holds a support or a load")})`) : ""}</option>`).join("");
    const sfNow = st.sf != null ? `<p class="muted" data-v="lightsf">${esc(t("The study's safety factor now: {sf}", { sf: r2(st.sf) }))}</p>` : "";
    return `${sfNow}
  ${this.field("target", t("Safety factor to keep"), String(this.s.target), "")}
  <label class="ai-dfmlim"><span>${t("Cut")}</span><span class="ai-dfmin"><select data-light="style"><option value="pocket"${this.s.style === "pocket" ? " selected" : ""}>${t("Pockets with a floor")}</option><option value="window"${this.s.style === "window" ? " selected" : ""}>${t("Windows through the plate")}</option></select></span></label>
  ${this.field("rib", t("Rib width"), this.s.rib, "mm", t("Automatic"))}
  ${this.s.style === "pocket" ? this.field("floor", t("Floor"), this.s.floor, "mm", t("Automatic")) : ""}
  ${this.plates.length ? `<label class="ai-dfmlim"><span>${t("Face")}</span><span class="ai-dfmin"><select data-light="face"><option value="">${t("Largest free plate face")}</option>${plateOpts}</select></span></label>` : ""}
  <div class="row"><button class="btn small" data-light="find"${this.working ? " disabled" : ""}>${this.found ? t("Find again") : t("Find where to cut")}</button></div>`;
  }

  private resultHtml(f: Found | null) {
    if (!f) return this.found ? `<p class="muted" data-v="lightstale" role="status">${t("The part, the study or the settings changed: find again")}</p>` : "";
    const p = f.plan;
    if (p.why) return `<p class="ai-warn" data-v="lightnone" role="status">${esc(t(p.why, p.params))}</p>${p.plate ? `<div class="row"><button class="btn small" data-light="show">${t("Show the face")}</button></div>` : ""}`;
    const applyWhy = this.host.applyWhy();
    const what = this.s.style === "pocket"
      ? t("{n} pocket {depth} mm deep|{n} pockets {depth} mm deep", { n: p.pockets.length, depth: r1(p.depth) })
      : t("{n} window|{n} windows", { n: p.pockets.length });
    return `<div class="ai-lightres" role="status" data-v="lightplan">
  <p><strong>${esc(what)}</strong> ${esc(t("on face {name}", { name: p.plate!.face }))}</p>
  <ul class="ai-lightfacts">
    <li data-v="lightgrams">${esc(p.grams > 0 ? t("About {g} g lighter ({v} cm³ taken away)", { g: r1(p.grams), v: r2(p.removed / 1000) }) : t("{v} cm³ taken away", { v: r2(p.removed / 1000) }))}</li>
    <li data-v="lightribs">${esc(this.s.style === "pocket" ? t("Ribs {rib} mm wide, a {floor} mm floor left under each pocket", { rib: r1(p.rib), floor: r1(p.floor) }) : t("Ribs {rib} mm wide between the windows", { rib: r1(p.rib) }))}</li>
    <li data-v="lightlimit">${esc(t("Cut only where the stress stays under {limit} MPa ({share} % of the {allowed} MPa a safety factor of {sf} allows)", { limit: r1(p.limit), share: Math.round(f.share * 100), allowed: r1(p.allowed), sf: this.s.target }))}</li>
  </ul>
  <div class="row"><button class="btn small primary" data-light="apply"${applyWhy ? ` disabled title="${esc(t(applyWhy))}" aria-description="${esc(t(applyWhy))}"` : ""}>${this.s.style === "pocket" ? t("Cut the pockets") : t("Cut the windows")}</button><button class="btn small" data-light="show">${t("Show the face")}</button><button class="btn small" data-light="smaller">${t("Find smaller pockets")}</button></div>
  <p class="muted" data-v="lightnext">${t("The cut comes as a result to review. Solve the study again after Keep to check it")}</p>
</div>`;
  }

  private compareHtml(c: ReturnType<LightenSection["compare"]>) {
    const a = this.applied;
    if (!a) return "";
    if (!c) {
      const st = this.host.stress();
      return st.why && /out of date/.test(st.why) ? `<p class="muted" data-v="lightcheck" role="status">${t("Solve the study again to check the part with the pockets")}</p>` : "";
    }
    const sf = (x: number | null) => (x == null ? "–" : r2(x));
    return `<div class="ai-lightcmp" role="status" data-v="lightcmp"><h4>${t("Checked after the cut")}</h4>
  <ul class="ai-lightfacts"><li data-v="lightsfcmp">${esc(t("Safety factor {before} → {now}", { before: sf(c.sfBefore), now: sf(c.sfNow) }))}</li>
  <li data-v="lightgcmp">${esc(t("{g} g lighter", { g: r1(c.grams) }))}</li></ul>
  ${c.below ? `<p class="ai-warn" data-v="lightbelow">${esc(t("Below the safety factor of {sf}: Ctrl+Z takes the pockets back, then find smaller ones", { sf: a.target }))}</p>` : `<p class="muted" data-v="lightok">${esc(t("Still at or above the safety factor of {sf}", { sf: a.target }))}</p>`}
</div>`;
  }

  /** Finds where to cut with the settings shown. */
  find(): LightenPlan | null {
    const facts = this.host.facts(), st = this.host.stress();
    if (!facts || st.why || !st.pos || !st.vm) return null;
    const d = facts.data;
    const size = Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]) || 1;
    const inp: LightenInput = {
      positions: d.positions, index: d.index ?? null, faces: d.faces as never, names: facts.names,
      cast: castOf(d), stress: { pos: st.pos, vm: st.vm }, sy: st.sy ?? 0, busy: st.busy ?? [], density: st.density ?? 0,
    };
    this.plates = findPlates(inp, size);
    const plan = planLighten(inp, this.settings(), size, this.plates);
    this.found = { plan, key: st.key!, token: facts.token, share: this.share, face: this.face, sig: this.setSig() };
    return plan;
  }

  private async apply() {
    const f = this.fresh(), facts = this.host.facts(), st = this.host.stress();
    if (!f || f.plan.why || !facts || this.host.applyWhy()) return;
    const label = this.s.style === "pocket" ? t("Lighten with pockets") : t("Lighten with windows");
    const before: Applied = { fromKey: st.key!, sf: st.sf ?? null, volume: facts.data.volume, density: st.density ?? 0, target: this.s.target };
    const ok = await this.host.apply(lightenScript(f.plan, this.s.style), label);
    if (ok) this.applied = before;
  }

  /** The result under review was discarded: nothing to compare. */
  resultGone() { this.applied = null; }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("button[data-light]");
    if (!b) return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.light;
    if (a === "find") { this.share = DEFAULT_SETTINGS.share; this.run("find"); }
    else if (a === "smaller") { this.share = (this.found?.share ?? this.share) * SHARE_STEP; this.run("smaller"); }
    else if (a === "apply") void this.apply();
    else if (a === "solve") this.host.solve();
    else if (a === "show") {
      const p = this.found?.plan.plate;
      if (p) this.host.locate([p.id]);
    }
    return true;
  }

  private run(focus: string) {
    this.working = true;
    try { this.find(); } finally { this.working = false; }
    this.redraw(this.found && !this.found.plan.why ? (focus === "smaller" ? "smaller" : "apply") : "find");
  }

  change(e: Event): boolean {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const k = el.dataset.light;
    if (!k || !el.closest(".ai-light")) return false;
    if (k === "style") { this.s.style = el.value === "window" ? "window" : "pocket"; this.save(); this.redraw("style"); return true; }
    if (k === "face") { this.face = el.value || null; this.redraw("face"); return true; }
    if (k !== "target" && k !== "rib" && k !== "floor") return false;
    const key = lightenFieldProblem(k, el.value);
    if (key) {
      this.bad[k] = { text: el.value, msg: t(key) };
      el.setAttribute("aria-invalid", "true");
      const m = document.getElementById(`ai-lightbad-${k}`);
      if (m) m.textContent = t(key);
      return true;
    }
    delete this.bad[k];
    if (k === "target") this.s.target = num(el.value);
    else this.s[k] = el.value.trim();
    this.save();
    this.redraw(k);
    return true;
  }

  /** Enter in a field takes its value and finds again. */
  key(e: KeyboardEvent): boolean {
    const el = e.target as HTMLInputElement;
    if (e.key !== "Enter" || el.tagName !== "INPUT" || !el.dataset.light || !el.closest(".ai-light")) return false;
    e.preventDefault();
    el.dispatchEvent(new Event("change", { bubbles: true }));
    if (!this.bad[el.dataset.light]) { this.share = DEFAULT_SETTINGS.share; this.run("find"); }
    return true;
  }

  toggle(open: boolean) { this.s.open = open; this.save(); }

  /** Called by the panel to redraw; `focus` names the control (data-light value) to give focus back to. */
  onRedraw: (focus: string) => void = () => {};
  private redraw(focus: string) { this.onRedraw(focus); }
}
