// Shared UI building blocks: toasts, modal dialogs (focus trap, Esc, backdrop),
// collapsible side panels, bottom-sheet navigation on phones, tabs, busy buttons
// and empty states. Used by both the 3D view (main.ts) and the PCB view (gerber/panel.ts).
import { icon, type IconName } from "./icons";

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export const storage = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
  remove(k: string) { try { localStorage.removeItem(k); } catch { /* private mode */ } },
};

// ---------- toasts ----------

export type ToastKind = "info" | "success" | "warn" | "error";
/** Info and success toasts dismiss themselves after this many ms. */
export const TOAST_MS = 4000;
/** Warnings stay longer than information, but fade too (weldments exam #9: a warning sat over the view for two hours). */
export const WARN_MS = 10000;
/** Errors fade last (sheet metal exam #2: errors piled up until closed one by one). */
export const ERROR_MS = 12000;
const MAX_TOASTS = 4;

/** Shows a non-blocking notification in the bottom-right stack. */
/** How long a message with an action (Undo) stays: long enough to read it and reach the button. */
export const ACTION_MS = 10000;
export interface ToastAction { label: string; run: () => void }

/**
 * Desktop app: while a native save dialog for a download is open, the page's own "Saved …" notes are not shown. They
 * come the moment the file is handed over, before the person has chosen a name (or pressed Cancel); the dialog says
 * what was really saved once it closes. Warnings and errors still show.
 */
let quiet = 0;
export function quietSaves(on: boolean) { quiet = Math.max(0, quiet + (on ? 1 : -1)); }

export function toast(msg: string, kind: ToastKind | boolean = "info", action?: ToastAction) {
  const k: ToastKind = kind === true ? "error" : kind === false ? "info" : kind;
  if (quiet && !action && (k === "info" || k === "success")) return;
  const host = $("#toasts");
  if (!host) return;
  // The same message again just restarts its timer instead of stacking duplicates.
  for (const t of host.querySelectorAll<HTMLElement>(".toast")) if (t.dataset.msg === msg && t.dataset.kind === k) t.remove();
  const el = document.createElement("div");
  el.className = `toast ${k}`;
  el.dataset.kind = k;
  el.dataset.msg = msg;
  el.setAttribute("role", k === "error" || k === "warn" ? "alert" : "status");
  el.innerHTML = `<span class="msg">${esc(msg)}</span>${action ? `<button class="toast-act">${esc(action.label)}</button>` : ""}<button class="x" aria-label="Dismiss notification" title="Dismiss">✕</button>`;
  el.querySelector(".x")!.addEventListener("click", () => el.remove());
  if (action) el.querySelector(".toast-act")!.addEventListener("click", () => { el.remove(); action.run(); });
  // Not while it holds the focus either (someone tabbing to Undo).
  el.addEventListener("focusin", () => { hover = true; });
  el.addEventListener("focusout", () => { hover = false; if (due) el.remove(); });
  host.appendChild(el);
  // Each toast goes by itself, but not while the pointer is on it.
  let hover = false, due = false;
  el.addEventListener("pointerenter", () => { hover = true; });
  el.addEventListener("pointerleave", () => { hover = false; if (due) el.remove(); });
  window.setTimeout(() => { due = true; if (!hover) el.remove(); }, action ? Math.max(ACTION_MS, k === "error" ? ERROR_MS : 0) : k === "info" || k === "success" ? TOAST_MS : k === "warn" ? WARN_MS : ERROR_MS);
  const all = host.querySelectorAll(".toast");
  for (let i = 0; i < all.length - MAX_TOASTS; i++) all[i].remove();
}

/** Takes down the toasts showing these messages (an error that a later success made out of date). */
export function untoast(msgs: string[]) {
  for (const el of document.querySelectorAll<HTMLElement>("#toasts .toast")) if (msgs.includes(el.dataset.msg ?? "")) el.remove();
}

// ---------- modal dialogs ----------

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function focusables(root: HTMLElement) {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(e => !e.hidden && e.offsetParent !== null && !e.closest("[hidden]"));
}

/** Keeps Tab / Shift+Tab inside `root` while `active()` is true. */
export function trapFocus(root: HTMLElement, active: () => boolean = () => true) {
  root.addEventListener("keydown", e => {
    if (e.key !== "Tab" || !active()) return;
    const f = focusables(root);
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}

/**
 * Wires a <dialog class="modal">: focus trap, Esc (native), close buttons ([data-close]),
 * and closing on a backdrop click when the dialog has data-backdrop-close.
 * Focus returns to the element that opened it.
 */
export function bindModal(d: HTMLDialogElement) {
  let opener: HTMLElement | null = null;
  trapFocus(d, () => d.open);
  d.addEventListener("click", e => {
    if ((e.target as HTMLElement).closest("[data-close]")) { d.close(); return; }
    if (e.target !== d || !("backdropClose" in d.dataset)) return;
    const r = d.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
  });
  d.addEventListener("close", () => { opener?.focus?.(); opener = null; });
  return {
    open() {
      opener = document.activeElement as HTMLElement;
      d.showModal();
      (d.querySelector<HTMLElement>("[autofocus]") ?? focusables(d).at(-1))?.focus();
    },
  };
}

/** Confirmation for destructive actions: a backdrop click does not dismiss it, Esc and Cancel do. */
export function confirmModal(text: string, ok = "Delete", title = "Are you sure?"): Promise<boolean> {
  const d = $<HTMLDialogElement>("#confirm");
  $("#confirm-title").textContent = title;
  $("#confirm-text").textContent = text;
  const okBtn = d.querySelector<HTMLButtonElement>("[data-a=ok]")!;
  okBtn.textContent = ok;
  if (d.open) d.close();
  const opener = document.activeElement as HTMLElement | null;
  d.returnValue = "";
  d.showModal();
  d.querySelector<HTMLButtonElement>("[data-a=cancel]")!.focus();
  return new Promise(resolve => {
    const onClick = (e: Event) => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a) d.close(a);
    };
    // A close event still queued from a previous dialog arrives while this one is open: ignore it.
    const onClose = () => {
      if (d.open) return;
      d.removeEventListener("click", onClick);
      d.removeEventListener("close", onClose);
      opener?.focus?.();
      resolve(d.returnValue === "ok");
    };
    d.addEventListener("click", onClick);
    d.addEventListener("close", onClose);
  });
}

/**
 * A question with a few answers, each a button; the first is the default (Enter). Esc gives null.
 * Used where a CAD app asks a short question in a dialog, such as a dimension that would over-define a sketch.
 */
export function chooseModal(title: string, text: string, options: { key: string; label: string }[]): Promise<string | null> {
  const d = document.createElement("dialog");
  d.className = "modal choose-dlg";
  d.setAttribute("aria-labelledby", "choose-dlg-title");
  const esc = (x: string) => x.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  d.innerHTML = `<form method="dialog"><h3 id="choose-dlg-title">${esc(title)}</h3><p>${esc(text)}</p>`
    + `<div class="choose-opts">${options.map((o, i) => `<button class="btn${i === 0 ? " primary" : ""}" value="${esc(o.key)}" data-choose="${esc(o.key)}">${esc(o.label)}</button>`).join("")}</div></form>`;
  document.body.appendChild(d);
  trapFocus(d, () => d.open);
  const opener = document.activeElement as HTMLElement | null;
  d.returnValue = "";
  d.showModal();
  d.querySelector<HTMLButtonElement>("button")?.focus();
  return new Promise(resolve => {
    d.addEventListener("close", () => {
      const v = d.returnValue;
      d.remove();
      opener?.focus?.();
      resolve(options.some(o => o.key === v) ? v : null);
    }, { once: true });
  });
}

/**
 * A few lines of text, such as a feature comment (gap list M5). OK gives the text (trimmed, "" = remove),
 * Remove gives "", Esc or Cancel gives null.
 */
export function askNote(title: string, value: string): Promise<string | null> {
  const d = document.createElement("dialog");
  d.id = "fcomment-dlg";
  d.className = "modal fcomment-dlg";
  d.setAttribute("aria-labelledby", "fcomment-dlg-title");
  const esc = (x: string) => x.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  d.innerHTML = `<form method="dialog"><h3 id="fcomment-dlg-title" translate="no">${esc(title)}</h3>`
    + `<label class="fcomment-dlg-row"><span>Comment</span><textarea data-a="text" rows="4" spellcheck="true" translate="no"></textarea></label>`
    + `<div class="row end">${value ? `<button class="btn" type="button" data-a="remove">Remove</button>` : ""}<button class="btn" type="button" data-a="cancel">Cancel</button><button class="btn primary" value="ok" data-a="ok">OK</button></div></form>`;
  document.body.appendChild(d);
  trapFocus(d, () => d.open);
  const area = d.querySelector<HTMLTextAreaElement>("textarea")!;
  area.value = value;
  const opener = document.activeElement as HTMLElement | null;
  d.returnValue = "";
  d.showModal();
  area.focus();
  area.select();
  return new Promise(resolve => {
    let out: string | null = null;
    d.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
      if (a === "cancel") d.close("");
      else if (a === "remove") { area.value = ""; d.close("ok"); }
    });
    // Ctrl+Enter is OK; a plain Enter is a new line.
    area.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); d.close("ok"); } });
    d.addEventListener("close", () => {
      if (d.returnValue === "ok") out = area.value.trim();
      d.remove();
      opener?.focus?.();
      resolve(out);
    }, { once: true });
  });
}

/**
 * Asks for a file name before a document is downloaded (exam #9): browsers without the save dialog
 * would otherwise write "Part1.mcadprt" with no chance to name it, where a CAD app shows Save As on the
 * first save. Returns the name with `ext`, or null when cancelled.
 */
export function askFileName(suggested: string, ext: string): Promise<string | null> {
  let d = document.querySelector<HTMLDialogElement>("#name-dlg");
  if (!d) {
    d = document.createElement("dialog");
    d.id = "name-dlg";
    d.className = "modal";
    d.setAttribute("aria-labelledby", "name-dlg-title");
    d.innerHTML = `<form method="dialog"><h3 id="name-dlg-title">Save as</h3>`
      + `<label class="name-dlg-row"><span>File name</span><span class="name-dlg-in"><input id="name-dlg-in" type="text" spellcheck="false" autocomplete="off" translate="no"><span class="name-dlg-ext" translate="no"></span></span></label>`
      + `<p class="name-dlg-err" role="alert" hidden>Type a file name.</p>`
      + `<div class="row end"><button class="btn" type="button" data-a="cancel">Cancel</button><button class="btn primary" value="ok">Save</button></div></form>`;
    document.body.appendChild(d);
    trapFocus(d, () => d!.open);
  }
  const dlg = d;
  const input = dlg.querySelector<HTMLInputElement>("#name-dlg-in")!;
  const err = dlg.querySelector<HTMLElement>(".name-dlg-err")!;
  const base = suggested.endsWith(ext) ? suggested.slice(0, -ext.length) : suggested.replace(/\.[^.]+$/, "");
  input.value = base;
  err.hidden = true;
  dlg.querySelector<HTMLElement>(".name-dlg-ext")!.textContent = ext;
  if (dlg.open) dlg.close();
  const opener = document.activeElement as HTMLElement | null;
  dlg.returnValue = "";
  dlg.showModal();
  input.focus();
  input.select();
  return new Promise(resolve => {
    // Characters no file system takes are dropped; an empty name keeps the dialog open.
    const clean = () => input.value.replace(/[\\/:*?"<>|]/g, "").trim().replace(/\.+$/, "");
    const form = dlg.querySelector("form")!;
    const onSubmit = (e: Event) => { if (!clean()) { e.preventDefault(); err.hidden = false; input.focus(); } };
    const onClick = (e: Event) => { if ((e.target as HTMLElement).closest("[data-a=cancel]")) dlg.close(""); };
    const onClose = () => {
      if (dlg.open) return;
      form.removeEventListener("submit", onSubmit);
      dlg.removeEventListener("click", onClick);
      dlg.removeEventListener("close", onClose);
      opener?.focus?.();
      const name = clean();
      resolve(dlg.returnValue === "ok" && name ? (name.toLowerCase().endsWith(ext.toLowerCase()) ? name : name + ext) : null);
    };
    form.addEventListener("submit", onSubmit);
    dlg.addEventListener("click", onClick);
    dlg.addEventListener("close", onClose);
  });
}

export function initModals() {
  const confirm = $<HTMLDialogElement>("#confirm");
  trapFocus(confirm, () => confirm.open);
  const note = document.querySelector<HTMLDialogElement>("#note-dlg");
  if (note) trapFocus(note, () => note.open);
}

// ---------- tabs ----------

/** role="tablist" behaviour: click or ←/→/Home/End switches, aria-selected and roving tabindex. */
export function bindTabs(list: HTMLElement, onSelect: (tab: string) => void) {
  const tabs = [...list.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const select = (b: HTMLButtonElement, focus = false) => {
    tabs.forEach(t => { const on = t === b; t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; });
    if (focus) b.focus();
    onSelect(b.dataset.tab!);
  };
  /** A strip of tabs one above the other (the folded right panel) is walked with ↑ and ↓ too. */
  const upright = () => getComputedStyle(list).flexDirection === "column";
  tabs.forEach(b => {
    b.addEventListener("click", () => select(b));
    b.addEventListener("keydown", e => {
      // Arrows walk the tabs on offer: a hidden tab (Features with no part open) is skipped.
      const shown = tabs.filter(t => !t.hidden), k = shown.indexOf(b);
      const j = e.key === "ArrowRight" || (e.key === "ArrowDown" && upright()) ? k + 1 : e.key === "ArrowLeft" || (e.key === "ArrowUp" && upright()) ? k - 1 : e.key === "Home" ? 0 : e.key === "End" ? shown.length - 1 : null;
      if (j === null || !shown.length) return;
      e.preventDefault();
      select(shown[(j + shown.length) % shown.length], true);
    });
  });
  return (tab: string) => { const b = tabs.find(t => t.dataset.tab === tab); if (b) select(b); };
}

/**
 * Keeps a strip of side panel tabs on one line, like the icon tabs of other CAD apps' side panels:
 * every tab shows icon + short name while they fit; else only the open tab keeps its name
 * (`tabs-icons`), and when even that is too wide none do (`tabs-bare`). The full name stays in the
 * tooltip and the count badges stay. Re-checked when the strip resizes, a tab is shown or hidden or
 * opened, and when the language changes (callers pass `onLangChange`).
 */
export function fitTabStrip(list: HTMLElement, onLang?: (f: () => void) => void) {
  const fit = () => {
    list.classList.remove("tabs-icons", "tabs-bare");
    if (!list.clientWidth) return;
    if (list.scrollWidth > list.clientWidth + 1) list.classList.add("tabs-icons");
    if (list.scrollWidth > list.clientWidth + 1) list.classList.add("tabs-bare");
  };
  new ResizeObserver(fit).observe(list);
  new MutationObserver(recs => { if (recs.some(r => r.target !== list)) fit(); }).observe(list, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["hidden", "class"] });
  onLang?.(fit);
  fit();
  return fit;
}

// ---------- busy buttons ----------

/** Shows a spinner on `btn` while `work` runs (after one frame, so the spinner paints first). */
export async function busy<T>(btn: HTMLElement | null, work: () => T | Promise<T>): Promise<T> {
  if (!btn) return work();
  btn.classList.add("busy");
  btn.setAttribute("aria-busy", "true");
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  try { return await work(); }
  finally { btn.classList.remove("busy"); btn.removeAttribute("aria-busy"); }
}

// ---------- empty states ----------

const ICONS = { ruler: "measure", layers: "layers", model: "body" } satisfies Record<string, IconName>;

/** Illustration, short description and one call-to-action button. */
export function emptyState(host: HTMLElement, o: { icon: keyof typeof ICONS; title: string; text: string; cta: string; action: () => void }) {
  host.innerHTML = `<div class="empty-state">${icon(ICONS[o.icon], 48)}<h3>${esc(o.title)}</h3><p>${esc(o.text)}</p><button class="btn primary">${esc(o.cta)}</button></div>`;
  host.querySelector("button")!.addEventListener("click", o.action);
}

// ---------- side panels and sheets ----------

export type Breakpoint = "desktop" | "tablet" | "mobile";
export const breakpoint = (): Breakpoint => (innerWidth >= 1280 ? "desktop" : innerWidth >= 768 ? "tablet" : "mobile");

/**
 * Collapsible left/right panels (hamburger, panel button, Ctrl/Cmd+[ and Ctrl/Cmd+]).
 * The state is kept per breakpoint in localStorage; on tablets the PCB layer panel floats
 * over the board and starts closed. On phones the PCB panels open as full-screen sheets
 * from the bottom navigation bar.
 */
export function initPanels(app: HTMLElement, drawingSide?: () => boolean) {
  const key = (side: "left" | "right") => `sv:panel:${side}:${breakpoint()}`;
  const narrow = () => innerWidth <= 900;
  // The start page has no model to list or inspect: both panels stay away until something asks for one.
  const atHome = () => app.classList.contains("home"), homeOpen = new Set<string>(), carried = new Set<string>();
  // Phones and small tablets, 3D view: one panel at a time, a sheet that slides up over the bottom bar (`#m-nav`).
  let sheet3d: "" | "left" | "right" = "";
  const small3d = () => narrow() && !app.classList.contains("gerber");
  const isOpen = (side: "left" | "right") => {
    if (small3d()) return sheet3d === side;
    if (atHome()) return homeOpen.has(side);
    const pcb = app.classList.contains("gerber");
    const v = storage.get(key(side));
    if (v) return v === "open";
    // The 3D view starts with its right panel folded to the strip of page buttons: the model gets the room.
    if (side === "right" && !pcb) return false;
    return !(side === "left" && breakpoint() === "tablet" && app.classList.contains("gerber"));
  };
  const apply = () => {
    for (const side of ["left", "right"] as const) {
      const open = isOpen(side);
      app.classList.toggle(`no-${side}`, !open);
      $(side === "left" ? "#nav-toggle" : "#panel-toggle").setAttribute("aria-expanded", String(open));
    }
    const at = sheet3d === "right" && $("#rt-ai").getAttribute("aria-selected") === "true" ? "ai" : sheet3d;
    mnav.querySelectorAll<HTMLButtonElement>("[data-msheet]").forEach(b => { const on = b.dataset.msheet === at; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
  };
  const mnav = $("#m-nav");
  const setSheet3d = (s: "" | "left" | "right") => { sheet3d = s; apply(); };
  mnav.addEventListener("click", e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-msheet]");
    if (!b) return;
    const k = b.dataset.msheet!, on = b.classList.contains("on");
    if (!k || on) { setSheet3d(""); return; }
    if (k !== "left") {
      const ai = $("#rt-ai"), sel = ai.getAttribute("aria-selected") === "true";
      if (k === "ai") ai.click(); else if (sel) $("#rt-props").click();
    }
    setSheet3d(k === "left" ? "left" : "right");
  });
  // A command's panel lives in the left sheet: it comes up with the command and goes with it.
  const pms = ["#mc-pm", "#sim-pm", "#asm-pm"].map(x => $(x));
  {
    let was = false, before = "" as "" | "left" | "right";
    const seen = new MutationObserver(() => {
      const now = pms.some(p => !p.hidden);
      if (now === was) return;
      was = now;
      if (!small3d()) return;
      if (now) { before = sheet3d; setSheet3d("left"); } else setSheet3d(before);
    });
    for (const p of pms) seen.observe(p, { attributes: true, attributeFilter: ["hidden"] });
  }
  const toggle = (side: "left" | "right") => {
    // a drawing has one side panel, on the left; the 3D view's panels under it stay as they are
    if (app.classList.contains("drawing")) { if (side === "left" && drawingSide) $("#nav-toggle").setAttribute("aria-expanded", String(drawingSide())); return; }
    if (breakpoint() === "mobile" && app.classList.contains("gerber")) { setSheet(side === "left" ? "layers" : "tools"); return; }
    if (small3d()) { setSheet3d(isOpen(side) ? "" : side); return; }
    if (atHome()) { if (!homeOpen.delete(side)) homeOpen.add(side); apply(); return; }
    storage.set(key(side), isOpen(side) ? "closed" : "open");
    apply();
  };
  $("#nav-toggle").addEventListener("click", () => toggle("left"));
  $("#panel-toggle").addEventListener("click", () => toggle("right"));
  // The × in a panel's title row: the button that brings the panel back takes the focus.
  document.querySelectorAll<HTMLElement>("[data-panel-x]").forEach(b => b.addEventListener("click", () => {
    const side = b.dataset.panelX as "left" | "right";
    if (isOpen(side)) toggle(side);
    const back = side === "right" ? $("#rp-tabs [aria-selected=true]") : $("#nav-toggle");
    (back.offsetParent ? back : $(side === "left" ? "#nav-toggle" : "#panel-toggle")).focus();
  }));

  // Phone sheets
  const nav = $("#g-bottomnav");
  let sheetOpener: HTMLElement | null = null;
  const setSheet = (name: string) => {
    if (name && !app.dataset.sheet) sheetOpener = document.activeElement as HTMLElement;
    if (name) app.dataset.sheet = name; else delete app.dataset.sheet;
    nav.querySelectorAll<HTMLButtonElement>("[data-sheet]").forEach(b => {
      const on = b.dataset.sheet === name;
      b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on));
    });
    for (const id of ["#g-left", "#g-right"]) {
      const el = $(id), open = !!name && breakpoint() === "mobile" && (id === "#g-right" ? name === "tools" : name !== "tools");
      if (open) { el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); }
      else { el.removeAttribute("role"); el.removeAttribute("aria-modal"); }
    }
    if (name === "layers" || name === "measures") {
      selectGerberTab?.(name);
      $("#g-left-title").textContent = name === "layers" ? "Layers" : "Measurements";
    }
    if (name) requestAnimationFrame(() => $(name === "tools" ? "#g-right" : "#g-left").querySelector<HTMLElement>(".sheet-close")?.focus());
    else { sheetOpener?.focus?.(); sheetOpener = null; }
  };
  nav.querySelectorAll<HTMLButtonElement>("[data-sheet]").forEach(b => b.addEventListener("click", () => setSheet(b.dataset.sheet!)));
  document.querySelectorAll<HTMLElement>(".sheet-close").forEach(b => b.addEventListener("click", () => setSheet("")));
  for (const id of ["#g-left", "#g-right"]) {
    const el = $(id);
    trapFocus(el, () => !!app.dataset.sheet && breakpoint() === "mobile");
    el.addEventListener("keydown", e => { if (e.key === "Escape" && app.dataset.sheet) { e.stopPropagation(); setSheet(""); } });
  }

  window.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || (e.key !== "[" && e.key !== "]")) return;
    e.preventDefault();
    toggle(e.key === "[" ? "left" : "right");
  });
  let bp = breakpoint(), wasNarrow = narrow();
  window.addEventListener("resize", () => {
    if (breakpoint() === bp && narrow() === wasNarrow) return;
    bp = breakpoint();
    wasNarrow = narrow();
    if (bp !== "mobile" && app.dataset.sheet) setSheet("");
    if (small3d()) sheet3d = pms.some(p => !p.hidden) ? "left" : "";
    apply();
  });
  // The PCB mode switch changes the tablet default.
  let wasPcb = app.classList.contains("gerber"), wasHome = atHome();
  new MutationObserver(() => {
    if (atHome() !== wasHome) {
      wasHome = atHome();
      // what was opened beside the start page (the vault, the Assistant, the tutorial) stays open beside the model, and
      // is there again when the model goes (a discarded first try of the Assistant leads back here)
      if (!wasHome) { carried.clear(); if (!app.classList.contains("gerber")) for (const side of homeOpen) { carried.add(side); storage.set(key(side as "left" | "right"), "open"); } }
      const back = wasHome ? [...carried].filter(x => storage.get(key(x as "left" | "right")) !== "closed") : [];
      // the page changes as a whole: the panels do not slide in with it
      app.style.transition = "none";
      requestAnimationFrame(() => requestAnimationFrame(() => { app.style.transition = ""; }));
      homeOpen.clear(); for (const x of back) homeOpen.add(x);
      apply();
    }
    const pcb = app.classList.contains("gerber");
    if (pcb !== wasPcb) { wasPcb = pcb; if (!pcb && app.dataset.sheet) setSheet(""); apply(); }
  }).observe(app, { attributes: true, attributeFilter: ["class"] });
  apply();
  let selectGerberTab: ((t: string) => void) | null = null;
  return {
    setSheet,
    closeSheet: () => { if (app.dataset.sheet) setSheet(""); },
    /** Closes the floating tablet panel / phone sheet after an action that needs the board visible. */
    revealBoard: () => {
      if (breakpoint() === "mobile") setSheet("");
      else if (breakpoint() === "tablet" && isOpen("left")) toggle("left");
    },
    setGerberTabSelector: (f: (t: string) => void) => { selectGerberTab = f; },
    toggle,
    /** Opens a collapsed side panel. */
    hide: (side: "left" | "right") => { if (isOpen(side)) toggle(side); },
    show: (side: "left" | "right") => { if (!isOpen(side)) toggle(side); },
    apply,
  };
}
export type Panels = ReturnType<typeof initPanels>;

/**
 * Property panel reach (FR-UI-117): a scrolled panel shows a line under its pinned title row, and a
 * viewport confirmation corner mirrors the ✓/✕ of a panel that has them (the assembly panels; the part
 * modeller drives its own `#mc-confirm`).
 */
export function initConfirmCorners() {
  document.addEventListener("scroll", e => {
    const el = e.target;
    if (el instanceof HTMLElement && el.classList.contains("pm")) el.classList.toggle("scrolled", el.scrollTop > 0);
  }, true);
  for (const [cornerId, pmId] of [["asm-confirm", "asm-pm"]] as const) {
    const corner = document.getElementById(cornerId), pm = document.getElementById(pmId);
    if (!corner || !pm) continue;
    const okOf = () => pm.hidden ? null : pm.querySelector<HTMLButtonElement>(".pm-top .pm-ok");
    const cancelOf = () => pm.hidden ? null : pm.querySelector<HTMLButtonElement>(".pm-top .pm-cancel");
    const ok = corner.querySelector<HTMLButtonElement>(".mc-ok")!, cancel = corner.querySelector<HTMLButtonElement>(".mc-cancel")!;
    const sync = () => {
      const o = okOf(), c = cancelOf();
      corner.hidden = !o;
      if (!pm.hidden) pm.classList.toggle("scrolled", pm.scrollTop > 0);
      cancel.hidden = !c;
      if (o) { ok.title = o.title; ok.setAttribute("aria-label", o.getAttribute("aria-label") ?? o.title); }
      if (c) { cancel.title = c.title; cancel.setAttribute("aria-label", c.getAttribute("aria-label") ?? c.title); }
    };
    ok.addEventListener("click", () => okOf()?.click());
    cancel.addEventListener("click", () => cancelOf()?.click());
    new MutationObserver(sync).observe(pm, { childList: true, attributes: true, attributeFilter: ["hidden"] });
    sync();
  }
}

const namedPanels = new WeakSet<HTMLElement>();

/** Point a panel's accessible name at its title (h3/h4), by reference so names stay out of attributes. */
function nameByTitle(pm: HTMLElement): void {
  const h = pm.querySelector<HTMLElement>("h3, h4");
  if (!h) { pm.removeAttribute("aria-labelledby"); return; }
  if (!h.id) h.id = `${pm.id || "pm"}-title`;
  if (pm.getAttribute("aria-labelledby") !== h.id) pm.setAttribute("aria-labelledby", h.id);
}

/** Give a command panel the keyboard: focusable, named by its title (kept across redraws), focused without scrolling. */
export function focusPanel(pm: HTMLElement): void {
  pm.tabIndex = -1;
  pm.setAttribute("role", "region");
  nameByTitle(pm);
  if (!namedPanels.has(pm)) {
    namedPanels.add(pm);
    new MutationObserver(() => nameByTitle(pm)).observe(pm, { childList: true });
  }
  pm.focus({ preventScroll: true });
}

/**
 * ✓ on a command panel that still lacks something: the panel says what, in red under its title, and stays open. A
 * message at the corner fades and lies away from where the answer goes. The next pick redraws the panel without it.
 */
export function panelLack(pm: HTMLElement, text: string) {
  pm.querySelector("[data-lack]")?.remove();
  const p = document.createElement("p");
  p.className = "pm-err";
  p.dataset.lack = "";
  p.setAttribute("role", "alert");
  p.textContent = `⚠ ${text}`;
  const top = pm.querySelector(".pm-top");
  if (top) top.after(p); else pm.prepend(p);
  p.scrollIntoView({ block: "nearest" });
  pm.addEventListener("input", () => p.remove(), { once: true });
}
