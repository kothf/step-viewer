// Tabs of documents opened from an assembly (FR-ASM-007): keeps a part's or sub-assembly's tab and the assembly's tab
// holding the same document. The rules are in docLinks.ts; this file applies them to the tabs. The live document of a
// kind belongs to its controller, a parked one to its tab, so documents pass while the receiving side is parked:
// just before it is shown (`beforeShow`), or when the tab with the edits closes (`handOver`).
import { AsmController, type AsmTab, type OpenRequest } from "./asm/controller";
import type { AsmDoc } from "./asm/types";
import { hasContent } from "./asm/inPlace";
import { compareLink, copyDoc, docText, entryAt, entryDoc, placeEntry, putEntry, type AnyDoc, type DocLink } from "./docLinks";
import type { DocTab, DocTabs } from "./docTabs";
import { t } from "./i18n";
import { PART_EXT } from "./model/file";
import { journalDrop } from "./model/journal";
import type { ModelController, PartTab } from "./model/controller";
import type { PartDoc } from "./model/types";
import { toast } from "./ui";
import { snap } from "./undoSnap";

const plain = (label: string) => label.replace(/\s*•$/, "").replace(/ · .*$/, "");

export class LinkedTabs {
  constructor(private docs: () => DocTabs | null, private modeller: ModelController, private asm: AsmController) {}

  private tab(id: string) { return this.docs()?.tabs.find(x => x.id === id) ?? null; }
  /** Tabs opened from this assembly tab with their links, the outer entries first. */
  private opened(tab: DocTab) {
    return (this.docs()?.tabs ?? []).flatMap(x => (x.links ?? []).filter(l => l.tab === tab.id).map(l => ({ x, l })))
      .sort((a, b) => a.l.key.split("/").length - b.l.key.split("/").length);
  }

  /** A tab's document and edit counter, parked or live. */
  private now(x: DocTab): { doc: AnyDoc; rev: number } | null {
    if (x.kind === "part") { const s = x.state ? (x.state as PartTab).store : this.modeller.store; return s ? { doc: s.doc, rev: s.rev } : null; }
    if (x.kind !== "asm") return null;
    if (x.state) { const s = x.state as AsmTab; return { doc: s.doc, rev: s.rev }; }
    return this.asm.doc ? { doc: this.asm.doc, rev: this.asm.rev } : null;
  }

  /** The tab saves to a file (or vault) of its own, so it stays unsaved until that is written. */
  hasFile(x: DocTab) {
    if (x.kind === "part") { const s = x.state as PartTab | null; return s ? !!(s.handle || s.vault) : this.modeller.savesItself; }
    const s = x.state as AsmTab | null;
    return s ? !!(s.handle || s.vault) : this.asm.savesItself;
  }

  /** Marks a tab saved or unsaved without redrawing a document that is not shown. */
  private mark(x: DocTab, saved: boolean) {
    if (x.kind === "part") {
      const s = x.state ? (x.state as PartTab).store : this.modeller.store;
      if (saved) { s?.markSavedQuiet(); if (s) journalDrop(s.doc.id); } else s?.markUnsavedQuiet();
    } else if (x.state) {
      const s = x.state as AsmTab;
      s.savedAt = saved ? snap(s.doc) : "";
      if (saved) journalDrop(s.doc.id);
    }
  }

  /** Hands a tab's edits to the assembly it was opened from (parked). True when there were any. */
  private give(x: DocTab, l: DocLink, to: DocTab): boolean {
    const st = to.state as AsmTab | null, now = this.now(x);
    if (!st || !now || compareLink(l, now.doc, now.rev, st.doc) !== "give") return false;
    if (l.place) {
      const name = placeEntry(st, l.key, l.place.id, now.doc as PartDoc, PART_EXT);
      st.sel = l.place.id;
      delete l.place;
      toast(st.folder ? t("{name} added, fixed in place. Save the assembly to write {file} beside it.", { name, file: `${name}${PART_EXT}` }) : t("{name} added, fixed in place. It is kept in the assembly until you save it into a folder.", { name }));
    } else putEntry(st, l.key, now.doc);
    // the assembly builds the changed parts, so it is not lightweight any more
    st.light = null;
    l.sent = docText(now.doc);
    l.rev = now.rev;
    l.given = true;
    if (!this.hasFile(x)) this.mark(x, true);
    return true;
  }

  /** Takes in what the documents opened from this parked assembly hold, sub-assemblies with theirs first. */
  private gather(tab: DocTab, seen = new Set<string>()) {
    if (seen.has(tab.id)) return;
    seen.add(tab.id);
    for (const { x, l } of this.opened(tab)) {
      if (x.kind === "asm" && x.state) this.gather(x, seen);
      this.give(x, l, tab);
    }
  }

  /** Takes in what the assemblies a parked tab was opened from changed in its document. */
  private follow(x: DocTab) {
    for (const l of [...(x.links ?? [])]) {
      const from = this.tab(l.tab), st = from?.state as AsmTab | null, now = this.now(x);
      if (!from || !st || !now || !x.state) continue;
      const what = compareLink(l, now.doc, now.rev, st.doc), name = plain(x.label), asm = plain(from.label);
      if (what === "gone") {
        x.links = x.links!.filter(q => q !== l);
        if (x.kind === "part") (x.state as PartTab).context = null;
        if (!this.hasFile(x)) this.mark(x, false);
        toast(t("{name} is not in {asm} any more. It stays open as a document of its own.", { name, asm }), "warn");
      } else if (what === "take") {
        const doc = copyDoc(entryDoc(entryAt(st.doc, l.key)!));
        if (x.kind === "part") (x.state as PartTab).store.takeQuiet(t("Changes from {asm}", { asm }), doc as PartDoc);
        else { const s = x.state as AsmTab; s.undo.push(snap(s.doc)); s.redo.length = 0; s.doc = doc as AsmDoc; s.rev++; s.light = null; }
        l.sent = docText(doc);
        l.rev = this.now(x)!.rev;
        if (!this.hasFile(x) || AsmController.savedEntry(st, l.key)) this.mark(x, true);
        toast(t("{name} now has the changes made in {asm}", { name, asm }));
      }
    }
  }

  /** A parked tab is about to be shown. */
  beforeShow(tab: DocTab) {
    if (tab.kind !== "part" && tab.kind !== "asm") return;
    this.follow(tab);
    if (tab.kind === "asm") this.gather(tab);
  }

  /** The assembly on screen is about to be parked: parts edited in its context get it as it is now. */
  beforePark(tab: DocTab | null) {
    if (tab?.kind !== "asm") return;
    for (const { x } of this.opened(tab)) {
      const st = x.kind === "part" ? x.state as PartTab | null : null;
      if (st?.context) st.context = this.asm.freshContext(st.context.host) ?? st.context;
    }
  }

  /** Before Save all: every parked assembly holds what its parts' tabs hold. */
  gatherAll() { for (const x of this.docs()?.tabs ?? []) if (x.kind === "asm" && x.state) this.gather(x); }

  /** An assembly just saved wrote these sub-assemblies' files: a tab holding the same is saved too. */
  savedWith(subs: AsmDoc[]) {
    for (const s of subs) for (const x of this.docs()?.tabs ?? []) {
      const st = x.kind === "asm" ? x.state as AsmTab | null : null;
      if (st?.handle && st.doc.id === s.id && docText(st.doc) === docText(s)) this.mark(x, true);
    }
  }

  /**
   * A tab opened from an assembly is about to close: the assembly keeps its edits, so nothing is asked. False when
   * the tab stands on its own (or saves into a vault) and the usual question applies.
   */
  handOver(x: DocTab): boolean {
    const ls = x.links ?? [];
    if (!ls.length || (x.kind !== "part" && x.kind !== "asm")) return false;
    if (!x.state && x.kind === "part") this.modeller.settle();
    if (x.kind === "asm" && x.state) this.gather(x);
    const l = ls.at(-1)!, to = this.tab(l.tab), fresh = !!l.place;
    if (!to) return false;
    const unsaved = this.docs()!.dirtyTabs().includes(x);
    const gave = ls.map(q => { const a = this.tab(q.tab); return !!a && this.give(x, q, a); }).some(Boolean);
    const name = plain(x.label), asm = plain(to.label);
    if (fresh && !gave) toast(t("{name} has nothing in it, so it was not added.", { name }));
    else if (!fresh && (gave || unsaved)) toast(t("{asm} keeps the changes to {name}. Save the assembly to write them to its file.", { name, asm }));
    return !(x.state ? (x.state as { vault?: unknown }).vault : x.kind === "part" ? this.modeller.vault : this.asm.vault);
  }

  /** A tab closes for good: what was opened from it goes to the assembly above it, or stands on its own. */
  closing(tab: DocTab) {
    if (tab.kind !== "asm") return;
    const up = tab.links?.at(-1), lost = !up && !!this.docs()?.dirtyTabs().includes(tab);
    for (const { x, l } of this.opened(tab)) {
      if (up && !l.place) { l.tab = up.tab; l.key = `${up.key}/${l.key}`; continue; }
      x.links = x.links!.filter(q => q !== l);
      if (x.kind === "part" && x.state) (x.state as PartTab).context = null;
      // edits the closed assembly held without saving them are in this tab only
      if (l.place || (l.given && lost)) this.mark(x, false);
    }
  }

  /** The tab to show after this one closes: the assembly it was opened from. */
  after(tab: DocTab): string | null { const l = tab.links?.at(-1); return l && this.tab(l.tab) ? l.tab : null; }

  /** The name of the assembly a tab was opened from, "" when it stands on its own. */
  from(tab: DocTab): string { const a = this.after(tab), x = a && this.tab(a); return x ? plain(x.label) : ""; }

  /** The document on screen: its bar says which assembly it was opened from. */
  shown(tab: DocTab | null) {
    const l = tab?.links?.at(-1), from = l && this.tab(l.tab);
    const ret = from ? { label: plain(from.label), back: () => void this.back(tab!, l!) } : null;
    this.modeller.setReturn(tab?.kind === "part" ? ret : null);
    this.asm.setReturn(tab?.kind === "asm" ? ret : null);
  }

  /** Return to assembly. The document stays open in its tab, except a new part with nothing in it. */
  private async back(tab: DocTab, l: DocLink) {
    const docs = this.docs();
    if (!docs) return;
    if (l.place) this.modeller.settle();
    const now = this.now(tab);
    if (l.place && now && !hasContent(now.doc as PartDoc)) await docs.close(tab.id);
    else await docs.activate(l.tab);
  }

  /** Shows a component's document in its tab, or in the one it is open in already. */
  async open(r: OpenRequest) {
    const docs = this.docs(), from = docs?.live3d;
    if (!docs || !from || from.kind !== "asm") return;
    const kind = "components" in r.doc ? "asm" : "part", text = docText(r.doc);
    const link: DocLink = { tab: from.id, key: r.key, sent: text, rev: -1, ...(r.place ? { place: r.place } : {}) };
    const old = r.place ? null : await this.openAlready(from, kind, r, text);
    if (docs.live3d !== from) return;
    if (old) {
      if (!old.links?.some(l => l.tab === from.id && l.key === r.key)) {
        if (docText(this.now(old)!.doc) === text) link.rev = this.now(old)!.rev;
        old.links = [...(old.links ?? []), link];
      } else old.links.push(old.links.splice(old.links.findIndex(l => l.tab === from.id && l.key === r.key), 1)[0]);
      await docs.activate(old.id);
      if (kind === "part") this.modeller.showContext(r.ctx ?? null);
      this.edit(r, docs.active, from.id);
      return;
    }
    if (kind === "part") this.modeller.editIn(r.doc as PartDoc, r.fileName, r.ctx, r.handle, r.first, r.unsaved);
    else this.asm.openLinked(r);
    const tab = docs.active;
    if (!tab || tab === from) return;
    link.rev = this.now(tab)?.rev ?? 0;
    if (r.place) link.rev = -1;
    tab.links = [link];
    docs.render();
    this.edit(r, tab, from.id);
  }

  /** Edit feature / Edit sketch from the assembly's tree: the assembly comes back as the panel or the sketch closes. */
  private edit(r: OpenRequest, tab: DocTab | null, from: string) {
    if (!r.edit || !tab || tab.id === from) return;
    this.modeller.editFor(r.edit.feature, r.edit.sketch, () => {
      if (this.docs()?.active === tab && this.tab(from)) void this.docs()!.activate(from).then(() => this.asm.focusRow());
    });
  }

  /**
   * The tab the document is open in: opened from this assembly before, or opened on its own from the same file (or
   * holding the very same document, when neither has a file: two assemblies may hold different copies of a part).
   */
  private async openAlready(from: DocTab, kind: "part" | "asm", r: OpenRequest, text: string): Promise<DocTab | null> {
    const tabs = (this.docs()?.tabs ?? []).filter(x => x !== from && x.kind === kind && x.state);
    const mine = tabs.find(x => x.links?.some(l => l.tab === from.id && l.key === r.key));
    if (mine) return mine;
    for (const x of tabs) {
      const now = this.now(x);
      if (!now || now.doc.id !== r.doc.id) continue;
      const own = (x.state as PartTab | AsmTab).handle;
      if (own && r.handle) { if (await own.isSameEntry(r.handle).catch(() => false)) return x; }
      else if (!own && !x.links?.length && docText(now.doc) === text) return x;
    }
    return null;
  }
}
