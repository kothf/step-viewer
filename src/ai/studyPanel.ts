// The Assistant page's "Check my study" section (docs/FRS-ai.md AI8, FR-AI-060..062): what the active study still
// lacks, what its results say, a button that puts each right, and a study set up from words. The checks need no key;
// Set up from words asks the model for a macro that is reviewed like any other result and never solves.
import { t } from "../i18n";
import { checkStudy, type CheckLevel, type Finding, type StudyFacts } from "./studyCheck";

export interface StudyHost {
  facts(): StudyFacts | null;
  /** Why there is nothing to check ("" = a study is open). */
  why(): string;
  /** Runs a finding's fix: a Simulation bar command, "surround", "solve" or "edit:<item id>". */
  run(fix: string): void;
  /** Why Set up from words is off ("" = it can be used). */
  setupWhy(): string;
  setup(text: string): void;
}

const STORE = "mc:aiStudy";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** A mark beside a finding, so its weight is not told by colour alone. */
const MARK: Record<CheckLevel, string> = { bad: "✕", warn: "⚠", info: "", ok: "✓" };
const LEVEL: Record<CheckLevel, string> = { bad: "Problem", warn: "Warning", info: "Note", ok: "Good" };
const KIND: Record<string, string> = { static: "Static", modal: "Modal", buckling: "Buckling", thermal: "Thermal" };
/** Keeps a number with its unit on one line. */
const keepUnits = (s: string) => s.replace(/(\d) (MPa|МПа|mm|мм|Hz|Гц|°C|%|W|Вт)/g, "$1 $2");

export class StudySection {
  private open = (() => { try { return localStorage.getItem(STORE) === "1"; } catch { return false; } })();
  /** The words typed for Set up from words, kept across redraws. */
  words = "";

  constructor(private host: StudyHost) {}

  toggle(open: boolean) { this.open = open; try { localStorage.setItem(STORE, open ? "1" : "0"); } catch { /* full */ } }

  private findings(): { f: StudyFacts; list: Finding[] } | null {
    const f = this.host.facts();
    return f ? { f, list: checkStudy(f) } : null;
  }

  /** What the section shows: redraw when this differs. */
  sig() {
    const n = this.findings();
    return `${n ? n.f.study.id + n.f.study.name + JSON.stringify(n.list) : ""}|${this.host.why()}|${this.host.setupWhy()}`;
  }

  state() {
    const n = this.findings();
    return { open: this.open, study: n?.f.study.name ?? null, findings: n?.list.map(x => ({ level: x.level, key: x.key, text: t(x.text, x.params), fix: x.fix ?? null })) ?? [], why: this.host.why(), setupWhy: this.host.setupWhy() };
  }

  private badge(list: Finding[]) {
    const bad = list.filter(x => x.level === "bad").length, warn = list.filter(x => x.level === "warn").length;
    if (bad) return { text: t("{n} problem|{n} problems", { n: bad }), cls: " bad" };
    if (warn) return { text: t("{n} warning|{n} warnings", { n: warn }), cls: "" };
    return { text: t("No problems found"), cls: "" };
  }

  html(): string {
    const n = this.findings(), why = this.host.why();
    const b = n ? this.badge(n.list) : null;
    const badge = b ? ` <span class="ai-xn muted${b.cls}" data-v="stcount">${esc(b.text)}</span>` : "";
    return `<details class="ai-study"${this.open ? " open" : ""}><summary>${t("Check my study")}${badge}</summary>
<div class="ai-xbody">
  <p class="muted ai-dfmhelp">${t("Reads the open study before and after it is solved. No key needed")}</p>
  ${n ? this.body(n.f, n.list) : `<p class="muted" data-v="stwhy">${esc(t(why || "Open a study on the Simulation tab to check it"))}</p>`}
  ${this.setupHtml()}
</div></details>`;
  }

  private body(f: StudyFacts, list: Finding[]) {
    const kind = KIND[f.study.kind];
    let out = `<p class="ai-sthead" data-v="ststudy"><b translate="no">${esc(f.study.name)}</b>${kind ? ` <span class="muted">${esc(t(kind))}</span>` : ""}</p>`;
    out += `<ul class="ai-stlist" role="list" aria-label="${esc(t("What the check found"))}">${list.map(x => {
      const text = keepUnits(t(x.text, x.params));
      const fix = x.fix ? `<button class="btn small" data-st="fix" data-fix="${esc(x.fix)}">${esc(t(x.fixLabel ?? "Fix"))}</button>` : "";
      return `<li class="ai-stf ai-st-${x.level}" data-st-f="${esc(x.key)}"><span class="sr-only">${esc(t(LEVEL[x.level]))}: </span>${MARK[x.level] ? `<span class="ai-xmark" aria-hidden="true">${MARK[x.level]}</span>` : ""}<span class="ai-sttext">${esc(text)}</span>${fix}</li>`;
    }).join("")}</ul>`;
    return out;
  }

  private setupHtml() {
    const why = this.host.setupWhy(), dis = why ? ` disabled aria-describedby="ai-stsetwhy"` : "";
    return `<h4 class="ai-dfmh">${t("Set up from words")}</h4>
  <label class="sr-only" for="ai-stq">${t("What to analyse")}</label>
  <textarea id="ai-stq" data-st="words" rows="3" placeholder="${esc(t("For example: fixed at the left end, 200 N down on the top face"))}"${why ? " disabled" : ""}>${esc(this.words)}</textarea>
  <div class="row"><button class="btn small" data-st="setup"${dis}>${t("Set up study")}</button></div>${why ? `<p class="muted ai-dfmwhy" id="ai-stsetwhy" data-v="stsetwhy">${esc(t(why))}</p>` : `<p class="muted" data-v="stsethelp">${t("Makes a new study to review; it is not solved")}</p>`}`;
  }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-st]");
    if (!b || b.dataset.st === "words") return !!b;
    if ((b as HTMLButtonElement).disabled) return true;
    if (b.dataset.st === "fix" && b.dataset.fix) this.host.run(b.dataset.fix);
    else if (b.dataset.st === "setup") this.submit();
    return true;
  }

  /** Enter in the box sets the study up; Shift+Enter starts a new line. */
  key(e: KeyboardEvent): boolean {
    const el = e.target as HTMLElement;
    if (el.dataset.st !== "words") return false;
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); this.submit(); }
    return true;
  }

  input(e: Event): boolean {
    const el = e.target as HTMLTextAreaElement;
    if (el.dataset.st !== "words") return false;
    this.words = el.value;
    return true;
  }

  private submit() {
    const text = this.words.trim();
    if (!text || this.host.setupWhy()) return;
    this.words = "";
    this.host.setup(text);
  }
}
