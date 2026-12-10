/** Keeps the person's place across a panel redrawn from scratch (innerHTML).
 *
 * A panel that redraws itself on every keystroke replaces the field being typed into: focus goes to the
 * page, the caret is lost and the scroll container jumps back to the top. `keepPlace(host, draw)` notes
 * the focused field inside `host` (by its tag, data-* attributes, name and place among its twins), its
 * caret and every scroll offset from `host` up, runs `draw`, then puts all of it back on the new field. */

/** A key that finds "the same" control again after a redraw: tag, data-*, name, type, and which of its twins it is. */
export function controlKey(el: Element): string {
  const attrs: string[] = [];
  for (const a of Array.from(el.attributes)) {
    if (a.name.startsWith("data-") || a.name === "name" || a.name === "type") attrs.push(`${a.name}=${a.value}`);
  }
  attrs.sort();
  return `${el.tagName}|${attrs.join("|")}`;
}

function twinsOf(root: Element, key: string, tag: string): Element[] {
  return Array.from(root.querySelectorAll(tag)).filter(e => controlKey(e) === key);
}

interface Place {
  key: string; tag: string; at: number;
  start: number | null; end: number | null; dir: "forward" | "backward" | "none" | null;
  scrolls: [Element, number, number][];
}

/** Notes where the person is inside `host` (null when focus is elsewhere; scrolls are kept anyway). */
export function notePlace(host: HTMLElement): Place | null {
  const scrolls: [Element, number, number][] = [];
  for (let e: Element | null = host; e; e = e.parentElement) if (e.scrollTop || e.scrollLeft) scrolls.push([e, e.scrollTop, e.scrollLeft]);
  const a = document.activeElement;
  if (!a || a === host || !host.contains(a)) return scrolls.length ? { key: "", tag: "", at: -1, start: null, end: null, dir: null, scrolls } : null;
  const key = controlKey(a), tag = a.tagName.toLowerCase();
  const at = twinsOf(host, key, tag).indexOf(a);
  let start: number | null = null, end: number | null = null, dir: Place["dir"] = null;
  try {
    const f = a as HTMLInputElement;
    if (typeof f.selectionStart === "number") { start = f.selectionStart; end = f.selectionEnd; dir = f.selectionDirection as Place["dir"]; }
  } catch { /* number inputs have no caret */ }
  return { key, tag, at, start, end, dir, scrolls };
}

/** Puts back a place noted by `notePlace`. */
export function restorePlace(host: HTMLElement, p: Place | null) {
  if (!p) return;
  if (p.key) {
    const twins = twinsOf(host, p.key, p.tag);
    const el = twins[p.at] ?? (twins.length === 1 ? twins[0] : undefined);
    if (el && el !== document.activeElement && !(el as HTMLInputElement).disabled) {
      (el as HTMLElement).focus({ preventScroll: true });
      if (p.start !== null) try { (el as HTMLInputElement).setSelectionRange(p.start, p.end ?? p.start, p.dir ?? undefined); } catch { /* no caret */ }
    }
  }
  for (const [e, top, left] of p.scrolls) { if (e.isConnected) { e.scrollTop = top; e.scrollLeft = left; } }
}

/** Runs `draw` (which redraws `host`) and keeps the focused field, its caret and the scroll offsets. */
export function keepPlace<T>(host: HTMLElement | null | undefined, draw: () => T): T {
  if (!host) return draw();
  const p = notePlace(host);
  const r = draw();
  restorePlace(host, p);
  return r;
}
