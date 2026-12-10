// The browser's own right-click menu (Back, Reload, Save page as, Inspect) never comes up over the app's buttons,
// bars, trees and the view: a CAD app either shows its own menu there or none. Text fields, links, marked prose
// (data-text-menu) and selected text keep it, so copy, paste and Open link still work.

/** Whether the browser's menu belongs at this target. Pure, for tests. */
export function keepsBrowserMenu(t: Element | null, selected: boolean): boolean {
  if (selected) return true;
  if (!t) return false;
  return !!t.closest("input, textarea, select, [contenteditable=''], [contenteditable=true], a[href], [data-text-menu]");
}

/** Bubble listener on window: runs after every app menu, which prevents the default itself. */
export function bindAppMenu() {
  window.addEventListener("contextmenu", e => {
    if (e.defaultPrevented) return;
    const sel = window.getSelection();
    const t = e.target instanceof Element ? e.target : null;
    const selected = !!sel && !sel.isCollapsed && !!t && sel.containsNode(t, true);
    if (!keepsBrowserMenu(t, selected)) e.preventDefault();
  });
}
