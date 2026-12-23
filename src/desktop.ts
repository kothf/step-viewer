import { t as tr } from "./i18n";
import { quietSaves, toast } from "./ui";
import { saveFailText } from "./saveFile";
import { noteModified } from "./writeHandle";
import { flushUserConfig } from "./userConfig";
// The desktop app (src-tauri): files by path. The page keeps using the File System Access API it uses in
// Chrome; here showOpenFilePicker / showSaveFilePicker / showDirectoryPicker are native dialogs and the
// handles read and write through the shell's commands, so saving goes back to the opened file and an
// assembly's folder needs no permission prompt. Downloads (exports) go through a native save dialog.
// Nothing here runs in a browser: `isDesktop()` is false there.

type Invoke = (cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }) => Promise<unknown>;
const internals = () => (window as unknown as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__;

export function isDesktop(): boolean { return typeof window !== "undefined" && !!internals(); }
/** A text that names the browser's own storage, said as the app's in the desktop app. */
export const tApp = (browser: string, app: string, params?: Record<string, string | number>) => tr(isDesktop() ? app : browser, params);

export const desktopCall = <T>(cmd: string, args?: unknown) => call<T>(cmd, args);
const call = <T>(cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }) =>
  // the shell fails with the system's text, not an Error, so `(e as Error).message` read undefined
  (internals()!.invoke(cmd, args, opts) as Promise<T>).catch((e: unknown) => { throw e instanceof Error ? e : new Error(String(e)); });


import { baseOf, dirOf, joinPath } from "./desktopPath";
export { baseOf, dirOf, joinPath };
const join = joinPath;
const domErr = (name: string, msg: string) => new DOMException(msg, name);
const badName = (n: string) => !n || n === "." || n === ".." || n.includes("/") || n.includes("\\") || n.includes("\0");

interface Stat { exists: boolean; dir: boolean; size: number; mtime: number }
const stat = (path: string) => call<Stat>("stat", { path });

async function readBytes(path: string): Promise<ArrayBuffer> {
  const r = await call<ArrayBuffer | number[]>("read_file", { path });
  return r instanceof ArrayBuffer ? r : new Uint8Array(r).buffer;
}

async function writeBytes(path: string, data: Uint8Array): Promise<void> {
  await call("write_file", data, { headers: { path: encodeURIComponent(path) } });
}

/** Bytes of anything a writable stream takes. */
async function bytesOf(d: unknown): Promise<Uint8Array> {
  if (d instanceof Uint8Array) return d;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  if (d instanceof Blob) return new Uint8Array(await d.arrayBuffer());
  if (typeof d === "string") return new TextEncoder().encode(d);
  if (d && typeof d === "object" && "data" in d) return bytesOf((d as { data: unknown }).data);
  throw new TypeError("Cannot write this value");
}

/** A file by path. Own fields only, so a copy stored in IndexedDB can be made a handle again (`revive`). */
export class DesktopFile {
  readonly kind = "file" as const;
  readonly __mcd = "file";
  constructor(readonly path: string, readonly name = baseOf(path)) {}
  async getFile(): Promise<File> {
    const [buf, st] = await Promise.all([readBytes(this.path), stat(this.path)]);
    const f = new File([buf], this.name, { lastModified: st.mtime || Date.now() });
    handles.set(f, this);
    noteModified(this, st.mtime);
    return f;
  }
  /** The file's modification time without reading it (writeHandle's changed-on-disk check). */
  async modified(): Promise<number> { return (await stat(this.path)).mtime; }
  async createWritable() {
    const parts: Uint8Array[] = [];
    const path = this.path;
    return {
      async write(d: unknown) { parts.push(await bytesOf(d)); },
      async close() {
        const n = parts.reduce((s, p) => s + p.length, 0), all = new Uint8Array(n);
        let o = 0;
        for (const p of parts) { all.set(p, o); o += p.length; }
        await writeBytes(path, all);
      },
      async abort() { parts.length = 0; },
      async truncate() { parts.length = 0; },
    };
  }
  async queryPermission() { return "granted" as PermissionState; }
  async requestPermission() { return "granted" as PermissionState; }
  async isSameEntry(o: { path?: string }) { return o?.path === this.path; }
  /** The folder the file is in. */
  parent(): DesktopDir { return new DesktopDir(dirOf(this.path)); }
}

/** A folder by path. */
export class DesktopDir {
  readonly kind = "directory" as const;
  readonly __mcd = "dir";
  constructor(readonly path: string, readonly name = baseOf(path) || path) {}
  async getFileHandle(name: string, o?: { create?: boolean }): Promise<DesktopFile> {
    if (badName(name)) throw new TypeError(`Bad name: ${name}`);
    const p = join(this.path, name), st = await stat(p);
    if (st.exists && st.dir) throw domErr("TypeMismatchError", `${name} is a folder`);
    if (!st.exists) {
      if (!o?.create) throw domErr("NotFoundError", `${name} not found`);
      await writeBytes(p, new Uint8Array(0));
    }
    return new DesktopFile(p);
  }
  async getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<DesktopDir> {
    if (badName(name)) throw new TypeError(`Bad name: ${name}`);
    const p = join(this.path, name), st = await stat(p);
    if (st.exists && !st.dir) throw domErr("TypeMismatchError", `${name} is a file`);
    if (!st.exists) {
      if (!o?.create) throw domErr("NotFoundError", `${name} not found`);
      await call("make_dir", { path: p });
    }
    return new DesktopDir(p);
  }
  async removeEntry(name: string, o?: { recursive?: boolean }) {
    const p = join(this.path, name);
    if (!(await stat(p)).exists) throw domErr("NotFoundError", `${name} not found`);
    await call("remove", { path: p, recursive: !!o?.recursive });
  }
  async *entries(): AsyncGenerator<[string, DesktopFile | DesktopDir]> {
    const list = await call<{ name: string; dir: boolean }[]>("list_dir", { path: this.path });
    for (const e of list) yield [e.name, e.dir ? new DesktopDir(join(this.path, e.name)) : new DesktopFile(join(this.path, e.name))];
  }
  async *values() { for await (const [, h] of this.entries()) yield h; }
  async *keys() { for await (const [n] of this.entries()) yield n; }
  [Symbol.asyncIterator]() { return this.entries(); }
  async resolve(h: { path?: string }) {
    const p = h?.path;
    if (!p || !p.startsWith(join(this.path, ""))) return null;
    return p.slice(join(this.path, "").length).split(/[\\/]/);
  }
  async queryPermission() { return "granted" as PermissionState; }
  async requestPermission() { return "granted" as PermissionState; }
  async isSameEntry(o: { path?: string }) { return o?.path === this.path; }
}

/** A handle read back from IndexedDB (a plain copy) made a handle again; anything else as it is. */
export function revive<T>(h: T): T {
  const x = h as unknown as { __mcd?: string; path?: string; name?: string } | null;
  if (!x || typeof x !== "object" || !x.path || x instanceof DesktopFile || x instanceof DesktopDir) return h;
  if (x.__mcd === "file") return new DesktopFile(x.path, x.name) as unknown as T;
  if (x.__mcd === "dir") return new DesktopDir(x.path, x.name) as unknown as T;
  return h;
}

/** The handle a file was read through (files opened by path), or null. */
const handles = new WeakMap<File, DesktopFile>();
export function handleOf(f: File | { name: string } | null | undefined): FileSystemFileHandle | null {
  return f instanceof File ? (handles.get(f) as unknown as FileSystemFileHandle) ?? null : null;
}

/** The folder of the file a handle names (desktop handles only). */
export function folderOf(h: unknown): FileSystemDirectoryHandle | null {
  return h instanceof DesktopFile ? h.parent() as unknown as FileSystemDirectoryHandle : null;
}

interface PickerType { description?: string; accept?: Record<string, string | string[]> }
interface PickerOpts { types?: PickerType[]; multiple?: boolean; suggestedName?: string; startIn?: unknown; id?: string; excludeAcceptAllOption?: boolean }

/** GTK matches file patterns by exact case, so every extension goes in as written, lower, UPPER and Capitalised. */
const caseForms = (e: string) => (e === "*" ? [e] : [...new Set([e, e.toLowerCase(), e.toUpperCase(), e.charAt(0).toUpperCase() + e.slice(1).toLowerCase()])]);
const filtersOf = (types?: PickerType[]) => (types ?? []).map(t => ({
  name: t.description || tr("Files"),
  exts: [...new Set(Object.values(t.accept ?? {}).flatMap(v => (Array.isArray(v) ? v : [v])).map(e => e.replace(/^\./, "")).filter(Boolean).flatMap(caseForms))],
})).filter(f => f.exts.length);

/** The folder last used per picker id (and overall), so a dialog opens where the user was. */
const lastDir = new Map<string, string>();
function startDir(o?: PickerOpts): string | undefined {
  const s = o?.startIn as { path?: string; kind?: string } | undefined;
  if (s?.path) return s.kind === "directory" ? s.path : dirOf(s.path);
  return lastDir.get(o?.id ?? "") ?? lastDir.get("");
}
function noteDir(o: PickerOpts | undefined, dir: string) { lastDir.set(o?.id ?? "", dir); lastDir.set("", dir); }

const aborted = () => domErr("AbortError", "The user aborted a request.");

async function showOpenFilePicker(o?: PickerOpts): Promise<DesktopFile[]> {
  const paths = await call<string[]>("pick_open", { multiple: !!o?.multiple, filters: filtersOf(o?.types), title: null });
  if (!paths.length) throw aborted();
  noteDir(o, dirOf(paths[0]));
  return paths.map(p => new DesktopFile(p));
}

async function showSaveFilePicker(o?: PickerOpts): Promise<DesktopFile> {
  const p = await call<string | null>("pick_save", { name: o?.suggestedName ?? "", filters: filtersOf(o?.types), dir: startDir(o) ?? null });
  if (!p) throw aborted();
  noteDir(o, dirOf(p));
  return new DesktopFile(p);
}

async function showDirectoryPicker(o?: PickerOpts): Promise<DesktopDir> {
  const p = await call<string | null>("pick_folder", { dir: startDir(o) ?? null });
  if (!p) throw aborted();
  noteDir(o, p);
  return new DesktopDir(p);
}

/** Files read from paths (the command line, a double-click, the open dialog), each tied to its handle. */
export async function filesAt(paths: string[]): Promise<File[]> {
  const out: File[] = [];
  for (const p of paths) { try { out.push(await new DesktopFile(p).getFile()); noteDir(undefined, dirOf(p)); } catch { /* gone or unreadable */ } }
  return out;
}

/** The Open dialog's file types: everything first, then one entry per kind of file, then all files. */
export function openTypes(accept: string): PickerType[] {
  const exts = [...new Set(accept.split(",").map(s => s.trim().replace(/^\./, "").toLowerCase()).filter(Boolean))];
  const groups: [string, string[]][] = [
    [tr("MöbiusCAD parts, assemblies and drawings"), ["mcadprt", "mcadasm", "mcaddrw"]],
    [tr("STEP, IGES and BREP models"), ["step", "stp", "iges", "igs", "brep"]],
    [tr("SLDPRT and SLDASM models"), ["sldprt", "sldasm"]],
    [tr("STL, OBJ, 3MF and glTF meshes"), ["stl", "obj", "3mf", "glb", "gltf"]],
  ];
  const named = new Set(groups.flatMap(g => g[1]).concat(["mcadres", "mcadplugin", "vtu", "json", "csv"]));
  const pcb = exts.filter(e => !named.has(e));
  const of = (name: string, list: string[]): PickerType => ({ description: name, accept: { "*/*": list } });
  return [
    of(tr("All files the app opens"), exts),
    ...groups.map(([name, list]) => of(name, list.filter(e => exts.includes(e)))),
    of(tr("PCB files: Gerber, drill, ZIP"), pcb),
    of(tr("All files"), ["*"]),
  ];
}

/** Asks for files to open (the file input's accept list as the filter). */
export async function pickFiles(accept: string): Promise<File[]> {
  let hs: DesktopFile[];
  try { hs = await showOpenFilePicker({ multiple: true, types: openTypes(accept) }); }
  catch { return []; }
  return filesAt(hs.map(h => h.path));
}

/** A download (an export) goes through a native save dialog. */
async function saveDownload(href: string, name: string) {
  quietSaves(true);
  let saved = "";
  try {
    const bytes = new Uint8Array(await (await fetch(href)).arrayBuffer());
    const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
    const h = await showSaveFilePicker({ suggestedName: name, types: ext ? [{ description: ext.toUpperCase(), accept: { "*/*": [ext] } }] : [] });
    await writeBytes(h.path, bytes);
    saved = h.name;
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast(saveFailText(e, name), true);
  } finally {
    quietSaves(false);
  }
  if (saved) toast(tr("Saved {name}", { name: saved }), "success");
}

// Files dragged in from the file manager. WebKitGTK gives a page no files for such a drop, so the shell takes
// it (its drag-drop handler, which leaves drags inside the page alone) and reports enter / over / drop / leave
// with the paths here; the page then gets ordinary drag events carrying File objects tied to their paths, so
// every drop target works as in a browser and a dropped assembly finds its parts, a dropped file saves back.
interface DragMsg { k: "enter" | "over" | "drop" | "leave"; paths?: string[]; x?: number; y?: number }
const DROP_MAX = 2000, DROP_DEPTH = 8;

/** Files at the dropped paths, folders walked (up to 2000 files, 8 levels, as a browser drop reads a folder). */
export async function droppedFiles(paths: string[]): Promise<File[]> {
  const out: string[] = [];
  const walk = async (p: string, depth: number) => {
    if (out.length >= DROP_MAX) return;
    const st = await stat(p).catch(() => null);
    if (!st?.exists) return;
    if (!st.dir) { out.push(p); return; }
    if (depth >= DROP_DEPTH) return;
    const list = await call<{ name: string; dir: boolean }[]>("list_dir", { path: p }).catch(() => []);
    for (const e of list.sort((a, b) => a.name.localeCompare(b.name))) await walk(join(p, e.name), depth + 1);
  };
  for (const p of paths) await walk(p, 0);
  return filesAt(out);
}

function dragHandler() {
  let names: string[] = [], over: Element | null = null, n = 0;
  const box = (files: File[]) => { const dt = new DataTransfer(); for (const f of files) dt.items.add(f); return dt; };
  const fire = (el: EventTarget, type: string, dt: DataTransfer, x: number, y: number, rel: Element | null = null) => {
    const e = new DragEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, dataTransfer: dt, relatedTarget: rel });
    el.dispatchEvent(e);
    return e;
  };
  // while dragging, empty stand-ins with the files' names (reading the files waits for the drop)
  const stand = () => box(names.map(nm => new File([], nm)));
  const at = (x: number, y: number) => document.elementFromPoint(x, y) ?? document.body;
  const move = (x: number, y: number) => {
    const el = at(x, y), dt = stand();
    if (el !== over) {
      if (over) fire(over, "dragleave", dt, x, y, el);
      fire(el, "dragenter", dt, x, y, over);
      over = el;
    }
    fire(el, "dragover", dt, x, y);
  };
  return (m: DragMsg) => {
    const x = m.x ?? 0, y = m.y ?? 0;
    if (m.k === "enter") { names = (m.paths ?? []).map(baseOf); over = null; move(x, y); return; }
    if (m.k === "over") { if (names.length) move(x, y); return; }
    if (m.k === "leave") { if (over) fire(over, "dragleave", stand(), x, y); over = null; names = []; return; }
    const paths = m.paths ?? [], el = at(x, y), last = over, id = ++n;
    over = null; names = [];
    void droppedFiles(paths).then(files => {
      if (id !== n) return;
      if (!files.length) { if (last) fire(last, "dragleave", box([]), x, y); toast(tr("Could not read the dropped files"), true); return; }
      fire(el, "drop", box(files), x, y);
    });
  };
}

/** Puts the desktop pickers in place and hands files opened from outside to `open`. */
export function installDesktop(open: (files: File[]) => void) {
  if (!isDesktop()) return;
  const w = window as unknown as Record<string, unknown>;
  w.showOpenFilePicker = showOpenFilePicker;
  w.showSaveFilePicker = showSaveFilePicker;
  w.showDirectoryPicker = showDirectoryPicker;
  document.documentElement.classList.add("desktop");
  // <a download> clicks (every export) become a native save dialog
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.hasAttribute("download") && /^(blob|data):/.test(this.href)) { void saveDownload(this.href, this.download || "download"); return; }
    click.call(this);
  };
  // window.close() (File ▸ Exit) closes the app window; links to web pages open in the system's browser
  w.close = () => { flushUserConfig(true); void call("quit"); };
  const winOpen = window.open.bind(window);
  const sameOrigin = (url: string) => { try { return new URL(url, location.href).origin === location.origin; } catch { return false; } };
  w.open = (u?: string | URL, ...rest: string[]) => {
    const url = String(u ?? "");
    if (!/^(https?|mailto):/.test(url) || sameOrigin(url)) return winOpen(u, ...rest);
    void call("open_url", { url }).catch(() => toast(tr("Could not open {url}", { url }), true));
    return null;
  };
  document.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest?.<HTMLAnchorElement>("a[href]");
    // links inside the app (Help's topic links are "#topic", which the page serves itself) stay in the window
    if (!a || a.hasAttribute("download") || !/^(https?|mailto):/.test(a.href) || sameOrigin(a.href)) return;
    e.preventDefault();
    void call("open_url", { url: a.href }).catch(() => toast(tr("Could not open {url}", { url: a.href }), true));
  });
  w.__mcDesktopDrag = dragHandler();
  // WebKitGTK has no private file system (and may have no navigator.storage at all): the app's own folder stands
  // in for it (browser vaults, snapshots); nothing clears it, so the storage counts as persistent
  let root: Promise<DesktopDir> | null = null;
  const getDirectory = () => (root ??= call<string>("app_dir").then(p => new DesktopDir(p)));
  const nav = navigator as unknown as { storage?: Record<string, unknown> };
  if (!nav.storage) {
    Object.defineProperty(navigator, "storage", { configurable: true, value: { getDirectory, persist: async () => true, persisted: async () => true, estimate: async () => ({}) } });
  } else if (!nav.storage.getDirectory) nav.storage.getDirectory = getDirectory;
  // a second launch (double-click on another file) hands its paths here; files of this launch are asked for once
  w.__mcDesktopOpen = (paths: string[]) => {
    void filesAt(paths).then(fs => {
      // a path on the command line (or from a file manager) that is gone says so instead of opening nothing
      const got = new Set(fs.map(f => f.name));
      for (const p of paths) if (!got.has(baseOf(p))) toast(tr("Could not open {name}: the file is gone or cannot be read.", { name: baseOf(p) }), true);
      if (fs.length) open(fs);
    });
  };
  const launched: string[] = [];
  void call<string[]>("launch_files").then(paths => { launched.push(...paths.map(baseOf)); if (paths.length) (w.__mcDesktopOpen as (p: string[]) => void)(paths); }).catch(() => {});
  // `mobiuscad --self-test <out.json> [file]`: the checks run once the page is up (selfTest.ts)
  void call<import("./selfTest").SelfTestInfo | null>("self_test").then(info => {
    if (info) void import("./selfTest").then(m => m.runSelfTest(info, () => launched));
  }).catch(() => {});
}
