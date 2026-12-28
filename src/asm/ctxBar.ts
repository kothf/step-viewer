// The context toolbar of a component (FR-ASM-007, FR-UI-026), as in other CAD apps: a click on a component in the view
// or the tree brings up its main commands as icons beside it, Open first; the right-click menu has the same row on top.
import { chev } from "../icons";
import { t } from "../i18n";
import { menuIcon } from "../menuIcons";

/** One icon: its command in words, what a click does, and the tooltip when it says more than the command. */
export interface BarItem { label: string; run: () => void; tip?: string; /** The small ▾ of the icon before it. */ caret?: boolean; /** A gap before it. */ gap?: boolean }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The icons as buttons; `attr` gives each its role and index. The command is its name for screen readers. */
export function barHtml(items: BarItem[], attr: (i: number) => string): string {
  return items.map((it, i) => `<button type="button" ${attr(i)} class="ctx-i${it.caret ? " ctx-caret" : ""}${it.gap ? " ctx-gap" : ""}" title="${esc(it.tip ?? it.label)}">`
    + `<span aria-hidden="true">${it.caret ? chev("down") : menuIcon(it.label)}</span><span class="sr-only">${esc(it.label)}</span></button>`).join("");
}

let escTook: KeyboardEvent | null = null;
/** Whether this Esc closes (or just closed) the toolbar: the selection under it then stays until the next one. */
export const ctxBarTakes = (e: KeyboardEvent) => escTook === e || !!document.getElementById("asm-cbar");

let off: (() => void) | null = null;
export function hideCtxBar() { off?.(); off = null; }

/** Shows the icons near `at`; the bar fades as the pointer moves away and goes on a click elsewhere or Esc. */
export function showCtxBar(items: BarItem[], at: { x: number; y: number }, beside = false) {
  hideCtxBar();
  if (!items.length) return;
  const bar = document.createElement("div");
  bar.id = "asm-cbar";
  bar.className = "mc-sbar";
  bar.setAttribute("role", "toolbar");
  bar.setAttribute("aria-label", t("Context toolbar"));
  bar.innerHTML = barHtml(items, i => `data-i="${i}"`);
  document.body.appendChild(bar);
  const r = bar.getBoundingClientRect(), x = beside ? at.x + 8 : at.x + 14, y = beside ? at.y - r.height / 2 : at.y - r.height - 12;
  bar.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 4))}px`;
  bar.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 4))}px`;
  const btns = [...bar.querySelectorAll<HTMLButtonElement>("button")];
  btns.forEach((b, i) => b.addEventListener("click", () => { hideCtxBar(); items[i].run(); }));
  bar.addEventListener("keydown", e => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    e.stopPropagation();
    btns[(btns.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowRight" ? 1 : -1) + btns.length) % btns.length].focus();
  });
  // How far the pointer may go: beside a tree row it starts farther off than at a click in the view.
  let far = 0;
  const away = (e: PointerEvent) => {
    const b = bar.getBoundingClientRect();
    const d = Math.hypot(Math.max(b.left - e.clientX, 0, e.clientX - b.right), Math.max(b.top - e.clientY, 0, e.clientY - b.bottom));
    far ||= Math.max(160, d + 60);
    if (d > far) hideCtxBar(); else bar.style.opacity = beside ? "1" : String(Math.max(0.15, 1 - Math.max(0, d - 20) / 140));
  };
  const outside = (e: PointerEvent) => { if (!bar.contains(e.target as Node)) hideCtxBar(); };
  const key = (e: KeyboardEvent) => { if (e.key === "Escape") { escTook = e; hideCtxBar(); } };
  window.addEventListener("pointermove", away);
  window.addEventListener("pointerdown", outside, true);
  window.addEventListener("keydown", key, true);
  off = () => { window.removeEventListener("pointermove", away); window.removeEventListener("pointerdown", outside, true); window.removeEventListener("keydown", key, true); bar.remove(); };
}
