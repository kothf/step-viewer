// The Assistant page of the right panel (docs/FRS-ai.md AI1, FR-AI-UX-001..004): conversation, stages, review
// (Keep / Discard, before-shape slider), the Parameters card and the script. Loaded on first open only.
import type { PartDoc, GlobalVar } from "../model/types";
import type { ModelKernel } from "../model/kernelClient";
import { t, onLangChange, lang } from "../i18n";
import { toast } from "../ui";
import { loadConfig, saveConfig, notReady, settingsOf, providerInfo, type ProviderId } from "./config";
import { getKey } from "./keys";
import { chat, type ChatMessage, ProviderError } from "./providers";
import { systemPrompt, partFacts, pickModel, stepLabel, varChanges, turnMessages, AI_LIMIT_S, MAX_REPAIRS, PICTURE_TOKENS } from "./prompt";
import { parseSlash, slashMatches, SLASH } from "./slash";
import { saveChat, loadChat, dropChat } from "./history";
import { assist, type Stage } from "./loop";
import { runInSandbox } from "../script/runner";
import { buildInfo } from "../script/buildInfo";
import { declarations } from "../script/apiDocs";
import { type Pick, NO_PICK, pickCount, pickSelection, pickText, tokenEstimate } from "./pick";
import { DfmSection, type DfmFacts } from "./dfmPanel";
import { CostSection } from "./costPanel";
import { LightenSection, type LightenStress } from "./lightenPanel";
import { ExplainSection, type ExplainFacts } from "./explainPanel";
import { IntentSection } from "./intentPanel";
import { EXPLAIN_PROMPT } from "./explain";
import { EnclosureSection, type EncHost } from "./enclosurePanel";
import { AsmCheckSection, type AsmCheckHost } from "./asmCheckPanel";
import { DrawingSection, type BuiltFacts, type ViewName } from "./fromDrawing";
import { READ_PROMPT, tableScript, type DrawingTable } from "./drawingIn";
import { keepPlace } from "../keepFocus";
import { StudySection } from "./studyPanel";
import { SETUP_NOTE, type StudyFacts } from "./studyCheck";
import type { Viewer } from "../viewer/Viewer";
import { AiHandles } from "./visual/handles";
import { AiPins } from "./visual/pinview";
import { type Remarks, type PinRef, type Known, parseRemarks } from "./visual/pins";
import { AiDraw } from "./visual/draw";
import { Dictation, speechCtor } from "./visual/voice";
import { type Picture, loadPicture, isPictureFile } from "./visual/picture";
import { MAX_PICTURES } from "./visual/marks";
import type { Mark } from "./visual/marks";
import { handleVars, measureHandles, type FaceSet, type Measured } from "./visual/probe";
import { assistVariants, variantCount, variantPrompt, type Variant } from "./visual/variants";
import { partThumb } from "./visual/thumb";
import type { PartData } from "../topology";
import { fmtVol } from "../tools/units";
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
  /** A picture of the view as a JPEG data URL, null when nothing is shown (FR-AI-016). */
  picture(): Promise<string | null>;
  /** The shown part for the manufacturability check, null when none (AI3). */
  dfm(): DfmFacts | null;
  /** The open part's features and their statuses for Explain my model (AI7), null when none. */
  explain(): ExplainFacts | null;
  /** Selects a feature in the tree; opens its panel. */
  selectFeature(id: string): void;
  editFeature(id: string): void;
  /** One undo step on the open part from Tidy up my model (AI9); false when nothing changed. */
  tidy(label: string, fn: (d: PartDoc) => boolean): boolean;
  /** The board-in-enclosure check's side of the open assembly (FR-AI-042). */
  enclosure: Omit<EncHost, "standoffWhy" | "standoffs"> & { editPart(comp: string): Promise<boolean> };
  /** Picks these faces in the view and turns the view to them. */
  locate(faces: number[]): void;
  /** Pictures of the shown part from the front, top, right and at an angle, once its build is done (AI5). */
  views(): Promise<Partial<Record<ViewName, string>> | null>;
  /** The active analysis study for Check my study (AI8), null when none; `run` carries out a finding's fix. */
  study: { facts(): StudyFacts | null; run(fix: string): void; stress(): LightenStress };
  /** The open assembly for Check my assembly (AI10). */
  asmCheck: AsmCheckHost;
  /** The view and the shown part, for the handles on the result under review (AIV1); null when no part is shown. */
  handleView(): HandleView | null;
  /** The feature that made a face of the open part, by the face's name (marks, AIV2). */
  owner(face: string): string | null;
}

export interface HandleView {
  viewer: Viewer;
  /** The shown part's faces and names; null while a command is open or nothing is shown. */
  shown(): FaceSet | null;
  /** Failing features of the shown build, "Feature: message". */
  problems(): string[];
  building(): boolean;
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
interface Card { who: "you" | "ai" | "fail" | "info"; text?: string; tx?: () => string; script?: string; pick?: Pick; pic?: boolean; rem?: Remarks }

/** "2 marks", or "3 points" when every mark is a clicked point (AIV3), in the shown language. */
export const marksLabel = (ms: Mark[]) => ms.length && ms.every(m => m.kind === "point") ? t("{n} point|{n} points", { n: ms.length })
  : ms.length && ms.every(m => m.kind === "picture") ? t("{n} picture|{n} pictures", { n: ms.length })
  : ms.length && ms.every(m => m.kind === "region") ? t("{n} area|{n} areas", { n: ms.length }) : t("{n} mark|{n} marks", { n: ms.length });
/** How one request goes: /new leaves the open part out, /fast and /deep pick the model. */
interface Ask { fresh?: boolean; from?: string; force?: "fast" | "reasoning"; /** No repairs: a fixed script runs once. */ once?: boolean; /** Told what the build gave. */ built?: (b: BuiltFacts) => void; /** More instruction for the model (Set up from words). */ extra?: string }
/** The options of a "give me 3 options" request (AIV4): `sel` = the one on the model now. */
interface VariantSet { list: Variant[]; sel: number; ask: Ask; label: string }
interface Pending { prevKey?: string; fresh?: boolean; label: string; mark: number | null; after: number | null; isNew: boolean; vars: GlobalVar[]; start: Record<string, string>; script: string; volume: number; variants?: VariantSet }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STAGE: Record<Stage, string> = { write: "1/3 Writing the script…", run: "2/3 Building…", check: "3/3 Checking the result…", repair: "Repair {n} of {max}…" };
const VSTAGE: Record<Stage, string> = { write: "Writing {n} options…", run: "Option {k} of {n}: building…", check: "Option {k} of {n}: checking…", repair: "Option {k} of {n}: repairing…" };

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
  /** The document whose conversation is shown ("" = none: not kept). */
  private chatKey = "";
  /** Index of the highlighted slash suggestion. */
  private slashAt = 0;
  private dfm: DfmSection;
  private dfmSig = "";
  private cost: CostSection;
  private costSig = "";
  private light: LightenSection;
  private lightSig = "";
  private xp: ExplainSection;
  private xpSig = "";
  private it: IntentSection;
  private itSig = "";
  private fromDrw: DrawingSection;
  private drwSig = "";
  private enc: EnclosureSection;
  private encSig = "";
  private ac: AsmCheckSection;
  private acSig = "";
  private st: StudySection;
  private stSig = "";
  /** Violet arrows on the result under review (AIV1), their status line and the lit-up variable. */
  private handles: AiHandles | null = null;
  /** Pins of the latest answer that names places on the model (AIV5), and the card they belong to. */
  private pins: AiPins | null = null;
  private pinCard: Card | null = null;
  private pinsHidden = false;
  private hdlStatus: () => string = () => "";
  private hotVar: string | null = null;
  /** The pen for marks on the model (AIV2); made on first use. */
  private pen: AiDraw | null = null;
  /** Speaking the request while pointing (AIV8). */
  private voice: Dictation<Mark>;
  /** Why listening stopped last (English key), "" = nothing to say. */
  private voiceWhy = "";
  /** While options are made: [option being built, how many] (AIV4). */
  private varAt: [number, number] | null = null;
  /** Send was pressed with no provider set up: the composer says so until there is one. */
  private unsent = false;
  /** An option is being put on the model in place of another. */
  private swapping = false;

  constructor(private root: HTMLElement, private host: AiHost) {
    this.voice = new Dictation<Mark>(speechCtor(), {
      text: shown => {
        this.draft = shown;
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q && q.value !== shown) { q.value = shown; q.scrollTop = q.scrollHeight; }
        const tk = this.root.querySelector("[data-v=aitokens]");
        if (tk) tk.textContent = this.tokensText(this.pickNow());
      },
      state: (_on, why) => { this.voiceWhy = why; this.syncVoice(); },
      numberOf: m => this.pen?.marks().includes(m) ? m.n : 0,
    }, lang);
    window.addEventListener("mc-ai-config", () => this.render());
    onLangChange(() => this.render());
    root.addEventListener("click", e => this.click(e));
    root.addEventListener("keydown", e => this.key(e));
    root.addEventListener("input", e => this.input(e));
    // A picture pasted into the request box goes on the model: the Picture tool waits for a click on its face (AIV7).
    root.addEventListener("paste", e => this.pastePicture(e));
    root.addEventListener("change", e => this.change(e));
    // Picks may change from the keyboard too: the chips are made again when the composer takes focus.
    root.addEventListener("focusin", e => {
      const el = e.target as HTMLElement;
      if (el.id === "ai-q") this.syncContext();
      if (el.dataset.aiVar) this.handles?.setHot(el.dataset.aiVar);
    });
    root.addEventListener("focusout", e => { if ((e.target as HTMLElement).dataset.aiVar) this.handles?.setHot(null); });
    // A Parameters row and its handle on the model light up together.
    root.addEventListener("pointerover", e => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(".ai-param[data-hdlrow]");
      if (row && this.hotVar !== row.dataset.hdlrow) this.handles?.setHot(row.dataset.hdlrow!);
    });
    root.addEventListener("pointerout", e => {
      const row = (e.target as HTMLElement).closest<HTMLElement>(".ai-param[data-hdlrow]");
      if (row && !row.contains(e.relatedTarget as Node) && !row.contains(document.activeElement)) this.handles?.setHot(null);
    });
    // A pin chip in the answer and its pin on the model light up together.
    root.addEventListener("pointerover", e => {
      const c = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-pin]");
      if (c) this.pins?.setHot(+c.dataset.aiPin!);
    });
    root.addEventListener("pointerout", e => {
      const c = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-pin]");
      if (c && !c.contains(e.relatedTarget as Node) && document.activeElement !== c) this.pins?.setHot(null);
    });
    root.addEventListener("focusin", e => { const c = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-pin]"); if (c) this.pins?.setHot(+c.dataset.aiPin!); });
    root.addEventListener("focusout", e => { if ((e.target as HTMLElement).closest("[data-ai-pin]")) this.pins?.setHot(null); });
    // "toggle" does not bubble: listen on the way down.
    root.addEventListener("toggle", e => {
      const el = e.target as HTMLDetailsElement;
      if (el.classList.contains("ai-dfm")) this.dfm.toggle(el.open);
      else if (el.classList.contains("ai-explain")) this.xp.toggle(el.open);
      else if (el.classList.contains("ai-xoutline")) this.xp.setOutline(el.open);
      else if (el.classList.contains("ai-intent")) this.it.toggle(el.open);
      else if (el.classList.contains("ai-fromdrw")) this.fromDrw.toggle(el.open);
      else if (el.classList.contains("ai-enc")) this.enc.toggle(el.open);
      else if (el.classList.contains("ai-asmchk")) this.ac.toggle(el.open);
      else if (el.classList.contains("ai-study")) this.st.toggle(el.open);
      else if (el.classList.contains("ai-cost")) this.cost.toggle(el.open);
      else if (el.classList.contains("ai-light")) this.light.toggle(el.open);
      else if (el.classList.contains("ai-costrates")) this.cost.toggleRates(el.open);
      else if (el.classList.contains("ai-costqty")) this.cost.toggleQty(el.open);
    }, true);
    for (const ev of ["dragover", "drop"]) root.addEventListener(ev, e => { this.fromDrw.drop(e as DragEvent); });
    this.fromDrw = new DrawingSection({
      readWhy: () => notReady(loadConfig()) || (this.running ? "The assistant is working on a request" : ""),
      buildWhy: () => (this.running ? "The assistant is working on a request" : this.pending ? "Keep or discard the result under review first" : ""),
      read: (picture, message, signal) => this.readDrawing(picture, message, signal),
      build: (table, file) => this.buildDrawing(table, file),
      views: () => this.host.views(),
      redraw: () => this.syncFromDrw(true),
    });
    const busyWhy = () => (this.running ? "The assistant is working on a request" : this.pending ? "Keep or discard the result under review first" : "");
    this.xp = new ExplainSection({
      facts: () => this.host.explain(),
      why: () => this.host.blocked() || "Open a part to explain it",
      show: id => this.host.selectFeature(id),
      edit: id => this.host.editFeature(id),
      fixWhy: () => notReady(loadConfig()) || this.host.blocked() || busyWhy(),
      fix: text => {
        this.draft = text;
        this.render();
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      },
      wordsWhy: () => notReady(loadConfig()) || (this.running ? "The assistant is working on a request" : ""),
      words: (message, signal) => this.ask(EXPLAIN_PROMPT, message, signal),
    });
    this.it = new IntentSection({
      doc: () => (this.host.explain() ? this.host.doc() : null),
      why: () => (this.host.doc() ? this.host.blocked() || (this.pending ? "Keep or discard the result under review first" : "") : "Open a part to tidy it"),
      change: (label, fn) => this.host.tidy(label, fn),
      show: id => this.host.selectFeature(id),
      edit: id => this.host.editFeature(id),
      askWhy: () => notReady(loadConfig()) || this.host.blocked() || busyWhy(),
      ask: text => {
        this.draft = text;
        this.render();
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      },
    });
    this.it.onRedraw = focus => { this.syncIntent(true); if (focus) this.root.querySelector<HTMLElement>(focus)?.focus(); };
    this.st = new StudySection({
      facts: () => this.host.study.facts(),
      why: () => this.host.blocked() || (this.host.doc() ? "" : "Open a part to check its study") || "Open a study on the Simulation tab to check it",
      run: fix => this.host.study.run(fix),
      setupWhy: () => notReady(loadConfig()) || this.host.blocked() || (this.host.doc() ? "" : "Open a part to set up a study") || busyWhy(),
      setup: text => void this.send(text, undefined, { extra: SETUP_NOTE }),
    });
    this.xp.onRedraw = focus => { this.syncExplain(true); this.root.querySelector<HTMLElement>(`[data-x="${focus}"]`)?.focus(); };
    this.dfm = new DfmSection({
      facts: () => this.host.dfm(),
      why: () => (this.host.dfm() ? "" : this.host.blocked() || "Open a part to check it"),
      locate: faces => { this.host.locate(faces); this.noPick = false; this.syncContext(); },
      fixWhy: () => notReady(loadConfig()) || this.host.blocked() || (this.running ? "The assistant is working on a request" : this.pending ? "Keep or discard the result under review first" : ""),
      fix: (text, faces) => {
        this.host.locate(faces);
        this.noPick = false;
        this.draft = text;
        this.render();
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
        return "";
      },
    });
    this.cost = new CostSection({
      facts: () => this.host.dfm(),
      material: () => this.host.doc()?.material ?? null,
      why: () => (this.host.dfm() ? "" : this.host.blocked() || "Open a part to estimate its cost"),
      askWhy: () => notReady(loadConfig()) || this.host.blocked() || busyWhy(),
      ask: text => {
        this.draft = text;
        this.render();
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      },
    });
    // keepPlace keeps a field Tab moved to; the named control gets the focus only when none is left.
    this.cost.onRedraw = focus => {
      this.syncCost(true);
      if (focus && !this.root.contains(document.activeElement)) this.root.querySelector<HTMLElement>(focus)?.focus();
    };
    this.light = new LightenSection({
      facts: () => this.host.dfm(),
      stress: () => this.host.study.stress(),
      why: () => (this.host.dfm() ? "" : this.host.blocked() || "Open a part to lighten it"),
      applyWhy: () => this.host.blocked() || busyWhy(),
      apply: async (script, label) => {
        if (this.running || this.pending) return false;
        this.cards.push({ who: "you", tx: () => label });
        await this.request([], label, script, NO_PICK, { once: true });
        return !!this.pending;
      },
      solve: () => this.host.study.run("solve"),
      locate: faces => this.host.locate(faces),
    });
    this.light.onRedraw = focus => {
      this.syncLight(true);
      if (focus) this.root.querySelector<HTMLElement>(`[data-light="${focus}"]:not([disabled])`)?.focus();
    };
    this.enc = new EnclosureSection({
      ...this.host.enclosure,
      standoffWhy: () => notReady(loadConfig()) || (this.running ? "The assistant is working on a request" : this.pending ? "Keep or discard the result under review first" : ""),
      standoffs: (comp, text) => void this.host.enclosure.editPart(comp).then(ok => {
        if (!ok) return;
        this.draft = text;
        this.render();
        const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      }),
    });
    this.enc.onRedraw = focus => { this.syncEnc(true); this.root.querySelector<HTMLElement>(`[data-enc="${focus}"]`)?.focus(); };
    this.ac = new AsmCheckSection(this.host.asmCheck);
    this.ac.onRedraw = focus => { this.syncAsmCheck(true); if (focus) this.root.querySelector<HTMLElement>(`[data-ac2="${focus}"]`)?.focus(); };
    this.dfm.onRedraw = focus => { this.render(); this.root.querySelector<HTMLElement>(`[data-dfm="${focus}"]`)?.focus(); };
    this.chatKey = this.host.doc()?.id ?? "";
    this.restore(this.chatKey);
    this.render();
  }

  focus() { this.root.querySelector<HTMLElement>("#ai-q")?.focus(); }
  get reviewing() { return !!this.pending; }

  render() {
    this.keepFolds();
    const act = document.activeElement as HTMLElement | null;
    // Focus inside the drawing section: keep its control (fields there have no data-ai).
    if (act?.closest("#rp-ai .ai-fromdrw, #rp-ai .ai-enc, #rp-ai .ai-asmchk, #rp-ai .ai-explain, #rp-ai .ai-study, #rp-ai .ai-intent, #rp-ai .ai-cost, #rp-ai .ai-light")) { keepPlace(this.root, () => this.render0(true)); return; }
    this.render0();
  }

  private render0(kept = false) {
    const c = loadConfig(), why = notReady(c);
    if (!why) this.unsent = false;
    const s = c.provider ? settingsOf(c, c.provider) : null;
    const who = c.provider && s ? `${t(providerInfo(c.provider).label)} · ${s.reasoning || s.fast}` : "";
    const run = !!this.running, p = this.pending;
    const act = document.activeElement as HTMLElement | null, inside = !!act?.closest("#rp-ai");
    const focused = inside && !act!.dataset.dfm && !act!.dataset.dfmLim ? act!.dataset.ai ?? act!.id : "";
    const dfmFocus = inside ? (act!.dataset.dfm ? `[data-dfm="${act!.dataset.dfm}"]` : act!.dataset.dfmLim ? `[data-dfm-lim="${act!.dataset.dfmLim}"]` : "") : "";
    // A redraw while the request is being typed keeps the caret (and the box's scroll) where they were.
    const typed = act?.id === "ai-q" ? act as HTMLTextAreaElement : null;
    const caret = typed && { a: typed.selectionStart, b: typed.selectionEnd, top: typed.scrollTop, text: typed.value };
    this.root.innerHTML = `<h2 class="rp-title">${t("Assistant")}</h2>
<div class="ai-head"><span class="ai-who" translate="no" title="${esc(t("Provider and model"))}">${esc(who)}</span>
  <button class="btn small" data-ai="new" ${this.cards.length && !run ? "" : "disabled"} title="${esc(this.cards.length ? t("Start over: the assistant forgets this conversation") : t("Nothing to clear yet"))}">${t("New conversation")}</button>
  <button class="btn small" data-ai="settings">${t("Settings")}</button></div>
${why ? `<div class="ai-setup" role="note"><p>${esc(t(why))}</p><p class="muted">${t("The assistant writes macros with a model you choose. Your key stays in this browser and goes only to that provider.")}</p><button class="btn small primary" data-ai="settings">${t("Set up the assistant")}</button></div>` : ""}
${this.xp.html()}
${this.it.html()}
${this.st.html()}
${this.dfm.html()}
${this.cost.html()}
${this.light.html()}
${this.ac.html()}
${this.enc.html()}
${this.fromDrw.html()}
<div class="ai-log" id="ai-log" role="log" tabindex="0" aria-live="polite" aria-label="${esc(t("Conversation"))}">${this.cards.length ? this.cards.map(k => this.card(k)).join("") : why ? "" : `<p class="muted ai-empty">${t("Describe a part, for example: an L bracket 60 × 40 mm, 4 mm thick, with two 5.5 mm holes. Sizes become variables you can change below without asking again.")}</p>`}</div>
<p class="ai-stage" role="status" data-v="aistage">${esc(this.stage)}</p>
${p ? this.reviewHtml(p) : ""}
${this.script ? `<details class="ai-script"><summary>${t("Script")}</summary>
  <textarea id="ai-code" spellcheck="false" translate="no" aria-label="${esc(t("Script"))}">${esc(this.script)}</textarea>
  <div class="row"><button class="btn small" data-ai="copy">${t("Copy")}</button><button class="btn small" data-ai="runedit" ${run ? "disabled" : ""}>${t("Run my edit")}</button></div></details>` : ""}
<div class="ai-compose">
  ${this.chipsHtml()}
  <textarea id="ai-q" rows="3" placeholder="${esc(t("Describe a part or a change"))}" aria-label="${esc(t("Your request"))}" aria-describedby="ai-qhelp${this.unsent && why ? " ai-unsent" : ""}" aria-autocomplete="list"${slashMatches(this.draft).length ? ' aria-controls="ai-slash"' : ""}>${esc(this.draft)}</textarea>
  ${this.slashHtml()}
  <p class="muted ai-qhelp" id="ai-qhelp">${t("Enter sends, Shift+Enter starts a new line, / lists commands")}</p>
  ${this.voiceStatusHtml()}
  ${this.unsent && why ? `<div class="ai-unsent" role="alert"><p id="ai-unsent">${esc(t("Not sent yet. {why}. Your text stays here.", { why: t(why) }))}</p><button class="btn small" data-ai="settings">${t("Set up the assistant")}</button></div>` : ""}
  <div class="row ai-sendrow">${this.voiceButtonHtml()}${run ? `<button class="btn small" data-ai="stop">${t("Stop")} <kbd>Esc</kbd></button>` : `<button class="btn small primary" data-ai="send">${t("Send")}</button>`}</div>
</div>`;
    const log = this.root.querySelector("#ai-log");
    if (log) log.scrollTop = log.scrollHeight;
    if (kept) { /* keepPlace puts the focus back */ }
    else if (focused) (this.root.querySelector<HTMLElement>(`[data-ai="${focused}"]`) ?? this.root.querySelector<HTMLElement>(`#${focused}`))?.focus();
    else if (dfmFocus) this.root.querySelector<HTMLElement>(dfmFocus)?.focus();
    const box = caret && this.root.querySelector<HTMLTextAreaElement>("#ai-q");
    if (caret && box && box.value === caret.text) { box.setSelectionRange(caret.a, caret.b); box.scrollTop = caret.top; }
    this.dfmSig = this.dfm.sig();
    this.xpSig = this.xp.sig();
    this.itSig = this.it.sig();
    this.drwSig = this.fromDrw.sig();
    this.encSig = this.enc.sig();
    this.acSig = this.ac.sig();
    this.stSig = this.st.sig();
    this.costSig = this.cost.sig();
    this.lightSig = this.light.sig();
  }

  /** Redraws the manufacturability section alone when what it says changed (a rebuild made it out of date). */
  syncDfm() {
    this.syncFromDrw();
    this.syncEnc();
    this.syncAsmCheck();
    this.syncExplain();
    this.syncIntent();
    this.syncStudy();
    this.syncCost();
    this.syncLight();
    const sig = this.dfm.sig();
    if (sig === this.dfmSig) return;
    this.dfmSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-dfm");
    if (!el) return;
    this.dfm.toggle(el.open);
    const act = document.activeElement as HTMLElement | null, had = el.contains(act);
    const sel = had ? (act!.dataset.dfm ? `[data-dfm="${act!.dataset.dfm}"]` : act!.dataset.dfmLim ? `[data-dfm-lim="${act!.dataset.dfmLim}"]` : "") : "";
    swapOut(el, this.dfm.html());
    if (sel) this.root.querySelector<HTMLElement>(sel)?.focus();
  }

  /** Notes the sections' open state as shown: a redraw may come before the "toggle" event of a click. */
  private keepFolds() {
    const d = this.root.querySelector<HTMLDetailsElement>(".ai-dfm"), f = this.root.querySelector<HTMLDetailsElement>(".ai-fromdrw");
    if (d) this.dfm.toggle(d.open);
    if (f) this.fromDrw.toggle(f.open);
    const e = this.root.querySelector<HTMLDetailsElement>(".ai-enc");
    if (e) this.enc.toggle(e.open);
    const ac = this.root.querySelector<HTMLDetailsElement>(".ai-asmchk");
    if (ac) this.ac.toggle(ac.open);
    const x = this.root.querySelector<HTMLDetailsElement>(".ai-explain"), xo = this.root.querySelector<HTMLDetailsElement>(".ai-xoutline");
    if (x) this.xp.toggle(x.open);
    if (xo) this.xp.setOutline(xo.open);
    const st = this.root.querySelector<HTMLDetailsElement>(".ai-study");
    if (st) this.st.toggle(st.open);
    const it = this.root.querySelector<HTMLDetailsElement>(".ai-intent");
    if (it) this.it.toggle(it.open);
    const co = this.root.querySelector<HTMLDetailsElement>(".ai-cost");
    if (co) {
      this.cost.toggle(co.open);
      const r = co.querySelector<HTMLDetailsElement>(".ai-costrates"), q = co.querySelector<HTMLDetailsElement>(".ai-costqty");
      if (r) this.cost.toggleRates(r.open);
      if (q) this.cost.toggleQty(q.open);
    }
    const li = this.root.querySelector<HTMLDetailsElement>(".ai-light");
    if (li) this.light.toggle(li.open);
  }

  /** Redraws the Lighten my part section alone (`force`), or when what it says changed. */
  private syncLight(force = false) {
    const sig = this.light.sig();
    if (!force && sig === this.lightSig) return;
    this.lightSig = sig;
    if (!this.root.querySelector(".ai-light")) return;
    this.keepFolds();
    // looked up inside: a blur can redraw the panel while keepPlace notes the focus
    keepPlace(this.root, () => { const el = this.root.querySelector(".ai-light"); if (el) swapOut(el, this.light.html()); });
  }

  /** The Lighten my part section's state, for tests. */
  lightState() { return this.light.state(); }

  /** Redraws the Estimate cost section alone (`force`), or when what it says changed. */
  private syncCost(force = false) {
    const sig = this.cost.sig();
    if (!force && sig === this.costSig) return;
    this.costSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-cost");
    if (!el) return;
    this.keepFolds();
    keepPlace(this.root, () => { swapOut(el, this.cost.html()); });
  }

  /** The Estimate cost section's state, for tests. */
  costState() { return this.cost.state(); }
  costCsv() { return this.cost.csvText(); }

  /** Redraws the Tidy up my model section alone (`force`), or when what it says changed. */
  private syncIntent(force = false) {
    const sig = this.it.sig();
    if (!force && sig === this.itSig) return;
    this.itSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-intent");
    if (!el) return;
    this.keepFolds();
    if (force) swapOut(el, this.it.html());
    else keepPlace(this.root, () => { swapOut(el, this.it.html()); });
  }

  /** Opens Tidy up my model and scrolls to it. */
  showIntent() {
    this.keepFolds();
    this.it.show();
    this.syncIntent(true);
    const el = this.root.querySelector<HTMLElement>(".ai-intent");
    el?.scrollIntoView({ block: "start" });
    el?.querySelector<HTMLElement>("summary")?.focus();
  }

  /** The Tidy up my model section's state, for tests. */
  intentState() { return this.it.state(); }

  /** Redraws the Check my study section alone when what it says changed. */
  private syncStudy() {
    const sig = this.st.sig();
    if (sig === this.stSig) return;
    this.stSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-study");
    if (!el) return;
    this.keepFolds();
    keepPlace(this.root, () => { swapOut(el, this.st.html()); });
  }

  /** The Check my study section's state, for tests. */
  studyState() { return this.st.state(); }

  /** Redraws the Explain my model section alone (`force`), or when what it says changed. */
  private syncExplain(force = false, kept = false) {
    const sig = this.xp.sig();
    if (!force && sig === this.xpSig) return;
    this.xpSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-explain");
    if (!el) return;
    if (!kept) this.keepFolds();
    keepPlace(this.root, () => { swapOut(el, this.xp.html()); });
  }

  /** Opens Explain my model and scrolls to it (the What's wrong list's Explain button). */
  showExplain() {
    this.keepFolds();
    this.xp.show();
    this.syncExplain(true, true);
    const el = this.root.querySelector<HTMLElement>(".ai-explain");
    el?.scrollIntoView({ block: "start" });
    el?.querySelector<HTMLElement>("summary")?.focus();
  }

  /** The Explain my model section's state, for tests. */
  explainState() { return this.xp.state(); }

  /** One model call with its own instruction, no script (Explain in words, FR-AI-053). */
  private async ask(system: string, message: string, signal: AbortSignal): Promise<string> {
    const c = loadConfig(), why = notReady(c);
    if (why) throw new Error(t(why));
    const id = c.provider as ProviderId, s = settingsOf(c, id), info = providerInfo(id);
    const key = info.needsKey ? await getKey(id) : "";
    this.host.busy(true);
    try {
      return await chat({ dialect: info.dialect, base: s.base, key }, { system, messages: [{ role: "user", content: message }], model: (s.fast || s.reasoning)! }, fetch.bind(window), signal);
    } catch (e) {
      if (e instanceof ProviderError) throw new Error(t(e.message, e.params));
      throw e;
    } finally { this.host.busy(false); }
  }

  /** Redraws the Board in enclosure section alone (`force`), or when what it depends on changed. */
  private syncEnc(force = false) {
    const sig = this.enc.sig();
    if (!force && sig === this.encSig) return;
    this.encSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-enc");
    if (!el) return;
    this.enc.toggle(el.open);
    keepPlace(this.root, () => { swapOut(el, this.enc.html()); });
  }

  /** Redraws the Check my assembly section alone (`force`), or when what it depends on changed. */
  private syncAsmCheck(force = false) {
    const sig = this.ac.sig();
    if (!force && sig === this.acSig) return;
    this.acSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-asmchk");
    if (!el) return;
    this.ac.toggle(el.open);
    keepPlace(this.root, () => { swapOut(el, this.ac.html()); });
  }

  /** The Check my assembly section's state, for tests. */
  asmCheckState() { return this.ac.state(); }

  /** The Board in enclosure section's state, for tests. */
  enclosureState() { return this.enc.state(); }

  /** Redraws the Part from a drawing section alone (`force`), or when what it depends on changed. */
  private syncFromDrw(force = false) {
    const sig = this.fromDrw.sig();
    if (!force && sig === this.drwSig) return;
    this.drwSig = sig;
    const el = this.root.querySelector<HTMLDetailsElement>(".ai-fromdrw");
    if (!el) return;
    this.fromDrw.toggle(el.open);
    keepPlace(this.root, () => { swapOut(el, this.fromDrw.html()); });
  }

  /** The Part from a drawing section's state, for tests. */
  drawingState() { return this.fromDrw.state(); }

  /** Sends one drawing page to the model with the reading instruction; gives its answer (FR-AI-020). */
  private async readDrawing(picture: string, message: string, signal: AbortSignal): Promise<string> {
    const c = loadConfig(), why = notReady(c);
    if (why) throw new Error(why);
    const id = c.provider as ProviderId, s = settingsOf(c, id), info = providerInfo(id);
    const key = info.needsKey ? await getKey(id) : "";
    this.host.busy(true);
    try {
      return await chat({ dialect: info.dialect, base: s.base, key }, { system: READ_PROMPT, messages: [{ role: "user", content: message, image: picture }], model: (s.reasoning || s.fast)! }, fetch.bind(window), signal);
    } catch (e) {
      if (e instanceof ProviderError) throw new Error(t(e.message, e.params));
      throw e;
    } finally { this.host.busy(false); }
  }

  /** Builds the table as a new part under review with a fixed script: no model, no key (FR-AI-022). */
  private async buildDrawing(table: DrawingTable, file: string): Promise<BuiltFacts | null> {
    if (this.running || this.pending) return null;
    let facts: BuiltFacts | null = null;
    const what = file ? t("Part from {file}", { file }) : t("Part from a drawing");
    this.save(); const from = this.chatKey; this.chatKey = ""; this.cards = []; this.history = []; this.script = "";
    this.cards.push({ who: "you", tx: () => what });
    await this.request([], what, tableScript(table), NO_PICK, { fresh: true, from, once: true, built: b => { facts = b; } });
    return this.pending ? facts : null;
  }

  /** What goes with a request now: the picks (unless × left them out) and the marks drawn on the model. */
  private pickNow(): Pick {
    const base = this.noPick ? NO_PICK : this.host.pick(), marks = this.pen?.marks() ?? [];
    return marks.length ? { ...base, marks } : base;
  }

  /** Drawing on the model is on. */
  get drawing() { return !!this.pen?.on; }
  /** The pen's prompt for the status bar, "" while not drawing. */
  penHint() { return this.pen?.on ? this.pen.state().hint : ""; }
  /** The pen's state, for tests (null before it was first used). */
  drawState() { return this.pen?.state() ?? null; }

  /** Why the pen cannot be used now; "" = it can. */
  private penWhy() {
    if (this.pen?.on) return "";
    return this.host.handleView() ? "" : this.host.blocked() || "Open a part to draw on it";
  }

  /** Speak / Stop listening beside Send (FR-AIV-080); off with the reason where it cannot work. */
  private voiceButtonHtml() {
    const on = this.voice.listening;
    const why = !this.voice.supported ? "This browser cannot turn speech into text. Use Chrome, Edge or Safari" : on ? "" : notReady(loadConfig()) ? "Set up the Assistant first" : this.running ? "Wait for the answer first" : "";
    const tip = why ? t(why) : on ? t("Stop listening") : t("Speak the request. Points and marks you make on the model while speaking go in where you are in the sentence");
    return `<button type="button" class="btn small ai-voicebtn" data-ai="voice" aria-pressed="${on}"${why ? ` aria-disabled="true" aria-description="${esc(tip)}"` : ""} title="${esc(tip)}">${on ? t("Stop listening") : t("Speak")}</button>`;
  }

  /** What listening is doing, or why it stopped (FR-AIV-081, FR-AIV-084). */
  private voiceStatusHtml() {
    const on = this.voice.listening;
    const text = on ? t("Listening. Click the model while you say \"here\": each point goes in where you are in the sentence. Your browser's speech service turns the speech into text") : this.voiceWhy ? t(this.voiceWhy) : "";
    return `<p class="ai-voice${on ? " on" : this.voiceWhy ? " bad" : ""}" role="status" data-v="aivoice">${esc(text)}</p>`;
  }

  /** Listening started or stopped: the button, the status line and the draw bar follow. */
  private syncVoice() {
    const b = this.root.querySelector("[data-ai=voice]"), st = this.root.querySelector("[data-v=aivoice]");
    if (b) {
      const had = document.activeElement === b;
      swapOut(b, this.voiceButtonHtml());
      if (had) this.root.querySelector<HTMLElement>("[data-ai=voice]")?.focus();
    }
    if (st) swapOut(st, this.voiceStatusHtml());
    this.pen?.syncVoice();
  }

  /** Speak pressed: listening starts after what the box holds, and the pen comes on so points can be made. */
  private toggleVoice() {
    if (this.voice.listening) { this.voice.stop(); return; }
    if (!this.voice.supported) { toast(t("This browser cannot turn speech into text. Use Chrome, Edge or Safari"), "warn"); return; }
    if (this.running) return;
    if (notReady(loadConfig())) { toast(t("Set up the Assistant first"), "warn"); return; }
    this.voiceWhy = "";
    if (!this.voice.start(this.draft)) return;
    if (!this.pen?.on && !this.penWhy()) { this.penFor()?.start("point"); this.syncContext(); }
  }

  /** Turns the pen on or off (FR-AIV-010). */
  togglePen() {
    if (this.pen?.on) { this.pen.done(); return; }
    const why = this.penWhy();
    if (why) { toast(t(why), "warn"); return; }
    this.penFor()?.start();
    this.syncContext();
  }

  /** The pen, made the first time it is needed (drawing or a dropped picture). */
  private penFor(): AiDraw | null {
    const view = this.host.handleView();
    if (!view) return null;
    this.pen ??= new AiDraw({
      viewer: view.viewer,
      shown: () => this.host.handleView()?.shown() ?? null,
      owner: face => this.host.owner(face),
      changed: () => this.syncContext(),
      ended: () => { this.syncContext(); this.root.querySelector<HTMLElement>("[data-ai=draw]")?.focus(); },
      added: m => this.voice.point(m),
      voice: { supported: () => this.voice.supported, listening: () => this.voice.listening, toggle: () => this.toggleVoice() },
    });
    return this.pen;
  }

  /** A picture file dropped on the view at (x, y): it goes on the face there (AIV7, FR-AIV-070). */
  async dropPicture(file: File, x: number, y: number): Promise<boolean> {
    const why = this.penWhy();
    if (why) { toast(t(why), "warn"); return false; }
    let pic: Picture;
    try { pic = await loadPicture(file); } catch (err) { toast(t((err as Error).message), "warn"); return false; }
    const pen = this.penFor();
    if (!pen) return false;
    if (!pen.dropAt({ clientX: x, clientY: y }, pic)) {
      if (pen.images().length >= MAX_PICTURES) toast(t("At most {n} pictures go with one request. Remove one first", { n: MAX_PICTURES }), "warn");
      else toast(t("Drop the picture on a face of the part"), "warn");
      return false;
    }
    this.syncContext();
    this.root.querySelector<HTMLElement>("#ai-q")?.focus();
    return true;
  }

  /** Ctrl+V of a picture in the Assistant: the Picture tool waits for a click on the face it is for. */
  private pastePicture(e: ClipboardEvent) {
    const item = [...(e.clipboardData?.items ?? [])].find(i => i.kind === "file" && isPictureFile("", i.type));
    const file = item?.getAsFile();
    if (!file) return;
    e.preventDefault();
    const why = this.penWhy();
    if (why) { toast(t(why), "warn"); return; }
    loadPicture(file).then(pic => {
      const pen = this.penFor();
      if (!pen) return;
      if (pen.images().length >= MAX_PICTURES) { toast(t("At most {n} pictures go with one request. Remove one first", { n: MAX_PICTURES }), "warn"); return; }
      pen.hold({ ...pic, name: file.name && file.name !== "image.png" ? file.name : t("Pasted picture") });
      this.syncContext();
    }, err => toast(t((err as Error).message), "warn"));
  }

  /** Removes every mark (the × on the marks chip, Keep, a new conversation, another document). */
  private dropMarks() { if (this.pen?.marks().length) this.pen.clear(true); }

  /** The handles on the model, for tests (null when none are shown). */
  handleState() { return this.handles?.state() ?? null; }
  /** The manufacturability section's state, for tests. */
  dfmState() { return this.dfm.state(); }

  private card(k: Card) {
    const head = { you: t("You"), ai: t("Assistant"), fail: t("Not applied"), info: "" }[k.who];
    const marks = k.pick?.marks ?? [];
    const with_ = (k.pick && pickCount(k.pick) ? `<span class="ai-with">${esc(t("With {what} picked", { what: pickLabel(k.pick) }))}</span>` : "")
      + (marks.length ? `<span class="ai-with">${esc(t("With {what}", { what: marksLabel(marks) }))}</span>` : "")
      + (k.pic ? `<span class="ai-with">${esc(t("With a picture of the view"))}</span>` : "");
    const body = k.rem ? this.remarksHtml(k) : esc(k.tx ? k.tx() : k.text ?? "");
    const live = k.rem && k === this.pinCard && this.pins;
    const tog = live ? `<button type="button" class="btn small ai-pinstog" data-ai="pins" aria-pressed="${!this.pinsHidden}">${this.pinsHidden ? t("Show pins") : t("Hide pins")}</button>` : "";
    return `<div class="ai-card ai-${k.who}">${head ? `<span class="ai-by">${head}</span>` : ""}<p${k.tx ? "" : ' translate="no"'}>${body}</p>${with_}${tog}</div>`;
  }

  /** An answer with its places as chips: numbered like the pins on the model (AIV5). Older answers keep plain labels. */
  private remarksHtml(k: Card) {
    const live = k === this.pinCard && this.pins;
    return k.rem!.parts.map(p => {
      if (!("pin" in p)) return esc(p.text);
      const n = `<span class="ai-pinn" aria-hidden="true">${p.pin}</span>`;
      if (!live) return `<span class="ai-pinref old">${n}${esc(p.text)}</span>`;
      const on = this.pins!.placed(p.pin);
      const pin = k.rem!.pins.find(x => x.n === p.pin);
      return `<button type="button" class="ai-pinref" data-ai-pin="${p.pin}"${on ? "" : ` aria-disabled="true" aria-description="${esc(t("Not on the model now"))}"`} title="${esc(on ? pin?.remark ?? "" : t("Not on the model now"))}">${n}${esc(p.text)}</button>`;
    }).join("");
  }

  /** What goes with the next request: the part, the picks (× leaves them out), its size (FR-AI-005, FR-AI-011). */
  private chipsHtml() {
    const doc = this.host.doc(), pick = this.pickNow(), n = pickCount(pick), nm = pick.marks?.length ?? 0;
    const part = doc ? `<span class="ai-chip" translate="no" title="${esc(t("The open part goes with the request"))}">${esc(this.host.partName())}</span>` : `<span class="ai-chip muted">${t("No part open: a new one will be made")}</span>`;
    const picks = n ? `<span class="ai-chip ai-pickchip"><span>${esc(pickLabel(pick))}</span><button type="button" class="ai-chipx" data-ai="unpick" aria-label="${esc(t("Leave out the picks"))}" title="${esc(t("Leave out the picks"))}">×</button></span>` : "";
    const marks = nm ? `<span class="ai-chip ai-markchip"><span>${esc(marksLabel(pick.marks!))}</span><button type="button" class="ai-chipx" data-ai="unmark" aria-label="${esc(t("Remove the marks"))}" title="${esc(t("Remove the marks"))}">×</button></span>` : "";
    const penOn = !!this.pen?.on, penWhy = this.penWhy();
    const pen = `<button type="button" class="ai-chip ai-penchip" data-ai="draw" aria-pressed="${penOn}"${penWhy ? ` aria-disabled="true" aria-description="${esc(t(penWhy))}"` : ""} title="${esc(penWhy ? t(penWhy) : penOn ? t("Stop drawing on the model") : t("Draw on the model to show where: points, circle, line, rectangle, free line, a lasso round an area, or a picture on a face"))}">${penOn ? t("Drawing…") : t("Draw")}</button>`;
    const on = !!loadConfig().picture;
    const pic = `<button type="button" class="ai-chip ai-picchip" data-ai="pic" aria-pressed="${on}" title="${esc(on ? t("A picture of the view goes with the request. Click to send only names, sizes and picks") : t("Only names, sizes, variables and picks go to the provider. Click to send a picture of the view too"))}">${on ? t("Picture: on") : t("Picture: off")}</button>`;
    return `<div class="ai-chips" role="group" aria-label="${esc(t("Sent with your request"))}">${part}${picks}${marks}${pen}${pic}<span class="ai-tokens muted" data-v="aitokens">${esc(this.tokensText(pick))}</span></div>`;
  }

  private tokensText(pick: Pick) {
    const doc = this.host.doc();
    const chars = systemPrompt(decls(), doc ? partFacts(doc) : null).length + pickText(pick).length
      + this.history.reduce((a, m) => a + m.content.length, 0) + this.draft.length;
    const pics = (loadConfig().picture ? 1 : 0) + (pick.marks ?? []).filter(m => m.kind === "picture").length;
    return t("About {n} tokens", { n: (tokenEstimate(chars) + pics * PICTURE_TOKENS).toLocaleString() });
  }

  /** Redraws the chips only (picks changed in the view), keeping focus where it is. */
  syncContext() {
    this.syncDoc();
    const el = this.root.querySelector(".ai-chips");
    if (!el) return;
    const had = el.contains(document.activeElement);
    swapOut(el, this.chipsHtml());
    if (had) this.focus();
  }

  private reviewHtml(p: Pending) {
    const vars = p.vars.length ? `<fieldset class="ai-params"><legend>${t("Parameters")}</legend>
  ${p.vars.map(v => `<label class="ai-param${this.hotVar === v.name ? " hot" : ""}"${this.handles?.has(v.name) ? ` data-hdlrow="${esc(v.name)}"` : ""}><span translate="no">${esc(v.name)}</span><input data-ai-var="${esc(v.name)}" value="${esc(v.expr)}" aria-describedby="ai-pbad-${esc(v.name)}" spellcheck="false" translate="no" /><span class="ai-pbad" id="ai-pbad-${esc(v.name)}" role="alert"></span></label>`).join("")}
  <button class="btn small" data-ai="reset">${t("Reset values")}</button></fieldset>` : "";
    return `<section class="ai-review" aria-label="${esc(t("Review the result"))}">
  <p><strong>${t("Review")}:</strong> <span translate="no">${esc(p.label)}</span></p>
  ${p.variants && p.variants.list.length > 1 ? this.optionsHtml(p.variants) : ""}
  ${p.isNew ? "" : `<label class="ai-ghost">${t("Shape before")} <input type="range" min="0" max="80" step="5" value="${this.ghostOn}" data-ai="ghost" aria-valuetext="${this.ghostOn} %" /></label>`}
  ${vars}
  ${this.handles ? `<p class="ai-hdlstatus" role="status" data-v="aihdl">${esc(this.hdlStatus())}</p>` : ""}
  <div class="row"><button class="btn small primary" data-ai="keep">${t("Keep")} <kbd>Enter</kbd></button><button class="btn small" data-ai="discard">${t("Discard")} <kbd>Esc</kbd></button></div>
</section>`;
  }

  /** The options side by side: pictures in a radio group, the one on the model checked (FR-AIV-031/032). */
  private optionsHtml(set: VariantSet) {
    const first = set.list.findIndex(v => v.ok);
    const tab = set.sel >= 0 ? set.sel : first;
    const cards = set.list.map((v, k) => {
      const on = k === set.sel;
      const pic = v.ok && v.picture ? `<img src="${v.picture}" alt="" width="96" height="72" />` : `<span class="ai-optnopic" aria-hidden="true">${v.ok ? "" : "×"}</span>`;
      const sub = v.ok ? `${t("Volume")} ${fmtVol(v.volume ?? 0)}` : t("Did not build: {error}", { error: t(v.error ?? "") });
      return `<button type="button" class="ai-variant${on ? " on" : ""}${v.ok ? "" : " bad"}" role="radio" aria-checked="${on}" ${v.ok ? "" : 'aria-disabled="true" '}tabindex="${k === tab ? 0 : -1}" data-ai-opt="${k}">${pic}<span class="ai-optt"><b>${k + 1}</b> ${/^Option \d+$/.test(v.title) ? esc(t("Option {k}", { k: k + 1 })) : `<span translate="no">${esc(v.title)}</span>`}</span><span class="ai-opts">${esc(sub)}</span></button>`;
    }).join("");
    return `<div class="ai-variants" role="radiogroup" aria-label="${esc(t("Options"))}">${cards}</div>
  <p class="ai-opthint">${t("Click an option, or press its number, to see it on the model")}</p>`;
  }

  private click(e: Event) {
    const opt = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-opt]");
    if (opt) { void this.choose(+opt.dataset.aiOpt!); return; }
    if (this.xp.click(e)) return;
    if (this.it.click(e)) return;
    if (this.st.click(e)) return;
    if (this.dfm.click(e)) return;
    if (this.cost.click(e)) return;
    if (this.light.click(e)) return;
    if (this.ac.click(e)) return;
    if (this.enc.click(e)) return;
    if (this.fromDrw.click(e)) return;
    const sl = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-slash]");
    if (sl) { this.takeSlash(sl.dataset.aiSlash!); return; }
    const pc = (e.target as HTMLElement).closest<HTMLElement>("[data-ai-pin]");
    if (pc) { this.flashPin(+pc.dataset.aiPin!); return; }
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-ai]");
    if (!b || (b as HTMLButtonElement).disabled) return;
    const a = b.dataset.ai;
    if (a === "send") void this.send();
    else if (a === "unpick") { this.noPick = true; this.syncContext(); this.focus(); }
    else if (a === "unmark") { this.dropMarks(); this.syncContext(); this.focus(); }
    else if (a === "draw") this.togglePen();
    else if (a === "voice") { if (b.getAttribute("aria-disabled") === "true") toast(b.getAttribute("aria-description") ?? "", "warn"); else this.toggleVoice(); }
    else if (a === "stop") this.stop();
    else if (a === "settings") this.host.settings();
    else if (a === "new") this.clear();
    else if (a === "pins") this.togglePins();
    else if (a === "pic") this.togglePicture();
    else if (a === "keep") this.keep();
    else if (a === "discard") void this.discard();
    else if (a === "reset") this.resetVars();
    else if (a === "copy") void navigator.clipboard?.writeText(this.codeNow()).then(() => toast(t("Script copied"), "success"), () => {});
    else if (a === "runedit") void this.runEdit();
  }

  private key(e: KeyboardEvent) {
    if (this.st.key(e)) return;
    if (this.it.key(e)) return;
    if (this.cost.key(e)) return;
    if (this.light.key(e)) return;
    const el = e.target as HTMLElement;
    const sug = el.id === "ai-q" ? slashMatches(this.draft) : [];
    if (sug.length && !e.isComposing) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); this.slashAt = (this.slashAt + (e.key === "ArrowDown" ? 1 : sug.length - 1)) % sug.length; this.syncSlash(); return; }
      if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); this.takeSlash(sug[Math.min(this.slashAt, sug.length - 1)].name); return; }
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.draft = ""; (el as HTMLTextAreaElement).value = ""; this.syncSlash(); return; }
    }
    if (el.id === "ai-q" && e.key === "Escape" && this.voice.listening) { e.preventDefault(); e.stopPropagation(); this.voice.stop(); return; }
    if (el.id === "ai-q" && e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!this.running) void this.send(); return; }
    if (e.key === "Escape" && this.running) { e.preventDefault(); e.stopPropagation(); this.stop(); return; }
    if (this.pending && e.key === "Escape" && el.tagName !== "TEXTAREA") { e.preventDefault(); e.stopPropagation(); void this.discard(); return; }
    if (this.pending && e.key === "Enter" && el.closest(".ai-review") && el.tagName === "BUTTON") return; // the button itself
    if (el.dataset.aiVar && e.key === "Enter") { e.preventDefault(); this.takeVar(el as HTMLInputElement); return; }
    if (el.dataset.aiOpt != null && this.optionKey(e, +el.dataset.aiOpt)) return;
    if (el.tagName !== "TEXTAREA" && el.tagName !== "INPUT" && this.digitKey(e)) return;
  }

  /** Arrows move between the options that built and show the one reached (radio group). */
  private optionKey(e: KeyboardEvent, k: number): boolean {
    const set = this.pending?.variants;
    if (!set) return false;
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step && e.key !== "Home" && e.key !== "End") return false;
    e.preventDefault();
    const ok = set.list.map((v, i) => v.ok ? i : -1).filter(i => i >= 0);
    let to: number;
    if (e.key === "Home") to = ok[0];
    else if (e.key === "End") to = ok[ok.length - 1];
    else { const at = Math.max(0, ok.indexOf(k)); to = ok[(at + step + ok.length) % ok.length]; }
    void this.choose(to);
    return true;
  }

  /** 1 to 4 picks that option while options are under review. */
  private digitKey(e: KeyboardEvent): boolean {
    const set = this.pending?.variants;
    if (!set || set.list.length < 2 || e.ctrlKey || e.metaKey || e.altKey || !/^[1-4]$/.test(e.key)) return false;
    const k = +e.key - 1;
    if (k >= set.list.length) return false;
    e.preventDefault();
    if (!set.list[k].ok) { toast(t("Option {k} did not build", { k: k + 1 }), "warn"); return true; }
    void this.choose(k);
    return true;
  }

  /** Keys while the review is up and focus is outside the panel (the view): Enter keeps, Esc discards. */
  reviewKey(e: KeyboardEvent): boolean {
    if (!this.pending || this.running) return false;
    if (e.key === "Enter") { this.keep(); return true; }
    if (e.key === "Escape") { void this.discard(); return true; }
    return this.digitKey(e);
  }

  private input(e: Event) {
    if (this.st.input(e)) return;
    if (this.it.input(e)) return;
    const el = e.target as HTMLInputElement;
    if (el.id === "ai-q") {
      // Typing while listening: the typed text wins and listening stops (FR-AIV-083).
      if (this.voice.listening) { const v = el.value; this.voice.stop(); el.value = v; }
      this.draft = el.value;
      this.slashAt = 0;
      this.syncSlash();
      const tk = this.root.querySelector("[data-v=aitokens]");
      if (tk) tk.textContent = this.tokensText(this.pickNow());
    }
    else if (el.dataset.ai === "ghost") { this.ghostOn = +el.value; el.setAttribute("aria-valuetext", `${el.value} %`); this.host.ghostOpacity(this.ghostOn / 100); }
  }

  private change(e: Event) {
    if (this.dfm.change(e)) return;
    if (this.cost.change(e)) return;
    if (this.light.change(e)) return;
    if (this.enc.change(e)) return;
    if (this.fromDrw.change(e)) return;
    const el = e.target as HTMLInputElement;
    if (el.dataset.aiVar) this.takeVar(el);
  }

  private takeVar(el: HTMLInputElement) {
    const name = el.dataset.aiVar!, p = this.pending, bad = this.root.querySelector(`#ai-pbad-${CSS.escape(name)}`);
    if (!p) return;
    const v = p.vars.find(x => x.name === name);
    if (!v || v.expr === el.value.trim()) return;
    this.handles?.noteSet(name);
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
    const v = this.varAt;
    this.stage = v ? t(VSTAGE[s], { k: v[0], n: v[1] }) : t(STAGE[s], { n, max: MAX_REPAIRS });
    const el = this.root.querySelector("[data-v=aistage]");
    if (el) el.textContent = this.stage;
  }

  /** Sends the composer's text (FR-AI-010); `given` = the picks a right-click or the quick prompt names. */
  async send(text = this.draft.trim(), given?: Pick, more: Ask = {}) {
    // Sending ends listening; what was still being heard is kept (FR-AIV-083).
    if (this.voice.listening) { this.voice.stop(); if (!given) text = this.draft.trim(); }
    if (!text || this.running) return;
    const sl = more.extra ? null : parseSlash(text), ask: Ask = { ...more };
    if (sl && !("cmd" in sl)) {
      // A command that cannot run stays in the box to be put right.
      const tx = "unknown" in sl ? () => t("There is no command /{name}. Type / to see the commands", { name: sl.unknown }) : () => t("Type the request after /{name}", { name: sl.missing.name });
      this.cards.push({ who: "info", tx });
      this.render(); this.focus(); return;
    }
    if (sl) {
      const n = sl.cmd.name;
      if (n === "help" || n === "picture" || n === "clear") {
        if (!given) this.draft = "";
        if (n === "help") { this.cards.push({ who: "info", tx: () => SLASH.map(c => `/${c.name}: ${t(c.help)}`).join("\n") }); this.render(); this.focus(); }
        else if (n === "picture") this.togglePicture(true);
        else this.clear();
        return;
      }
      text = sl.rest;
      if (n === "new") ask.fresh = true;
      else ask.force = n === "fast" ? "fast" : "reasoning";
    }
    const pick = ask.fresh ? NO_PICK : given ?? this.pickNow();
    const why = notReady();
    if (why) {
      // Typed in the box: the reason goes beside it and the text stays (a toast is gone before the set-up is done).
      if (given || more.extra) toast(t(why), "warn");
      else { this.unsent = true; this.render(); this.focus(); this.root.querySelector(".ai-sendrow")?.scrollIntoView({ block: "nearest" }); }
      return;
    }
    if (this.pending) this.keep();
    const blocked = ask.fresh ? "" : this.host.blocked();
    if (blocked) { this.cards.push({ who: "info", tx: () => t(blocked) }); this.render(); return; }
    if (!given && !more.extra) this.draft = "";
    this.noPick = false;
    const image = loadConfig().picture && !ask.fresh ? await this.host.picture().catch(() => null) : null;
    // /new starts the new part's own conversation: the open part's is left as it is.
    if (ask.fresh) { this.save(); ask.from = this.chatKey; this.chatKey = ""; this.cards = []; this.history = []; this.script = ""; }
    this.cards.push({ who: "you", text, pick, pic: !!image });
    // Pictures dropped on faces go even with the picture of the view off: the user chose to send them (AIV7).
    const images = ask.fresh ? [] : this.pen?.images() ?? [];
    await this.request(turnMessages(this.history, text, image ?? undefined, images.length ? images : undefined), text, undefined, pick, ask);
  }

  /** Suggestions while the box holds "/" and the start of a command (FR-AI-016). */
  private slashHtml() {
    const sug = slashMatches(this.draft);
    if (!sug.length) return `<ul class="ai-slash" id="ai-slash" hidden></ul>`;
    const at = Math.min(this.slashAt, sug.length - 1);
    return `<ul class="ai-slash" id="ai-slash" role="listbox" aria-label="${esc(t("Commands"))}">${sug.map((c, i) => `<li role="option" aria-selected="${i === at}"><button type="button" tabindex="-1" data-ai-slash="${c.name}"><kbd translate="no">/${c.name}</kbd> ${esc(t(c.help))}</button></li>`).join("")}</ul>`;
  }

  private syncSlash() {
    const el = this.root.querySelector("#ai-slash");
    if (el) swapOut(el, this.slashHtml());
    const q = this.root.querySelector("#ai-q");
    if (slashMatches(this.draft).length) q?.setAttribute("aria-controls", "ai-slash"); else q?.removeAttribute("aria-controls");
  }

  private takeSlash(name: string) {
    const c = SLASH.find(x => x.name === name);
    if (!c) return;
    if (!c.args) { this.draft = ""; void this.send(`/${name}`); return; }
    this.draft = `/${name} `;
    const q = this.root.querySelector<HTMLTextAreaElement>("#ai-q");
    if (q) { q.value = this.draft; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    this.syncSlash();
  }

  /** The picture switch: on = a picture of the view goes with each request, off = the metadata-only lock. */
  private togglePicture(say = false) {
    const c = loadConfig();
    if (c.picture) delete c.picture; else c.picture = true;
    saveConfig(c);
    if (say) this.cards.push({ who: "info", tx: () => c.picture ? t("A picture of the view now goes with each request") : t("Pictures stay here: only names, sizes, variables and picks go") });
    this.render();
    this.root.querySelector<HTMLElement>(say ? "#ai-q" : "[data-ai=pic]")?.focus();
  }

  /** Forgets this document's conversation. */
  private clear() {
    if (this.running) return;
    this.cards = []; this.history = []; this.script = ""; this.stage = "";
    this.stopPins();
    this.dropMarks();
    dropChat(localStorage, this.chatKey);
    this.render(); this.focus();
  }

  /** Keeps the conversation with its document in this browser (FR-AI-017). */
  private save(key = this.chatKey) {
    if (!key) return;
    const cards = this.cards.filter(k => (k.who === "you" || k.who === "ai") && k.text != null).map(k => ({ who: k.who as "you" | "ai", text: k.text!, ...(k.pick && pickCount(k.pick) ? { pick: k.pick } : {}) }));
    saveChat(localStorage, key, { cards, history: this.history, script: this.script, at: Date.now() });
  }

  private restore(key: string) {
    const c = loadChat(localStorage, key);
    this.cards = c ? c.cards.map(k => ({ ...k })) : [];
    this.history = c ? c.history : [];
    this.script = c?.script ?? "";
    this.stage = "";
  }

  /** An answer card; places it names in square brackets become pins on the model (`show` = at once). */
  private answerCard(text: string, doc: PartDoc | null, pick: Pick, show = true) {
    const shown = this.host.handleView()?.shown();
    const known: Known = {
      features: [...(doc?.features ?? []), ...(this.host.doc()?.features ?? []).filter(f => !doc?.features.some(g => g.id === f.id))]
        .map(f => ({ id: f.id, name: f.name })),
      marks: (pick.marks ?? []).map(m => m.n),
      ...(shown ? { faces: new Set(shown.names) } : {}),
    };
    const rem = parseRemarks(text, known, r => this.pinLabel(r, doc));
    const card: Card = { who: "ai", text, ...(rem.pins.length ? { rem } : {}) };
    this.cards.push(card);
    if (show && card.rem) this.showPins(card, pick);
    return card.rem ? card : null;
  }

  /** Words for a pin's place: the feature's name, "Mark 2", or a face as its feature's name. */
  private pinLabel(r: PinRef, doc: PartDoc | null = this.host.doc()) {
    if (r.kind === "feature") return r.name;
    if (r.kind === "mark") return t("Mark {n}", { n: r.n });
    const id = this.host.owner(r.face) ?? r.face.split(":")[0];
    const f = doc?.features.find(x => x.id === id);
    return f ? t("{name} face", { name: f.name }) : t("A face");
  }

  private showPins(card: Card, pick: Pick) {
    this.stopPins();
    const view = this.host.handleView();
    if (!view || !card.rem?.pins.length) return;
    this.pinCard = card;
    this.pins = new AiPins({
      viewer: view.viewer,
      doc: () => this.host.doc(),
      shown: () => this.host.handleView()?.shown() ?? null,
      chip: n => { const c = this.root.querySelector<HTMLElement>(`[data-ai-pin="${n}"]`); c?.scrollIntoView({ block: "nearest" }); c?.classList.remove("lit"); void c?.offsetWidth; c?.classList.add("lit"); },
      label: p => this.pinLabel(p.ref),
    }, card.rem.pins, pick.marks ?? []);
    this.pins.setHidden(this.pinsHidden);
  }

  private stopPins() { this.pins?.stop(); this.pins = null; this.pinCard = null; }

  /** Chips follow the pins: one whose place left the model says so. */
  private syncPinChips() {
    if (!this.pins) return;
    for (const c of this.root.querySelectorAll<HTMLElement>("[data-ai-pin]")) {
      const on = this.pins.placed(+c.dataset.aiPin!);
      if (on) { c.removeAttribute("aria-disabled"); c.removeAttribute("aria-description"); }
      else { c.setAttribute("aria-disabled", "true"); c.setAttribute("aria-description", t("Not on the model now")); c.title = t("Not on the model now"); }
    }
  }

  private flashPin(n: number) {
    if (!this.pins) return;
    if (this.pinsHidden) { this.pinsHidden = false; this.pins.setHidden(false); this.render(); }
    if (!this.pins.flash(n)) toast(t("Pin {n} is not on the model now", { n }), "warn");
  }

  private togglePins() {
    this.pinsHidden = !this.pinsHidden;
    this.pins?.setHidden(this.pinsHidden);
    this.render();
    this.root.querySelector<HTMLElement>("[data-ai=pins]")?.focus();
  }

  /** The pins on the model, for tests (null when none). */
  pinState() { return this.pins?.state() ?? null; }

  /** The open document changed: its own conversation comes back (not while a request runs or waits for review). */
  syncDoc() {
    this.handles?.rebuilt();
    if (this.pins) { this.pins.rebuilt(); this.syncPinChips(); }
    this.syncDfm();
    if (this.running || this.pending) return;
    const key = this.host.doc()?.id ?? "";
    if (key === this.chatKey) return;
    this.pen?.done();
    this.stopPins();
    this.dropMarks();
    this.save();
    this.chatKey = key;
    this.restore(key);
    this.render();
  }

  private async request(messages: ChatMessage[], text: string, script?: string, pick: Pick = NO_PICK, ask: Ask = {}) {
    // A fixed script (Run my edit, Build part) needs no provider.
    const c = loadConfig(), id = c.provider as ProviderId | undefined;
    const s = id ? settingsOf(c, id) : null, info = id ? providerInfo(id) : null;
    const doc = ask.fresh ? null : this.host.doc();
    const which = pickModel(text, !!doc, ask.force);
    const model = s ? (which === "fast" ? s.fast || s.reasoning : s.reasoning || s.fast)! : "";
    const ac = new AbortController();
    this.running = ac;
    this.stopPins();
    this.host.busy(true);
    this.render();
    this.root.querySelector<HTMLElement>("[data-ai=stop]")?.focus();
    const kept: { k: ModelKernel | null } = { k: null };
    const k = async () => (kept.k ??= await this.host.kernel());
    try {
      const key = !script && id && info?.needsKey ? await getKey(id) : "";
      const many = script || ask.once ? 0 : variantCount(text);
      const system = systemPrompt(decls(), doc ? partFacts(doc) : null) + pickText(pick) + (ask.extra ?? "") + (many ? variantPrompt(many) : "");
      let shown: PartData | null = null;
      const target = info && s ? { dialect: info.dialect, base: s.base, key } : null;
      const deps = {
        chat: script ? async () => "```js\n" + script + "\n```" : (msgs: ChatMessage[], signal?: AbortSignal) => chat(target!, { system, messages: msgs, model }, fetch.bind(window), signal),
        run: async (code: string, signal?: AbortSignal) => {
          const r = runInSandbox({ code, doc: ask.fresh ? null : this.host.doc(), version: this.host.version, limit: AI_LIMIT_S, log: () => {}, kernel: k, selection: pickSelection(pick) });
          signal?.addEventListener("abort", () => r.stop());
          const d = await r.done;
          return { ok: d.ok && !d.asm, doc: d.doc, isNew: d.isNew, error: d.asm ? "The assistant works on parts" : d.error, line: d.line, stopped: d.stopped === "user" };
        },
        check: async (d: PartDoc) => {
          const r = await (await k()).rebuild(d, d.color ?? [0.62, 0.66, 0.72]);
          if (!r) return { ok: false, errors: [{ feature: "", message: "The build was replaced by a newer one" }], volume: 0 };
          const b = buildInfo(d, r);
          shown = r.data ?? null;
          ask.built?.({ box: b.box ? [0, 1, 2].map(i => b.box!.max[i] - b.box!.min[i]) : null, volume: b.volume, failed: b.errors.map(x => x.feature), features: d.features.map(f => f.name) });
          return { ok: b.ok, errors: b.errors, volume: b.volume };
        },
        onStage: (st: Stage, n: number) => this.setStage(st, n),
        signal: ac.signal,
        repairs: ask.once ? 0 : undefined,
      };
      if (many) {
        this.varAt = [1, many];
        const vr = await assistVariants(messages, many, { ...deps, repairs: 1, picture: () => (shown ? partThumb(shown) : null), onVariant: (k, n) => { if (k < n) this.varAt = [k + 1, n]; } });
        this.varAt = null;
        this.history = vr.history.map(({ role, content }) => ({ role, content }));
        if (vr.stopped) { this.cards.push({ who: "info", tx: () => t("Stopped: nothing was changed") }); return; }
        const good = vr.variants.filter(v => v.ok);
        if (!good.length) {
          this.cards.push({ who: "fail", tx: () => t("None of the options built: {error}. Nothing was changed.", { error: t(vr.error ?? "") }) });
          return;
        }
        if (vr.note) this.cards.push({ who: "ai", text: vr.note });
        const sel = vr.variants.indexOf(good[0]), label = stepLabel(text);
        const set: VariantSet = { list: vr.variants, sel, ask, label };
        this.script = good[0].script;
        if (!this.place(good[0].doc!, good[0].isNew, this.variantLabel(set), ask, good[0].script, good[0].volume ?? 0, set)) return;
        const all = vr.variants.length;
        this.cards.push({ who: "info", tx: () => good.length < all ? t("Built {ok} of {n} options. Pick one to see it on the model, then keep it.", { ok: good.length, n: all }) : t("Built {n} options. Pick one to see it on the model, then keep it.", { n: all }) });
        return;
      }
      const res = await assist(messages, deps);
      this.history = res.history.map(({ role, content }) => ({ role, content }));
      this.script = res.script || this.script;
      if (res.stopped) { this.cards.push({ who: "info", tx: () => t("Stopped: nothing was changed") }); return; }
      // Words only (a question): nothing is built, places it names get pins (AIV5).
      if (res.talk) { this.answerCard(res.note ?? "", this.host.doc(), pick); return; }
      if (!res.ok || !res.doc) {
        this.cards.push({ who: "fail", tx: () => t("No working result after {n} tries: {error}. Nothing was changed. The last script is below.", { n: res.tries.length, error: t(res.error ?? "") }) });
        return;
      }
      const said = res.note ? this.answerCard(res.note, res.doc, pick, false) : null;
      if (!this.place(res.doc, res.isNew, stepLabel(text), ask, res.script, res.volume ?? 0)) return;
      if (said) this.showPins(said, pick);
      this.cards.push({ who: "info", tx: () => res.tries.length > 1 ? t("Built after {n} tries. Keep it or discard it.", { n: res.tries.length }) : t("Built. Keep it or discard it.") });
    } catch (e) {
      const m = () => e instanceof ProviderError ? t(e.message, e.params) : (e as Error).message;
      this.cards.push({ who: "fail", tx: m });
    } finally {
      kept.k?.stop(false);
      this.running = null;
      this.varAt = null;
      if (ask.fresh && !this.pending) {
        // /new made nothing: the open part's conversation comes back with what was said.
        const said = this.cards.filter(k => k.who === "info" || k.who === "fail");
        this.chatKey = ask.from ?? "";
        this.restore(this.chatKey);
        this.cards.push(...said);
      }
      this.save();
      this.stage = "";
      this.host.busy(false);
      this.render();
      (this.root.querySelector<HTMLElement>("[data-ai=keep]") ?? this.root.querySelector<HTMLElement>("#ai-q"))?.focus();
    }
  }

  /** "AI: …" with the option's title, for the undo step. */
  private variantLabel(v: VariantSet) {
    const x = v.list[v.sel];
    return `${v.label} · ${x.title}`.slice(0, 80);
  }

  /** Puts a result on the part for review: one undo step, ghost of the shape before, handles (FR-AI-012). */
  private place(doc: PartDoc, made: boolean | undefined, label: string, ask: Ask, script: string, volume: number, variants?: VariantSet, prevKey0?: string): boolean {
    const before = ask.fresh ? null : this.host.doc();
    const isNew = !!made || !before;
    if (!isNew && !this.swapping) this.host.ghost(true);
    const prevKey = prevKey0 ?? (ask.fresh ? ask.from ?? "" : this.chatKey);
    if (isNew && !ask.fresh) this.save();
    const mark = isNew ? null : this.host.mark();
    if (!this.host.apply(doc, isNew, label)) {
      this.host.ghost(false);
      this.cards.push({ who: "fail", tx: () => t(this.host.blocked() || "Close the open command or sketch first") });
      return false;
    }
    if (!isNew) this.host.ghostOpacity(this.ghostOn / 100);
    // A new part has no step before it: parameter edits made during the review join one step after it.
    const after = isNew ? this.host.mark() : null;
    const vars = varChanges(isNew ? [] : before?.vars, doc.vars).map(v => ({ ...v }));
    // The conversation goes on with the new part; Discard gives it back to the one before.
    if (isNew) this.chatKey = this.host.doc()?.id ?? "";
    this.pending = { prevKey, fresh: ask.fresh, label, mark, after, isNew, vars, start: Object.fromEntries(vars.map(v => [v.name, v.expr])), script, volume, variants };
    this.startHandles();
    return true;
  }

  /** Shows another option on the model in place of the one under review (FR-AIV-032). */
  async choose(k: number) {
    const p = this.pending, set = p?.variants, v = set?.list[k];
    if (!p || !set || !v?.ok || !v.doc || k === set.sel || this.running || this.swapping) return;
    this.swapping = true;
    try {
      this.stopHandles();
      if (p.isNew) {
        dropChat(localStorage, this.chatKey);
        await this.host.closeNew();
        this.chatKey = p.prevKey ?? this.host.doc()?.id ?? "";
      } else if (p.mark != null) this.host.discardSince(p.mark);
      this.pending = null;
      set.sel = k;
      this.script = v.script;
      if (!this.place(v.doc, v.isNew, this.variantLabel(set), set.ask, v.script, v.volume ?? 0, set, p.prevKey)) { this.host.ghost(false); set.sel = -1; }
    } finally {
      this.swapping = false;
      this.render();
      this.root.querySelector<HTMLElement>(`[data-ai-opt="${k}"]`)?.focus();
    }
  }

  private async runEdit() {
    const code = this.codeNow().trim();
    if (!code || this.running) return;
    if (this.pending) this.keep();
    const blocked = this.host.blocked();
    if (blocked) { this.cards.push({ who: "info", tx: () => t(blocked) }); this.render(); return; }
    this.cards.push({ who: "you", tx: () => t("Run my edit of the script") });
    await this.request(this.history, "edit", code, this.pickNow());
  }

  /** Handles on the model for the length variables the result added (docs/FRS-ai.md 7, AIV1). */
  private startHandles() {
    const p = this.pending, view = this.host.handleView();
    const names = p ? handleVars(p.vars).map(v => v.name) : [];
    if (!p || !view || !names.length) return;
    this.hdlStatus = () => "";
    const gen = ++this.hdlGen;
    this.handles = new AiHandles({
      ...view,
      doc: () => this.host.doc(),
      measure: (d, n) => this.measure(d, n, () => gen !== this.hdlGen),
      set: (name, expr) => this.setFromHandle(name, expr),
      mark: () => this.host.mark(),
      collapse: (m, label) => this.host.collapse(m, label),
      hot: name => this.lightRow(name),
      status: text => { this.hdlStatus = text; const el = this.root.querySelector("[data-v=aihdl]"); if (el) el.textContent = text(); },
      focusKeep: () => this.root.querySelector<HTMLElement>("[data-ai=keep]")?.focus(),
    }, names);
  }
  private hdlGen = 0;

  private stopHandles() {
    this.hdlGen++;
    this.handles?.stop();
    this.handles = null;
    this.hdlStatus = () => "";
    this.hotVar = null;
  }

  /** Builds the result off screen to find which face each variable moves. */
  private async measure(doc: PartDoc, names: string[], stopped: () => boolean): Promise<Measured[]> {
    const k = await this.host.kernel();
    try {
      return await measureHandles(doc, names, async d => {
        const r = await k.rebuild(d, d.color ?? [0.62, 0.66, 0.72]);
        if (!r?.data) return null;
        return { set: { data: r.data, names: r.faceNames }, problems: buildInfo(d, r).errors.map(e => `${e.feature}: ${e.message}`) };
      }, stopped);
    } finally { k.stop(false); }
  }

  /** A handle changed a variable: the Parameters card follows. */
  private setFromHandle(name: string, expr: string) {
    const err = this.host.setVar(name, expr);
    if (err) return err;
    const v = this.pending?.vars.find(x => x.name === name);
    if (v) v.expr = expr;
    const el = this.root.querySelector<HTMLInputElement>(`[data-ai-var="${CSS.escape(name)}"]`);
    if (el && document.activeElement !== el) { el.value = expr; el.setAttribute("aria-invalid", "false"); }
    const bad = this.root.querySelector(`#ai-pbad-${CSS.escape(name)}`);
    if (bad) bad.textContent = "";
    return "";
  }

  private lightRow(name: string | null) {
    this.hotVar = name;
    for (const row of this.root.querySelectorAll<HTMLElement>(".ai-param[data-hdlrow]")) row.classList.toggle("hot", row.dataset.hdlrow === name);
  }

  /** Keeps the result: one undo step "AI: …" with the parameter changes in it (FR-AI-012). */
  keep() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    this.stopHandles();
    this.pen?.done();
    this.dropMarks();
    if (p.mark != null) this.host.collapse(p.mark, p.label);
    else if (p.after != null) this.host.collapse(p.after, p.label);
    this.host.ghost(false);
    this.cards.push({ who: "info", tx: () => p.isNew ? t("Kept as a new part") : t("Kept: Ctrl+Z undoes it in one step") });
    this.save();
    this.render();
    this.focus();
  }

  /** Discards the result: the part goes back to before, no redo; a new part closes (FR-AI-013). */
  async discard() {
    const p = this.pending;
    if (!p) return;
    this.pending = null;
    this.stopHandles();
    this.stopPins();
    this.host.ghost(false);
    this.fromDrw.resultGone();
    this.light.resultGone();
    if (p.isNew) {
      dropChat(localStorage, this.chatKey);
      await this.host.closeNew();
      this.chatKey = p.prevKey ?? this.host.doc()?.id ?? "";
      if (p.fresh) this.restore(this.chatKey);
    }
    else if (p.mark != null) this.host.discardSince(p.mark);
    this.cards.push({ who: "info", tx: () => t("Discarded: the part is as it was") });
    this.save();
    this.render();
    this.focus();
  }
}

/** Puts `html` in place of `el`. Taking a focused field out blurs it, and a blur can redraw the same section first:
 *  then `el` has already left the page and nothing is done (assigning outerHTML threw there). */
function swapOut(el: Element, html: string) {
  // Removing a focused field fires its blur (and change) first, which may redraw this very section: let that
  // happen before, then swap only if the element is still on the page.
  const a = document.activeElement;
  if (a instanceof HTMLElement && el.contains(a)) a.blur();
  if (!el.parentNode) return;
  const t = document.createElement("template");
  t.innerHTML = html;
  el.replaceWith(t.content);
}
