// Desktop app: settings and material libraries live in the user's config folder
// (~/.config/tech.aerocat.mobiuscad: settings.json and materials/<library>.json), not only in WebKit's
// own storage, so they survive a cleared web cache and can be copied, backed up or shared as files.
// start.ts imports this module first: before any other module reads localStorage the folder's values are put
// there, and every later change to an app key (sv:, mc:) is written back a moment later and when the window
// closes. In a browser nothing here runs; the browser's storage is where settings live.
import { MINE_NAME, customFile, libraryFile, libraryName, libraryId, parseCustom, parseLibraries } from "./tools/materials";

export interface ConfigFile { file: string; text: string }

const LIB_MINE = "mc:materials", LIB_KEYS = new Set([LIB_MINE, "mc:matLibs"]);
/** My materials on disk. */
export const MINE_FILE = "My materials.json";
const PORT0 = 48613, PORTS = 32;
const SOON_MS = 600;

/** Keys that go into settings.json: the app's own, less the material libraries (their own files). */
export function keptKey(k: string): boolean { return /^(sv|mc):/.test(k) && !LIB_KEYS.has(k); }

/** A library's file name: its name without characters a file system refuses, unique (case aside), ".json". */
export function libraryFileName(name: string, taken: Set<string>): string {
  const base = (name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 80)) || "Library";
  let f = `${base}.json`, k = 2;
  while (taken.has(f.toLowerCase()) || f.toLowerCase() === MINE_FILE.toLowerCase()) f = `${base} (${k++}).json`;
  taken.add(f.toLowerCase());
  return f;
}

/**
 * The files of the materials folder → the two storage values (My materials, the named libraries). A file is
 * a materials file of any version or a bare list; its library is the name it carries, else its file name.
 * `used` = the files read: only those may be rewritten or removed later (a broken file stays as it is).
 */
export function storageOfFiles(files: ConfigFile[]): { mine: string; libs: string; used: string[] } {
  let mine: unknown[] = [];
  const libs: { id: string; name: string; materials: unknown[] }[] = [];
  const ids: string[] = [], used: string[] = [], names = new Set<string>([MINE_NAME.toLowerCase()]);
  for (const f of files) {
    let o: unknown;
    try { o = JSON.parse(f.text); } catch { continue; }
    const rec = o && typeof o === "object" && !Array.isArray(o) ? o as Record<string, unknown> : null;
    const list = Array.isArray(o) ? o : rec && Array.isArray(rec.materials) ? rec.materials as unknown[] : null;
    if (!list) continue;
    if (f.file.toLowerCase() === MINE_FILE.toLowerCase()) { mine = list; used.push(f.file); continue; }
    const name = libraryName(typeof rec?.library === "string" && rec.library.trim() ? rec.library : f.file.replace(/\.json$/i, ""));
    if (!name || names.has(name.toLowerCase())) continue;
    names.add(name.toLowerCase());
    const id = libraryId(name, ids);
    ids.push(id);
    used.push(f.file);
    libs.push({ id, name, materials: parseCustom(JSON.stringify(list)) });
  }
  return { mine: JSON.stringify(parseCustom(JSON.stringify(mine))), libs: JSON.stringify(libs), used };
}

/** The two storage values → the files of the materials folder, My materials first. */
export function filesOfStorage(mine: string | null, libs: string | null): ConfigFile[] {
  const taken = new Set<string>([MINE_FILE.toLowerCase()]);
  return [
    { file: MINE_FILE, text: customFile(parseCustom(mine)) },
    ...parseLibraries(libs).map(l => ({ file: libraryFileName(l.name, taken), text: libraryFile(l) })),
  ];
}

/** What the page last knew the folder to hold, so a save sends only what changed. */
interface Sent { settings: string; files: Map<string, string> }

interface Boot { dir: string; settings: Record<string, string> | null; libraries: ConfigFile[] }

let on = false, dir = "", lastError = "", sent: Sent = { settings: "", files: new Map() }, timer = 0;

/** The config folder in use (desktop app), and the last write problem ("" = none). */
export function userConfig(): { on: boolean; dir: string; error: string } { return { on, dir, error: lastError }; }

function desktopPage(): boolean {
  if (typeof window === "undefined" || typeof XMLHttpRequest === "undefined") return false;
  if (!(window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__) return false;
  const port = Number(location.port);
  return location.hostname === "127.0.0.1" && port >= PORT0 && port < PORT0 + PORTS;
}

function settingsNow(): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && keptKey(k)) out[k] = localStorage.getItem(k) ?? "";
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

/** Writes what changed since the last save. `sync` waits for it (window closing, page reload). */
export function flushUserConfig(sync = false): boolean {
  if (!on) return true;
  clearTimeout(timer); timer = 0;
  const settings = settingsNow(), text = JSON.stringify(settings);
  const files = filesOfStorage(localStorage.getItem(LIB_MINE), localStorage.getItem("mc:matLibs"));
  const changed = files.filter(f => sent.files.get(f.file) !== f.text);
  const now = new Set(files.map(f => f.file));
  const removed = [...sent.files.keys()].filter(f => !now.has(f));
  if (text === sent.settings && !changed.length && !removed.length) return true;
  const body = JSON.stringify({ settings: text === sent.settings ? undefined : settings, libraries: changed, removed });
  const done = (ok: boolean, why: string) => {
    if (!ok) { lastError = why || "E-CONFIG"; console.warn("settings were not written to the config folder:", lastError); return; }
    lastError = "";
    sent = { settings: text, files: new Map(files.map(f => [f.file, f.text])) };
  };
  try {
    const x = new XMLHttpRequest();
    x.open("POST", "/native/config/save", !sync);
    x.setRequestHeader("X-MC-Native", "1");
    x.setRequestHeader("Content-Type", "text/plain");
    if (!sync) x.onloadend = () => done(x.status === 200, x.responseText);
    x.send(body);
    if (sync) done(x.status === 200, x.responseText);
  } catch (e) { done(false, String(e)); }
  return !lastError;
}

function soon() { if (on && !timer) timer = window.setTimeout(() => flushUserConfig(), SOON_MS); }

/** Reads the folder into localStorage and starts writing changes back (desktop app only). */
export function startUserConfig(): void {
  if (on || !desktopPage()) return;
  let boot: Boot;
  try {
    const x = new XMLHttpRequest();
    x.open("POST", "/native/config", false);
    x.setRequestHeader("X-MC-Native", "1");
    x.send();
    if (x.status !== 200) return;
    boot = JSON.parse(x.responseText) as Boot;
  } catch { return; }
  on = true;
  dir = boot.dir ?? "";
  const proto = Storage.prototype, set = proto.setItem, remove = proto.removeItem, clear = proto.clear;
  const first = !boot.settings && !boot.libraries?.length;
  const libs = storageOfFiles(boot.libraries ?? []);
  if (!first) {
    // The folder wins over WebKit's storage; keys the folder lacks stay as they are.
    for (const [k, v] of Object.entries(boot.settings ?? {})) if (keptKey(k) && typeof v === "string") set.call(localStorage, k, v);
    set.call(localStorage, LIB_MINE, libs.mine);
    set.call(localStorage, "mc:matLibs", libs.libs);
  }
  sent = { settings: first ? "" : JSON.stringify(boot.settings ?? {}), files: new Map((boot.libraries ?? []).filter(f => libs.used.includes(f.file)).map(f => [f.file, f.text])) };
  const watched = (s: Storage, k: unknown) => s === localStorage && (typeof k !== "string" || /^(sv|mc):/.test(k));
  proto.setItem = function (this: Storage, k: string, v: string) { set.call(this, k, v); if (watched(this, k)) soon(); };
  proto.removeItem = function (this: Storage, k: string) { remove.call(this, k); if (watched(this, k)) soon(); };
  proto.clear = function (this: Storage) { clear.call(this); if (watched(this, null)) soon(); };
  addEventListener("pagehide", () => flushUserConfig(true));
  flushUserConfig();
}

startUserConfig();
