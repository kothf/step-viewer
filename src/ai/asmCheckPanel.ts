// The Assistant page's "Check my assembly" section (docs/FRS-ai.md AI10, FR-AI-080..082): how far the open assembly
// is defined, then what is wrong or worth a look (nothing fixed, mates that fail or lost a face, mates twice or
// between fixed parts, copies in the same place, parts nothing holds), worst first, each with Show and its fix.
// Check for clashes asks the kernel for overlapping parts on demand. No key needed.
import { t } from "../i18n";
import { toast } from "../ui";
import { checkAssembly, clashPairs, summary, type AsmCheckFacts, type AsmFinding, type Clash } from "./asmCheck";

export type CheckFix = "fix" | "suppress" | "delmate" | "delcomp" | "editmate" | "mate";
export interface AsmCheckHost {
  /** The open assembly (null = none), with a token that changes when it changes and why it cannot be checked now. */
  facts(): (AsmCheckFacts & { token: string; why: string }) | null;
  /** Why nothing can be checked while no assembly is open. */
  noAsm(): string;
  /** Picks these components and turns the view to them; a point (a clash's middle) is marked too. */
  show(ids: string[], at: [number, number, number] | null): void;
  /** Carries out a fix as one undo step. */
  run(fix: CheckFix, id: string): void;
  undo(): void;
  /** Every overlapping pair, by top-level component, with the names of the ids. */
  clashes(): Promise<{ pairs: { a: string; b: string; volume: number; position: number[] }[]; names: Record<string, string> } | null>;
}

const STORE = "mc:aiAsmCheck";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const TEXT: Record<AsmFinding["kind"], string> = {
  nofix: "Nothing is fixed",
  bad: "{name} cannot be met",
  missing: "{name} lost a face it used",
  dup: "{name} repeats {other}",
  fixedpair: "{name} joins two fixed components",
  stacked: "{name} sits exactly on {other}",
  nomates: "{name} has no mates and is not fixed",
  free: "{name} can still move {n} way|{name} can still move {n} ways",
};
const WHY: Record<AsmFinding["kind"], string> = {
  nofix: "The whole assembly can move. Fix one component, and the others are placed against it",
  bad: "It fights other mates, so the parts are not where the mates say",
  missing: "A part changed and the face this mate was on is gone",
  dup: "Two mates on the same faces add nothing and can fight each other",
  fixedpair: "Both parts are fixed, so this mate does nothing or fights them",
  stacked: "Two copies in one place look like one part and count twice in the bill of materials",
  nomates: "It can move every way. Mate it to another part or fix it",
  free: "Add mates to hold it, or leave it free if it should move",
};

const volText = (v: number) => `${v >= 100 ? Math.round(v).toLocaleString("en-US") : v.toPrecision(3)} mm³`;

export class AsmCheckSection {
  private open = (() => { try { return localStorage.getItem(STORE) === "1"; } catch { return false; } })();
  /** The last clash check: pairs, the names it showed, and the token it was made for. */
  private clash: { list: Clash[]; names: Record<string, string>; token: string } | null = null;
  private clashing = false;
  private clashErr = "";
  /** What the last fix did, made in the language shown when drawn. */
  private done: (() => string) | null = null;
  private sel = "";
  private memo: { token: string; key: string; list: AsmFinding[] } | null = null;

  constructor(private host: AsmCheckHost) {}

  toggle(open: boolean) { this.open = open; try { localStorage.setItem(STORE, open ? "1" : "0"); } catch { /* full */ } }
  onRedraw: (focus: string) => void = () => {};

  private why() { const f = this.host.facts(); return f ? f.why : this.host.noAsm(); }
  private findings(f: AsmCheckFacts & { token: string }) {
    const key = t("Mate");
    if (this.memo?.token !== f.token || this.memo.key !== key) this.memo = { token: f.token, key, list: checkAssembly(f) };
    return this.memo.list;
  }
  private clashStale() { const f = this.host.facts(); return !!this.clash && f?.token !== this.clash.token; }

  sig() {
    const f = this.host.facts();
    return `${this.why()}|${f?.token ?? "-"}|${this.clashStale()}|${this.clashing}|${this.done?.() ?? ""}`;
  }

  state() {
    const f = this.host.facts();
    return {
      open: this.open,
      summary: f ? summary(f) : null,
      findings: f && !f.why ? this.findings(f) : [],
      clashes: this.clash?.list ?? null,
      clashStale: this.clashStale(),
      clashing: this.clashing,
      done: this.done?.() ?? "",
    };
  }

  private nameOf(f: AsmCheckFacts, id: string) {
    return f.comps.find(c => c.id === id)?.name ?? this.clash?.names[id] ?? id;
  }

  html(): string {
    const f = this.host.facts(), why = this.why();
    const list = f && !f.why ? this.findings(f) : null;
    const badge = list ? ` <span class="ai-xn muted" data-v="account">${esc(list.length ? t("{n} to check", { n: list.length }) : t("Fine"))}</span>` : "";
    return `<details class="ai-asmchk"${this.open ? " open" : ""}><summary>${t("Check my assembly")}${badge}</summary>
<div class="ai-xbody">
  <p class="muted ai-dfmhelp">${t("Fixed parts, mates that fail and parts that can still move. No key needed")}</p>
  ${!f || why ? `<p class="muted" data-v="acwhy">${esc(t(why || "Open an assembly to check it"))}</p>` : this.body(f, list!)}
</div></details>`;
  }

  private body(f: AsmCheckFacts & { token: string }, list: AsmFinding[]) {
    const s = summary(f);
    const counts = t("{c} components, {m} mates", { c: s.comps, m: s.mates });
    const state = s.state === "Under defined" ? t("Under defined: {n} way to move|Under defined: {n} ways to move", { n: s.free }) : t(s.state);
    const cls = s.state === "Fully defined" ? "ai-acok" : s.state === "Over defined" ? "ai-critical" : "ai-warning";
    let out = `<p class="ai-acsum" data-v="acsum"><b class="${cls}" data-v="acstate">${esc(state)}</b> <span class="muted">${esc(counts)}</span></p>`;
    const dt = this.done?.();
    if (dt) out += `<p class="ai-dfmok" role="status" data-v="acdone">${esc(dt)}</p>`;
    if (!s.comps) return out + `<p class="muted" data-v="acempty">${t("The assembly has no components yet")}</p>`;
    for (const lv of ["critical", "warning"] as const) {
      const items = list.map((x, i) => ({ x, i })).filter(o => o.x.level === lv);
      if (!items.length) continue;
      out += `<h4 class="ai-dfmh ai-${lv}">${t(lv === "critical" ? "Critical" : "Warning")} <span class="muted">${items.length}</span></h4><ul class="ai-dfmlist" role="list">${items.map(({ x, i }) => this.line(x, i)).join("")}</ul>`;
    }
    if (!list.length) out += `<p class="ai-dfmok" role="status" data-v="acnone">${t("Nothing found: something is fixed and every mate is met")}</p>`;
    return out + this.clashHtml(f);
  }

  private line(x: AsmFinding, i: number) {
    const text = t(TEXT[x.kind], { name: x.name, other: x.other ?? "", n: x.n ?? 0 });
    const btn = (a: string, label: string) => `<button class="btn small" data-ac2="${a}" aria-label="${esc(`${t(label)}: ${text}`)}">${t(label)}</button>`;
    const acts: string[] = [];
    if (x.kind === "nofix") acts.push(btn("fix", "Fix it"));
    if (x.kind === "bad") acts.push(btn("editmate", "Edit"), btn("suppress", "Suppress"));
    if (x.kind === "missing") acts.push(btn("editmate", "Edit"), btn("delmate", "Delete"));
    if (x.kind === "dup") acts.push(btn("delmate", "Delete"));
    if (x.kind === "fixedpair") acts.push(btn("suppress", "Suppress"), btn("delmate", "Delete"));
    if (x.kind === "stacked") acts.push(btn("delcomp", "Delete copy"));
    if (x.kind === "nomates") acts.push(btn("mate", "Mate"), btn("fix", "Fix it"));
    if (x.kind === "free") acts.push(btn("mate", "Mate"));
    acts.push(btn("show", "Show"));
    return `<li class="ai-dfmf ai-${x.level}${this.sel === `f${i}` ? " sel" : ""}" data-ac2-f="${i}"><span class="ai-dfmt" data-v="actext">${esc(text)}</span>
  <span class="muted ai-xhint" data-v="acwhyl">${esc(t(WHY[x.kind]))}</span><span class="ai-dfmact">${acts.join("")}</span></li>`;
  }

  private clashHtml(f: AsmCheckFacts & { token: string }) {
    const c = this.clash, stale = this.clashStale();
    let out = `<h4 class="ai-dfmh">${t("Clashes")}</h4><div class="row"><button class="btn small" data-ac2="clash"${this.clashing ? " disabled" : ""}>${t(c ? "Check again" : "Check for clashes")}</button>${this.clashing ? `<span class="muted" role="status" data-v="acclashing">${t("Looking for parts that overlap…")}</span>` : ""}</div>`;
    if (this.clashErr) out += `<p class="ai-pbad" role="alert" data-v="acclasherr">${esc(this.clashErr)}</p>`;
    if (!c) return out + `<p class="muted ai-xhint" data-v="acclashhelp">${t("Looks for parts that overlap. Touching faces do not count")}</p>`;
    if (stale) out += `<p class="ai-dfmstale" role="status" data-v="acclashstale">${t("The assembly changed since this check")}</p>`;
    if (!c.list.length) return out + `<p class="ai-dfmok" role="status" data-v="acclashnone">${t("No parts overlap")}</p>`;
    return out + `<ul class="ai-dfmlist" role="list">${c.list.map((x, i) => {
      const text = t("{a} and {b} overlap by {v}", { a: this.nameOf(f, x.a), b: this.nameOf(f, x.b), v: volText(x.volume) });
      return `<li class="ai-dfmf ai-critical${this.sel === `c${i}` ? " sel" : ""}" data-ac2-c="${i}"><span class="ai-dfmt" data-v="acclash">${esc(text)}</span><span class="ai-dfmact"><button class="btn small" data-ac2="cshow" aria-label="${esc(`${t("Show")}: ${text}`)}">${t("Show")}</button></span></li>`;
    }).join("")}</ul>`;
  }

  click(e: Event): boolean {
    const b = (e.target as HTMLElement).closest<HTMLElement>("[data-ac2]");
    if (!b) return false;
    if ((b as HTMLButtonElement).disabled) return true;
    const a = b.dataset.ac2!, f = this.host.facts();
    if (a === "clash") { void this.checkClashes(); return true; }
    if (!f) return true;
    if (a === "cshow") {
      const li = b.closest<HTMLElement>("[data-ac2-c]"), x = this.clash?.list[+li!.dataset.ac2C!];
      if (!x) return true;
      this.mark(`c${li!.dataset.ac2C}`, li!);
      this.host.show([x.a, x.b], x.at);
      return true;
    }
    const li = b.closest<HTMLElement>("[data-ac2-f]"), x = li ? this.findings(f)[+li.dataset.ac2F!] : null;
    if (!x || f.why) return true;
    if (a === "show") { this.mark(`f${li!.dataset.ac2F}`, li!); this.host.show(x.comps, null); return true; }
    const id = a === "fix" || a === "delcomp" || a === "mate" ? x.comp! : x.mate!;
    this.sel = "";
    if (a === "editmate" || a === "mate") { this.host.run(a, id); return true; }
    this.host.run(a as CheckFix, id);
    const name = x.name;
    const msg = a === "fix" ? () => t("Fixed {name}", { name }) : a === "suppress" ? () => t("Suppressed {name}", { name }) : () => t("Deleted {name}", { name });
    this.done = msg;
    if (a === "delmate" || a === "delcomp") toast(msg(), "info", { label: t("Undo"), run: () => { this.done = null; this.host.undo(); } });
    this.onRedraw("");
    return true;
  }

  private mark(key: string, li: HTMLElement) {
    this.sel = key;
    li.closest(".ai-asmchk")?.querySelectorAll(".sel").forEach(x => x.classList.remove("sel"));
    li.classList.add("sel");
  }

  private async checkClashes() {
    const f = this.host.facts();
    if (!f || f.why || this.clashing) return;
    this.clashing = true;
    this.clashErr = "";
    this.onRedraw("clash");
    try {
      const r = await this.host.clashes();
      if (r) this.clash = { list: clashPairs(r.pairs, id => id, Object.keys(r.names)), names: r.names, token: f.token };
    } catch (e) {
      this.clashErr = t("The clash check failed: {msg}", { msg: e instanceof Error ? e.message : String(e) });
    } finally {
      this.clashing = false;
      this.sel = "";
      this.onRedraw("clash");
    }
  }
}
