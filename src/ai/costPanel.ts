// The Assistant page's "Estimate cost" section (docs/FRS-ai.md AI12, FR-AI-100..103): what the shown part costs
// to make by each process, from your rates; the breakdown of a process, the cost per part at 1 to 1000 parts,
// CSV, and a request to the Assistant for a cheaper part. Works without a key.
import { t, withLang } from "../i18n";
import type { MatRef } from "../tools/materials";
import { resolveRef } from "../tools/materials";
import { byQuantity, COST_PROCESSES, costCsv, DEFAULT_RATES, estimate, priceCat, rateProblem, STOCK_PRICE, type CostLine, type CostPart, type CostProcess, type CostRow, type Rates } from "./cost";
import type { DfmFacts } from "./dfmPanel";

export interface CostHost {
  facts(): DfmFacts | null;
  material(): MatRef | null;
  /** Why nothing can be estimated now ("" = a part is shown). */
  why(): string;
  /** Why the request to the Assistant cannot be made ("" = it can). */
  askWhy(): string;
  /** Puts the text in the composer, nothing is sent. */
  ask(text: string): void;
}

const STORE = "mc:aiCost";
type RateKey = Exclude<keyof Rates, "stock" | "qty" | "currency">;
const RATE_FIELDS: { k: RateKey; label: string; unit: string }[] = [
  { k: "cncH", label: "CNC machine", unit: "per h" },
  { k: "printH", label: "FDM printer", unit: "per h" },
  { k: "resinH", label: "Resin printer", unit: "per h" },
  { k: "laserH", label: "Laser cutter", unit: "per h" },
  { k: "brakeH", label: "Press brake", unit: "per h" },
  { k: "labourH", label: "Hand work", unit: "per h" },
  { k: "filament", label: "Filament", unit: "per kg" },
  { k: "resin", label: "Resin", unit: "per litre" },
];
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

interface Saved { open: boolean; rates: Omit<Rates, "stock">; prices: Record<string, number>; ratesOpen: boolean; qtyOpen: boolean; sel: CostProcess | "" }
function load(): Saved {
  const d: Saved = { open: false, rates: { ...DEFAULT_RATES }, prices: {}, ratesOpen: false, qtyOpen: false, sel: "" };
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Saved>;
    const rates = { ...d.rates };
    for (const [k, v] of Object.entries(s.rates ?? {})) if (k in rates && (typeof v === "number" ? Number.isFinite(v) && v >= 0 : typeof v === "string")) (rates as Record<string, unknown>)[k] = v;
    const prices: Record<string, number> = {};
    for (const [k, v] of Object.entries(s.prices ?? {})) if (typeof v === "number" && Number.isFinite(v) && v >= 0) prices[k] = v;
    return { open: !!s.open, rates, prices, ratesOpen: !!s.ratesOpen, qtyOpen: !!s.qtyOpen, sel: COST_PROCESSES.some(p => p.id === s.sel) ? s.sel! : "" };
  } catch { return d; }
}

const lineText = (l: CostLine) => t(l.key, l.params);

export class CostSection {
  private s = load();
  /** Typed texts refused, by field key. */
  private bad: Record<string, { text: string; msg: string }> = {};
  private copied = false;

  constructor(private host: CostHost) {}

  private save() { try { localStorage.setItem(STORE, JSON.stringify(this.s)); } catch { /* full */ } }

  /** The part as the estimate reads it, null when none is shown. */
  part(): CostPart | null {
    const f = this.host.facts();
    if (!f) return null;
    const d = f.data, ref = this.host.material();
    const m = ref ? resolveRef(ref) : null;
    return {
      volume: d.volume, area: d.area,
      box: [0, 1, 2].map(i => d.bboxMax[i] - d.bboxMin[i]) as [number, number, number],
      sheet: f.sheet ? { T: f.sheet.T, bends: f.sheet.bends.length } : null,
      material: m ? { name: m.name, density: m.density, cat: priceCat(m.cat) } : null,
    };
  }

  private stockPrice(p: CostPart | null): number {
    const m = p?.material;
    if (!m) return 0;
    return this.s.prices[m.name] ?? STOCK_PRICE[m.cat];
  }
  rates(p = this.part()): Rates { return { ...this.s.rates, stock: this.stockPrice(p) }; }

  private money(v: number) { return `${v.toFixed(2)} ${this.s.rates.currency}`.trim(); }

  /** What the section shows, for tests. */
  state() {
    const p = this.part(), r = this.rates(p);
    return { open: this.s.open, part: p, rates: r, sel: this.s.sel, estimate: p ? estimate(p, r) : null, quantities: p ? byQuantity(p, r) : null };
  }
  /** What the section says that a rebuild can change: redraw it when this differs. */
  sig() {
    const p = this.part();
    return `${this.host.why()}|${this.host.askWhy()}|${p ? JSON.stringify(p) : ""}`;
  }

  private field(key: string, label: string, value: string, unit: string, attr: string, wide = false) {
    const b = this.bad[key], id = `ai-costbad-${key}`;
    return `<label class="ai-dfmlim"><span>${label}</span><span class="ai-dfmin"><input type="text" ${wide ? "" : 'inputmode="decimal" '}${attr} value="${esc(b ? b.text : value)}" aria-invalid="${b ? "true" : "false"}" aria-describedby="${id}" spellcheck="false"${wide ? ' class="ai-costcur"' : ""} />${unit ? `<span class="muted">${esc(unit)}</span>` : ""}</span><span class="ai-pbad" id="${id}" data-v="costbad">${b ? esc(b.msg) : ""}</span></label>`;
  }

  html(): string {
    const why = this.host.why(), p = why ? null : this.part();
    const r = this.rates(p), cur = this.s.rates.currency;
    const est = p ? estimate(p, r) : null;
    const cheap = est?.cheapest ? est.rows.find(x => x.id === est.cheapest)! : null;
    const label = (id: CostProcess) => t(COST_PROCESSES.find(x => x.id === id)!.label);
    const head = cheap ? ` <span class="ai-dfmn muted" data-v="costcheap">${esc(t("{process} from {cost}", { process: label(cheap.id), cost: this.money(cheap.perPart) }))}</span>` : "";
    const mat = p?.material;
    const matRow = !p ? "" : mat
      ? this.field("stock", `${t("Stock price")} <span translate="no" class="muted" data-v="costmat">${esc(t(mat.name))}</span>`, String(r.stock), t("{cur} per kg", { cur }), 'data-cost="stock"')
      : `<p class="muted" data-v="costnomat">${t("No material: CNC milling and sheet metal need one. Pick it in the part's Properties")}</p>`;
    const rates = RATE_FIELDS.map(f => this.field(f.k, t(f.label), String(this.s.rates[f.k]), `${cur} ${t(f.unit)}`.trim(), `data-cost-r="${f.k}"`)).join("");
    return `<details class="ai-cost"${this.s.open ? " open" : ""}><summary>${t("Estimate cost")}${head}</summary>
<div class="ai-dfmbody">
  <p class="muted ai-dfmhelp">${t("From the part's size and your rates, no key needed. An estimate, not a quote")}</p>
  ${why ? `<p class="muted" data-v="costwhy" role="status">${esc(t(why))}</p>` : `
  ${this.field("qty", t("Batch size"), String(this.s.rates.qty), t("parts"), 'data-cost="qty"')}
  ${this.field("currency", t("Currency"), cur, "", 'data-cost="currency"', true)}
  ${matRow}
  <details class="ai-costrates"${this.s.ratesOpen ? " open" : ""}><summary>${t("Your rates")}</summary><div class="ai-dfmbody">${rates}
    <div class="row"><button class="btn small" data-cost="reset">${t("Use the starting rates")}</button></div></div></details>
  ${est ? this.tableHtml(est.rows, est.cheapest) : ""}
  ${p ? this.qtyHtml(p, r) : ""}
  ${est ? this.actionsHtml() : ""}`}
</div></details>`;
  }

  private tableHtml(rows: CostRow[], cheapest: CostProcess | null) {
    const label = (id: CostProcess) => t(COST_PROCESSES.find(x => x.id === id)!.label);
    const body = rows.map(x => {
      const sel = this.s.sel === x.id, name = esc(label(x.id));
      if (x.off) return `<tr data-cost-p="${x.id}" class="off"><th scope="row">${name}</th><td colspan="3" class="muted" data-v="costoff">${esc(t(x.off))}</td></tr>`;
      const warn = x.warn.length ? `<tr class="ai-costwarnrow${sel ? " sel" : ""}"><td colspan="4"><ul class="ai-costwarn">${x.warn.map(w => `<li data-v="costwarn">${esc(t(w.key, { ...w.params, ...(w.params?.name ? { name: t(String(w.params.name)) } : {}) }))}</li>`).join("")}</ul></td></tr>` : "";
      return `<tr data-cost-p="${x.id}"${sel ? ' class="sel"' : ""}><th scope="row"><button class="ai-costopen" data-cost="open" aria-expanded="${sel}" aria-controls="ai-costwhy">${name}</button>${x.id === cheapest ? ` <span class="ai-costbest" data-v="costbest">${t("Cheapest")}</span>` : ""}</th>
  <td data-v="costper">${esc(this.money(x.perPart))}</td><td data-v="costbatch">${esc(this.money(x.batch))}</td><td data-v="costmin">${esc(t("{n} min", { n: x.minutes.toFixed(1) }))}</td></tr>${warn}`;
    }).join("");
    const s = rows.find(x => x.id === this.s.sel && !x.off);
    const why = s ? `<div id="ai-costwhy" class="ai-costwhy" role="region" aria-label="${esc(t("How {process} adds up", { process: label(s.id) }))}"><h4>${esc(t("How {process} adds up", { process: label(s.id) }))}</h4><ul>${s.lines.map(l => `<li data-v="costline"><span>${esc(lineText(l))}</span><span>${esc(this.money(l.batch ? l.cost / this.s.rates.qty : l.cost))}</span></li>`).join("")}</ul></div>` : `<p class="muted" id="ai-costwhy" data-v="costpick">${t("Pick a process to see how it adds up")}</p>`;
    return `<table class="ai-costtable"><caption class="sr-only">${t("Cost by process")}</caption><colgroup><col class="p"><col><col><col></colgroup><thead><tr><th scope="col">${t("Process")}</th><th scope="col">${t("Per part")}</th><th scope="col">${esc(t("Batch of {n}", { n: this.s.rates.qty }))}</th><th scope="col">${t("Time per part")}</th></tr></thead><tbody>${body}</tbody></table>${why}`;
  }

  private qtyHtml(p: CostPart, r: Rates) {
    const q = byQuantity(p, r), on = COST_PROCESSES.filter(x => q.some(y => y.per[x.id] !== null));
    if (!on.length) return "";
    return `<details class="ai-costqty"${this.s.qtyOpen ? " open" : ""}><summary>${esc(t("Cost per part by quantity, {currency}", { currency: this.s.rates.currency }))}</summary><table class="ai-costtable"><colgroup><col class="q">${on.map(() => "<col>").join("")}</colgroup><thead><tr><th scope="col">${t("Batch size")}</th>${on.map(x => `<th scope="col">${esc(t(x.label))}</th>`).join("")}</tr></thead><tbody>${q.map(y => {
      const vals = on.map(x => y.per[x.id]!), best = Math.min(...vals);
      return `<tr data-cost-q="${y.qty}"><th scope="row">${y.qty}</th>${vals.map(v => `<td${v === best ? ' class="best"' : ""}>${v.toFixed(2)}</td>`).join("")}</tr>`;
    }).join("")}</tbody></table></details>`;
  }

  private actionsHtml() {
    const askWhy = this.host.askWhy();
    return `<div class="row ai-costact"><button class="btn small" data-cost="csv">${t("Copy as CSV")}</button><button class="btn small" data-cost="ask" ${askWhy ? `disabled title="${esc(t(askWhy))}" aria-description="${esc(t(askWhy))}"` : ""}>${t("Ask how to make it cheaper")}</button><span class="muted" role="status" data-v="costcopied">${this.copied ? t("Copied") : ""}</span></div>`;
  }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-cost]");
    if (!b || b.tagName === "INPUT") return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.cost;
    if (a === "open") {
      const id = b.closest<HTMLElement>("[data-cost-p]")!.dataset.costP as CostProcess;
      this.s.sel = this.s.sel === id ? "" : id;
      this.save();
      this.redraw(`[data-cost-p="${id}"] [data-cost="open"]`);
    } else if (a === "reset") {
      const { currency, qty } = this.s.rates;
      this.s.rates = { ...DEFAULT_RATES, currency, qty };
      for (const k of Object.keys(this.bad)) if (RATE_FIELDS.some(f => f.k === k)) delete this.bad[k];
      this.save();
      this.redraw('[data-cost="reset"]');
    } else if (a === "csv") void this.copyCsv();
    else if (a === "ask") this.ask();
    return true;
  }

  csvText(): string {
    const p = this.part();
    if (!p) return "";
    const r = this.rates(p);
    return withLang("en", () => costCsv(estimate(p, r).rows, Object.fromEntries(COST_PROCESSES.map(x => [x.id, x.label])) as Record<CostProcess, string>, r, lineText));
  }

  private async copyCsv() {
    const text = this.csvText();
    try { await navigator.clipboard.writeText(text); this.copied = true; } catch { this.copied = false; }
    this.redraw('[data-cost="csv"]');
    if (this.copied) setTimeout(() => { this.copied = false; const s = document.querySelector('[data-v="costcopied"]'); if (s) s.textContent = ""; }, 4000);
  }

  private ask() {
    const p = this.part();
    if (!p) return;
    const est = estimate(p, this.rates(p)), best = est.rows.find(x => x.id === est.cheapest);
    const proc = best ? t(COST_PROCESSES.find(x => x.id === best.id)!.label) : "";
    const big = best ? [...best.lines].sort((a, b) => b.cost - a.cost)[0] : null;
    this.host.ask(t("Make this part cheaper to make by {process} without changing how it fits. Most of the cost now: {item}", { process: proc, item: big ? lineText(big) : "" }));
  }

  /** Tab on a changed field: the redraw from its change event would put the focus back on it, so the field is
   * left here (its change runs first) and the focus moved on to the next or previous field of the section. */
  key(e: KeyboardEvent): boolean {
    const el = e.target as HTMLInputElement;
    if (e.key !== "Tab" || el.tagName !== "INPUT" || !(el.dataset.cost ?? el.dataset.costR) || el.value === el.defaultValue) return false;
    const sec = el.closest(".ai-cost");
    if (!sec) return false;
    const all = [...sec.querySelectorAll<HTMLElement>("input, button, select, summary, a[href]")].filter(x => !(x as HTMLInputElement).disabled && x.offsetParent !== null);
    const next = all[all.indexOf(el) + (e.shiftKey ? -1 : 1)];
    if (!next) return false;
    e.preventDefault();
    const sel = next.dataset.costR ? `[data-cost-r="${next.dataset.costR}"]` : next.dataset.cost ? `[data-cost="${next.dataset.cost}"]` : "";
    el.blur(); // fires the change, which redraws the section
    const root = sec.parentElement?.closest("#rp-ai") ?? document;
    const again = sel ? root.querySelector<HTMLElement>(`.ai-cost ${sel}`) : null;
    if (again) again.focus(); else if (next.isConnected) next.focus();
    return true;
  }

  change(e: Event): boolean {
    const el = e.target as HTMLInputElement;
    const k = el.dataset.cost ?? el.dataset.costR;
    if (!k || el.tagName !== "INPUT") return false;
    const text = el.value.trim(), key = rateProblem(k as keyof Rates, text);
    const real = key ? t(key) : "";
    if (real) this.bad[k] = { text: el.value, msg: real };
    else {
      delete this.bad[k];
      const v = Number(text.replace(",", "."));
      if (k === "currency") this.s.rates.currency = text;
      else if (k === "qty") this.s.rates.qty = v;
      else if (k === "stock") { const m = this.part()?.material; if (m) this.s.prices[m.name] = v; }
      else (this.s.rates as unknown as Record<string, number>)[k] = v;
      this.save();
    }
    if (real) {
      el.setAttribute("aria-invalid", "true");
      const m = document.getElementById(`ai-costbad-${k}`);
      if (m) m.textContent = real;
      return true;
    }
    this.redraw(el.dataset.cost ? `[data-cost="${k}"]` : `[data-cost-r="${k}"]`);
    return true;
  }

  toggle(open: boolean) { this.s.open = open; this.save(); }
  toggleRates(open: boolean) { this.s.ratesOpen = open; this.save(); }
  toggleQty(open: boolean) { this.s.qtyOpen = open; this.save(); }

  /** Called by the panel to redraw; `focus` names the control to give focus back to. */
  onRedraw: (focus: string) => void = () => {};
  private redraw(focus: string) { this.onRedraw(focus); }
}
