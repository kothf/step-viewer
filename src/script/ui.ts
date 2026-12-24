// The Macros window (FR-SC-050..056): saved macros on the left, the editor and the console on the
// right. A run goes to the sandbox worker; only a run that ends well changes the part, as one undo step.
import { icon } from "../icons";
import "./macros.css";
import { t } from "../i18n";
import { toast, trapFocus } from "../ui";
import { download } from "../tools/exporters";
import type { AsmDoc } from "../asm/types";
import type { PartDoc } from "../model/types";
import type { ModelKernel } from "../model/kernelClient";
import { EXAMPLES, freeName, lastMacro, loadMacros, macroFileName, macroId, nameOfFile, recordingName, rememberMacro, saveMacros, type Macro } from "./macros";
import { recordAsmChange, recordChange } from "./record";
import { macroPlugin, pluginFileName } from "./plugins";
import type { DrawingRequest, Selection } from "./api";
import type { DrawingInfo } from "./drawingApi";
import { runInSandbox, DEFAULT_LIMIT_S, type Running } from "./runner";
import type { RunResult } from "./run";
import { runBatch, kindOf, type BatchFile, type BatchItem } from "./batch";
import { bindCompletion, type CompletionUi } from "./completeUi";
import { declarations } from "./apiDocs";
import { askPerson, askState } from "./askUi";
import { eventMacros, eventRun, MACRO_EVENTS, type EventInfo, type MacroEvent } from "./events";

export interface MacroHost {
  /** The part a macro works on (null = none open: the macro may make one). */
  doc(): PartDoc | null;
  /** Why the open part cannot be changed now, or null. */
  blocked(): string | null;
  /** Applies a run's working copy; false = nothing changed. */
  apply(doc: PartDoc, isNew: boolean, label: string): boolean;
  /** The open assembly (FR-SC-080), or null. */
  asmDoc?(): AsmDoc | null;
  /** Applies a run's assembly (one undo step), or opens a new one; false = nothing changed. */
  applyAsm?(doc: AsmDoc, isNew: boolean): boolean;
  version: string;
  kernel(): Promise<ModelKernel>;
  /** Faces and edges picked in the view (FR-SC-064). */
  selection?(): Selection;
  /** Makes the drawing a run asked for (FR-SC-086) of the part or assembly now on screen; the files saved. */
  makeDrawing?(req: DrawingRequest): Promise<string[]>;
  /** The open drawing and the view names in the shown language (FR-SC-150). */
  drawingInfo?(): DrawingInfo;
  /** Adds a custom feature made by a plugin feature command (SC11) at the rollback bar. */
  addCustom?(plugin: import("./plugins").PluginFile, cmd: import("./plugins").PluginCommand, params: Record<string, number | string | boolean>): Promise<void>;
  /** The open vault for `mc.vault` (SC12c), or null with none open. */
  vault?(): MacroVault | null;
}

/** The open vault as a macro run uses it (SC12c): reads during the run, check out and in after it. */
export interface MacroVault {
  intro: import("./vaultApi").VaultIntro;
  query(r: import("./vaultApi").VaultOp): Promise<unknown>;
  /** Whether the document on screen is a vault file not checked out here. */
  readOnly(): boolean;
  /** Checks out the document on screen; its vault path. Throws English text. */
  checkOut(): Promise<string>;
  /** Checks in the document on screen; the new version, or null when nothing changed. Throws English text. */
  checkIn(comment: string, keep: boolean): Promise<number | null>;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** Seconds before a run is stopped: `?macrolimit=<s>` for tests. */
const limit = () => { const v = +(new URLSearchParams(location.search).get("macrolimit") ?? ""); return v > 0 ? v : DEFAULT_LIMIT_S; };

/** The folder picker, where there is one (Chromium browsers and the desktop app). */
const folderPick = () => (window as unknown as { showDirectoryPicker?: (o: unknown) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
/**
 * A picked file, written back in place once the macro changed it. Write permission is asked for when the files are
 * picked (a browser asks only right after a click); a file it was refused for is downloaded instead.
 */
async function handleFiles(hs: FileSystemFileHandle[]): Promise<BatchFile[]> {
  const out: BatchFile[] = [];
  for (const h of hs) {
    const p = h as unknown as { requestPermission?(o: unknown): Promise<PermissionState> };
    const ok = !p.requestPermission || (await p.requestPermission({ mode: "readwrite" }).catch(() => "denied")) === "granted";
    out.push({
      name: h.name,
      read: async () => (await h.getFile()).arrayBuffer(),
      write: ok ? async bytes => { const w = await h.createWritable(); await w.write(bytes as BlobPart); await w.close(); } : undefined,
    });
  }
  return out;
}

let open: HTMLDialogElement | null = null;
/** Stops a run on files: the file being run and the ones after it. */
let stopBatch: (() => void) | null = null;
let running: Running | null = null;
/** True while the Macros window is closed for a pick in the view (FR-SC-142): closing it then does not stop the run. */
let aside = false;
/** Closes the Macros window while a question asks for picks in the view, and opens it again after. */
const stepAside = (on: boolean) => {
  if (on) { if (open?.open) { aside = true; open.close(); } }
  else if (aside) { aside = false; if (open?.isConnected && !open.open) open.showModal(); }
};
/** State the tests read (`__sv.macros()`). */
let completion: CompletionUi | null = null;
export const macroEvents = { runs: 0, last: null as null | { kind: MacroEvent; names: string[]; ok: boolean[] } };
export const macroState = { events: macroEvents, asks: askState, saved: [] as string[], completion: () => completion?.state() ?? null, batches: 0, lastBatch: null as import("./batch").BatchSummary | null, runs: 0, finished: 0, lastResult: null as (RunResult & { stopped?: string }) | null, running: false, recording: false, recorded: 0, lastRecording: "" };

/** A recording in progress (FR-SC-060): the part as it was when Record was pressed. */
let recording: { start: PartDoc; asm?: undefined; host: MacroHost } | { start?: undefined; asm: AsmDoc; host: MacroHost } | null = null;

type Kind = "log" | "warn" | "error" | "done" | "info";
/**
 * Runs a saved macro on the open part and applies what it made (FR-SC-044). `line` writes the console; the
 * result is the text of the last line, with its kind.
 */
/** A run and what the page then does with it (applying, drawing, check-in); `finished` counts them (tests wait on it). */
async function runOne(...a: Parameters<typeof runWhole>): ReturnType<typeof runWhole> {
  try { return await runWhole(...a); } finally { macroState.finished++; }
}
async function runWhole(host: MacroHost, m: Pick<Macro, "name" | "code">, line: (kind: Kind, text: string, at?: number | null) => void, onStart?: (r: Running) => void, params?: Record<string, number | string | boolean>, event?: EventInfo): Promise<RunResult & { stopped?: string }> {
  const asmOpen = host.asmDoc?.() ?? null;
  const doc = asmOpen ?? host.doc();
  const same = asmOpen ? t("The assembly is unchanged.") : t("The part is unchanged.");
  line("info", t("Running {name}…", { name: m.name }));
  let kernel: ModelKernel | null = null;
  // Event macros run inside an open or a save: they read no vault and check nothing in or out.
  const vh = event ? null : host.vault?.() ?? null;
  const r = runInSandbox({
    code: m.code, doc, version: host.version, limit: limit(), selection: host.selection?.(), params, event, drawing: host.drawingInfo?.(),
    ...(vh ? { vault: vh.intro, vaultQuery: (q: import("./vaultApi").VaultOp) => vh.query(q) } : {}),
    log: (k, text) => line(k, text),
    kernel: async () => (kernel ??= await host.kernel()),
    ask: q => askPerson(q, { selection: host.selection, aside: stepAside }),
  });
  running = r; macroState.running = true;
  onStart?.(r);
  const res = await r.done;
  running = null; macroState.running = false; macroState.runs++; macroState.lastResult = res;
  (kernel as ModelKernel | null)?.stop();
  if (!res.ok) {
    const msg = res.stopped === "time" ? `${t("Stopped after {s} s: the time limit.", { s: limit() })} ${same}`
      : res.stopped === "user" ? `${t("Stopped.")} ${same}`
      : `${t(res.error ?? "The macro failed")} · ${same}`;
    line("error", msg, res.line);
    return res;
  }
  if (res.value !== undefined) line("log", res.value);
  saveFiles(res, line);
  if (!res.doc && !res.asm && !res.drawing) { line("done", t("Done. Nothing to change.")); return res; }
  if (host.blocked() && !(res.doc ? res.isNew : res.asmNew)) { line("error", t(host.blocked()!)); return { ...res, ok: false }; }
  if (vh && res.vault?.checkOut) {
    try { line("done", t("Checked out {path}.", { path: await vh.checkOut() })); }
    catch (e) { line("error", `${t("The file could not be checked out: {err}", { err: (e as Error).message })} · ${same}`); return { ...res, ok: false }; }
  }
  const before = JSON.stringify(asmOpen ?? host.doc());
  // A macro that only made an assembly or a drawing leaves the open part alone and says nothing about it.
  const partSame = (!!res.asm || !!res.drawing) && !!res.doc && !res.isNew && JSON.stringify(res.doc) === JSON.stringify(host.doc());
  if (res.doc && !partSame) applyPart(host, m.name, res, line);
  if (res.asm && host.applyAsm) {
    const a = res.asm, s = res.asmSummary ?? { added: 0, changed: 0, removed: 0 };
    const changed = host.applyAsm(a, !!res.asmNew);
    if (res.asmNew) line("done", t("Done. New assembly {name} with {n} components.", { name: a.name, n: a.components.length }));
    else if (!changed) line("done", t("Done. The assembly did not change."));
    else line("done", t("Done: {a} components added, {c} changed, {r} removed. Undo takes it back in one step.", { a: s.added, c: s.changed, r: s.removed }));
  }
  if (res.drawing) {
    if (!host.makeDrawing) { line("error", t("Drawings cannot be made here")); return { ...res, ok: false }; }
    line("info", res.drawing.open ? t("Changing the drawing…") : t("Making the drawing…"));
    try {
      const saved = await host.makeDrawing(res.drawing);
      if (res.drawing.open) line("done", saved.length ? t("Drawing changed and saved as {files}. Undo takes the change back in one step.", { files: saved.join(", ") }) : t("Drawing changed. Undo takes it back in one step."));
      else line("done", saved.length ? t("Drawing made and saved as {files}.", { files: saved.join(", ") }) : t("Drawing made. Close this window to see it."));
    } catch (e) {
      line("error", res.drawing.open ? t("The drawing could not be changed: {err}", { err: t((e as Error).message) }) : t("The drawing could not be made: {err}", { err: t((e as Error).message) }));
      return { ...res, ok: false };
    }
  }
  if (vh) {
    const changed = JSON.stringify(host.asmDoc?.() ?? host.doc()) !== before;
    if (res.vault?.checkIn) {
      try {
        const n = await vh.checkIn(res.vault.checkIn.comment, res.vault.checkIn.keep);
        line("done", n ? t("Checked in as version {n}", { n }) : t("No changes: no new version"));
      } catch (e) { line("error", t("The file could not be checked in: {err}", { err: (e as Error).message })); return { ...res, ok: false }; }
    } else if (changed && !res.vault?.checkOut && vh.readOnly()) line("warn", t("This vault file is read-only here: check it out (vault.checkOut()) before saving the change."));
  }
  return res;
}

/** Saves the files a run exported (FR-SC-140) as downloads and names them in the console. */
function saveFiles(res: RunResult, line: (kind: Kind, text: string) => void) {
  if (!res.files?.length) return;
  for (const f of res.files) download(new Blob([f.data as BlobPart], { type: "application/octet-stream" }), f.name);
  macroState.saved = res.files.map(f => f.name);
  line("done", t("Saved {files}.", { files: res.files.map(f => f.name).join(", ") }));
}

/** Applies a run's part and says what changed. */
function applyPart(host: MacroHost, name: string, res: RunResult, line: (kind: Kind, text: string) => void) {
  if (!res.doc) return;
  const s = res.summary ?? { added: 0, changed: 0, removed: 0 };
  const changed = host.apply(res.doc, !!res.isNew, `Macro: ${name}`);
  if (res.isNew) line("done", t("Done. New part {name} with {n} features.", { name: res.doc.name, n: res.doc.features.length }));
  else if (!changed) line("done", t("Done. The part did not change."));
  else line("done", t("Done: {a} added, {c} changed, {r} removed. Undo takes it back in one step.", { a: s.added, c: s.changed, r: s.removed }));
}

/** The quick bar's macro button (FR-SC-065): runs without the window; the outcome is a toast. */
export async function runPinned(host: MacroHost, id: string) {
  const m = loadMacros().find(x => x.id === id);
  if (!m) { toast(t("That macro is no longer saved"), "warn"); return; }
  if (running) { toast(t("A macro is running already"), "warn"); return; }
  const block = host.blocked();
  if (block) { toast(t(block), "warn"); return; }
  await runQuick(host, m, undefined, () => { rememberMacro(m.id); openMacros(host); });
}

/**
 * Runs a macro or a plugin command without the Macros window (FR-SC-065, FR-SC-072): the outcome is a toast.
 * `show` gives an error toast a Show button.
 */
export async function runQuick(host: MacroHost, m: Pick<Macro, "name" | "code">, params?: Record<string, number | string | boolean>, show?: () => void) {
  if (running) { toast(t("A macro is running already"), "warn"); return null; }
  const block = host.blocked();
  if (block) { toast(t(block), "warn"); return null; }
  let last: { kind: Kind; text: string } = { kind: "info", text: "" }, said = "";
  const res = await runOne(host, m, (kind, text) => { if (kind === "log") said = text; else if (kind !== "info") last = { kind, text }; }, undefined, params);
  // What the macro logged or returned last comes first: a macro run from the quick bar has no window to show it in.
  const clip = said.length > 120 ? `${said.slice(0, 119)}…` : said;
  toast(`${m.name}: ${clip ? `${clip} · ` : ""}${last.text}`, last.kind === "error" ? "error" : last.kind === "warn" ? "warn" : "success", show && (last.kind === "error" || said.length > 120) ? { label: t("Show"), run: show } : undefined);
  return res;
}

/** Words for the events, as the Macros window and the toasts say them. */
const EVENT_TEXT: Record<MacroEvent, string> = { open: "A part opens", save: "Before a part is saved", vars: "A variable changes" };
const EVENT_WHEN: Record<MacroEvent, string> = { open: "when the part opened", save: "before saving", vars: "after a variable changed" };

/**
 * Runs the macros set to run on this event, one after another (FR-SC-143..145), each applied as its own undo step.
 * Quiet when a macro changes nothing and writes nothing; a toast when it changed the part, wrote something or
 * failed (with Show). Nothing runs while another macro runs or while event macros run already.
 */
export async function runEvent(host: MacroHost, info: EventInfo): Promise<void> {
  if (eventRun.busy || running || recording) return;
  const list = eventMacros(loadMacros(), info.kind);
  if (!list.length) return;
  if (host.asmDoc?.()) return;
  eventRun.busy = true;
  const ok: boolean[] = [];
  try {
    for (const m of list) {
      const block = host.blocked();
      if (block) { toast(t("{name} did not run {when}: {why}", { name: m.name, when: t(EVENT_WHEN[info.kind]), why: t(block) }), "warn"); ok.push(false); continue; }
      let last: { kind: Kind; text: string } = { kind: "info", text: "" }, said = "";
      const before = JSON.stringify(host.doc());
      const res = await runOne(host, m, (kind, text) => { if (kind === "log") said = text; else if (kind !== "info") last = { kind, text }; }, undefined, undefined, info);
      ok.push(res.ok);
      const changed = JSON.stringify(host.doc()) !== before;
      const show = () => { rememberMacro(m.id); openMacros(host); };
      if (!res.ok) toast(`${t("{name} failed {when}", { name: m.name, when: t(EVENT_WHEN[info.kind]) })}: ${last.text}`, "error", { label: t("Show"), run: show });
      else if (changed || said) {
        const clip = said.length > 120 ? `${said.slice(0, 119)}…` : said;
        toast(`${t("{name} ran {when}", { name: m.name, when: t(EVENT_WHEN[info.kind]) })}: ${clip ? `${clip} · ` : ""}${changed ? t("the part changed. Undo takes it back.") : t("the part did not change.")}`, "success", said.length > 120 ? { label: t("Show"), run: show } : undefined);
      }
    }
  } finally { eventRun.busy = false; }
  macroEvents.runs++; macroEvents.last = { kind: info.kind, names: list.map(m => m.name), ok };
}

/** True while a macro or plugin command runs. */
export const macroRunning = () => !!running;

/** Starts recording the open part or assembly (FR-SC-060, FR-SC-175): the status bar says so and holds Stop. */
export function startRecording(host: MacroHost) {
  const doc = host.doc(), a = host.asmDoc?.() ?? null;
  if ((!doc && !a) || recording) return false;
  recording = doc ? { start: JSON.parse(JSON.stringify(doc)) as PartDoc, host } : { asm: JSON.parse(JSON.stringify(a)) as AsmDoc, host };
  macroState.recording = true;
  const el = document.getElementById("st-macro");
  if (el) {
    el.innerHTML = `<span class="st-rec" aria-hidden="true"></span><span>${esc(t("Recording macro"))}</span> <button type="button" class="st-link" data-a="recstop">${esc(t("Stop recording"))}</button>`;
    el.title = recording.asm ? t("Everything you change in the assembly is written as a macro until you stop.") : t("Everything you change in the part is written as a macro until you stop.");
    el.hidden = false;
    if (!el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", e => {
        const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
        if (a === "recstop") stopRecording();
        else if (a === "recx") { el.hidden = true; el.innerHTML = ""; }
      });
    }
  }
  return true;
}

/** Stops recording (FR-SC-062): saves the change as "Recording n" and opens it, or says nothing changed. */
export function stopRecording() {
  if (!recording) return;
  const { start, asm: startAsm, host } = recording;
  const block = host.blocked();
  const live = startAsm ? host.asmDoc?.() ?? null : host.doc();
  if (block && live?.id === (start ?? startAsm)!.id) { toast(t("Finish the open command or sketch first, then stop recording"), "warn"); return; }
  if (startAsm && !live && host.doc()) { toast(t("Go back to the assembly first, then stop recording"), "warn"); return; }
  recording = null;
  macroState.recording = false;
  const el = document.getElementById("st-macro");
  const say = (text: string) => {
    if (!el) return;
    el.innerHTML = `<span>${esc(text)}</span><button type="button" class="st-x" data-a="recx" aria-label="${esc(t("Close"))}" title="${esc(t("Close"))}">×</button>`;
    el.title = "";
    el.hidden = false;
  };
  if (!live || live.id !== (start ?? startAsm)!.id) { say(startAsm ? t("Recording stopped: the assembly was closed. Nothing was saved.") : t("Recording stopped: the part was closed. Nothing was saved.")); return; }
  const rec = startAsm ? recordAsmChange(startAsm, live as AsmDoc) : recordChange(start!, live as PartDoc);
  if (!rec.code) { say(startAsm ? t("Recording stopped: the assembly did not change. Nothing was saved.") : t("Recording stopped: the part did not change. Nothing was saved.")); macroState.lastRecording = ""; return; }
  const list = loadMacros();
  const m: Macro = { id: macroId(), name: recordingName(list, t("Recording")), code: rec.code, at: Date.now() };
  list.push(m);
  saveMacros(list);
  rememberMacro(m.id);
  macroState.recorded++; macroState.lastRecording = m.code;
  if (el) { el.hidden = true; el.innerHTML = ""; }
  openMacros(host, [
    startAsm
      ? t("Recorded {n} step as {name}. Run it on another assembly, or change it here.|Recorded {n} steps as {name}. Run it on another assembly, or change it here.", { n: rec.steps, name: m.name })
      : t("Recorded {n} step as {name}. Run it on another part, or change it here.|Recorded {n} steps as {name}. Run it on another part, or change it here.", { n: rec.steps, name: m.name }),
    ...(rec.skipped.length ? [t("Not recorded, a macro cannot set them yet: {list}", { list: rec.skipped.join(", ") })] : []),
  ]);
}

export function openMacros(host: MacroHost, notes: string[] = []) {
  if (open?.open) { open.querySelector<HTMLElement>("#mac-code")?.focus(); return; }
  open?.remove();
  const opener = document.activeElement as HTMLElement | null;
  const dlg = document.createElement("dialog");
  open = dlg;
  dlg.id = "mac-dlg";
  dlg.className = "modal wide";
  dlg.setAttribute("aria-labelledby", "mac-title");
  dlg.innerHTML = `<div class="modal-head"><h3 id="mac-title">${esc(t("Macros"))}</h3><button class="btn small" data-a="close" aria-label="${esc(t("Close"))}">✕</button></div>`
    + `<div class="mac-grid">`
    + `<div class="mac-side"><div class="row mac-new"><button class="btn small" data-a="new">${esc(t("New macro"))}</button>`
    + `<select data-a="example" aria-label="${esc(t("Start from an example"))}"><option value="">${esc(t("Examples…"))}</option>${EXAMPLES.map(e => `<option value="${e.id}">${esc(t(e.name))}</option>`).join("")}</select></div>`
    + `<p class="mac-undo" role="status" aria-live="polite"></p>`
    + `<ul class="mac-list" role="listbox" tabindex="0" aria-label="${esc(t("Saved macros"))}"></ul></div>`
    + `<div class="mac-main">`
    + `<label class="mac-name"><span>${esc(t("Name"))}</span><input type="text" data-a="name" autocomplete="off" spellcheck="false" maxlength="80" /></label>`
    + `<div class="mac-ed"><pre class="mac-gut" aria-hidden="true"></pre><textarea id="mac-code" data-a="code" spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="${esc(t("Macro text"))}" aria-describedby="mac-help"></textarea></div>`
    + `<p id="mac-help" class="muted mac-help"><span class="mac-hint">${esc(t("JavaScript. part is the open part, mc.newPart(name) makes one, log(…) writes here. Plain numbers are mm and degrees."))} ${esc(t("Type a dot or press Ctrl+Space for suggestions."))} <a href="#" class="mac-helplink" data-help-topic="macros">${esc(t("How macros work"))}</a></span>`
    + `<span class="mac-sig" data-v="sig" lang="en" translate="no" hidden></span></p>`
    + `<div class="row mac-run"><button class="btn primary" data-a="run" aria-keyshortcuts="Control+Enter" title="${esc(t("Run the macro (Ctrl+Enter)"))}">${esc(t("Run macro"))}</button>`
    + `<button class="btn" data-a="stop" hidden>${esc(t("Stop"))}</button>`
    + `<button class="btn" data-a="batch" title="${esc(t("Run the macro on part and assembly files and save each one it changes"))}">${esc(t("Run on files…"))}</button>`
    + (folderPick() ? `<button class="btn" data-a="bfolder" title="${esc(t("Run the macro on every part and assembly file in a folder"))}">${esc(t("Run on a folder…"))}</button>` : "")
    + `<button class="btn" data-a="record" title="${esc(t("Write what you do in the part as a new macro"))}">${esc(t("Record…"))}</button>`
    + `<span class="mac-why muted" data-v="why"></span><span class="mac-gap"></span>`
    + `<label class="chk mac-pin"><input type="checkbox" data-a="pin" /> ${esc(t("On the quick bar"))}</label>`
    + `<button class="btn small" data-a="clear">${esc(t("Clear console"))}</button></div>`
    + `<fieldset class="mac-when"><legend>${esc(t("Run on its own when"))}</legend>${MACRO_EVENTS.map(e => `<label class="chk"><input type="checkbox" data-ev="${e}" /> ${esc(t(EVENT_TEXT[e]))}</label>`).join("")}</fieldset>`
    + `<div class="mac-out" role="log" aria-live="polite" aria-label="${esc(t("Console"))}" tabindex="0"></div>`
    + `</div></div>`
    + `<div class="row end mac-foot"><button class="btn" data-a="import">${esc(t("Import…"))}</button><button class="btn" data-a="export">${esc(t("Export…"))}</button><button class="btn" data-a="plugin" title="${esc(t("Save the macro as a plugin file others can install"))}">${esc(t("Export as plugin…"))}</button>`
    + `<button class="btn" data-a="dts" title="${esc(t("Type declarations of the macro API (mc.d.ts), for completion in other code editors"))}">${esc(t("Download type declarations"))}</button>`
    + `<button class="btn" data-a="del">${esc(t("Delete macro"))}</button><span class="mac-gap"></span><button class="btn" data-a="close">${esc(t("Close"))}</button></div>`
    + `<input type="file" accept=".js,.mjs,.txt,text/javascript,text/plain" data-a="file" hidden />`
    + `<input type="file" accept=".mcadprt,.mcadasm" multiple data-a="bfiles" hidden />`;
  document.body.appendChild(dlg);
  trapFocus(dlg, () => dlg.open);
  const $ = <T extends HTMLElement>(s: string) => dlg.querySelector<T>(s)!;
  const list = $<HTMLUListElement>(".mac-list"), code = $<HTMLTextAreaElement>("#mac-code"), gut = $<HTMLPreElement>(".mac-gut");
  const nameIn = $<HTMLInputElement>("[data-a=name]"), out = $<HTMLDivElement>(".mac-out"), undoLine = $<HTMLParagraphElement>(".mac-undo");
  const runBtn = $<HTMLButtonElement>("[data-a=run]"), stopBtn = $<HTMLButtonElement>("[data-a=stop]"), why = $<HTMLElement>("[data-v=why]");
  const recBtn = $<HTMLButtonElement>("[data-a=record]"), pin = $<HTMLInputElement>("[data-a=pin]");
  const evBoxes = [...dlg.querySelectorAll<HTMLInputElement>("[data-ev]")];
  const batchBtn = $<HTMLButtonElement>("[data-a=batch]"), folderBtn = dlg.querySelector<HTMLButtonElement>("[data-a=bfolder]"), bfiles = $<HTMLInputElement>("[data-a=bfiles]");
  const plgBtn = $<HTMLButtonElement>("[data-a=plugin]"), exBtn = $<HTMLButtonElement>("[data-a=export]"), delBtn = $<HTMLButtonElement>("[data-a=del]"), file = $<HTMLInputElement>("[data-a=file]");

  let macros = loadMacros();
  let sel: Macro | null = macros.find(m => m.id === lastMacro()) ?? macros[0] ?? null;
  let deleted: { m: Macro; at: number } | null = null;
  let badLine: number | null = null;

  const store = () => { if (!saveMacros(macros)) toast(t("The macros could not be saved in this browser"), "warn"); };
  const select = (m: Macro | null) => {
    completion?.close();
    sel = m;
    if (m) rememberMacro(m.id);
    badLine = null;
    renderList(); renderEditor();
  };
  const renderList = () => {
    list.innerHTML = macros.length
      ? macros.map((m, i) => `<li role="option" id="mac-o${i}" data-id="${m.id}" aria-selected="${m === sel}"${m === sel ? ' class="on"' : ""}${m.events?.length ? ` title="${esc(`${t("Runs on its own")}: ${m.events.map(e => t(EVENT_TEXT[e])).join(", ")}`)}"` : ""}><span translate="no">${esc(m.name)}</span>${m.events?.length ? `<span class="mac-ev" aria-label="${esc(t("Runs on its own"))}">${icon("bolt", 14)}</span>` : ""}</li>`).join("")
      : `<li class="mac-none muted" role="presentation">${esc(t("No macros yet. Make a new one or start from an example."))}</li>`;
    const i = sel ? macros.indexOf(sel) : -1;
    if (i >= 0) list.setAttribute("aria-activedescendant", `mac-o${i}`); else list.removeAttribute("aria-activedescendant");
    exBtn.disabled = delBtn.disabled = plgBtn.disabled = !sel;
    for (const b of [exBtn, delBtn, plgBtn]) b.title = sel ? "" : t("Make or pick a macro first");
  };
  const renderGutter = () => {
    const n = code.value.split("\n").length;
    gut.innerHTML = Array.from({ length: n }, (_, i) => (i + 1 === badLine ? `<b>${i + 1}</b>` : String(i + 1))).join("\n");
    gut.scrollTop = code.scrollTop;
  };
  const renderRun = () => {
    const busy = !!running;
    runBtn.hidden = busy; stopBtn.hidden = !busy;
    const block = !busy ? (!sel ? t("Make or pick a macro first") : !sel.code.trim() ? t("The macro is empty") : host.blocked() ? t(host.blocked()!) : "") : "";
    runBtn.disabled = !!block;
    why.textContent = busy ? t("Running…") : block;
    runBtn.setAttribute("aria-description", block);
    // A run on files never touches the open document, so only the macro itself can stop it.
    const bWhy = busy ? t("Wait for the macro to end") : !sel ? t("Make or pick a macro first") : !sel.code.trim() ? t("The macro is empty") : "";
    for (const b of [batchBtn, folderBtn]) if (b) { b.disabled = !!bWhy; b.setAttribute("aria-description", bWhy); }
    nameIn.disabled = code.disabled = !sel || busy;
    const recWhy = busy ? t("Wait for the macro to end") : recording ? t("A recording is running already") : !host.doc() && !host.asmDoc?.() ? t("Open a part or an assembly first") : host.blocked() ? t(host.blocked()!) : "";
    recBtn.disabled = !!recWhy;
    recBtn.setAttribute("aria-description", recWhy);
    if (recWhy) recBtn.dataset.why = recWhy; else delete recBtn.dataset.why;
    pin.disabled = !sel;
    pin.checked = !!sel?.pinned;
    for (const b of evBoxes) { b.disabled = !sel; b.checked = !!sel?.events?.includes(b.dataset.ev as MacroEvent); }
  };
  const renderEditor = () => {
    nameIn.value = sel?.name ?? "";
    code.value = sel?.code ?? "";
    renderGutter(); renderRun();
  };
  const line = (kind: "log" | "warn" | "error" | "done" | "info", text: string, at?: number | null) => {
    const p = document.createElement("div");
    p.className = `mac-l ${kind}`;
    if (at) { const b = document.createElement("button"); b.className = "mac-at"; b.dataset.line = String(at); b.textContent = t("Line {n}", { n: at }); p.append(b, " "); }
    p.append(text);
    out.appendChild(p);
    while (out.childElementCount > 2000) out.firstElementChild!.remove();
    out.scrollTop = out.scrollHeight;
  };
  const goLine = (n: number) => {
    const ls = code.value.split("\n");
    const a = ls.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
    code.focus();
    code.setSelectionRange(a, a + (ls[n - 1]?.length ?? 0));
  };
  const add = (name: string, text: string) => {
    const m: Macro = { id: macroId(), name: freeName(macros, name), code: text, at: Date.now() };
    macros.push(m); store(); select(m);
    return m;
  };

  const run = async () => {
    if (!sel || running) return;
    const block = host.blocked();
    if (block) { line("error", t(block)); return; }
    badLine = null; renderGutter();
    const res = await runOne(host, sel, line, () => { renderRun(); stopBtn.focus(); });
    if (dlg.open) { renderRun(); if (document.activeElement === stopBtn || !dlg.contains(document.activeElement)) runBtn.focus(); }
    if (!res.ok && res.line) { badLine = res.line; renderGutter(); }
  };

  const runFiles = async (files: BatchFile[]) => {
    if (!sel || running) return;
    const m = sel;
    if (!files.length) { line("warn", t("No part or assembly files were picked.")); return; }
    let stop = false;
    stopBatch = () => { stop = true; running?.stop(); };
    line("info", t("Running {name} on {n} file…|Running {name} on {n} files…", { name: m.name, n: files.length }));
    const say = (it: BatchItem) => {
      if (it.outcome === "saved") line("done", t("{file}: changed and saved.", { file: it.name }));
      else if (it.outcome === "downloaded") line("done", t("{file}: changed; this browser cannot write the file back, so the changed copy was downloaded.", { file: it.name }));
      else if (it.outcome === "unchanged") line("done", t("{file}: unchanged.", { file: it.name }));
      else if (it.outcome === "stopped") line("warn", t("{file}: left as it was.", { file: it.name }));
      else line("error", `${it.name}: ${t(it.error ?? "The macro failed")}${it.detail ? ` (${it.detail})` : ""}`, it.line);
      if (it.note) line("warn", `${it.name}: ${t(it.note)}`);
    };
    const sum = await runBatch(files, {
      app: `MöbiusCAD ${host.version}`,
      run: async doc => {
        let kernel: ModelKernel | null = null;
        const r = runInSandbox({ code: m.code, doc, version: host.version, limit: limit(), log: (k, text) => line(k, text), kernel: async () => (kernel ??= await host.kernel()), noAsk: "A run on files cannot ask questions" });
        running = r; macroState.running = true; renderRun();
        const res = await r.done;
        if (res.ok) saveFiles(res, line);
        running = null; macroState.running = false;
        (kernel as ModelKernel | null)?.stop();
        return res;
      },
      download: (b, n) => download(new Blob([b as BlobPart], { type: "application/octet-stream" }), n),
      onStart: (i, n) => line("info", t("File {i} of {n}: {file}", { i: i + 1, n: files.length, file: n })),
      onDone: say,
      stopped: () => stop,
    });
    stopBatch = null;
    macroState.batches++; macroState.lastBatch = sum;
    const failed = sum.items.filter(x => x.outcome === "failed" || x.outcome === "skipped").map(x => x.name);
    line(sum.failed ? "error" : "done", `${sum.stopped ? `${t("Stopped.")} ` : ""}${t("Done: {s} changed, {u} unchanged, {f} failed.", { s: sum.saved, u: sum.unchanged, f: sum.failed })}${failed.length ? ` ${t("Failed: {list}", { list: failed.join(", ") })}` : ""}`);
    if (dlg.open) { renderRun(); if (!dlg.contains(document.activeElement)) batchBtn.focus(); }
  };
  const pickFiles = async () => {
    const pick = (window as unknown as { showOpenFilePicker?: (o: unknown) => Promise<FileSystemFileHandle[]> }).showOpenFilePicker;
    if (!pick) { bfiles.click(); return; }
    let hs: FileSystemFileHandle[];
    try { hs = await pick({ multiple: true, types: [{ description: t("Parts and assemblies"), accept: { "application/octet-stream": [".mcadprt", ".mcadasm"] } }] }); }
    catch { return; }
    await runFiles(await handleFiles(hs));
  };
  const pickFolder = async () => {
    const pick = folderPick();
    if (!pick) return;
    let dir: FileSystemDirectoryHandle;
    try { dir = await pick({ mode: "readwrite" }); } catch { return; }
    const hs: FileSystemFileHandle[] = [];
    for await (const h of (dir as unknown as { values(): AsyncIterable<FileSystemHandle> }).values()) if (h.kind === "file" && kindOf(h.name)) hs.push(h as FileSystemFileHandle);
    hs.sort((a, b) => a.name.localeCompare(b.name));
    const files = await handleFiles(hs);
    if (!files.length) { line("warn", t("{folder} has no part or assembly files.", { folder: dir.name })); return; }
    await runFiles(files);
  };

  dlg.addEventListener("click", e => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a], [data-id], .mac-at");
    if (!el) return;
    if (el.classList.contains("mac-at")) { goLine(+el.dataset.line!); return; }
    if (el.dataset.id) { select(macros.find(m => m.id === el.dataset.id) ?? null); return; }
    switch (el.dataset.a) {
      case "close": dlg.close(); break;
      case "new": add(t("Macro"), ""); code.focus(); break;
      case "run": void run(); break;
      case "stop": if (stopBatch) stopBatch(); else running?.stop(); break;
      case "batch": void pickFiles(); break;
      case "bfolder": void pickFolder(); break;
      case "record": if (startRecording(host)) dlg.close(); break;
      case "clear": out.innerHTML = ""; break;
      case "dts": download(new Blob([declarations()], { type: "text/plain" }), "mc.d.ts"); break;
      case "export": if (sel) download(new Blob([sel.code], { type: "text/javascript" }), macroFileName(sel.name)); break;
      case "import": file.click(); break;
      case "plugin":
        if (sel) {
          if (!sel.code.trim()) { line("error", t("The macro is empty")); break; }
          download(new Blob([JSON.stringify(macroPlugin(sel), null, 2)], { type: "application/json" }), pluginFileName(sel.name));
          line("info", t("Saved {file}. Whoever installs it gets a {name} button on the Macros tab.", { file: pluginFileName(sel.name), name: sel.name }));
        }
        break;
      case "del": {
        if (!sel) break;
        const i = macros.indexOf(sel);
        deleted = { m: sel, at: i };
        macros.splice(i, 1); store();
        select(macros[Math.min(i, macros.length - 1)] ?? null);
        undoLine.innerHTML = `${esc(t("Deleted {name}.", { name: deleted.m.name }))} <button class="btn small" data-a="undo">${esc(t("Undo"))}</button>`;
        undoLine.querySelector<HTMLElement>("[data-a=undo]")!.focus();
        break;
      }
      case "undo": {
        if (!deleted) break;
        macros.splice(Math.min(deleted.at, macros.length), 0, deleted.m); store();
        const m = deleted.m; deleted = null; undoLine.textContent = "";
        select(m); list.focus();
        break;
      }
    }
  });
  dlg.querySelector<HTMLSelectElement>("[data-a=example]")!.addEventListener("change", e => {
    const s = e.target as HTMLSelectElement, ex = EXAMPLES.find(x => x.id === s.value);
    s.value = "";
    if (ex) { add(t(ex.name), ex.code); code.focus(); }
  });
  file.addEventListener("change", async () => {
    const f = file.files?.[0];
    file.value = "";
    if (!f) return;
    if (f.size > 1e6) { toast(t("{name} is too big for a macro", { name: f.name }), true); return; }
    add(nameOfFile(f.name), (await f.text()).replace(/\r\n?/g, "\n"));
    line("info", t("Imported {name}.", { name: f.name }));
  });
  bfiles.addEventListener("change", () => {
    const fs = [...(bfiles.files ?? [])];
    bfiles.value = "";
    void runFiles(fs.map(f => ({ name: f.name, read: () => f.arrayBuffer() })));
  });
  for (const b of evBoxes) b.addEventListener("change", () => {
    if (!sel) return;
    const on = new Set(sel.events ?? []);
    if (b.checked) on.add(b.dataset.ev as MacroEvent); else on.delete(b.dataset.ev as MacroEvent);
    const ev = MACRO_EVENTS.filter(e => on.has(e));
    if (ev.length) sel.events = ev; else delete sel.events;
    store(); renderList();
  });
  pin.addEventListener("change", () => {
    if (!sel) return;
    if (pin.checked) sel.pinned = true; else delete sel.pinned;
    store();
  });
  nameIn.addEventListener("input", () => {
    if (!sel) return;
    sel.name = nameIn.value.trim() || t("Macro"); sel.at = Date.now(); store();
    const li = list.querySelector(`[data-id="${sel.id}"] > span[translate]`);
    if (li) li.textContent = sel.name;
  });
  code.addEventListener("input", () => {
    if (!sel) return;
    sel.code = code.value; sel.at = Date.now(); store();
    if (badLine) badLine = null;
    renderGutter(); renderRun();
  });
  code.addEventListener("scroll", () => { gut.scrollTop = code.scrollTop; });
  dlg.addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!runBtn.disabled && !runBtn.hidden) void run(); }
    // Stop first: Esc while running stops the macro, the next one closes.
    else if (e.key === "Escape" && running) { e.preventDefault(); if (stopBatch) stopBatch(); else running.stop(); }
  });
  list.addEventListener("keydown", e => {
    if (!macros.length || (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End")) return;
    e.preventDefault();
    const i = sel ? macros.indexOf(sel) : -1;
    const j = e.key === "Home" ? 0 : e.key === "End" ? macros.length - 1 : Math.max(0, Math.min(macros.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)));
    select(macros[j]);
    list.focus();
  });
  completion = bindCompletion(code, dlg, $<HTMLElement>("[data-v=sig]"), $<HTMLElement>(".mac-hint"));
  dlg.addEventListener("close", () => { completion?.close(); if (aside) return; if (stopBatch) stopBatch(); else running?.stop(); opener?.focus?.(); });

  renderList(); renderEditor();
  for (const n of notes) line("info", n);
  dlg.showModal();
  (sel ? code : dlg.querySelector<HTMLElement>("[data-a=new]")!).focus();
}
