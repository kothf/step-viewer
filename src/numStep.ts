/**
 * Up/down arrows on number fields (FR-UI-080). Every number field of the app (an `inputmode` of decimal or numeric, or
 * type=number, or `data-spin` where units are typed too) shows small arrows at its right end; they, the ↑/↓ keys and the mouse wheel change the value by a step
 * for its kind: lengths, angles and whole numbers have theirs in Settings ▸ Units, other values go by a tenth of their
 * size. Shift is ×10, Alt ×0.1. One set of document listeners serves every panel, so panels that redraw need nothing:
 * the arrows are drawn by style.css over the field, not as elements. A field opts out with `data-nostep`.
 */
import { t } from "./i18n";
import { getPref, stepFor } from "./prefs";
import { controlKey } from "./keepFocus";
import { toast } from "./ui";
import { readStep, stepped, valueStep, writeStep, type StepText } from "./stepText";

export type StepKind = "length" | "angle" | "count" | "value";
const LENGTH = /^(mm|cm|m|in|ft)$/, ANGLE = /^(°|deg|rad|град)$/;

/** The number field an event is on, when it takes steps now. */
function field(e: Event): HTMLInputElement | null {
  const el = e.target;
  if (!(el instanceof HTMLInputElement) || el.disabled || el.readOnly || el.dataset.nostep !== undefined) return null;
  if (el.type === "number") return el;
  return el.type === "text" && (el.dataset.spin !== undefined || el.inputMode === "decimal" || el.inputMode === "numeric") ? el : null;
}

/** What the unit shown beside a field says: the next element's text, or the end of its label ("Offset (mm)"). */
function unitOf(el: HTMLInputElement): string {
  const next = el.nextElementSibling?.textContent?.trim() ?? "";
  if (next && next.length <= 8) return next;
  const after = el.nextSibling?.nodeType === 3 ? el.nextSibling.textContent!.trim() : "";
  if (after && after.length <= 8) return after;
  return /[(,]\s*([^\s(),]{1,4})\)?\s*$/.exec(el.getAttribute("aria-label") ?? el.title ?? "")?.[1] ?? "";
}

/** What kind of value a field holds, and its step (`now` = the value in it). */
export function kindOf(el: HTMLInputElement, now: StepText): { kind: StepKind; step: number } {
  const own = el.type === "number" && el.step && el.step !== "any" ? Number(el.step) : NaN, unit = now.unit || unitOf(el), q = el.dataset.q;
  if (el.dataset.int !== undefined || el.inputMode === "numeric" || (own === 1 && !LENGTH.test(unit) && !ANGLE.test(unit))) return { kind: "count", step: getPref("countStep") };
  if (q === "angle" || ANGLE.test(unit)) return { kind: "angle", step: unit === "rad" ? 0.1 : stepFor("angle") };
  if (q === "length" || LENGTH.test(unit)) return { kind: "length", step: stepFor("length", unit) };
  return { kind: "value", step: own > 0 ? own : valueStep(now.num) };
}

/** Width of the arrows at a field's right end, as style.css draws them. */
export const ARROWS = 16;
const onArrows = (el: HTMLInputElement, x: number, y: number): 1 | -1 | 0 => {
  const r = el.getBoundingClientRect();
  return x >= r.right - ARROWS && x <= r.right && y >= r.top && y <= r.bottom ? (y < (r.top + r.bottom) / 2 ? 1 : -1) : 0;
};

let bound = false;
export function bindNumSteps() {
  if (bound || typeof document === "undefined") return;
  bound = true;
  let pending: { el: HTMLInputElement; key: string; at: number } | null = null, timer = 0, hold = 0, rest = 0, told = "", left = false;

  /** Tells the panel: `change`, as if the value had been typed and the field left. */
  const commit = () => {
    clearTimeout(timer);
    const p = pending, el = p && again(p.el, p.key, p.at);
    pending = null;
    if (!el || !p) return;
    const had = document.activeElement === el;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    // A panel that redraws itself on the change (some do twice) drops the focus with the old field: the new one takes
    // it, unless the person has gone on to something else.
    if (had) for (const ms of [0, 80, 200, 400]) setTimeout(() => { if (document.activeElement === document.body && !left) again(p.el, p.key, p.at)?.focus({ preventScroll: true }); }, ms);
    left = false;
  };
  const later = (el: HTMLInputElement, ms: number) => {
    const id = place(el);
    if (pending && (pending.key !== id.key || pending.at !== id.at)) commit();
    pending = { el, ...id };
    clearTimeout(timer);
    timer = window.setTimeout(commit, ms);
  };
  /** One step; false when the field holds no plain number (an expression is never overwritten). */
  const step = (el: HTMLInputElement, n: 1 | -1, e: { shiftKey: boolean; altKey: boolean }, wait: number): boolean => {
    const now = readStep(el.value) ?? (el.value.trim() ? null : { num: 0, places: 0, comma: false, tail: "", unit: "" });
    if (!now) {
      if (told !== el.value) toast(t("This value is an expression. Type a number to change it with the arrows."));
      told = el.value;
      return false;
    }
    const { kind, step: s0 } = kindOf(el, now), k = e.shiftKey ? 10 : e.altKey && kind !== "count" ? 0.1 : 1;
    const lim = (a: string | undefined, d: number) => (a !== undefined && a !== "" && Number.isFinite(Number(a)) ? Number(a) : d);
    let min = lim(el.min || el.dataset.min, -Infinity);
    const max = lim(el.max || el.dataset.max, Infinity);
    let s = s0 * k;
    if (kind === "count") min = Math.max(min, el.dataset.int !== undefined ? 1 : 0);
    // A size that is more than 0 stays so: near 0 the step gets finer instead of asking for a value that is refused.
    else if (n < 0 && now.num > 0 && now.num - s <= 0 && min === -Infinity && el.dataset.num !== undefined && el.dataset.neg === undefined) { while (s > 1e-6 && now.num - s <= 1e-9) s /= 10; if (s <= 1e-6) return true; }
    const v = stepped(now.num, s, n, min, max);
    if (v === now.num) return true;
    el.value = writeStep(v, now);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    later(el, wait);
    return true;
  };
  /** Which field this is, to find the same one after a redraw replaced it (a rebuild redraws a panel while its value steps). */
  const place = (el: HTMLInputElement) => { const key = controlKey(el); return { key, at: Array.from(document.querySelectorAll("input")).filter(x => controlKey(x) === key).indexOf(el) }; };
  const again = (el: HTMLInputElement, key: string, at: number): HTMLInputElement | null => (el.isConnected ? el : (Array.from(document.querySelectorAll<HTMLInputElement>("input")).filter(x => controlKey(x) === key)[at] ?? null));

  window.addEventListener("keydown", e => {
    if ((e.key !== "ArrowUp" && e.key !== "ArrowDown") || e.ctrlKey || e.metaKey) return;
    const el = field(e);
    if (!el || (el.getAttribute("role") === "combobox")) return;
    e.preventDefault();
    e.stopPropagation();
    step(el, e.key === "ArrowUp" ? 1 : -1, e, 200);
  }, true);
  window.addEventListener("keydown", e => { if (pending && (e.key === "Enter" || e.key === "Tab") && e.target === pending.el) commit(); }, true);
  document.addEventListener("focusout", e => { if (pending && e.target === pending.el) commit(); }, true);

  document.addEventListener("wheel", e => {
    const mode = getPref("wheelStep"), el = field(e);
    if (!el || e.ctrlKey || mode === "off" || (mode === "active" && document.activeElement !== el)) { rest = 0; return; }
    const d = e.deltaY || e.deltaX;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    // A wheel notch is one step; a touchpad's many small moves add up to one.
    rest = Math.sign(rest) === Math.sign(d) ? rest + (e.deltaMode ? d * 40 : d) : e.deltaMode ? d * 40 : d;
    if (Math.abs(rest) < 40) return;
    rest = 0;
    step(el, d < 0 ? 1 : -1, e, 250);
  }, { capture: true, passive: false });

  document.addEventListener("pointerdown", () => { left = true; }, true);
  window.addEventListener("keydown", e => { if (e.key === "Tab" || e.key === "Escape" || e.key === "Enter") left = true; }, true);
  document.addEventListener("pointerdown", e => {
    const el = field(e);
    if (!el || e.button !== 0) return;
    const n = onArrows(el, e.clientX, e.clientY);
    if (!n) return;
    // The field takes the focus, its text is not selected and no caret is set under the arrows.
    e.preventDefault();
    if (document.activeElement !== el) el.focus({ preventScroll: true });
    const { key, at } = place(el);
    if (!step(el, n, e, 300)) return;
    clearTimeout(hold);
    let cur: HTMLInputElement | null = el;
    const run = () => { cur = cur && again(cur, key, at); if (cur && step(cur, n, e, 300)) hold = window.setTimeout(run, 70); };
    hold = window.setTimeout(run, 450);
  }, true);
  // `preventDefault` on the press does not stop the mouse events that would put the caret there.
  document.addEventListener("mousedown", e => { const el = field(e); if (el && e.button === 0 && onArrows(el, e.clientX, e.clientY)) e.preventDefault(); }, true);
  const release = () => { if (!hold) return; clearTimeout(hold); hold = 0; if (pending) later(pending.el, 60); };
  window.addEventListener("pointerup", release, true);
  window.addEventListener("pointercancel", release, true);
  // The window's own blur only: a redraw blurs the field on the way, and the button is still down then.
  window.addEventListener("blur", e => { if (e.target === window) release(); });
  document.addEventListener("pointermove", e => {
    const el = field(e), n = el && onArrows(el, e.clientX, e.clientY);
    // Not a data- attribute: those tell fields apart (`controlKey`), and this one goes with the pointer.
    document.querySelectorAll<HTMLElement>("input[arrow-on]").forEach(x => { if (x !== el || !n) x.removeAttribute("arrow-on"); });
    if (el && n) el.setAttribute("arrow-on", n > 0 ? "up" : "down");
  }, { passive: true });
}
