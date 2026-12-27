// The Vault menu (FR-PDM-002/080): the header's Vault button. With no vault open it creates or opens one, in
// a folder on disk or in the browser; with a vault open it has the commands for the document on screen
// (Save to vault, Check out, Check in, History…) and the vault itself. The Vault tab stays the file list.
import { MI, iconSlot, menuIcon } from "../menuIcons";
import { tApp } from "../desktop";
import { t } from "../i18n";
import { cloud, cloudSize } from "./cloud";
import { vaultFolders } from "./folders";
import type { VaultPanel } from "./panel";

export interface VaultMenuHost {
  panel: VaultPanel;
  /** Shows the vault's file list (the Vault tab, or a window when the side panel is not on screen); `force`: also
   * when the Vault explorer is on screen (it steps aside). */
  showPanel(force?: boolean): void;
  /** Shows the Vault explorer (its own tab). */
  showExplorer(): void;
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface VaultItem { id: string; label: string; on?: boolean; title?: string; name?: boolean; note?: string }
type Item = VaultItem;
/** A menu row: an item, a separator, or a heading (its `name` part is a vault name). */
export type VaultEntry = VaultItem | "-" | { head: string; name?: string };

/** A Vault menu row's icon: remembered folders and vaults kept in the app by what they are, commands by their label. */
export const vaultIcon = (it: VaultItem) =>
  it.id.startsWith("folder:") ? MI.folder : /^(ws|cloud):/.test(it.id) ? MI.vault : menuIcon(it.label);

export class VaultMenu {
  readonly el: HTMLElement;
  private opener: HTMLElement | null = null;

  constructor(private host: VaultMenuHost) {
    const el = document.createElement("div");
    el.id = "vault-menu";
    el.className = "mc-menu file-menu vault-menu";
    el.setAttribute("role", "menu");
    el.setAttribute("aria-label", t("Vault"));
    el.hidden = true;
    document.body.appendChild(el);
    this.el = el;
    el.addEventListener("click", e => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>("button[data-v]");
      if (!b || b.disabled) return;
      this.shut(false);
      void this.run(b.dataset.v!);
    });
    el.addEventListener("keydown", e => this.menuKey(e));
    document.addEventListener("pointerdown", e => {
      if (!el.hidden && !el.contains(e.target as Node) && !this.opener?.contains(e.target as Node)) this.shut(false);
    }, true);
    window.addEventListener("resize", () => this.shut(false));
  }

  get open() { return !this.el.hidden; }

  /** Opens the menu under a button (or closes it when it is open from that button). */
  toggle(btn: HTMLElement) {
    if (this.open && this.opener === btn) { this.shut(true); return; }
    void this.show(btn);
  }

  private lists: { at: number; folders: Awaited<ReturnType<typeof vaultFolders>>; names: string[] } | null = null;

  /** The remembered folders and the app's own vaults; `fresh` false takes a list read in the last few seconds
   * (the desktop app's menu bar asks often). */
  private async known(fresh: boolean) {
    if (fresh || !this.lists || Date.now() - this.lists.at > 4000) {
      const p = this.host.panel;
      this.lists = { at: Date.now(), folders: p.foldersOk ? await vaultFolders() : [], names: await p.browserVaults() };
    }
    return this.lists;
  }

  /** Forgets the lists, so the next `entries` reads them again (a vault was opened, made or closed). */
  stale() { this.lists = null; }

  /** The menu's rows for the vault state now (also the desktop app's Vault menu). */
  async entries(fresh = true): Promise<VaultEntry[]> {
    const p = this.host.panel, v = p.vault;
    const { folders, names } = await this.known(fresh);
    // Cloud vaults as the server listed them last; asked again behind the menu.
    const c = cloud(), signed = c.state === "ok" || c.state === "offline", online = c.me?.vaults ?? [];
    if (signed) c.touch();
    const room = c.me ? t("{used} of {limit} used", { used: cloudSize(c.me.used), limit: cloudSize(c.me.limit) }) : undefined;
    if (!v) {
      const fsa = p.foldersOk, why = fsa ? undefined : t("A vault in a folder needs Chrome or Edge on a computer. In this browser, use a browser vault and Export ZIP for backups.");
      return [
        { head: t("On this computer") },
        { id: "new-dir", label: t("New vault in a folder…"), on: fsa, title: why ?? t("Pick a folder: the vault's files and all their versions are kept there") },
        { id: "open-dir", label: t("Open vault folder…"), on: fsa, title: why },
        ...folders.map((f): Item => ({ id: `folder:${f.key}`, label: f.name, name: true, title: t("Open the vault in this folder") })),
        "-",
        { head: tApp("In this browser", "In the app") },
        ...names.map((n): Item => ({ id: `ws:${n}`, label: n, name: true })),
        { id: "new-ws", label: tApp("New browser vault…", "New vault in the app…"), title: tApp("Kept in this browser's own storage; Export ZIP makes a backup", "Kept in the app's own folder on this computer; Export ZIP makes a backup") },
        { id: "import", label: t("Import vault ZIP…"), title: tApp("A vault backup (Export ZIP) becomes a vault in this browser", "A vault backup (Export ZIP) becomes a vault in the app") },
        "-",
        { head: t("In the cloud") },
        ...(signed ? [
          ...online.map((x): Item => ({ id: `cloud:${x.name}`, label: x.name, name: true, title: t("A vault on your own server") })),
          { id: "new-cloud", label: t("New cloud vault…") },
          { id: "cloud", label: t("Manage cloud vaults…"), note: room, title: t("Room left, deleted vaults, signed-in devices and signing out") },
        ] : [{ id: "connect-cloud", label: c.state === "signedout" ? t("Sign in to the cloud vault…") : t("Connect a cloud vault…"), title: t("On your own server, so every computer you sign in on sees the same files.") }]),
        "-",
        { id: "panel", label: t("Vault panel") },
        { id: "explorer", label: t("Vault explorer"), title: t("The vault as a file manager in a tab of its own: folders, columns, preview, history") },
      ];
    }
    const doc = p.docName, st = p.openFileState;
    // Switch to another vault (one vault per project folder) without closing this one first.
    const others: Item[] = [
      ...folders.filter(f => !(p.where === "folder" && f.name === v.root.name)).map((f): Item => ({ id: `folder:${f.key}`, label: f.name, name: true, title: t("Open the vault in this folder") })),
      ...names.filter(n => !(p.where === "browser" && n === v.root.name)).map((n): Item => ({ id: `ws:${n}`, label: n, name: true, note: tApp("in this browser", "in the app"), title: tApp("A vault in this browser", "A vault in the app") })),
      ...(signed ? online : []).filter(x => x.name !== p.openCloudName()).map((x): Item => ({ id: `cloud:${x.name}`, label: x.name, name: true, note: t("in the cloud"), title: t("A vault on your own server") })),
    ];
    const inCloud = p.where === "cloud";
    return [
      { head: t("Vault"), name: v.info.name },
      { id: "save", label: t("Save to vault"), on: !!doc && !st, title: t("The open part, assembly or drawing becomes a vault file, checked out to you") },
      { id: "co", label: t("Check out"), on: !!st?.canCheckOut, title: !st ? t("For the open document, once it is in the vault") : st.mine ? t("It is checked out to you already") : st.canCheckOut ? undefined : st.file.checkout ? t("{user} has it checked out", { user: st.file.checkout.user }) : t("Its state does not allow changes") },
      { id: "ci", label: t("Check in…"), on: !!st?.mine, title: t("Stores the open document as the next version, with a comment") },
      { id: "undo", label: t("Undo check-out"), on: !!st?.mine, title: st?.mine ? t("Throws away the changes since the check-out") : t("For the open document, once it is checked out to you") },
      { id: "latest", label: t("Get latest"), on: !!st, title: st ? t("Replaces the open document with the newest version in the vault") : t("For the open document, once it is in the vault") },
      { id: "hist", label: t("History…"), on: !!st, title: t("Every version: open an older one, compare or roll back") },
      "-",
      { id: "add", label: t("Add files…") },
      ...(inCloud ? [] : [{ id: "addfolder", label: t("Add files in this folder…"), title: t("Files already in the vault folder go in where they are, subfolders and all") }]),
      { id: "search", label: t("Search the vault…") },
      { id: "explorer", label: t("Vault explorer"), title: t("The vault as a file manager in a tab of its own: folders, columns, preview, history") },
      { id: "panel", label: t("Vault files"), title: t("The quick list in the side panel") },
      { id: "settings", label: t("Vault settings") },
      ...(inCloud ? [{ id: "cloud", label: t("Manage cloud vaults…"), note: room, title: t("Room left, deleted vaults, signed-in devices and signing out") }] : [{ id: "tocloud", label: t("Copy vault to the cloud…"), title: t("A copy with all versions and the history, on your own server") }]),
      ...(inCloud && !v.secured ? [] : [{ id: "users", label: t("Users…"), title: t("User accounts with passwords: the vault asks who is working when it opens") }]),
      ...(v.secured ? [{ id: "logout", label: t("Log out"), note: v.user, title: t("Another user can log in on this computer") }] : []),
      "-",
      ...(others.length ? [{ head: t("Switch to") }, ...others, "-" as const] : []),
      { id: "close", label: t("Close vault") },
    ];
  }

  private async show(btn: HTMLElement) {
    this.opener = btn;
    const items = await this.entries();
    this.el.innerHTML = items.map(it => {
      if (it === "-") return "<hr />";
      if ("head" in it) return `<div class="vm-h">${esc(it.head)}${it.name ? `: <b translate="no">${esc(it.name)}</b>` : ""}</div>`;
      return `<button role="menuitem" data-v="${esc(it.id)}"${it.on === false ? " disabled" : ""}${it.title ? ` title="${esc(it.title)}"` : ""}${it.title && it.on === false ? ` aria-description="${esc(it.title)}"` : ""}>${iconSlot(vaultIcon(it))}<span class="fm-l"${it.name ? ' translate="no"' : ""}>${esc(it.label)}</span>${it.note ? `<span class="fm-k">${esc(it.note)}</span>` : ""}</button>`;
    }).join("");
    this.el.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    const r = btn.getBoundingClientRect(), w = this.el.offsetWidth, hgt = this.el.offsetHeight;
    this.el.style.left = `${Math.max(4, Math.min(r.left, innerWidth - w - 4))}px`;
    this.el.style.top = `${Math.max(4, Math.min(r.bottom + 4, innerHeight - hgt - 4))}px`;
    this.buttons()[0]?.focus();
  }

  private shut(focus: boolean) {
    if (this.el.hidden) return;
    this.el.hidden = true;
    this.opener?.setAttribute("aria-expanded", "false");
    if (focus) this.opener?.focus();
  }

  private buttons() { return [...this.el.querySelectorAll<HTMLButtonElement>("button[data-v]:not([disabled])")]; }

  private menuKey(e: KeyboardEvent) {
    const bs = this.buttons(), i = bs.indexOf(document.activeElement as HTMLButtonElement);
    let j = -1;
    if (e.key === "ArrowDown") j = (i + 1) % bs.length;
    else if (e.key === "ArrowUp") j = (i - 1 + bs.length) % bs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = bs.length - 1;
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); this.shut(true); return; }
    else if (e.key === "Tab") { this.shut(false); return; }
    if (j < 0) return;
    e.preventDefault();
    e.stopPropagation();
    bs[j].focus();
  }

  async run(id: string) {
    const p = this.host.panel, open = p.openId;
    this.stale();
    if (id.startsWith("folder:")) { await p.openFolder(id.slice(7)); if (p.vault) this.host.showPanel(); return; }
    if (id.startsWith("ws:")) { await p.openInBrowser(id.slice(3)); if (p.vault) this.host.showPanel(); return; }
    if (id.startsWith("cloud:")) { await p.openCloud(id.slice(6)); if (p.vault) this.host.showPanel(); return; }
    switch (id) {
      case "connect-cloud": await p.connectCloud(); if (p.vault) this.host.showPanel(); break;
      case "new-cloud": await p.newCloudVault(); if (p.vault) this.host.showPanel(); break;
      case "cloud": await p.cloudDlg(); break;
      case "tocloud": await p.copyToCloud(); break;
      case "new-dir": case "open-dir": await p.pickFolder(id === "new-dir"); if (p.vault) this.host.showPanel(); break;
      case "new-ws": this.host.showPanel(true); await p.render(); p.focusName(); break;
      case "import": this.host.showPanel(true); await p.render(); p.pickZip(); break;
      case "panel": this.host.showPanel(true); break;
      case "explorer": this.host.showExplorer(); break;
      case "save": await p.saveOpenDoc(); break;
      case "co": if (open) await p.checkOut(open); break;
      case "ci": if (open) await p.checkIn(open); break;
      case "undo": if (open) await p.undoCheckOut(open); break;
      case "latest": if (open) await p.getLatest(open); break;
      case "hist": if (open) await p.history(open); break;
      case "add": this.host.showPanel(true); await p.render(); p.pickFiles(); break;
      case "addfolder": this.host.showPanel(); await p.addFolderFiles(); break;
      case "search": await p.searchDlg(); this.host.showPanel(); break;
      case "settings": await p.settingsDlg(); break;
      case "users": await p.usersDlg(); break;
      case "logout": await p.logout(); break;
      case "close": void p.closeVault(); break;
    }
  }
}
