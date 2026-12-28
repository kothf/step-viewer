// Renaming in place: the name of a tree row turns into a field. Enter or a click elsewhere keeps the new name, Esc the old one.
import { toast } from "./ui";
import { t } from "./i18n";

export interface RenameOptions {
  value: string;
  /** Shown while the field is empty: the name an empty field gives back. */
  empty?: string;
  /** Why a name cannot be used (shown under the field), or "". */
  problem?(name: string): string;
  /** The new name, or null when nothing changes. */
  done(name: string | null): void;
}

export function renameField(at: HTMLElement, o: RenameOptions) {
  const inp = document.createElement("input"), row = at.closest<HTMLElement>(".ft-row");
  inp.className = "ft-ren";
  inp.value = o.value;
  if (o.empty) inp.placeholder = o.empty;
  inp.setAttribute("aria-label", t("New name"));
  inp.setAttribute("translate", "no");
  at.replaceWith(inp);
  inp.focus();
  inp.select();
  let done = false, note: HTMLElement | null = null;
  const clear = () => { note?.remove(); note = null; inp.removeAttribute("aria-invalid"); inp.removeAttribute("aria-describedby"); };
  const finish = (name: string | null) => { if (done) return; done = true; clear(); o.done(name); };
  const why = () => { const v = inp.value.trim(); return v && v !== o.value ? o.problem?.(v) ?? "" : ""; };
  inp.addEventListener("input", clear);
  inp.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); finish(null); }
    if (e.key !== "Enter") return;
    e.preventDefault();
    const w = why();
    if (!w) { finish(inp.value.trim()); return; }
    clear();
    note = document.createElement("p");
    note.id = "ft-renwhy";
    note.className = "pm-err ft-renwhy";
    note.setAttribute("role", "alert");
    note.textContent = w;
    row?.after(note);
    inp.setAttribute("aria-invalid", "true");
    inp.setAttribute("aria-describedby", note.id);
    inp.select();
  });
  // Leaving the field keeps the name; one that cannot be used says so and the old one stays.
  inp.addEventListener("blur", () => { if (done) return; const w = why(); if (w) toast(w, "warn"); finish(w ? null : inp.value.trim()); });
}
