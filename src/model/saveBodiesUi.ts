// Save bodies dialog (FR-BODY-008): `#sb-dlg`, which bodies become part files, their names, and the assembly.
import { t } from "../i18n";
import { trapFocus } from "../ui";
import { fmtVol } from "../tools/units";
import { nameProblem } from "./saveBodies";

export interface SaveBodiesRow { key: string; name: string; volume: number }
export interface SaveBodiesChoice { bodies: { key: string; name: string }[]; asm: string | null }

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Asks which bodies to save and under which names; null when cancelled. `folder` = the files go into a chosen folder (else one ZIP downloads). */
export function askSaveBodies(rows: SaveBodiesRow[], asmName: string, folder: boolean): Promise<SaveBodiesChoice | null> {
  const d = document.createElement("dialog");
  d.id = "sb-dlg";
  d.className = "modal sb-dlg";
  d.setAttribute("aria-labelledby", "sb-dlg-title");
  d.innerHTML = `<form method="dialog" novalidate><h3 id="sb-dlg-title">${esc(t("Save bodies"))}</h3>`
    + `<p class="muted">${esc(t("Each ticked row becomes a part file of its own, with the solid where it is now."))}</p>`
    + `<div class="v-scroll"><table class="v-table sb-table"><thead><tr><th scope="col">${esc(t("Save"))}</th><th scope="col">${esc(t("Part name"))}</th><th scope="col" class="num">${esc(t("Volume"))}</th></tr></thead><tbody>`
    + rows.map((r, i) => `<tr data-sb="${esc(r.key)}"><td><input type="checkbox" data-sbon="${i}" checked aria-label="${esc(t("Save {name}", { name: r.name }))}" /></td>`
      + `<td><input type="text" data-sbname="${i}" value="${esc(r.name)}" translate="no" spellcheck="false" aria-label="${esc(t("Part name"))}" aria-describedby="sb-bad-${i}" /><p class="sim-fbad" id="sb-bad-${i}" data-v="sbbad" hidden></p></td>`
      + `<td class="num">${esc(fmtVol(r.volume))}</td></tr>`).join("")
    + `</tbody></table></div>`
    + `<p class="sim-fbad" data-v="sbnone" role="alert" hidden>${esc(t("Tick at least one row."))}</p>`
    + `<label class="sb-check"><input type="checkbox" data-sb-a="asm" checked /> <span>${esc(t("Also make an assembly that puts them together"))}</span></label>`
    + `<label class="sb-row" data-v="sbasmrow"><span>${esc(t("Assembly name"))}</span><input type="text" data-sb-a="asmname" value="${esc(asmName)}" translate="no" spellcheck="false" aria-describedby="sb-asm-bad" /></label>`
    + `<p class="sim-fbad" id="sb-asm-bad" data-v="sbasmbad" hidden></p>`
    + `<p class="muted" data-v="sbwhere">${esc(folder ? t("You choose the folder next. A file there that belongs to another document is kept: the new one gets (2).") : t("The files download as one ZIP."))}</p>`
    + `<p class="muted" data-v="sbcopy">${esc(t("The files are copies: later changes to this part do not reach them."))}</p>`
    + `<div class="row end"><button class="btn" type="button" data-sb-a="cancel">${esc(t("Cancel"))}</button><button class="btn primary" type="button" data-sb-a="ok">${esc(folder ? t("Choose folder…") : t("Download ZIP"))}</button></div></form>`;
  document.body.appendChild(d);
  trapFocus(d, () => d.open);
  const opener = document.activeElement as HTMLElement | null;
  const q = <T extends HTMLElement>(s: string) => d.querySelector<T>(s)!;
  const on = (i: number) => q<HTMLInputElement>(`[data-sbon="${i}"]`), nm = (i: number) => q<HTMLInputElement>(`[data-sbname="${i}"]`);
  const asmOn = q<HTMLInputElement>("[data-sb-a=asm]"), asmNm = q<HTMLInputElement>("[data-sb-a=asmname]");
  const bad = (el: HTMLInputElement, note: HTMLElement, msg: string) => {
    note.hidden = !msg;
    note.textContent = msg ? t(msg) : "";
    if (msg) el.setAttribute("aria-invalid", "true"); else el.removeAttribute("aria-invalid");
    return !!msg;
  };
  const sync = () => {
    rows.forEach((_, i) => { nm(i).disabled = !on(i).checked; if (!on(i).checked) bad(nm(i), q(`#sb-bad-${i}`), ""); });
    q("[data-v=sbasmrow]").hidden = !asmOn.checked;
    if (!asmOn.checked) bad(asmNm, q("#sb-asm-bad"), "");
    if (rows.some((_, i) => on(i).checked)) q("[data-v=sbnone]").hidden = true;
  };
  /** Checks every field, shows what is wrong beside it and returns the first field to fix (null = all good). */
  const check = (): HTMLElement | null => {
    let first: HTMLElement | null = null;
    const ticked = rows.map((_, i) => i).filter(i => on(i).checked);
    q("[data-v=sbnone]").hidden = ticked.length > 0;
    if (!ticked.length) first = on(0);
    for (const i of ticked) {
      const others = ticked.filter(j => j < i).map(j => nm(j).value);
      if (bad(nm(i), q(`#sb-bad-${i}`), nameProblem(nm(i).value, others).replace("Another body has this name.", "Another row has this name.")) && !first) first = nm(i);
    }
    if (asmOn.checked && bad(asmNm, q("#sb-asm-bad"), nameProblem(asmNm.value, [])) && !first) first = asmNm;
    return first;
  };
  d.returnValue = "";
  d.showModal();
  sync();
  nm(0).focus();
  nm(0).select();
  return new Promise(resolve => {
    let out: SaveBodiesChoice | null = null;
    const ok = () => {
      const first = check();
      if (first) { first.focus(); return; }
      out = {
        bodies: rows.map((r, i) => ({ key: r.key, name: nm(i).value.trim(), use: on(i).checked })).filter(x => x.use).map(({ key, name }) => ({ key, name })),
        asm: asmOn.checked ? asmNm.value.trim() : null,
      };
      d.close("ok");
    };
    d.addEventListener("change", sync);
    d.addEventListener("click", e => {
      const a = (e.target as HTMLElement).closest<HTMLElement>("[data-sb-a]")?.dataset.sbA;
      if (a === "cancel") d.close("");
      else if (a === "ok") ok();
    });
    d.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT" && (e.target as HTMLInputElement).type === "text") { e.preventDefault(); ok(); }
    });
    d.addEventListener("close", () => {
      d.remove();
      opener?.focus?.();
      resolve(out);
    }, { once: true });
  });
}
