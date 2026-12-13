// Questions a macro asks while it runs (FR-SC-142): one small window per question (value, text, choice, yes or no,
// a file), or a bar over the view while faces and edges are picked. Cancel, Esc or ✕ answers null, which stops the run.
import { t } from "../i18n";
import { readValue, TEXT_FILE_MAX, type AskRequest } from "./ask";
import type { Selection } from "./api";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const MODEL_FILES = ["step", "stp", "iges", "igs", "brep", "brp"];
const extOf = (n: string) => (n.match(/\.([^.]+)$/)?.[1] ?? "").toLowerCase();

export interface AskHost {
  /** Faces and edges picked in the view now. */
  selection?(): Selection;
  /** Steps the Macros window aside while picking (true) and back (false). */
  aside?(on: boolean): void;
}

/** State the tests read (`__sv.macros().asks`). */
export const askState = { asked: 0, last: null as AskRequest | null, open: false };

/** Asks the person; resolves with the answer, or null when they cancel. */
export function askPerson(q: AskRequest, host: AskHost): Promise<unknown> {
  askState.asked++; askState.last = q;
  return q.kind === "pick" ? pickBar(q, host) : askWindow(q);
}

function askWindow(q: Exclude<AskRequest, { kind: "pick" }>): Promise<unknown> {
  document.getElementById("mac-ask")?.remove();
  const opener = document.activeElement as HTMLElement | null;
  const dlg = document.createElement("dialog");
  dlg.id = "mac-ask";
  dlg.className = "modal mac-ask";
  dlg.setAttribute("aria-labelledby", "mac-ask-t");
  dlg.setAttribute("aria-describedby", "mac-ask-q");
  const title = q.kind === "file" || q.kind === "model" ? t("The macro needs a file") : t("The macro asks");
  let body = "";
  const unit = q.kind === "value" ? (q.unit === "mm" ? "mm" : q.unit === "deg" ? "°" : "") : "";
  if (q.kind === "value") {
    body = `<label class="mac-askf"><span class="sr-only">${esc(t("Value"))}</span><input type="text" data-k="v" inputmode="decimal" autocomplete="off" spellcheck="false" value="${q.def != null ? esc(String(q.def)) : ""}" aria-describedby="mac-ask-bad" />${unit ? `<span class="muted">${esc(unit)}</span>` : ""}</label>`
      + `<p class="muted mac-askhint">${esc(q.unit === "deg" ? t("A number in degrees, or with a unit such as 0.5 rad.") : q.unit === "mm" ? t("A number in mm, or with a unit such as 2 in.") : t("A number."))}${q.min != null || q.max != null ? ` ${esc(q.min != null && q.max != null ? t("From {a} to {b}.", { a: q.min, b: q.max }) : q.min != null ? t("At least {a}.", { a: q.min }) : t("At most {b}.", { b: q.max! }))}` : ""}</p>`;
  } else if (q.kind === "text") {
    body = `<label class="mac-askf"><span class="sr-only">${esc(t("Answer"))}</span><input type="text" data-k="v" autocomplete="off" maxlength="1000" value="${esc(q.def ?? "")}" /></label>`;
  } else if (q.kind === "choice") {
    body = `<fieldset class="mac-askc"><legend class="sr-only">${esc(t("Options"))}</legend>${q.options.map((o, i) => `<label class="chk"><input type="radio" name="mac-askc" value="${i}"${(q.def ?? q.options[0]) === o ? " checked" : ""} /> <span translate="no">${esc(o)}</span></label>`).join("")}</fieldset>`;
  } else if (q.kind === "file" || q.kind === "model") {
    const exts = q.kind === "model" ? MODEL_FILES : q.accept;
    body = `<div class="row mac-askfile"><button type="button" class="btn" data-a="choose">${esc(t("Choose file…"))}</button><span class="muted" data-v="fname">${esc(t("No file chosen"))}</span></div>`
      + `<p class="muted mac-askhint">${esc(q.kind === "model" ? t("STEP, IGES or BREP.") : t("Files: {list}. At most 5 MB.", { list: exts.map(x => x.toUpperCase()).join(", ") }))}</p>`
      + `<input type="file" hidden data-a="file" accept="${exts.map(x => `.${x}`).join(",")}" />`;
  }
  const ok = q.kind === "yesno" ? t("Yes") : q.kind === "file" || q.kind === "model" ? t("Use file") : t("OK");
  dlg.innerHTML = `<form method="dialog" novalidate><div class="modal-head"><h3 id="mac-ask-t">${esc(title)}</h3><button type="button" class="btn small" data-a="x" aria-label="${esc(t("Cancel and stop the macro"))}" title="${esc(t("Cancel and stop the macro"))}">✕</button></div>`
    + `<p id="mac-ask-q" class="mac-askq" translate="no">${esc(q.prompt)}</p>${body}`
    + `<p id="mac-ask-bad" class="mac-askbad" role="alert" hidden></p>`
    + `<div class="row end mac-askfoot"><button type="button" class="btn" data-a="cancel">${esc(t("Cancel and stop"))}</button>${q.kind === "yesno" ? `<button type="button" class="btn" data-a="no">${esc(t("No"))}</button>` : ""}<button type="submit" class="btn primary" data-a="ok"${q.kind === "file" || q.kind === "model" ? " disabled" : ""}>${esc(ok)}</button></div></form>`;
  document.body.appendChild(dlg);
  const $ = <T extends HTMLElement>(s: string) => dlg.querySelector<T>(s);
  const bad = $<HTMLElement>("#mac-ask-bad")!, okBtn = $<HTMLButtonElement>("[data-a=ok]")!, input = $<HTMLInputElement>("[data-k=v]");
  let chosen: { name: string; value: unknown } | null = null;
  return new Promise(resolve => {
    let answered = false;
    const end = (v: unknown) => { if (answered) return; answered = true; askState.open = false; dlg.close(); dlg.remove(); if (opener?.isConnected) opener.focus(); resolve(v); };
    const say = (msg: string) => { bad.textContent = msg; bad.hidden = !msg; input?.setAttribute("aria-invalid", msg ? "true" : "false"); };
    const submit = () => {
      if (q.kind === "value") {
        const r = readValue(input!.value, q);
        if ("error" in r) { say(t(r.error, r.params)); input!.focus(); return; }
        end(r.value);
      } else if (q.kind === "text") end(input!.value);
      else if (q.kind === "choice") end(q.options[+(dlg.querySelector<HTMLInputElement>("input[name=mac-askc]:checked")?.value ?? 0)]);
      else if (q.kind === "yesno") end(true);
      else if (chosen) end(chosen.value);
    };
    dlg.addEventListener("submit", e => { e.preventDefault(); submit(); });
    dlg.addEventListener("cancel", e => { e.preventDefault(); end(null); });
    input?.addEventListener("input", () => say(""));
    const fileIn = $<HTMLInputElement>("[data-a=file]");
    fileIn?.addEventListener("change", async () => {
      const f = fileIn.files?.[0];
      fileIn.value = "";
      if (!f) return;
      const exts = q.kind === "model" ? MODEL_FILES : q.kind === "file" ? q.accept : [];
      chosen = null; okBtn.disabled = true;
      $<HTMLElement>("[data-v=fname]")!.textContent = f.name;
      if (!exts.includes(extOf(f.name))) { say(t("{name} is not one of: {list}", { name: f.name, list: exts.map(x => x.toUpperCase()).join(", ") })); return; }
      if (q.kind === "file" && f.size > TEXT_FILE_MAX) { say(t("{name} is bigger than 5 MB", { name: f.name })); return; }
      say("");
      chosen = { name: f.name, value: q.kind === "model" ? { name: f.name, data: await f.arrayBuffer() } : { name: f.name, text: (await f.text()).replace(/^﻿/, "") } };
      okBtn.disabled = false; okBtn.focus();
    });
    dlg.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a === "x" || a === "cancel") end(null);
      else if (a === "no") end(false);
      else if (a === "choose") fileIn?.click();
    });
    askState.open = true;
    dlg.showModal();
    const first = input ?? dlg.querySelector<HTMLElement>("input[name=mac-askc]:checked") ?? $<HTMLElement>("[data-a=choose]") ?? okBtn;
    first.focus();
    if (input) input.select();
  });
}

/** Picking in the view: the Macros window steps aside and a bar says what to pick, how many are picked, Done and Cancel. */
function pickBar(q: Extract<AskRequest, { kind: "pick" }>, host: AskHost): Promise<unknown> {
  if (!host.selection) return Promise.reject(new Error("Picking is not possible here"));
  document.getElementById("mac-pick")?.remove();
  host.aside?.(true);
  const bar = document.createElement("div");
  bar.id = "mac-pick";
  bar.className = "mac-pick";
  bar.setAttribute("role", "region");
  bar.setAttribute("aria-label", t("Macro question"));
  const how = q.count === 1
    ? (q.what === "face" ? t("Pick a face in the view.") : q.what === "edge" ? t("Pick an edge in the view.") : t("Pick a face or an edge in the view."))
    : t("Pick up to {n} {what} in the view; Ctrl+click adds more.", { n: q.count, what: q.what === "face" ? t("faces") : q.what === "edge" ? t("edges") : t("faces or edges") });
  bar.innerHTML = `<p class="mac-pickq"><span translate="no">${esc(q.prompt)}</span> <span class="muted">${esc(how)}</span></p>`
    + `<span class="mac-pickn" data-v="n" role="status" aria-live="polite"></span>`
    + `<button type="button" class="btn primary" data-a="done">${esc(t("Done"))}</button><button type="button" class="btn" data-a="cancel">${esc(t("Cancel and stop"))}</button>`;
  document.body.appendChild(bar);
  const n = bar.querySelector<HTMLElement>("[data-v=n]")!, done = bar.querySelector<HTMLButtonElement>("[data-a=done]")!;
  const picked = (): Selection => {
    const s = host.selection!() ?? { faces: [], edges: [] };
    return { faces: q.what === "edge" ? [] : s.faces, edges: q.what === "face" ? [] : s.edges };
  };
  return new Promise(resolve => {
    let last = "";
    const show = () => {
      const s = picked(), k = s.faces.length + s.edges.length;
      const text = t("{k} of {n} picked", { k, n: q.count });
      if (text !== last) { n.textContent = last = text; }
      const why = k === 0 ? t("Pick in the view first") : k > q.count ? t("Too many picked: {n} at most", { n: q.count }) : "";
      done.disabled = !!why;
      done.title = why;
      done.setAttribute("aria-description", why);
    };
    const timer = setInterval(show, 250);
    const end = (v: unknown) => { clearInterval(timer); bar.remove(); window.removeEventListener("keydown", key, true); host.aside?.(false); resolve(v); };
    const key = (e: KeyboardEvent) => { if (e.key === "Enter" && !done.disabled && !(e.target as HTMLElement)?.closest?.("input, textarea, select")) { e.preventDefault(); end(picked()); } };
    window.addEventListener("keydown", key, true);
    bar.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a === "done" && !done.disabled) end(picked());
      else if (a === "cancel") end(null);
    });
    show();
    (done.disabled ? bar.querySelector<HTMLElement>("[data-a=cancel]")! : done).focus();
  });
}
