// What a document window shows while its vault file is read-only: a bar that says why and offers Check out,
// and the same from Save. One place, so parts, assemblies and drawings behave alike.
import { t } from "../i18n";
import { toast } from "../ui";

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** The part of a vault tie the bar needs (`VaultTie`). */
export interface ReadOnlyTie { readOnly: boolean; why?: string; canCheckOut?: boolean; checkOut(): Promise<void> | void }

/**
 * Keeps the read-only bar `#id` in step with `tie`: made by `place` when the file is read-only, removed when not.
 * The focused Check out button keeps the focus across a redraw.
 */
export function syncReadOnlyBar(id: string, tie: ReadOnlyTie | null | undefined, place: (bar: HTMLElement) => void) {
  let bar = document.getElementById(id);
  if (!tie?.readOnly) { bar?.remove(); return; }
  const can = tie.canCheckOut ?? true;
  const key = `${tie.why ?? ""}|${can}`;
  if (bar?.dataset.key === key && bar.isConnected) return;
  const had = !!bar?.contains(document.activeElement);
  if (!bar) {
    bar = document.createElement("div");
    bar.id = id;
    bar.className = "mc-ro";
    bar.setAttribute("role", "status");
    place(bar);
  }
  bar.dataset.key = key;
  bar.innerHTML = `<span>${esc(tie.why || t("Read-only: the file is checked in"))}</span>${can ? `<button class="btn small primary" data-a="co">${esc(t("Check out"))}</button>` : ""}`;
  bar.querySelector("button")?.addEventListener("click", () => { void tie.checkOut(); });
  if (had) bar.querySelector<HTMLElement>("button")?.focus();
}

/** Save on a read-only vault file: says why, with Check out on the message where that would work. */
export function readOnlySaveToast(tie: ReadOnlyTie) {
  const can = tie.canCheckOut ?? true;
  toast(can ? t("This file is read-only: check it out to save, or use Save as.") : `${tie.why || t("Read-only: the file is checked in")}. ${t("Save as makes a copy outside the vault.")}`, "warn", can ? { label: t("Check out"), run: () => { void tie.checkOut(); } } : undefined);
}
