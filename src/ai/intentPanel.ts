// The Assistant page's "Tidy up my model" section (docs/FRS-ai.md AI9, FR-AI-070..072): default names, sketches that
// are not fully defined, conflicting or lost sketches, the same length typed in several places, unused or empty
// sketches and empty folders. Every fix is one undo step; nothing here needs a key but Name with Assistant.
import { t } from "../i18n";
import type { PartDoc } from "../model/types";
import { applyAll, applyDefine, applyDelete, applyLink, applyRemoveFolder, applyRename, findIntent, lengthText, nameRequest, nextVarName, varNameProblem, type Finding } from "./intent";

export interface IntentHost {
  doc(): PartDoc | null;
  /** Why the part cannot be tidied now ("" = it can). */
  why(): string;
  /** One undo step; `fn` changes the copy of the document it is handed. False when nothing was done. */
  change(label: string, fn: (d: PartDoc) => boolean): boolean;
  show(id: string): void;
  edit(id: string): void;
  askWhy(): string;
  /** Puts a request in the composer; it is not sent. */
  ask(text: string): void;
}

const STORE = "mc:aiIntent";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const tr = (k: string, p?: Record<string, string | number>) => t(k, p);

type Group = "sketch" | "name" | "repeat" | "unused";
const GROUP: Record<Finding["kind"], Group> = { conflict: "sketch", lost: "sketch", define: "sketch", name: "name", repeat: "repeat", unused: "unused", empty: "unused", folder: "unused" };
const GROUP_TITLE: Record<Group, string> = { sketch: "Sketches", name: "Default names", repeat: "Repeated sizes", unused: "Not used" };
const WHY: Record<Finding["kind"], string> = {
  conflict: "Its relations or dimensions fight each other, so the features built on it may fail",
  lost: "Model edges it followed are gone; its curves stay where they were last",
  define: "A drag or a changed size can move it in ways you did not mean",
  name: "A default name says nothing about what the feature is for",
  repeat: "Changing this size means finding every place; one variable changes them together",
  unused: "Nothing is built from this sketch",
  empty: "This sketch has nothing drawn in it",
  folder: "This folder holds nothing",
};

/** A finding's own key: a sketch can have a name finding and a define finding under one feature id. */
const keyOf = (f: Finding) => (f.kind === "repeat" ? f.id : `${f.kind}:${f.id}`);

export class IntentSection {
  private open = (() => { try { return localStorage.getItem(STORE) === "1"; } catch { return false; } })();
  /** Text typed into a line's field, by finding id (kept across redraws). */
  private typed = new Map<string, string>();
  /** A line's own note after a fix that did nothing (Fully define found nothing to add). */
  private notes = new Map<string, string>();
  /** What the last fix did, shown under the section's buttons. */
  /** The last fix's message, made in the language shown when drawn. */
  private done: (() => string) | null = null;
  private doneText() { return this.done?.() ?? ""; }
  private memo: { doc: PartDoc; key: string; list: Finding[] } | null = null;

  constructor(private host: IntentHost) {}

  toggle(open: boolean) { this.open = open; try { localStorage.setItem(STORE, open ? "1" : "0"); } catch { /* full */ } }
  show() { this.toggle(true); }

  /** Findings for the shown part, cached by document and language. */
  private list(): { doc: PartDoc; list: Finding[] } | null {
    const doc = this.host.doc();
    if (!doc || this.host.why()) return null;
    const key = t("Sketch");
    if (this.memo?.doc !== doc || this.memo.key !== key) {
      // A new document: forget fields typed for findings that are gone.
      const list = findIntent(doc, tr);
      const ids = new Set(list.map(keyOf));
      for (const k of [...this.typed.keys()]) if (!ids.has(k)) this.typed.delete(k);
      for (const k of [...this.notes.keys()]) if (!ids.has(k)) this.notes.delete(k);
      this.memo = { doc, key, list };
    }
    return { doc, list: this.memo.list };
  }

  sig() {
    const n = this.list();
    return `${this.host.why()}|${this.host.askWhy()}|${n ? JSON.stringify(n.list) : ""}|${this.doneText()}`;
  }

  state() {
    const n = this.list();
    return { open: this.open, findings: n?.list ?? [], done: this.doneText(), notes: Object.fromEntries(this.notes) };
  }

  private badge(list: Finding[]) {
    return list.length ? t("{n} to tidy", { n: list.length }) : t("Tidy");
  }

  html(): string {
    const n = this.list(), why = this.host.why();
    const badge = n ? ` <span class="ai-xn muted" data-v="itcount">${esc(this.badge(n.list))}</span>` : "";
    return `<details class="ai-intent"${this.open ? " open" : ""}><summary>${t("Tidy up my model")}${badge}</summary>
<div class="ai-xbody">
  <p class="muted ai-dfmhelp">${t("Names, undefined sketches, repeated sizes and leftovers. No key needed")}</p>
  ${!n ? `<p class="muted" data-v="itwhy">${esc(t(why || "Open a part to tidy it"))}</p>` : this.body(n.doc, n.list)}
</div></details>`;
  }

  private body(doc: PartDoc, list: Finding[]) {
    const dt = this.doneText(), done = dt ? `<p class="ai-dfmok" role="status" data-v="itdone">${esc(dt)}</p>` : "";
    if (!doc.features.length) return `${done}<p class="muted" data-v="itempty">${t("The part has no features yet")}</p>`;
    if (!list.length) return `${done}<p class="ai-dfmok" role="status" data-v="itok">${t("Nothing to tidy: names, sketches and sizes look fine")}</p>`;
    const safe = this.safeCount(list), askWhy = this.host.askWhy(), names = list.some(f => f.kind === "name");
    const dis = (w: string) => (w ? ` disabled title="${esc(t(w))}" aria-description="${esc(t(w))}"` : "");
    let out = `<div class="row ai-itall"><button class="btn small primary" data-it="all"${safe ? "" : dis("Nothing here can be tidied without your choice")}>${t("Clean up all")}</button>${names ? `<button class="btn small" data-it="ask"${dis(askWhy)}>${t("Name with Assistant")}</button>` : ""}</div>
<p class="muted ai-dfmhelp" data-v="itallhelp">${t("Clean up all renames, fully defines what it can and removes empty sketches and folders in one undo step. Linking sizes and deleting sketches with curves are left to you")}</p>${done}`;
    for (const g of ["sketch", "name", "repeat", "unused"] as Group[]) {
      const items = list.filter(f => GROUP[f.kind] === g);
      if (!items.length) continue;
      out += `<h4 class="ai-dfmh">${t(GROUP_TITLE[g])} <span class="muted">${items.length}</span></h4><ul class="ai-itlist" role="list">${items.map(f => this.line(doc, f)).join("")}</ul>`;
    }
    return out;
  }

  /** How many findings Clean up all would act on. */
  private safeCount(list: Finding[]) {
    return list.filter(f => f.kind === "name" || f.kind === "define" || f.kind === "empty" || f.kind === "folder").filter(f => !this.notes.has(keyOf(f))).length;
  }

  private line(doc: PartDoc, f: Finding): string {
    const key = keyOf(f), id = esc(key), name = (s: string) => `<b translate="no">${esc(s)}</b>`;
    const btn = (a: string, label: string, aria: string) => `<button class="btn small" data-it="${a}" aria-label="${esc(aria)}">${label}</button>`;
    const note = this.notes.get(key);
    const why = `<p class="muted ai-xhint" data-v="itwhy">${esc(t(WHY[f.kind]))}</p>`;
    switch (f.kind) {
      case "name": {
        const v = this.typed.get(key) ?? f.to, fid = `ai-itn-${id}`;
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead">${name(f.name)}</p>${why}
  <span class="ai-itrow"><label class="sr-only" for="${fid}">${esc(t("New name for {name}", { name: f.name }))}</label><input id="${fid}" class="ai-itin" data-it-in="${id}" value="${esc(v)}" spellcheck="false" translate="no" aria-describedby="ai-itb-${id}" />
  ${btn("rename", t("Rename"), t("Rename {name}", { name: f.name }))}${btn("show", t("Show"), t("Show {name}", { name: f.name }))}</span>
  <span class="ai-pbad" id="ai-itb-${id}" role="alert"></span></li>`;
      }
      case "define":
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead">${name(f.name)} <span class="ai-xcause ai-warning">${esc(t("{n} free direction|{n} free directions", { n: f.dof }))}</span></p>${why}
  ${note ? `<p class="ai-dfmstale" role="status" data-v="itnote">${esc(t(note))}</p>` : ""}
  <span class="ai-dfmact">${note ? "" : btn("define", t("Fully define"), t("Fully define {name}", { name: f.name }))}${btn("edit", t("Edit"), t("Edit {name}", { name: f.name }))}${btn("show", t("Show"), t("Show {name}", { name: f.name }))}</span></li>`;
      case "conflict": case "lost":
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead">${name(f.name)} <span class="ai-xcause ai-bad">${esc(t(f.kind === "conflict" ? "Conflicts" : "Lost edges"))}</span></p>${why}
  <span class="ai-dfmact">${btn("edit", t("Edit"), t("Edit {name}", { name: f.name }))}${btn("show", t("Show"), t("Show {name}", { name: f.name }))}</span></li>`;
      case "repeat": {
        const v = this.typed.get(key) ?? nextVarName(doc), fid = `ai-itv-${id}`, bad = varNameProblem(doc, v);
        const value = lengthText(f.value, doc.units?.length ?? "mm", tr);
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead"><span translate="no">${esc(value)}</span> <span class="muted">${esc(t("in {n} places", { n: f.places.length }))}</span></p>
  <p class="ai-itplaces" translate="no" data-v="itplaces">${esc(f.places.map(p => p.label).join(", "))}</p>${why}
  <span class="ai-itrow"><label for="${fid}">${t("Variable")}</label><input id="${fid}" class="ai-itin" data-it-in="${id}" value="${esc(v)}" spellcheck="false" translate="no" aria-describedby="ai-itb-${id}"${bad ? ' aria-invalid="true"' : ""} />
  <button class="btn small" data-it="link"${bad ? ` disabled aria-description="${esc(t(bad))}"` : ""}>${t("Link")}</button></span>
  <span class="ai-pbad" id="ai-itb-${id}" role="alert" data-v="itbad">${bad && this.typed.has(key) ? esc(t(bad)) : ""}</span></li>`;
      }
      case "unused": case "empty":
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead">${name(f.name)}</p>${why}
  <span class="ai-dfmact">${btn("delete", t("Delete"), t("Delete {name}", { name: f.name }))}${f.kind === "unused" ? btn("show", t("Show"), t("Show {name}", { name: f.name })) : ""}</span></li>`;
      case "folder":
        return `<li class="ai-itl" data-it-f="${id}"><p class="ai-xhead">${name(f.name)}</p>${why}
  <span class="ai-dfmact">${btn("remove", t("Remove"), t("Remove folder {name}", { name: f.name }))}</span></li>`;
    }
  }

  /** Called by the panel to redraw; `focus` = a selector to give focus to afterwards ("" = keep it where it is). */
  onRedraw: (focus: string) => void = () => {};

  private finding(key: string) { return this.list()?.list.find(f => keyOf(f) === key) ?? null; }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-it]");
    if (!b) return false;
    if ((b as HTMLButtonElement).disabled) return true;
    this.act(b.dataset.it!, b.closest<HTMLElement>("[data-it-f]")?.dataset.itF ?? "");
    return true;
  }

  /** Typing in a line's field: kept, and a variable name checked as typed. */
  input(e: Event): boolean {
    const el = e.target as HTMLInputElement;
    const id = el.dataset?.itIn;
    if (!id) return false;
    this.typed.set(id, el.value);
    const f = this.finding(id), doc = this.host.doc();
    if (f?.kind === "repeat" && doc) {
      const bad = varNameProblem(doc, el.value), li = el.closest("li");
      const msg = li?.querySelector<HTMLElement>("[data-v=itbad]"), link = li?.querySelector<HTMLButtonElement>("[data-it=link]");
      if (msg) msg.textContent = bad ? t(bad) : "";
      if (bad) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
      if (link) { link.disabled = !!bad; if (bad) link.setAttribute("aria-description", t(bad)); else link.removeAttribute("aria-description"); }
    }
    return true;
  }

  /** Enter in a field runs its line's button; Esc puts the suggested text back. */
  key(e: KeyboardEvent): boolean {
    const el = e.target as HTMLInputElement;
    const id = el.dataset?.itIn;
    if (!id || e.isComposing) return false;
    const f = this.finding(id);
    if (e.key === "Enter") { e.preventDefault(); if (f) this.act(f.kind === "repeat" ? "link" : "rename", id); return true; }
    if (e.key === "Escape" && this.typed.has(id)) {
      e.preventDefault();
      e.stopPropagation();
      this.typed.delete(id);
      this.onRedraw(`[data-it-in="${id}"]`);
      return true;
    }
    return false;
  }

  private act(a: string, key: string) {
    const f = key ? this.finding(key) : null;
    const nextSel = f ? this.next(key) : "";
    const after = (sel: string) => { this.memo = null; this.onRedraw(sel); };
    if (a === "show" && f) return this.host.show(f.id);
    if (a === "edit" && f) return this.host.edit(f.id);
    if (a === "ask") { const n = this.list(); if (n) this.host.ask(nameRequest(n.doc, n.list, tr)); return; }
    if (a === "rename" && f?.kind === "name") {
      const to = (this.typed.get(key) ?? f.to).trim();
      if (!to) { this.flag(key, t("Type a name")); return; }
      if (to === f.name) { this.flag(key, t("That is its name already")); return; }
      if (this.host.doc()?.features.some(x => x.id !== f.id && x.name === to)) { this.flag(key, t("Another feature has this name")); return; }
      if (this.host.change(`Rename ${f.name}`, d => applyRename(d, f.id, to))) this.done = () => t("Renamed {from} to {to}", { from: f.name, to });
      this.typed.delete(key);
      return after(nextSel);
    }
    if (a === "define" && f?.kind === "define") {
      let added = 0;
      this.host.change(`Fully define ${f.name}`, d => (added = applyDefine(d, f.id)) > 0);
      if (added) this.done = () => t("Fully defined {name}: {n} added", { name: f.name, n: added });
      else this.notes.set(key, "Fully define could not add anything here. Open the sketch to add relations or dimensions");
      return after(added ? nextSel : `[data-it-f="${key}"] [data-it=edit]`);
    }
    if (a === "link" && f?.kind === "repeat") {
      const doc = this.host.doc(), name = (this.typed.get(key) ?? (doc ? nextVarName(doc) : "")).trim();
      if (!doc || varNameProblem(doc, name)) return;
      if (this.host.change(`Link ${f.places.length} sizes to ${name}`, d => { applyLink(d, f, name); return true; })) this.done = () => t("{n} places now use {name}", { n: f.places.length, name });
      this.typed.delete(key);
      return after(nextSel);
    }
    if (a === "delete" && f && (f.kind === "unused" || f.kind === "empty")) {
      if (this.host.change(`Delete ${f.name}`, d => applyDelete(d, f.id))) this.done = () => t("Deleted {name}", { name: f.name });
      return after(nextSel);
    }
    if (a === "remove" && f?.kind === "folder") {
      if (this.host.change("Remove empty folder", d => applyRemoveFolder(d, f.id))) this.done = () => t("Removed folder {name}", { name: f.name });
      return after(nextSel);
    }
    if (a === "all") {
      const n = this.list();
      if (!n) return;
      const list = n.list.filter(x => !this.notes.has(keyOf(x)));
      let c = { renamed: 0, defined: 0, deleted: 0, folders: 0 };
      this.host.change("Clean up the model", d => { c = applyAll(d, list); return c.renamed + c.defined + c.deleted + c.folders > 0; });
      const cc = c;
      const parts = () => [cc.renamed ? t("{n} renamed", { n: cc.renamed }) : "", cc.defined ? t("{n} sketch fully defined|{n} sketches fully defined", { n: cc.defined }) : "", cc.deleted ? t("{n} empty sketch deleted|{n} empty sketches deleted", { n: cc.deleted }) : "", cc.folders ? t("{n} empty folder removed|{n} empty folders removed", { n: cc.folders }) : ""].filter(Boolean);
      this.done = () => parts().length ? t("Cleaned up: {what}. Undo puts it all back", { what: parts().join(", ") }) : t("Clean up all found nothing it could do");
      this.typed.clear();
      return after("[data-it=all]");
    }
  }

  /** Where focus goes after a line is fixed: the next line's first button, else Clean up all, else the section. */
  private next(key: string) {
    const list = (this.list()?.list ?? []).map(keyOf);
    const i = list.indexOf(key), nx = list[i + 1] ?? list[i - 1];
    // A sketch's other line keeps its feature id, so its selector still finds it after the fix.
    return nx && nx !== key ? `[data-it-f="${CSS.escape(nx)}"] input, [data-it-f="${CSS.escape(nx)}"] button` : ".ai-intent summary";
  }

  private flag(id: string, msg: string) {
    const el = document.getElementById(`ai-itb-${id}`), inp = document.querySelector<HTMLInputElement>(`[data-it-in="${CSS.escape(id)}"]`);
    if (el) el.textContent = msg;
    if (inp) { inp.setAttribute("aria-invalid", "true"); inp.focus(); }
  }
}
