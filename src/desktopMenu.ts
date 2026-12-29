import { lang, onLangChange, t, tAs } from "./i18n";
import { desktopCall, isDesktop } from "./desktop";
import { vaultIcon, type VaultEntry } from "./pdm/menu";
import { MI, menuIcon } from "./menuIcons";
import { iconFile, isIcon } from "./icons";
// The desktop app's menu bar (File, Edit, View, Vault, Help) as native menus, each item with the icon the
// page's own menus give it (`menuIcon`). The page builds the items in its own
// language and sends them to the shell (`set_menu`); a click comes back as `__mcDesktopMenu(id)`:
//   f:<id>    a File menu command (FileMenu.run), so it acts and is turned off exactly as in the page's menu
//   k:<keys>  the same as pressing those keys where the focus is (Undo, standard views, panels)
//   c:<css>   a click on that control (Help, theme, Zoom to fit)
//   x:<cmd>   copy, cut, paste, select all: in a text field the text, else the keys (features, components)
//   u:<url>   a web page in the system's browser
//   v:<id>    a Vault menu command (VaultMenu.run); `v:-<n>` rows are its headings, never on
//   w:fullscreen is handled by the shell itself.
// Shortcuts are shown beside an item (`key`) only where the shell may take the key for the menu without
// changing what it does: never for keys a text field needs (Ctrl+Z, Ctrl+C, ...), which stay with the page.

export interface FileEntry { id: string; label: string; key?: string; on: boolean; hidden?: boolean; icon?: string }
export interface MenuHost {
  /** Opens Help at a topic. */
  help?(topic: string): void;
  /** The File menu's items as the page's menu shows them ("-" = separator). */
  fileItems(): (FileEntry | "-")[];
  /** Recent document names, newest first. */
  recent(): Promise<string[]>;
  runFile(id: string): void;
  /** The Vault menu's rows (`fresh` false: lists read a moment ago will do). */
  vault?(fresh: boolean): Promise<VaultEntry[]>;
  runVault?(id: string): void;
}

interface Item { id?: string; label?: string; key?: string; on?: boolean; glyph?: string; icon?: number[] }
interface Spec { label: string; items: Item[] }

const SITE = "https://aerocat.tech/tools/mobiuscad/";
const NEWS = "https://github.com/kothf/step-viewer/blob/main/CHANGELOG.md";
const ISSUES = "https://github.com/kothf/step-viewer/issues/new";
/** File shortcuts the shell may own (none is a text-editing key). */
const SHELL_KEYS = new Set(["Ctrl+O", "Ctrl+S", "Ctrl+Shift+S", "Ctrl+Alt+S", "Ctrl+P", "Ctrl+Alt+N", "Ctrl+Alt+W", "Ctrl+,"]);

/** macOS: the application menu holds About, Settings and Quit, and a Window menu Minimize and Zoom, and View has the system Enter Full Screen (FR-DWM-014). */
const MAC = typeof navigator !== "undefined" && /Mac/.test(navigator.platform || navigator.userAgent);

const VIEWS: [string, string][] = [["Front", "1"], ["Back", "2"], ["Left", "3"], ["Right", "4"], ["Top", "5"], ["Bottom", "6"], ["Isometric", "7"], ["Normal to", "8"]];

/** The Vault menu's rows as menu items: headings are items that are never on. */
function vaultItems(rows: VaultEntry[]): Item[] {
  let n = 0;
  return rows.map(r => r === "-" ? {}
    : "head" in r ? { id: `v:-${n++}`, label: r.name ? `${r.head}: ${r.name}` : r.head, on: false }
    : { id: `v:${r.id}`, label: r.note ? `${r.label}  (${r.note})` : r.label, on: r.on ?? true, glyph: vaultIcon(r) });
}

async function spec(h: MenuHost, fresh = false): Promise<Spec[]> {
  // File ▸ Vault… is the menu bar's own Vault menu here, and Settings… sits in Edit (the app menu on macOS)
  const file: Item[] = h.fileItems().filter(it => it === "-" || (!it.hidden && !(h.vault && it.id === "vault") && it.id !== "settings")).map(it => (it === "-" ? {} : {
    id: `f:${it.id}`, label: it.label, on: it.on, glyph: it.icon, key: it.key && SHELL_KEYS.has(it.key) ? it.key : undefined,
  }));
  const rec = await h.recent();
  if (rec.length) file.push({}, ...rec.map((n, i) => ({ id: `f:recent:${i}`, label: `${i + 1}  ${n}`, glyph: MI.open })), { id: "f:recent-clear", label: t("Clear recent documents") });
  if (!MAC) file.push({}, { id: "f:exit", label: t("Exit"), key: "Ctrl+Q" });
  // drop doubled and edge separators (hidden items leave them)
  const tidy = (xs: Item[]) => xs.filter((x, i) => x.id || (i > 0 && i < xs.length - 1 && xs[i - 1].id));
  const app: Spec[] = MAC ? [{ label: "MöbiusCAD", items: [
    { id: "h:about", label: t("About MöbiusCAD") }, {}, { id: "f:settings", label: t("Settings…"), key: "Ctrl+," }, {},
    { id: "p:services" }, {}, { id: "p:hide" }, { id: "p:hideothers" }, { id: "p:showall" }, {},
    { id: "f:exit", label: t("Quit MöbiusCAD"), key: "Ctrl+Q" },
  ] }] : [];
  const specs: Spec[] = [
    ...app,
    { label: t("File"), items: tidy(file) },
    { label: tAs("Edit", "Edit menu"), items: [
      { id: "k:Ctrl+Z", label: t("Undo") }, { id: "k:Ctrl+Y", label: t("Redo") }, {},
      { id: "x:cut", label: tAs("Cut", "Cut to clipboard") }, { id: "x:copy", label: t("Copy") }, { id: "x:paste", label: t("Paste") },
      { id: "x:selectall", label: t("Select all") },
      ...(MAC ? [] : [{}, { id: "f:settings", label: t("Settings…"), key: "Ctrl+," }]),
    ] },
    { label: t("View"), items: [
      { id: "c:#views [data-view=fit]", label: t("Zoom to fit") }, {},
      ...VIEWS.map(([n, k]) => ({ id: `k:Ctrl+${k}`, label: t(n), key: `Ctrl+${k}` })), {},
      { id: "c:#files-btn", label: t("Files panel") },
      { id: "k:Ctrl+[", label: t("Left panel"), key: "Ctrl+[" }, { id: "k:Ctrl+]", label: t("Right panel"), key: "Ctrl+]" },
      { id: "k:Ctrl+I", label: t("Assistant"), key: "Ctrl+I" },
      // says what it switches to, as the language item does
      { id: "c:#theme", label: document.documentElement.dataset.theme === "dark" ? t("Light theme") : t("Dark theme") },
      { id: "c:#lang-btn", label: lang() === "ru" ? "English" : "Русский" }, {},
      // macOS takes F11 for Show Desktop: its own Enter Full Screen item (⌃⌘F) there
      MAC ? { id: "p:fullscreen" } : { id: "w:fullscreen", label: t("Full screen"), key: "F11" },
    ] },
    { label: t("Help"), items: [
      { id: "c:#help-btn", label: t("Contents"), key: "F1" },
      { id: "h:welcome", label: t("Getting started") }, { id: "h:keys", label: t("Keyboard and mouse") }, {},
      { id: "u:" + NEWS, label: t("What's new") }, { id: "u:" + SITE, label: t("MöbiusCAD website") },
      { id: "u:" + ISSUES, label: t("Report a problem") },
      ...(MAC ? [] : [{}, { id: "h:about", label: t("About MöbiusCAD") }]),
    ] },
  ];
  if (h.vault) specs.splice(specs.length - 1, 0, { label: t("Vault"), items: vaultItems(await h.vault(fresh)) });
  if (MAC) specs.splice(specs.length - 1, 0, { label: t("Window"), items: [{ id: "p:minimize" }, { id: "p:maximize" }] });
  return specs;
}

/** Menu icons are drawn at this size (GTK shows them at 16 px). */
const ICON = 16;
const pictures = new Map<string, Promise<number[] | undefined>>();

/** A menu glyph as pixels, red, green, blue and alpha 0..255 row by row: the page's own 3D picture. */
function pixelsOf(markup: string): Promise<number[] | undefined> {
  const name = /data-i3="([^"]+)"/.exec(markup)?.[1] ?? "";
  if (!isIcon(name)) return Promise.resolve(undefined);
  let p = pictures.get(name);
  if (!p) {
    p = new Promise(res => {
      const img = new Image(ICON, ICON);
      img.onload = () => {
        const c = document.createElement("canvas");
        c.width = c.height = ICON;
        const g = c.getContext("2d", { willReadFrequently: true });
        if (!g) { res(undefined); return; }
        try {
          g.drawImage(img, 0, 0, ICON, ICON);
          res([...g.getImageData(0, 0, ICON, ICON).data]);
        } catch { res(undefined); /* a canvas the engine will not read back: the item goes without */ }
      };
      img.onerror = () => res(undefined);
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(iconFile(name, ICON));
    });
    pictures.set(name, p);
  }
  return p;
}

/** Every command gets its icon: the one the page's menus show for it. Headings (Vault) have none, as in the page. */
async function withIcons(specs: Spec[]) {
  await Promise.all(specs.flatMap(m => m.items.filter(i => i.label && !i.id?.startsWith("v:-")).map(async i => {
    i.icon = await pixelsOf(i.glyph ?? menuIcon(i.label!));
    delete i.glyph;
  })));
}

/** Keys as a keydown on the focused element (or the page), as if pressed. */
function press(combo: string) {
  const parts = combo.split("+"), k = parts.pop()!;
  const code = /^\d$/.test(k) ? `Digit${k}` : k === "[" ? "BracketLeft" : k === "]" ? "BracketRight" : /^[A-Z]$/.test(k) ? `Key${k}` : k;
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  const ev = (type: string) => new KeyboardEvent(type, {
    key: k.length === 1 ? k.toLowerCase() : k, code, bubbles: true, cancelable: true, composed: true,
    ctrlKey: parts.includes("Ctrl"), shiftKey: parts.includes("Shift"), altKey: parts.includes("Alt"),
  });
  target.dispatchEvent(ev("keydown"));
  target.dispatchEvent(ev("keyup"));
}

const editable = (el: Element | null): el is HTMLElement =>
  !!el && ((el as HTMLElement).isContentEditable || (el.matches("input, textarea") && !(el as HTMLInputElement).readOnly));

async function clip(cmd: string) {
  const el = document.activeElement;
  if (!editable(el)) { press({ cut: "Ctrl+X", copy: "Ctrl+C", paste: "Ctrl+V", selectall: "Ctrl+A" }[cmd]!); return; }
  if (cmd === "selectall") { (el as HTMLInputElement).select?.(); if (el.isContentEditable) document.execCommand("selectAll"); return; }
  if (cmd === "paste") {
    // execCommand("paste") is refused to pages; read the clipboard and type it in
    try { document.execCommand("insertText", false, await navigator.clipboard.readText()); } catch { /* clipboard refused */ }
    return;
  }
  document.execCommand(cmd);
}

function act(id: string, h: MenuHost) {
  const [kind, arg] = [id.slice(0, 1), id.slice(2)];
  // a dialog open in the page keeps the page's commands out, as their keys do
  if ((kind === "f" || kind === "v") && document.querySelector("dialog[open]") && !arg.startsWith("recent")) return;
  if (kind === "f") h.runFile(arg);
  else if (kind === "k") press(arg);
  else if (kind === "c") document.querySelector<HTMLElement>(arg)?.click();
  else if (kind === "x") void clip(arg);
  else if (kind === "u") void desktopCall("open_url", { url: arg });
  else if (kind === "h") h.help?.(arg);
  else if (kind === "v" && !arg.startsWith("-")) h.runVault?.(arg);
}

/** Installs the native menu bar (desktop app only) and keeps its items in step with the page. */
export function installDesktopMenu(h: MenuHost) {
  if (!isDesktop()) return;
  const w = window as unknown as Record<string, unknown>;
  w.__mcDesktopMenu = (id: string) => act(id, h);
  // closing the window: close the documents (asking about unsaved ones), then the shell closes it
  w.__mcDesktopClose = () => h.runFile("exit");
  let shape = "", state = "";
  const sync = async () => {
    const s = await spec(h);
    await withIcons(s);
    const sh = JSON.stringify(s.map(m => [m.label, m.items.map(i => [i.id, i.label, i.key])]));
    const on: Record<string, boolean> = {};
    for (const m of s) for (const i of m.items) if (i.id) on[i.id] = i.on ?? true;
    const st = JSON.stringify(on);
    // what the shell was last sent, for the installed-app tests (tests/desktop/menus.mjs)
    w.__mcMenuSent = s;
    if (sh !== shape) { shape = sh; state = st; await desktopCall("set_menu", { menus: s }); }
    else if (st !== state) { state = st; await desktopCall("menu_state", { on }); }
  };
  const again = () => { void sync().catch(() => {}); };
  // the window's title names the document on screen, as the page's title does
  let title = "";
  const named = () => { if (document.title !== title) { title = document.title; void desktopCall("set_title", { title }).catch(() => {}); } };
  new MutationObserver(named).observe(document.head, { childList: true, characterData: true, subtree: true });
  named();
  again();
  onLangChange(again);
  // what is on follows the open documents; cheap to check, sent only when it changes
  setInterval(again, 800);
}
