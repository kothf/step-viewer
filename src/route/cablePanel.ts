/**
 * The Cable panel and the cable cut list window (FRS-mechanisms RT2). Markup only: the assembly controller binds it.
 */
import { t } from "../i18n";
import { toast } from "../ui";
import type { RouteFeature } from "../model/types";
import { CABLE_BEND, cableCount, cableCsv, cableItems, cutLength, mixedCables, type CableMetrics, type CableProblem } from "./cable";
import { cableFeature, cableWarnings, type CableDraft, type CablePath } from "./asmCable";

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(undefined, { maximumFractionDigits: d });

export function cablePanelHtml(d: CableDraft, p: CablePath | null, problem: CableProblem | null, ends: string[], clips: string[]): string {
  const f = cableFeature(d), od = f.size.od, w = cableWarnings(d, p);
  const head = `<div class="pm-head pm-top"><h3>${esc(d.edit ? t("Edit cable") : t("Cable route"))}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`;
  const err = problem ? `<p class="pm-help pm-warn" id="rte-err" data-v="rerr" role="alert">${esc(t(problem.text, problem.params))}</p>` : "";
  const sizeErr = problem?.code === "E-RTE-SIZE";
  const rows = d.cables.map((r, i) => `<li class="rte-cable" data-ci="${i}">`
    + `<input type="text" data-c="name" data-i="${i}" value="${esc(r.name)}" aria-label="${esc(t("Cable {n}: name", { n: i + 1 }))}" translate="no" />`
    + `<span class="pm-in"><input type="text" inputmode="decimal" data-c="od" data-i="${i}" value="${esc(String(r.od))}" aria-label="${esc(t("Cable {n}: diameter, mm", { n: i + 1 }))}"${r.od > 0 ? "" : ' aria-invalid="true" aria-describedby="rte-err"'} /><span class="muted">mm</span></span>`
    + `<span class="pm-in"><span class="muted" aria-hidden="true">×</span><input type="text" inputmode="numeric" data-c="qty" data-i="${i}" value="${esc(String(r.qty ?? 1))}" aria-label="${esc(t("Cable {n}: how many", { n: i + 1 }))}" /></span>`
    + (d.cables.length > 1 ? `<button class="btn icon" data-crm="${i}" title="${esc(t("Remove this cable"))}" aria-label="${esc(t("Remove cable {n}", { n: i + 1 }))}">✕</button>` : "")
    + `</li>`).join("");
  const many = cableCount(d.cables) > 1;
  const cables = `<fieldset class="pm-group"><legend>${esc(t("Cables"))}</legend><ul class="rte-cables">${rows}</ul>`
    + `<div class="row"><button class="btn" data-a="cadd">${esc(t("Add cable"))}</button></div>`
    + (sizeErr ? err : "")
    + (od > 0 ? `<dl class="pm-kv"><dt>${esc(many ? t("Bundle diameter") : t("Diameter"))}</dt><dd data-v="cbundle">${mixedCables(d.cables) ? "≈ " : ""}${esc(num(od, 2))} mm</dd></dl>` : "")
    + (many && mixedCables(d.cables) ? `<p class="pm-help muted" data-v="cmixed">${esc(t("An estimate: cables of several diameters pack in many ways."))}</p>` : "")
    + `</fieldset>`;
  const end = (i: number, label: string) => `<div class="pm-field"><span id="rte-e${i}">${esc(label)}</span><button class="pm-box${d.focus === i ? " focus" : ""}" data-re="${i}" aria-labelledby="rte-e${i} rte-b${i}" aria-pressed="${d.focus === i}"><span id="rte-b${i}" translate="no">${esc(ends[i] ?? "")}</span></button></div>`;
  const points = `<fieldset class="pm-group"><legend>${esc(t("Connection points"))}</legend>${end(0, t("Start"))}${end(1, t("End"))}`
    + `<p class="pm-help muted">${esc(t("Click a hole's wall, a round edge or a vertex."))}</p></fieldset>`;
  const clipRows = d.clips.map((c, i) => `<li data-clip="${i}"${c.lost ? ' class="bad"' : ""}><span translate="no">${esc(clips[i] ?? "")}</span>`
    + `<span class="row">${c.seat ? `<button class="btn" data-cturn="${i}" title="${esc(t("Turn the clip a quarter turn on its face"))}" aria-label="${esc(t("Turn clip {n}", { n: i + 1 }))}">${esc(t("Turn"))}</button>` : ""}`
    + `<button class="btn icon" data-clrm="${i}" title="${esc(t("Take the cable out of this clip"))}" aria-label="${esc(t("Remove clip {n}", { n: i + 1 }))}">✕</button></span></li>`).join("");
  const clipBox = `<fieldset class="pm-group"><legend>${esc(t("Clips"))}</legend>`
    + `<button class="pm-box${d.focus === "clip" ? " focus" : ""}" data-re="clip" aria-pressed="${d.focus === "clip"}" aria-describedby="rte-cliphelp">${esc(t("Add clips"))}</button>`
    + (d.clips.length ? `<ol class="rte-clips">${clipRows}</ol>` : "")
    + `<p class="pm-help muted" id="rte-cliphelp">${esc(t("Click flat faces in the order the cable passes them, or a clip that is already there."))}</p>`
    + (w.small.length ? `<p class="pm-help pm-warn" data-v="csmall" role="status">${esc(t("The opening of clip {n} is smaller than the bundle ({d} mm). Remove it and add it again.", { n: w.small.join(", "), d: num(od, 2) }))}</p>` : "")
    + `</fieldset>`;
  const min = od > 0 ? CABLE_BEND * od : 0;
  const bend = `<fieldset class="pm-group"><legend>${esc(t("Bends"))}</legend>`
    + `<label class="pm-field"><span>${esc(t("Smallest radius"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-c="minbend" value="${d.minBend != null ? esc(String(d.minBend)) : ""}" placeholder="${esc(num(min, 2))}" aria-describedby="rte-rmin" /><span class="muted">mm</span></span></label>`
    + `<p class="pm-help muted" id="rte-rmin">${esc(t("To the centreline. Empty = {k} × the diameter.", { k: CABLE_BEND }))}</p>`
    + (w.tight ? `<p class="pm-help pm-warn" data-v="ctight" role="status">${esc(t("The tightest bend is {r} mm, below the smallest radius of {min} mm. It is marked red in the view. Move a clip or add one.", { r: num(w.tight.r), min: num(w.tight.min) }))}</p>` : "")
    + (problem && !sizeErr ? err : "")
    + `</fieldset>`;
  const cut = p ? cutLength(p.m.length, f.allow) : 0;
  const lengths = p && !p.m.error
    ? `<fieldset class="pm-group"><legend>${esc(t("Lengths"))}</legend>`
      + `<div class="pm-field"><span id="rte-allow">${esc(t("Allowance"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-c="allow" value="${esc(String(d.allow.v))}" aria-labelledby="rte-allow" /><select data-c="allowmode" aria-label="${esc(t("Allowance as"))}"><option value="pct"${d.allow.mode === "pct" ? " selected" : ""}>%</option><option value="mm"${d.allow.mode === "mm" ? " selected" : ""}>${esc(t("mm per end"))}</option></select></span></div>`
      + `<dl class="pm-kv"><dt>${esc(t("Path"))}</dt><dd data-v="rlen">${esc(num(p.m.length))} mm</dd><dt>${esc(t("Cut length"))}</dt><dd data-v="rcutlen">${esc(num(cut))} mm</dd>`
      + `<dt>${esc(t("Tightest bend"))}</dt><dd data-v="cminr">${Number.isFinite(p.m.minR) ? `R ${esc(num(p.m.minR))} mm` : esc(t("None"))}</dd></dl>`
      + `<div class="row"><button class="btn" data-a="rcut">${esc(t("Cut list…"))}</button></div></fieldset>`
    : !p ? `<p class="pm-help muted" data-v="rwait">${esc(t("Pick both connection points to see the path and its lengths."))}</p>` : "";
  return head + cables + points + clipBox + bend + lengths;
}

/** The cut list window of one cable route: a row per cable with its cut length, CSV. */
export function showCableCuts(name: string, f: Pick<RouteFeature, "cables" | "allow" | "size">, m: CableMetrics) {
  const dlg = document.querySelector<HTMLDialogElement>("#rte-cut");
  if (!dlg) return;
  if (!(m.length > 0)) { toast(t("The route has no length yet."), true); return; }
  const items = cableItems(f, m.length);
  dlg.querySelector<HTMLElement>("#rte-cut-name")!.textContent = name;
  dlg.querySelector<HTMLElement>("#rte-cut-body")!.innerHTML = `<table class="v-table"><thead><tr><th>${esc(t("Item"))}</th><th>${esc(t("Cable"))}</th><th>${esc(t("Diameter"))} (mm)</th><th>${esc(t("Cut length"))} (mm)</th><th>${esc(t("Qty"))}</th></tr></thead><tbody>`
    + items.map((it, i) => `<tr data-rc="cable"><td>${i + 1}</td><td translate="no">${esc(it.name)}</td><td>${esc(num(it.od, 2))}</td><td>${esc(num(it.length))}</td><td>${it.qty}</td></tr>`).join("")
    + `</tbody></table><p class="muted" data-v="rctotal">${esc(f.allow && f.allow.v > 0
      ? t("Path {l} mm, allowance {a}", { l: num(m.length), a: f.allow.mode === "pct" ? `${num(f.allow.v, 2)} %` : t("{v} mm per end", { v: num(f.allow.v, 2) }) })
      : t("Path {l} mm, no allowance", { l: num(m.length) }))}</p>`;
  dlg.querySelector<HTMLButtonElement>("[data-a=close]")!.onclick = () => dlg.close();
  dlg.querySelector<HTMLButtonElement>("[data-a=csv]")!.onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([cableCsv(name, f, m)], { type: "text/csv" }));
    a.download = `${name}-cut-list.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  if (!dlg.open) dlg.showModal();
}
