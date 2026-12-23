/**
 * The system colour window from a command (a menu item has no colour field of its own).
 * The field has to be on the page and laid out: WebKitGTK, the desktop app's engine, opens nothing otherwise.
 * It also stays there until a colour is chosen or the next pick starts, since the window takes the focus
 * from the page while it is open.
 */
export type Rgb = [number, number, number];

export const hexOf = (c: readonly number[]) => "#" + c.slice(0, 3).map(x => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, "0")).join("");
export const rgbOf = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;

let field: HTMLInputElement | null = null;
let last: { x: number; y: number } | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("pointerdown", e => { last = { x: e.clientX, y: e.clientY }; }, true);
  window.addEventListener("keydown", () => { last = null; }, true);
}

/** Opens the colour window at `current`; `onPick` gets the chosen colour once, nothing when it is cancelled. */
export function pickColour(current: readonly number[], onPick: (c: Rgb) => void) {
  field?.remove();
  const inp = field = document.createElement("input");
  inp.type = "color";
  inp.tabIndex = -1;
  inp.setAttribute("aria-hidden", "true");
  inp.className = "colour-pick";
  // browsers open the window beside the field: at the last click, or at the focused control for the keyboard
  const r = document.activeElement && document.activeElement !== document.body ? document.activeElement.getBoundingClientRect() : null;
  const at = last ?? (r ? { x: r.left, y: r.bottom } : { x: innerWidth / 2, y: innerHeight / 2 });
  inp.style.cssText = `position:fixed;width:1px;height:1px;padding:0;border:0;opacity:0;pointer-events:none;left:${Math.max(0, Math.min(at.x, innerWidth - 2))}px;top:${Math.max(0, Math.min(at.y, innerHeight - 2))}px`;
  inp.value = hexOf(current);
  inp.addEventListener("change", () => {
    const c = rgbOf(inp.value);
    inp.remove();
    if (field === inp) field = null;
    onPick(c);
  });
  document.body.appendChild(inp);
  // WebKit opens the window only for a field it has laid out, which a field added a moment ago is not yet
  inp.getBoundingClientRect();
  inp.click();
}
