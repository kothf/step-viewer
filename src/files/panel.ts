// The Files panel: a folder of the computer as a tree at the left edge of the window, beside whatever is open. Files
// open from it with a double-click, Enter, the row's Open button, the right-click menu, or by dragging one into the
// view. One folder at a time; the last ones are offered again. The panel closes and resizes like the other side panels.
import "./files.css";
import { menuAt, type MenuItem } from "../boxClearUi";
import { fileFrom, isDesktop } from "../desktop";
import { folderMemory } from "../folderMemory";
import { chev, icon, type IconName } from "../icons";
import { onLangChange, t } from "../i18n";
import { MI } from "../menuIcons";
import { makeGrip } from "../resize";
import { storage, toast } from "../ui";
import { besideBoard, fileKind, isComponent, isHidden, mergeKids, rowsOf, type FileNode, type Row } from "./tree";

export const FILES_MIME = "application/x-mcad-file";
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
type DirHandle = FileSystemDirectoryHandle & { entries(): AsyncIterable<[string, FileSystemHandle]> };
type PickerWindow = Window & { showDirectoryPicker?: (o?: unknown) => Promise<FileSystemDirectoryHandle> };

/** How far a search or an SLDASM's parts are looked for. */
const WALK_FILES = 20000, WALK_DEPTH = 12;

export interface FilesHost {
  /** Opens files as File ▸ Open does; `main` was clicked, the others belong to it. */
  open(files: File[], main: File): Promise<void>;
  /** An assembly is on screen: puts a file in it as a component. */
  insert: ((file: File) => void) | null;
  /** The document tabs: id, name without the unsaved mark, the one shown. */
  tabs(): { id: string; kind: string; name: string; on: boolean }[];
  activate(id: string): Promise<void>;
}

type State = "none" | "loading" | "ready" | "noaccess" | "gone";

/** A folder given as a list of files (browsers with no folder access): read once, nothing is written back. */
function folderFromFiles(files: File[]): FileSystemDirectoryHandle {
  type Mem = { kind: "directory"; name: string; kids: Map<string, unknown>; entries(): AsyncGenerator<[string, unknown]> };
  const dir = (name: string): Mem => ({ kind: "directory", name, kids: new Map(), async *entries() { yield* this.kids; } });
  const root = dir((files[0].webkitRelativePath || files[0].name).split("/")[0]);
  for (const f of files) {
    const parts = f.webkitRelativePath.split("/").slice(1);
    let at = root;
    for (const p of parts.slice(0, -1)) { let k = at.kids.get(p) as Mem | undefined; if (!k) at.kids.set(p, k = dir(p)); at = k; }
    at.kids.set(f.name, { kind: "file", name: f.name, getFile: async () => f });
  }
  return root as unknown as FileSystemDirectoryHandle;
}

export class FilesPanel {
  readonly el: HTMLElement;
  private root: FileNode | null = null;
  private rootKey = "";
  private state: State = "none";
  /** The folder an access or a missing state is about. */
  private about: { key: string; name: string } | null = null;
  /** Read once from a file input: no refresh, not remembered. */
  private once = false;
  private filter = "";
  private all = storage.get("mc:filesAll") === "1";
  private sel = "";
  private rows: Row[] = [];
  private searching = false;
  private gen = 0;
  /** Documents opened from here: place in the folder → its tab and the file's time then. */
  private opened = new Map<string, { tab: string; name: string; at: number }>();
  private opening = "";
  private kept = folderMemory("mc-files-folders");
  private recent: { key: string; name: string }[] = [];
  private lastLook = 0;
  private typed = { text: "", at: 0 };
  private btn = document.getElementById("files-btn")!;
  private app = document.getElementById("app")!;

  constructor(private host: FilesHost) {
    // automated tests: handles of the private file system do not survive IndexedDB in headless Chromium
    if (navigator.webdriver && !isDesktop()) this.kept.useMemory();
    const el = document.createElement("aside");
    el.id = "files";
    el.className = "files";
    el.hidden = true;
    el.innerHTML = `<div class="fl-head"><button class="fl-root" type="button" aria-haspopup="menu"></button>`
      + `<button class="icon fl-refresh" type="button"></button><button class="icon panel-x fl-x" type="button"></button></div>`
      + `<input class="fl-q" type="search" spellcheck="false" autocomplete="off" />`
      + `<div class="fl-body"></div><div class="fl-foot" role="status"></div>`;
    const grip = makeGrip({
      key: "files", axis: "x", sign: 1, def: 240, min: 180, max: () => Math.min(560, window.innerWidth * 0.4),
      apply: px => { if (px == null) document.documentElement.style.removeProperty("--files-w"); else document.documentElement.style.setProperty("--files-w", `${px}px`); },
      measure: () => el.offsetWidth || 240, close: () => this.hide(), label: "Resize the Files panel",
    });
    grip.classList.add("grip-files");
    el.append(grip);
    this.el = el;
    this.app.querySelector("#tree-panel")!.before(el);
    this.bind();
    this.label();
    onLangChange(() => { this.label(); this.render(); });
    this.place();
    new MutationObserver(() => this.place()).observe(this.app, { attributes: true, attributeFilter: ["class"] });
    // files added or removed by other programs: looked for when the window comes back
    window.addEventListener("focus", () => { if (!el.hidden && Date.now() - this.lastLook > 2000) void this.refresh(); });
    if (storage.get("mc:filesPanel") === "open") this.show(false);
  }

  get shown() { return !this.el.hidden; }

  // ---------- opening and closing the panel ----------

  toggle() { if (this.shown) this.hide(); else this.show(); }

  show(focus = true) {
    if (!this.shown) {
      this.el.hidden = false;
      this.app.classList.add("files-open");
      this.btn.setAttribute("aria-expanded", "true");
      storage.set("mc:filesPanel", "open");
      if (this.state === "none") void this.restore();
      else { this.render(); void this.refresh(); }
    }
    if (focus) this.focusIn();
  }

  hide() {
    if (!this.shown) return;
    const had = this.el.contains(document.activeElement);
    this.el.hidden = true;
    this.app.classList.remove("files-open");
    this.btn.setAttribute("aria-expanded", "false");
    storage.set("mc:filesPanel", "closed");
    if (had) this.btn.focus();
  }

  private focusIn() {
    (this.el.querySelector<HTMLElement>(".fl-row[tabindex='0']") ?? this.el.querySelector<HTMLElement>(".fl-body button") ?? this.el.querySelector<HTMLElement>(".fl-root"))?.focus();
  }

  /** A drawing covers the window under the command bar: the panel goes into it, beside its own side panel. */
  private place() {
    const into = this.app.classList.contains("drawing") ? document.querySelector(".drw-body") : null;
    if (into ? this.el.parentElement === into : this.el.parentElement === this.app) return;
    const body = this.el.querySelector(".fl-body")!, top = body.scrollTop, had = this.el.contains(document.activeElement) ? document.activeElement as HTMLElement : null;
    if (into) into.prepend(this.el); else this.app.querySelector("#tree-panel")!.before(this.el);
    body.scrollTop = top;
    had?.focus({ preventScroll: true });
  }

  // ---------- the folder ----------

  /** File ▸ Open folder…: asks for a folder and shows it. */
  async openFolder() {
    const w = window as PickerWindow;
    if (!w.showDirectoryPicker) { this.askFiles(); return; }
    let h: FileSystemDirectoryHandle;
    // write access is asked for with the folder: Save goes back to the file, and an assembly saves its parts
    try { h = await w.showDirectoryPicker({ mode: "readwrite", id: "mc-files", ...(this.root && !this.once ? { startIn: this.root.handle } : {}) }); }
    catch (e) {
      if ((e as Error).name !== "AbortError") toast(t("Could not open the folder: {err}", { err: (e as Error).message }), true);
      return;
    }
    await this.kept.remember(h);
    await this.use(h);
  }

  /** Browsers with no folder access (Firefox, Safari): the folder's files through a file input. */
  private askFiles() {
    const i = document.createElement("input");
    i.type = "file";
    i.id = "files-input";
    i.hidden = true;
    (i as HTMLInputElement & { webkitdirectory: boolean }).webkitdirectory = true;
    document.getElementById("files-input")?.remove();
    document.body.append(i);
    i.addEventListener("change", () => {
      const fs = [...(i.files ?? [])];
      i.remove();
      if (!fs.length) { toast(t("That folder has no files."), "warn"); return; }
      this.once = true;
      void this.use(folderFromFiles(fs), "", true);
    });
    i.click();
  }

  /** The folder of last time. */
  private async restore() {
    // tests keep the list in memory: `?filesfolder=<name>` stands for a folder of the private file system opened last time
    const test = navigator.webdriver ? new URLSearchParams(location.search).get("filesfolder") : null;
    if (test) await this.kept.remember(await (await navigator.storage.getDirectory()).getDirectoryHandle(test, { create: true }));
    this.recent = await this.kept.list();
    if (this.state !== "none") return;
    const last = storage.get("mc:filesLast") === "none" ? undefined : this.recent[0];
    if (last) await this.reopen(last, false); else this.render();
  }

  private async reopen(r: { key: string; name: string }, ask: boolean) {
    const h = await this.kept.handle(r.key, ask);
    if (h === "denied") { this.about = r; this.root = null; this.set("noaccess"); return; }
    if (!h) { await this.kept.forget(r.key); this.about = r; this.root = null; this.set("gone"); return; }
    if (ask) await this.kept.remember(h);
    await this.use(h, r.key);
  }

  private async use(h: FileSystemDirectoryHandle, key = "", once = false) {
    const gen = ++this.gen;
    this.once = once;
    this.recent = await this.kept.list();
    this.rootKey = key || (once ? "" : this.recent[0]?.key ?? "");
    this.root = { name: h.name, path: "", dir: true, handle: h, parent: null, open: true };
    this.about = { key: this.rootKey, name: h.name };
    this.filter = "";
    this.el.querySelector<HTMLInputElement>(".fl-q")!.value = "";
    this.sel = "";
    this.opened.clear();
    storage.set("mc:filesLast", "kept");
    this.set("loading");
    this.show(false);
    await this.read(this.root);
    if (gen !== this.gen) return;
    if (this.root.fail) { this.root = null; this.set("gone"); return; }
    // the folders unfolded last time
    for (const p of this.folds()) {
      const n = this.at(p);
      if (n?.dir && !n.open) { n.open = true; await this.read(n); if (gen !== this.gen) return; }
    }
    this.set("ready");
    if (this.shown && (document.activeElement === document.body || !document.activeElement)) this.focusIn();
  }

  private closeFolder() {
    this.gen++;
    this.root = this.about = null;
    this.rootKey = "";
    this.opened.clear();
    storage.set("mc:filesLast", "none");
    this.set("none");
    this.focusIn();
  }

  private set(s: State) { this.state = s; this.render(); }

  /** Reads a folder's content; keeps what is unfolded in it. True when it changed. */
  private async read(n: FileNode): Promise<boolean> {
    try {
      const got: { name: string; handle: FileSystemHandle }[] = [];
      for await (const [name, handle] of (n.handle as DirHandle).entries()) got.push({ name, handle });
      const was = n.fail;
      n.fail = undefined;
      return mergeKids(n, got) || !!was;
    } catch (e) {
      const was = n.fail;
      n.fail = /denied|NotAllowed|not permitted/i.test(`${(e as Error).name} ${(e as Error).message}`) ? "denied" : "gone";
      return was !== n.fail;
    }
  }

  /** Reads the unfolded folders again. */
  async refresh(said = false) {
    if (!this.root || this.once || this.state !== "ready") { if (said && this.about && this.state !== "loading") void this.reopen(this.about, true); return; }
    this.lastLook = Date.now();
    const gen = this.gen;
    let changed = await this.read(this.root);
    if (gen !== this.gen) return;
    if (this.root.fail) { this.root = null; this.set("gone"); return; }
    const walk = async (d: FileNode): Promise<void> => {
      for (const k of d.kids ?? []) if (k.dir && k.kids && (k.open || this.filter)) { if (await this.read(k)) changed = true; await walk(k); }
    };
    await walk(this.root);
    if (gen !== this.gen) return;
    if (changed) this.render();
    if (said) this.say(t("The list is up to date"));
  }

  private at(path: string): FileNode | null {
    let n: FileNode | null | undefined = this.root;
    if (path) for (const p of path.split("/")) n = n?.kids?.find(k => k.name === p);
    return n ?? null;
  }

  // ---------- unfolded folders, kept per folder ----------

  private folds(): string[] {
    try { return (JSON.parse(storage.get("mc:filesFolds") ?? "{}") as Record<string, string[]>)[this.rootKey] ?? []; } catch { return []; }
  }
  private keepFolds() {
    if (!this.rootKey || !this.root) return;
    const out: string[] = [];
    const walk = (d: FileNode) => { for (const k of d.kids ?? []) if (k.dir && k.open) { out.push(k.path); walk(k); } };
    walk(this.root);
    let all: Record<string, string[]> = {};
    try { all = JSON.parse(storage.get("mc:filesFolds") ?? "{}"); } catch { /* start over */ }
    const keep = new Set(this.recent.map(r => r.key).concat(this.rootKey));
    storage.set("mc:filesFolds", JSON.stringify({ ...Object.fromEntries(Object.entries(all).filter(([k]) => keep.has(k))), [this.rootKey]: out.slice(0, 200) }));
  }

  private async fold(n: FileNode, open: boolean) {
    if (!n.dir) return;
    if (this.filter) { if (open) await this.reveal(n); return; }
    if (!!n.open === open) return;
    n.open = open;
    if (open && !n.kids) {
      n.busy = true;
      this.render();
      await this.read(n);
      n.busy = false;
    } else if (open && !this.once) void this.read(n).then(ch => { if (ch) this.render(); });
    this.keepFolds();
    this.render();
  }

  /** Leaves the filter and shows a folder unfolded in its place. */
  private async reveal(n: FileNode) {
    this.setFilter("");
    for (let p: FileNode | null = n; p; p = p.parent) { p.open = true; if (!p.kids) await this.read(p); }
    this.keepFolds();
    this.sel = n.path;
    this.render();
    this.rowEl(n.path)?.scrollIntoView({ block: "nearest" });
    this.rowEl(n.path)?.focus({ preventScroll: true });
  }

  // ---------- filter ----------

  private setFilter(q: string) {
    this.filter = q;
    const input = this.el.querySelector<HTMLInputElement>(".fl-q")!;
    if (input.value !== q) input.value = q;
    this.searching = false;
    if (q.trim() && this.root) void this.search(); else this.render();
  }

  private searchId = 0;
  /** Reads every folder below, so the filter finds files in folders nobody unfolded yet. */
  private async search() {
    const id = ++this.searchId, gen = this.gen;
    this.searching = true;
    this.render();
    let n = 0, drawn = performance.now();
    const next: [FileNode, number][] = [[this.root!, 0]];
    while (next.length && n < WALK_FILES) {
      const [d, depth] = next.shift()!;
      if (!d.kids) await this.read(d);
      if (id !== this.searchId || gen !== this.gen || !this.filter.trim()) return;
      n += d.kids?.length ?? 0;
      if (depth < WALK_DEPTH) for (const k of d.kids ?? []) if (k.dir && (this.all || !isHidden(k.name))) next.push([k, depth + 1]);
      if (performance.now() - drawn > 200) { drawn = performance.now(); this.render(); await new Promise(r => setTimeout(r)); }
    }
    this.searching = false;
    this.render();
  }

  // ---------- opening files ----------

  private async open(n: FileNode) {
    if (n.dir) { await this.fold(n, !n.open); return; }
    if (fileKind(n.name).opens === "no" || this.opening) return;
    this.opening = n.path;
    this.render();
    try {
      const file = await this.file(n);
      const was = this.opened.get(n.path), tab = was && this.host.tabs().find(x => x.id === was.tab && x.name === n.name);
      // a drawing keeps the version in its tab; a model file read again only when it changed on disk. Parts and
      // assemblies go through the usual opening, which finds their tab and takes a newer version of the file.
      if (tab && (tab.kind === "drawing" || (tab.kind === "model" && was.at === file.lastModified))) { await this.host.activate(tab.id); return; }
      await this.host.open([file, ...await this.withIt(n)], file);
      // on a phone the panel lies over the view: the opened file takes the screen
      if (innerWidth <= 900) this.hide();
      const now = this.host.tabs().find(x => x.on);
      if (now && now.name === n.name) this.opened.set(n.path, { tab: now.id, name: n.name, at: file.lastModified });
    } catch (e) {
      toast(t("Could not open {name}: the file is gone or cannot be read.", { name: n.name }), true);
      console.warn(e);
      void this.refresh();
    } finally {
      this.opening = "";
      this.render();
    }
  }

  private file(n: FileNode) { return fileFrom(n.handle as FileSystemFileHandle, n.parent?.handle as FileSystemDirectoryHandle); }

  /** A board's other layers; the part files under the folder of an SLDASM. */
  private async withIt(n: FileNode): Promise<File[]> {
    let more = besideBoard(n);
    if (/\.sldasm$/i.test(n.name) && n.parent) {
      more = [];
      const next: [FileNode, number][] = [[n.parent, 0]];
      while (next.length && more.length < 2000) {
        const [d, depth] = next.shift()!;
        if (!d.kids) await this.read(d);
        for (const k of d.kids ?? []) {
          if (k.dir) { if (depth < 8 && !isHidden(k.name)) next.push([k, depth + 1]); }
          else if (k !== n && /\.(sldprt|sldasm)$/i.test(k.name)) more.push(k);
        }
      }
    }
    return Promise.all(more.map(k => this.file(k)));
  }

  /** A row dropped on the view: a component of the assembly on screen, else a document of its own. */
  async dropped(path: string) {
    const n = this.at(path);
    if (!n || n.dir) return;
    if (this.host.insert && isComponent(n.name)) await this.put(n); else await this.open(n);
  }
  private async put(n: FileNode) {
    try { this.host.insert?.(await this.file(n)); }
    catch { toast(t("Could not open {name}: the file is gone or cannot be read.", { name: n.name }), true); void this.refresh(); }
  }

  /** The document tabs changed: the marks of open files follow. */
  tabsChanged() {
    const ids = new Map(this.host.tabs().map(x => [x.id, x]));
    let gone = false;
    for (const [p, o] of this.opened) if (ids.get(o.tab)?.name !== o.name) { this.opened.delete(p); gone = true; }
    if (this.opened.size || gone) this.render();
  }
  /** A document was saved: a new file shows in the tree. */
  saved() { if (this.shown) void this.refresh(); }

  // ---------- drawing ----------

  private label() {
    const x = this.el.querySelector<HTMLElement>(".fl-x")!, r = this.el.querySelector<HTMLElement>(".fl-refresh")!, q = this.el.querySelector<HTMLInputElement>(".fl-q")!;
    this.el.setAttribute("aria-label", t("Files"));
    for (const [b, s, i] of [[x, t("Hide Files (Ctrl+Shift+[)"), "close"], [r, t("Refresh"), "reset"]] as [HTMLElement, string, IconName][]) { b.title = s; b.setAttribute("aria-label", s); b.innerHTML = icon(i, 16); }
    q.placeholder = t("Filter files by name");
    q.setAttribute("aria-label", t("Filter files by name"));
  }

  private say(s: string) { this.el.querySelector(".fl-foot")!.textContent = s; window.setTimeout(() => this.renderFoot(), 3000); }

  private rowEl(path: string) { return [...this.el.querySelectorAll<HTMLElement>(".fl-row")].find(r => r.dataset.path === path) ?? null; }

  render() {
    if (!this.shown) return;
    const body = this.el.querySelector<HTMLElement>(".fl-body")!, head = this.el.querySelector<HTMLElement>(".fl-root")!;
    const name = this.about?.name ?? "";
    head.innerHTML = `${icon("folder", 18)}<span class="fl-rn"${name ? ' translate="no"' : ""}>${esc(name || t("Files"))}</span>${chev("down")}`;
    head.title = name ? `${(this.root?.handle as { path?: string } | undefined)?.path ?? name}\n${t("Click for other folders")}` : t("Click for other folders");
    this.el.querySelector<HTMLElement>(".fl-refresh")!.hidden = this.once || this.state === "none";
    this.el.querySelector<HTMLElement>(".fl-q")!.hidden = this.state !== "ready" || !this.root?.kids?.length;
    body.setAttribute("aria-busy", String(this.state === "loading" || this.searching));
    const had = body.contains(document.activeElement), top = body.scrollTop;
    body.innerHTML = this.state === "ready" ? this.tree() : this.other();
    body.scrollTop = top;
    if (had && !body.contains(document.activeElement)) (body.querySelector<HTMLElement>(".fl-row[tabindex='0']") ?? body.querySelector<HTMLElement>("button") ?? head).focus({ preventScroll: true });
    this.renderFoot();
  }

  /** Everything but the tree: no folder, reading, no access, gone. */
  private other(): string {
    const btn = (a: string, s: string, primary = false) => `<button type="button" class="btn${primary ? " primary" : ""}" data-fl="${a}">${esc(s)}</button>`;
    if (this.state === "loading") return `<div class="fl-skel" role="status"><span class="sr-only">${esc(t("Reading the folder…"))}</span>${'<i class="skel"></i><i class="skel s2"></i>'.repeat(4)}</div>`;
    if (this.state === "noaccess") return `<div class="fl-msg"><p>${esc(t("The browser asks again before MöbiusCAD may read this folder."))}</p>${btn("allow", t("Allow access"), true)}${btn("open", t("Open another folder…"))}</div>`;
    if (this.state === "gone") return `<div class="fl-msg" role="alert"><p>${esc(t("This folder cannot be read. It may have been moved, renamed or deleted, or its drive is not connected."))}</p>${btn("allow", t("Try again"), true)}${btn("open", t("Open another folder…"))}</div>`;
    const rec = this.recent.slice(0, 5);
    return `<div class="fl-msg"><p>${esc(t("The parts, assemblies, drawings and models of a folder are listed here, ready to open."))}</p>${btn("open", t("Open folder…"), true)}</div>`
      + (rec.length ? `<h3 class="fl-h">${esc(t("Recent"))}</h3>${rec.map(r => `<button type="button" class="fl-rec" data-fl="rec:${r.key}">${icon("folder", 18)}<span translate="no">${esc(r.name)}</span></button>`).join("")}` : "");
  }

  private tree(): string {
    const { rows } = rowsOf(this.root!, { all: this.all, filter: this.filter });
    this.rows = rows;
    if (!rows.length) {
      if (this.filter.trim()) return this.searching ? "" : `<div class="fl-msg"><p>${esc(t("No file name contains “{q}”.", { q: this.filter.trim() }))}</p><button type="button" class="btn" data-fl="clear">${esc(t("Clear the filter"))}</button></div>`;
      const other = (this.root!.kids ?? []).some(k => !isHidden(k.name));
      return `<div class="fl-msg"><p>${esc(other ? t("Nothing in this folder opens in MöbiusCAD.") : t("This folder is empty."))}</p>${other ? `<button type="button" class="btn" data-fl="all">${esc(t("Show all files"))}</button>` : ""}</div>`;
    }
    if (!rows.some(r => r.node.path === this.sel)) this.sel = rows[0].node.path;
    const tabs = new Map(this.host.tabs().map(x => [x.id, x]));
    return `<div class="fl-tree" role="tree" aria-label="${esc(t("Files in {name}", { name: this.root!.name }))}">${rows.map(r => this.row(r, tabs)).join("")}</div>`;
  }

  private row({ node: n, depth, open }: Row, tabs: Map<string, { on: boolean }>): string {
    const k = n.dir ? null : fileKind(n.name), at = this.opened.get(n.path), tab = at && tabs.get(at.tab), off = k?.opens === "no";
    const cur = n.path === this.sel;
    const tip = n.dir ? n.name : off ? `${n.name}\n${t("MöbiusCAD does not open this kind of file")}` : `${n.name}\n${tab ? t("Open now. Double-click to show it") : besideBoard(n).length ? t("Double-click to open the board with its other layers") : t("Double-click to open")}`;
    return `<div class="fl-row${tab ? " is-open" : ""}${tab?.on ? " on" : ""}${off ? " off" : ""}" role="treeitem" data-path="${esc(n.path)}" aria-level="${depth}"${n.dir ? ` aria-expanded="${open}"` : ""} aria-selected="${cur}" tabindex="${cur ? 0 : -1}"${off ? ' aria-disabled="true"' : ""}${k && !off ? ' draggable="true"' : ""} style="--d:${depth}" title="${esc(tip)}">`
      + `<span class="fl-tw">${n.dir ? chev(open ? "down" : "right") : ""}</span>${icon(k?.icon ?? "folder", 18)}<span class="fl-n" translate="no">${esc(n.name)}</span>`
      + (tab ? `<span class="fl-dot" aria-hidden="true"></span><span class="sr-only">${esc(t("open"))}</span>` : "")
      + (this.opening === n.path ? `<span class="spin" role="status" aria-label="${esc(t("Opening {name}…", { name: n.name }))}"></span>` : k && !off ? `<button type="button" class="fl-open" tabindex="-1" data-fl="go" aria-label="${esc(t("Open {name}", { name: n.name }))}">${esc(t("Open"))}</button>` : "")
      + "</div>"
      + (n.dir && open && !this.filter ? this.under(n, depth + 1) : "");
  }
  /** The line inside an unfolded folder with nothing to list. */
  private under(n: FileNode, depth: number): string {
    const s = n.busy ? t("Reading the folder…") : n.fail === "denied" ? t("You have no permission to read this folder") : n.fail ? t("This folder cannot be read") : !n.kids?.length ? t("Empty") : !rowsOf(n, { all: this.all, filter: "" }).rows.length ? t("Nothing here opens in MöbiusCAD") : "";
    return s ? `<div class="fl-note${n.fail ? " bad" : ""}" role="none" style="--d:${depth}">${esc(s)}</div>` : "";
  }

  private renderFoot() {
    const f = this.el.querySelector<HTMLElement>(".fl-foot")!;
    let html = "";
    if (this.state === "ready" && this.root) {
      if (this.filter.trim()) {
        const n = this.rows.filter(r => !r.node.dir).length;
        html = esc(this.searching ? t("Searching… {n} file so far|Searching… {n} files so far", { n }) : t("{n} file found|{n} files found", { n }));
      } else {
        const { left } = rowsOf(this.root, { all: this.all, filter: "" });
        if (this.all) html = `<button type="button" class="fl-link" data-fl="fewer">${esc(t("Hide files that do not open here"))}</button>`;
        else if (left) html = `<span>${esc(t("{n} other file hidden|{n} other files hidden", { n: left }))}</span> <button type="button" class="fl-link" data-fl="all">${esc(t("Show all"))}</button>`;
      }
    }
    if (f.innerHTML !== html) f.innerHTML = html;
    f.hidden = !html;
  }

  private setAll(on: boolean) {
    this.all = on;
    storage.set("mc:filesAll", on ? "1" : "0");
    const had = this.el.querySelector(".fl-foot")!.contains(document.activeElement);
    if (this.filter.trim()) void this.search(); else this.render();
    if (had) (this.el.querySelector<HTMLElement>(".fl-foot button") ?? this.el.querySelector<HTMLElement>(".fl-row[tabindex='0']"))?.focus();
  }

  // ---------- menus ----------

  private folderMenu(x: number, y: number) {
    const others = this.recent.filter(r => r.key !== this.about?.key);
    const items: MenuItem[] = [[t("Open folder…"), () => void this.openFolder(), MI.open]];
    if (others.length) items.push(null, ...others.map((r): MenuItem => [r.name, () => void this.reopen(r, true), MI.folder, true]));
    if (this.root) items.push(null,
      [t("Fold all"), () => this.foldAll(), MI.collapse],
      this.all ? [t("Hide files that do not open here"), () => this.setAll(false), MI.hide] : [t("Show all files"), () => this.setAll(true), MI.show],
      [t("Close folder"), () => this.closeFolder(), MI.close]);
    menuAt(items, x, y, () => this.el.querySelector<HTMLElement>(".fl-root")?.focus(), "files-menu");
  }

  private foldAll() {
    const walk = (d: FileNode) => { for (const k of d.kids ?? []) if (k.dir) { k.open = false; walk(k); } };
    if (this.root) walk(this.root);
    this.keepFolds();
    this.setFilter("");
    this.focusIn();
  }

  private rowMenu(n: FileNode, x: number, y: number) {
    this.pick(n.path);
    const back = () => this.rowEl(n.path)?.focus(), path = (n.handle as { path?: string }).path, items: MenuItem[] = [];
    if (n.dir) items.push([n.open ? t("Fold") : t("Unfold"), () => { void this.fold(n, !n.open).then(back); }, n.open ? MI.collapse : MI.explode]);
    else if (fileKind(n.name).opens !== "no") {
      items.push([t("Open"), () => void this.open(n), MI.open]);
      if (this.host.insert && isComponent(n.name)) items.push([t("Insert into the assembly"), () => void this.put(n), MI.insert]);
    }
    items.push([path ? t("Copy path") : t("Copy name"), () => { void navigator.clipboard.writeText(path ?? n.name).then(() => toast(t("Copied {name}", { name: path ?? n.name }))).catch(() => toast(t("The clipboard is not available"), "warn")); back(); }, MI.copy]);
    menuAt(items, x, y, back, "files-menu");
  }

  // ---------- pointer and keys ----------

  private pick(path: string, focus = false) {
    this.sel = path;
    for (const r of this.el.querySelectorAll<HTMLElement>(".fl-row")) {
      const on = r.dataset.path === path;
      if (on !== (r.tabIndex === 0)) { r.tabIndex = on ? 0 : -1; r.setAttribute("aria-selected", String(on)); }
      if (on && focus) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: "nearest" }); }
    }
  }

  private act(a: string, e: Event) {
    if (a === "open") void this.openFolder();
    else if (a === "allow") { if (this.about) void this.reopen(this.about, true); }
    else if (a.startsWith("rec:")) { const r = this.recent.find(x => x.key === a.slice(4)); if (r) void this.reopen(r, true); }
    else if (a === "clear") { this.setFilter(""); this.el.querySelector<HTMLElement>(".fl-q")!.focus(); }
    else if (a === "all" || a === "fewer") this.setAll(a === "all");
    else if (a === "go") { const n = this.at((e.target as HTMLElement).closest<HTMLElement>(".fl-row")!.dataset.path!); if (n) { this.pick(n.path, true); void this.open(n); } }
  }

  private bind() {
    const el = this.el, nodeOf = (e: Event) => { const r = (e.target as HTMLElement).closest<HTMLElement>(".fl-row"); return r ? this.at(r.dataset.path!) : null; };
    el.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-fl]");
      if (b) { this.act(b.dataset.fl!, e); return; }
      if ((e.target as HTMLElement).closest(".fl-root")) { const r = el.querySelector(".fl-root")!.getBoundingClientRect(); void this.kept.list().then(l => { this.recent = l; this.folderMenu(r.left, r.bottom + 2); }); return; }
      if ((e.target as HTMLElement).closest(".fl-x")) { this.hide(); return; }
      if ((e.target as HTMLElement).closest(".fl-refresh")) { void this.refresh(true); return; }
      const n = nodeOf(e);
      if (!n) return;
      this.pick(n.path, true);
      // a folder unfolds with one click; the second click of a double-click does not fold it again
      if (n.dir && e.detail < 2) void this.fold(n, !n.open);
    });
    el.addEventListener("dblclick", e => { const n = nodeOf(e); if (n && !n.dir && !(e.target as HTMLElement).closest("button")) void this.open(n); });
    el.addEventListener("contextmenu", e => {
      const n = nodeOf(e);
      if ((e.target as HTMLElement).closest("input")) return;
      e.preventDefault();
      e.stopPropagation();
      if (n) this.rowMenu(n, e.clientX, e.clientY); else if (this.root) this.folderMenu(e.clientX, e.clientY);
    });
    el.addEventListener("dragstart", e => {
      const n = nodeOf(e);
      if (!n || n.dir || !e.dataTransfer) return;
      e.dataTransfer.setData(FILES_MIME, n.path);
      e.dataTransfer.effectAllowed = "copy";
    });
    const q = el.querySelector<HTMLInputElement>(".fl-q")!;
    let wait = 0;
    q.addEventListener("input", () => { clearTimeout(wait); wait = window.setTimeout(() => this.setFilter(q.value), 120); });
    q.addEventListener("keydown", e => {
      if (e.key === "Escape" && q.value) { e.stopPropagation(); e.preventDefault(); this.setFilter(""); }
      else if (e.key === "ArrowDown" || e.key === "Enter") { e.preventDefault(); clearTimeout(wait); if (q.value !== this.filter) this.setFilter(q.value); this.focusIn(); }
    });
    // keys pressed in the panel are not the model's: F does not fit the view, Delete deletes nothing
    el.addEventListener("keydown", e => {
      if ((e.target as HTMLElement).closest(".fl-row")) this.key(e);
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !/^F\d+$/.test(e.key)) e.stopPropagation();
    });
  }

  private key(e: KeyboardEvent) {
    const i = this.rows.findIndex(r => r.node.path === this.sel), r = this.rows[i];
    if (!r) return;
    const go = (k: number) => { const to = this.rows[Math.max(0, Math.min(this.rows.length - 1, k))]; if (to) this.pick(to.node.path, true); };
    const page = Math.max(1, Math.floor(this.el.querySelector(".fl-body")!.clientHeight / 26) - 1);
    if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { const b = this.rowEl(this.sel)!.getBoundingClientRect(); this.rowMenu(r.node, b.left + 24, b.bottom); }
    else if (e.ctrlKey || e.metaKey || e.altKey) return;
    else if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(this.rows.length - 1);
    else if (e.key === "PageDown") go(i + page);
    else if (e.key === "PageUp") go(i - page);
    else if (e.key === "ArrowRight") { if (r.node.dir) { if (r.open) go(i + 1); else void this.fold(r.node, true); } }
    else if (e.key === "ArrowLeft") { if (r.node.dir && r.open && !this.filter) void this.fold(r.node, false); else if (r.node.parent?.path) this.pick(r.node.parent.path, true); }
    else if (e.key === "Enter" || (e.key === " " && r.node.dir)) void this.open(r.node);
    else if (e.key.length === 1 && e.key !== " ") {
      // typing goes to the next name that starts so
      const now = Date.now(), ch = e.key.toLowerCase();
      this.typed = now - this.typed.at < 800 ? { text: this.typed.text + ch, at: now } : { text: ch, at: now };
      const w = this.typed.text, from = w.length > 1 ? i : i + 1;
      for (let k = 0; k < this.rows.length; k++) { const j = (from + k) % this.rows.length; if (this.rows[j].node.name.toLowerCase().startsWith(w)) { go(j); break; } }
    } else return;
    e.preventDefault();
  }

  /** What the tests read. */
  get now() { return { state: this.state, folder: this.root?.name ?? null, rows: this.rows.map(r => r.node.path), sel: this.sel, open: [...this.opened.keys()], filter: this.filter, all: this.all, searching: this.searching }; }
}
