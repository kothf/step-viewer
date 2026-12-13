// The Assistant page of the right panel (docs/FRS-ai.md AI1, FR-AI-UX-001..004): conversation, stages, review
// (Keep / Discard, before-shape slider), the Parameters card and the script. Loaded on first open only.
import type { PartDoc, GlobalVar } from "../model/types";
import type { ModelKernel } from "../model/kernelClient";
import { t, onLangChange } from "../i18n";
import { toast } from "../ui";
import { loadConfig, notReady, settingsOf, providerInfo, type ProviderId } from "./config";
import { getKey } from "./keys";
import { chat, type ChatMessage, ProviderError } from "./providers";
import { systemPrompt, partFacts, pickModel, stepLabel, varChanges, turnMessages, AI_LIMIT_S, MAX_REPAIRS } from "./prompt";
import { assist, type Stage } from "./loop";
import { runInSandbox } from "../script/runner";
import { buildInfo } from "../script/buildInfo";
import { declarations } from "../script/apiDocs";
import { type Pick, NO_PICK, pickCount, pickSelection, pickText, tokenEstimate } from "./pick";
import "./panel.css";

export interface AiHost {
  doc(): PartDoc | null;
  /** Why nothing can be applied now ("" = free). */
  blocked(): string;
  version: string;
  kernel(): Promise<ModelKernel>;
  /** Applies a result as one undo step (new = opens in a new tab). False when the part is busy. */
  apply(doc: PartDoc, isNew: boolean, label: string): boolean;
  /** Undo-history mark of the open part, before applying. */
  mark(): number | null;
  collapse(mark: number, label: string): void;
  discardSince(mark: number): void;
  /** Changes a global variable of the open part; gives an error text or "". */
  setVar(name: string, expr: string): string;
  /** Closes the new part a request made, without saving it. */
  closeNew(): Promise<void>;
  /** The before-shape: kept as a ghost while a result is reviewed. */
  ghost(on: boolean): void;
  ghostOpacity(v: number): void;
  settings(): void;
  /** Running state for the header button's dot. */
  busy(on: boolean): void;
  /** Faces and edges picked in the view now (FR-AI-011). */
  pick(): Pick;
  /** The open part's name, for the context chip. */
  partName(): string;
}

let decl = "";
const decls = () => (decl ||= declarations());

/** "2 faces, 1 edge" in the shown language; "" when nothing is picked. */
export function pickLabel(p: Pick): string {
  const out: string[] = [];
  if (p.faces.length) out.push(t("{n} face|{n} faces", { n: p.faces.length }));
  if (p.edges.length) out.push(t("{n} edge|{n} edges", { n: p.edges.length }));
  return out.join(", ");
}

/** `tx` = our own text, made again in the shown language at each draw; `text` = the user's or the model's words. */
interface Card { who: "you" | "ai" | "fail" | "info"; text?: string; tx?: () => string; script?: string; pick?: Pick }
interface Pending { label: string; mark: number | null; after: number | null; isNew: boolean; vars: GlobalVar[]; start: Record<string, string>; script: string; volume: number }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STAGE: Record<Stage, string> = { write: "1/3 Writing the script…", run: "2/3 Building…", check: "3/3 Checking the result…", repair: "Repair {n} of {max}…" };

export class AiPanel {
  private cards: Card[] = [];
  private history: ChatMessage[] = [];
  private running: AbortController | null = null;
  private stage = "";
  private pending: Pending | null = null;
  private script = "";
  private ghostOn = 35;
  private draft = "";
  /** The picks were left out with × on their chip (until the next send). */
  private noPick = false;

  constructor(private root: HTMLElement, private host: AiHost) {
    window.addEventListener("mc-ai-config", () => this.render());
    onLangChange(() => this.render());
    root.addEventListener("click", e => this.click(e));
    root.addEventListener("keydown", e => this.key(e));
    root.addEventListener("input", e => this.input(e));
    root.addEventListener("change", e => this.change(e));
    // Picks may change from the keyboard too: the chips are made again when the composer takes focus.
    root.addEventListener("focusin", e => { if ((e.target as HTMLElement).id === "ai-q") this.syncContext(); });
    this.render();
  }

  focus() { this.root.querySelector<HTMLElement>("#ai-q:not([disabled])")?.focus(); }
  get reviewing() { return !!this.pending; }

  render() {
    const c = loadConfig(), why = notReady(c);
    const s = c.provider ? settingsOf(c, c.provider) : null;
    const who = c.provider && s ? `${t(providerInfo(c.provider).label)} · ${s.reasoning || s.fast}` : "";
    const run = !!this.running, p = this.pending;
    const focused = document.activeElement?.closest("#rp-ai") ? (document.activeElement as HTMLElement).dataset.ai ?? document.activeElement.id : "";
    this.root.innerHTML = `<h2 class="rp-title">${t("Assistant")}</h2>
<div class="ai-head"><span class="ai-who" translate="no" title="${esc(t("Provider and model"))}">${esc(who)}</span>
  <button class="btn small" data-ai="new" ${this.cards.length && !run ? "" : "disabled"} title="${esc(this.cards.length ? t("Start over: the assistant forgets this conversation") : t("Nothing to clear yet"))}">${t("New conversation")}</button>
  <button class="btn small" data-ai="settings">${t("Settings")}</button></div>
${why ? `<div class="ai-setup" role="note"><p>${esc(t(why))}</p><p class="muted">${t("The assistant writes macros with a model you choose. Your key stays in this browser and goes only to that provider.")}</p><button class="btn small primary" data-ai="settings">${t("Set up the assistant")}</button></div>` : ""}
<div class="ai-log" id="ai-log" role="log" tabindex="0" aria-live="polite" aria-label="${esc(t("Conversation"))}">${this.cards.length ? this.cards.map(k => this.card(k)).join("") : why ? "" : `<p class="muted ai-empty">${t("Describe a part, for example: an L bracket 60 × 40 mm, 4 mm thick, with two 5.5 mm holes. Sizes become variables you can change below without asking again.")}</p>`}</div>
<p class="ai-stage" role="status" data-v="aistage">${esc(this.stage)}</p>
${p ? this.reviewHtml(p) : ""}
${this.script ? `<details class="ai-script"><summary>${t("Script")}</summary>
  <textarea id="ai-code" spellcheck="false" translate="no" aria-label="${esc(t("Script"))}">${esc(this.script)}</textarea>
  <div class="row"><button class="btn small" data-ai="copy">${t("Copy")}</button><button class="btn small" data-ai="runedit" ${run ? "disabled" : ""}>${t("Run my edit")}</button></div></details>` : ""}
<div class="ai-compose">
  ${this.chipsHtml()}
  <textarea id="ai-q" rows="3" placeholder="${esc(t("Describe a part or a change"))}" aria-label="${esc(t("Your request"))}" aria-describedby="ai-qhelp" ${why ? "disabled" : ""}>${esc(this.draft)}</textarea>
  <p class="muted ai-qhelp" id="ai-qhelp">${t("Enter sends, Shift+Enter starts a new line")}</p>
  ${run ? `<button class="btn small" data-ai="stop">${t("Stop")} <kbd>Esc</kbd></button>` : `<button class="btn small primary" data-ai="send" ${why ? "disabled" : ""}>${t("Send")}</button>`}
</div>`;
    const log = this.root.querySelector("#ai-log");
    if (log) log.scrollTop = log.scrollHeight;
    if (focused) (this.root.querySelector<HTMLElement>(`[data-ai="${focused}"]`) ?? this.root.querySelector<HTMLElement>(`#${focused}`))?.focus();
  }

  private card(k: Card) {
    const head = { you: t("You"), ai: t("Assistant"), fail: t("Not applied"), info: "" }[k.who];
    const with_ = k.pick && pickCount(k.pick) ? `<span class="ai-with">${esc(t("With {what} picked", { what: pickLabel(k.pick) }))}</span>` : "";
    return `<div class="ai-card ai-${k.who}">${head ? `<span class="ai-by">${head}</span>` : ""}<p${k.tx ? "" : ' translate="no"'}>${esc(k.tx ? k.tx() : k.text ?? "")}</p>${with_}</div>`;
  }

  /** What goes with the next request: the part, the picks (× leaves them out), its size (FR-AI-005, FR-AI-011). */
  private chipsHtml() {
    const doc = this.host.doc(), pick = this.noPick ? NO_PICK : this.host.pick(), n = pickCount(pick);
    const part = doc ? `<span class="ai-chip" translate="no" title="${esc(t("The open part goes with the request"))}">${esc(this.host.partName())}</span>` : `<span class="ai-chip muted">${t("No part open: a new one will be made")}</span>`;
    const picks = n ? `<span class="ai-chip ai-pickchip"><span>${esc(pickLabel(pick))}</span><button type="button" class="ai-chipx" data-ai="unpick" aria-label="${esc(t("Leave out the picks"))}" title="${esc(t("Leave out the picks"))}">×</button></span>` : "";
    return `<div class="ai-chips" role="group" aria-label="${esc(t("Sent with your request"))}">${part}${picks}<span class="ai-tokens muted" data-v="aitokens">${esc(this.tokensText(pick))}</span></div>`;
  }

  private tokensText(pick: Pick) {
    const doc = this.host.doc();
    const chars = systemPrompt(decls(), doc ? partFacts(doc) : null).length + pickText(pick).length
      + this.history.reduce((a, m) => a + m.content.length, 0) + this.draft.length;
    return t("About {n} tokens", { n: tokenEstimate(chars).toLocaleString() });
  }

  /** Redraws the chips only (picks changed in the view), keeping focus where it is. */
  syncContext() {
    const el = this.root.querySelector(".ai-chips");
    if (!el) return;
    const had = el.contains(document.activeElement);
    el.outerHTML = this.chipsHtml();
    if (had) this.focus();
  }

  private reviewHtml(p: Pending) {
    const vars = p.vars.length ? `<fieldset class="ai-params"><legend>${t("Parameters")}</legend>
  ${p.vars.map(v => `<label class="ai-param"><span translate="no">${esc(v.name)}</span><input data-ai-var="${esc(v.name)}" value="${esc(v.expr)}" aria-describedby="ai-pbad-${esc(v.name)}" spellcheck="false" translate="no" /><span class="ai-pbad" id="ai-pbad-${esc(v.name)}" role="alert"></span></label>`).join("")}
  <button class="btn small" data-ai="reset">${t("Reset values")}</button></fieldset>` : "";
    return `<section class="ai-review" aria-label="${esc(t("Review the result"))}">
  <p><strong>${t("Review")}:</strong> <span translate="no">${esc(p.label)}</span></p>
  ${p.isNew ? "" : `<label class="ai-ghost">${t("Shape before")} <input type="range" min="0" max="80" step="5" value="${this.ghostOn}" data-ai="ghost" aria-valuetext="${this.ghostOn} %" /></label>`}
  ${vars}
  <div class="row"><button class="btn small primary" data-ai="keep">${t("Keep")} <kbd>Enter</kbd></button><button class="btn small" data-ai="discard">${t("Discard")} <kbd>Esc</kbd></button></div>
</section>`;
  }

  private click(e: Event) {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-ai]");
    if (!b || (b as HTMLButtonElement).disabled) return;
    const a = b.dataset.ai;
    if (a === "send") void this.send();
    else if (a === "unpick") { this.noPick = true; this.syncContext(); this.focus(); }
    else if (a === "stop") this.stop();
    else if (a === "settings") this.host.settings();
    else if (a === "new") { this.cards = []; this.history = []; this.script = ""; this.stage = ""; this.render(); this.focus(); }
    else if (a === "keep") this.keep();
    else if (a === "discard") void this.discard();
    else if (a === "reset") this.resetVars();
    else if (a === "copy") void navigator.clipboard?.writeText(this.codeNow()).then(() => toast(t("Script copied"), "success"), () => {});
    else if (a === "runedit") void this.runEdit();
  }

  private key(e: KeyboardEvent) {
    const el = e.target as HTMLElement;
    if (el.id === "ai-q" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!this.running) void this.send(); return; }
    if (e.key === "Escape" && this.running) { e.preventDefault(); e.stopPropagation(); this.stop(); return; }
    if (this.pending && e.key === "Escape" && el.tagName !== "TEXTAREA") { e.preventDefault(); e.stopPropagation(); void this.discard(); return; }
    if (this.pending && e.key === "Enter" && el.closest(".ai-review") && el.tagName === "BUTTON") return; // the button itself
    if (el.dataset.aiVar && e.key === "Enter") { e.preventDefault(); this.takeVar(el as HTMLInputElement); }
  }

  /** Keys while the review is up and focus is outside the panel (the view): Enter keeps, Esc discards. */
  reviewKey(e: KeyboardEvent): boolean {
    if (!this.pending || this.running) return false;
    if (e.key === "Enter") { this.keep(); return true; }
    if (e.key === "Escape") { void this.discard(); return true; }
    return false;
  }

  private input(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.id === "ai-q") {
      this.draft = el.value;
      const tk = this.root.querySelector("[data-v=aitokens]");
      if (tk) tk.textContent = this.tokensText(this.noPick ? NO_PICK : this.host.pick());
    }
    else if (el.dataset.ai === "ghost") { this.ghostOn = +el.value; el.setAttribute("aria-valuetext", `${el.value} %`); this.host.ghostOpacity(this.ghostOn / 100); }
  }

  private change(e: Event) {
    const el = e.target as HTMLInputElement;
    if (el.dataset.aiVar) this.takeVar(el);
  }

  private takeVar(el: HTMLInputElement) {
    const name = el.dataset.aiVar!, p = this.pending, bad = this.root.querySelector(`#ai-pbad-${CSS.escape(name)}`);
    if (!p) return;
    const v = p.vars.find(x => x.name === name);
    if (!v || v.expr === el.value.trim()) return;
    const err = this.host.setVar(name, el.value.trim());
    el.setAttribute("aria-invalid", err ? "true" : "false");
    if (bad) bad.textContent = err;
    if (!err) v.expr = el.value.trim();
  }

  private resetVars() {
    const p = this.pending;
    if (!p) return;
    for (const v of p.vars) if (v.expr !== p.start[v.name]) { this.host.setVar(v.name, p.start[v.name]); v.expr = p.start[v.name]; }
    this.render();
  }

  private codeNow() { return this.root.querySelector<HTMLTextAreaElement>("#ai-code")?.value ?? this.script; }

  private stop() {
    this.running?.abort();
  }

  private setStage(s: Stage, n: number) {
    this.stage = t(STAGE[s], { n, max: MAX_REPAIRS });
    const el = this.root.querySelector("[data-v=aistage]");
    if (el) el.textContent = this.stage;
  }

  /** Sends the composer's text (FR-AI-010); `given` = the picks a right-click or the quick prompt names. */
  async send(text = this.draft.trim(), given?: Pick) {
    if (!text || this.running) return;
    const pick = given ?? (this.noPick ? NO_PICK : this.host.pick());
    const why = notReady();
    if (why) { toast(t(why), "warn"); return; }
    if (this.pending) this.keep();
    const blocked = this.host.blocked();
    if (blocked) { this.cards.push({ who: "info", tx: () => t(blocked) }); this.render(); return; }
    if (!given) this.draft = "";
    this.noPick = false;
    this.cards.push({ who: "you", text, pick });
    await this.request(turnMessages(this.history, text), text, undefined, pick);
  }

  private async request(messages: ChatMessage[], text: string, script?: string, pick: Pick = NO_PICK) {
    const c = loadConfig(), id = c.provider as ProviderId, s = settingsOf(c, id), info = providerInfo(id);
    const doc = this.host.doc();
    const which = pickModel(text, !!doc);
    const model = (which === "fast" ? s.fast || s.reasoning : s.reasoning || s.fast)!;
    const ac = new AbortController();
    this.running = ac;
    this.host.busy(true);
    this.render();
    this.root.querySelector<HTMLElement>("[data-ai=stop]")?.focus();
    const kept: { k: ModelKernel | null } = { k: null };
    const k = async () => (kept.k ??= await this.host.kernel());
    try {
      const key = info.needsKey ? await getKey(id) : "";
      const system = systemPrompt(decls(), doc ? partFacts(doc) : null) + pickText(pick);
      const target = { dialect: info.dialect, base: s.base, key };
      const deps = {
        chat: script ? async () => "```js\n" + script + "\n```" : (msgs: ChatMessage[], signal?: AbortSignal) => chat(target, { system, messages: msgs, model }, fetch.bind(window), signal),
        run: async (code: string, signal?: AbortSignal) => {
          const r = runInSandbox({ code, doc: this.host.doc(), version: this.host.version, limit: AI_LIMIT_S, log: () => {}, kernel: k, selection: pickSelection(pick) });
          signal?.addEventListener("abort", () => r.stop());
          const d = await r.done;
          return { ok: d.ok && !d.asm, doc: d.doc, isNew: d.isNew, error: d.asm ? "The assistant works on parts" : d.error, line: d.line, stopped: d.stopped === "user" };
        },
        check: async (d: PartDoc) => {
          const r = await (await k()).rebuild(d, d.color ?? [0.62, 0.66, 0.72]);
          if (!r) return { ok: false, errors: [{ feature: "", message: "The build was replaced by a newer one" }], volume: 0 };
          const b = buildInfo(d, r);
          return { ok: b.ok, errors: b.errors, volume: b.volume };
        },
        onStage: (st: Stage, n: number) => this.setStage(st, n),
        signal: ac.signal,
      };
      const res = await assist(messages, deps);
      this.history = res.history;
      this.script = res.script || this.script;
      if (res.stopped) { this.cards.push({ who: "info", tx: () => t("Stopped: nothing was changed") }); return; }
      if (!res.ok || !res.doc) {
        this.cards.push({ who: "fail", tx: () => t("No working result after {n} tries: {error}. Nothing was changed. The last script is below.", { n: res.tries.length, error: t(res.error ?? "") }) });
        return;
      }
      if (res.note) this.cards.push({ who: "ai", text: res.note });
      const label = stepLabel(text);
      const before = this.host.doc();
      const isNew = !!res.isNew || !before;
      if (!isNew) this.host.ghost(true);
      const mark = isNew ? null : this.host.mark();
      if (!this.host.apply(res.doc, isNew, label)) {
        this.host.ghost(false);
        this.cards.push({ who: "fail", tx: () => t(this.host.blocked() || "Close the open command or sketch first") });
        return;
      }
      if (!isNew) this.host.ghostOpacity(this.ghostOn / 100);
      // A new part has no step before it: parameter edits made during the review join one step after it.
      const after = isNew ? this.host.mark() : null;
      const vars = varChanges(isNew ? [] : before?.vars, res.doc.vars).map(v => ({ ...v }));
      this.pending = { label, mark, after, isNew, vars, start: Object.fromEntries(vars.map(v => [v.name, v.expr])), script: res.script, volume: res.volume ?? 0 };
      this.cards.push({ who: "info", tx: () => res.tries.length > 1 ? t("Built after {n} tries. Keep it or discard it.", { n: res.tries.length }) : t("Built. Keep it or discard it.") });
    } catch (e) {
      const m = () => e instanceof ProviderError ? t(e.message, e.params) : (e as Error).message;
      this.cards.push({ who: "fail", tx: m });
    } finally {
      kept.k?.stop(false);
      this.running = null;
      this.stage = "";
      this.host.busy(false);
      this.render();
      (this.root.querySelector<HTMLElement>("[data-ai=keep]") ?? this.root.querySelector<HTMLElement>("#ai-q"))?.focus();
    }
  }

  private async runEdit() {
    const code = this.codeNow().trim();
    if (!code || this.running) return;
    if (this.pending) this.keep();
    const blocked = this.host.blocked();
    if (blocked) { this.cards.push({ who: "info", tx: () => t(blocked) }); this.render(); return; }
    this.cards.push({ who: "you", tx: () => t("Run my edit of the script") });
    await this.request(this.history, "edit", code, this.noPick ? NO_PICK : this.host.pick());
  }

  /** Keeps the result: one undo step "AI: …" with the parameter changes in it (FR-AI-012). */
  keep() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    if (p.mark != null) this.host.collapse(p.mark, p.label);
    else if (p.after != null) this.host.collapse(p.after, p.label);
    this.host.ghost(false);
    this.cards.push({ who: "info", tx: () => p.isNew ? t("Kept as a new part") : t("Kept: Ctrl+Z undoes it in one step") });
    this.render();
    this.focus();
  }

  /** Discards the result: the part goes back to before, no redo; a new part closes (FR-AI-013). */
  async discard() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    this.host.ghost(false);
    if (p.isNew) await this.host.closeNew();
    else if (p.mark != null) this.host.discardSince(p.mark);
    this.cards.push({ who: "info", tx: () => t("Discarded: the part is as it was") });
    this.render();
    this.focus();
  }
}
