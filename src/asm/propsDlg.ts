// Assembly properties (docs/model-properties.md): title, number, description, revision, author and
// custom properties. Drawings of the assembly fill their title blocks and $PRP links from them.
import type { PartProps } from "../model/types";
import { t } from "../i18n";
import { trapFocus } from "../ui";

const esc = (x: string) => x.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STD: [keyof PartProps, string][] = [["title", "Title"], ["partNumber", "Part number"], ["description", "Description"], ["revision", "Revision"], ["author", "Author"]];

/** Opens the dialog; resolves with the new properties, or null when cancelled. */
export function askAsmProps(name: string, props: PartProps | undefined): Promise<PartProps | null> {
  const rows: [string, string][] = Object.entries(props?.custom ?? {});
  const d = document.createElement("dialog");
  d.id = "asm-props-dlg";
  d.className = "modal asm-props-dlg";
  d.setAttribute("aria-labelledby", "asm-props-title");
  const rowHtml = (i: number, n: string, v: string) => `<tr data-r="${i}"><td><input data-c="name" value="${esc(n)}" aria-label="${esc(t("Property name"))}" spellcheck="false" translate="no"></td>`
    + `<td><input data-c="value" value="${esc(v)}" aria-label="${esc(t("Value of {name}", { name: n || "…" }))}" spellcheck="false" translate="no"></td>`
    + `<td><button type="button" class="btn small" data-x="${i}" aria-label="${esc(t("Remove property {name}", { name: n || "…" }))}">×</button></td></tr>`;
  const draw = () => {
    const body = d.querySelector("tbody")!;
    body.innerHTML = rows.length ? rows.map(([n, v], i) => rowHtml(i, n, v)).join("") : `<tr><td colspan="3" class="muted">${esc(t("None yet"))}</td></tr>`;
  };
  d.innerHTML = `<form method="dialog"><h3 id="asm-props-title">${esc(t("Assembly properties"))}</h3>`
    + `<p class="muted" translate="no">${esc(name)}</p>`
    + STD.map(([k, l]) => `<label class="drw-f">${esc(t(l))}<input data-k="${k}" value="${esc(String(props?.[k] ?? ""))}" spellcheck="false" translate="no"></label>`).join("")
    + `<h4>${esc(t("Custom properties"))}</h4><p class="muted">${esc(t("Drawings show these in title blocks and notes by name, e.g. Finish."))}</p>`
    + `<table class="pm-props"><thead><tr><th>${esc(t("Name"))}</th><th>${esc(t("Value"))}</th><th></th></tr></thead><tbody></tbody></table>`
    + `<p class="pm-bad" id="asm-props-bad" role="alert" hidden></p>`
    + `<div class="row"><button type="button" class="btn small" data-a="add">${esc(t("Add property"))}</button></div>`
    + `<div class="row end"><button class="btn" type="button" data-a="cancel">${esc(t("Cancel"))}</button><button class="btn primary" value="ok" data-a="ok">${esc(t("Save properties"))}</button></div></form>`;
  document.body.appendChild(d);
  draw();
  trapFocus(d, () => d.open);
  const opener = document.activeElement as HTMLElement | null;
  const bad = d.querySelector<HTMLElement>("#asm-props-bad")!;
  const read = () => d.querySelectorAll<HTMLTableRowElement>("tbody tr[data-r]").forEach(tr => {
    const i = +tr.dataset.r!;
    rows[i] = [tr.querySelector<HTMLInputElement>('[data-c="name"]')!.value, tr.querySelector<HTMLInputElement>('[data-c="value"]')!.value];
  });
  /** The first row whose name is empty or taken, with why. */
  const problem = (): [number, string] | null => {
    const seen = new Set<string>();
    for (let i = 0; i < rows.length; i++) {
      const n = rows[i][0].trim();
      if (!n) return [i, t("Give the property a name.")];
      const k = n.toLowerCase();
      if (seen.has(k)) return [i, t("Another property already has this name.")];
      seen.add(k);
    }
    return null;
  };
  d.returnValue = "";
  d.showModal();
  d.querySelector<HTMLInputElement>("[data-k]")!.focus();
  return new Promise(resolve => {
    let out: PartProps | null = null;
    d.addEventListener("click", e => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a],[data-x]");
      if (!el) return;
      if (el.dataset.a === "cancel") { d.close(""); return; }
      if (el.dataset.a === "add") {
        read();
        let k = rows.length + 1;
        while (rows.some(r => r[0].toLowerCase() === `property${k}`)) k++;
        rows.push([`Property${k}`, ""]);
        draw();
        const inp = d.querySelector<HTMLInputElement>(`tr[data-r="${rows.length - 1}"] [data-c="name"]`)!;
        inp.focus(); inp.select();
      } else if (el.dataset.x != null) {
        read();
        const i = +el.dataset.x;
        rows.splice(i, 1);
        draw();
        (d.querySelector<HTMLElement>(`tr[data-r="${Math.min(i, rows.length - 1)}"] [data-c="name"]`) ?? d.querySelector<HTMLElement>('[data-a="add"]'))?.focus();
      }
    });
    d.querySelector("form")!.addEventListener("submit", e => {
      read();
      const p = problem();
      d.querySelectorAll("[aria-invalid]").forEach(x => { x.removeAttribute("aria-invalid"); x.removeAttribute("aria-describedby"); });
      if (p) {
        e.preventDefault();
        bad.textContent = p[1]; bad.hidden = false;
        const inp = d.querySelector<HTMLInputElement>(`tr[data-r="${p[0]}"] [data-c="name"]`)!;
        inp.setAttribute("aria-invalid", "true"); inp.setAttribute("aria-describedby", "asm-props-bad"); inp.focus();
      }
    });
    d.addEventListener("close", () => {
      if (d.returnValue === "ok") {
        const p: PartProps = {};
        for (const [k] of STD) { const v = d.querySelector<HTMLInputElement>(`[data-k="${k}"]`)!.value.trim(); if (v) (p as Record<string, string>)[k] = v; }
        const custom: Record<string, string> = {};
        for (const [n, v] of rows) custom[n.trim()] = v;
        if (rows.length) p.custom = custom;
        out = p;
      }
      d.remove();
      opener?.focus?.();
      resolve(out);
    }, { once: true });
  });
}
