// Command tooltips (FR-UI-112): a command button's tooltip shows its label, its shortcut key and a one-line
// description; a disabled button says why (its `data-why`). The text comes from the button itself: the label
// from `.mc-l` (or aria-label), the description from `title`, whose trailing "(key)" becomes the shortcut.
import { t } from "./i18n";
import { tipParts } from "./tipText";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/**
 * Rich tooltips for the command buttons under `root` (the command bar). The native title is taken off as soon as
 * the pointer reaches a button (or it gets focus) and put back once the pointer leaves it, so the browser's own
 * tooltip never shows beside ours: WebKitGTK (the desktop app) shows a title tooltip about as fast as ours and
 * keeps the one it computed on the last pointer move, so taking the title off only when ours showed left both on
 * screen. Disabled buttons get no pointer events, so the button is found from the pointer position.
 */
export function bindCommandTips(root: HTMLElement, selector = ".mc-b, .mc-caret") {
  /** The command that was just clicked: its tooltip stays away until the pointer goes to another one. */
  let done = "";
  const idOf = (b: HTMLElement) => b.id || JSON.stringify({ ...b.dataset, tipTitle: "" });
  let tip: HTMLElement | null = null, cur: HTMLElement | null = null, held: HTMLElement | null = null, timer = 0;
  /** Takes the title off `b` (kept in `data-tip-title`), putting back the one taken off another button. */
  const hold = (b: HTMLElement | null) => {
    if (held === b) {
      // A redraw may have set a new title on the button the pointer is on.
      if (b && b.hasAttribute("title")) { b.dataset.tipTitle = b.title; b.removeAttribute("title"); }
      return;
    }
    if (held && held.dataset.tipTitle != null) {
      if (held.dataset.tipTitle) held.title = held.dataset.tipTitle;
      delete held.dataset.tipTitle;
    }
    held = b;
    if (b && b.dataset.tipTitle == null) { b.dataset.tipTitle = b.title; b.removeAttribute("title"); }
  };
  const hide = () => {
    clearTimeout(timer);
    cur?.removeAttribute("aria-describedby");
    cur = null;
    tip?.remove();
    tip = null;
  };
  const show = (b: HTMLElement) => {
    hold(b);
    const title = b.dataset.tipTitle ?? "";
    if (!title && !b.dataset.why) return;
    const label = (b.querySelector(".mc-l")?.textContent ?? b.getAttribute("aria-label") ?? "").replace(/\s*▾\s*$/, "").trim();
    const p = tipParts(label, title, (b as HTMLButtonElement).disabled || b.getAttribute("aria-disabled") === "true" ? b.dataset.why ?? null : null);
    tip = document.createElement("div");
    tip.id = "cm-tip";
    tip.className = "cm-tip";
    tip.setAttribute("role", "tooltip");
    tip.innerHTML = `<div class="cm-tip-h"><b>${esc(p.label || p.text)}</b>${p.key ? `<kbd>${esc(p.key)}</kbd>` : ""}</div>`
      + (p.label && p.text ? `<div class="cm-tip-d">${esc(p.text)}</div>` : "")
      + (p.why ? `<div class="cm-tip-w">${esc(t("Unavailable: {why}", { why: t(p.why) }))}</div>` : "");
    document.body.appendChild(tip);
    b.setAttribute("aria-describedby", "cm-tip");
    const r = b.getBoundingClientRect(), w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
    tip.style.top = `${r.bottom + 6}px`;
  };
  /** The button under the pointer, if it is one of ours. */
  const under = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const b = el?.closest<HTMLElement>(selector) ?? null;
    return b && root.contains(b) ? b : null;
  };
  // pointerover runs before the engine works out its own tooltip for this move, so the title is already gone then.
  const enter = (e: PointerEvent) => {
    const b = under(e);
    hold(b);
    if (b === cur || (!b && !cur)) return;
    hide();
    // A click redraws the bar, so the pointer finds a new button for the same command: no tooltip for that one.
    if (b && idOf(b) === done) { cur = b; return; }
    done = "";
    if (!b) return;
    cur = b;
    timer = window.setTimeout(() => { if (cur === b && b.isConnected) show(b); }, 450);
  };
  root.addEventListener("pointerover", enter);
  root.addEventListener("pointermove", enter);
  root.addEventListener("pointerleave", () => { hide(); hold(null); done = ""; });
  // A click hides ours but keeps the title off while the pointer stays, else the engine's own would come up.
  root.addEventListener("pointerdown", e => { const b = under(e) ?? cur; hide(); cur = b; done = b ? idOf(b) : ""; }, true);
  // Keyboard users get it too: focus shows it at once, blur and Esc hide it.
  root.addEventListener("focusin", e => { const b = (e.target as HTMLElement).closest<HTMLElement>(selector); if (b && b.matches(":focus-visible")) { hide(); cur = b; show(b); } });
  root.addEventListener("focusout", e => { hide(); if (held && held === e.target && !held.matches(":hover")) hold(null); });
  window.addEventListener("keydown", e => { if (e.key === "Escape" && tip) hide(); }, true);
}
