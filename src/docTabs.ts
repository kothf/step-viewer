// Document tabs (FRS 7, FR-DOC-003, FR-UI-120): every open part, assembly, drawing and model file gets a tab
// at the bottom of the window, as in other CAD apps. Only one document is live at a time; the others are parked
// with their undo history (`park`) and come back on a click (`resume`). A drawing is shown over the 3D view,
// so while a drawing tab is active the 3D document under it stays live (`under`).
import { t } from "./i18n";
import type { DocLink } from "./docLinks";
import { confirmModal } from "./ui";

export type DocKind = "part" | "asm" | "drawing" | "model";

export interface DocTab {
  id: string;
  kind: DocKind;
  label: string;
  /** What `park` returned while the tab is not shown; null while it is live. */
  state: unknown;
  /** The camera of a parked 3D document (FR-DOC-003), put back when it is shown again. */
  view?: unknown;
  /** The assemblies this document was opened from, the last used one last (src/linkedTabs.ts). */
  links?: DocLink[];
}

export interface DocsHost {
  /** Keeps the live document of this kind and closes it; null when there is nothing to keep. */
  park(kind: DocKind): unknown;
  /** The 3D view's camera, kept with a parked 3D document. */
  view?(): unknown;
  /** Shows a parked document again. */
  resume(tab: DocTab): Promise<void> | void;
  /** Closes the live document of this kind for good. */
  close(kind: DocKind): void;
  /** The live document's label (file name, • when changed), or null to keep the tab's own. */
  label(kind: DocKind): string | null;
  /** Unsaved changes in a tab (live or parked). */
  dirty(tab: DocTab): boolean;
  /** A tab closed without saving (drop its recovery copy). */
  forget?(tab: DocTab): void;
  /** Asked before a tab closes (a vault check-in reminder); false keeps it open. */
  beforeClose?(tab: DocTab, unsaved: boolean): Promise<boolean>;
  /** The assembly the tab was opened from keeps its edits, so closing it asks nothing. */
  handOver?(tab: DocTab): boolean;
  /** The tab to show after this one closes; null = its neighbour. */
  after?(tab: DocTab): string | null;
  /** The live 3D document after any change of tabs. */
  shown?(tab: DocTab | null): void;
  /** The assembly a tab was opened from, for its tooltip (two assemblies may each have a part of one name). */
  from?(tab: DocTab): string;
}

/**
 * A tab that is not a document (the Vault explorer): first in the row while `present`, shown over the live
 * document while `on`. A document tab clicked (or a document opened) hides it again.
 */
export interface ExtraTab {
  label(): string;
  present(): boolean;
  on(): boolean;
  show(): void;
  close(): void;
  hide(): void;
}

const VAULT_ICON = '<path d="M2.5 3h11v10h-11z M8 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4 M3.5 13v1 M12.5 13v1"/>';

const ICON: Record<DocKind, string> = {
  part: '<path d="M8 2l5 3v6l-5 3-5-3V5z M8 8l5-3 M8 8v6 M8 8L3 5"/>',
  asm: '<path d="M2 5l4-2 4 2v4l-4 2-4-2z M10 7l4 2v4l-4 2-4-2v-2"/>',
  drawing: '<path d="M3 2h7l3 3v9H3z M10 2v3h3 M5 9h6 M5 11.5h4"/>',
  model: '<path d="M2 4h12v9H2z M2 7h12 M6 7v6"/>',
};
const KIND: Record<DocKind, string> = { part: "Part", asm: "Assembly", drawing: "Drawing", model: "Model" };
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export class DocTabs {
  tabs: DocTab[] = [];
  /** The tab shown. */
  active: DocTab | null = null;
  /** The live 3D document while a drawing tab is shown over it. */
  under: DocTab | null = null;
  private busy = false;
  private parking = false;
  /** A document replaces the live one in its tab. */
  private inPlace = false;
  private seq = 0;
  /** The Vault explorer's tab. */
  extra: ExtraTab | null = null;

  constructor(private host: DocsHost, private el: HTMLElement) {
    el.addEventListener("click", e => {
      const x = (e.target as HTMLElement).closest<HTMLElement>("[data-dtx]");
      if (x) {
        e.stopPropagation();
        if (x.dataset.dtx === "@extra") { this.extra?.close(); return; }
        void this.close(x.dataset.dtx!);
        return;
      }
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dt]");
      if (!b) return;
      if (b.dataset.dt === "@extra") { this.extra?.show(); return; }
      // A document tab: the explorer steps aside (also when that document is the live one already).
      if (this.extra?.on()) this.extra.hide();
      void this.activate(b.dataset.dt!);
    });
    el.addEventListener("auxclick", e => {
      // Middle click closes a tab, as in browsers.
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dt]");
      if (!b || e.button !== 1) return;
      e.preventDefault();
      if (b.dataset.dt === "@extra") this.extra?.close(); else void this.close(b.dataset.dt!);
    });
    el.addEventListener("keydown", e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-dt]");
      if (!b) return;
      if (e.key === "Delete") { e.preventDefault(); if (b.dataset.dt === "@extra") this.extra?.close(); else void this.close(b.dataset.dt!); return; }
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
      e.preventDefault();
      e.stopPropagation();
      const all = [...this.el.querySelectorAll<HTMLElement>("[data-dt]")];
      const i = all.indexOf(b), n = all.length;
      const j = e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + n) % n;
      all[j]?.focus();
    });
  }

  /** Tabs with unsaved changes (File ▸ Save all). */
  dirtyTabs() { return this.tabs.filter(x => this.host.dirty(x)); }

  /** The live 3D document's tab (the active one, or the one under a drawing). */
  get live3d() { return this.active?.kind === "drawing" ? this.under : this.active; }

  /** Opens a document in place of the live one, in its tab (a vault file reloaded after the vault changed it). */
  async replacing(fn: () => Promise<void>) {
    this.inPlace = true;
    try { await fn(); } finally { this.inPlace = false; }
    // another version of the document: an assembly it was opened from takes it in
    for (const l of this.live3d?.links ?? []) l.rev = -1;
  }

  /** A 3D document (part, assembly or model) is about to open: the one shown now is parked in its tab. */
  before3d() {
    if (this.busy || this.inPlace) return;
    if (this.active?.kind === "drawing") this.parkTab(this.active);
    if (this.under) { this.parkTab(this.under); this.under = null; }
    else if (this.active && this.active.kind !== "drawing") this.parkTab(this.active);
    this.active = null;
  }

  /** A drawing is about to open: a drawing shown now is parked; a 3D document shown now stays live under it. */
  beforeDrawing() {
    if (this.busy || (this.inPlace && this.active?.kind === "drawing")) return;
    if (this.active?.kind === "drawing") { this.parkTab(this.active); this.active = this.under; }
    if (this.active && this.active.kind !== "drawing") this.under = this.active;
  }

  /** A document was opened or made. */
  opened(kind: DocKind, label: string) {
    if (this.extra?.on()) this.extra.hide();
    if (this.busy) { this.render(); return; }
    if (this.inPlace && this.active) { this.active.kind = kind; this.active.label = label; this.render(); return; }
    const tab: DocTab = { id: `d${++this.seq}`, kind, label, state: null };
    const at = this.active ? this.tabs.indexOf(this.active) + 1 : this.tabs.length;
    this.tabs.splice(at, 0, tab);
    this.active = tab;
    if (kind !== "drawing") this.under = null;
    this.render();
  }

  /** The drawing workspace was closed with its own Back button: the 3D document under it is the active tab again. */
  drawingHidden() {
    if (this.busy || this.parking || this.active?.kind !== "drawing") return;
    this.parkTab(this.active);
    this.active = this.under;
    this.under = null;
    this.render();
  }

  /** A document closed by itself (a PCB or a file replaced it without a tab): its tab goes. */
  closed(kind: DocKind) {
    if (this.busy) return;
    const tab = kind === "drawing" ? (this.active?.kind === "drawing" ? this.active : null) : this.live3d;
    if (!tab || tab.kind !== kind) return;
    this.tabs = this.tabs.filter(x => x !== tab);
    if (tab === this.under) this.under = null;
    if (tab === this.active) this.active = kind === "drawing" ? this.under : null;
    this.render();
  }

  private parkTab(tab: DocTab) {
    this.parking = true;
    if (tab.kind !== "drawing") tab.view = this.host.view?.();
    try { tab.state = this.host.park(tab.kind); } finally { this.parking = false; }
    if (tab.state == null) this.tabs = this.tabs.filter(x => x !== tab);
  }

  async activate(id: string) {
    const tab = this.tabs.find(x => x.id === id);
    if (!tab || tab === this.active || this.busy) return;
    this.busy = true;
    try {
      if (tab.kind === "drawing") {
        if (this.active?.kind === "drawing") this.parkTab(this.active);
        else if (this.active) this.under = this.active;
        this.active = tab;
        await this.host.resume(tab);
      } else {
        if (this.active?.kind === "drawing") { this.parkTab(this.active); this.active = this.under; this.under = null; }
        if (this.active !== tab) {
          if (this.active) this.parkTab(this.active);
          this.active = tab;
          await this.host.resume(tab);
        }
      }
      tab.state = null;
    } finally {
      this.busy = false;
      this.render();
    }
    this.el.querySelector<HTMLElement>(`[data-dt="${tab.id}"]`)?.focus();
  }

  async close(id: string) {
    const tab = this.tabs.find(x => x.id === id);
    if (!tab || this.busy) return;
    const kept = this.host.handOver?.(tab) ?? false;
    const unsaved = !kept && this.host.dirty(tab);
    if (unsaved && !(await confirmModal(t("{name} has unsaved changes. Close it anyway?", { name: tab.label.replace(/\s*•$/, "") }), t("Close"), t("Close document")))) return;
    if (this.host.beforeClose && !(await this.host.beforeClose(tab, false))) return;
    const i = this.tabs.indexOf(tab), after = this.host.after?.(tab) ?? null;
    this.busy = true;
    try {
      this.host.forget?.(tab);
      if (tab === this.active || tab === this.under) this.host.close(tab.kind);
      this.tabs.splice(i, 1);
      if (tab === this.under) this.under = null;
      if (tab === this.active) {
        // A drawing shows the 3D document under it again; otherwise the neighbour tab opens.
        this.active = tab.kind === "drawing" ? this.under : null;
        if (tab.kind === "drawing") this.under = null;
      }
    } finally { this.busy = false; }
    if (!this.active && this.tabs.length) await this.activate((this.tabs.find(x => x.id === after) ?? this.tabs[Math.min(i, this.tabs.length - 1)]).id);
    this.render();
  }

  render() {
    for (const k of ["part", "asm", "drawing", "model"] as DocKind[]) {
      const tab = k === "drawing" ? (this.active?.kind === "drawing" ? this.active : null) : this.live3d?.kind === k ? this.live3d : null;
      const l = tab ? this.host.label(k) : null;
      if (tab && l) tab.label = l;
    }
    const ex = this.extra?.present() ? this.extra : null, exOn = !!ex?.on();
    this.el.hidden = !this.tabs.length && !ex;
    document.getElementById("app")?.classList.toggle("has-doc-tabs", !!this.tabs.length || !!ex);
    const extra = ex ? (() => {
      const name = ex.label();
      return `<div class="dt dt-extra${exOn ? " on" : ""}"><button type="button" class="dt-b" data-dt="@extra"${exOn ? ' aria-current="page"' : ""} title="${esc(name)}">`
        + `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round">${VAULT_ICON}</svg>`
        + `<span class="dt-l">${esc(name)}</span></button>`
        + `<button type="button" class="dt-x" data-dtx="@extra" aria-label="${esc(t("Close {name}", { name }))}" title="${esc(t("Close {name}", { name }))}">×</button></div>`;
    })() : "";
    const scroll = this.el.scrollLeft, focus = (document.activeElement as HTMLElement | null)?.closest?.<HTMLElement>("#doc-tabs [data-dt]")?.dataset.dt;
    this.el.innerHTML = extra + this.tabs.map(tab => {
      const on = tab === this.active && !exOn;
      const name = tab.label.replace(/\s*•$/, "");
      const dirty = this.host.dirty(tab), from = this.host.from?.(tab);
      return `<div class="dt${on ? " on" : ""}${tab === this.under ? " under" : ""}">`
        + `<button type="button" class="dt-b" data-dt="${tab.id}"${on ? ' aria-current="page"' : ""} title="${esc(`${t(KIND[tab.kind])}: ${name}${from ? ` · ${t("opened from {asm}", { asm: from })}` : ""}${dirty ? ` (${t("unsaved changes")})` : ""}`)}">`
        + `<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round">${ICON[tab.kind]}</svg>`
        + `<span class="dt-l" translate="no">${esc(name)}</span>${dirty ? `<span class="dt-dirty" aria-hidden="true">•</span><span class="sr-only">${esc(t("unsaved changes"))}</span>` : ""}</button>`
        + `<button type="button" class="dt-x" data-dtx="${tab.id}" aria-label="${esc(t("Close {name}", { name }))}" title="${esc(t("Close {name}", { name }))}">×</button></div>`;
    }).join("");
    // Redrawing keeps the row where it was scrolled; a tab just shown comes into sight.
    this.el.scrollLeft = scroll;
    if (focus) this.el.querySelector<HTMLElement>(`[data-dt="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
    const on = exOn ? "@extra" : this.active?.id ?? "";
    if (on && on !== this.inSight) this.el.querySelector(`[data-dt="${CSS.escape(on)}"]`)?.closest(".dt")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    this.inSight = on;
    this.host.shown?.(this.live3d);
  }
  private inSight = "";
}
