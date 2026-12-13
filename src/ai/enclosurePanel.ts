// The Assistant page's "Board in enclosure" section (docs/FRS-ai.md AI6, FR-AI-042): pick the board and the
// enclosure, a clearance limit, Run check; then the room left, parts too near or entering the enclosure, and what
// stands under each mounting hole, each with Locate. Works without a key; only "Add standoffs" asks the assistant.
import * as THREE from "three";
import { t } from "../i18n";
import { checkEnclosure, guessRoles, type EncComp, type EncResult, type HoleCheck, type V3 } from "./enclosure";

export interface EncFacts { comps: EncComp[]; token: string; why: string }
export interface EncHost {
  /** The shown assembly's components (null = no assembly open). */
  facts(): EncFacts | null;
  /** Why nothing can be checked while no assembly is open ("" = one is). */
  noAsm(): string;
  /** Picks these components and marks the points (a gap: two points joined by a line), or clears the marks. */
  locate(ids: string[], pts: V3[] | null): void;
  /** Why "Add standoffs with Assistant" cannot be used ("" = it can). */
  standoffWhy(): string;
  /** Opens the enclosure part and puts the request in the composer. */
  standoffs(comp: string, text: string): void;
}

const STORE = "mc:aiEnc";
const LIMIT_MAX = 100;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const mm = (v: number) => `${v.toFixed(v < 10 ? 2 : 1)} mm`;
const STATUS: Record<HoleCheck["status"], string> = {
  seated: "Standoff touches the board", short: "Standoff stops short", needs: "Needs a standoff", none: "Nothing under it",
};

interface Saved { open: boolean; limit: number }
function load(): Saved {
  const d: Saved = { open: false, limit: 1 };
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "{}") as Partial<Saved>;
    return { ...d, ...s, limit: typeof s.limit === "number" && s.limit > 0 && s.limit <= LIMIT_MAX ? s.limit : 1 };
  } catch { return d; }
}

export class EnclosureSection {
  private s = load();
  /** Roles picked by hand ("" = guessed). */
  private board = "";
  private enc = "";
  private bad: { text: string; msg: string } | null = null;
  private res: EncResult | null = null;
  private problem = "";
  private token: string | null = null;
  /** The components and roles of the last check, for Locate and the stale note. */
  private ran: { comps: EncComp[]; board: string; enc: string } | null = null;
  private sel = "";

  constructor(private host: EncHost) {}

  private save() { try { localStorage.setItem(STORE, JSON.stringify(this.s)); } catch { /* full */ } }
  private why() { const f = this.host.facts(); return f ? f.why : this.host.noAsm(); }
  private stale() { return !!(this.res || this.problem) && this.host.facts()?.token !== this.token; }
  /** What the section says that a rebuild can change: redraw it when this differs. */
  sig() {
    const f = this.host.facts();
    return `${this.stale()}|${this.why()}|${this.host.standoffWhy()}|${f ? f.comps.map(c => c.id + ":" + c.name).join(",") : "-"}`;
  }
  state() {
    return { open: this.s.open, limit: this.s.limit, roles: this.roles(), result: this.res, problem: this.problem, stale: this.stale() };
  }

  /** The roles shown: picked by hand when that component is still there, else guessed. */
  private roles() {
    const f = this.host.facts();
    if (!f) return { board: "", enc: "" };
    const has = (id: string) => f.comps.some(c => c.id === id);
    const g = guessRoles(f.comps);
    return { board: has(this.board) ? this.board : g.board, enc: has(this.enc) ? this.enc : g.enclosure[0] ?? "" };
  }

  html(): string {
    const f = this.host.facts(), why = this.why(), r = this.roles();
    const opts = (cur: string, other: string) => `<option value=""${cur ? "" : " selected"}>${t("Choose a component")}</option>` +
      (f?.comps ?? []).filter(c => c.id !== other).map(c => `<option value="${esc(c.id)}"${c.id === cur ? " selected" : ""} translate="no">${esc(c.name)}</option>`).join("");
    const b = this.bad;
    const count = this.res && !this.stale() ? ` <span class="ai-dfmn muted" data-v="enccount">${esc(this.res.findings.length ? t("{n} found", { n: this.res.findings.length }) : t("None found"))}</span>` : "";
    const fields = f ? `<label class="ai-dfmlim"><span>${t("Board")}</span><select data-enc="board">${opts(r.board, r.enc)}</select></label>
  <label class="ai-dfmlim"><span>${t("Enclosure")}</span><select data-enc="enc">${opts(r.enc, r.board)}</select></label>
  <label class="ai-dfmlim"><span>${t("Smallest clearance")}</span><span class="ai-dfmin"><input type="text" inputmode="decimal" data-enc="limit" value="${esc(b ? b.text : String(this.s.limit))}" aria-invalid="${b ? "true" : "false"}" aria-describedby="ai-encbad" spellcheck="false" /><span class="muted">mm</span></span><span class="ai-pbad" id="ai-encbad" data-v="encbad">${b ? esc(b.msg) : ""}</span></label>` : "";
    return `<details class="ai-enc"${this.s.open ? " open" : ""}><summary>${t("Board in enclosure")}${count}</summary>
<div class="ai-dfmbody">
  <p class="muted ai-dfmhelp">${t("Checks a board and its parts against the enclosure in the open assembly, no key needed")}</p>
  ${fields}
  <div class="row"><button class="btn small primary" data-enc="run" ${why ? `disabled title="${esc(t(why))}" aria-description="${esc(t(why))}"` : ""}>${this.res ? t("Check again") : t("Run check")}</button>${why ? `<span class="muted ai-dfmwhy" data-v="encwhy">${esc(t(why))}</span>` : ""}</div>
  ${this.resultsHtml()}
</div></details>`;
  }

  private resultsHtml() {
    if (!this.res && !this.problem) return "";
    const stale = this.stale() ? `<p class="ai-dfmstale" role="status" data-v="encstale">${t("The assembly changed since this check")} <button class="btn small" data-enc="run">${t("Check again")}</button></p>` : "";
    if (this.problem) return `${stale}<p class="ai-pbad" role="alert" data-v="encprob">${esc(this.problem)}</p>`;
    const r = this.res!, rows: string[] = [];
    const row = (k: string, label: string, value: string, loc = "") => rows.push(`<dt>${t(label)}</dt><dd data-v="${k}">${value}${loc ? ` <button class="btn small" data-enc="loc" data-enc-k="${k}" aria-label="${esc(t("Locate: {what}", { what: t(label) }))}">${t("Locate")}</button>` : ""}</dd>`);
    row("encthick", "Board thickness", esc(mm(r.plate.t)));
    row("encnear", "Smallest gap", r.nearest ? `<span translate="no">${esc(r.nearest.name)}</span> ${esc(mm(r.nearest.d))}` : esc(t("Nothing near the enclosure")), r.nearest ? "1" : "");
    row("encedge", "Board edge to the walls", r.edge ? esc(mm(r.edge.d)) : esc(t("No wall beside the board")), r.edge ? "1" : "");
    row("enctall", "Tallest part", r.tallest ? `<span translate="no">${esc(r.tallest.name)}</span> ${esc(mm(r.tallest.h))}` : esc(t("No parts on the board")), r.tallest ? "1" : "");
    if (r.tallest) row("encroom", "Room above it", r.tallest.room === null ? esc(t("Open: no wall above")) : esc(mm(r.tallest.room)));
    row("encfloor", "Board to the floor", r.floor === null ? esc(t("No floor under the board")) : esc(mm(r.floor)));
    const levels = (["critical", "warning"] as const).map(lv => {
      const items = r.findings.map((x, i) => ({ x, i })).filter(o => o.x.level === lv);
      if (!items.length) return "";
      return `<h4 class="ai-dfmh ai-${lv}">${t(lv === "critical" ? "Critical" : "Warning")} <span class="muted">${items.length}</span></h4><ul class="ai-dfmlist">${items.map(({ x, i }) => {
        const text = x.kind === "clash" ? t("{name} enters the enclosure", { name: x.name }) : x.kind === "edge" ? t("Board edge is {d} from a wall", { d: mm(x.d!) }) : t("{name} is {d} from the enclosure", { name: x.name, d: mm(x.d!) });
        return `<li class="ai-dfmf ai-${x.level}${this.sel === `f${i}` ? " sel" : ""}" data-enc-f="${i}"><span class="ai-dfmt" data-v="enctext">${esc(text)}</span><span class="ai-dfmact"><button class="btn small" data-enc="loc" aria-label="${esc(t("Locate: {what}", { what: text }))}">${t("Locate")}</button></span></li>`;
      }).join("")}</ul>`;
    }).join("");
    const none = r.findings.length ? "" : `<p class="ai-dfmok" role="status" data-v="encnone">${esc(t("No clashes, and every gap is at least {d}", { d: mm(this.s.limit) }))}</p>`;
    const holes = r.holes.length ? `<h4 class="ai-dfmh">${t("Mounting holes")} <span class="muted">${r.holes.length}</span></h4>
<table class="ai-enchole"><thead><tr><th scope="col">${t("Hole")}</th><th scope="col">${t("Screw")}</th><th scope="col">${t("Under it")}</th><th scope="col"><span class="sr-only">${t("Locate")}</span></th></tr></thead><tbody>${r.holes.map((h, i) => `<tr data-enc-h="${i}" class="${this.sel === `h${i}` ? "sel" : ""}"><td>Ø${h.d.toFixed(1)}</td><td translate="no">${esc(h.screw || "–")}</td><td data-v="enchst" class="ai-hst-${h.status}">${esc(t(STATUS[h.status]))}${h.h !== null && h.status !== "seated" ? `, ${esc(mm(h.h))}` : ""}</td><td><button class="btn small" data-enc="loc" aria-label="${esc(t("Locate hole {n}", { n: i + 1 }))}">${t("Locate")}</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted" data-v="encnoholes">${t("No mounting holes found in the board")}</p>`;
    const need = r.holes.filter(h => h.h !== null && h.status !== "seated");
    const sw = this.host.standoffWhy();
    const add = need.length ? `<div class="row"><button class="btn small" data-enc="standoffs" ${sw ? `disabled title="${esc(t(sw))}" aria-description="${esc(t(sw))}"` : ""}>${t("Add standoffs with Assistant")}</button>${sw ? `<span class="muted ai-dfmwhy" data-v="encsowhy">${esc(t(sw))}</span>` : ""}</div>` : "";
    return `${stale}<div class="ai-dfmres" role="region" aria-label="${esc(t("Board in enclosure"))}"><dl class="ai-encsum">${rows.join("")}</dl>${levels}${none}${holes}${add}</div>`;
  }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-enc]");
    if (!b || b.tagName === "SELECT" || b.tagName === "INPUT") return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.enc;
    if (a === "run") this.run();
    else if (a === "loc") this.locate(b);
    else if (a === "standoffs") this.standoffs();
    return true;
  }

  private locate(b: HTMLElement) {
    const r = this.res, ran = this.ran;
    if (!r || !ran) return;
    const li = b.closest<HTMLElement>("[data-enc-f]"), tr = b.closest<HTMLElement>("[data-enc-h]"), k = b.dataset.encK;
    if (li) {
      const f = r.findings[+li.dataset.encF!];
      if (!f) return;
      this.sel = `f${li.dataset.encF}`;
      this.host.locate([f.comp], f.pts ?? null);
    } else if (tr) {
      const h = r.holes[+tr.dataset.encH!];
      if (!h) return;
      this.sel = `h${tr.dataset.encH}`;
      const under: V3 = [...h.at];
      if (h.h !== null) under[r.plate.axis] -= r.plate.down * h.h;
      this.host.locate([ran.board], h.h !== null ? [h.at, under] : [h.at]);
    } else if (k === "encnear" && r.nearest) {
      this.sel = k;
      const c = ran.comps.find(x => x.name === r.nearest!.name);
      this.host.locate(c ? [c.id] : [], r.nearest.pts);
    } else if (k === "encedge" && r.edge) { this.sel = k; this.host.locate([ran.board], r.edge.pts); }
    else if (k === "enctall" && r.tallest) {
      this.sel = k;
      const c = ran.comps.find(x => x.name === r.tallest!.name), top: V3 = [...r.tallest.at];
      if (r.tallest.room !== null) top[r.plate.axis] += r.plate.down * r.tallest.room;
      this.host.locate(c ? [c.id] : [], r.tallest.room !== null ? [r.tallest.at, top] : [r.tallest.at]);
    }
    document.querySelectorAll(".ai-enc .sel").forEach(x => x.classList.remove("sel"));
    (li ?? tr)?.classList.add("sel");
  }

  /** The request for standoff bosses at the holes that need one, in the enclosure part's own coordinates. */
  standoffText(): string {
    const r = this.res, ran = this.ran;
    const enc = ran?.comps.find(c => c.id === ran.enc);
    if (!r || !enc?.meshes.length) return "";
    const inv = enc.meshes[0].m.clone().invert(), rot = new THREE.Matrix3().setFromMatrix4(inv);
    const need = r.holes.filter(h => h.h !== null && h.status !== "seated");
    if (!need.length) return "";
    const down = new THREE.Vector3(); down.setComponent(r.plate.axis, -r.plate.down);
    const up = down.clone().negate().applyMatrix3(rot).normalize();
    const f = (v: number) => (Math.abs(v) < 5e-4 ? 0 : +v.toFixed(2));
    const pts = need.map(h => {
      const floor = new THREE.Vector3(...h.at).addScaledVector(down, h.h!).applyMatrix4(inv);
      return `(${f(floor.x)}, ${f(floor.y)}, ${f(floor.z)}) ${f(h.h!)} mm`;
    }).join("; ");
    const screw = need[0].screw || "M3", dn = Number(screw.slice(1)) || 3;
    return t("Add standoff bosses for {screw} screws, {od} mm across with a {pilot} mm pilot hole, each standing from the floor point along ({ux}, {uy}, {uz}) up to the board, by its height: {pts}", {
      screw, od: f(Math.ceil(2.2 * dn * 2) / 2), pilot: f(Math.round(0.84 * dn * 10) / 10), ux: f(up.x), uy: f(up.y), uz: f(up.z), pts,
    });
  }

  private standoffs() {
    const text = this.standoffText();
    if (text && this.ran) this.host.standoffs(this.ran.enc, text);
  }

  change(e: Event): boolean {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const a = el.dataset.enc;
    if (a === "board") { this.board = el.value; this.redraw("board"); return true; }
    if (a === "enc") { this.enc = el.value; this.redraw("enc"); return true; }
    if (a !== "limit") return false;
    const text = el.value.trim().replace(",", "."), v = Number(text);
    const msg = !text ? t("Type a value") : !Number.isFinite(v) || v <= 0 ? t("Type a number above 0") : v > LIMIT_MAX ? t("At most {n}", { n: LIMIT_MAX }) : "";
    this.bad = msg ? { text: el.value, msg } : null;
    if (!msg) { this.s.limit = v; this.save(); }
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    const m = document.getElementById("ai-encbad");
    if (m) m.textContent = msg;
    return true;
  }

  toggle(open: boolean) { this.s.open = open; this.save(); }

  onRedraw: (focus: string) => void = () => {};
  private redraw(focus: string) { this.onRedraw(focus); }

  run() {
    const f = this.host.facts();
    if (!f || f.why) return;
    if (this.bad) { document.querySelector<HTMLElement>('[data-enc="limit"]')?.focus(); return; }
    const r = this.roles();
    const out = checkEnclosure(f.comps, { board: r.board, enclosure: r.enc ? [r.enc] : [] }, this.s.limit);
    this.token = f.token;
    this.sel = "";
    this.host.locate([], null);
    if ("problem" in out) { this.res = null; this.problem = t(out.problem, out.params); this.ran = null; }
    else { this.res = out; this.problem = ""; this.ran = { comps: f.comps, board: r.board, enc: r.enc }; }
    this.redraw("run");
  }
}
