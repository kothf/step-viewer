// Quick prompt (docs/FRS-ai.md FR-AI-UX-005): a one-line request by the pointer, with the picks it names.
// Enter sends it to the Assistant page; Esc closes it and gives the view its focus back. Loaded on first use.
import { t } from "../i18n";
import { type Pick, pickCount } from "./pick";
import { pickLabel } from "./panel";

export interface QuickOptions {
  x: number;
  y: number;
  pick: Pick;
  prefill: string;
  /** A part is open (else the request makes a new one). */
  part: boolean;
  /** Why the assistant cannot answer now ("" = ready). */
  notReady: string;
  send(text: string, pick: Pick): void;
  settings(): void;
  /** Where focus goes back on Esc. */
  back: HTMLElement | null;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
let open: HTMLElement | null = null;

export function closeQuick() { open?.remove(); open = null; }

export function openQuick(o: QuickOptions) {
  closeQuick();
  const what = pickCount(o.pick) ? pickLabel(o.pick) : o.part ? t("the whole part") : t("a new part");
  const el = document.createElement("div");
  el.className = "ai-quick";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", t("Ask the assistant"));
  el.innerHTML = o.notReady
    ? `<p class="ai-qwhat">${esc(t(o.notReady))}</p><button class="btn small primary" data-q="settings">${t("Set up the assistant")}</button><p>${t("Esc closes")}</p>`
    : `<label class="ai-qwhat" for="ai-quick-q">${esc(t("Ask the assistant about {what}", { what }))}</label>
<input id="ai-quick-q" type="text" autocomplete="off" spellcheck="false" aria-describedby="ai-quick-help" value="${esc(o.prefill)}" />
<p id="ai-quick-help">${t("Enter sends, Esc closes")}</p>`;
  document.body.append(el);
  open = el;
  const w = el.offsetWidth, h = el.offsetHeight;
  el.style.left = `${Math.max(8, Math.min(o.x + 8, innerWidth - w - 8))}px`;
  el.style.top = `${Math.max(8, Math.min(o.y + 8, innerHeight - h - 8))}px`;
  const inp = el.querySelector<HTMLInputElement>("input");
  const back = () => { closeQuick(); o.back?.focus(); };
  el.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); back(); return; }
    if (e.key === "Enter" && inp && e.target === inp && !e.isComposing) {
      e.preventDefault(); e.stopPropagation();
      const text = inp.value.trim();
      if (!text) return;
      closeQuick();
      o.send(text, o.pick);
    }
  });
  el.querySelector("[data-q=settings]")?.addEventListener("click", () => { closeQuick(); o.settings(); });
  el.addEventListener("focusout", e => { if (!el.contains(e.relatedTarget as Node | null)) setTimeout(() => { if (open === el && !el.contains(document.activeElement)) closeQuick(); }, 0); });
  const first = inp ?? el.querySelector<HTMLElement>("button");
  first?.focus();
  if (inp) inp.setSelectionRange(inp.value.length, inp.value.length);
}
