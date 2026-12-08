/**
 * The Route panel and the route cut list window (FRS-mechanisms RT1). Markup only: the assembly controller binds it.
 */
import { t } from "../i18n";
import { toast } from "../ui";
import type { RouteFeature } from "../model/types";
import { bendRadius, minRadius, pipeLength, routeCsv, routeItems, type RouteMetrics } from "./route";
import { sizeRow, sizesOf } from "./sizes";
import { draftFeature, type DraftPath, type RouteDraft } from "./asmRoute";

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const num = (v: number, d = 1) => (Math.round(v * 10 ** d) / 10 ** d).toLocaleString(undefined, { maximumFractionDigits: d });

/** "Pipe 33.7 × 3.2" with its first word in the shown language. */
export function shownDesc(desc: string): string {
  const m = /^(Pipe|Tube|Elbow) (.*)$/.exec(desc);
  return m ? `${t(m[1])} ${m[2]}` : desc;
}

/** Bends of a path as text: "2 × 90°, 1 × 45°", or "None". */
export function bendsText(m: RouteMetrics): string {
  const by = new Map<number, number>();
  for (const b of m.bends) { const a = Math.round(((b.angle * 180) / Math.PI) * 10) / 10; by.set(a, (by.get(a) ?? 0) + 1); }
  return by.size ? [...by].map(([a, n]) => `${n} × ${num(a)}°`).join(", ") : t("None");
}

export function routePanelHtml(d: RouteDraft & { note?: number }, p: DraftPath | null, problem: { code?: string; text: string; params?: Record<string, string | number> } | null, ends: string[]): string {
  const f = draftFeature(d), row = sizeRow(d.kind, d.dn), sizes = sizesOf(d.kind);
  const title = d.edit ? t("Edit route") : d.kind === "pipe" ? t("Pipe route") : t("Tube route");
  const head = `<div class="pm-head pm-top"><h3>${esc(title)}</h3><span class="pm-okc"><button class="pm-ok" data-a="ok" title="${esc(t("OK (Enter)"))}" aria-label="${esc(t("OK (Enter)"))}">✓</button><button class="pm-cancel" data-a="cancel" title="${esc(t("Cancel (Esc)"))}" aria-label="${esc(t("Cancel (Esc)"))}">✕</button></span></div>`;
  const err = problem ? `<p class="pm-help pm-warn" id="rte-err" data-v="rerr" role="alert">${esc(t(problem.text, problem.params))}</p>` : "";
  const sizeErr = problem?.code === "E-RTE-SIZE" || problem?.code === "E-RTE-WALL", radErr = problem?.code === "E-RTE-RADIUS";
  const end = (i: number, label: string) => `<div class="pm-field"><span id="rte-e${i}">${esc(label)}</span><button class="pm-box${d.focus === i ? " focus" : ""}" data-re="${i}" aria-labelledby="rte-e${i} rte-b${i}" aria-pressed="${d.focus === i}"><span id="rte-b${i}" translate="no">${esc(ends[i] ?? "")}</span></button></div>`;
  const points = `<fieldset class="pm-group"><legend>${esc(t("Connection points"))}</legend>${end(0, t("Start"))}${end(1, t("End"))}`
    + `<p class="pm-help muted">${esc(t("Click a hole's wall, a round edge or a vertex."))}</p></fieldset>`;
  const size = `<fieldset class="pm-group"><legend>${esc(t("Size"))}</legend>`
    + `<label class="pm-field"><span>${esc(d.kind === "pipe" ? t("Pipe size") : t("Tube size"))}</span><select data-r="size">${sizes.map(s => `<option value="${esc(s.dn)}"${s.dn === d.dn ? " selected" : ""}>${esc(d.kind === "pipe" ? `${s.dn} (${s.od} × ${s.wall})` : s.dn)}</option>`).join("")}<option value=""${row ? "" : " selected"}>${esc(t("Custom"))}</option></select></label>`
    + (row ? "" : `<label class="pm-field"><span>${esc(t("Outer diameter"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-r="od" value="${esc(String(d.od))}" /><span class="muted">mm</span></span></label>`
      + `<label class="pm-field"><span>${esc(t("Wall"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-r="wall" value="${esc(String(d.wall))}" /><span class="muted">mm</span></span></label>`)
    + (sizeErr ? err : "")
    + (d.note ? `<p class="pm-help muted" data-v="rnote">${esc(t("No table size fits the {d} mm hole. Choose a size or type one.", { d: num(d.note, 2) }))}</p>` : "")
    + `</fieldset>`;
  const r = bendRadius(f), min = minRadius(f);
  const bends = `<fieldset class="pm-group"><legend>${esc(t("Bends"))}</legend>`
    + (d.kind === "pipe" ? `<label class="pm-field"><span>${esc(t("Corners"))}</span><select data-r="mode"><option value="elbow"${d.mode === "elbow" ? " selected" : ""}${row ? "" : " disabled"}>${esc(t("Elbows"))}</option><option value="bent"${d.mode === "bent" ? " selected" : ""}>${esc(t("Bent pipe"))}</option></select></label>` : "")
    + (d.mode === "bent"
      ? `<label class="pm-field"><span>${esc(t("Radius"))}</span><span class="pm-in"><input type="text" inputmode="decimal" data-r="radius" value="${d.r != null ? esc(String(d.r)) : ""}" placeholder="${esc(num(r, 2))}" aria-describedby="${radErr ? "rte-err " : ""}rte-rmin"${radErr ? ' aria-invalid="true"' : ""} /><span class="muted">mm</span></span></label>${radErr ? err : ""}<p class="pm-help muted" id="rte-rmin">${esc(t("To the centreline. Empty = {k} × the outer diameter. Minimum {min} mm.", { k: d.kind === "pipe" ? 3 : 2, min: num(min, 2) }))}</p>`
      : `<p class="pm-help muted" data-v="relbow">${esc(t("Elbow radius {r} mm to the centreline, from the size table.", { r: num(r, 2) }))}</p>`)
    + (d.kind === "pipe" && !row ? `<p class="pm-help muted">${esc(t("Elbows are listed for table sizes only."))}</p>` : "")
    + (problem && !sizeErr && !radErr ? err : "")
    + `</fieldset>`;
  const relaid = p?.relaid ? `<p class="pm-help muted" data-v="rrelaid">${esc(t("The bends no longer fit the path as it was, so it is laid again between the ends."))}</p>` : "";
  const lengths = p && !p.m.error
    ? `<fieldset class="pm-group"><legend>${esc(t("Lengths"))}</legend><dl class="pm-kv"><dt>${esc(t("Centreline"))}</dt><dd data-v="rlen">${esc(num(p.m.length))} mm</dd><dt>${esc(d.kind === "pipe" ? t("Pipe to cut") : t("Tube to cut"))}</dt><dd data-v="rcutlen">${esc(num(pipeLength(f as RouteFeature, p.m)))} mm</dd><dt>${esc(t("Bends"))}</dt><dd data-v="rbends">${esc(bendsText(p.m))}</dd></dl>`
      + `<div class="row"><button class="btn" data-a="rcut">${esc(t("Cut list…"))}</button>${d.edit ? `<button class="btn" data-a="rpath">${esc(t("Edit path"))}</button>` : ""}</div></fieldset>`
    : !p ? `<p class="pm-help muted" data-v="rwait">${esc(t("Pick both connection points to see the path and its lengths."))}</p>` : "";
  return head + points + size + bends + relaid + lengths;
}

/** The cut list window of one route: pipe pieces by length, elbows by angle, CSV. */
export function showRouteCuts(name: string, f: Pick<RouteFeature, "kind" | "size" | "bend">, m: RouteMetrics) {
  const dlg = document.querySelector<HTMLDialogElement>("#rte-cut");
  if (!dlg) return;
  const rf = f as RouteFeature, items = routeItems(rf, m);
  if (!items.length) { toast(t("The route has no length yet."), true); return; }
  dlg.querySelector<HTMLElement>("#rte-cut-name")!.textContent = name;
  dlg.querySelector<HTMLElement>("#rte-cut-body")!.innerHTML = `<table class="v-table"><thead><tr><th>${esc(t("Item"))}</th><th>${esc(t("Description"))}</th><th>${esc(t("Length"))} (mm)</th><th>${esc(t("Angle"))}</th><th>${esc(t("Qty"))}</th></tr></thead><tbody>`
    + items.map((it, i) => `<tr data-rc="${it.kind}"><td>${i + 1}</td><td>${esc(shownDesc(it.desc))}</td><td>${it.length != null ? esc(num(it.length)) : ""}</td><td>${it.angle != null ? `${esc(num(it.angle))}°` : ""}</td><td>${it.qty}</td></tr>`).join("")
    + `</tbody></table><p class="muted" data-v="rctotal">${esc(t("Centreline {l} mm, bends: {b}", { l: num(m.length), b: bendsText(m) }))}</p>`;
  dlg.querySelector<HTMLButtonElement>("[data-a=close]")!.onclick = () => dlg.close();
  dlg.querySelector<HTMLButtonElement>("[data-a=csv]")!.onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([routeCsv(name, rf, m)], { type: "text/csv" }));
    a.download = `${name}-cut-list.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  if (!dlg.open) dlg.showModal();
}
