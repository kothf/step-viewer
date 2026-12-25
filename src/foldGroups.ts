/** The one panel pattern: a group of a property panel is a heading with an arrow, a hairline above it and its fields
 * under it, and it folds on its heading. What the person folded stays folded, by the panel's title and the group's.
 *
 * `foldGroups(host, scope)` dresses the groups that stand in `host` now; `watchGroups(host)` does it after every redraw,
 * so a panel only writes `<fieldset class="pm-group"><legend>…</legend>…</fieldset>`. */

/** Panel title and group title without the numbers in them, so "Fillet2" and "Fillet" share their folds. */
export const foldKey = (scope: string, title: string) => `${scope}:${title}`.replace(/[\d()]+/g, "").replace(/\s+/g, " ").trim();

function readFolds(store: string): Set<string> {
  try { const v = JSON.parse(localStorage.getItem(store) ?? "[]"); return new Set(Array.isArray(v) ? v.filter(x => typeof x === "string") : []); } catch { return new Set(); }
}
function writeFold(store: string, key: string, fold: boolean) {
  const f = readFolds(store);
  if (fold) f.add(key); else f.delete(key);
  try { localStorage.setItem(store, JSON.stringify([...f])); } catch { /* storage off */ }
}
// Enter means OK in a panel; on a group's heading it folds. The panels listen on the window before the page does, so this
// listener is made as the module loads, ahead of theirs.
if (typeof window !== "undefined") window.addEventListener("keydown", e => {
  const b = (e.key === "Enter" || e.key === " ") && !e.ctrlKey && !e.metaKey ? (e.target as HTMLElement).closest?.<HTMLElement>(".pm-fold") : null;
  if (b) { e.preventDefault(); e.stopImmediatePropagation(); b.click(); }
}, true);
/** A group the command waits for, or one with an answer refused, is never left folded. */
const wanted = (g: HTMLElement) => !!g.querySelector(".pm-box.focus, [aria-invalid=true], .pm-err:not([hidden])");

export function foldGroups(host: HTMLElement, scope: string, opts: { store?: string; key?: (lg: HTMLElement, i: number) => string; cls?: string } = {}) {
  const store = opts.store ?? "mc:pmFolds";
  let folds: Set<string> | null = null;
  host.querySelectorAll<HTMLElement>("fieldset.pm-group > legend").forEach((lg, i) => {
    if (lg.children.length) return;
    folds ??= readFolds(store);
    const g = lg.parentElement!, key = opts.key?.(lg, i) ?? foldKey(scope, lg.textContent ?? ""), fold = folds.has(key) && !wanted(g);
    const b = document.createElement("button");
    b.type = "button";
    b.className = `pm-fold${opts.cls ? ` ${opts.cls}` : ""}`;
    b.dataset.fold = key;
    b.setAttribute("aria-expanded", String(!fold));
    b.append(...Array.from(lg.childNodes));
    lg.append(b);
    g.classList.toggle("folded", fold);
    const turn = () => {
      const f = !g.classList.contains("folded");
      g.classList.toggle("folded", f);
      b.setAttribute("aria-expanded", String(!f));
      writeFold(store, key, f);
    };
    b.addEventListener("click", e => { e.stopPropagation(); turn(); });
  });
}

/** Dresses the groups of a panel now and after every redraw, before the browser paints. */
export function watchGroups(host: HTMLElement) {
  const dress = () => {
    foldGroups(host, host.querySelector("h3")?.textContent?.trim() ?? host.id);
    host.querySelectorAll<HTMLElement>(".pm-group.folded").forEach(g => { if (wanted(g)) { g.classList.remove("folded"); g.querySelector(".pm-fold")?.setAttribute("aria-expanded", "true"); } });
  };
  new MutationObserver(dress).observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-invalid"] });
  dress();
}
