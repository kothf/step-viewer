// The Vault tab (FR-PDM-002, 080): create or open a vault, list its files with their state, version and lock,
// and the commands Check out, Check in, Undo check-out, Get latest, History (open a version, roll back),
// Add files, Save the open part to the vault, the audit trail and the integrity check.
import { extOf, sameType, viewKind, type ViewKind } from "./fileKinds";
import { showFile, VIEW_HTML } from "./fileView";
import { resultsOf } from "../sim/resultsFile";
import { chev, icon } from "../icons";
import { askFile } from "../pickFile";
import { menuIcon } from "../menuIcons";
import { tApp } from "../desktop";
import { loadRussian, onLangChange, t, tAs } from "../i18n";
import { confirmModal, storage, toast, trapFocus } from "../ui";
import { unzipLimited, zip } from "../model/zip";
import { packPart } from "../model/file";
import type { PartDoc } from "../model/types";
import { embeddedParts, resolveRel } from "./codec";
import { geomComparable, geometryCompare, geomRows, mountDiffView } from "./geomCompare";
import { folderHandle, forgetFolder, rememberFolder, vaultFolders } from "./folders";
import type { RecentVault } from "../recent";
import { fsaDir, MOVED_ON, Vault, VaultError, type FileRec, type Msg, type RefRec, type Resolve, type SearchQuery, type TreeNode, type VDir, STORE } from "./vault";
import { PASSWORD_MIN } from "./accounts";
import { cloud, CLOUD_COMPUTER, CloudError, cloudSize, copyToCloud } from "./cloud";
import { bindCloudLine, cloudDlg, cloudLine, connectDlg, roomHtml } from "./cloudUi";
import { englishError, vaultIntro, type VaultIntro } from "../script/vaultApi";
import { chipText, readSentence, relaxCounts, searchOf, smartContext } from "./smartSearch";
import { hasLoose, withoutChip, type QueryChip } from "../ai/vaultQuery";
import { loadConfig, notReady } from "../ai/config";
import { defaultWorkflow, PART_NUMBER, ROLES, WIP, type CardField, type Role, type Workflow } from "./workflow";

/**
 * What ties an open document to its vault file: Save writes the working copy through it, only while the file
 * is checked out here. `label` and `readOnly` are read when used, so a parked document tab stays up to date.
 */
export interface VaultTie {
  /** The vault file's id. */
  id: string;
  readonly label: string;
  /** What the label means, one line per part (the header's tooltip). */
  readonly hint?: string;
  readonly readOnly: boolean;
  /** Why it is read-only, for the read-only bar ("" when it is not). */
  readonly why?: string;
  /** Whether Check out would work now (the read-only bar offers it only then). */
  readonly canCheckOut?: boolean;
  save(bytes: Uint8Array): Promise<void>;
  checkOut(): Promise<void>;
}
/** The live document a vault can keep: a part, an assembly or a drawing. */
export interface VaultDoc {
  name: string;
  kind: "part" | "assembly" | "drawing";
  tie: VaultTie | null;
  /** The document as saved. */
  bytes(): Promise<Uint8Array | null>;
  /** Ties the document to a vault file (null unties it). */
  setVault(v: VaultTie | null): void;
  markSaved(): void;
}
export interface VaultHost {
  /** Opens bytes as a document (a part, or any file the viewer reads); `replace`: in the live document's tab. */
  open(name: string, data: Uint8Array, replace?: boolean): Promise<void>;
  /** Shows the document tab that holds this vault file, if one does (true when it was found). */
  show?(id: string): Promise<boolean>;
  /** The live part, assembly or drawing, if any. */
  doc(): VaultDoc | null;
  /** A part or assembly was just saved to the vault: its open drawings go in beside it. */
  added?(id: string): Promise<void>;
  /** A small PNG of the live document's view (the explorer's preview), or null when nothing is shown. */
  thumb?(): Promise<Uint8Array | null>;
  /**
   * A board's thermal package (a ZIP) found beside the model file just opened (FRS-thermal FR-TPKG-006): shown on
   * that model. True when it was a package and went on.
   */
  pair?(name: string, data: Uint8Array): Promise<boolean>;
  /** A vault file was just opened: File ▸ recent documents remembers it with its vault. */
  recent?(name: string, data: Uint8Array, ref: RecentVault): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const fmtDate = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
/** A vault message in the interface language. */
const tm = (m: Msg) => t(m.key, m.p);
/** State, transition and role names: the default workflow's are translated, a user's own are shown as typed (FR-PDM-083). */
const tn = (s: string) => (s === WIP ? tAs("Draft", "Draft (lifecycle state)") : t(s));
// History and notification lines in words (the log keeps its short action names; the audit table and CSV show those).
const EVENT_WORDS: Record<string, [string, string]> = {
  "add": ["Added as version {v}", "Added"], "check in": ["Checked in as version {v}", "Checked in"],
  "check out": ["Checked out version {v}", "Checked out"], "undo check out": ["Check-out undone", "Check-out undone"],
  "get latest": ["Got version {v}", "Got the latest version"], "roll back": ["Rolled back to version {v}", "Rolled back"],
  "transition": ["State changed (version {v})", "State changed"], "delete": ["Moved to the recycle bin", "Moved to the recycle bin"],
  "restore": ["Restored from the recycle bin", "Restored from the recycle bin"],
};
const eventText = (action: string, v?: number): string => {
  const w = EVENT_WORDS[action];
  if (w) return v ? t(w[0], { v }) : t(w[1]);
  const s = t(action);
  return (s.charAt(0).toUpperCase() + s.slice(1)) + (v ? ` v${v}` : "");
};
const errText = (e: unknown) => (e instanceof VaultError ? t(e.key, e.params) : t("Vault error: {err}", { err: (e as Error).message }));
const download = (name: string, data: BlobPart, type: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
const csvOf = (rows: (string | number)[][]) => rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\n");
const fmtSize = (n: number) => (n >= 1024 ** 3 ? cloudSize(n) : n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 ** 2).toFixed(1)} MB`);

/** A list filter chip (FR-PDM-080). */
type Chip = "all" | "part" | "assembly" | "drawing" | "other" | "mine" | "behind";
const CHIPS: [Chip, string][] = [["all", "All"], ["part", "Parts"], ["assembly", "Assemblies"], ["drawing", "Drawings"], ["other", "Other files"], ["mine", "Checked out to me"], ["behind", "Behind"]];
/** Sort key that puts a folder's files after the files above it and keeps subfolders together. */
const folderKey = (p: string) => { const i = p.lastIndexOf("/"); return i < 0 ? `\u0000${p.toLowerCase()}` : `${p.slice(0, i).toLowerCase()}/\u0000${p.slice(i + 1).toLowerCase()}`; };

type PickerWindow = Window & { showDirectoryPicker?: (o?: unknown) => Promise<FileSystemDirectoryHandle> };

/** The browser workspace: one folder per vault under `mcad-vaults/` in the origin's private file system. */
async function workspace(): Promise<VDir | null> {
  const nav = navigator.storage as StorageManager & { getDirectory?: () => Promise<FileSystemDirectoryHandle> };
  if (!nav?.getDirectory) return null;
  try { return await fsaDir(await nav.getDirectory()).dir("mcad-vaults", true); } catch { return null; }
}

// When a Vault menu item was last used: a dialog that opens after an await no longer sees the item as its opener.
let menuUsed = -1e9;
if (typeof document !== "undefined") document.addEventListener("pointerdown", e => { if ((e.target as Element | null)?.closest?.("#vault-menu")) menuUsed = performance.now(); }, true);
if (typeof document !== "undefined") document.addEventListener("keydown", e => { if ((e.target as Element | null)?.closest?.("#vault-menu")) menuUsed = performance.now(); }, true);

type VaultPlace = RecentVault["where"];

export class VaultPanel {
  vault: Vault | null = null;
  private files: FileRec[] = [];
  private state = new Map<string, Awaited<ReturnType<Vault["status"]>>>();
  private sel: string | null = null;
  /**
   * The ties this panel handed out, by the vault they belong to (`vaultKey`). A tie outlives closing its vault, a log
   * out and opening another vault: its document reads "vault closed" and stays read-only, and is the vault's again once
   * that vault is open (with a user logged in).
   */
  private ties = new WeakMap<VaultTie, string>();
  /** Which vault is open: where it lives and its folder name. */
  private vaultKey(): string | null { return this.vault ? `${this.where}:${this.vault.root.name}` : null; }
  /** Whether a tie belongs to the open vault. */
  private ours(tie: VaultTie | null | undefined): tie is VaultTie { return !!tie && !!this.vault && this.ties.get(tie) === this.vaultKey(); }
  /** Whether a tie is one of this panel's (from the open vault or one closed since). */
  private panelTie(tie: VaultTie | null | undefined): tie is VaultTie { return !!tie && this.ties.has(tie); }
  /** The vault file the live document came from. */
  get openId(): string | null { const tie = this.app.doc()?.tie; return this.ours(tie) ? tie.id : null; }
  /** The live document's vault file with its lock state, for the Vault menu. */
  get openFileState() {
    const id = this.openId, f = id ? this.files.find(x => x.id === id) : undefined;
    return f ? { file: f, mine: !!this.state.get(f.id)?.mine, canCheckOut: !f.checkout && !!this.vault?.stateOf(f.state).checkout } : null;
  }
  /** The live document's name when a vault can keep it. */
  get docName() { return this.app.doc()?.name ?? null; }
  /** Puts the cursor in the new vault's name box (no vault open). */
  focusName() { this.host.querySelector<HTMLInputElement>("#v-name")?.focus(); }
  /** The file picker of Add files (a vault is open). */
  pickFiles() { this.host.querySelector<HTMLInputElement>("#v-files")?.click(); }
  /** Import vault ZIP… from the Vault menu (the start screen's file input). */
  pickZip() { this.host.querySelector<HTMLInputElement>("#v-zip")?.click(); }
  /** Called when the vault opens, closes or its files change (the Vault menu's button follows). */
  onChange: (() => void) | null = null;
  /** More listeners of the same changes (the Vault explorer). */
  readonly listeners = new Set<() => void>();
  private changed() { this.onChange?.(); for (const fn of this.listeners) fn(); }
  /** The vault's files (not in the recycle bin), as last read. */
  get fileList(): readonly FileRec[] { return this.files; }
  /** A file's badge facts (checked out here, modified, no local copy), as last read. */
  statusOf(id: string) { return this.state.get(id); }
  /** The file uses older versions of what it references (FR-PDM-022). */
  behindOf(id: string) { return this.behindList.find(b => b.id === id) ?? null; }
  /** Notifications since the last visit. */
  get unseenCount() { return this.unseen; }
  /** Opens the Vault explorer (the side panel's button). */
  onExplorer: (() => void) | null = null;
  /** Search results shown instead of all files (FR-PDM-042), with what was searched. */
  private found: { ids: Set<string>; label: string } | null = null;
  /**
   * What a typed sentence was read into (FRS-ai FR-AI-090..092): its chips (shown unless all are loose words), and
   * with nothing found, how many files dropping each chip would find; `by` says who read it.
   */
  private smart: { text: string; chips: QueryChip[]; relax: { key: string; label: string; n: number }[]; by: "rules" | "ai"; asking?: AbortController; err?: string; dropped?: string[] } | null = null;
  /** Users whose check-out of the selected file lost to an earlier one (FR-PDM-071). */
  private conflicts: string[] = [];
  /** Notifications since the last visit (FR-PDM-061). */
  private unseen = 0;
  /** Assemblies and drawings checked in against older versions of what they use (FR-PDM-022). */
  private behindList: Awaited<ReturnType<Vault["behind"]>> = [];
  /** Files picked with Ctrl/Shift+click besides `sel` (the anchor); empty = only `sel`. */
  private picked = new Set<string>();
  /** The selected files: the Ctrl/Shift picks, else the one selected file. */
  get selected(): string[] {
    const live = new Set(this.files.map(f => f.id));
    if (this.picked.size > 1) return this.files.filter(f => this.picked.has(f.id)).map(f => f.id);
    return this.sel && live.has(this.sel) ? [this.sel] : [];
  }
  /** The rows in the order shown (search results or all files). */
  private get shownFiles() {
    const base = this.found ? this.files.filter(f => this.found!.ids.has(f.id)) : this.files;
    const keep = this.chipTest(this.filter);
    const sorted = base.filter(keep).sort((a, b) => { const x = folderKey(a.path), y = folderKey(b.path); return x < y ? -1 : x > y ? 1 : 0; });
    // Release files sit right under the file they were made from when both are listed in one folder.
    const dir = (p: string) => p.slice(0, Math.max(0, p.lastIndexOf("/")));
    const src = (f: FileRec) => { const o = f.outputOf && sorted.find(x => x.id === f.outputOf!.id); return o && dir(o.path) === dir(f.path) ? o : undefined; };
    const out = sorted.filter(f => !src(f));
    for (const f of sorted) { const o = src(f); if (o) { let k = out.indexOf(o) + 1; while (k < out.length && out[k].outputOf?.id === o.id) k++; out.splice(k, 0, f); } }
    return out;
  }
  /** The shown rows not inside a folded folder (the order Shift+click and Ctrl+A go by). */
  private get visibleFiles() { return this.shownFiles.filter(f => !this.folded(f.path)); }

  // ---------- folders and filter chips in the list ----------

  /** Which files a filter chip keeps. */
  private filter: Chip = "all";
  private chipTest(c: Chip): (f: FileRec) => boolean {
    switch (c) {
      case "part": case "assembly": case "drawing": return f => f.kind === c;
      case "other": return f => f.kind !== "part" && f.kind !== "assembly" && f.kind !== "drawing";
      case "mine": return f => !!this.state.get(f.id)?.mine;
      case "behind": { const ids = new Set([...this.behindList.map(b => b.id), ...this.outdatedCopies.map(x => x.id)]); return f => ids.has(f.id); }
      default: return () => true;
    }
  }
  /** Folded folders of this vault (kept per vault in this browser). */
  private closedDirs = new Set<string>();
  private get closedKey() { return `mc:vaultFolded:${this.vault?.info.name ?? ""}`; }
  private loadClosed() { try { this.closedDirs = new Set(JSON.parse(storage.get(this.closedKey) || "[]") as string[]); } catch { this.closedDirs = new Set(); } }
  private folded(path: string) { const parts = path.split("/").slice(0, -1); return parts.some((_x, i) => this.closedDirs.has(parts.slice(0, i + 1).join("/"))); }
  toggleFolder(dir: string, open?: boolean) {
    if (open ?? this.closedDirs.has(dir)) this.closedDirs.delete(dir); else this.closedDirs.add(dir);
    storage.set(this.closedKey, JSON.stringify([...this.closedDirs]));
    // A folded folder's files leave the selection.
    if (this.folded(this.sel ?? "") || this.selected.some(id => this.folded(this.rec(id).path))) {
      const keep = this.selected.filter(id => !this.folded(this.rec(id).path));
      this.picked = keep.length > 1 ? new Set(keep) : new Set();
      if (this.sel && this.folded(this.rec(this.sel).path)) this.sel = keep[0] ?? null;
    }
  }

  /** A click on a row: plain = that file, Ctrl/Cmd = add or remove it, Shift = the run from the anchor (FR-PDM-080). */
  pick(id: string, how: { ctrl?: boolean; shift?: boolean } = {}) {
    const order = this.visibleFiles.map(f => f.id);
    if (how.shift && this.sel && order.includes(this.sel)) {
      const a = order.indexOf(this.sel), b = order.indexOf(id);
      const run = order.slice(Math.min(a, b), Math.max(a, b) + 1);
      this.picked = new Set(how.ctrl ? [...this.selected, ...run] : run);
    } else if (how.ctrl) {
      const now = new Set(this.selected);
      if (now.has(id)) now.delete(id); else now.add(id);
      this.picked = now;
      this.sel = now.has(id) ? id : [...now][0] ?? null;
    } else {
      this.picked = new Set();
      this.sel = id;
    }
    if (this.picked.size <= 1) { if (this.picked.size === 1) this.sel = [...this.picked][0]; this.picked = new Set(); }
    this.conflicts = [];
  }

  /** Every file shown (Ctrl+A in the list), or none. */
  pickAll(on = true) {
    const ids = on ? this.visibleFiles.map(f => f.id) : [];
    this.picked = ids.length > 1 ? new Set(ids) : new Set();
    this.sel = on ? (this.sel && ids.includes(this.sel) ? this.sel : ids[0] ?? null) : null;
  }

  constructor(private host: HTMLElement, private app: VaultHost) {
    void this.render();
    // Interpolated text (revision labels, counts) is rebuilt in the new language.
    onLangChange(() => { if (this.vault) void this.render(); });
    void this.startCard();
    // Leaving the page with changed files still checked out here: the browser asks first.
    window.addEventListener("beforeunload", e => { if (this.pendingCheckIns.length) e.preventDefault(); });
    // A vault on a shared folder changes under us: coming back to the window reads the other computers' check-ins and locks.
    const back = () => { if (document.visibilityState === "visible") void this.refreshShared(); };
    window.addEventListener("focus", back);
    document.addEventListener("visibilitychange", back);
    // The cloud: its vaults are listed on the start screen, and a vault that lost its connection comes back by itself.
    let was = cloud().state, list = "";
    cloud().listeners.add(() => {
      const now = cloud().state, names = JSON.stringify([now, cloud().me?.vaults.map(v => v.name)]);
      if (now === "ok" && was !== "ok" && this.vault && this.where === "cloud") void this.refresh();
      if (now === "offline" && was !== "offline") this.reconnect();
      if (!this.vault && names !== list) { void this.render(); this.onChange?.(); void this.startCard(); }
      was = now; list = names;
    });
    window.addEventListener("online", () => { if (cloud().state === "offline") void cloud().refresh().catch(() => {}); });
  }

  /** Asks the cloud again, less and less often, until it answers. */
  private reconnect(ms = 5000) {
    setTimeout(() => { if (cloud().state === "offline") void cloud().refresh().catch(() => this.reconnect(Math.min(60_000, ms * 1.6))); }, ms);
  }

  private sharedAt = 0;
  /** Shared vault read again when the window comes back, at most every 2 s, never under a field being typed in. */
  private async refreshShared() {
    const v = this.vault;
    if (!v?.info.shared || v.locked || Date.now() - this.sharedAt < 2000) return;
    const a = document.activeElement;
    if (a instanceof HTMLElement && this.host.contains(a) && a.matches("input, textarea, select")) return;
    if (document.querySelector("dialog[open]")) return;
    this.sharedAt = Date.now();
    await this.refresh().catch(() => {});
  }

  /**
   * Reopen last vault (FR-PDM-002): the start card offers the vault used last while none is open: its folder
   * (the browser may ask for access again) or the browser vault of that name.
   */
  async startCard() {
    const card = document.getElementById("empty-more");
    if (!card) return;
    let row = card.querySelector<HTMLElement>(".empty-vault");
    const name = storage.get("mc:lastVault"), where = storage.get("mc:lastVaultWhere") || "browser";
    let open: (() => void) | null = null;
    if (!this.vault && name) {
      if (where === "folder" && this.foldersOk) {
        const f = (await vaultFolders()).find(x => x.name === name);
        if (f) open = () => void this.openFolder(f.key);
      } else if (where === "cloud") {
        if (cloud().url) open = () => void this.openCloud(name);
      } else if (where === "browser" && (await this.browserVaults()).includes(name)) open = () => void this.openInBrowser(name).catch(e => toast(t((e as Error).message), true));
    }
    if (!open || this.vault || !name) { row?.remove(); return; }
    if (!row) { row = document.createElement("div"); row.className = "row empty-vault"; card.appendChild(row); }
    row.innerHTML = `<button class="btn small" id="empty-vault" title="${esc(t("Open the vault you used last"))}">${esc(t("Reopen vault {name}", { name }))}</button>`;
    row.querySelector("button")!.addEventListener("click", () => { open!(); document.getElementById("t-vault")?.click(); });
  }

  /** Files checked out here whose local copy differs from the latest version (changes not checked in). */
  get pendingCheckIns() { return this.files.filter(f => { const st = this.state.get(f.id); return st?.mine && st.modified; }); }

  /**
   * Closing a document that is checked out to you (a check-in reminder): Check in…, Undo check-out when nothing
   * changed, keep it checked out, or cancel the close. False = do not close.
   */
  async closeReminder(tie: VaultTie | null | undefined, unsaved = false): Promise<boolean> {
    if (!this.vault || !this.ours(tie) || !this.isMine(tie.id) || !this.files.some(f => f.id === tie.id)) return true;
    const f = this.rec(tie.id), changed = unsaved || !!this.state.get(f.id)?.modified;
    const d = this.dialog(t("Still checked out"), `<p>${esc(changed ? t("{name} is checked out to you with changes that are not checked in. Check it in so others get them?", { name: f.path }) : t("{name} is still checked out to you, with no changes. Release it?", { name: f.path }))}</p>`,
      [[t("Cancel"), "cancel"], [t("Keep checked out"), "keep"], changed ? [t("Check in…"), "ci"] : [t("Undo check-out"), "undo"]]);
    const a = await d.done;
    if (a === "ci") { await this.checkIn(f.id); return true; }
    if (a === "undo") { await this.run(() => this.vault!.undoCheckOut(f.id)); return true; }
    return a === "keep";
  }

  /** Close vault, after a reminder when changed files are still checked out here. */
  async closeVault() {
    const left = this.pendingCheckIns;
    if (left.length) {
      const d = this.dialog(t("Changes not checked in"), `<p>${esc(t("These files are checked out to you with changes that are not checked in:"))}</p>${this.pathList(left.map(f => f.id))}<p class="muted">${esc(t("They stay checked out and keep their changes in the vault folder; open the vault again to check them in."))}</p>`,
        [[t("Cancel"), "cancel"], [t("Close vault"), "close"], [t("Check in…"), "ci"]]);
      const a = await d.done;
      if (a === "ci") { await this.checkInMany(left.map(f => f.id)); return; }
      if (a !== "close") return;
    }
    this.close();
  }

  /** The vault's user: the logged-in account in a vault with accounts, else the name kept in this browser. */
  get user() { return this.vault?.secured || this.vault && this.where === "cloud" ? this.vault.user : storage.get("mc:vaultUser") || "User"; }
  private get computer() {
    let c = storage.get("mc:computer");
    if (!c) { c = `Browser-${Math.random().toString(36).slice(2, 6)}`; storage.set("mc:computer", c); }
    return c;
  }

  // ---------- opening ----------

  /** New vault from the start form: the name is checked at its field (an empty or taken name makes nothing). */
  private async newBrowserVault() {
    const inp = this.host.querySelector<HTMLInputElement>("#v-name"), err = this.host.querySelector<HTMLElement>("#v-name-err");
    if (!inp) return;
    const name = inp.value.trim(), safe = name.replace(/[\\/:*?"<>|]/g, "_");
    const ws = await workspace();
    const taken = !!name && !!ws && (await ws.list()).some(e => e.kind === "dir" && e.name.toLowerCase() === safe.toLowerCase());
    const msg = !name ? t("Type a name for the vault, for example the project's name") : taken ? t("A vault called {name} is here already: open it from the list above, or choose another name", { name: safe }) : "";
    if (err) { err.textContent = msg; err.hidden = !msg; }
    if (msg) inp.setAttribute("aria-invalid", "true"); else inp.removeAttribute("aria-invalid");
    if (msg) { inp.focus(); return; }
    await this.createInBrowser(name).catch(e => toast(t((e as Error).message), true));
  }

  async createInBrowser(name: string) {
    const ws = await workspace();
    if (!ws) { toast(t("This browser has no private file system; pick a folder instead."), true); return; }
    const safe = name.trim().replace(/[\\/:*?"<>|]/g, "_") || "Vault";
    const dir = await ws.dir(safe, true);
    await this.use(await Vault.create(dir!, safe, this.user, this.computer));
    await this.keepStorage(true);
  }

  async openInBrowser(name: string) {
    const ws = await workspace();
    const dir = ws && await ws.dir(name, false);
    if (!dir) { toast(t("Vault not found."), true); return; }
    await this.use(await Vault.open(dir, this.user, this.computer));
  }

  /** Folder vaults need the File System Access API: Chrome, Edge and other Chromium browsers on a computer. */
  get foldersOk() { return !!(window as PickerWindow).showDirectoryPicker; }

  /**
   * A vault in a folder on disk (FR-PDM-002): the user picks the folder; `create` makes a new vault there,
   * else the vault in it is opened. A folder that already holds a vault is opened either way, and an
   * ordinary folder picked for Open can become a vault after a question.
   */
  async pickFolder(create: boolean) {
    const w = window as PickerWindow;
    if (!w.showDirectoryPicker) { toast(t("A vault in a folder needs Chrome or Edge on a computer. In this browser, use a browser vault and Export ZIP for backups."), true); return; }
    let h: FileSystemDirectoryHandle;
    try { h = await w.showDirectoryPicker({ mode: "readwrite", id: "mc-vault" }); } catch { return; }
    const dir = fsaDir(h);
    try {
      const has = !!(await dir.dir(STORE, false));
      if (!has && !create && !await confirmModal(t("The folder {name} holds no vault yet. Create a vault in it?", { name: h.name }), t("Create vault"))) return;
      await this.use(has ? await Vault.open(dir, this.user, this.computer) : await Vault.create(dir, h.name, this.user, this.computer), "folder");
      if (has && create) toast(t("This folder already held a vault: it is open now."));
      await rememberFolder(h);
      // A new vault in a project folder offers the files already there.
      if (!has) await this.addFolderFiles(true);
    } catch (e) { toast(errText(e), true); }
  }

  /** Opens a vault folder used before; the browser may ask for access to the folder again. */
  async openFolder(key: string) {
    const h = await folderHandle(key);
    if (h === "denied") { toast(t("The browser was not allowed to use that folder."), true); return; }
    if (!h) { toast(t("That folder is no longer in the list."), true); return; }
    try {
      await this.use(await Vault.open(fsaDir(h), this.user, this.computer), "folder");
      await rememberFolder(h);
    } catch (e) {
      toast(errText(e), true);
      // A folder that was moved or deleted leaves the list.
      if ((e as Error).name === "NotFoundError") await forgetFolder(key);
    }
  }

  /** The browser vaults' names. */
  async browserVaults() {
    const ws = await workspace();
    return ws ? (await ws.list()).filter(e => e.kind === "dir").map(e => e.name).sort() : [];
  }

  /** Where the open vault lives: a folder on disk, this browser's storage or the user's own server (the Vault menu's Switch to leaves it out). */
  where: VaultPlace = "browser";

  // ---------- cloud vaults (cloud.ts) ----------

  /** The open cloud vault's name, or null. */
  openCloudName() { return this.vault && this.where === "cloud" ? this.vault.root.name : null; }

  /** Signed in to the cloud, asking when it is not; false when the user cancelled. */
  private async cloudReady() { const c = cloud(); return (c.state !== "none" && c.state !== "signedout") || connectDlg(this); }

  /** Connect a cloud vault… from the menu or the start screen: straight on to the vault when there is just one. */
  async connectCloud() {
    if (!await connectDlg(this)) return;
    const list = cloud().me?.vaults ?? [];
    if (this.vault) return;
    if (list.length === 1) await this.openCloud(list[0].name);
    else if (list.length) await cloudDlg(this);
    else await this.newCloudVault();
  }
  cloudDlg() { return cloudDlg(this); }

  async openCloud(name: string) {
    const c = cloud();
    try {
      if (!await this.cloudReady()) return;
      const me = c.me ?? await c.refresh();
      await this.use(await Vault.open(c.dir(name), me.name, CLOUD_COMPUTER), "cloud");
    } catch (e) {
      // Signed out meanwhile (another device did it, or it was not used for long): sign in and go on.
      if (e instanceof CloudError && e.kind === "signedout") { if (await connectDlg(this)) await this.openCloud(name); return; }
      if (e instanceof CloudError && e.kind === "gone") void c.refresh().catch(() => {});
      toast(errText(e), true);
    }
  }

  /** Asks for a cloud vault's name and makes it; a name the server refuses is said at the field. Null when cancelled. */
  private async makeCloud(title: string, value: string, text = "", label = t("Create vault")): Promise<{ name: string } | null> {
    const d = this.dialog(title, `${text}<label class="v-lbl" for="cl-name">${esc(t("Vault name"))}</label><input id="cl-name" class="cl-url" value="${esc(value)}" maxlength="60" autofocus translate="no" aria-describedby="cl-name-err" /><p class="field-err" id="cl-name-err" role="alert" hidden></p>`, [[t("Cancel"), "cancel"], [label, "ok"]]);
    const inp = d.el.querySelector<HTMLInputElement>("#cl-name")!, err = d.el.querySelector<HTMLElement>("#cl-name-err")!, ok = d.el.querySelector<HTMLButtonElement>('button[value="ok"]')!;
    d.el.classList.add("cl-dlg");
    let made: string | null = null;
    const go = async () => {
      if (ok.disabled) return;
      const name = inp.value.trim();
      let msg = name ? "" : t("Type a name for the vault, for example the project's name");
      if (name) {
        ok.classList.add("busy"); ok.disabled = true;
        try { made = await cloud().create(name); d.el.close("ok"); return; } catch (e) { msg = errText(e); }
        ok.classList.remove("busy"); ok.disabled = false;
      }
      err.textContent = msg; err.hidden = false;
      inp.setAttribute("aria-invalid", "true");
      inp.focus();
    };
    d.el.querySelector("form")!.addEventListener("submit", e => { if (((e as SubmitEvent).submitter as HTMLButtonElement | null)?.value !== "cancel") { e.preventDefault(); void go(); } });
    inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); void go(); } });
    await d.done;
    return made === null ? null : { name: made };
  }

  async newCloudVault() {
    if (!await this.cloudReady()) return;
    const v = await this.makeCloud(t("New cloud vault"), "");
    if (!v) return;
    try { await this.use(await Vault.create(cloud().dir(v.name), v.name, cloud().me!.name, CLOUD_COMPUTER, true), "cloud"); }
    catch (e) { toast(errText(e), true); }
  }

  /** Copies the open vault, with all its versions and history, into a new cloud vault and opens that one. */
  async copyToCloud() {
    const v = this.vault;
    if (!v || this.where === "cloud" || !await this.cloudReady()) return;
    const c = cloud(), was = { user: v.user, computer: v.computer };
    let made = "", d: ReturnType<VaultPanel["dialog"]> | null = null;
    try {
      const me = await c.refresh(), entries = await v.exportEntries(false);
      const kept = (await v.storage()).reduce((a, x) => a + x.bytes, 0);
      if (kept > me.limit - me.used) { toast(t("{name} needs {size}, and the cloud has {free} left. Purge old versions first, or make room in the cloud.", { name: v.info.name, size: cloudSize(kept), free: cloudSize(Math.max(0, me.limit - me.used)) }), true); return; }
      const n = await this.makeCloud(t("Copy vault to the cloud"), v.root.name, `<p class="muted">${esc(t("All versions and the history go along ({size}). This vault stays where it is; the two are separate from then on.", { size: cloudSize(kept) }))}</p>`, t("Copy vault"));
      if (!n) return;
      made = n.name;
      let stop = false;
      d = this.dialog(t("Copying to the cloud"), `<p id="cl-prog" role="status"></p><progress class="cl-prog" max="1" value="0" aria-labelledby="cl-prog"></progress>`, [[t("Stop copying"), "cancel"]]);
      d.el.classList.add("cl-dlg");
      const el = d.el, line = el.querySelector("#cl-prog")!, bar = el.querySelector("progress")!;
      void d.done.then(a => { if (a !== "done") stop = true; });
      await copyToCloud(c.dir(made), entries, was, me.name, (i, all) => {
        if (stop) throw new VaultError("Copying was stopped. Nothing was left in the cloud.");
        line.textContent = t("{i} of {n} files", { i, n: all });
        bar.value = i / all;
      });
      el.close("done");
      const cv = await Vault.open(c.dir(made), me.name, CLOUD_COMPUTER);
      made = "";
      await this.use(cv, "cloud");
      void c.refresh().catch(() => {});
    } catch (e) {
      if (d?.el.open) d.el.close("done");
      // Half a copy is no vault: it goes, and nothing here has changed.
      if (made) await c.remove(made).then(id => c.destroy(id)).catch(() => {});
      toast(errText(e), true);
    }
  }

  /** Opens a vault given its directory (tests, and the folder picker). */
  async use(v: Vault, where: VaultPlace = "browser") {
    // vault search also reads a sentence written in Russian, whatever the interface language is
    void loadRussian();
    // A vault with user accounts opens after a log in (FR-PDM-037).
    if (v.locked && !(await this.loginDlg(v))) return;
    this.where = where;
    this.vault = v;
    this.sel = null;
    this.picked = new Set();
    this.filter = "all";
    this.loadClosed();
    storage.set("mc:lastVault", v.root.name);
    storage.set("mc:lastVaultWhere", where);
    await this.refresh();
    toast(t("Vault {name} is open", { name: v.info.name }), "success");
    // The start form that had the focus is gone: the first thing to do in the new vault takes it.
    const a = document.activeElement;
    if (!a || a === document.body || !a.isConnected || this.host.contains(a)) this.host.querySelector<HTMLElement>('[data-a="add"]')?.focus();
    if (where === "browser") void this.keepStorage(false);
  }

  /**
   * A browser vault lives in the site's storage, which browsers may clear when space runs short (Firefox and Safari
   * readily, unless the site's storage is persistent). Asks for persistent storage once per page; `warn` (a new
   * vault) says how to keep a backup when the browser refuses.
   */
  private storageAsked = false;
  private async keepStorage(warn: boolean) {
    const sm = navigator.storage;
    if (!sm?.persist || !sm.persisted || (this.storageAsked && !warn)) return;
    this.storageAsked = true;
    try {
      if (await sm.persisted() || await sm.persist()) return;
      if (warn) toast(t("This browser may clear its vaults when it runs short of space. Export ZIP in the vault's ⋯ menu keeps a backup."));
    } catch { /* not allowed here: nothing to do */ }
  }

  close() {
    this.vault = null;
    this.files = [];
    this.retie();
    void this.render();
    this.changed();
    void this.startCard();
  }

  async refresh() {
    try { await this.reload(); }
    catch (e) {
      // No connection or signed out: what was read last stays on screen, and the cloud line says so.
      if (!(e instanceof CloudError)) throw e;
      await this.render();
      this.changed();
    }
  }
  private async reload() {
    const v = this.vault;
    if (v) {
      if (this.where === "cloud") cloud().touch(4000);
      // Files and their status are swapped in together: a render while this runs sees the old pair, never a mix.
      const files = await v.files();
      const state = new Map<string, Awaited<ReturnType<Vault["status"]>>>();
      for (const f of files) state.set(f.id, await v.status(f));
      this.files = files;
      this.state = state;
      // The open part follows its file's lock and version.
      // (The tie reads the label and the lock when asked; setting it again redraws the title.)
      this.retie();
      this.conflicts = this.sel ? [...new Set((await v.lockConflicts(this.sel)).map(c => c.user))] : [];
      this.unseen = (await v.notifications(this.seenAt)).length;
      this.behindList = await v.behind().catch(() => []);
    }
    await this.render();
    this.changed();
    void this.startCard();
  }

  /** The live document's vault label and read-only bar drawn again (its tie reads the vault as it is now). */
  private retie() {
    const d = this.app.doc();
    if (d && this.panelTie(d.tie)) d.setVault(d.tie);
  }

  // ---------- commands ----------

  private rec(id: string) { return this.files.find(f => f.id === id)!; }

  private async run(work: () => Promise<unknown>) {
    try { await work(); } catch (e) { toast(errText(e), true); }
    await this.refresh();
  }

  async addFiles(list: File[], withParts?: boolean, folder = "") {
    const v = this.vault;
    if (!v) return;
    const dir = folder ? `${folder.replace(/\/+$/, "")}/` : "";
    const items = await Promise.all(list.map(async f => ({ name: dir + f.name, data: new Uint8Array(await f.arrayBuffer()) })));
    // A file of a name the vault has already goes in as its next version, if the person says so.
    const again: { id: string; name: string; data: Uint8Array }[] = [];
    let comment = "";
    for (const it of [...items]) {
      const f = this.files.find(x => !x.deleted && x.path.toLowerCase() === it.name.toLowerCase());
      if (f) { again.push({ id: f.id, name: f.path, data: it.data }); items.splice(items.indexOf(it), 1); }
    }
    if (again.length) {
      const d = this.dialog(t("Already in the vault"), `<p>${esc(t("The vault has a file of this name. Add yours as its new version?|The vault has files of these names. Add yours as their new versions?", { n: again.length }))}</p><ul class="v-log" translate="no">${again.map(x => `<li>${esc(x.name)}</li>`).join("")}</ul>${this.commentField(v)}`,
        [[t("Cancel"), "cancel"], ...(items.length ? [[t("Add only the new files"), "skip"] as [string, string]] : []), [t("Add new version|Add new versions", { n: again.length }), "ok"]]);
      d.el.querySelector('button[value="skip"]')?.setAttribute("formnovalidate", "");
      const a = await d.done;
      if (a === "skip") again.length = 0; else if (a !== "ok") return;
      comment = d.el.querySelector<HTMLTextAreaElement>('[name="comment"]')?.value ?? "";
    }
    const chosen = await this.embeddedOffer(items.map(it => ({ path: it.name, data: it.data })), items.map(it => it.name), withParts);
    if (!chosen) return;
    if (items.length + chosen.length > 3) toast(t("Adding {n} files to the vault…", { n: items.length + chosen.length }));
    await this.run(async () => {
      for (const p of chosen) await v.add(p.path, await packPart(p.doc as unknown as PartDoc, "MöbiusCAD vault", undefined, null, await resultsOf(p.doc as unknown as PartDoc)), "Added from an assembly");
      for (const it of items) await v.add(it.name, it.data);
      const n = items.length + chosen.length;
      if (n) toast(t("Added {n} file to the vault|Added {n} files to the vault", { n }), "success");
    });
    if (again.length) await this.putVersions(again, comment);
  }

  // ---------- ordinary files: view, download, new version (FR-PDM-004) ----------

  private async putVersions(list: { id: string; name: string; data: Uint8Array }[], comment: string) {
    const v = this.vault!, bad: string[] = [];
    let n = 0, same = 0, last = 0;
    for (const x of list) {
      const why = this.versionWhy(x.id);
      try { if (why) throw new VaultError(why); const k = await v.putVersion(x.id, x.data, comment); if (k) { n++; last = k; } else same++; } catch (e) { bad.push(`${x.name}: ${why || errText(e)}`); }
    }
    await this.refresh();
    if (n === 1 && list.length === 1) toast(t("{name}: version {n}", { name: list[0].name, n: last }), "success");
    else if (n) toast(t("Added a new version of {n} file|Added new versions of {n} files", { n }), "success");
    if (same) toast(same === list.length ? t("No changes: no new version") : t("{n} file is the same as in the vault: no new version|{n} files are the same as in the vault: no new versions", { n: same }));
    for (const b of bad) toast(b, true);
  }

  /** Why a file from the disk cannot become a version of this one now ("" = it can). */
  versionWhy(id: string): string {
    const f = this.rec(id), mine = this.isMine(id);
    if (f.checkout && !mine) return t("Checked out by {user}.", { user: f.checkout.user });
    if (!f.checkout && !this.canCheckOut(id)) return t("Read-only in this state");
    // A part, assembly or drawing on screen or being edited here is saved and checked in instead.
    if (["part", "assembly", "drawing"].includes(f.kind) && (mine || this.openId === id)) return t("This document is open or checked out here: save it and check it in instead.");
    return "";
  }

  /** Asks for a file and puts it in as the next version. */
  newVersion(id: string) {
    const f = this.rec(id), why = this.versionWhy(id);
    if (why) { toast(why, true); return; }
    const name = f.path.split("/").pop()!, ext = extOf(name);
    askFile(ext ? `.${ext}${ext === "jpg" ? ",.jpeg" : ext === "jpeg" ? ",.jpg" : ext === "step" ? ",.stp" : ext === "stp" ? ",.step" : ""}` : "", file => void (async () => {
      const v = this.vault;
      if (!v) return;
      if (!sameType(name, file.name)) { toast(t("{file} is another kind of file. A new version of {name} must be a .{ext} file.", { file: file.name, name, ext }), true); return; }
      const over = this.state.get(id)?.mine && this.state.get(id)?.modified;
      const r = await this.form(t("New version of {name}", { name }), `<p><span translate="no">${esc(file.name)}</span> · ${fmtSize(file.size)}</p>${over ? `<p class="v-warn">${esc(t("Your checked-out copy has changes that are not checked in. This file replaces them."))}</p>` : ""}${this.commentField(v)}`, t("Add version"));
      if (r) await this.putVersions([{ id, name: f.path, data: new Uint8Array(await file.arrayBuffer()) }], r.comment as string);
    })());
  }

  /** Saves files to the disk: one as it is, several in a ZIP with their folders. A file checked out here is its working copy. */
  async downloadFiles(ids: string[], version?: number) {
    const v = this.vault;
    if (!v || !ids.length) return;
    try {
      if (ids.length === 1) {
        const f = this.rec(ids[0]), name = f.path.split("/").pop()!;
        const data = version ? await v.versionBytes(f.id, version) : await this.bytesOf(f);
        download(version ? name.replace(/(\.[^.]+)?$/, ` (v${version})$1`) : name, data as BlobPart, "application/octet-stream");
      } else {
        const files: { name: string; data: Uint8Array }[] = [];
        for (const id of ids) { const f = this.rec(id); files.push({ name: f.path, data: await this.bytesOf(f) }); }
        download(`${v.info.name.replace(/[\\/:*?"<>|]/g, "_")}.zip`, (await zip(files)) as BlobPart, "application/zip");
      }
    } catch (e) { toast(errText(e), true); }
  }

  /** A PDF, a picture or a text in a window of the vault. */
  private async viewFile(f: FileRec, kind: ViewKind, data: Uint8Array, version?: number) {
    const name = f.path.split("/").pop()!, put = !version && !this.versionWhy(f.id);
    const d = this.dialog(version ? `${name} (v${version})` : name, VIEW_HTML(), [[t("Download"), "dl"], ...(put ? [[t("New version…"), "new"] as [string, string]] : []), [t("Close"), "cancel"]]);
    d.el.classList.add("v-view");
    d.el.querySelector('button[value="dl"]')!.addEventListener("click", e => { e.preventDefault(); void this.downloadFiles([f.id], version); });
    const free = showFile(d.el.querySelector<HTMLElement>(".fv")!, f.path, kind, data);
    void d.done.then(a => { void free.then(x => x()); if (a === "new") this.newVersion(f.id); });
    await free;
  }

  /**
   * FR-PDM-003: an assembly's parts that are not in the vault yet can go in as files of their own first, so the
   * assembly's references point at them. They go in the assembly's folder. Null: the user cancelled.
   */
  private async embeddedOffer(asms: { path: string; data: Uint8Array }[], coming: string[], withParts?: boolean): Promise<{ path: string; doc: Record<string, unknown> }[] | null> {
    const v = this.vault!;
    const base = (p: string) => p.split("/").pop()!.toLowerCase();
    const have = new Set([...this.files.map(f => base(f.path)), ...coming.map(base)]);
    const missing: { path: string; doc: Record<string, unknown> }[] = [];
    for (const it of asms) {
      if (!/\.mcadasm$/i.test(it.path)) continue;
      for (const p of await embeddedParts(it.data)) {
        const path = resolveRel(it.path, p.file) ?? p.file;
        if (have.has(base(path)) || missing.some(x => x.path.toLowerCase() === path.toLowerCase()) || await v.byPath(path)) continue;
        missing.push({ path, doc: p.doc });
      }
    }
    if (!missing.length || withParts === false) return [];
    if (withParts) return missing;
    const r = await this.form(t("Add to vault"), `<p>${esc(t("The assembly uses parts that are not in the vault. Add them as files too, so it can be opened with the latest versions?"))}</p><div class="v-pick">${missing.map((p, i) => `<label class="chk" translate="no"><input type="checkbox" name="p:${i}" checked /> ${esc(p.path)}</label>`).join("")}</div>`, t("Add"));
    return r ? missing.filter((_p, i) => r[`p:${i}`]) : null;
  }

  /**
   * Add the files already in the vault folder (FR-PDM-003): a vault made in a project folder takes its parts,
   * assemblies and drawings where they are, subfolders and all, instead of copies at the top.
   */
  async addFolderFiles(afterCreate = false) {
    const v = this.vault;
    if (!v) return;
    const paths = await v.untracked();
    if (!paths.length) { if (!afterCreate) toast(t("Every file in the vault folder is in the vault already.")); return; }
    const docs = paths.filter(p => /\.mcad(prt|asm|drw)$/i.test(p));
    const r = await this.form(t("Add the files in this folder"), `<p>${esc(afterCreate ? t("The folder already holds {n} file. Add it to the vault where it is?|The folder already holds {n} files. Add them to the vault where they are? Subfolders are kept.", { n: paths.length }) : t("{n} file in the vault folder is not in the vault yet. Add it where it is?|{n} files in the vault folder are not in the vault yet. Add them where they are? Subfolders are kept.", { n: paths.length }))}</p>
      <div class="row"><button type="button" class="btn small" data-all="1">${esc(t("Select all"))}</button><button type="button" class="btn small" data-all="0">${esc(t("Select none"))}</button>${docs.length && docs.length < paths.length ? `<button type="button" class="btn small" data-all="docs">${esc(t("Only MöbiusCAD documents"))}</button>` : ""}</div>
      <div class="v-pick">${paths.map((p, i) => `<label class="chk" translate="no"><input type="checkbox" name="f:${i}" checked /> ${esc(p)}</label>`).join("")}</div>`, t("Add"));
    if (!r) return;
    const picked = paths.filter((_p, i) => r[`f:${i}`]);
    if (!picked.length) return;
    const asms = (await Promise.all(picked.filter(p => /\.mcadasm$/i.test(p)).map(async p => ({ path: p, data: await v.working(p) })))).filter((x): x is { path: string; data: Uint8Array } => !!x.data);
    const extra = await this.embeddedOffer(asms, picked);
    if (!extra) return;
    if (picked.length + extra.length > 3) toast(t("Adding {n} files to the vault…", { n: picked.length + extra.length }));
    await this.run(async () => {
      for (const p of extra) await v.add(p.path, await packPart(p.doc as unknown as PartDoc, "MöbiusCAD vault", undefined, null, await resultsOf(p.doc as unknown as PartDoc)), "Added from an assembly");
      const added = await v.addInPlace(picked);
      const n = added.length + extra.length;
      toast(t("Added {n} file to the vault|Added {n} files to the vault", { n }), "success");
    });
  }

  /**
   * Save to vault (FR-PDM-003): the live part, assembly or drawing goes in as a new file at version 1, checked
   * out here so work goes on; from then on Save writes its working copy in the vault.
   */
  async saveOpenDoc(folder = "") {
    const v = this.vault, p = this.app.doc();
    if (!v) { toast(t("Open or create a vault first."), true); return; }
    if (!p) { toast(t("Open or create a part, an assembly or a drawing first."), true); return; }
    if (this.openId) { toast(t("This document is already in the vault."), true); return; }
    await this.run(async () => {
      const bytes = await p.bytes();
      if (!bytes) return;
      const f = await v.add(folder ? `${folder.replace(/\/+$/, "")}/${p.name}` : p.name, bytes, "Added");
      await v.checkOut(f.id);
      this.shown.set(f.id, 1);
      p.setVault(this.tie(f.id));
      void this.keepThumb(f.id, true);
      p.markSaved();
      this.sel = f.id;
      toast(t("{name} is in the vault, checked out to you", { name: p.name }), "success");
    });
    if (p.kind !== "drawing" && this.openId) await this.app.added?.(this.openId);
  }

  /**
   * A drawing of the vault file `modelId` goes into the vault beside it (same folder), checked out to the user;
   * returns its tie, or null when that file is not in the open vault. A name taken by another file gets " (2)"….
   */
  /** The open vault holds this file (not in the recycle bin). */
  has(id: string) { return this.files.some(x => x.id === id && !x.deleted); }

  async addBeside(modelId: string, name: string, bytes: Uint8Array): Promise<VaultTie | null> {
    const v = this.vault, m = this.files.find(x => x.id === modelId && !x.deleted);
    if (!v || !m) return null;
    const dir = m.path.includes("/") ? m.path.slice(0, m.path.lastIndexOf("/") + 1) : "";
    const base = name.split("/").pop()!, dot = base.lastIndexOf("."), stem = dot > 0 ? base.slice(0, dot) : base, ext = dot > 0 ? base.slice(dot) : "";
    let path = `${dir}${base}`;
    for (let k = 2; await v.byPath(path); k++) path = `${dir}${stem} (${k})${ext}`;
    const f = await v.add(path, bytes, "Added");
    await v.checkOut(f.id);
    this.shown.set(f.id, 1);
    await this.refresh();
    toast(t("{name} is in the vault beside {model}, checked out to you", { name: path, model: m.path }), "success");
    return this.tie(f.id);
  }

  /**
   * The open vault's file of a drawing's model: the part or assembly the vault drawing `drawingId` was checked in
   * against, else the file holding the document `docId`; null when the vault has neither.
   */
  async modelFile(drawingId: string | null, kind: "part" | "assembly", docId: string): Promise<string | null> {
    const v = this.vault;
    if (!v || v.locked) return null;
    const d = drawingId ? this.files.find(x => x.id === drawingId && !x.deleted) : undefined;
    const ref = d && v.latest(d).refs?.find(r => r.id && this.files.some(x => x.id === r.id && !x.deleted && x.kind === kind));
    if (ref) return ref.id;
    return (await v.fileOfDoc(docId, kind).catch(() => undefined))?.id ?? null;
  }

  /** The latest version of the vault's part with this document id (an inserted part follows it), or null. */
  async partBytes(docId: string): Promise<Uint8Array | null> {
    const id = await this.modelFile(null, "part", docId), v = this.vault;
    return id && v ? v.versionBytes(id, v.latest(this.rec(id)).n) : null;
  }

  /** Opens (or shows the tab of) the vault file `id`, components as checked in; true when it is on screen. */
  async openTied(id: string): Promise<boolean> {
    await this.openFile(id, undefined, "built");
    return this.openId === id;
  }

  /** The drawing's latest version as a PDF; one that is not released says so across every sheet (FR-PDM-036). */
  async pdfOf(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    try {
      toast(t("Making the PDF…"));
      const { drawingPdf } = await import("./outputs");
      const released = v.stateOf(f.state).released;
      const name = f.path.split("/").pop()!.replace(/\.[^.]+$/, "");
      const pdf = await drawingPdf(await v.versionBytes(id, v.latest(f).n), name, released ? undefined : t("NOT RELEASED"));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
      a.download = `${name}${f.revision ? `_rev${f.revision}` : ""}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } catch (e) { toast(errText(e), true); }
  }

  /** How to open an assembly's components (FR-PDM-022), or null when cancelled. */
  private async askResolve(refs: RefRec[] = []): Promise<Resolve | null> {
    // The components with newer versions than the ones the assembly was checked in with, so the choice is informed.
    const newer = refs.flatMap(r => { const c = this.files.find(x => x.id === r.id); return c && this.vault!.latest(c).n > r.version ? [`${c.path} · v${r.version} → v${this.vault!.latest(c).n}`] : []; });
    const note = newer.length ? `<p>${esc(t("{n} component has a newer version in the vault:|{n} components have newer versions in the vault:", { n: newer.length }))}</p><ul class="v-log" translate="no">${[...new Set(newer)].map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="muted">${esc(t("Every component is at its latest version."))}</p>`;
    const r = await this.form(t("Open assembly"), `${note}<label class="v-lbl">${esc(t("Components"))}<select name="mode" autofocus>${([["built", "As checked in"], ["latest", "Latest"], ["released", "Latest released"]] as const).map(([k, l]) => `<option value="${k}">${esc(t(l))}</option>`).join("")}</select></label><p class="muted">${esc(t("Latest and Latest released put those versions of the part files in place of the copies saved in the assembly."))}</p>`, t("Open"));
    return r ? r.mode as Resolve : null;
  }

  /** The version of each vault file that its open document shows (a tab may hold an older one). */
  private shown = new Map<string, number>();

  /** Opens a file; true when it is shown in a window of the vault instead of the app. */
  async openFile(id: string, version?: number, resolveAs?: Resolve, replace = false): Promise<boolean | void> {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    // A file open already is shown in its tab, not opened a second time; it is reloaded there only when the
    // vault has a newer version than the one on screen.
    if (!version && !replace && (this.openId === id || await this.app.show?.(id))) {
      if ((this.shown.get(id) ?? 0) >= v.latest(f).n) return;
      replace = true;
    }
    try {
      let data = version ? await v.versionBytes(id, version) : await v.working(f.path) ?? await v.versionBytes(id, v.latest(f).n);
      const name = f.path.split("/").pop()!;
      const view = viewKind(f.path, data);
      if (view) { await this.viewFile(f, view, data, version); return true; }
      // FR-PDM-022: an assembly whose parts are vault files opens as checked in, or with the latest (released) parts.
      const ver = version ? f.versions.find(x => x.n === version) : v.latest(f);
      if (f.kind === "assembly" && ver?.refs?.some(r => r.id) && (version || !f.checkout)) {
        const mode = resolveAs ?? await this.askResolve(ver.refs ?? []);
        if (!mode) return;
        if (mode !== "built") {
          const r = await v.resolvedBytes(id, ver.n, mode);
          data = r.bytes;
          toast(r.changed.length ? t("Opened with newer versions of: {files}", { files: r.changed.join(", ") }) : t("The parts are already the versions the assembly was checked in with."));
        }
      }
      // FR-TPKG-006: a board's thermal package opens with the STEP beside it, whichever of the two was opened
      const step = !version && !replace ? this.pairedStep(f) : null;
      if (step) await this.app.open(step.path.split("/").pop()!, await this.bytesOf(step));
      else await this.app.open(version ? name.replace(/(\.[^.]+)$/, ` (v${version})$1`) : name, data, replace && !version);
      const pkg = !version ? (step ? f : this.pairedPackage(f)) : null;
      if (pkg && this.app.pair) await this.app.pair(pkg.path.split("/").pop()!, pkg === f ? data : await this.bytesOf(pkg));
      // FRS-thermal FR-TBRD-020: and the board's Gerber set beside the STEP
      const gerber = !version ? this.pairedGerber(step ?? f) : null;
      if (gerber && this.app.pair) await this.app.pair(gerber.path.split("/").pop()!, await this.bytesOf(gerber));
      if (step) return;
      // A part, assembly or drawing opened from the vault saves back into it (an old version is a loose copy).
      const d = this.app.doc();
      if (!version && d && d.kind === f.kind) { this.shown.set(id, v.latest(f).n); d.setVault(this.tie(id)); setTimeout(() => void this.keepThumb(id), 4000); }
      if (!version) { const ref = this.recentRef(id); if (ref) this.app.recent?.(name, data, ref); }
    } catch (e) { toast(errText(e), true); }
  }

  /** A file's working copy (when checked out here) or latest version. */
  private async bytesOf(f: FileRec): Promise<Uint8Array> {
    const v = this.vault!;
    return await v.working(f.path) ?? await v.versionBytes(f.id, v.latest(f).n);
  }

  /** The thermal package beside a model file: `<stem>-thermal.zip` (or `<stem>.zip`) in the same folder. */
  private pairedPackage(f: FileRec): FileRec | null {
    const m = /^(.*)\.(step|stp|iges|igs|brep)$/i.exec(f.path);
    if (!m) return null;
    const want = [`${m[1]}-thermal.zip`, `${m[1]}.zip`].map(x => x.toLowerCase());
    return this.files.find(x => !x.deleted && want.includes(x.path.toLowerCase())) ?? null;
  }

  /** The board's Gerber set beside a STEP/IGES/BREP: `<stem>-gerber.zip` (or `_gerber`, `-gerbers`, `-pcb`) in the same folder. */
  private pairedGerber(f: FileRec): FileRec | null {
    const m = /^(.*)\.(step|stp|iges|igs|brep)$/i.exec(f.path);
    if (!m) return null;
    const stem = m[1].toLowerCase();
    return this.files.find(x => !x.deleted && x.path.toLowerCase().startsWith(stem) && /^[-_ ](gerbers?|pcb)\.zip$/i.test(x.path.slice(stem.length))) ?? null;
  }

  /** The board's STEP beside a thermal package `<stem>-thermal.zip` in the same folder. */
  private pairedStep(f: FileRec): FileRec | null {
    const m = /^(.*)-thermal\.zip$/i.exec(f.path);
    if (!m) return null;
    const want = ["step", "stp"].map(e => `${m[1]}.${e}`.toLowerCase());
    return this.files.find(x => !x.deleted && want.includes(x.path.toLowerCase())) ?? null;
  }

  /** What File ▸ recent documents keeps for a file of the open vault, so it opens through the vault again. */
  recentRef(id: string): RecentVault | null {
    return this.vault && this.files.some(f => f.id === id) ? { vault: this.vault.root.name, where: this.where, id } : null;
  }

  /**
   * A recent document that came from a vault: opens that vault (unless it is the open one) and the file in it,
   * tied to the vault like any file opened from the Vault tab. False when the vault or the file is not there.
   */
  async openRecent(r: RecentVault): Promise<boolean> {
    if (!this.vault || this.vault.root.name !== r.vault || this.where !== r.where) {
      if (r.where === "folder") {
        if (!this.foldersOk) return false;
        const f = (await vaultFolders()).find(x => x.name === r.vault);
        if (!f) return false;
        await this.openFolder(f.key);
      } else if (r.where === "cloud") {
        if (!cloud().url) return false;
        await this.openCloud(r.vault);
      } else {
        if (!(await this.browserVaults()).includes(r.vault)) return false;
        try { await this.openInBrowser(r.vault); } catch { return false; }
      }
    }
    if (!this.vault || this.vault.root.name !== r.vault || !this.files.some(f => f.id === r.id && !f.deleted)) return false;
    await this.openFile(r.id);
    return true;
  }

  /** The tie between an open document and its vault file (FR-PDM-010/081). */
  private tie(id: string): VaultTie {
    const panel = this, key = this.vaultKey()!;
    // The vault this file came from when it is open, also after it was closed and opened again.
    const live = () => (panel.vaultKey() === key ? panel.vault : null);
    const cur = () => (live() ? panel.files.find(x => x.id === id) : undefined);
    const tie: VaultTie = {
      id,
      get label() {
        const v = live(), f = cur(), st = panel.state.get(id);
        if (!v || !f) return t("vault closed");
        if (v.locked) return t("logged out");
        const mine = !!st?.mine, n = v.latest(f).n, on = panel.shown.get(id) ?? n;
        // A tab left open while the vault moved on (check-in elsewhere, roll back, release) says so.
        if (on < n) return `v${on} · ${t("newer v{n} in the vault", { n })}`;
        return `v${n}${f.revision ? ` · ${t("Rev {rev}", { rev: f.revision })}` : ""} · ${tn(f.state)}${f.checkout ? ` · ${mine ? t("checked out to you") : t("locked by {user}", { user: f.checkout.user })}` : ""}${st?.modified ? ` · ${mine ? t("modified") : t("local copy outdated")}` : ""}`;
      },
      get hint() {
        const v = live(), f = cur(), st = panel.state.get(id);
        if (!v || !f) return t("The vault this file came from is closed.");
        if (v.locked) return t("Nobody is logged in to the vault {vault}: log in to work on this file.", { vault: v.info.name });
        const mine = !!st?.mine, n = v.latest(f).n, on = panel.shown.get(id) ?? n;
        const lines = [t("In the vault {vault}: version {n}", { vault: v.info.name, n: on })];
        if (on < n) lines.push(t("The vault has a newer version {n}: Get latest opens it.", { n }));
        if (f.revision) lines.push(t("Revision {rev}", { rev: f.revision }));
        lines.push(t("Lifecycle state: {state}. Change state moves the file on (review, release).", { state: tn(f.state) }));
        if (f.checkout) lines.push(mine ? t("Checked out to you: Save writes the vault's working copy, Check in… makes the next version.") : t("Locked: {user} has it checked out, so it opens read-only.", { user: f.checkout.user }));
        else lines.push(t("Checked in: read-only until you check it out."));
        if (st?.modified) lines.push(mine ? t("Modified: saved changes not checked in yet.") : t("Your local copy is older than the vault's latest version."));
        return lines.join("\n");
      },
      get readOnly() { const v = live(); return !v || v.locked || !cur() || !panel.state.get(id)?.mine; },
      get why() {
        const v = live(), f = cur();
        if (!v || !f) return t("Read-only: the vault this file came from is closed");
        if (v.locked) return t("Read-only: log in to the vault to edit");
        if (f.checkout) return panel.state.get(id)?.mine ? "" : t("Read-only: {user} has it checked out", { user: f.checkout.user });
        if (!v.stateOf(f.state).checkout) return t("Read-only: {state} files cannot be checked out", { state: tn(f.state) });
        return t("Read-only: the file is checked in");
      },
      get canCheckOut() { const v = live(), f = cur(); return !!v && !v.locked && !!f && !f.checkout && v.stateOf(f.state).checkout; },
      save: async bytes => {
        const v = live();
        if (!v) throw new VaultError("The vault this file came from is closed.");
        await v.saveWorking(id, bytes); await this.refresh(); void this.keepThumb(id, true);
      },
      checkOut: async () => {
        const v = live();
        if (!v) return;
        await this.run(() => v.checkOut(id));
        // Checked out over an older version on screen: the latest comes in first, so Save cannot undo it.
        const f = cur();
        if (f && (panel.shown.get(id) ?? 0) < v.latest(f).n && panel.openId === id) await panel.reopen(id);
      },
    };
    this.ties.set(tie, key);
    return tie;
  }

  /** What a macro is told about the vault and the document on screen (SC12c), or null with no vault open. */
  macroIntro(): VaultIntro | null {
    const v = this.vault;
    if (!v || v.locked) return null;
    const id = this.openId, f = id ? this.files.find(x => x.id === id) ?? null : null;
    return vaultIntro(v, f, id ? this.shown.get(id) ?? null : null);
  }

  /** Whether the document on screen is a vault file not checked out here (FR-SC-185). */
  macroReadOnly(): boolean {
    const id = this.openId;
    return !!id && !this.state.get(id)?.mine;
  }

  /** Checks out the document on screen for a macro (FR-SC-183): throws English text instead of a toast; the path. */
  async macroCheckOut(): Promise<string> {
    const v = this.vault, id = this.openId;
    if (!v || !id) throw new Error("The document on screen is not a vault file");
    try { await v.checkOut(id); } catch (e) { throw new Error(englishError(e)); }
    await this.refresh();
    return this.rec(id).path;
  }

  /** Checks in the document on screen for a macro (FR-SC-184): its new version, or null when nothing changed. */
  async macroCheckIn(comment: string, keep: boolean): Promise<number | null> {
    const v = this.vault, id = this.openId;
    if (!v || !id) throw new Error("The document on screen is not a vault file");
    await this.flushOpen(id);
    let n: number | null;
    try { n = await v.checkIn(id, comment, keep); } catch (e) { await this.refresh(); throw new Error(englishError(e)); }
    if (n && this.shown.has(id)) this.shown.set(id, n);
    await this.refresh();
    return n;
  }

  /** The live document's unsaved edits go into its working copy (before a check-in). */
  private async flushOpen(id: string) {
    if (this.openId !== id) return;
    const v = this.vault!, p = this.app.doc();
    const b = p && await p.bytes();
    if (b) { await v.saveWorking(id, b); p!.markSaved(); }
  }

  /** Opens the file again after the vault changed its content (the assembly as it is, without asking). */
  private reopen(id: string) { return this.openFile(id, undefined, "built", true); }

  async checkOut(id: string) {
    const v = this.vault;
    if (!v) return;
    await this.run(() => v.checkOut(id));
    if (this.openId === id && (this.shown.get(id) ?? 0) < v.latest(this.rec(id)).n) await this.reopen(id);
  }

  async checkIn(id: string, comment?: string, keep = false) {
    const v = this.vault;
    if (!v) return;
    let withRefs: string[] = [];
    if (comment === undefined) {
      // FR-PDM-011: referenced files checked out here can go in too; the changed ones are ticked.
      const refs = await v.checkInWith(id).catch(() => []);
      const refHtml = refs.length ? `<fieldset class="v-refs"><legend>${esc(t("Check in referenced files too"))}</legend>${refs.map(x => `<label class="chk" translate="no"><input type="checkbox" name="ref:${x.id}"${x.modified ? " checked" : ""} /> ${esc(x.path)}${x.modified ? "" : ` <small class="muted" translate="yes">${esc(t("(unchanged)"))}</small>`}</label>`).join("")}</fieldset>` : "";
      const r = await this.form(t("Check in"), `<p>${esc(this.rec(id).path)}</p>${this.commentField(v)}<label class="chk"><input type="checkbox" name="keep" /> ${esc(t("Keep checked out"))}</label>${refHtml}`, t("Check in"));
      if (!r) return;
      comment = r.comment as string;
      keep = !!r.keep;
      withRefs = refs.filter(x => r[`ref:${x.id}`]).map(x => x.id);
    }
    // The referenced files first, so the file that uses them is checked in against their new versions.
    for (const rid of withRefs) {
      try {
        await this.flushOpen(rid);
        const n = await v.checkIn(rid, comment!, keep);
        if (n && this.shown.has(rid)) this.shown.set(rid, n);
        if (n) toast(t("{name}: version {n}", { name: this.rec(rid).path, n }), "success");
      } catch (e) {
        toast(`${this.rec(rid).path}: ${errText(e)}`, true);
        await this.refresh();
        return;
      }
    }
    // Unsaved edits of the open part go into the working copy first.
    await this.flushOpen(id);
    try {
      const n = await v.checkIn(id, comment!, keep);
      if (n && this.shown.has(id)) this.shown.set(id, n);
      toast(n ? t("Checked in as version {n}", { n }) : t("No changes: no new version"), "success");
    } catch (e) {
      if (e instanceof VaultError && e.key === MOVED_ON) await this.movedOn(id, e);
      else toast(errText(e), true);
    }
    await this.refresh();
  }

  private async loadConflicts() {
    const v = this.vault, id = this.sel;
    if (!v || !id) return;
    const c = [...new Set((await v.lockConflicts(id)).map(x => x.user))];
    if (c.length && this.sel === id) { this.conflicts = c; await this.render(); }
  }

  /** A refused check-in in a shared vault (FR-PDM-070): save the work as a new file, or discard it. */
  private async movedOn(id: string, e: VaultError) {
    const v = this.vault!, f = this.rec(id);
    const dot = f.path.lastIndexOf(".");
    const sug = `${dot > 0 ? f.path.slice(0, dot) : f.path}-${v.user}${dot > 0 ? f.path.slice(dot) : ""}`;
    const d = this.dialog(t("Check-in refused"), `<p>${esc(t(e.key, e.params))}</p><label class="v-lbl">${esc(t("New file"))}<input name="path" value="${esc(sug)}" maxlength="240" translate="no" /></label>`, [[t("Cancel"), "cancel"], [t("Discard my changes"), "discard"], [t("Save as new file"), "new"]]);
    const a = await d.done;
    const path = d.el.querySelector<HTMLInputElement>('[name="path"]')!.value.trim();
    if (a === "new") await this.run(async () => { const nf = await v.saveAsNew(id, path); this.sel = nf.id; toast(t("Saved as {name}", { name: path }), "success"); });
    else if (a === "discard") await this.run(() => v.undoCheckOut(id));
    if (this.openId === id) await this.reopen(id);
  }

  async undoCheckOut(id: string) {
    const v = this.vault;
    if (!v || !await confirmModal(t("Throw away the local changes to {name} and release it?", { name: this.rec(id).path }), t("Undo check-out"))) return;
    await this.run(() => v.undoCheckOut(id));
    if (this.openId === id) await this.reopen(id);
  }

  async getLatest(id: string) {
    const v = this.vault;
    if (!v) return;
    const st = this.state.get(id);
    if (st?.by && !st.mine) { toast(t("{name} was not updated: the copy in the vault folder is {user}'s work until it is checked in.", { name: this.rec(id).path, user: st.by }), "warn"); return; }
    if (st?.modified && !await confirmModal(t("The local copy of {name} has changes that are not checked in. Replace it with the latest version?", { name: this.rec(id).path }), t("Get latest"))) return;
    await this.run(() => v.getLatest(id, true));
    if (this.openId === id) await this.reopen(id);
  }

  /** Update links (FR-ASM-003): the checked-out assembly takes the latest versions of its linked components. */
  async updateLinks(id: string) {
    const v = this.vault;
    if (!v) return;
    await this.run(async () => {
      const changed = await v.updateLinks(id);
      toast(changed.length ? t("Links updated: {list}. Check the assembly in to keep them.", { list: changed.join(", ") }) : t("The links are up to date."), "success");
    });
    if (this.openId === id) await this.reopen(id);
  }

  async rollBack(id: string, n: number) {
    const v = this.vault;
    if (!v || !await confirmModal(t("Make version {n} the latest again? A new version is added; nothing is lost.", { n }), t("Roll back"), t("Roll back"))) return;
    await this.run(async () => { const m = await v.rollBack(id, n); toast(t("Version {m} has the content of version {n}", { m, n }), "success"); });
    if (this.openId === id) await this.reopen(id);
  }

  async history(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = await v.file(id);
    const log = await v.auditTrail(id);
    const rows = [...f.versions].reverse().map(x => `<tr><td>v${x.n}</td><td>${esc(fmtDate(x.at))}</td><td translate="no">${esc(x.user)}</td><td translate="no">${esc(x.comment)}</td><td>${fmtSize(x.size)}</td><td translate="no">${esc(x.rev ?? "")}</td><td>${esc(tn(x.state))}</td><td class="v-acts">${x.purged ? `<span class="muted">${esc(t("purged"))}</span>` : `<button class="btn small" data-open="${x.n}">${esc(t("Open"))}</button><button class="btn small" data-dl="${x.n}">${esc(t("Download"))}</button>${x.n !== v.latest(f).n ? `<button class="btn small" data-rb="${x.n}">${esc(t("Roll back"))}</button>` : ""}`}</td></tr>`).join("");
    const events = log.map(e => `<li>${esc(fmtDate(e.at))} · <span translate="no">${esc(e.user)}</span> · ${esc(eventText(e.action, e.version))}${e.action === "transition" && e.details ? ` · <span translate="no">${esc(e.details)}</span>` : ""}</li>`).join("");
    const vs = f.versions.filter(x => !x.purged).map(x => `<option value="${x.n}">v${x.n}${x.rev ? ` (${esc(x.rev)})` : ""}</option>`).join("");
    const cmp = f.versions.filter(x => !x.purged).length > 1 ? `<div class="row v-cmp"><span>${esc(t("Compare"))}</span><select name="ca" aria-label="${esc(t("First version"))}">${vs}</select><select name="cb" aria-label="${esc(t("Second version"))}">${vs.replace(`value="${v.latest(f).n}"`, `value="${v.latest(f).n}" selected`)}</select><button class="btn small" data-cmp>${esc(t("Compare"))}</button></div>` : "";
    const d = this.dialog(t("History of {name}", { name: f.path }), `${cmp}<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("Version"))}</th><th>${esc(t("Date"))}</th><th>${esc(t("User"))}</th><th>${esc(t("Comment"))}</th><th>${esc(t("Size"))}</th><th>${esc(t("Revision"))}</th><th>${esc(t("State"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><h4>${esc(t("Events"))}</h4><ul class="v-log">${events}</ul>`, [[t("Close"), "cancel"]]);
    d.el.querySelectorAll<HTMLElement>("[data-open]").forEach(b => b.addEventListener("click", () => { d.el.close(); void this.openFile(id, +b.dataset.open!); }));
    d.el.querySelectorAll<HTMLElement>("[data-rb]").forEach(b => b.addEventListener("click", () => { d.el.close(); void this.rollBack(id, +b.dataset.rb!); }));
    d.el.querySelectorAll<HTMLElement>("[data-dl]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); void this.downloadFiles([id], +b.dataset.dl!); }));
    d.el.querySelector<HTMLElement>("[data-cmp]")?.addEventListener("click", e => {
      e.preventDefault();
      const a = +d.el.querySelector<HTMLSelectElement>('[name="ca"]')!.value, b = +d.el.querySelector<HTMLSelectElement>('[name="cb"]')!.value;
      void d.done.then(() => this.compareDlg(id, Math.min(a, b), Math.max(a, b)));
      d.el.close();
    });
  }

  async auditTrail() {
    const v = this.vault;
    if (!v) return;
    const log = await v.auditTrail();
    const rows = log.slice(-300).reverse().map(e => `<tr><td>${esc(fmtDate(e.at))}</td><td translate="no">${esc(e.user)}</td><td>${esc(t(e.action))}</td><td translate="no">${esc(e.path ?? "")}</td><td>${e.version ? `v${e.version}` : ""}</td><td translate="no">${esc(e.details ?? "")}</td></tr>`).join("");
    const d = this.dialog(t("Audit trail"), `<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("Date"))}</th><th>${esc(t("User"))}</th><th>${esc(t("Action"))}</th><th>${esc(t("File"))}</th><th>${esc(t("Version"))}</th><th>${esc(t("Details"))}</th></tr></thead><tbody>${rows}</tbody></table></div>`, [[t("Export CSV"), "csv"], [t("Close"), "cancel"]]);
    d.done.then(a => {
      if (a !== "csv") return;
      const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const csv = ["at,user,action,path,version,details", ...log.map(e => [e.at, e.user, e.action, e.path ?? "", e.version ?? "", e.details ?? ""].map(x => q(String(x))).join(","))].join("\n");
      const a2 = document.createElement("a");
      a2.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      a2.download = `${v.info.name}-audit.csv`;
      a2.click();
      setTimeout(() => URL.revokeObjectURL(a2.href), 1000);
    });
  }

  async verify() {
    const v = this.vault;
    if (!v) return;
    const r = await v.verify();
    const ok = !r.missing.length && !r.corrupt.length;
    const list = (title: string, xs: string[]) => (xs.length ? `<p><b>${esc(title)}</b></p><ul class="v-log">${xs.slice(0, 50).map(x => `<li translate="no">${esc(x)}</li>`).join("")}</ul>` : "");
    this.dialog(t("Integrity check"), `${r.broken.length ? `<p><b>${esc(t("Broken references"))}</b></p><ul class="v-log">${r.broken.slice(0, 50).map(x => `<li translate="no">${esc(x)}</li>`).join("")}</ul>` : ""}<p>${esc(ok ? t("The vault is sound: {f} files, {o} stored objects.", { f: r.files, o: r.objects }) : t("Problems found in the vault."))}</p>${list(t("Missing versions"), r.missing)}${list(t("Damaged versions"), r.corrupt)}${r.orphans.length ? `<p class="muted">${esc(t("{n} stored objects are not used by any version.", { n: r.orphans.length }))}</p>` : ""}`, [[t("Close"), "cancel"]]);
  }

  /** Export vault (FR-PDM-007): a ZIP of everything, or of the latest versions only. */
  async exportZip(latestOnly?: boolean) {
    const v = this.vault;
    if (!v) return;
    if (latestOnly === undefined) {
      const r = await this.form(t("Export vault"), `<p>${esc(t("A ZIP backup of the vault: settings, history, audit trail, stored versions and working files. Import it in any browser to carry on."))}</p><label class="chk"><input type="checkbox" name="latest" /> ${esc(t("Latest versions only (smaller)"))}</label>`, t("Export"));
      if (!r) return;
      latestOnly = !!r.latest;
    }
    try {
      const entries = await v.exportEntries(latestOnly);
      const bytes = await zip(entries);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/zip" }));
      a.download = `${v.info.name}${latestOnly ? "-latest" : ""}.mcadvault.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      toast(t("Vault exported: {n} files", { n: (await v.files()).length }), "success");
    } catch (e) { toast(t("Vault error: {err}", { err: (e as Error).message }), true); }
  }

  /** Import vault (FR-PDM-007): a vault ZIP becomes a new vault in this browser. */
  async importZip(file: File) {
    const ws = await workspace();
    if (!ws) { toast(t("This browser has no private file system; pick a folder instead."), true); return; }
    try {
      const entries = await unzipLimited(await file.arrayBuffer());
      const info = entries.get(".mcadvault/vault.json");
      if (!info) throw new VaultError("Not a vault backup.");
      const base = (JSON.parse(new TextDecoder().decode(info)).name as string || "Vault").replace(/[\\/:*?"<>|]/g, "_");
      const names = new Set((await ws.list()).map(e => e.name));
      let name = base;
      for (let i = 2; names.has(name); i++) name = `${base} (${i})`;
      const dir = await ws.dir(name, true);
      await this.use(await Vault.importEntries(dir!, entries, this.user, this.computer));
    } catch (e) { toast(errText(e), true); }
  }

  /** Storage report with Purge old versions (FR-PDM-008). */
  async storage() {
    const v = this.vault;
    if (!v) return;
    const rows = await v.storage();
    const total = rows.reduce((a, r) => a + r.bytes, 0);
    const body = `<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("File"))}</th><th>${esc(t("Versions"))}</th><th>${esc(t("Stored"))}</th><th>${esc(t("Size"))}</th></tr></thead><tbody>${rows.sort((a, b) => b.bytes - a.bytes).map(r => `<tr><td translate="no">${esc(r.path)}</td><td>${r.versions}</td><td>${r.kept}</td><td>${fmtSize(r.bytes)}</td></tr>`).join("")}</tbody></table></div>
      <p>${esc(t("Total stored: {size}", { size: fmtSize(total) }))}</p>
      <label class="v-lbl">${esc(t("Purge old versions: keep the last"))}<input type="number" name="keep" min="1" max="999" value="5" /></label>
      <p class="muted">${esc(t("Purged versions stay in the history but their content is deleted. This cannot be undone."))}</p>`;
    const d = this.dialog(t("Storage"), body, [[t("Close"), "cancel"], [t("Purge"), "purge"]]);
    if (await d.done !== "purge") return;
    const keep = Math.max(1, +(d.el.querySelector<HTMLInputElement>('[name="keep"]')?.value ?? 5) || 5);
    if (!await confirmModal(t("Delete the content of all but the last {n} versions of every file?", { n: keep }), t("Purge"))) return;
    await this.run(async () => { const freed = await v.purge(keep); toast(t("Purged: {size} freed", { size: fmtSize(freed) }), "success"); });
  }

  // ---------- lifecycle (FR-PDM-031..034, 082) ----------

  /**
   * The selected file's details (FR-PDM-080), without opening a dialog: the latest version, the files it uses and
   * the files that use it (each a link that selects that file), and its release files.
   */
  private details(f: FileRec) {
    const v = this.vault!, lv = v.latest(f);
    const link = (id: string, text: string) => `<button class="v-link" data-goto="${id}" translate="no">${esc(text)}</button>`;
    const uses = (lv.refs ?? []).flatMap(r => { const c = this.files.find(x => x.id === r.id); return c ? [`${link(c.id, c.path)} · v${r.version}${v.latest(c).n > r.version ? ` <span class="v-warn-i">→ v${v.latest(c).n}</span>` : ""}`] : []; });
    const usedBy = this.files.filter(x => (v.latest(x).refs ?? []).some(r => r.id === f.id)).map(x => { const r = v.latest(x).refs!.find(y => y.id === f.id)!; return `${link(x.id, x.path)} · ${esc(t("uses v{n}", { n: r.version }))}`; });
    const outs = this.files.filter(x => x.outputOf?.id === f.id).map(x => link(x.id, x.path));
    const li = (xs: string[]) => `<ul>${xs.map(x => `<li>${x}</li>`).join("")}</ul>`;
    const open = storage.get("mc:vaultDetails") !== "0";
    return `<details class="v-details"${open ? " open" : ""}><summary>${esc(t("Details"))}</summary>
      <p class="v-latest">${esc(t("Version {n} by {user}, {date}", { n: lv.n, user: lv.user, date: fmtDate(lv.at) }))}${lv.comment ? ` · <i translate="no">${esc(lv.comment)}</i>` : ""}</p>
      ${uses.length ? `<p class="v-h">${esc(t("Uses"))}</p>${li(uses)}` : ""}
      ${usedBy.length ? `<p class="v-h">${esc(t("Used by"))}</p>${li(usedBy)}` : ""}
      ${outs.length ? `<p class="v-h">${esc(t("Release files"))}</p>${li(outs)}` : ""}
    </details>`;
  }

  private cardSummary(f: FileRec) {
    const v = this.vault!;
    const rel = v.released(f);
    const rows = v.cardFields(f.kind).filter(x => f.card?.[x.name]).slice(0, 5).map(x => `<dt>${esc(t(x.name))}</dt><dd translate="no">${esc(f.card![x.name])}</dd>`).join("");
    return `<dl class="v-card">${rows}${rel ? `<dt>${esc(t("Released"))}</dt><dd translate="no">${esc(rel.rev ?? "")} · v${rel.n}${rel.approvedBy ? ` · ${esc(rel.approvedBy)}` : ""}</dd>` : ""}</dl>`;
  }

  /**
   * Change state (FR-PDM-082): lists the file and its referenced files that can take the same transition, with
   * problems and warnings, before anything is written.
   */
  /** A state change of one file, or of several selected files with the same transition (FR-PDM-080). */
  async transitionDlg(which: string | string[], name: string, comment?: string, withRefs?: string[], notify = "") {
    const v = this.vault;
    if (!v) return;
    const base = Array.isArray(which) ? which : [which];
    const id = base[0];
    const f = this.rec(id);
    const tr = v.transitionsOf(f).find(x => x.name === name);
    if (!tr) return;
    // Referenced files in the same state can go along (release an assembly with its parts).
    const refs: FileRec[] = [];
    for (const b of base) {
      const bf = this.rec(b);
      const walk = (n: TreeNode) => { for (const c of n.children) { const r = this.files.find(x => x.id === c.id); if (r && r.state === bf.state && !refs.includes(r) && !base.includes(r.id)) refs.push(r); if (!c.cycle) walk(c); } };
      walk(await v.contains(b, undefined, "latest"));
    }
    if (comment === undefined) {
      const render = async (ids: string[]) => {
        const chk = await v.checkTransition(ids, name, "x");
        return chk.map(c => { const nr = v.nextRevision(this.rec(c.id), name); return `<li translate="no"><b>${esc(c.path)}</b> · v${c.version}${nr ? ` · <span class="v-nextrev" translate="yes">${esc(t("becomes revision {rev}", { rev: nr }))}</span>` : ""}${c.problems.map(p => `<div class="v-bad">${esc(tm(p))}</div>`).join("")}${c.warnings.map(p => `<div class="v-warn">${esc(tm(p))}</div>`).join("")}</li>`; }).join("");
      };
      const d = this.dialog(t("{name}: {from} → {to}", { name: tn(name), from: tn(tr.from), to: tn(tr.to) }), `
        ${refs.length ? `<p>${esc(t("Referenced files in the same state:"))}</p>${refs.map(r => `<label class="chk" translate="no"><input type="checkbox" name="ref" value="${r.id}" checked /> ${esc(r.path)}</label>`).join("")}` : ""}
        <ul class="v-log v-check">${await render([...base, ...refs.map(r => r.id)])}</ul>
        <label class="v-lbl">${esc(tr.comment ? t("Comment (required)") : t("Comment"))}<textarea name="comment" rows="2" maxlength="500"${tr.comment ? " required" : ""}></textarea></label>
        ${v.info.shared ? `<label class="v-lbl">${esc(t("Notify"))}<select name="to"><option value=""></option>${[...v.info.users, ...ROLES].map(u => `<option value="${esc(u)}">${esc(ROLES.includes(u as Role) ? tn(u) : u)}</option>`).join("")}</select></label>` : ""}`, [[t("Cancel"), "cancel"], [tn(name), "ok"]]);
      d.el.querySelectorAll<HTMLInputElement>('[name="ref"]').forEach(c => c.addEventListener("change", async () => {
        const ids = [...base, ...[...d.el.querySelectorAll<HTMLInputElement>('[name="ref"]:checked')].map(x => x.value)];
        d.el.querySelector(".v-check")!.innerHTML = await render(ids);
      }));
      if (await d.done !== "ok") return;
      comment = d.el.querySelector<HTMLTextAreaElement>('[name="comment"]')!.value;
      withRefs = [...d.el.querySelectorAll<HTMLInputElement>('[name="ref"]:checked')].map(x => x.value);
      notify = d.el.querySelector<HTMLSelectElement>('[name="to"]')?.value ?? "";
    }
    const ids = [...base, ...(withRefs ?? [])];
    await this.run(async () => {
      const labels = await v.transition(ids, name, comment!, notify);
      const rev = labels[id];
      if (base.length > 1) toast(t("{n} files: {state}", { n: ids.length, state: tn(tr.to) }), "success");
      else toast(rev ? t("{name}: {state}, revision {rev}", { name: f.path, state: tn(tr.to), rev }) : t("{name}: {state}", { name: f.path, state: tn(tr.to) }), "success");
    });
    // FR-PDM-036: the release's PDF / STEP files, made after the state change so a failure there undoes nothing.
    if (v.info.outputs !== false && v.stateOf(tr.to).released) {
      const { releaseOutputKind, releaseOutputs } = await import("./outputs");
      if (ids.some(x => releaseOutputKind(this.rec(x)?.path ?? ""))) {
        toast(t("Making the release files…"));
        const r = await releaseOutputs(v, ids);
        await this.refresh();
        if (r.made.length) toast(t("Stored {files}", { files: r.made.join(", ") }), "success");
        for (const x of r.failed) toast(t("Could not make the release file of {path}: {err}", { path: x.path, err: x.error }), true);
      }
    }
    if (this.openId && ids.includes(this.openId)) await this.reopen(this.openId);
  }

  // ---------- data card and numbering (FR-PDM-040/041) ----------

  async dataCard(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id), editable = !!this.state.get(id)?.mine;
    const input = (fd: CardField) => {
      const val = f.card?.[fd.name] ?? "", nm = `c:${fd.name}`, dis = editable ? "" : " disabled";
      if (fd.type === "list") return `<select name="${esc(nm)}"${dis}><option value=""></option>${(fd.options ?? []).map(o => `<option${o === val ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      if (fd.type === "checkbox") return `<input type="checkbox" name="${esc(nm)}"${val === "true" ? " checked" : ""}${dis} />`;
      if (fd.type === "user") return `<select name="${esc(nm)}"${dis}><option value=""></option>${v.info.users.map(o => `<option${o === val ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
      return `<input name="${esc(nm)}" type="${fd.type === "number" ? "text" : fd.type === "date" ? "date" : "text"}"${fd.type === "number" ? ' inputmode="decimal"' : ""} value="${esc(val)}" maxlength="200"${dis} />`;
    };
    const fields = v.cardFields(f.kind);
    const body = `<p translate="no">${esc(f.path)}</p>${editable ? "" : `<p class="muted">${esc(t("Check the file out to edit its data card."))}</p>`}
      <div class="v-form">${fields.map(fd => `<label><span>${esc(t(fd.name))}${fd.required ? " *" : ""}</span>${input(fd)}${fd.name === PART_NUMBER && editable ? `<button class="btn small" data-num>${esc(t("New number"))}</button>` : ""}</label>`).join("")}</div>`;
    // A file that can be checked out offers it here, and the card opens again editable.
    const canCo = !editable && !f.checkout && v.stateOf(f.state).checkout;
    const d = this.dialog(t("Data card"), body, editable ? [[t("Cancel"), "cancel"], [t("Save"), "ok"]] : canCo ? [[t("Close"), "cancel"], [t("Check out"), "co"]] : [[t("Close"), "cancel"]]);
    d.el.querySelector<HTMLElement>("[data-num]")?.addEventListener("click", async e => {
      e.preventDefault();
      try { const n = await v.issueNumber(f.card); d.el.querySelector<HTMLInputElement>(`[name="c:${PART_NUMBER}"]`)!.value = n; } catch (er) { toast(errText(er), true); }
    });
    const a = await d.done;
    if (a === "co") { await this.checkOut(id); if (this.state.get(id)?.mine) await this.dataCard(id); return; }
    if (a !== "ok") return;
    const vals: Record<string, string> = {};
    for (const fd of fields) {
      const el = d.el.querySelector<HTMLInputElement>(`[name="c:${CSS.escape(fd.name)}"]`);
      if (el) vals[fd.name] = el.type === "checkbox" ? String(el.checked) : el.value;
    }
    await this.saveCard(id, vals);
  }

  /** Writes a file's data card (checked out here). */
  async saveCard(id: string, vals: Record<string, string>) {
    const v = this.vault;
    if (!v) return;
    await this.run(async () => {
      await v.setCard(id, vals);
      // The open part gets the properties too (its saved copy is the vault's working copy).
      if (this.openId === id) await this.reopen(id);
      toast(t("Data card saved"), "success");
    });
  }

  // ---------- thumbnails (the Vault explorer's preview) ----------

  /** Files whose picture was taken this session. */
  private thumbed = new Set<string>();
  /**
   * Keeps a picture of the live document's view as its vault file's thumbnail: after Save to vault, Save and
   * Check in, and once a session for a file opened from the vault that has none yet.
   */
  async keepThumb(id: string, force = false) {
    const v = this.vault;
    if (!v || !this.app.thumb || this.openId !== id || (!force && this.thumbed.has(id))) return;
    this.thumbed.add(id);
    try {
      if (!force && await v.thumb(id)) return;
      const png = await this.app.thumb();
      if (png && this.vault === v) { await v.setThumb(id, png); for (const fn of this.listeners) fn(); }
    } catch { /* no picture: the explorer shows the file's icon */ }
  }

  // ---------- references (FR-PDM-021/022, 052) ----------

  treeHtml(n: TreeNode, depth = 0): string {
    const li = (c: TreeNode): string => `<li translate="no">${c.qty > 1 ? `<b>${c.qty}×</b> ` : ""}${esc(c.path)}${c.missing ? ` <span class="v-bad">${esc(t("missing"))}</span>` : ` · v${c.version}${c.rev ? ` · ${esc(c.rev)}` : ""} · <span translate="yes">${esc(tn(c.state))}</span>`}${c.linked ? ` · <span class="v-link" translate="yes">⛓ ${esc(t("linked"))}</span>` : ""}${c.newer ? ` <span class="v-warn-i" translate="yes">${esc(t("v{n} in the vault", { n: c.newer }))}</span>` : ""}${c.cycle ? " ↻" : ""}${c.children.length && depth < 20 ? `<ul>${c.children.map(x => li(x)).join("")}</ul>` : ""}</li>`;
    return `<ul class="v-tree">${depth ? li(n) : n.children.map(li).join("")}</ul>`;
  }

  async containsDlg(id: string, version?: number, mode: Resolve = "built") {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    const tree = await v.contains(id, version, mode);
    const opts = ([["built", "As checked in"], ["latest", "Latest"], ["released", "Latest released"]] as const).map(([k, l]) => `<option value="${k}"${k === mode ? " selected" : ""}>${esc(t(l))}</option>`).join("");
    const vers = [...f.versions].reverse().filter(x => !x.purged).map(x => `<option value="${x.n}"${x.n === tree.version ? " selected" : ""}>v${x.n}${x.rev ? ` (${esc(x.rev)})` : ""}</option>`).join("");
    const bom = await v.bom(id, version, mode);
    const d = this.dialog(t("Contains: {name}", { name: f.path }), `<div class="row"><select name="ver" aria-label="${esc(t("Version"))}">${vers}</select><select name="mode" aria-label="${esc(t("Components"))}">${opts}</select></div>
      ${tree.children.length ? `<div class="v-scroll">${this.treeHtml(tree)}</div>
      <h4>${esc(t("Bill of materials"))}</h4><div class="v-scroll"><table class="v-table v-bom"><thead><tr><th>${esc(t("File"))}</th><th>${esc(t("Part number"))}</th><th>${esc(t("Description"))}</th><th>${esc(t("Revision"))}</th><th>${esc(t("Qty"))}</th></tr></thead><tbody>${bom.map(r => `<tr translate="no"><td>${esc(r.path)}</td><td>${esc(r.partNumber)}</td><td>${esc(r.description)}</td><td>${esc(r.rev ?? "")} v${r.version}</td><td>${r.qty}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">${esc(t("This file references no other files."))}</p>`}`,
      bom.length ? [[t("Export BOM CSV"), "csv"], [t("Close"), "cancel"]] : [[t("Close"), "cancel"]]);
    const again = () => {
      const ver = +d.el.querySelector<HTMLSelectElement>('[name="ver"]')!.value, md = d.el.querySelector<HTMLSelectElement>('[name="mode"]')!.value as Resolve;
      void d.done.then(() => this.containsDlg(id, ver, md));
      d.el.close();
    };
    d.el.querySelectorAll("select").forEach(s => s.addEventListener("change", again));
    if (await d.done === "csv") download(`${f.path.split("/").pop()}-v${tree.version}-bom.csv`, csvOf([["path", "part number", "description", "revision", "version", "qty"], ...bom.map(r => [r.path, r.partNumber, r.description, r.rev ?? "", r.version, r.qty])]), "text/csv");
  }

  async whereUsedDlg(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    const ups = await v.whereUsed(id);
    // Each level says which version of the file below it uses, and when that is not the latest.
    const latestOf = (fid: string) => { const x = this.files.find(y => y.id === fid); return x ? v.latest(x).n : 0; };
    const li = (n: TreeNode, below: string): string => { const lv = latestOf(below); return `<li translate="no">${esc(n.path)} · ${n.qty}× · ${esc(t("uses v{n}", { n: n.version }))}${lv > n.version ? ` <span class="v-warn" translate="yes">${esc(t("(latest is v{n})", { n: lv }))}</span>` : ""}${n.cycle ? " ↻" : ""}${n.children.length ? `<ul>${n.children.map(c => li(c, n.id)).join("")}</ul>` : ""}</li>`; };
    this.dialog(t("Where used: {name}", { name: f.path }), ups.length ? `<div class="v-scroll"><ul class="v-tree">${ups.map(n => li(n, id)).join("")}</ul></div>` : `<p class="muted">${esc(t("No file in the vault uses this file."))}</p>`, [[t("Close"), "cancel"]]);
  }

  // ---------- compare (FR-PDM-050/052) ----------

  async compareDlg(id: string, a: number, b: number) {
    const v = this.vault;
    if (!v) return;
    try {
      const c = await v.compare(id, a, b);
      const table = (head: string[], rows: string[][]) => `<table class="v-table"><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr translate="no">${r.map(x => `<td>${esc(x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
      const parts: string[] = [`<p>${esc(c.same ? t("The two versions have the same content.") : t("Size change: {d}", { d: `${c.size >= 0 ? "+" : "−"}${fmtSize(Math.abs(c.size))}` }))}</p>`];
      if (c.card.length) parts.push(`<h4>${esc(t("Data card"))}</h4>${table([t("Field"), `v${a}`, `v${b}`], c.card.map(x => [x.field, x.from, x.to]))}`);
      if (c.features) {
        const ft = c.features;
        if (ft.added.length) parts.push(`<p><b>${esc(t("Added features"))}:</b> <span translate="no">${esc(ft.added.join(", "))}</span></p>`);
        if (ft.removed.length) parts.push(`<p><b>${esc(t("Removed features"))}:</b> <span translate="no">${esc(ft.removed.join(", "))}</span></p>`);
        if (ft.changed.length) parts.push(`<h4>${esc(t("Changed parameters"))}</h4>${table([t("Feature"), t("Parameter"), `v${a}`, `v${b}`], ft.changed.slice(0, 200).map(x => [x.feature, x.param, x.from, x.to]))}`);
      }
      if (/\.mcaddrw$/i.test(c.path) && !c.same && !c.a.purged && !c.b.purged) parts.push(await this.drawingOverlay(id, a, b));
      let geo: import("../kernel/drawing").GeomDiff | null = null;
      if (geomComparable(c.path) && !c.same && !c.a.purged && !c.b.purged) {
        try {
          toast(t("Building the two versions…"));
          const r = await geometryCompare(c.path, await v.versionBytes(id, a), await v.versionBytes(id, b));
          geo = r.diff;
          parts.push(`<h4>${esc(t("Geometry"))}</h4>${table([t("Quantity"), `v${a}`, `v${b}`, t("Difference")], geomRows(r.diff, r.density).map(([q, x, y, d]) => [t(q), x, y, d]))}
            <p class="v-legend"><span class="v-old">${esc(t("only in v{n}", { n: a }))}</span> <span class="v-new">${esc(t("only in v{n}", { n: b }))}</span></p><div class="v-geo3d" aria-label="${esc(t("Material only in one of the versions"))}"></div>`);
        } catch (e) {
          parts.push(`<p class="muted">${esc(t("The two versions could not be built for comparing: {err}", { err: t((e as Error).message) }))}</p>`);
        }
      }
      if (c.refs.length) {
        parts.push(`<h4>${esc(t("References"))}</h4>${table([t("File"), `v${a}`, `v${b}`], c.refs.map(x => [x.path, x.from, x.to]))}`);
        const bc = await v.bomCompare(id, a, b);
        if (bc.length) parts.push(`<h4>${esc(t("BOM changes"))}</h4>${table([t("File"), t("What changed"), `v${a}`, `v${b}`], bc.map(x => [x.path, t(x.change), x.from, x.to]))}`);
      }
      const d = this.dialog(t("Compare v{a} and v{b} of {name}", { a, b, name: c.path }), `<div class="v-scroll">${parts.join("")}</div>`, [[t("Close"), "cancel"]]);
      const host = d.el.querySelector<HTMLElement>(".v-geo3d");
      if (geo && host) { const free = mountDiffView(host, geo); void d.done.then(free); }
    } catch (e) { toast(errText(e), true); }
  }

  /** FR-PDM-051: both versions of a drawing drawn and overlaid, sheet by sheet; only in the older one red, only in the newer one green. */
  private async drawingOverlay(id: string, a: number, b: number): Promise<string> {
    const v = this.vault!;
    try {
      toast(t("Drawing the two versions…"));
      const { renderDrawing, overlaySvg } = await import("../drawing/render");
      // One at a time: each takes a geometry kernel of its own.
      const ra = await renderDrawing(await v.versionBytes(id, a));
      const rb = await renderDrawing(await v.versionBytes(id, b));
      const out: string[] = [`<h4>${esc(t("Drawing overlay"))}</h4><p class="v-legend"><span class="v-old">${esc(t("only in v{n}", { n: a }))}</span> <span class="v-new">${esc(t("only in v{n}", { n: b }))}</span></p>`];
      for (let i = 0; i < Math.max(ra.length, rb.length); i++) {
        const o = overlaySvg(ra[i], rb[i]), name = (rb[i] ?? ra[i]).name;
        const sheet = /^Sheet(\d+)$/.test(name) ? t("Sheet {n}", { n: name.slice(5) }) : name;
        out.push(`<p class="v-sheet"><b translate="no">${esc(sheet)}</b>: ${esc(o.removed || o.added ? t("{r} removed, {a} added", { r: o.removed, a: o.added }) : t("no visible change"))}</p><div class="v-overlay" data-removed="${o.removed}" data-added="${o.added}">${o.svg}</div>`);
      }
      return out.join("");
    } catch (e) {
      return `<p class="muted">${esc(t("The drawings could not be drawn for comparing: {err}", { err: (e as Error).message }))}</p>`;
    }
  }

  // ---------- rename, copy, delete (FR-PDM-023..025) ----------

  async renameDlg(id: string, to?: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    if (to === undefined) {
      const r = await this.form(t("Rename / move"), `<p class="muted">${esc(t("Use / for folders. Files that use this one get their references updated (a new version each)."))}</p><label class="v-lbl">${esc(t("New path"))}<input name="path" value="${esc(f.path)}" maxlength="240" autofocus translate="no" /></label>`, t("Rename"));
      if (!r) return;
      to = (r.path as string).trim();
    }
    await this.run(async () => { await v.rename(id, to!); toast(t("Renamed to {name}", { name: to! }), "success"); });
    if (this.openId === id) await this.reopen(id);
  }

  /**
   * Moves files into a folder ("" = the vault's top), keeping their names (the explorer's drag and drop). Files
   * that use a moved file get a new version with the new path, so this asks first when there are any.
   */
  async moveMany(ids: string[], folder: string): Promise<boolean> {
    const v = this.vault;
    if (!v) return false;
    const dir = folder.replace(/\/+$/, "");
    const moves = ids.map(id => this.rec(id)).filter(Boolean).map(f => ({ f, to: (dir ? `${dir}/` : "") + f.path.split("/").pop()! })).filter(m => m.to !== m.f.path);
    if (!moves.length) return false;
    const users = new Set<string>();
    for (const m of moves) for (const u of await v.usersOf(m.f.id)) if (!ids.includes(u.id)) users.add(u.path);
    const where = dir || v.info.name;
    const q = users.size
      ? t("Move {n} file to {folder}? Files that use it get a new version with the new path: {files}|Move {n} files to {folder}? Files that use them get a new version with the new paths: {files}", { n: moves.length, folder: where, files: [...users].join(", ") })
      : t("Move {n} file to {folder}?|Move {n} files to {folder}?", { n: moves.length, folder: where });
    if (!await confirmModal(q, t("Move"), t("Move files"))) return false;
    let done = 0;
    await this.run(async () => {
      for (const m of moves) { await v.rename(m.f.id, m.to); done++; }
      toast(t("Moved {n} file to {folder}|Moved {n} files to {folder}", { n: done, folder: where }), "success");
    });
    if (this.openId && moves.some(m => m.f.id === this.openId)) await this.reopen(this.openId);
    return done > 0;
  }

  /** Renames a folder: every file under it moves (the explorer's folder menu). */
  async renameFolder(from: string, to: string) {
    const v = this.vault;
    const dst = to.trim().replace(/^\/+|\/+$/g, "");
    if (!v || !dst || dst === from) return;
    const inside = this.files.filter(f => f.path.startsWith(`${from}/`));
    await this.run(async () => {
      for (const f of inside) await v.rename(f.id, dst + f.path.slice(from.length));
      toast(t("Renamed to {name}", { name: dst }), "success");
    });
    if (this.openId && inside.some(f => f.id === this.openId)) await this.reopen(this.openId);
  }

  async copyTreeDlg(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    const tree = await v.contains(id, undefined, "latest");
    const ids: { id: string; path: string }[] = [];
    const walk = (n: TreeNode) => { for (const c of n.children) { if (c.id && !ids.some(x => x.id === c.id)) ids.push({ id: c.id, path: c.path }); if (!c.cycle) walk(c); } };
    walk(tree);
    const folder = f.path.includes("/") ? `${f.path.split("/").slice(0, -1).join("/")}/copy` : "copy";
    const r = await this.form(t("Copy tree"), `<p translate="no">${esc(f.path)}</p>
      ${ids.length ? `<p>${esc(t("Copy these referenced files too (the others stay shared):"))}</p>${ids.map(x => `<label class="chk" translate="no"><input type="checkbox" name="id:${x.id}" checked /> ${esc(x.path)}</label>`).join("")}` : ""}
      <div class="v-form"><label><span>${esc(t("To folder"))}</span><input name="folder" value="${esc(folder)}" maxlength="200" translate="no" /></label>
      <label><span>${esc(t("Prefix"))}</span><input name="prefix" maxlength="40" /></label><label><span>${esc(t("Suffix"))}</span><input name="suffix" maxlength="40" /></label>
      <label><span>${esc(t("Find"))}</span><input name="find" maxlength="40" /></label><label><span>${esc(t("Replace with"))}</span><input name="replace" maxlength="40" /></label></div>
      <label class="chk"><input type="checkbox" name="renumber" /> ${esc(t("New part numbers from the numbering scheme"))}</label>`, t("Copy"));
    if (!r) return;
    await this.run(async () => {
      const out = await v.copyTree(id, { ids: ids.filter(x => r[`id:${x.id}`]).map(x => x.id), folder: r.folder as string, prefix: r.prefix as string, suffix: r.suffix as string, find: r.find as string, replace: r.replace as string, renumber: !!r.renumber });
      toast(t("Copied {n} file|Copied {n} files", { n: out.size }), "success");
      this.sel = out.get(id)?.id ?? this.sel;
    });
  }

  async deleteFile(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    const users = await v.usersOf(id);
    if (users.length) {
      this.dialog(t("Cannot delete {name}", { name: f.path }), `<p>${esc(t("These files use it:"))}</p><ul class="v-log">${users.map(u => `<li translate="no">${esc(u.path)}</li>`).join("")}</ul>`, [[t("Close"), "cancel"]]);
      return;
    }
    // Deleting goes to the recycle bin, so it needs no question: the message has Undo.
    const next = this.neighbour([id]);
    await this.run(async () => { await v.remove(id); toast(t("{name} is in the recycle bin", { name: f.path }), "success", { label: t("Undo"), run: () => void this.undoDelete([id]) }); });
    if (this.sel === id) this.sel = next;
    if (this.openId === id) this.app.doc()?.setVault(null);
    await this.render();
    this.focusRow(next);
  }

  /** The file after (else before) the ones going, to take the selection and focus. */
  private neighbour(ids: string[]) {
    const order = this.files.map(f => f.id), gone = new Set(ids);
    const at = Math.max(...ids.map(id => order.indexOf(id)));
    return order.slice(at + 1).find(x => !gone.has(x)) ?? order.slice(0, Math.max(0, Math.min(...ids.map(id => order.indexOf(id))))).reverse().find(x => !gone.has(x)) ?? null;
  }
  private focusRow(id: string | null) {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected && !this.host.contains(a)) return;
    (id ? this.host.querySelector<HTMLElement>(`.v-row[data-id="${CSS.escape(id)}"]`) : null)?.focus() ?? this.host.querySelector<HTMLElement>(".v-files")?.focus();
  }
  /** Undo of a delete: the files come back from the recycle bin where they were. */
  async undoDelete(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    await this.run(async () => {
      for (const id of [...ids].reverse()) await v.restore(id);
      toast(ids.length === 1 ? t("{name} restored", { name: (await v.file(ids[0])).path }) : t("{n} files restored", { n: ids.length }), "success");
    });
    this.sel = ids[0];
    this.picked = new Set(ids.length > 1 ? ids : []);
    await this.render();
    this.focusRow(ids[0]);
  }

  // ---------- several files at once (FR-PDM-080) ----------

  /** The selected files that can be checked out / are checked out here. */
  canCheckOut(id: string) { const f = this.rec(id); return !f.checkout && !!this.vault?.stateOf(f.state).checkout; }
  isMine(id: string) { return !!this.state.get(id)?.mine; }
  /** Transitions every one of the files has (by name). */
  commonTransitions(ids: string[]) {
    const v = this.vault!;
    const lists = ids.map(id => v.allowedTransitions(this.rec(id)).map(x => x.name));
    return lists.length ? lists[0].filter(n => lists.every(l => l.includes(n))) : [];
  }
  private pathList(ids: string[]) { return `<ul class="v-log" translate="no">${ids.map(id => `<li>${esc(this.rec(id).path)}</li>`).join("")}</ul>`; }
  /** After a change to several files: the open one comes in again when the vault moved on under it. */
  private async reopenIfIn(ids: string[]) {
    const o = this.openId, v = this.vault;
    if (o && v && ids.includes(o) && (this.shown.get(o) ?? 0) < v.latest(this.rec(o)).n) await this.reopen(o);
  }

  async checkOutMany(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    const go = ids.filter(id => this.canCheckOut(id));
    if (!go.length) { toast(t("None of the selected files can be checked out."), true); return; }
    await this.run(async () => {
      for (const id of go) await v.checkOut(id);
      toast(t("Checked out {n} file|Checked out {n} files", { n: go.length }), "success");
    });
    await this.reopenIfIn(go);
  }

  /** Check in several files with one comment; files the others use go first, so they are checked in against the new versions. */
  async checkInMany(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    const mine = ids.filter(id => this.isMine(id));
    if (!mine.length) { toast(t("None of the selected files is checked out to you."), true); return; }
    const r = await this.form(t("Check in {n} files", { n: mine.length }), `${this.pathList(mine)}${this.commentField(this.vault!)}<label class="chk"><input type="checkbox" name="keep" /> ${esc(t("Keep checked out"))}</label>`, t("Check in"));
    if (!r) return;
    const order: string[] = [];
    for (const id of mine) {
      for (const x of await v.checkInWith(id).catch(() => [])) if (mine.includes(x.id) && !order.includes(x.id)) order.push(x.id);
      if (!order.includes(id)) order.push(id);
    }
    let made = 0;
    for (const id of order) {
      try {
        await this.flushOpen(id);
        const n = await v.checkIn(id, r.comment as string, !!r.keep);
        if (n) { made++; if (this.shown.has(id)) this.shown.set(id, n); }
      } catch (e) {
        if (e instanceof VaultError && e.key === MOVED_ON) await this.movedOn(id, e);
        else toast(`${this.rec(id).path}: ${errText(e)}`, true);
      }
    }
    toast(!made ? t("No changes: no new version") : t("Checked in {n} file|Checked in {n} files", { n: made }) + (made < order.length ? ` · ${t("{n} without changes", { n: order.length - made })}` : ""), "success");
    await this.refresh();
  }

  async undoMany(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    const mine = ids.filter(id => this.isMine(id));
    if (!mine.length) { toast(t("None of the selected files is checked out to you."), true); return; }
    if (!await confirmModal(t("Throw away the local changes to {n} files and release them?", { n: mine.length }), t("Undo check-out"))) return;
    await this.run(async () => { for (const id of mine) await v.undoCheckOut(id); });
    const o = this.openId;
    if (o && mine.includes(o)) await this.reopen(o);
  }

  async latestMany(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    // Files checked out on another computer keep the holder's copy in the vault folder.
    const held = ids.filter(id => { const st = this.state.get(id); return st?.by && !st.mine; });
    if (held.length) {
      toast(t("{n} file is checked out by someone else and was left as it is.|{n} files are checked out by someone else and were left as they are.", { n: held.length }), "warn");
      ids = ids.filter(id => !held.includes(id));
      if (!ids.length) return;
    }
    const changed = ids.filter(id => this.state.get(id)?.modified);
    if (changed.length && !await confirmModal(t("{n} of the files have local changes that are not checked in. Replace them with the latest versions?", { n: changed.length }), t("Get latest"))) return;
    await this.run(async () => {
      for (const id of ids) await v.getLatest(id, true);
      toast(t("Got the latest version of {n} file|Got the latest versions of {n} files", { n: ids.length }), "success");
    });
    const o = this.openId;
    if (o && ids.includes(o)) await this.reopen(o);
  }

  /** Delete several files: the ones using others go first; files used from outside the selection stop it. */
  async deleteMany(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    const set = new Set(ids);
    const blocked: string[] = [];
    for (const id of ids) {
      const outside = (await v.usersOf(id)).filter(u => !set.has(u.id));
      if (outside.length) blocked.push(`${this.rec(id).path} ← ${outside.map(u => u.path).join(", ")}`);
    }
    if (blocked.length) {
      this.dialog(t("Cannot delete these files"), `<p>${esc(t("Other files use them:"))}</p><ul class="v-log" translate="no">${blocked.map(b => `<li>${esc(b)}</li>`).join("")}</ul>`, [[t("Close"), "cancel"]]);
      return;
    }
    const next = this.neighbour(ids);
    await this.run(async () => {
      const left = [...ids];
      while (left.length) {
        // A file no remaining selected file uses can go now.
        let k = 0;
        for (; k < left.length; k++) if (!(await v.usersOf(left[k])).some(u => left.includes(u.id))) break;
        const id = left.splice(k < left.length ? k : 0, 1)[0];
        await v.remove(id);
      }
      toast(t("{n} files are in the recycle bin", { n: ids.length }), "success", { label: t("Undo"), run: () => void this.undoDelete(ids) });
    });
    if (this.openId && set.has(this.openId)) this.app.doc()?.setVault(null);
    this.picked = new Set();
    if (this.sel && set.has(this.sel)) this.sel = next;
    await this.render();
    this.focusRow(next);
  }

  // ---------- what's behind (FR-PDM-022) ----------

  /** Local copies that are not the latest version (and not checked out here). */
  private get outdatedCopies() { return this.files.filter(f => { const st = this.state.get(f.id); return st && !st.mine && !f.checkout && st.modified && !st.missing; }); }
  /** How many things are behind the vault: shown on the panel's button. */
  get behindCount() { return this.behindList.length + this.outdatedCopies.length; }

  /** Why a file cannot be updated now, or "" when it can. */
  private updateBlock(id: string): string {
    const f = this.rec(id), st = this.state.get(id);
    if (f.checkout && !st?.mine) return t("Checked out by {user}", { user: f.checkout.user });
    if (!f.checkout && !this.vault?.stateOf(f.state).checkout) return t("{state}: start a change to update it", { state: tn(f.state) });
    return "";
  }

  /**
   * Update an assembly or drawing from the vault: checked out to you, the working copy takes the latest parts or
   * model (check it in to keep it); otherwise it is checked out, updated and checked in as a new version in one go.
   * True when it changed.
   */
  async updateFromVault(id: string, quiet = false): Promise<boolean> {
    const v = this.vault;
    if (!v) return false;
    const why = this.updateBlock(id);
    if (why) { toast(`${this.rec(id).path}: ${why}`, true); return false; }
    const was = this.isMine(id);
    try {
      if (was) await this.flushOpen(id);
      else await v.checkOut(id);
      const changed = await v.updateRefs(id);
      if (!was) {
        if (changed.length) {
          const n = await v.checkIn(id, `Updated to the latest ${changed.join(", ")}`);
          if (n && this.shown.has(id)) this.shown.set(id, n);
        } else await v.undoCheckOut(id);
      }
      await this.refresh();
      // Checked out here, the working copy may have the latest already (a drawing follows its part while open): the
      // vault still lists the checked-in version as behind until it is checked in.
      const stillBehind = was && !changed.length && !!this.behindOf(id);
      if (!quiet) toast(stillBehind ? t("{name} already uses the latest in your working copy: check it in to record it.", { name: this.rec(id).path })
        : !changed.length ? t("{name} is up to date.", { name: this.rec(id).path })
        : was ? t("{name} now uses the latest {list}. Check it in to keep it.", { name: this.rec(id).path, list: changed.join(", ") })
        : t("{name} now uses the latest {list}: new version checked in.", { name: this.rec(id).path, list: changed.join(", ") }), "success");
      // Nothing changed: the document on screen stays as it is (and its tab stays in the background).
      if (changed.length && (this.openId === id || await this.app.show?.(id))) await this.reopen(id);
      return changed.length > 0;
    } catch (e) {
      if (!was && this.isMine(id)) await v.undoCheckOut(id).catch(() => {});
      toast(`${this.rec(id).path}: ${errText(e)}`, true);
      await this.refresh();
      return false;
    }
  }

  /** Update everything that can be: sub-assemblies before the assemblies and drawings that use them. */
  async updateAllBehind() {
    const v = this.vault;
    if (!v) return;
    const tried = new Set<string>();
    let n = 0;
    for (let round = 0; round < 50; round++) {
      const list = (await v.behind()).filter(b => !tried.has(b.id) && !this.updateBlock(b.id));
      if (!list.length) break;
      const ids = new Set(list.map(b => b.id));
      const next = list.find(b => !b.refs.some(r => ids.has(r.id))) ?? list[0];
      tried.add(next.id);
      if (await this.updateFromVault(next.id, true)) n++;
    }
    for (const f of this.outdatedCopies) { await v.getLatest(f.id, true); n++; }
    await this.refresh();
    toast(n ? t("Updated {n} file|Updated {n} files", { n }) : t("Nothing could be updated."), n ? "success" : "info");
  }

  /** What's behind: assemblies with older parts, drawings with an older model, local copies behind the vault. */
  async behindDlg() {
    const v = this.vault;
    if (!v) return;
    await this.refresh();
    const row = (b: (typeof this.behindList)[number]) => {
      const why = this.updateBlock(b.id);
      return `<li><div class="v-bh-row"><span><b translate="no">${esc(b.path)}</b>${this.isMine(b.id) ? ` <small class="muted">${esc(t("checked out"))}</small>` : ""}</span><button class="btn small" data-up="${b.id}"${why ? ` disabled title="${esc(why)}"` : ""}>${esc(t("Update"))}</button></div>
        <ul class="v-bh-refs" translate="no">${b.refs.map(r => `<li>${esc(r.path)} · v${r.version} → v${r.latest}</li>`).join("")}</ul>${why ? `<div class="muted">${esc(why)}</div>` : ""}</li>`;
    };
    const asms = this.behindList.filter(b => b.kind === "assembly"), drws = this.behindList.filter(b => b.kind === "drawing"), copies = this.outdatedCopies;
    const sec = (title: string, help: string, items: string) => `<p class="v-bh-h">${esc(title)}</p><p class="muted v-bh-help">${esc(help)}</p><ul class="v-log v-behind">${items}</ul>`;
    const body = !this.behindCount ? `<p>${esc(t("Everything is up to date: every assembly and drawing uses the latest versions, and your local copies are current."))}</p>`
      : `${asms.length ? sec(t("Assemblies to update"), t("Their parts or sub-assemblies have newer versions than the ones checked in."), asms.map(row).join("")) : ""}
        ${drws.length ? sec(t("Drawings whose model changed"), t("The drawing keeps a copy of its model: Update puts the latest version in."), drws.map(row).join("")) : ""}
        ${copies.length ? sec(t("Local copies behind the vault"), t("The file in the vault folder is not the latest version."), copies.map(f => `<li><div class="v-bh-row"><b translate="no">${esc(f.path)}</b><button class="btn small" data-gl="${f.id}">${esc(t("Get latest"))}</button></div></li>`).join("")) : ""}`;
    const d = this.dialog(t("What's behind"), body, this.behindCount ? [[t("Close"), "cancel"], [t("Update all"), "all"]] : [[t("Close"), "cancel"]]);
    d.el.querySelectorAll<HTMLButtonElement>("[data-up]").forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      d.el.close();
      await this.updateFromVault(b.dataset.up!);
      void this.behindDlg();
    }));
    d.el.querySelectorAll<HTMLButtonElement>("[data-gl]").forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      d.el.close();
      await this.getLatest(b.dataset.gl!);
      void this.behindDlg();
    }));
    if (await d.done === "all") await this.updateAllBehind();
  }

  // ---------- row menu (FR-PDM-080) ----------

  private menuEl(): HTMLElement {
    let m = document.getElementById("v-menu");
    if (!m) {
      m = document.createElement("div");
      m.id = "v-menu";
      m.className = "mc-menu";
      m.setAttribute("role", "menu");
      m.hidden = true;
    }
    // Inside the vault window when the panel is shown as a dialog, so the menu is above it.
    const home = this.host.closest("dialog") ?? document.body;
    if (m.parentElement !== home) home.appendChild(m);
    return m;
  }

  closeMenu() {
    const m = document.getElementById("v-menu");
    if (m && !m.hidden) { m.hidden = true; m.innerHTML = ""; }
    document.removeEventListener("pointerdown", this.menuAway, true);
  }
  private menuAway = (e: Event) => { if (!(e.target as HTMLElement).closest?.("#v-menu")) this.closeMenu(); };

  /** A small menu at x, y; `back` gets the focus after Esc. */
  private showMenu(items: ([string, () => void, boolean?, string?] | null)[], x: number, y: number, back?: HTMLElement | null) {
    const menu = this.menuEl();
    // No separators at the ends or twice in a row.
    const list = items.filter((it, k, a) => it || (k > 0 && k < a.length - 1 && a[k - 1] && a.slice(k + 1).some(Boolean)));
    menu.innerHTML = list.map((it, k) => (it ? `<button role="menuitem" tabindex="-1" data-k="${k}"${it[3] ? ` data-v="${it[3]}"` : ""}${it[2] ? ' class="v-menu-main"' : ""}><span class="mc-i" aria-hidden="true">${menuIcon(it[0])}</span>${esc(it[0])}</button>` : `<hr role="separator" />`)).join("");
    menu.hidden = false;
    // Measured at the corner, so the last place does not squeeze it; a window resize closes it.
    menu.style.left = menu.style.top = "0px";
    const r = menu.getBoundingClientRect();
    addEventListener("resize", () => this.closeMenu(), { once: true });
    menu.style.left = `${Math.max(4, Math.min(x, innerWidth - r.width - 8))}px`;
    menu.style.top = `${Math.max(4, Math.min(y, innerHeight - r.height - 8))}px`;
    const btns = [...menu.querySelectorAll<HTMLButtonElement>("button")];
    btns.forEach(b => b.addEventListener("click", () => { this.closeMenu(); list[+b.dataset.k!]![1](); }));
    menu.onkeydown = e => {
      const k = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); btns[(k + (e.key === "ArrowDown" ? 1 : -1) + btns.length) % btns.length].focus(); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); btns[e.key === "Home" ? 0 : btns.length - 1].focus(); }
      else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); this.closeMenu(); back?.focus(); }
    };
    setTimeout(() => document.addEventListener("pointerdown", this.menuAway, true));
    btns[0]?.focus();
  }

  /** A menu of commands at x, y (the explorer's menus look and work like the panel's). */
  showMenuAt(items: ([string, () => void, boolean?] | null)[], x: number, y: number, back?: HTMLElement | null) { this.showMenu(items, x, y, back); }

  /** Asks for one line of text; null when cancelled. */
  async askText(title: string, label: string, value: string, ok: string): Promise<string | null> {
    const r = await this.form(title, `<label class="v-lbl">${esc(label)}<input name="v" value="${esc(value)}" maxlength="200" autofocus translate="no" /></label>`, ok);
    return r ? String(r.v) : null;
  }

  /** The ⋯ menu: the vault's own commands, kept out of the panel's top. */
  moreMenu(x: number, y: number, back: HTMLElement) {
    this.showMenu([
      [t("What's behind…") + (this.behindCount ? ` (${this.behindCount})` : ""), () => void this.behindDlg(), false, "behind"],
      [t("Notifications") + (this.unseen ? ` (${this.unseen})` : ""), () => void this.notificationsDlg(), false, "notes"],
      [t("Change orders"), () => void this.changesDlg(), false, "changes"],
      [t("Release packages"), () => void this.packagesDlg(), false, "packages"],
      null,
      [t("Audit trail"), () => void this.auditTrail(), false, "audit"],
      [t("Integrity check"), () => void this.verify(), false, "verify"],
      [t("Storage"), () => void this.storage(), false, "storage"],
      [t("Export ZIP"), () => void this.exportZip(), false, "export"],
      this.where === "cloud" ? [t("Manage cloud vaults…"), () => void this.cloudDlg(), false, "cloud"] : [t("Copy vault to the cloud…"), () => void this.copyToCloud(), false, "tocloud"],
      [t("Recycle bin"), () => void this.recycleBinDlg(), false, "bin"],
      null,
      [t("Vault settings"), () => void this.settingsDlg(), false, "settings"],
      [t("Workflow"), () => void this.workflowDlg(), false, "workflow"],
      // Who works in a cloud vault is settled by the Cloudflare sign-in.
      ...(this.where !== "cloud" || this.vault?.secured ? [
        [t("Users…"), () => void this.usersDlg(), false, "users"],
        [t("User: {name}…", { name: this.user }), () => void (this.vault?.secured ? this.accountDlg() : this.userDlg()), false, "user"],
      ] as [string, () => void, boolean, string][] : []),
      ...(this.vault?.secured ? [[t("Log out"), () => void this.logout(), false, "logout"] as [string, () => void, boolean, string]] : []),
    ], x, y, back);
  }

  // ---------- accounts and log in (FR-PDM-037) ----------

  /** Asks for a user name and password until they fit or the user cancels; then a forced password change if due. */
  async loginDlg(v: Vault, why = ""): Promise<boolean> {
    let err = why, name = storage.get("mc:vaultUser") || "";
    for (;;) {
      const r = await this.form(t("Log in to {name}", { name: v.info.name }), `${err ? `<p class="v-err" role="alert">${esc(err)}</p>` : ""}
        <p class="muted">${esc(t("This vault has user accounts. Log in to work in it."))}</p>
        <div class="v-form">
        <label><span>${esc(t("User name"))}</span><input name="name" value="${esc(name)}" maxlength="40" autocomplete="username" required translate="no"${name ? "" : " autofocus"} /></label>
        <label><span>${esc(t("Password"))}</span><input name="pw" type="password" autocomplete="current-password" required${name ? " autofocus" : ""} /></label>
        </div>`, t("Log in"));
      if (!r) return false;
      name = String(r.name).trim();
      try { await v.login(name, String(r.pw)); break; } catch (e) { err = errText(e); }
    }
    storage.set("mc:vaultUser", v.user);
    if (v.mustChange) await this.passwordDlg(v, true);
    return true;
  }

  /** Changes the user's own password; `forced` after an Admin's reset (the vault stays read-only until it is done). */
  async passwordDlg(v: Vault, forced = false): Promise<boolean> {
    let err = "";
    for (;;) {
      const r = await this.form(t("Change password"), `${err ? `<p class="v-err" role="alert">${esc(err)}</p>` : ""}
        ${forced ? `<p>${esc(t("An Admin set a temporary password for you. Choose your own."))}</p>` : ""}
        <div class="v-form">
        <label><span>${esc(t("Current password"))}</span><input name="old" type="password" autocomplete="current-password" required autofocus /></label>
        <label><span>${esc(t("New password"))}</span><input name="pw" type="password" autocomplete="new-password" required minlength="${PASSWORD_MIN}" /></label>
        <label><span>${esc(t("Repeat the new password"))}</span><input name="pw2" type="password" autocomplete="new-password" required minlength="${PASSWORD_MIN}" /></label>
        </div>`, t("Change password"));
      if (!r) return false;
      if (r.pw !== r.pw2) { err = t("The new passwords differ."); continue; }
      try { await v.changePassword(String(r.old), String(r.pw)); toast(t("Password changed"), "success"); return true; } catch (e) { err = errText(e); }
    }
  }

  /** The logged-in user: roles, change password, log out. */
  async accountDlg() {
    const v = this.vault;
    if (!v?.secured) return;
    const d = this.dialog(t("User: {name}", { name: v.user }), `<p>${esc(t("Roles"))}: ${v.rolesOf().map(r => esc(tn(r))).join(", ") || "—"}</p>`,
      [[t("Close"), "cancel"], [t("Log out"), "logout"], [t("Change password"), "pw"]]);
    const a = await d.done;
    if (a === "pw") await this.passwordDlg(v);
    else if (a === "logout") await this.logout();
  }

  /** Logs out and offers the log in again (another user on this computer); cancelling it closes the vault. */
  async logout() {
    const v = this.vault;
    if (!v?.secured) return;
    await v.logout();
    // The open document stays tied: read-only until someone logs in, then it follows that user's locks.
    this.retie();
    toast(t("Logged out"));
    if (!(await this.loginDlg(v))) { this.close(); return; }
    await this.refresh();
  }

  /** The Admin's user list (FR-PDM-037): add users with a starting password and roles, reset, turn off, remove. */
  async usersDlg(note = "") {
    const v = this.vault;
    if (!v) return;
    const admin = v.has("Admin");
    if (!v.secured) {
      if (!admin) { toast(t("Only an Admin can manage users."), true); return; }
      const r = await this.form(t("Users"), `<p>${esc(t("Anyone who opens this vault can work in it under any name. With user accounts, the vault asks for a user name and password when it opens, and roles come from the accounts."))}</p>
        <p>${esc(t("Start with your own account, an Admin; then add the others."))}</p>
        <div class="v-form">
        <label><span>${esc(t("User name"))}</span><input name="name" value="${esc(this.user)}" maxlength="40" autocomplete="username" required translate="no" /></label>
        <label><span>${esc(t("Password"))}</span><input name="pw" type="password" autocomplete="new-password" required minlength="${PASSWORD_MIN}" autofocus /></label>
        <label><span>${esc(t("Repeat the password"))}</span><input name="pw2" type="password" autocomplete="new-password" required minlength="${PASSWORD_MIN}" /></label>
        </div>
        <p class="muted">${esc(t("Log ins are checked by MöbiusCAD; the files are not encrypted. Anyone who can read the vault folder can read its files."))}</p>`, t("Turn on log ins"));
      if (!r) return;
      if (r.pw !== r.pw2) { toast(t("The passwords differ."), true); return; }
      const name = String(r.name).trim();
      await this.run(async () => {
        v.user = name;
        await v.addUser(name, String(r.pw), [...ROLES]);
        storage.set("mc:vaultUser", v.user);
        toast(t("Log ins are on: you are {name}, an Admin.", { name: v.user }), "success");
      });
      if (v.secured) await this.usersDlg();
      return;
    }
    const rows = v.accounts().map(a => `<tr data-acc="${esc(a.name)}"${a.disabled ? ' class="v-off"' : ""}><td translate="no"><b>${esc(a.name)}</b>${a.name === v.user ? ` <span class="muted">(${esc(t("you"))})</span>` : ""}${a.reset ? `<br><span class="muted">${esc(t("new password at the next log in"))}</span>` : ""}</td>${ROLES.map(r => `<td class="c"><input type="checkbox" data-role="${r}" aria-label="${esc(tn(r))}"${a.roles.includes(r) ? " checked" : ""}${admin ? "" : " disabled"} /></td>`).join("")}<td class="c"><input type="checkbox" data-off aria-label="${esc(t("Off"))}"${a.disabled ? " checked" : ""}${admin && a.name !== v.user ? "" : " disabled"} /></td>${admin ? `<td class="v-acts"><button type="button" class="btn small" data-reset>${esc(t("Reset password"))}</button>${a.name !== v.user ? `<button type="button" class="btn small" data-rm>${esc(t("Remove"))}</button>` : ""}</td>` : ""}</tr>`).join("");
    const add = admin ? `<fieldset class="v-adduser"><legend>${esc(t("Add user"))}</legend><div class="v-form">
      <label><span>${esc(t("User name"))}</span><input name="nu" maxlength="40" autocomplete="off" translate="no" /></label>
      <label><span>${esc(t("Starting password"))}</span><input name="np" type="text" autocomplete="off" minlength="${PASSWORD_MIN}" /></label>
      </div><div class="row">${ROLES.map(r => `<label class="chk"><input type="checkbox" data-nrole="${r}"${r === "Designer" ? " checked" : ""} /> ${esc(tn(r))}</label>`).join("")}</div>
      <p class="muted">${esc(t("Tell them the starting password; they choose their own at the first log in."))}</p>
      <div class="row end"><button type="button" class="btn primary" data-add>${esc(t("Add user"))}</button></div></fieldset>` : `<p class="muted">${esc(t("Only an Admin can manage users."))}</p>`;
    const d = this.dialog(t("Users"), `${note ? `<p class="v-err" role="alert">${esc(note)}</p>` : ""}<div class="v-scroll"><table class="v-table v-users"><thead><tr><th>${esc(t("User"))}</th>${ROLES.map(r => `<th class="c">${esc(tn(r))}</th>`).join("")}<th class="c">${esc(t("Off"))}</th>${admin ? "<th></th>" : ""}</tr></thead><tbody>${rows}</tbody></table></div>${add}`, [[t("Close"), "cancel"]]);
    const again = (msg = "") => { d.el.close(); void this.usersDlg(msg); };
    const act = async (work: () => Promise<unknown>, ok?: string) => {
      try { await work(); if (ok) toast(ok, "success"); again(); } catch (e) { again(errText(e)); }
      void this.refresh();
    };
    d.el.querySelectorAll<HTMLTableRowElement>("tr[data-acc]").forEach(tr => {
      const name = tr.dataset.acc!;
      tr.querySelectorAll<HTMLInputElement>("[data-role]").forEach(c => c.addEventListener("change", () => {
        const roles = [...tr.querySelectorAll<HTMLInputElement>("[data-role]")].filter(x => x.checked).map(x => x.dataset.role as Role);
        void act(() => v.setAccount(name, { roles }));
      }));
      tr.querySelector<HTMLInputElement>("[data-off]")?.addEventListener("change", e => void act(() => v.setAccount(name, { disabled: (e.target as HTMLInputElement).checked })));
      tr.querySelector("[data-reset]")?.addEventListener("click", async () => {
        d.el.close();
        const r = await this.form(t("Reset password"), `<p translate="no"><b>${esc(name)}</b></p><div class="v-form"><label><span>${esc(t(name === v.user ? "New password" : "Starting password"))}</span><input name="pw" type="text" autocomplete="off" required minlength="${PASSWORD_MIN}" autofocus /></label></div>${name === v.user ? "" : `<p class="muted">${esc(t("Tell them the starting password; they choose their own at the first log in."))}</p>`}`, t("Reset password"));
        if (!r) { again(); return; }
        await act(() => v.resetPassword(name, String(r.pw)), t("Password reset"));
      });
      tr.querySelector("[data-rm]")?.addEventListener("click", async () => {
        d.el.close();
        if (!await confirmModal(t("Remove the user {name}? Their name stays in the history.", { name }), t("Remove"))) { again(); return; }
        await act(() => v.removeUser(name), t("User removed"));
      });
    });
    d.el.querySelector("[data-add]")?.addEventListener("click", () => {
      const g = (n: string) => d.el.querySelector<HTMLInputElement>(`[name="${n}"]`)!.value;
      const roles = [...d.el.querySelectorAll<HTMLInputElement>("[data-nrole]")].filter(x => x.checked).map(x => x.dataset.nrole as Role);
      const name = g("nu").trim();
      void act(() => v.addUser(name, g("np"), roles), t("User {name} added", { name }));
    });
  }

  /** Who works in the vault (stored per browser). */
  async userDlg() {
    const r = await this.form(t("User"), `<label class="v-lbl">${esc(t("Your name in the vault"))}<input name="user" value="${esc(this.user)}" maxlength="40" autocomplete="name" autofocus translate="no" /></label>`, t("OK"));
    const u = typeof r?.user === "string" ? r.user.trim() : "";
    if (!u) return;
    storage.set("mc:vaultUser", u);
    if (this.vault && !this.vault.secured) this.vault.user = u;
    await this.refresh();
  }

  /** The right-click menu of the selected file(s). */
  private rowMenu(x: number, y: number) {
    const ids = this.selected;
    this.fileMenu(ids, x, y, this.host.querySelector<HTMLElement>(`.v-row[data-id="${ids[0]}"]`));
  }

  /** The right-click menu of some files (the side panel's or the explorer's selection); `extra` goes after Open. */
  fileMenu(ids: string[], x: number, y: number, backEl: HTMLElement | null, extra: ([string, () => void] | null)[] = []) {
    const v = this.vault;
    if (!v || !ids.length) return;
    const back = () => backEl;
    const trs = this.commonTransitions(ids).map(n => [`${t("Change state")}: ${tn(n)}`, () => void this.transitionDlg(ids, n)] as [string, () => void]);
    if (ids.length > 1) {
      this.showMenu([
        ids.some(id => this.canCheckOut(id)) ? [t("Check out"), () => void this.checkOutMany(ids)] : null,
        ids.some(id => this.isMine(id)) ? [t("Check in…"), () => void this.checkInMany(ids)] : null,
        ids.some(id => this.isMine(id)) ? [t("Undo check-out"), () => void this.undoMany(ids)] : null,
        [t("Get latest"), () => void this.latestMany(ids)],
        [t("Download"), () => void this.downloadFiles(ids)],
        null, ...trs, null,
        [t("Request change…"), () => void this.newChange(ids)],
        [t("Delete"), () => void this.deleteMany(ids)],
        ...(extra.length ? [null, ...extra] : []),
      ], x, y, back());
      return;
    }
    const id = ids[0], f = this.rec(id), st = this.state.get(id);
    this.showMenu([
      [t("Open"), () => void this.openFile(id), true],
      ...extra,
      null,
      this.canCheckOut(id) ? [t("Check out"), () => void this.checkOut(id)] : null,
      st?.mine ? [t("Check in…"), () => void this.checkIn(id)] : null,
      st?.mine ? [t("Undo check-out"), () => void this.undoCheckOut(id)] : null,
      [t("Get latest"), () => void this.getLatest(id)],
      [t("Download"), () => void this.downloadFiles([id])],
      this.versionWhy(id) ? null : [t("New version…"), () => this.newVersion(id)],
      this.behindList.some(b => b.id === id) && !this.updateBlock(id) ? [t("Update to the latest parts / model"), () => void this.updateFromVault(id)] : null,
      null, ...trs, null,
      [t("History"), () => void this.history(id)],
      [t("Where used"), () => void this.whereUsedDlg(id)],
      f.kind === "assembly" || f.kind === "drawing" ? [t("Contains"), () => void this.containsDlg(id)] : null,
      [t("Data card"), () => void this.dataCard(id)],
      f.kind === "drawing" ? [t("PDF"), () => void this.pdfOf(id)] : null,
      null,
      [t("Rename / move…"), () => void this.renameDlg(id)],
      [t("Copy tree…"), () => void this.copyTreeDlg(id)],
      [t("Delete"), () => void this.deleteFile(id)],
    ], x, y, back());
  }

  async recycleBinDlg() {
    const v = this.vault;
    if (!v) return;
    const bin = await v.recycleBin();
    const admin = v.has("Admin");
    const d = this.dialog(t("Recycle bin"), bin.length ? `<table class="v-table"><tbody>${bin.map(f => `<tr><td translate="no">${esc(f.path)}</td><td>${esc(fmtDate(f.deleted!.at))}</td><td class="v-acts"><button class="btn small" data-restore="${f.id}">${esc(t("Restore"))}</button>${admin ? `<button class="btn small" data-destroy="${f.id}">${esc(t("Destroy"))}</button>` : ""}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">${esc(t("The recycle bin is empty."))}</p>`, [[t("Close"), "cancel"]]);
    d.el.querySelectorAll<HTMLElement>("[data-restore]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); d.el.close(); const path = bin.find(x => x.id === b.dataset.restore)?.path ?? ""; void this.run(async () => { await v.restore(b.dataset.restore!); this.sel = b.dataset.restore!; toast(t("{name} restored", { name: path }), "success"); }); }));
    d.el.querySelectorAll<HTMLElement>("[data-destroy]").forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      d.el.close();
      if (await confirmModal(t("Destroy this file and its history for good?"), t("Destroy"))) await this.run(() => v.destroy(b.dataset.destroy!));
    }));
  }

  // ---------- search (FR-PDM-042) ----------

  async find(q: SearchQuery | null, label: string) {
    const v = this.vault;
    if (!v) return;
    this.found = q ? { ids: new Set((await v.search(q)).map(f => f.id)), label } : null;
    this.smart = null;
    await this.render();
  }

  /** Searches with a typed sentence (FR-AI-090): read into chips by rules, or the chips given (a chip taken off, the Assistant's). */
  async smartFind(text: string, chips?: QueryChip[], by: "rules" | "ai" = "rules", dropped?: string[]) {
    const v = this.vault;
    if (!v) return;
    text = text.trim();
    if (!text || (chips && !chips.length)) { this.smart?.asking?.abort(); this.smart = null; this.found = null; await this.render(); return; }
    const c = chips ?? readSentence(text, smartContext(v, this.files));
    const ids = new Set((await v.search(searchOf(text, c))).map(f => f.id));
    const read = c && !c.every(x => x.t === "word") ? c : [];
    const relax = ids.size ? [] : await relaxCounts(v, read);
    this.found = { ids, label: text };
    this.smart = { text, chips: c ?? [], relax, by, dropped };
    await this.render();
  }

  /** Ask the Assistant to read the sentence (FR-AI-092): only the vault's state, field and kind names go to the model. */
  private async askAssistant() {
    const v = this.vault, sm = this.smart;
    if (!v || !sm || sm.asking) return;
    const ctl = new AbortController();
    sm.asking = ctl; sm.err = undefined;
    await this.render();
    this.host.querySelector<HTMLElement>('[data-a="askstop"]')?.focus();
    try {
      const { askVault } = await import("../ai/askVault");
      const r = await askVault(sm.text, smartContext(v, this.files), ctl.signal);
      if (this.smart !== sm) return;
      if (!r.chips.length) { sm.asking = undefined; sm.err = t("The Assistant found no search conditions in it."); await this.render(); return; }
      await this.smartFind(sm.text, r.chips, "ai", r.dropped);
      this.host.querySelector<HTMLElement>(".v-qchips")?.focus();
    } catch (e) {
      if (this.smart !== sm) return;
      sm.asking = undefined;
      sm.err = ctl.signal.aborted ? undefined : (e as Error).message || String(e);
      await this.render();
      this.host.querySelector<HTMLElement>(sm.err ? ".v-aierr" : '[data-a="askai"]')?.focus();
    }
  }

  async searchDlg() {
    const v = this.vault;
    if (!v) return;
    const fields = v.cardFields("*");
    const kinds = [...new Set(this.files.map(f => f.kind))].sort();
    const saved = v.info.searches ?? [];
    const body = `${saved.length ? `<p class="v-h">${esc(t("Saved searches"))}</p><div class="v-list">${saved.map((s, i) => `<button class="btn small" data-saved="${i}" translate="no">${esc(s.name)}</button>`).join("")}</div>` : ""}
      <div class="v-form">
      <label><span>${esc(t("Name or any field"))}</span><input name="text" maxlength="80" /></label>
      <label><span>${esc(t("Text inside files"))}</span><input name="content" maxlength="80" /></label>
      <label><span>${esc(t("State"))}</span><select name="state"><option value=""></option>${v.workflow.states.map(s => `<option value="${esc(s.name)}">${esc(tn(s.name))}</option>`).join("")}</select></label>
      <label><span>${esc(t("Revision"))}</span><input name="revision" maxlength="10" /></label>
      <label><span>${esc(t("Checked out by"))}</span><input name="by" maxlength="40" /></label>
      <label><span>${esc(t("Kind"))}</span><select name="kind"><option value=""></option>${kinds.map(k => `<option value="${esc(k)}">${esc(t(k))}</option>`).join("")}</select></label>
      <label><span>${esc(t("Changed from"))}</span><input name="from" type="date" /></label><label><span>${esc(t("Changed to"))}</span><input name="to" type="date" /></label>
      ${fields.map(fd => `<label><span>${esc(t(fd.name))}</span><input name="f:${esc(fd.name)}" maxlength="80" /></label>`).join("")}
      <label><span>${esc(t("Contains a file with"))}</span><select name="cf">${fields.map(fd => `<option value="${esc(fd.name)}">${esc(t(fd.name))}</option>`).join("")}</select></label>
      <label><span>${esc(t("equal to"))}</span><input name="cv" maxlength="80" /></label>
      <label><span>${esc(t("Save as"))}</span><input name="save" maxlength="40" placeholder="${esc(t("optional name"))}" /></label>
      </div>`;
    const d = this.dialog(t("Search the vault"), body, [[t("Cancel"), "cancel"], [t("Search"), "ok"]]);
    let pick: SearchQuery | null = null, pickName = "";
    d.el.querySelectorAll<HTMLElement>("[data-saved]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); const s = saved[+b.dataset.saved!]; pick = s.q; pickName = s.name; d.el.close("ok"); }));
    if (await d.done !== "ok") return;
    if (pick) { await this.find(pick, pickName); return; }
    const val = (n: string) => d.el.querySelector<HTMLInputElement>(`[name="${CSS.escape(n)}"]`)?.value.trim() ?? "";
    const q: SearchQuery = { text: val("text"), content: val("content"), state: val("state"), revision: val("revision"), checkedOutBy: val("by"), kind: val("kind"), from: val("from"), to: val("to"), fields: Object.fromEntries(fields.map(fd => [fd.name, val(`f:${fd.name}`)]).filter(([, x]) => x)) };
    if (val("cv")) q.contains = { field: val("cf"), value: val("cv") };
    const name = val("save");
    if (name) await this.run(() => v.saveSettings({ searches: [...saved.filter(s => s.name !== name), { name, q }] }, "saved search"));
    await this.find(q, name || q.text || q.content || t("Advanced search"));
  }

  // ---------- settings (FR-PDM-030/037/040/041) ----------

  async settingsDlg() {
    const v = this.vault;
    if (!v) return;
    const rs = v.revScheme, nb = v.numbering, admin = v.has("Admin");
    const cards = v.cardFields("*").map(fd => [fd.name, fd.type, (fd.options ?? []).join(";"), fd.required ? "required" : "", fd.prop ?? ""].join(" | ").replace(/( \| )+$/, "")).join("\n");
    const roles = v.info.users.map(u => `${u}: ${v.rolesOf(u).join(", ")}`).join("\n");
    const dis = admin ? "" : " disabled";
    const body = `${admin ? "" : `<p class="muted">${esc(t("Only an Admin can change the vault settings."))}</p>`}
      <div class="v-form">
      <label><span>${esc(t("Revision scheme"))}</span><select name="kind"${dis}>${([["letters", "Letters A, B, C …"], ["numbers", "Numbers 01, 02 …"], ["eskd", "ESKD letters О, О1, А, Б …"], ["custom", "Custom list"]] as const).map(([k, l]) => `<option value="${k}"${rs.kind === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
      <label><span>${esc(t("Custom labels"))}</span><input name="labels" value="${esc((rs.labels ?? []).join(", "))}" placeholder="A1, A2, B1"${dis} /></label>
      <label><span>${esc(t("Pre-release"))}</span><select name="pre"${dis}>${([["none", "None"], ["dash", "-"], ["decimal", "0.1, 0.2 …"], ["x", "X1, X2 …"]] as const).map(([k, l]) => `<option value="${k}"${(rs.pre ?? "none") === k ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select></label>
      <label class="chk"><input type="checkbox" name="skip"${rs.skip ? " checked" : ""}${dis} /> ${esc(t("Skip I, O, Q, S, X, Z (ASME Y14.35)"))}</label>
      <label><span>${esc(t("Numbering pattern"))}</span><input name="pattern" value="${esc(nb.pattern)}" maxlength="60" translate="no"${dis} /></label>
      <label class="chk"><input type="checkbox" name="onAdd"${nb.onAdd ? " checked" : ""}${dis} /> ${esc(t("Number new files when they are added"))}</label>
      <label class="chk"><input type="checkbox" name="commentRequired"${v.info.commentRequired ? " checked" : ""}${dis} /> ${esc(t("Check-in needs a comment"))}</label>
      <label class="chk"><input type="checkbox" name="outputs"${v.info.outputs !== false ? " checked" : ""}${dis} /> ${esc(t("On release, store a PDF of drawings and a STEP of parts and assemblies"))}</label>
      <label class="chk"><input type="checkbox" name="outputDwg"${v.info.outputDwg ? " checked" : ""}${dis} /> ${esc(t("On release, also store a DWG of each drawing sheet"))}</label>
      </div>
      <p class="muted">${esc(t("Pattern tokens: {YYYY} {YY} {MM} for the date, {0000} for the counter, {Project} or any data card field."))}</p>
      <label class="v-lbl">${esc(t("Data card fields, one per line: name | type | options;… | required | property"))}<textarea name="cards" rows="5" translate="no"${dis}>${esc(cards)}</textarea></label>
      <label class="chk"><input type="checkbox" name="shared"${v.info.shared ? " checked" : ""}${dis} /> ${esc(t("Shared vault: users have roles"))}</label>
      ${v.secured ? `<p class="muted">${esc(t("Roles are set per user account in Users…"))}</p>` : `<label class="v-lbl">${esc(t("Roles, one user per line (Designer, Checker, Approver, Admin)"))}<textarea name="roles" rows="3" translate="no"${dis}>${esc(roles)}</textarea></label>
      <p class="muted">${esc(t("Users and roles identify who did what; they are not security. Anyone who can write to the vault folder can change its files. Users… turns on log ins with passwords."))}</p>`}`;
    const d = this.dialog(t("Vault settings"), body, admin ? [[t("Cancel"), "cancel"], [t("Save"), "ok"]] : [[t("Close"), "cancel"]]);
    {
      // The DWG box depends on the release outputs being on at all.
      const outs = d.el.querySelector<HTMLInputElement>('[name="outputs"]'), dwg = d.el.querySelector<HTMLInputElement>('[name="outputDwg"]');
      const sync = () => { if (outs && dwg && admin) { dwg.disabled = !outs.checked; (dwg.parentElement ?? dwg).title = outs.checked ? "" : t("Turn on release outputs first"); } };
      outs?.addEventListener("change", sync); sync();
    }
    if (await d.done !== "ok") return;
    const g = (n: string) => d.el.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
    const types = new Set(["text", "number", "date", "list", "checkbox", "user"]);
    const fields: CardField[] = g("cards").value.split("\n").map(l => l.split("|").map(x => x.trim())).filter(p => p[0]).map(([name, type, opts, req, prop]) => ({ name, type: (types.has(type) ? type : "text") as CardField["type"], ...(opts ? { options: opts.split(";").map(x => x.trim()).filter(Boolean) } : {}), ...(req === "required" ? { required: true } : {}), ...(prop ? { prop } : {}) }));
    const roleMap: Record<string, Role[]> = {};
    for (const l of (d.el.querySelector<HTMLTextAreaElement>('[name="roles"]')?.value ?? "").split("\n")) {
      const [u, rs2] = l.split(":");
      if (u?.trim()) roleMap[u.trim()] = (rs2 ?? "").split(",").map(x => x.trim()).filter((x): x is Role => (ROLES as string[]).includes(x));
    }
    await this.run(async () => {
      await v.saveSettings({
        revScheme: { kind: g("kind").value as "letters", skip: g("skip").checked, pre: g("pre").value as "none", labels: g("labels").value.split(",").map(x => x.trim()).filter(Boolean) },
        numbering: { pattern: g("pattern").value.trim() || "MC-{0000}", onAdd: g("onAdd").checked },
        commentRequired: g("commentRequired").checked,
        outputs: g("outputs").checked,
        outputDwg: g("outputDwg").checked,
        cards: { ...(v.info.cards ?? {}), "*": fields },
        shared: g("shared").checked,
        ...(v.secured ? {} : { roles: roleMap }),
      });
      toast(t("Vault settings saved"), "success");
    });
  }

  // ---------- shared vault, notifications (FR-PDM-061/070) ----------

  private get seenKey() { return `mc:vaultSeen:${this.vault?.info.name ?? ""}:${this.user}`; }
  /** When this user last opened the notifications of this vault (a new user starts from now). */
  private get seenAt() {
    let s = storage.get(this.seenKey);
    if (!s) { s = new Date().toISOString(); storage.set(this.seenKey, s); }
    return s;
  }

  async notificationsDlg() {
    const v = this.vault;
    if (!v) return;
    const list = (await v.notifications(this.seenAt)).reverse();
    storage.set(this.seenKey, new Date().toISOString());
    this.unseen = 0;
    await this.render();
    this.dialog(t("Notifications"), list.length ? `<ul class="v-log">${list.map(e => `<li>${esc(fmtDate(e.at))} · <span translate="no">${esc(e.user)}</span> · ${esc(eventText(e.action, e.version))}${e.path ? ` · <span translate="no">${esc(e.path)}</span>` : ""}${e.details ? ` · <span translate="no">${esc(e.details)}</span>` : ""}${e.to ? ` → <b translate="no">${esc(ROLES.includes(e.to as Role) ? tn(e.to) : e.to)}</b>` : ""}</li>`).join("")}</ul>` : `<p class="muted">${esc(t("Nothing new since your last visit."))}</p>`, [[t("Close"), "cancel"]]);
  }

  async breakLock(id: string) {
    const v = this.vault;
    if (!v) return;
    const f = this.rec(id);
    const r = await this.form(t("Break lock"), `<p>${esc(t("{user} has had {name} checked out since {date}. Their changes that are not checked in stay on their computer, but they can no longer check them in.", { user: f.checkout?.user ?? "", name: f.path, date: f.checkout ? fmtDate(f.checkout.at) : "" }))}</p><label class="v-lbl">${esc(t("Reason"))}<input name="reason" maxlength="200" /></label>`, t("Break lock"));
    if (!r) return;
    await this.run(() => v.breakLock(id, r.reason as string));
  }

  // ---------- change orders and release packages (FR-PDM-053/054) ----------

  async newChange(ids: string[]) {
    const v = this.vault;
    if (!v) return;
    const body = `<div class="v-form"><label><span>${esc(t("Title"))}</span><input name="title" maxlength="120" autofocus /></label>
      <label><span>${esc(t("Notify"))}</span><select name="to">${["Approver", ...v.info.users].map(u => `<option value="${esc(u)}">${esc(ROLES.includes(u as Role) ? tn(u) : u)}</option>`).join("")}</select></label></div>
      <label class="v-lbl">${esc(t("Reason"))}<textarea name="reason" rows="3" maxlength="1000"></textarea></label>
      <p>${esc(t("Affected files"))}</p><div class="v-scroll v-pick">${this.files.map(f => `<label class="chk" translate="no"><input type="checkbox" name="f:${f.id}"${ids.includes(f.id) ? " checked" : ""} /> ${esc(f.path)} · ${esc(f.revision ?? "")}</label>`).join("")}</div>`;
    const r = await this.form(t("Change request"), body, t("Request"));
    if (!r) return;
    await this.run(async () => {
      const c = await v.requestChange(r.title as string, r.reason as string, this.files.filter(f => r[`f:${f.id}`]).map(f => f.id), r.to as string);
      toast(t("{n} requested", { n: c.number }), "success");
    });
  }

  async changesDlg() {
    const v = this.vault;
    if (!v) return;
    const list = (await v.changes()).reverse();
    const all = await v.files(true);
    const name = (id: string) => all.find(f => f.id === id)?.path ?? id;
    const approver = v.has("Approver");
    const rows = list.map(c => `<tr><td translate="no"><b>${esc(c.number)}</b></td><td translate="no">${esc(c.title)}<div class="muted">${esc(c.reason)}</div><div class="muted">${c.files.map(f => esc(name(f))).join(", ")}</div></td><td>${esc(t(c.state))}</td><td translate="no">${esc(c.requester)}</td><td class="v-acts">${approver && c.state === "Requested" ? `<button class="btn small" data-eco-ok="${c.id}">${esc(t("Approve"))}</button><button class="btn small" data-eco-no="${c.id}">${esc(t("Reject"))}</button>` : ""}${approver && c.state === "Approved" ? `<button class="btn small" data-eco-close="${c.id}">${esc(t("Close and release"))}</button>` : ""}</td></tr>`).join("");
    const d = this.dialog(t("Change orders"), `<p class="muted">${esc(t("A request lists the files to change and why. Approving it moves released files to Change pending; closing it releases them together with new revisions and records a release package."))}</p>${list.length ? `<div class="v-scroll"><table class="v-table"><thead><tr><th>${esc(t("Number"))}</th><th>${esc(t("Title"))}</th><th>${esc(t("State"))}</th><th>${esc(t("User"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="muted">${esc(t("No change requests yet."))}</p>`}`, [[t("Close"), "cancel"], [t("New request…"), "new"]]);
    const act = (sel: string, fn: (id: string) => Promise<unknown>) => d.el.querySelectorAll<HTMLElement>(`[${sel}]`).forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      d.el.close();
      await this.run(() => fn(b.getAttribute(sel)!));
      void this.changesDlg();
    }));
    act("data-eco-ok", id => v.approveChange(id));
    act("data-eco-close", async id => { const c = await v.closeChange(id); toast(t("{n} closed: files released", { n: c.number }), "success"); });
    d.el.querySelectorAll<HTMLElement>("[data-eco-no]").forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      d.el.close();
      const r = await this.form(t("Reject"), `<label class="v-lbl">${esc(t("Comment (required)"))}<textarea name="comment" rows="2" maxlength="500" required autofocus></textarea></label>`, t("Reject"));
      if (r) await this.run(() => v.rejectChange(b.dataset.ecoNo!, r.comment as string));
      void this.changesDlg();
    }));
    if (await d.done === "new") await this.newChange(this.sel ? [this.sel] : []);
  }

  async packagesDlg() {
    const v = this.vault;
    if (!v) return;
    const list = await v.baselines();
    const d = this.dialog(t("Release packages"), list.length ? `<div class="v-scroll"><table class="v-table"><tbody>${list.map(b => `<tr><td translate="no"><b>${esc(b.name)}</b><div class="muted">${b.files.map(f => `${esc(f.path)}${f.rev ? ` ${esc(f.rev)}` : ""}`).join(", ")}</div></td><td>${esc(fmtDate(b.at))}</td><td class="v-acts"><button class="btn small" data-zip="${b.id}">${esc(t("Export ZIP"))}</button></td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">${esc(t("Files released together, or by a change order, are recorded here."))}</p>`, [[t("Close"), "cancel"]]);
    d.el.querySelectorAll<HTMLElement>("[data-zip]").forEach(b => b.addEventListener("click", async e => {
      e.preventDefault();
      try {
        const bl = list.find(x => x.id === b.dataset.zip)!;
        download(`${bl.name.replace(/[\\/:*?"<>|]/g, "_")}.zip`, (await zip(await v.baselineEntries(bl.id))) as BlobPart, "application/zip");
      } catch (er) { toast(errText(er), true); }
    }));
  }

  // ---------- workflow editor (FR-PDM-035) ----------

  async workflowDlg(wf?: Workflow) {
    const v = this.vault;
    if (!v) return;
    const w: Workflow = wf ?? structuredClone(v.workflow);
    const admin = v.has("Admin"), dis = admin ? "" : " disabled";
    // The default first state is stored as "Work in progress" and shown as "Draft" (tn): a name left as shown keeps the stored one.
    const opts = (sel: string) => w.states.map(s => `<option value="${esc(s.name)}"${s.name === sel ? " selected" : ""}>${esc(tn(s.name))}</option>`).join("");
    const states = w.states.map((s, i) => `<tr data-s="${i}"><td><input name="name" value="${esc(tn(s.name))}" maxlength="40" aria-label="${esc(t("State"))}" translate="no"${dis} /></td><td><input type="color" name="color" value="${esc(s.color)}" aria-label="${esc(t("Colour"))}"${dis} /></td><td><input type="checkbox" name="checkout"${s.checkout ? " checked" : ""} aria-label="${esc(t("Can be checked out"))}"${dis} /></td><td><input type="checkbox" name="released"${s.released ? " checked" : ""} aria-label="${esc(t("Released"))}"${dis} /></td><td><input type="checkbox" name="obsolete"${s.obsolete ? " checked" : ""} aria-label="${esc(t("Obsolete"))}"${dis} /></td><td>${admin ? `<button class="btn small" data-del-s="${i}" aria-label="${esc(t("Delete"))}">✕</button>` : ""}</td></tr>`).join("");
    const trs = w.transitions.map((x, i) => `<tr data-t="${i}"><td><input name="name" value="${esc(x.name)}" maxlength="40" aria-label="${esc(t("Transition"))}" translate="no"${dis} /></td><td><select name="from" aria-label="${esc(t("From"))}" translate="no"${dis}>${opts(x.from)}</select></td><td><select name="to" aria-label="${esc(t("To"))}" translate="no"${dis}>${opts(x.to)}</select></td>
      <td><select name="revision" aria-label="${esc(t("Revision"))}"${dis}><option value=""></option><option value="release"${x.revision === "release" ? " selected" : ""}>${esc(t("Next revision"))}</option><option value="pre"${x.revision === "pre" ? " selected" : ""}>${esc(t("Pre-release"))}</option></select></td>
      <td><select name="role" aria-label="${esc(t("Role"))}"${dis}><option value=""></option>${ROLES.map(r => `<option value="${r}"${x.role === r ? " selected" : ""}>${esc(tn(r))}</option>`).join("")}</select></td>
      <td><input type="checkbox" name="comment"${x.comment ? " checked" : ""} aria-label="${esc(t("Needs a comment"))}"${dis} /></td><td><input type="checkbox" name="refs"${x.refsReleased ? " checked" : ""} aria-label="${esc(t("Referenced files released"))}"${dis} /></td>
      <td><input name="fields" value="${esc((x.fields ?? []).join(", "))}" aria-label="${esc(t("Required fields"))}" maxlength="200"${dis} /></td><td>${admin ? `<button class="btn small" data-del-t="${i}" aria-label="${esc(t("Delete"))}">✕</button>` : ""}</td></tr>`).join("");
    const body = `<p class="muted">${esc(t("States and the transitions between them. A transition can give the next revision, need a role, a comment, filled fields or released referenced files."))}</p>
      <div class="v-scroll"><table class="v-table v-wf"><thead><tr><th>${esc(t("State"))}</th><th>${esc(t("Colour"))}</th><th>${esc(t("Check-out"))}</th><th>${esc(t("Released"))}</th><th>${esc(t("Obsolete"))}</th><th></th></tr></thead><tbody>${states}</tbody></table>
      ${admin ? `<button class="btn small" data-add-s>${esc(t("Add state"))}</button>` : ""}
      <table class="v-table v-wf"><thead><tr><th>${esc(t("Transition"))}</th><th>${esc(t("From"))}</th><th>${esc(t("To"))}</th><th>${esc(t("Revision"))}</th><th>${esc(t("Role"))}</th><th>${esc(t("Comment"))}</th><th>${esc(t("Refs released"))}</th><th>${esc(t("Required fields"))}</th><th></th></tr></thead><tbody>${trs}</tbody></table>
      ${admin ? `<button class="btn small" data-add-t>${esc(t("Add transition"))}</button>` : ""}</div>
      <div class="row"><label>${esc(t("Initial state"))} <select name="initial" translate="no"${dis}>${opts(w.initial)}</select></label></div>`;
    const d = this.dialog(t("Workflow"), body, admin ? [[t("Cancel"), "cancel"], [t("Export JSON"), "export"], [t("Import JSON…"), "import"], [t("Reset to default"), "reset"], [t("Save"), "ok"]] : [[t("Export JSON"), "export"], [t("Close"), "cancel"]]);
    // Reads the table back into a workflow (renamed states follow in the transitions).
    const read = (): Workflow => {
      const names = new Map<string, string>();
      const st = [...d.el.querySelectorAll<HTMLElement>("[data-s]")].map(r => {
        const old = w.states[+r.dataset.s!], q = (n: string) => r.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
        const typed = q("name").value.trim(), name = !typed || typed === tn(old.name) ? old.name : typed;
        names.set(old.name, name);
        return { name, color: q("color").value, checkout: q("checkout").checked, ...(q("released").checked ? { released: true } : {}), ...(q("obsolete").checked ? { obsolete: true } : {}) };
      });
      const rn = (x: string) => names.get(x) ?? x;
      const tr = [...d.el.querySelectorAll<HTMLElement>("[data-t]")].map(r => {
        const q = (n: string) => r.querySelector<HTMLInputElement>(`[name="${n}"]`)!;
        const fields = q("fields").value.split(",").map(x => x.trim()).filter(Boolean);
        return { name: q("name").value.trim() || "Transition", from: rn(q("from").value), to: rn(q("to").value), ...(q("revision").value ? { revision: q("revision").value as "release" } : {}), ...(q("role").value ? { role: q("role").value as Role } : {}), ...(q("comment").checked ? { comment: true } : {}), ...(q("refs").checked ? { refsReleased: true } : {}), ...(fields.length ? { fields } : {}) };
      });
      return { name: w.name, initial: rn(d.el.querySelector<HTMLSelectElement>('[name="initial"]')!.value), states: st, transitions: tr };
    };
    // The same dialog element is reused: open the next one once this one has finished closing.
    const reopen = (nw: Workflow) => { void d.done.then(() => this.workflowDlg(nw)); d.el.close("redraw"); };
    d.el.querySelector("[data-add-s]")?.addEventListener("click", e => { e.preventDefault(); const nw = read(); nw.states.push({ name: `State ${nw.states.length + 1}`, color: "#64748b", checkout: false }); reopen(nw); });
    d.el.querySelector("[data-add-t]")?.addEventListener("click", e => { e.preventDefault(); const nw = read(); nw.transitions.push({ name: "Transition", from: nw.states[0].name, to: nw.states[nw.states.length - 1].name }); reopen(nw); });
    d.el.querySelectorAll<HTMLElement>("[data-del-s]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); const nw = read(); const gone = nw.states.splice(+b.dataset.delS!, 1)[0]; nw.transitions = nw.transitions.filter(x => x.from !== gone.name && x.to !== gone.name); if (nw.initial === gone.name) nw.initial = nw.states[0]?.name ?? ""; reopen(nw); }));
    d.el.querySelectorAll<HTMLElement>("[data-del-t]").forEach(b => b.addEventListener("click", e => { e.preventDefault(); const nw = read(); nw.transitions.splice(+b.dataset.delT!, 1); reopen(nw); }));
    const a = await d.done;
    if (a === "redraw" || a === "cancel" || !a) return;
    if (a === "export") { download(`${v.info.name}-workflow.json`, JSON.stringify(admin ? read() : w, null, 2), "application/json"); return; }
    if (a === "reset") { if (await confirmModal(t("Replace the workflow with the default one?"), t("Reset to default"))) await this.run(async () => { await v.saveSettings({ workflow: defaultWorkflow() }); toast(t("Workflow saved"), "success"); }); return; }
    if (a === "import") {
      askFile(".json", async file => {
        try { const nw = JSON.parse(await file.text()) as Workflow; if (!Array.isArray(nw.states) || !Array.isArray(nw.transitions)) throw new VaultError("Not a workflow file."); void this.workflowDlg(nw); } catch (er) { toast(errText(er), true); }
      });
      return;
    }
    const nw = read();
    // States in use must still exist.
    const missing = [...new Set(this.files.map(f => f.state))].filter(s2 => !nw.states.some(x => x.name === s2));
    if (missing.length) { toast(t("Files are still in {list}: keep those states.", { list: missing.join(", ") }), true); void this.workflowDlg(nw); return; }
    await this.run(async () => { await v.saveSettings({ workflow: nw }); toast(t("Workflow saved"), "success"); });
  }

  // ---------- dialogs ----------

  dialog(title: string, html: string, buttons: [string, string][]) {
    // A new element every time: a dialog's close event comes a task after it closes, so on a reused element the
    // event of the dialog before would answer the new one at once (it then stayed open with nothing listening).
    const old = document.getElementById("vault-dlg") as HTMLDialogElement | null;
    if (old) { if (old.open) old.close(); old.remove(); }
    const d = document.createElement("dialog");
    d.id = "vault-dlg";
    d.className = "modal v-dlg";
    d.setAttribute("aria-labelledby", "vault-dlg-title");
    document.body.appendChild(d);
    d.innerHTML = `<form method="dialog"><h3 id="vault-dlg-title" translate="no">${esc(title)}</h3><div class="v-body">${html}</div><div class="row end">${buttons.map(([l, v], i) => `<button class="btn${i === buttons.length - 1 && buttons.length > 1 ? " primary" : ""}" value="${v}"${v === "cancel" ? " formnovalidate" : ""}>${esc(l)}</button>`).join("")}</div></form>`;
    d.returnValue = "";
    // The page itself is no opener: a command that awaited before asking (Check in reads the references first) finds
    // the menu item already gone and focus on the body.
    const was = document.activeElement as HTMLElement | null, opener = was && was !== document.body && was !== document.documentElement ? was : null;
    const fromMenu = !!opener?.closest("#vault-menu") || !opener && performance.now() - menuUsed < 3000;
    d.showModal();
    // First focus: a marked field, else the first field that takes input, else the first footer button (the safe one),
    // never a button in the body (the Workflow dialog's first one deleted a state).
    (d.querySelector<HTMLElement>("[autofocus]") ?? d.querySelector<HTMLElement>(".v-body :is(input:not([type=hidden]):not([type=file]), select, textarea):not(:disabled)") ?? d.querySelector<HTMLElement>(":scope > form > .row.end button"))?.focus();
    const el = d;
    trapFocus(d, () => d.open);
    // Back to what opened it; a Vault menu item or a row menu is gone by then, so the Vault button (or the panel) takes it.
    const back = () => {
      const seen = (e: HTMLElement | null) => !!e && e.isConnected && e.getClientRects().length > 0;
      const btn = document.getElementById("vault-btn"), row = [document.querySelector<HTMLElement>("#vault-ex:not([hidden]) .vx-row.sel"), this.host.querySelector<HTMLElement>(".v-row.sel")].find(seen) ?? null;
      const to = seen(opener) ? opener : (fromMenu ? [btn, row] : [row, btn]).find(seen);
      to?.focus?.();
    };
    // What the dialog did often redraws the panel or loads a document afterwards, which drops focus again: look
    // a few times while that settles and put it back when it fell to the page.
    const keep = () => { back(); for (const ms of [0, 250, 800, 1800]) setTimeout(() => { const a = document.activeElement; if (!document.querySelector("dialog[open]") && (!a || a === document.body || !a.isConnected)) back(); }, ms); };
    const done = new Promise<string>(res => el.addEventListener("close", () => { keep(); res(el.returnValue); }, { once: true }));
    return { el, done };
  }

  /** The check-in comment box: required (the dialog stays open until it is filled) when the vault asks for one. */
  private commentField(v: Vault) {
    const need = !!v.info.commentRequired;
    return `<label class="v-lbl">${esc(need ? t("Comment (required)") : t("Comment"))}<textarea name="comment" rows="3" maxlength="500"${need ? " required" : ""} autofocus></textarea></label>`;
  }

  /** A small form; resolves to its values, or null when cancelled. */
  private async form(title: string, html: string, ok: string): Promise<Record<string, string | boolean> | null> {
    const d = this.dialog(title, html, [[t("Cancel"), "cancel"], [ok, "ok"]]);
    // Enter in a field means OK (the form's first button is Cancel, which a plain Enter would press).
    d.el.addEventListener("keydown", e => {
      const el = e.target as HTMLElement;
      if (e.key !== "Enter" || e.isComposing || !(el instanceof HTMLInputElement) || el.type === "checkbox") return;
      e.preventDefault();
      d.el.querySelector("form")?.requestSubmit(d.el.querySelector<HTMLButtonElement>('button[value="ok"]'));
    });
    // Select all / none / only documents over a list of files.
    d.el.querySelectorAll<HTMLElement>("[data-all]").forEach(b => b.addEventListener("click", e => {
      e.preventDefault();
      d.el.querySelectorAll<HTMLInputElement>(".v-pick input[type=checkbox]").forEach(c => {
        const name = c.parentElement?.textContent?.trim() ?? "";
        c.checked = b.dataset.all === "docs" ? /\.mcad(prt|asm|drw)$/i.test(name) : b.dataset.all === "1";
      });
    }));
    const a = await d.done;
    if (a !== "ok") return null;
    const out: Record<string, string | boolean> = {};
    d.el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("[name]").forEach(x => { out[x.name] = x instanceof HTMLInputElement && x.type === "checkbox" ? x.checked : x.value; });
    return out;
  }

  // ---------- view ----------

  /** Renders run one after another, so the last one asked for is the last one drawn. */
  private rendering: Promise<void> = Promise.resolve();
  render(): Promise<void> {
    return (this.rendering = this.rendering.then(() => this.draw()).catch(e => { console.error(e); }));
  }

  private async draw() {
    const h = this.host, v = this.vault;
    const user = `<label class="v-user">${esc(t("User"))} <input id="v-user" value="${esc(this.user)}" maxlength="40" autocomplete="name" translate="no" /></label>`;
    if (!v) {
      const ws = await workspace();
      // A re-render (the tab was shown again) keeps a name being typed.
      const names = ws ? (await ws.list()).filter(e => e.kind === "dir").map(e => e.name).sort() : [];
      const fsa = this.foldersOk;
      const folders = fsa ? await vaultFolders() : [];
      // Read after the last await: a name typed while the folders were read is kept.
      const typed = h.querySelector<HTMLInputElement>("#v-name")?.value ?? "";
      const c = cloud(), on = c.state === "ok" || c.state === "offline";
      const cloudPart = `<p class="v-h">${esc(t("In the cloud"))}</p>
        ${on ? `${c.me?.vaults.length ? `<div class="v-list">${c.me.vaults.map(x => `<button class="btn small" data-opencloud="${esc(x.name)}" translate="no">${esc(x.name)}</button>`).join("")}</div>` : ""}<p class="cl-startroom">${roomHtml()}</p>
        <div class="row"><button class="btn small${c.me?.vaults.length ? "" : " primary"}" data-a="new-cloud">${esc(t("New cloud vault…"))}</button><button class="btn small" data-a="cloud">${esc(t("Manage cloud vaults…"))}</button></div>`
          : `<p class="muted">${esc(c.state === "signedout" ? t("You are signed out of {host}.", { host: c.host }) : t("On your own server, so every computer you sign in on sees the same files."))}</p><div class="row"><button class="btn small" data-a="connect-cloud">${esc(c.state === "signedout" ? t("Sign in") : t("Connect a cloud vault…"))}</button></div>`}`;
      if (on) c.touch();
      h.innerHTML = `<div class="pad v-start">
        <p class="muted">${esc(t("A vault keeps every version of your files, with check-out, check-in, history and an audit trail."))}</p>
        ${on ? cloudPart : ""}
        ${user}
        ${names.length ? `<p class="v-h">${esc(tApp("Vaults in this browser", "Vaults in the app"))}</p><div class="v-list">${names.map(n => `<button class="btn small" data-openws="${esc(n)}" translate="no">${esc(n)}</button>`).join("")}</div>` : ""}
        <label class="v-lbl" for="v-name">${esc(t("Vault name"))}</label><div class="row"><input id="v-name" value="${esc(typed)}" maxlength="60" aria-describedby="v-name-err" /><button class="btn small primary" data-a="new-ws"${ws ? "" : " disabled"}>${esc(t("New vault"))}</button></div><p class="field-err v-ferr" id="v-name-err" hidden></p>
        <div class="row"><button class="btn small" data-a="import"${ws ? "" : " disabled"}>${esc(t("Import vault ZIP…"))}</button><input type="file" id="v-zip" accept=".zip" hidden /></div>
        <p class="v-h">${esc(t("Vault in a folder on this computer"))}</p>
        ${fsa ? `<p class="muted">${esc(t("Pick any folder, also on a network drive or a synced one: the vault's files and all their versions are kept there."))}</p>
        ${folders.length ? `<div class="v-list">${folders.map(f => `<button class="btn small" data-openfolder="${esc(f.key)}" title="${esc(t("Open the vault in this folder"))}" translate="no">${esc(f.name)}</button>`).join("")}</div>` : ""}
        <div class="row"><button class="btn small primary" data-a="new-dir">${esc(t("New vault in a folder…"))}</button><button class="btn small" data-a="open-dir">${esc(t("Open vault folder…"))}</button></div>`
          : `<p class="muted v-nofsa">${esc(t("A vault in a folder needs Chrome or Edge on a computer. In this browser, use a browser vault and Export ZIP for backups."))}</p>`}
        ${on ? "" : cloudPart}
      </div>`;
    } else {
      const many = this.selected, picked = new Set(many);
      const sel = many.length === 1 ? this.rec(many[0]) : null;
      const st = sel ? this.state.get(sel.id) : undefined;
      const row = (f: FileRec, depth = 0) => {
        const s = this.state.get(f.id) ?? { mine: false, by: null, modified: false, missing: false };
        const lock = f.checkout ? `<span class="v-lock${s.mine ? " mine" : ""}" title="${esc(t("Checked out by {user}", { user: f.checkout.user }))}">${icon("lock", 14)} <span translate="no">${esc(f.checkout.user)}</span></span>` : "";
        const color = v.stateOf(f.state).color;
        const pn = f.card?.[PART_NUMBER];
        const on = picked.has(f.id);
        const of = f.outputOf ? this.files.find(x => x.id === f.outputOf!.id) : undefined;
        return `<button class="v-row${on ? " sel" : ""}${of ? " v-out" : ""}" data-id="${f.id}" aria-pressed="${on}" aria-haspopup="menu"${depth ? ` style="--d:${depth}" title="${esc(f.path)}"` : ""}><span class="v-name" translate="no">${of ? '<span aria-hidden="true">↳ </span>' : ""}${esc(depth ? f.path.split("/").pop()! : f.path)}</span>${of ? `<span class="v-meta v-outof">${esc(t("Release file of {name}", { name: of.path.split("/").pop()! }))}${f.outputOf!.rev ? ` · ${esc(t("Rev {rev}", { rev: f.outputOf!.rev }))}` : ""} · v${f.outputOf!.version}</span>` : ""}<span class="v-meta"><span class="v-state"><i style="background:${esc(color)}"></i>${esc(tn(f.state))}</span>${f.revision ? ` · ${esc(t("Rev {rev}", { rev: f.revision }))}` : ""} · ${esc(t(f.kind))} · v${v.latest(f).n}${pn ? ` · <span translate="no">${esc(pn)}</span>` : ""}${s.modified ? ` · <b>${esc(t("modified"))}</b>` : ""}${s.missing ? ` · ${esc(t("no local copy"))}` : ""} ${lock}</span></button>`;
      };
      const trs = sel ? v.allowedTransitions(sel) : [];
      // A checked-out file has states to go to once it is checked in: say so instead of offering them.
      const trsLater = !!sel?.checkout && v.transitionsOf(sel).length > 0;
      const acts = sel ? `<div class="v-acts" aria-label="${esc(t("Selected file"))}">
        <div class="v-acts-h" translate="no">${esc(sel.path)}</div>
        <div class="row">
        <button class="btn small primary" data-a="open">${esc(t("Open"))}</button>
        ${!sel.checkout && v.stateOf(sel.state).checkout ? `<button class="btn small" data-a="co">${esc(t("Check out"))}</button>` : ""}
        ${st?.mine ? `<button class="btn small" data-a="ci">${esc(t("Check in"))}</button><button class="btn small" data-a="undo">${esc(t("Undo check-out"))}</button>` : ""}
        <button class="btn small" data-a="latest">${esc(t("Get latest"))}</button>
        <button class="btn small" data-a="hist">${esc(t("History"))}</button>
        <button class="btn small" data-a="dl">${esc(t("Download"))}</button>
        ${this.versionWhy(sel.id) ? "" : `<button class="btn small" data-a="newver">${esc(t("New version…"))}</button>`}
        ${sel.kind === "drawing" ? `<button class="btn small" data-a="pdf">${esc(t("PDF"))}</button>` : ""}
        </div>
        ${trs.length ? `<div class="row v-trs"><span class="muted">${esc(t("Change state"))}:</span>${trs.map(x => `<button class="btn small" data-tr="${esc(x.name)}">${esc(tn(x.name))}</button>`).join("")}</div>` : trsLater ? `<p class="muted v-trs-later">${esc(t("Check it in to change its state."))}</p>` : ""}
        <div class="row">
        <button class="btn small" data-a="card">${esc(t("Data card"))}</button>
        <button class="btn small" data-a="contains">${esc(t("Contains"))}</button>
        <button class="btn small" data-a="used">${esc(t("Where used"))}</button>
        <button class="btn small" data-a="rename">${esc(t("Rename / move…"))}</button>
        <button class="btn small" data-a="copy">${esc(t("Copy tree…"))}</button>
        <button class="btn small" data-a="del">${esc(t("Delete"))}</button>
        <button class="btn small" data-a="eco">${esc(t("Request change…"))}</button>
        ${sel.checkout && !st?.mine && v.has("Admin") ? `<button class="btn small" data-a="break">${esc(t("Break lock"))}</button>` : ""}
        </div>
        ${this.conflicts.length ? `<p class="v-warn">${esc(t("Also checked out at the same time by {list}: the earlier check-out holds the lock.", { list: this.conflicts.join(", ") }))}</p>` : ""}
        ${(() => {
          const b = this.behindList.find(x => x.id === sel.id);
          if (!b) return "";
          const why = this.updateBlock(sel.id);
          return `<div class="v-warn v-stale"><p>${esc(sel.kind === "drawing" ? t("The model has a newer version in the vault:") : t("Uses older versions of:"))}</p><ul>${b.refs.map(x => `<li translate="no">${esc(x.path)} · v${x.version} → v${x.latest}</li>`).join("")}</ul>${why ? `<p class="muted">${esc(why)}</p>` : `<button class="btn small" data-a="upd" title="${esc(st?.mine ? t("The working copy takes the latest versions; check it in to keep them") : t("Checked out, updated and checked in as a new version"))}">${esc(t("Update"))}</button>`}</div>`;
        })()}
        ${this.cardSummary(sel)}
        ${this.details(sel)}
      </div>` : "";
      const multi = many.length > 1 ? (() => {
        const trsM = this.commonTransitions(many);
        return `<div class="v-acts v-multi" aria-label="${esc(t("Selected files"))}">
        <div class="v-acts-h">${esc(t("{n} files selected", { n: many.length }))} <button class="btn small ghost" data-a="selnone">${esc(t("Clear selection"))}</button></div>
        <div class="row">
        ${many.some(id => this.canCheckOut(id)) ? `<button class="btn small" data-a="mco">${esc(t("Check out"))}</button>` : ""}
        ${many.some(id => this.isMine(id)) ? `<button class="btn small" data-a="mci">${esc(t("Check in"))}</button><button class="btn small" data-a="mundo">${esc(t("Undo check-out"))}</button>` : ""}
        <button class="btn small" data-a="mlatest">${esc(t("Get latest"))}</button>
        <button class="btn small" data-a="mdel">${esc(t("Delete"))}</button>
        </div>
        ${trsM.length ? `<div class="row v-trs"><span class="muted">${esc(t("Change state"))}:</span>${trsM.map(x => `<button class="btn small" data-mtr="${esc(x)}">${esc(tn(x))}</button>`).join("")}</div>` : `<p class="muted">${esc(t("The selected files have no state change in common."))}</p>`}
        </div>`;
      })() : "";
      const shown = this.shownFiles;
      // Folder headers (FR-PDM-080): one per folder level, foldable; files indented under them.
      const list = (() => {
        if (!shown.some(f => f.path.includes("/"))) return shown.map(f => row(f)).join("");
        const count = (dir: string) => shown.filter(f => f.path.startsWith(`${dir}/`)).length;
        let out = "", cur: string[] = [];
        for (const f of shown) {
          const dirs = f.path.split("/").slice(0, -1);
          let k = 0;
          while (k < cur.length && k < dirs.length && cur[k] === dirs[k]) k++;
          for (let i = k; i < dirs.length; i++) {
            const dir = dirs.slice(0, i + 1).join("/");
            if (i > 0 && this.folded(dirs.slice(0, i).join("/") + "/x")) continue;
            const open = !this.closedDirs.has(dir);
            out += `<button class="v-folder" data-folder="${esc(dir)}" aria-expanded="${open}" style="--d:${i}"><span class="v-twist" aria-hidden="true">${chev(open ? "down" : "right")}</span><span translate="no">${esc(dirs[i])}</span> <span class="muted">${count(dir)}</span></button>`;
          }
          cur = dirs;
          if (!this.folded(f.path)) out += row(f, dirs.length);
        }
        return out;
      })();
      const chipN = (c: Chip) => (this.found ? this.files.filter(f => this.found!.ids.has(f.id)) : this.files).filter(this.chipTest(c)).length;
      const chips = this.files.length ? `<div class="v-chips" role="group" aria-label="${esc(t("Show"))}">${CHIPS.filter(([c]) => c === "all" || c === this.filter || chipN(c)).map(([c, l]) => `<button class="v-chip${c === this.filter ? " on" : ""}" data-chip="${c}" aria-pressed="${c === this.filter}">${esc(t(l))}${c === "all" ? "" : ` <span class="v-chip-n">${chipN(c)}</span>`}</button>`).join("")}</div>` : "";
      h.innerHTML = `<div class="pad v-top"><div class="v-title"><b translate="no" title="${esc(v.info.name)}">${esc(v.info.name)}</b><span class="v-who muted" title="${esc(t("User"))}" translate="no">${esc(this.user)}</span><button class="btn small" data-a="explorer" title="${esc(t("The vault as a file manager in a tab of its own: folders, columns, preview, history"))}">${esc(t("Explorer"))}</button><button class="btn small v-more" data-a="more" aria-haspopup="menu" title="${esc(t("More vault commands"))}" aria-label="${esc(t("More vault commands"))}">⋯${this.unseen ? ` <span class="v-badge">${this.unseen}</span>` : ""}</button><button class="btn small" data-a="close">${esc(t("Close vault"))}</button></div>
        <div class="row"><button class="btn small" data-a="add">${esc(t("Add files…"))}</button>${this.where === "cloud" ? "" : `<button class="btn small" data-a="addfolder" title="${esc(t("Files already in the vault folder go in where they are, subfolders and all"))}">${esc(t("Add files in this folder…"))}</button>`}<button class="btn small" data-a="savepart"${this.app.doc() && !this.openId ? "" : " disabled"} title="${esc(t("The open part, assembly or drawing becomes a vault file, checked out to you"))}">${esc(t("Save to vault"))}</button>${this.behindCount ? `<button class="btn small v-behind-btn" data-a="behind" title="${esc(t("Assemblies and drawings that use older versions, and local copies behind the vault"))}">${esc(t("{n} behind", { n: this.behindCount }))}</button>` : ""}</div>
        <div class="row v-search"><input id="v-q" type="search" value="${esc(this.found?.label ?? "")}" placeholder="${esc(t("Search the vault"))}" aria-label="${esc(t("Search the vault"))}" /><button class="btn small" data-a="search">${esc(t("Advanced…"))}</button>${this.found ? `<button class="btn small" data-a="clearq">${esc(t("Clear"))}</button>` : ""}</div>
        <input type="file" id="v-files" multiple hidden /></div>
        ${this.where === "cloud" ? `<div class="v-cloud" role="status" tabindex="-1">${cloudLine()}</div>` : ""}
        ${this.smartHtml(shown.length)}
        ${chips}
        <div class="v-files" role="group" tabindex="-1" aria-label="${esc(t("Vault files"))}">${shown.length ? list : this.found ? `<p class="muted pad v-none">${esc(t("No file matches “{q}”", { q: this.found.label }))} <button class="btn small" data-a="clearq">${esc(t("Clear search"))}</button></p>${this.smart?.relax.length ? `<div class="pad v-relax">${this.smart.relax.map(r => `<button class="btn small" data-qrelax="${esc(r.key)}">${esc(t("Without “{c}”: {n} file|Without “{c}”: {n} files", { c: r.label, n: r.n }))}</button>`).join("")}</div>` : ""}` : this.filter !== "all" ? `<p class="muted pad v-none">${esc(t("No file in this view"))} <button class="btn small" data-chip="all">${esc(t("Show all files"))}</button></p>` : `<p class="muted pad v-none">${esc(t("No files yet: add files or save the open part to the vault."))}</p>`}</div>
        ${multi || acts}`;
    }
    this.wire();
  }

  /** The found line, the chips a sentence was read into and Ask the Assistant (FR-AI-090..092). */
  private smartHtml(n: number): string {
    if (!this.found) return "";
    const sm = this.smart, read = sm && !sm.chips.every(c => c.t === "word") ? sm.chips : [];
    const ready = !notReady(loadConfig());
    const ask = sm && sm.by === "rules" && ready && (!n || hasLoose(sm.chips))
      ? sm.asking
        ? `<span class="v-asking" role="status">${esc(t("Asking the Assistant…"))}</span> <button class="btn small" data-a="askstop">${esc(t("Stop"))}</button>`
        : `<button class="btn small" data-a="askai" title="${esc(t("Only the vault's state, field and kind names go to the model, never file names or values"))}">${esc(t("Ask the Assistant"))}</button>`
      : "";
    const chips = read.length ? `<div class="v-qchips" role="group" tabindex="-1" aria-label="${esc(sm!.by === "ai" ? t("Search conditions read by the Assistant") : t("Search conditions"))}">${sm!.by === "ai" ? `<span class="v-qby">${esc(t("Assistant:"))}</span>` : ""}${read.map(c => { const l = chipText(c); return `<span class="v-qchip">${esc(l)}<button class="v-qx" data-qx="${esc(c.key)}" aria-label="${esc(t("Remove “{c}”", { c: l }))}" title="${esc(t("Remove “{c}”", { c: l }))}">×</button></span>`; }).join("")}</div>` : "";
    return `${chips}<p class="muted pad v-found" role="status">${esc(t("{n} file found|{n} files found", { n }))}${ask ? ` ${ask}` : ""}</p>
      ${sm?.err ? `<p class="pad v-aierr" role="alert" tabindex="-1">${esc(sm.err)}</p>` : ""}
      ${sm?.dropped?.length ? `<p class="muted pad v-aidrop">${esc(t("Left out, the vault has no such names: {list}", { list: sm.dropped.join(", ") }))}</p>` : ""}`;
  }

  /** The cloud line's button (also the explorer's). */
  cloudAct(a: "signin" | "retry" | "room") {
    if (a === "signin") void connectDlg(this);
    else if (a === "retry") void cloud().refresh().then(() => this.refresh()).catch(e => toast(errText(e), true));
    else void this.storage();
  }

  private wire() {
    const h = this.host;
    h.querySelector<HTMLInputElement>("#v-user")?.addEventListener("change", e => {
      const u = (e.target as HTMLInputElement).value.trim();
      if (u) { storage.set("mc:vaultUser", u); if (this.vault && !this.vault.secured) this.vault.user = u; void this.refresh(); }
    });
    h.querySelectorAll<HTMLElement>("[data-openws]").forEach(b => b.addEventListener("click", () => void this.openInBrowser(b.dataset.openws!).catch(e => toast(t((e as Error).message), true))));
    h.querySelectorAll<HTMLElement>("[data-openfolder]").forEach(b => b.addEventListener("click", () => void this.openFolder(b.dataset.openfolder!)));
    h.querySelectorAll<HTMLElement>("[data-opencloud]").forEach(b => b.addEventListener("click", () => void this.openCloud(b.dataset.opencloud!)));
    const line = h.querySelector<HTMLElement>(".v-cloud");
    if (line) bindCloudLine(line, a => this.cloudAct(a));
    const refocus = (sel: string) => h.querySelector<HTMLElement>(sel)?.focus();
    h.querySelectorAll<HTMLElement>(".v-folder").forEach(b => {
      const dir = b.dataset.folder!;
      b.addEventListener("click", () => { this.toggleFolder(dir); void this.render().then(() => refocus(`.v-folder[data-folder="${CSS.escape(dir)}"]`)); });
      b.addEventListener("keydown", e => {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); this.toggleFolder(dir, e.key === "ArrowRight"); void this.render().then(() => refocus(`.v-folder[data-folder="${CSS.escape(dir)}"]`)); }
        else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const all = [...h.querySelectorAll<HTMLElement>(".v-row, .v-folder")], k = all.indexOf(b);
          all[k + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
        }
      });
    });
    h.querySelector<HTMLDetailsElement>(".v-details")?.addEventListener("toggle", e => storage.set("mc:vaultDetails", (e.target as HTMLDetailsElement).open ? "1" : "0"));
    h.querySelectorAll<HTMLElement>("[data-goto]").forEach(b => b.addEventListener("click", () => {
      const id = b.dataset.goto!, f = this.files.find(x => x.id === id);
      if (!f) return;
      // A file hidden by a filter or a folded folder comes into view.
      if (!this.shownFiles.some(x => x.id === id)) { this.filter = "all"; this.found = null; }
      const dirs = f.path.split("/").slice(0, -1);
      dirs.forEach((_d, i) => this.closedDirs.delete(dirs.slice(0, i + 1).join("/")));
      this.pick(id);
      void this.render().then(() => { const r = h.querySelector<HTMLElement>(`.v-row[data-id="${id}"]`); r?.scrollIntoView({ block: "nearest" }); r?.focus(); });
    }));
    h.querySelectorAll<HTMLElement>("[data-chip]").forEach(b => b.addEventListener("click", () => {
      this.filter = b.dataset.chip as Chip;
      // Files the filter hides leave the selection.
      const keep = new Set(this.visibleFiles.map(f => f.id));
      const sel = this.selected.filter(id => keep.has(id));
      this.picked = sel.length > 1 ? new Set(sel) : new Set();
      this.sel = sel[0] ?? null;
      void this.render().then(() => refocus(`[data-chip="${b.dataset.chip}"]`));
    }));
    h.querySelectorAll<HTMLElement>(".v-row").forEach(b => {
      b.addEventListener("click", e => {
        this.pick(b.dataset.id!, { ctrl: e.ctrlKey || e.metaKey, shift: e.shiftKey });
        void this.render().then(() => { h.querySelector<HTMLElement>(`.v-row[data-id="${b.dataset.id}"]`)?.focus(); return this.loadConflicts(); });
      });
      b.addEventListener("dblclick", e => { if (!e.ctrlKey && !e.metaKey && !e.shiftKey) void this.openFile(b.dataset.id!); });
      // Right-click (or long press, or the menu key): the menu of the selection, or of this row when it is not selected.
      b.addEventListener("contextmenu", e => {
        e.preventDefault();
        const id = b.dataset.id!;
        if (!this.selected.includes(id)) this.pick(id);
        const r = b.getBoundingClientRect();
        const x = e.clientX || r.left + 24, y = e.clientY || r.bottom;
        void this.render().then(() => this.rowMenu(x, y));
      });
      b.addEventListener("keydown", e => {
        const rows = [...h.querySelectorAll<HTMLElement>(e.shiftKey ? ".v-row" : ".v-row, .v-folder")], k = rows.indexOf(b);
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault();
          const to = rows[k + (e.key === "ArrowDown" ? 1 : -1)];
          if (!to) return;
          if (e.shiftKey) { this.pick(to.dataset.id!, { shift: true }); void this.render().then(() => h.querySelector<HTMLElement>(`.v-row[data-id="${to.dataset.id}"]`)?.focus()); }
          else to.focus();
        } else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          this.pickAll();
          void this.render().then(() => h.querySelector<HTMLElement>(`.v-row[data-id="${b.dataset.id}"]`)?.focus());
        } else if (e.key === "Escape" && this.selected.length > 1) {
          e.preventDefault();
          this.pick(b.dataset.id!);
          void this.render().then(() => h.querySelector<HTMLElement>(`.v-row[data-id="${b.dataset.id}"]`)?.focus());
        } else if (e.key === "Delete" && this.selected.length) {
          e.preventDefault();
          const ids = this.selected;
          void (ids.length > 1 ? this.deleteMany(ids) : this.deleteFile(ids[0]));
        }
      });
    });
    const zipIn = h.querySelector<HTMLInputElement>("#v-zip");
    zipIn?.addEventListener("change", () => { const f = zipIn.files?.[0]; zipIn.value = ""; if (f) void this.importZip(f); });
    const files = h.querySelector<HTMLInputElement>("#v-files");
    files?.addEventListener("change", () => { const l = [...(files.files ?? [])]; files.value = ""; if (l.length) void this.addFiles(l); });
    h.querySelectorAll<HTMLElement>("[data-a]").forEach(b => b.addEventListener("click", () => {
      const id = this.sel;
      switch (b.dataset.a) {
        case "new-ws": void this.newBrowserVault(); break;
        case "new-dir": void this.pickFolder(true); break;
        case "open-dir": void this.pickFolder(false); break;
        case "close": void this.closeVault(); break;
        case "connect-cloud": void this.connectCloud(); break;
        case "new-cloud": void this.newCloudVault(); break;
        case "cloud": void this.cloudDlg(); break;
        case "add": files?.click(); break;
        case "addfolder": void this.addFolderFiles(); break;
        case "savepart": void this.saveOpenDoc(); break;
        case "audit": void this.auditTrail(); break;
        case "verify": void this.verify(); break;
        case "storage": void this.storage(); break;
        case "export": void this.exportZip(); break;
        case "import": zipIn?.click(); break;
        case "open": if (id) void this.openFile(id); break;
        case "co": if (id) void this.checkOut(id); break;
        case "ci": if (id) void this.checkIn(id); break;
        case "undo": if (id) void this.undoCheckOut(id); break;
        case "latest": if (id) void this.getLatest(id); break;
        case "hist": if (id) void this.history(id); break;
        case "dl": if (id) void this.downloadFiles([id]); break;
        case "newver": if (id) this.newVersion(id); break;
        case "card": if (id) void this.dataCard(id); break;
        case "pdf": if (id) void this.pdfOf(id); break;
        case "contains": if (id) void this.containsDlg(id); break;
        case "links": if (id) void this.updateLinks(id); break;
        case "used": if (id) void this.whereUsedDlg(id); break;
        case "rename": if (id) void this.renameDlg(id); break;
        case "copy": if (id) void this.copyTreeDlg(id); break;
        case "del": if (id) void this.deleteFile(id); break;
        case "bin": void this.recycleBinDlg(); break;
        case "settings": void this.settingsDlg(); break;
        case "search": void this.searchDlg(); break;
        case "clearq": this.smart?.asking?.abort(); this.found = null; this.smart = null; void this.render(); break;
        case "askai": void this.askAssistant(); break;
        case "askstop": this.smart?.asking?.abort(); break;
        case "changes": void this.changesDlg(); break;
        case "packages": void this.packagesDlg(); break;
        case "notes": void this.notificationsDlg(); break;
        case "workflow": void this.workflowDlg(); break;
        case "eco": if (id) void this.newChange([id]); break;
        case "behind": void this.behindDlg(); break;
        case "upd": if (id) void this.updateFromVault(id); break;
        case "explorer": this.onExplorer?.(); break;
        case "more": { const r = b.getBoundingClientRect(); this.moreMenu(r.left, r.bottom + 4, b); break; }
        case "selnone": if (this.sel) this.pick(this.sel); void this.render(); break;
        case "mco": void this.checkOutMany(this.selected); break;
        case "mci": void this.checkInMany(this.selected); break;
        case "mundo": void this.undoMany(this.selected); break;
        case "mlatest": void this.latestMany(this.selected); break;
        case "mdel": void this.deleteMany(this.selected); break;
        case "break": if (id) void this.breakLock(id); break;
      }
    }));
    h.querySelectorAll<HTMLElement>("[data-tr]").forEach(b => b.addEventListener("click", () => { if (this.sel) void this.transitionDlg(this.sel, b.dataset.tr!); }));
    h.querySelectorAll<HTMLElement>("[data-mtr]").forEach(b => b.addEventListener("click", () => void this.transitionDlg(this.selected, b.dataset.mtr!)));
    const q = h.querySelector<HTMLInputElement>("#v-q");
    q?.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); void this.smartFind(q.value); } });
    q?.addEventListener("search", () => { if (!q.value.trim()) void this.smartFind(""); });
    h.querySelectorAll<HTMLElement>("[data-qx]").forEach(b => b.addEventListener("click", async () => {
      const sm = this.smart;
      if (!sm) return;
      const at = sm.chips.findIndex(c => c.key === b.dataset.qx);
      await this.smartFind(sm.text, withoutChip(sm.chips, b.dataset.qx!), sm.by);
      // Focus moves to the chip that took its place, else back to the search box.
      const xs = this.host.querySelectorAll<HTMLElement>("[data-qx]");
      (xs[Math.min(at, xs.length - 1)] ?? this.host.querySelector<HTMLElement>("#v-q"))?.focus();
    }));
    h.querySelectorAll<HTMLElement>("[data-qrelax]").forEach(b => b.addEventListener("click", async () => {
      const sm = this.smart;
      if (sm) { await this.smartFind(sm.text, withoutChip(sm.chips, b.dataset.qrelax!), sm.by); this.host.querySelector<HTMLElement>(".v-qchips")?.focus(); }
    }));
    // Enter in the vault name box makes the vault, like its New vault button.
    h.querySelector<HTMLInputElement>("#v-name")?.addEventListener("input", e => { const i = e.target as HTMLInputElement; if (i.hasAttribute("aria-invalid")) { i.removeAttribute("aria-invalid"); const er = h.querySelector<HTMLElement>("#v-name-err"); if (er) er.hidden = true; } });
    h.querySelector<HTMLInputElement>("#v-name")?.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); h.querySelector<HTMLButtonElement>('[data-a="new-ws"]:not([disabled])')?.click(); } });
  }
}
