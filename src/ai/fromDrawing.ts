// The Assistant page's "Part from a drawing" section (docs/FRS-ai.md AI5, FR-AI-020..022, FR-AI-033): open a PDF,
// picture or DXF, let the model read it into a feature table (or fill it in by hand, no key needed), put right what
// is missing, build it with a fixed script, then compare the part with the table.
import { t } from "../i18n";
import {
  KEYS, KEY_LABEL, cellOff, KIND_LABEL, STOCK, READ_PROMPT, centreBosses, compare, lengthFromPins, newRow, parseTable, readMessage, rowName, tableProblems,
  type Compare, type DrawingTable, type Mark, type Problem, type RowKind,
} from "./drawingIn";
import { DRAWING_ACCEPT, readDrawingFile, type DrawingFile } from "./drawingFile";
import { fillHoles, findHoles, holeRow, stockOf, type HoleGroup } from "./holeFind";

/** What looking for hole centres in the drawing's lines gave. */
export interface HoleLook {
  /** found = the stock view was found; offscale = its circles disagree with the table's sizes; none = no view of the
   * stock with circles; picture = the page has no lines to read. */
  kind: "found" | "offscale" | "none" | "picture";
  filled: number;
  checked: number;
  extra: HoleGroup[];
}

export type ViewName = "front" | "top" | "right" | "iso";
export const VIEW_NAMES: ViewName[] = ["front", "top", "right", "iso"];
const VIEW_LABEL: Record<ViewName, string> = { front: "Front", top: "Top", right: "Right", iso: "Isometric" };
const MARK_LABEL: Record<Mark, string> = { verified: "Verified", inferred: "Inferred", missing: "Missing", typed: "Typed" };
const ADD: RowKind[] = ["hole", "pocket", "boss", "pins", "fillet", "chamfer", "block", "cylinder"];

export interface BuiltFacts { box: number[] | null; volume: number; failed: string[]; features: string[] }
export interface DrawingHost {
  /** Why Read with Assistant is off ("" = it can run). */
  readWhy(): string;
  /** Why Build part is off, apart from the table's own problems. */
  buildWhy(): string;
  /** The model's answer to the drawing picture and its message. */
  read(picture: string, message: string, signal: AbortSignal): Promise<string>;
  /** Builds the table's script as a new part under review; null when nothing was built. */
  build(table: DrawingTable, file: string): Promise<BuiltFacts | null>;
  /** Pictures of the built part from the front, top, right and at an angle. */
  views(): Promise<Partial<Record<ViewName, string>> | null>;
  /** Redraws this section, keeping the focused control. */
  redraw(): void;
}

const STORE = "mc:aiFromDrw";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const mm = (v: number) => (Math.round(v * 100) / 100).toLocaleString();

export class DrawingSection {
  private open = (() => { try { return JSON.parse(localStorage.getItem(STORE) ?? "{}").open === true; } catch { return false; } })();
  private file: DrawingFile | null = null;
  private page = 0;
  private table: DrawingTable | null = null;
  /** An English message about the file or the reading, shown under the buttons. */
  private err = "";
  private loading = false;
  private reading: AbortController | null = null;
  private building = false;
  private cmp: Compare | null = null;
  private views: Partial<Record<ViewName, string>> | null = null;
  private viewsWait = false;
  private holes: HoleLook | null = null;
  private finding = false;

  constructor(private host: DrawingHost) {}

  state() {
    return {
      open: this.open, file: this.file?.name ?? "", pages: this.file?.pages.length ?? 0, page: this.page, table: this.table,
      problems: this.table ? tableProblems(this.table) : [], err: this.err, reading: !!this.reading, building: this.building,
      compare: this.cmp, views: this.views ? Object.keys(this.views) : [], holes: this.holes, finding: this.finding,
    };
  }
  /** What a change elsewhere (provider, a request, a command) can change here. */
  sig() { return `${this.host.readWhy()}|${this.host.buildWhy()}`; }

  toggle(open: boolean) { this.open = open; try { localStorage.setItem(STORE, JSON.stringify({ open })); } catch { /* full */ } }

  /** The result under review was discarded: its comparison goes with it. */
  resultGone() { this.cmp = null; this.views = null; }

  html(): string {
    const tb = this.table, probs = tb ? tableProblems(tb) : [];
    // A through hole's depth and a single pin's pitch are not asked for.
    const missing = tb ? tb.rows.reduce((a, r) => a + Object.entries(r.cells).filter(([k, c]) => c.mark === "missing" && !cellOff(r, k)).length, 0) : 0;
    const count = tb ? (missing ? t("{n} missing", { n: missing }) : t("Ready to build")) : "";
    return `<details class="ai-fromdrw"${this.open ? " open" : ""}><summary>${t("Part from a drawing")}${count ? ` <span class="muted ai-fdn" data-v="fdcount">${esc(count)}</span>` : ""}</summary>
<div class="ai-fdbody" data-fd="drop">
  <p class="muted ai-dfmhelp">${t("Open a PDF, PNG, JPG or DXF. The assistant reads its sizes into the table, and you build the part from the table")}</p>
  <input type="file" hidden data-fd="input" accept="${DRAWING_ACCEPT}" />
  <div class="row"><button class="btn small" data-fd="file" ${this.loading ? "disabled" : ""}>${this.file ? t("Open another drawing") : t("Open drawing")}</button>${this.file ? `<span class="ai-fdfile" translate="no" data-v="fdfile">${esc(this.file.name)}</span>` : `<span class="muted">${t("or drop it here")}</span>`}</div>
  ${this.loading ? `<p class="muted" role="status">${t("Opening the drawing…")}</p>` : ""}
  ${this.pagesHtml()}
  ${this.readHtml()}
  ${this.err ? `<p class="ai-fderr" role="alert" data-v="fderr">${esc(t(this.err))}</p>` : ""}
  ${tb ? this.tableHtml(tb, probs) : ""}
  ${tb ? this.buildHtml(probs) : ""}
  ${this.cmp ? this.compareHtml(this.cmp) : ""}
</div></details>`;
  }

  private pagesHtml() {
    const f = this.file;
    if (!f || f.pages.length < 2) return "";
    return `<div class="ai-fdpages" role="group" aria-label="${esc(t("Page to read"))}">${f.pages.map((p, i) => `<button type="button" class="ai-fdpage" data-fd-page="${i}" aria-pressed="${i === this.page}" aria-label="${esc(t("Page {n}", { n: i + 1 }))}"><img src="${p.thumb}" alt="" /><span>${i + 1}</span></button>`).join("")}</div>`;
  }

  private readHtml() {
    if (this.reading) return `<div class="row"><span class="muted" role="status" data-v="fdreading">${t("Reading the drawing…")}</span><button class="btn small" data-fd="stop">${t("Stop")}</button></div>`;
    const why = !this.file ? "Open a drawing first" : this.host.readWhy();
    const read = `<button class="btn small${this.table ? "" : " primary"}" data-fd="read" ${why ? `disabled title="${esc(t(why))}" aria-description="${esc(t(why))}"` : ""}>${this.table ? t("Read again") : t("Read with Assistant")}</button>`;
    const hand = this.table ? "" : `<button class="btn small" data-fd="hand">${t("Fill in by hand")}</button>`;
    return `<div class="row">${read}${hand}</div>${why && this.file ? `<p class="muted ai-dfmwhy" data-v="fdwhy">${esc(t(why))}</p>` : ""}`;
  }

  private cellProblem(probs: Problem[], i: number, key: string) { return probs.find(p => p.row === i && p.key === key); }
  private probText(p: Problem) { return t(p.msg, { ...p.params, field: t(String(p.params.field ?? "")) }); }

  private tableHtml(tb: DrawingTable, probs: Problem[]) {
    const head = probs.find(p => p.row === -1);
    const rows = tb.rows.map((r, i) => {
      const nm = rowName(tb, i), name = t(nm.key, nm.params);
      const cells = KEYS[r.kind].map(k => {
        const c = r.cells[k], p = this.cellProblem(probs, i, k), off = cellOff(r, k), pt = k === "at" || k === "first", whole = k === "nx" || k === "ny";
        const id = `ai-fdbad-${i}-${k}`;
        return `<label class="ai-fdcell"><span>${t(KEY_LABEL[k])}</span><span class="ai-fdin"><input type="text" ${pt ? "" : whole ? 'inputmode="numeric"' : 'inputmode="decimal"'} data-fd-v="${i}:${k}" value="${esc(off ? "" : c.v)}" ${off ? `disabled placeholder="${esc(t(r.kind === "hole" ? "Through" : "One pin"))}"` : ""} aria-invalid="${p && !off ? "true" : "false"}" aria-describedby="${id}" spellcheck="false" />${pt || whole ? "" : `<span class="muted">mm</span>`}<span class="ai-cellmark" data-mark="${off ? "verified" : c.mark}">${off ? "" : t(MARK_LABEL[c.mark])}</span></span><span class="ai-pbad" id="${id}">${p && !off ? esc(this.probText(p)) : ""}</span></label>`;
      }).join("");
      const flag = (k: string, on: boolean | undefined, label: string) => `<label class="ai-fdthru"><input type="checkbox" data-fd-${k}="${i}" ${on ? "checked" : ""} /> ${t(label)}</label>`;
      const thru = r.kind === "hole" ? flag("thru", r.thru, "Through") : r.kind === "boss" || r.kind === "pins" ? flag("under", r.under, "On the bottom") + flag("square", r.square, "Square") : "";
      const own = probs.find(p => p.row === i && !p.key);
      return `<li class="ai-fdrow" data-fd-row="${i}"><div class="ai-fdrh"><strong>${esc(name)}</strong>${thru}<button type="button" class="btn small ai-fdrm" data-fd-rm="${i}" aria-label="${esc(t("Remove {what}", { what: name }))}" title="${esc(t("Remove {what}", { what: name }))}">×</button></div>${cells}${own ? `<p class="ai-pbad" data-v="fdrowbad">${esc(this.probText(own))}</p>` : ""}</li>`;
    }).join("");
    const hasStock = tb.rows.some(r => STOCK.includes(r.kind));
    const add = ADD.filter(k => !STOCK.includes(k) || !hasStock);
    return `<section class="ai-fdtab" aria-label="${esc(t("Feature table"))}">
  ${tb.scaled ? `<p class="ai-fdnote" data-v="fdinch">${t("Inch drawing: sizes were multiplied by 25.4")}</p>` : ""}
  ${tb.left?.length ? `<p class="ai-fdnote" data-v="fdleft">${t(tb.left.includes("fillet") && tb.left.includes("chamfer") ? "Left out a fillet and a chamfer: the drawing gives no size for them" : tb.left.includes("fillet") ? "Left out a fillet: the drawing gives no radius" : "Left out a chamfer: the drawing gives no size")}</p>` : ""}
  ${head ? `<p class="ai-pbad" data-v="fdhead">${esc(t(head.msg))}</p>` : ""}
  ${this.holesHtml(tb)}
  <ol class="ai-fdrows">${rows}</ol>
  <label class="ai-fdadd"><span class="sr-only">${t("Add a feature")}</span><select data-fd="add"><option value="">${t("Add a feature…")}</option>${add.map(k => `<option value="${k}">${t(KIND_LABEL[k])}</option>`).join("")}</select></label>
</section>`;
  }

  /** Find holes button, what it found and the circles the table does not ask for. */
  private holesHtml(tb: DrawingTable) {
    if (!this.file) return "";
    const why = this.finding ? "" : !stockOf(tb) ? "Type the stock size first" : "";
    const btn = `<button type="button" class="btn small" data-fd="holes" ${why || this.finding ? `disabled${why ? ` title="${esc(t(why))}" aria-description="${esc(t(why))}"` : ""}` : ""}>${this.finding ? t("Looking for holes…") : t("Find holes in the drawing")}</button>`;
    const h = this.holes;
    let note = "";
    if (h?.kind === "found") note = h.filled ? t("Hole centres came from the drawing's lines: check the ones marked Inferred")
      : h.checked ? t("The drawing's lines confirm the hole sizes") : h.extra.length ? "" : t("The drawing's lines agree with the table");
    else if (h?.kind === "offscale") note = t("The drawing is not to scale: type the hole centres");
    else if (h?.kind === "none") note = t("No view of the part with holes was found in the drawing's lines");
    else if (h?.kind === "picture") note = t("This drawing is a picture with no lines to read: type the hole centres");
    const extra = h?.extra.length ? `<ul class="ai-fdextra">${h.extra.map((g, i) => {
      const what = t("{n} × Ø{d} mm", { n: g.at.length, d: mm(g.d) });
      return `<li data-fd-x="${i}"><span>${esc(t("Also drawn: {what}", { what }))}</span><button type="button" class="btn small" data-fd-xadd="${i}" aria-label="${esc(t("Add {what} as a hole", { what }))}">${t("Add as hole")}</button></li>`;
    }).join("")}</ul>` : "";
    return `<div class="ai-fdholes"><div class="row">${btn}</div>${why && !h ? `<p class="muted ai-dfmwhy" data-v="fdholeswhy">${esc(t(why))}</p>` : ""}${note ? `<p class="ai-fdnote${h!.kind === "found" && !h!.filled ? " ok" : ""}" role="status" data-v="fdholes" data-kind="${h!.kind}">${esc(note)}</p>` : ""}${extra}</div>`;
  }

  private buildHtml(probs: Problem[]) {
    const first = probs[0];
    const why = this.building ? "" : first ? (first.row === -1 ? t(first.msg) : `${t(rowName(this.table!, first.row).key, rowName(this.table!, first.row).params)}: ${this.probText(first)}`) : this.host.buildWhy() ? t(this.host.buildWhy()) : "";
    return `<div class="row"><button class="btn small primary" data-fd="build" ${why || this.building ? `disabled${why ? ` title="${esc(why)}" aria-description="${esc(why)}"` : ""}` : ""}>${this.building ? t("Building…") : t("Build part")}</button></div>${why ? `<p class="muted ai-dfmwhy" data-v="fdbuildwhy">${esc(why)}</p>` : ""}`;
  }

  private compareHtml(c: Compare) {
    const box = (b: number[]) => b.map(mm).join(" × ");
    const dv = c.volume.want ? (c.volume.got - c.volume.want) / c.volume.want * 100 : 0;
    const names = this.table ? this.table.rows.map((_, i) => rowName(this.table!, i)) : [];
    const views = this.viewsWait ? `<p class="muted" role="status">${t("Taking the views…")}</p>` : this.views ? `<div class="ai-fdviews">${VIEW_NAMES.filter(v => this.views![v]).map(v => `<figure><img data-fd-view="${v}" src="${this.views![v]}" alt="${esc(t(VIEW_LABEL[v]))}" /><figcaption>${t(VIEW_LABEL[v])}</figcaption></figure>`).join("")}</div>` : "";
    return `<section class="ai-fd-cmp" aria-label="${esc(t("Compared with the drawing"))}">
  <h4>${t("Compared with the drawing")}</h4>
  <dl><dt>${t("Size")}</dt><dd data-v="fdbox" class="${c.box.ok ? "ok" : "bad"}">${esc(t(c.box.ok ? "{got} mm, as drawn" : "{got} mm, drawing {want} mm", { got: box(c.box.got), want: box(c.box.want) }))}</dd>
  <dt>${t("Volume")}</dt><dd data-v="fdvol" class="${c.volume.ok ? "ok" : "bad"}">${esc(t(c.volume.ok ? "{got} mm³, as the table gives" : "{got} mm³, table {want} mm³ ({d} %)", { got: mm(c.volume.got), want: mm(c.volume.want), d: (dv > 0 ? "+" : "") + dv.toFixed(1) }))}</dd></dl>
  <ul class="ai-fdcmprows">${c.rows.map(r => `<li data-fd-cmp="${r.row}" class="${r.made ? "ok" : "bad"}">${esc(t(names[r.row]?.key ?? "", names[r.row]?.params))}: ${r.made ? t("made") : t("not made")}</li>`).join("")}</ul>
  ${views}
</section>`;
  }

  /** Clicks inside the section; true when it took the event. */
  click(e: Event): boolean {
    const el = e.target as HTMLElement;
    const pg = el.closest<HTMLElement>("[data-fd-page]");
    if (pg) { this.page = +pg.dataset.fdPage!; this.holes = null; this.host.redraw(); return true; }
    const rm = el.closest<HTMLElement>("[data-fd-rm]");
    if (rm && this.table) {
      const i = +rm.dataset.fdRm!;
      this.table.rows.splice(i, 1);
      this.host.redraw();
      // Focus goes to the next row's remove button, else Add a feature.
      (document.querySelector<HTMLElement>(`[data-fd-rm="${Math.min(i, this.table.rows.length - 1)}"]`) ?? document.querySelector<HTMLElement>('[data-fd="add"]'))?.focus();
      return true;
    }
    const xa = el.closest<HTMLElement>("[data-fd-xadd]");
    if (xa && this.table && this.holes) {
      const i = +xa.dataset.fdXadd!, g = this.holes.extra[i];
      if (!g) return true;
      this.table.rows.push(holeRow(g));
      this.holes.extra.splice(i, 1);
      this.cmp = null; this.views = null;
      const row = this.table.rows.length - 1;
      this.host.redraw();
      document.querySelector<HTMLElement>(`[data-fd-v="${row}:d"]`)?.focus();
      return true;
    }
    const b = el.closest<HTMLElement>("[data-fd]");
    if (!b || b.tagName === "SELECT" || b.tagName === "INPUT" || b.dataset.fd === "drop") return !!el.closest(".ai-fromdrw") && !el.closest("summary");
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.fd;
    if (a === "file") document.querySelector<HTMLInputElement>('[data-fd="input"]')?.click();
    else if (a === "read") void this.read();
    else if (a === "stop") this.reading?.abort();
    else if (a === "hand") { this.table = { units: "mm", scaled: false, projection: "", rows: [newRow("block")] }; this.err = ""; this.host.redraw(); document.querySelector<HTMLElement>('[data-fd-v="0:L"]')?.focus(); }
    else if (a === "build") void this.build();
    else if (a === "holes") void this.findHoles(true);
    return true;
  }

  change(e: Event): boolean {
    const el = e.target as HTMLInputElement;
    if (el.dataset.fd === "input") { const f = el.files?.[0]; el.value = ""; if (f) void this.openFile(f); return true; }
    if (el.dataset.fd === "add" && this.table) {
      const k = el.value as RowKind;
      if (!k) return true;
      const row = newRow(k);
      if (STOCK.includes(k)) this.table.rows.unshift(row); else this.table.rows.push(row);
      const i = STOCK.includes(k) ? 0 : this.table.rows.length - 1;
      this.host.redraw();
      document.querySelector<HTMLElement>(`[data-fd-v="${i}:${KEYS[k][0]}"]`)?.focus();
      return true;
    }
    const flag = el.dataset.fdThru ?? el.dataset.fdUnder ?? el.dataset.fdSquare;
    if (flag != null && this.table) {
      const r = this.table.rows[+flag];
      if (r) {
        if (el.dataset.fdThru != null) r.thru = el.checked;
        else if (el.dataset.fdUnder != null) r.under = el.checked;
        else r.square = el.checked;
        this.cmp = null; this.views = null;
      }
      this.host.redraw();
      document.querySelector<HTMLElement>(`[data-fd-${el.dataset.fdThru != null ? "thru" : el.dataset.fdUnder != null ? "under" : "square"}="${flag}"]`)?.focus();
      return true;
    }
    const v = el.dataset.fdV;
    if (v != null && this.table) {
      const [i, k] = v.split(":"), c = this.table.rows[+i]?.cells[k];
      if (!c) return true;
      const text = el.value.trim();
      if (text === c.v) return true;
      c.v = text;
      c.mark = text ? "typed" : "missing";
      // Positions typed for a terminal block give its length; a first pin placed on the old length is placed again.
      // A grid's size typed (pitch, count, pin size) places its inferred first pin again too, so the grid stays on the part.
      const row = this.table.rows[+i];
      const grid = row.kind === "pins" && k !== "first" && k !== "len";
      const longer = lengthFromPins(this.table.rows);
      if (longer || grid) {
        for (const r of this.table.rows) {
          if (r.kind === "pins" && r.cells.first.mark === "inferred" && (longer || r === row)) r.cells.first = { v: "", mark: "missing" };
        }
        centreBosses(this.table.rows);
      }
      this.cmp = null; this.views = null;
      this.host.redraw();
      return true;
    }
    return !!el.closest(".ai-fromdrw");
  }

  /** A file dropped on the section. */
  drop(e: DragEvent): boolean {
    if (!(e.target as HTMLElement).closest?.(".ai-fromdrw")) return false;
    e.preventDefault();
    if (e.type === "drop") { const f = e.dataTransfer?.files?.[0]; if (f) void this.openFile(f); }
    return true;
  }

  async openFile(f: File) {
    this.loading = true; this.err = ""; this.host.redraw();
    try {
      this.file = await readDrawingFile(f);
      this.page = 0;
      // A new drawing starts with an empty table: the old one described another part.
      this.table = null; this.cmp = null; this.views = null; this.holes = null;
    } catch (e) { this.err = (e as Error).message; }
    this.loading = false;
    this.host.redraw();
    document.querySelector<HTMLElement>(this.file && !this.err ? '[data-fd="read"]:not([disabled]), [data-fd="hand"]' : '[data-fd="file"]')?.focus();
  }

  private async read() {
    const f = this.file;
    if (!f || this.reading) return;
    const ac = new AbortController();
    this.reading = ac; this.err = ""; this.host.redraw();
    document.querySelector<HTMLElement>('[data-fd="stop"]')?.focus();
    try {
      const pic = await f.pages[this.page].picture();
      const answer = await this.host.read(pic, readMessage(f.name, f.dxf), ac.signal);
      this.table = parseTable(answer);
      this.cmp = null; this.views = null; this.holes = null;
      await this.findHoles(false);
    } catch (e) {
      const m = (e as Error).message;
      this.err = ac.signal.aborted || (e as Error).name === "AbortError" ? "Stopped: the table is as it was" : m;
    }
    this.reading = null;
    this.host.redraw();
    const first = this.table ? tableProblems(this.table)[0] : undefined;
    document.querySelector<HTMLElement>(first && first.key ? `[data-fd-v="${first.row}:${first.key}"]` : '[data-fd="build"]:not([disabled]), [data-fd="read"]')?.focus();
  }

  /** Hole centres the table lacks, from the page's lines. `asked` = the button: then a page with no lines says so too. */
  private async findHoles(asked: boolean) {
    const f = this.file, tb = this.table;
    const stock = tb && stockOf(tb);
    if (!f || !tb || !stock || this.finding) return;
    const page = f.pages[this.page];
    this.finding = true;
    if (asked) this.host.redraw();
    try {
      const v = page.vector ? await page.vector() : null;
      if (!v) { this.holes = { kind: "picture", filled: 0, checked: 0, extra: [] }; return; }
      const found = findHoles(v, stock);
      if (!found) { this.holes = { kind: "none", filled: 0, checked: 0, extra: [] }; return; }
      // The table may have changed while the page was read: fill the one shown now.
      const now = this.table;
      if (!now) return;
      const r = fillHoles(now, found);
      if (r.offScale) { this.holes = { kind: "offscale", filled: 0, checked: 0, extra: [] }; return; }
      this.table = r.table;
      if (r.rows.length || r.checked.length) { this.cmp = null; this.views = null; }
      this.holes = { kind: "found", filled: r.rows.length, checked: r.checked.length, extra: r.extra };
    } catch { this.holes = { kind: "none", filled: 0, checked: 0, extra: [] }; }
    finally {
      this.finding = false;
      if (asked) { this.host.redraw(); document.querySelector<HTMLElement>('[data-fd="holes"]')?.focus(); }
    }
  }

  private async build() {
    const tb = this.table;
    if (!tb || this.building || tableProblems(tb).length) return;
    this.building = true; this.cmp = null; this.views = null; this.host.redraw();
    let got: BuiltFacts | null = null;
    try { got = await this.host.build(tb, this.file?.name ?? ""); } finally { this.building = false; }
    if (got) {
      this.cmp = compare(tb, got);
      this.viewsWait = true;
      this.host.redraw();
      this.views = await this.host.views().catch(() => null);
      this.viewsWait = false;
    }
    this.host.redraw();
  }

  /** The instruction that goes with the drawing. */
  static readonly prompt = READ_PROMPT;
}
