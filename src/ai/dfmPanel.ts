// The Assistant page's "Check manufacturability" section (docs/FRS-ai.md AI3, FR-AI-040/041): process, limits,
// direction, the findings grouped Critical / Warning / Advice, Locate and Fix with Assistant. Works without a key.
import { t } from "../i18n";
import type { PartData } from "../topology";
import { audit, findingText, FIX_HINT, PRESETS, PROCESSES, USES, type Finding, type Level, type Limits, type Process } from "./dfm";
import { castOf } from "./dfmCast";

type V3 = [number, number, number];
export interface DfmFacts { data: PartData; names: string[]; sheet: { T: number; bends: { id: string; r: number }[] } | null; token: object }
export interface DfmHost {
  facts(): DfmFacts | null;
  /** Why nothing can be checked now ("" = a part is shown). */
  why(): string;
  locate(faces: number[]): void;
  /** Puts a request in the composer with the finding's faces picked; "" when it did, else why not. */
  fix(text: string, faces: number[]): string;
  /** Why Fix cannot be used ("" = it can). */
  fixWhy(): string;
}

const STORE = "mc:aiDfm";
const DIRS: { id: string; v: V3 }[] = [
  { id: "+Z", v: [0, 0, 1] }, { id: "-Z", v: [0, 0, -1] }, { id: "+Y", v: [0, 1, 0] },
  { id: "-Y", v: [0, -1, 0] }, { id: "+X", v: [1, 0, 0] }, { id: "-X", v: [-1, 0, 0] },
];
const LIMIT_LABEL: Record<keyof Limits, string> = {
  wall: "Thinnest wall", overhang: "Steepest overhang from vertical", tool: "Tool radius", depth: "Deepest pocket, × its width", bend: "Smallest bend radius, × thickness",
};
const LIMIT_UNIT: Record<keyof Limits, string> = { wall: "mm", overhang: "°", tool: "mm", depth: "×", bend: "×" };
const LIMIT_MAX: Record<keyof Limits, number> = { wall: 100, overhang: 89, tool: 100, depth: 50, bend: 20 };
const LEVELS: { id: Level; label: string }[] = [{ id: "critical", label: "Critical" }, { id: "warning", label: "Warning" }, { id: "advice", label: "Advice" }];
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface Saved { open: boolean; process: Process; up: string; limits: Partial<Record<Process, Partial<Limits>>> }
function load(): Saved {
  const d: Saved = { open: false, process: "fdm", up: "+Z", limits: {} };
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Saved>;
    return { ...d, ...s, process: PROCESSES.some(p => p.id === s.process) ? s.process! : "fdm", up: DIRS.some(x => x.id === s.up) ? s.up! : "+Z" };
  } catch { return d; }
}

export class DfmSection {
  private s = load();
  private found: Finding[] | null = null;
  private token: object | null = null;
  private ranFor: Process = "fdm";
  /** Typed limit texts refused, by limit key. */
  private bad: Partial<Record<keyof Limits, { text: string; msg: string }>> = {};
  private sel = -1;

  constructor(private host: DfmHost) {}

  private save() { try { localStorage.setItem(STORE, JSON.stringify(this.s)); } catch { /* full */ } }
  limits(): Limits { return { ...PRESETS[this.s.process], ...this.s.limits[this.s.process] }; }
  /** Findings of the last check, for tests. */
  state() { return { open: this.s.open, process: this.s.process, up: this.s.up, limits: this.limits(), found: this.found, stale: this.stale() }; }
  /** What the section says that a rebuild can change: redraw it when this differs. */
  sig() { return `${this.stale()}|${this.host.why()}|${this.host.fixWhy()}`; }
  private stale() { return !!this.found && this.host.facts()?.token !== this.token; }

  html(): string {
    const p = this.s.process, L = this.limits(), why = this.host.why(), use = USES[p];
    const dirLabel = p === "cnc" ? t("Tool axis") : t("Build direction");
    const fields = use.map(k => {
      const b = this.bad[k];
      return `<label class="ai-dfmlim"><span>${t(LIMIT_LABEL[k])}</span><span class="ai-dfmin"><input type="text" inputmode="decimal" data-dfm-lim="${k}" value="${esc(b ? b.text : String(L[k]))}" aria-invalid="${b ? "true" : "false"}" aria-describedby="ai-dfmbad-${k}" spellcheck="false" /><span class="muted">${LIMIT_UNIT[k]}</span></span><span class="ai-pbad" id="ai-dfmbad-${k}" data-v="dfmbad">${b ? esc(b.msg) : ""}</span></label>`;
    }).join("");
    const dir = p === "sheet" ? "" : `<label class="ai-dfmlim"><span>${dirLabel}</span><select data-dfm="up">${DIRS.map(d => `<option value="${d.id}"${d.id === this.s.up ? " selected" : ""}>${d.id}</option>`).join("")}</select></label>`;
    return `<details class="ai-dfm"${this.s.open ? " open" : ""}><summary>${t("Check manufacturability")}${this.found && !this.stale() ? ` <span class="ai-dfmn muted" data-v="dfmcount">${esc(this.countText())}</span>` : ""}</summary>
<div class="ai-dfmbody">
  <p class="muted ai-dfmhelp">${t("Checks the part itself, no key needed. The assistant only explains and fixes")}</p>
  <label class="ai-dfmlim"><span>${t("Process")}</span><select data-dfm="process">${PROCESSES.map(x => `<option value="${x.id}"${x.id === p ? " selected" : ""}>${t(x.label)}</option>`).join("")}</select></label>
  ${fields}${dir}
  <div class="row"><button class="btn small primary" data-dfm="run" ${why ? `disabled title="${esc(t(why))}" aria-description="${esc(t(why))}"` : ""}>${this.found ? t("Check again") : t("Run check")}</button>${why ? `<span class="muted ai-dfmwhy" data-v="dfmwhy">${esc(t(why))}</span>` : ""}</div>
  ${this.resultsHtml()}
</div></details>`;
  }

  private countText() {
    const f = this.found ?? [];
    return f.length ? t("{n} found", { n: f.length }) : t("None found");
  }

  private resultsHtml() {
    const f = this.found;
    if (!f) return "";
    const stale = this.stale() ? `<p class="ai-dfmstale" role="status" data-v="dfmstale">${t("The part changed since this check")} <button class="btn small" data-dfm="run">${t("Check again")}</button></p>` : "";
    const process = t(PROCESSES.find(x => x.id === this.ranFor)!.label);
    if (!f.length) return `${stale}<p class="ai-dfmok" role="status" data-v="dfmnone">${esc(t("No problems found for {process}", { process }))}</p>`;
    const fixWhy = this.host.fixWhy();
    const groups = LEVELS.map(lv => {
      const items = f.map((x, i) => ({ x, i })).filter(o => o.x.level === lv.id);
      if (!items.length) return "";
      return `<h4 class="ai-dfmh ai-${lv.id}">${t(lv.label)} <span class="muted">${items.length}</span></h4><ul class="ai-dfmlist">${items.map(({ x, i }) => {
        const tx = findingText(x);
        return `<li class="ai-dfmf ai-${x.level}${i === this.sel ? " sel" : ""}" data-dfm-f="${i}"><span class="ai-dfmt" data-v="dfmtext">${esc(t(tx.key, tx.params))}</span>
  <span class="ai-dfmact"><button class="btn small" data-dfm="locate" aria-label="${esc(t("Locate: {what}", { what: t(tx.key, tx.params) }))}">${t("Locate")}</button><button class="btn small" data-dfm="fix" ${fixWhy ? `disabled title="${esc(t(fixWhy))}" aria-description="${esc(t(fixWhy))}"` : ""}>${t("Fix with Assistant")}</button></span></li>`;
      }).join("")}</ul>`;
    }).join("");
    return `${stale}<div class="ai-dfmres" role="region" aria-label="${esc(t("Findings for {process}", { process }))}">${groups}</div>`;
  }

  /** Clicks, changes and the open state inside the section; true when it took the event. */
  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dfm]");
    if (!b || b.tagName === "SELECT") return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.dfm, li = b.closest<HTMLElement>("[data-dfm-f]"), f = li ? this.found?.[+li.dataset.dfmF!] : undefined;
    if (a === "run") this.run();
    else if (a === "locate" && f) { this.sel = +li!.dataset.dfmF!; this.host.locate(f.faces); li!.classList.add("sel"); this.root()?.querySelectorAll(".ai-dfmf.sel").forEach(x => { if (x !== li) x.classList.remove("sel"); }); }
    else if (a === "fix" && f) {
      const tx = findingText(f);
      const lim = f.kind === "pocket" ? f.limit.toFixed(1) : f.kind === "overhang" ? f.limit.toFixed(0) : f.limit.toFixed(2);
      this.host.fix(`${t(FIX_HINT[f.kind], { l: lim })} (${t(tx.key, tx.params)})`, f.faces);
    }
    return true;
  }

  private root() { return document.querySelector<HTMLElement>(".ai-dfm"); }

  change(e: Event): boolean {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    if (el.dataset.dfm === "process") { this.s.process = el.value as Process; this.bad = {}; this.save(); this.redraw("process"); return true; }
    if (el.dataset.dfm === "up") { this.s.up = el.value; this.save(); return true; }
    const k = el.dataset.dfmLim as keyof Limits | undefined;
    if (!k) return false;
    const text = el.value.trim().replace(",", "."), v = Number(text);
    const msg = !text ? t("Type a value") : !Number.isFinite(v) || v <= 0 ? t("Type a number above 0") : v > LIMIT_MAX[k] ? t("At most {n}", { n: LIMIT_MAX[k] }) : "";
    if (msg) this.bad[k] = { text: el.value, msg };
    else { delete this.bad[k]; (this.s.limits[this.s.process] ??= {})[k] = v; this.save(); }
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    const m = document.getElementById(`ai-dfmbad-${k}`);
    if (m) m.textContent = msg;
    return true;
  }

  toggle(open: boolean) { this.s.open = open; this.save(); }

  /** Called by the panel to redraw; `focus` names the control to give focus back to. */
  onRedraw: (focus: string) => void = () => {};
  private redraw(focus: string) { this.onRedraw(focus); }

  run() {
    const facts = this.host.facts();
    if (!facts) return;
    const up = DIRS.find(d => d.id === this.s.up)!.v;
    if (Object.keys(this.bad).length) { (document.querySelector<HTMLElement>(`[data-dfm-lim="${Object.keys(this.bad)[0]}"]`))?.focus(); return; }
    this.found = audit({ data: facts.data, process: this.s.process, limits: this.limits(), up, cast: castOf(facts.data), sheet: facts.sheet, names: facts.names });
    this.token = facts.token;
    this.ranFor = this.s.process;
    this.sel = -1;
    this.redraw("run");
  }
}
