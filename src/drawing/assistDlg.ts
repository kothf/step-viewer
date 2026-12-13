// The Drawing assistant's dialog (FR-AI-032): what it would add to the sheet, one box per step. A step it cannot do is
// shown off with its reason under it, so nothing is hidden. Nothing changes until "Complete drawing".
import { t } from "../i18n";
import { trapFocus } from "../ui";

export type AssistKey = "views" | "section" | "dims" | "note" | "title";
/** One step: its label and, when it cannot be done here, why (English, translated when shown). */
export interface AssistItem { key: AssistKey; label: string; why: string }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Resolves to the ticked steps, or null when cancelled. */
export function askAssist(items: AssistItem[]): Promise<Set<AssistKey> | null> {
  let dlg = document.getElementById("drw-assist-dlg") as HTMLDialogElement | null;
  if (!dlg) {
    dlg = document.createElement("dialog");
    dlg.id = "drw-assist-dlg";
    dlg.className = "modal ad-dlg";
    dlg.setAttribute("aria-labelledby", "drw-assist-title");
    document.body.appendChild(dlg);
    const d = dlg;
    trapFocus(d, () => d.open);
  }
  const dl = dlg;
  const any = items.some(i => !i.why);
  dl.innerHTML = `<form method="dialog">
    <div class="modal-head"><h3 id="drw-assist-title">${esc(t("Complete the drawing"))}</h3></div>
    <p class="drw-note">${esc(t("Adds what the sheet is missing, as one Undo step. Name, material, mass and scale already follow the model."))}</p>
    <ul class="drw-assist">${items.map(i => `<li><label class="drw-chk"><input type="checkbox" data-as="${i.key}"${i.why ? " disabled" : " checked"}${i.why ? ` aria-describedby="drw-as-${i.key}"` : ""}> ${esc(t(i.label))}</label>${i.why ? `<p class="drw-note" id="drw-as-${i.key}">${esc(t(i.why))}</p>` : ""}</li>`).join("")}</ul>
    ${any ? "" : `<p class="drw-note" role="status">${esc(t("The sheet has all of it already."))}</p>`}
    <p class="drw-note drw-bad" id="drw-as-none" role="alert" hidden>${esc(t("Tick at least one step."))}</p>
    <div class="row end"><button type="button" class="btn" data-cancel>${esc(t("Cancel"))}</button><button class="btn primary" value="ok"${any ? "" : " disabled"}>${esc(t("Complete drawing"))}</button></div>
  </form>`;
  const ok = dl.querySelector<HTMLButtonElement>("button[value=ok]")!;
  const none = dl.querySelector<HTMLElement>("#drw-as-none")!;
  const ticked = () => dl.querySelectorAll("input[data-as]:checked").length;
  // With every box unticked there is nothing to do: say so beside the button rather than run an empty step.
  const onChange = () => { if (ticked()) none.hidden = true; };
  const onSubmit = (e: Event) => { if (!ticked()) { e.preventDefault(); none.hidden = false; ok.setAttribute("aria-describedby", "drw-as-none"); } };
  const onClick = (e: Event) => { if ((e.target as HTMLElement).closest("[data-cancel]")) dl.close("cancel"); };
  dl.addEventListener("change", onChange);
  dl.addEventListener("click", onClick);
  dl.addEventListener("submit", onSubmit);
  const opener = document.activeElement as HTMLElement | null;
  dl.returnValue = "";
  dl.showModal();
  (dl.querySelector<HTMLElement>("input[data-as]:not(:disabled)") ?? dl.querySelector<HTMLElement>("[data-cancel]"))?.focus();
  return new Promise(res => dl.addEventListener("close", () => {
    dl.removeEventListener("change", onChange);
    dl.removeEventListener("click", onClick);
    dl.removeEventListener("submit", onSubmit);
    opener?.focus?.();
    if (dl.returnValue !== "ok") { res(null); return; }
    res(new Set([...dl.querySelectorAll<HTMLInputElement>("input[data-as]:checked")].map(i => i.dataset.as as AssistKey)));
  }, { once: true }));
}
