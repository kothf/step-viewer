/**
 * The clear actions of a selection box (Andrey 2026-12-10), for panels outside the part controller: study items,
 * flow openings and walls, assembly mates, patterns, exploded views and routes. A filled box gets an × inside it,
 * Delete or Backspace on the focused box clears it, and a right-click (or Shift+F10 / the menu key) opens a menu
 * with Clear selections, one Remove row per item when it holds two or more, and Pick with this box.
 * The part controller's feature panels do the same through `boxClear.ts`; both use `.pm-boxw` / `.pm-boxx`.
 */
import { menuIcon } from "./menuIcons";
import { t } from "./i18n";

/** Label, what it does, its icon, and whether the label is a name (never translated). */
export type MenuItem = [string, () => void, string?, boolean?] | null;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** `#mc-menu` lies in the 3D view; a panel beside a drawing or a board gives an id of its own and gets a menu over everything. */
function menuEl(id: string): HTMLElement {
  let m = document.getElementById(id);
  if (!m) {
    m = document.createElement("div");
    m.id = id;
    m.className = "mc-menu own-menu";
    m.setAttribute("role", "menu");
    m.hidden = true;
    document.body.append(m);
  }
  return m;
}
const used = new Set<string>();
function closeMenu() { for (const id of used) { const m = document.getElementById(id); if (m && !m.hidden) { m.hidden = true; m.innerHTML = ""; m.onkeydown = null; } } }

let bound = false;

/** A small menu in `#mc-menu` (or a menu of its own, `id`) at (x, y); `back` puts the focus back when it is closed with Esc or Tab. */
export function menuAt(items: MenuItem[], x: number, y: number, back: () => void, id = "mc-menu") {
  const menu = menuEl(id);
  used.add(id);
  if (!bound) {
    bound = true;
    document.addEventListener("pointerdown", e => { if (!(e.target as HTMLElement).closest?.(".mc-menu")) closeMenu(); }, true);
  }
  menu.innerHTML = items.map((it, k) => (it ? `<button role="menuitem" tabindex="-1" data-k="${k}"><span class="mc-i" aria-hidden="true">${it[2] || menuIcon(it[0])}</span>${it[3] ? `<span translate="no">${esc(it[0])}</span>` : esc(it[0])}</button>` : `<hr role="separator" />`)).join("");
  menu.hidden = false;
  const r = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  const btns = [...menu.querySelectorAll<HTMLButtonElement>("button")];
  btns.forEach(b => b.addEventListener("click", () => { closeMenu(); items[+b.dataset.k!]![1](); }));
  menu.onkeydown = e => {
    const k = btns.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); btns[(k + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length].focus(); }
    else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); closeMenu(); back(); }
  };
  btns[0]?.focus();
}

export interface ClearBox {
  /** Stable key of the box in its panel (kept across redraws, so the focus can come back to it). */
  key: string;
  /** The box's label, for the ×'s tip ("Clear Side 1"). */
  name?: string;
  /** The box holds something: the × shows. */
  filled: boolean;
  /** Empties the box (and redraws the panel). */
  clear(): void;
  /** One row each when there are two or more. */
  items?: { name: string; remove(): void }[];
  /** Makes this the box the next pick goes to (default: a click on the box); null = picks go in a fixed order, no such row. */
  pick?: (() => void) | null;
}

/** The panel a box lives in: where to look for it again after a redraw. */
function panelOf(b: HTMLElement): HTMLElement | null { return b.closest<HTMLElement>(".pm, #sim-pm, #asm-pm, #mc-pm, [data-boxpanel]") ?? b.parentElement; }

/** Puts the focus back on the box with this key in `panel` (after the panel was drawn again). */
export function refocusBox(panel: HTMLElement | null, key: string) {
  panel?.querySelector<HTMLElement>(`.pm-box[data-clearable="${CSS.escape(key)}"]`)?.focus();
}

/** The key of the focused box in `panel`, to give to `refocusBox` after a redraw. */
export function focusedBox(panel: HTMLElement | null): string | undefined {
  const a = document.activeElement as HTMLElement | null;
  return a && panel?.contains(a) ? a.dataset.clearable ?? a.dataset.boxx : undefined;
}

/** Wires the clear actions on one selection box (call after each panel render). */
export function wireClearBox(b: HTMLElement, o: ClearBox) {
  if (b.dataset.clearable) return;
  const panel = panelOf(b);
  b.dataset.clearable = o.key;
  if (b.tabIndex < 0) b.tabIndex = 0;
  const run = (f: () => void) => { f(); requestAnimationFrame(() => refocusBox(panel, o.key)); refocusBox(panel, o.key); };
  const pick = () => (o.pick ? o.pick() : b.click());
  if (o.filled) {
    const wrap = document.createElement("span");
    wrap.className = "pm-boxw";
    b.replaceWith(wrap);
    wrap.append(b);
    const x = document.createElement("button");
    x.type = "button";
    x.className = "pm-boxx";
    x.dataset.boxx = o.key;
    x.textContent = "×";
    const tip = o.name ? t("Clear {box}", { box: o.name }) : t("Clear selections");
    x.title = `${tip} (Delete)`;
    x.setAttribute("aria-label", tip);
    x.addEventListener("click", e => { e.stopPropagation(); run(o.clear); });
    wrap.append(x);
    b.setAttribute("aria-keyshortcuts", "Delete");
  }
  const menu = (x: number, y: number) => {
    const items: MenuItem[] = [];
    if (o.filled) items.push([t("Clear selections"), () => run(o.clear), "×"]);
    if (o.items && o.items.length > 1) {
      items.push(null);
      o.items.forEach(it => items.push([t("Remove {name} from the list", { name: it.name }), () => run(it.remove)]));
    }
    if (o.pick !== null) {
      if (items.length) items.push(null);
      items.push([t("Pick with this box"), () => run(pick)]);
    }
    if (!items.length) return;
    menuAt(items, x, y, () => refocusBox(panel, o.key));
  };
  b.addEventListener("keydown", e => {
    if ((e.key === "Delete" || e.key === "Backspace") && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); if (o.filled) run(o.clear); }
    else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); const r = b.getBoundingClientRect(); menu(r.left, r.bottom + 2); }
  });
  b.addEventListener("contextmenu", e => { e.preventDefault(); e.stopPropagation(); menu(e.clientX, e.clientY); });
}
