// Completion list and signature line for the Macros editor (FR-SC-091). The list opens after "." or
// on Ctrl+Space; ↑/↓ choose, Enter or Tab take, Esc closes. The line under the editor shows the chosen
// member, or the call the caret is in with its argument in bold. API names and texts stay English.
import { t } from "../i18n";
import { completeAt, paramsOf, signatureAt, type CompItem, type Completion } from "./complete";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;" }[c]!));
const MAX_ITEMS = 60;

export interface CompletionUi {
  /** Closes the list (another macro was picked, the dialog closes). */
  close(): void;
  /** For tests: what is open. */
  state(): { open: boolean; items: string[]; active: number; sig: string };
}

export function bindCompletion(code: HTMLTextAreaElement, host: HTMLElement, sigLine: HTMLElement, hint: HTMLElement): CompletionUi {
  const list = document.createElement("ul");
  list.id = "mac-comp";
  list.className = "mac-comp";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", t("Suggestions"));
  list.lang = "en";
  list.setAttribute("translate", "no");
  list.hidden = true;
  host.appendChild(list);
  code.setAttribute("aria-autocomplete", "list");
  code.setAttribute("aria-controls", list.id);
  code.setAttribute("aria-keyshortcuts", "Control+Space");

  let cur: Completion | null = null, active = 0, shown: CompItem[] = [];
  let charW = 0;

  const widthOfChar = () => {
    if (charW) return charW;
    const ctx = document.createElement("canvas").getContext("2d");
    const cs = getComputedStyle(code);
    if (ctx) { ctx.font = `${cs.fontSize} ${cs.fontFamily}`; charW = ctx.measureText("0".repeat(20)).width / 20; }
    return charW || 7.8;
  };

  /** Puts the list under the caret (above it when there is no room below). */
  const place = () => {
    if (!cur) return;
    const before = code.value.slice(0, cur.from);
    const line = before.split("\n").length - 1, col = before.length - before.lastIndexOf("\n") - 1;
    const cs = getComputedStyle(code), lh = parseFloat(cs.lineHeight) || 18;
    const r = code.getBoundingClientRect();
    const x = r.left + parseFloat(cs.paddingLeft) + col * widthOfChar() - code.scrollLeft;
    const y = r.top + parseFloat(cs.paddingTop) + (line + 1) * lh - code.scrollTop;
    list.style.left = `${Math.max(4, Math.min(x, innerWidth - list.offsetWidth - 4))}px`;
    const h = list.offsetHeight;
    list.style.top = `${y + h + 4 > innerHeight ? Math.max(4, y - lh - h) : y}px`;
  };

  const showSig = (html: string) => {
    sigLine.innerHTML = html;
    sigLine.hidden = !html;
    hint.hidden = !!html;
  };

  /** The line under the editor: the chosen item, else the call the caret is in. */
  const renderSig = () => {
    if (cur && shown[active]) {
      const x = shown[active];
      showSig(x.kind === "var" ? "" : `<code>${esc(x.label)}</code> ${esc(x.doc)}`);
      return;
    }
    const s = code.selectionStart === code.selectionEnd ? signatureAt(code.value, code.selectionStart) : null;
    if (!s) { showSig(""); return; }
    const ps = paramsOf(s.member);
    const args = ps.map((p, i) => i === s.arg || (i === ps.length - 1 && p.startsWith("...") && s.arg > i) ? `<b>${esc(p)}</b>` : esc(p)).join(", ");
    const ret = s.member.sig.slice(s.member.sig.lastIndexOf(")") + 1);
    showSig(`<code>${esc(s.member.name)}(${args})${esc(ret)}</code> ${esc(s.member.doc)}`);
  };

  const render = () => {
    if (!cur) {
      list.hidden = true;
      code.removeAttribute("aria-activedescendant");
      renderSig();
      return;
    }
    shown = cur.items.slice(0, MAX_ITEMS);
    active = Math.max(0, Math.min(active, shown.length - 1));
    list.innerHTML = shown.map((x, i) => {
      const rest = x.label.slice(x.name.length);
      return `<li role="option" id="mac-comp-${i}" data-i="${i}" aria-selected="${i === active}" class="${x.kind}"><b>${esc(x.name)}</b><span>${esc(rest)}</span></li>`;
    }).join("");
    list.hidden = false;
    code.setAttribute("aria-activedescendant", `mac-comp-${active}`);
    list.querySelector<HTMLElement>(`#mac-comp-${active}`)?.scrollIntoView({ block: "nearest" });
    place();
    renderSig();
  };

  const open = (force: boolean) => {
    cur = completeAt(code.value, code.selectionStart, force);
    active = 0;
    render();
  };
  const close = () => { if (cur) { cur = null; render(); } };

  const accept = (i = active) => {
    const c = cur, x = shown[i];
    if (!c || !x) return;
    const text = x.kind === "method" ? `${x.name}(${x.member && !paramsOf(x.member).length ? ")" : ""}` : x.name;
    cur = null;
    code.focus();
    code.setSelectionRange(c.from, c.to);
    // insertText keeps the editor's own undo; setRangeText where it is missing.
    if (!document.execCommand?.("insertText", false, text)) {
      code.setRangeText(text, c.from, c.to, "end");
      code.dispatchEvent(new Event("input", { bubbles: true }));
    }
    render();
  };

  code.addEventListener("keydown", e => {
    if (e.key === " " && (e.ctrlKey || e.metaKey) && !e.altKey) { e.preventDefault(); open(true); return; }
    if (!cur) return;
    const n = shown.length;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); active = (active + (e.key === "ArrowDown" ? 1 : -1) + n) % n; render(); }
    else if (e.key === "PageDown" || e.key === "PageUp") { e.preventDefault(); active = Math.max(0, Math.min(n - 1, active + (e.key === "PageDown" ? 8 : -8))); render(); }
    else if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.shiftKey) || (e.key === "Tab" && !e.shiftKey)) { e.preventDefault(); accept(); }
    // Esc closes the list only: not the window, and not a running macro.
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  });
  code.addEventListener("input", e => {
    const ie = e as InputEvent;
    if (ie.inputType === "insertText" && ie.data === ".") { open(false); return; }
    if (cur) { const keep = cur; cur = completeAt(code.value, code.selectionStart, false) ?? (keep.prefix === "" && code.value[code.selectionStart - 1] === "." ? keep : null); render(); return; }
    renderSig();
  });
  const caretMoved = () => {
    if (cur && (code.selectionStart < cur.from || code.selectionStart > code.value.length || code.selectionStart !== code.selectionEnd)) close();
    else if (cur) { cur = completeAt(code.value, code.selectionStart, true); render(); }
    else renderSig();
  };
  code.addEventListener("keyup", e => { if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key) || (!cur && ["ArrowUp", "ArrowDown"].includes(e.key))) caretMoved(); });
  code.addEventListener("click", caretMoved);
  code.addEventListener("scroll", () => { if (cur) place(); });
  code.addEventListener("blur", () => { close(); showSig(""); });
  // A click on an item takes it; the press must not take focus from the editor.
  list.addEventListener("mousedown", e => e.preventDefault());
  list.addEventListener("click", e => {
    const li = (e.target as HTMLElement).closest<HTMLElement>("li[data-i]");
    if (li) accept(+li.dataset.i!);
  });
  showSig("");
  return {
    close,
    state: () => ({ open: !!cur, items: shown.map(x => x.name), active, sig: sigLine.hidden ? "" : sigLine.textContent ?? "" }),
  };
}
