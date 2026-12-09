// Keyboard shortcuts in any layout. Handlers across the app match `KeyboardEvent.key`
// ("s", "z", "[" …), which in a Russian (or any non-Latin) layout is "ы", "я", "х".
// One window capture listener, installed before any other, gives such events the key the
// same physical key has in the US layout, so every shortcut works whatever the layout.
// Plain typing in a text field is left alone (its text comes from the input event anyway).

const US: Record<string, [string, string]> = {
  Backquote: ["`", "~"], Minus: ["-", "_"], Equal: ["=", "+"],
  BracketLeft: ["[", "{"], BracketRight: ["]", "}"], Backslash: ["\\", "|"],
  Semicolon: [";", ":"], Quote: ["'", "\""], Comma: [",", "<"], Period: [".", ">"], Slash: ["/", "?"],
  IntlBackslash: ["\\", "|"],
};
for (let i = 0; i < 26; i++) {
  const c = String.fromCharCode(97 + i);
  US["Key" + c.toUpperCase()] = [c, c.toUpperCase()];
}
"0123456789".split("").forEach((d, i) => { US["Digit" + d] = [d, ")!@#$%^&*("[i]]; });

/** The US-layout key for a non-Latin character typed on a known physical key, else null. */
export function latinKey(key: string, code: string, shift: boolean): string | null {
  if (key.length !== 1 || key.charCodeAt(0) < 128) return null;
  const k = US[code];
  return k ? k[shift ? 1 : 0] : null;
}

function typing(e: KeyboardEvent): boolean {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const t = e.target as HTMLElement | null;
  if (!t || !(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  if (t instanceof HTMLTextAreaElement) return !t.readOnly;
  if (t instanceof HTMLInputElement) {
    if (t.readOnly) return false;
    return !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/.test(t.type);
  }
  return t instanceof HTMLSelectElement;
}

function fix(e: Event): void {
  const k = e as KeyboardEvent;
  if (typeof k.key !== "string" || typeof k.code !== "string") return;
  if (k.getModifierState?.("AltGraph")) return;
  const key = latinKey(k.key, k.code, k.shiftKey);
  if (key === null || typing(k)) return;
  try { Object.defineProperty(k, "key", { value: key, configurable: true }); } catch { /* frozen: leave it */ }
}

let on = false;
export function installKeyLayout(): void {
  if (on || typeof window === "undefined") return;
  on = true;
  window.addEventListener("keydown", fix, true);
  window.addEventListener("keyup", fix, true);
}

installKeyLayout();
