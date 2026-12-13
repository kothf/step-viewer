// The Assistant page's "Explain my model" section (docs/FRS-ai.md AI7, FR-AI-050..054): what fails and why, grouped
// by the feature that started it, the next step for each, a plain outline, and on request the same in words.
// Everything but "Explain in words" works without a key; nothing here changes the part.
import { lang, t } from "../i18n";
import type { FeatureStatus, PartDoc } from "../model/types";
import { CAUSES, explainFailures, explainMessage, outline, type Explanation, type Line } from "./explain";

export interface ExplainFacts { doc: PartDoc; statuses: FeatureStatus[]; texts: Record<string, string>; token: object }
export interface ExplainHost {
  facts(): ExplainFacts | null;
  /** Why nothing can be explained now ("" = a part is shown). */
  why(): string;
  /** Selects the feature in the tree and shows it. */
  show(id: string): void;
  /** Opens the feature's panel (or its sketch). */
  edit(id: string): void;
  fixWhy(): string;
  /** Puts a request in the composer; it is not sent. */
  fix(text: string): void;
  wordsWhy(): string;
  /** Sends the outline and the failures to the model; gives its prose. */
  words(message: string, signal: AbortSignal): Promise<string>;
}

const STORE = "mc:aiExplain";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STATE_LABEL: Record<Line["state"], string> = { ok: "Builds", bad: "Fails", warn: "Warning", off: "Suppressed", rolled: "Below the rollback bar" };

/** A mark beside a line that does not build, so the state is not told by colour alone. */
const MARK: Record<string, string> = { bad: "✕", warn: "⚠" };
/** Keeps a number with its unit ("0 mm", "R 3") on one line. */
const keepUnits = (s: string) => s.replace(/(\d) (mm|мм|°)/g, "$1\u00a0$2").replace(/\bR (\d)/g, "R\u00a0$1");

export class ExplainSection {
  private open = (() => { try { return localStorage.getItem(STORE) === "1"; } catch { return false; } })();
  private words: { text: string; token: object; error?: boolean } | null = null;
  private asking: AbortController | null = null;
  private outlineOpen = false;

  constructor(private host: ExplainHost) {}

  toggle(open: boolean) { this.open = open; try { localStorage.setItem(STORE, open ? "1" : "0"); } catch { /* full */ } }
  /** Opens the section (from the What's wrong list). */
  show() { this.toggle(true); }
  setOutline(open: boolean) { this.outlineOpen = open; }

  private now(): { f: ExplainFacts; x: Explanation; lines: Line[] } | null {
    const f = this.host.facts();
    if (!f) return null;
    return { f, x: explainFailures(f.doc, f.statuses), lines: outline(f.doc, f.statuses) };
  }

  /** What the section shows that a rebuild or a setting can change: redraw when this differs. */
  sig() {
    const f = this.host.facts();
    return `${f ? JSON.stringify(f.statuses) : ""}|${f?.doc.features.map(x => x.name + x.id).join(",") ?? ""}|${this.host.why()}|${this.host.fixWhy()}|${this.host.wordsWhy()}|${this.words && f && this.words.token !== f.token}`;
  }

  state() {
    const n = this.now();
    return { open: this.open, explanation: n?.x ?? null, outline: n?.lines.map(l => ({ id: l.id, state: l.state, text: t(l.key, l.params) })) ?? [], words: this.words?.text ?? "", asking: !!this.asking, stale: !!(this.words && n && this.words.token !== n.f.token) };
  }

  private badge(x: Explanation) {
    if (x.failed) return t("{n} fails|{n} fail", { n: x.failed });
    if (x.warnings.length) return t("{n} warning|{n} warnings", { n: x.warnings.length });
    return t("All {n} build", { n: x.total });
  }

  html(): string {
    const n = this.now(), why = this.host.why();
    const badge = n && n.x.total ? ` <span class="ai-xn muted${n.x.failed ? " bad" : ""}" data-v="xcount">${esc(this.badge(n.x))}</span>` : "";
    return `<details class="ai-explain"${this.open ? " open" : ""}><summary>${t("Explain my model")}${badge}</summary>
<div class="ai-xbody">
  <p class="muted ai-dfmhelp">${t("Says what fails, why and what to try. No key needed")}</p>
  ${!n ? `<p class="muted" data-v="xwhy">${esc(t(why || "Open a part to explain it"))}</p>` : this.body(n)}
</div></details>`;
  }

  private body({ f, x, lines }: { f: ExplainFacts; x: Explanation; lines: Line[] }) {
    if (!x.total) return `<p class="muted" data-v="xempty">${t("The part has no features yet")}</p>`;
    const fixWhy = this.host.fixWhy(), name = (s: string) => `<b translate="no">${esc(s)}</b>`;
    const dis = (w: string) => (w ? ` disabled title="${esc(t(w))}" aria-description="${esc(t(w))}"` : "");
    let out = "";
    if (!x.failed) out += `<p class="ai-dfmok" role="status" data-v="xok">${esc(t("All {n} features build", { n: x.total }))}</p>`;
    else {
      out += `<ul class="ai-xroots" role="list" aria-label="${esc(t("What fails"))}">${x.roots.map(r => {
        const c = CAUSES[r.cause], msg = f.texts[r.id] || r.message;
        const knock = r.knock.length ? `<p class="ai-xknock muted" data-v="xknock">${esc(t("Because of it, {n} more fails: {list}|Because of it, {n} more fail: {list}", { n: r.knock.length, list: r.knock.map(k => k.name).join(", ") }))}</p>` : "";
        return `<li class="ai-xroot" data-x-r="${esc(r.id)}"><p class="ai-xhead">${name(r.name)} <span class="ai-xcause ai-${r.cause}">${esc(t(c.label))}</span></p>
  <p class="ai-xmsg" data-v="xmsg">${esc(msg)}</p>
  ${c.hint ? `<p class="muted ai-xhint" data-v="xhint">${esc(t(c.hint))}</p>` : ""}
  <p class="ai-xact" data-v="xact">${esc(t("Try: {what}", { what: t(c.action) }))}</p>
  ${knock}
  <span class="ai-dfmact"><button class="btn small" data-x="show" aria-label="${esc(t("Show {name}", { name: r.name }))}">${t("Show")}</button><button class="btn small" data-x="edit" aria-label="${esc(t("Edit {name}", { name: r.name }))}">${t("Edit")}</button><button class="btn small" data-x="fix"${dis(fixWhy)}>${t("Fix with Assistant")}</button></span></li>`;
      }).join("")}</ul>`;
    }
    if (x.warnings.length) out += `<h4 class="ai-dfmh ai-warning">${t("Warnings")} <span class="muted">${x.warnings.length}</span></h4><ul class="ai-xwarn">${x.warnings.map(w => `<li data-x-w="${esc(w.id)}">${name(w.name)}: ${esc(f.texts[w.id] || w.message)} <button class="btn small" data-x="show" aria-label="${esc(t("Show {name}", { name: w.name }))}">${t("Show")}</button></li>`).join("")}</ul>`;
    const off = [x.rolled ? t("{n} below the rollback bar", { n: x.rolled }) : "", x.suppressed ? t("{n} suppressed", { n: x.suppressed }) : ""].filter(Boolean).join(", ");
    if (off) out += `<p class="muted" data-v="xoff">${esc(t("Not built: {what}", { what: off }))}</p>`;
    out += `<details class="ai-xoutline"${this.outlineOpen ? " open" : ""}><summary>${t("Feature by feature")}</summary><ol>${lines.map(l => `<li class="ai-xl ai-xl-${l.state}" data-x-o="${esc(l.id)}"><span class="sr-only">${esc(t(STATE_LABEL[l.state]))}: </span>${MARK[l.state] ? `<span class="ai-xmark" aria-hidden="true">${MARK[l.state]}</span>` : ""}<span translate="no">${esc(keepUnits(t(l.key, l.params)))}</span></li>`).join("")}</ol></details>`;
    const wordsWhy = this.host.wordsWhy(), stale = this.words && this.words.token !== f.token;
    out += `<div class="row"><button class="btn small" data-x="words"${this.asking ? "" : dis(wordsWhy)}>${this.asking ? t("Stop") : this.words ? t("Explain in words again") : t("Explain in words")}</button>${this.asking ? `<span class="muted" role="status" data-v="xasking">${t("Asking the assistant…")}</span>` : wordsWhy ? `<span class="muted ai-dfmwhy" data-v="xwordswhy">${esc(t(wordsWhy))}</span>` : ""}</div>`;
    if (this.words) out += `${stale ? `<p class="ai-dfmstale" role="status" data-v="xstale">${t("The part changed since this answer")}</p>` : ""}<p class="ai-xwords${this.words.error ? " ai-fail" : ""}" role="status" data-v="xwords"${this.words.error ? "" : ' translate="no"'}>${esc(this.words.text)}</p>`;
    return out;
  }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-x]");
    if (!b) return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.x, li = b.closest<HTMLElement>("[data-x-r], [data-x-w]"), id = li?.dataset.xR ?? li?.dataset.xW ?? "";
    if (a === "show" && id) this.host.show(id);
    else if (a === "edit" && id) this.host.edit(id);
    else if (a === "fix" && id) {
      const n = this.now(), r = n?.x.roots.find(x => x.id === id);
      if (n && r) this.host.fix(t("Fix {name}: {message} {action}", { name: r.name, message: n.f.texts[r.id] || r.message, action: t(CAUSES[r.cause].action) }));
    } else if (a === "words") void this.ask();
    return true;
  }

  /** Called by the panel to redraw; `focus` names the control to give focus back to. */
  onRedraw: (focus: string) => void = () => {};

  private async ask() {
    if (this.asking) { this.asking.abort(); return; }
    const n = this.now();
    if (!n) return;
    const problems = n.x.roots.map(r => {
      const base = `${r.name}: ${n.f.texts[r.id] || r.message}`;
      return r.knock.length ? `${base} (because of it also: ${r.knock.map(k => k.name).join(", ")})` : base;
    });
    const warns = n.x.warnings.map(w => `${w.name}: ${n.f.texts[w.id] || w.message}`);
    const msg = explainMessage(n.lines.map(l => t(l.key, l.params)), problems, warns, lang() === "ru" ? "Russian" : "English");
    const ac = new AbortController();
    this.asking = ac;
    this.onRedraw("words");
    try {
      const text = (await this.host.words(msg, ac.signal)).trim();
      this.words = { text: text || t("The assistant gave no answer"), token: n.f.token, error: !text };
    } catch (e) {
      if (!ac.signal.aborted) this.words = { text: (e as Error).message, token: n.f.token, error: true };
    } finally {
      this.asking = null;
      this.onRedraw("words");
    }
  }
}
