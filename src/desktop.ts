import { t as tr } from "./i18n";
import { toast } from "./ui";
// The desktop app (src-tauri): files by path. The page keeps using the File System Access API it uses in
// Chrome; here showOpenFilePicker / showSaveFilePicker / showDirectoryPicker are native dialogs and the
// handles read and write through the shell's commands, so saving goes back to the opened file and an
// assembly's folder needs no permission prompt. Downloads (exports) go through a native save dialog.
// Nothing here runs in a browser: `isDesktop()` is false there.

type Invoke = (cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }) => Promise<unknown>;
const internals = () => (window as unknown as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__;

export function isDesktop(): boolean { return typeof window !== "undefined" && !!internals(); }

export const desktopCall = <T>(cmd: string, args?: unknown) => call<T>(cmd, args);
const call = <T>(cmd: string, args?: unknown, opts?: { headers?: Record<string, string> }) => internals()!.invoke(cmd, args, opts) as Promise<T>;

const dirOf = (p: string) => { const i = p.lastIndexOf("/"); return i > 0 ? p.slice(0, i) : "/"; };
const baseOf = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const join = (d: string, n: string) => (d.endsWith("/") ? d + n : `${d}/${n}`);
const domErr = (name: string, msg: string) => new DOMException(msg, name);
const badName = (n: string) => !n || n === "." || n === ".." || n.includes("/") || n.includes("\0");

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
    return f;
  }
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
  constructor(readonly path: string, readonly name = baseOf(path) || "/") {}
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
    return p.slice(join(this.path, "").length).split("/");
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

const filtersOf = (types?: PickerType[]) => (types ?? []).map(t => ({
  name: t.description || tr("Files"),
  exts: Object.values(t.accept ?? {}).flatMap(v => (Array.isArray(v) ? v : [v])).map(e => e.replace(/^\./, "")).filter(Boolean),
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

/** Asks for files to open (the file input's accept list as the filter). */
export async function pickFiles(accept: string): Promise<File[]> {
  const exts = [...new Set(accept.split(",").map(s => s.trim().replace(/^\./, "").toLowerCase()).filter(Boolean))];
  let hs: DesktopFile[];
  try { hs = await showOpenFilePicker({ multiple: true, types: [{ description: tr("Models, documents and PCB files"), accept: { "*/*": exts } }] }); }
  catch { return []; }
  return filesAt(hs.map(h => h.path));
}

/** A download (an export) goes through a native save dialog. */
async function saveDownload(href: string, name: string) {
  try {
    const bytes = new Uint8Array(await (await fetch(href)).arrayBuffer());
    const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
    const h = await showSaveFilePicker({ suggestedName: name, types: ext ? [{ description: ext.toUpperCase(), accept: { "*/*": [ext] } }] : [] });
    await writeBytes(h.path, bytes);
    toast(tr("Saved {name}", { name: h.name }), "success");
  } catch (e) {
    if ((e as Error).name !== "AbortError") toast(tr("Could not save: {err}", { err: String((e as Error).message ?? e) }), true);
  }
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
  w.close = () => { void call("quit"); };
  const winOpen = window.open.bind(window);
  w.open = (u?: string | URL, ...rest: string[]) => {
    const url = String(u ?? "");
    if (!/^(https?|mailto):/.test(url)) return winOpen(u, ...rest);
    void call("open_url", { url }).catch(() => toast(tr("Could not open {url}", { url }), true));
    return null;
  };
  document.addEventListener("click", e => {
    const a = (e.target as HTMLElement).closest?.<HTMLAnchorElement>("a[href]");
    if (!a || a.hasAttribute("download") || !/^(https?|mailto):/.test(a.href)) return;
    e.preventDefault();
    void call("open_url", { url: a.href }).catch(() => toast(tr("Could not open {url}", { url: a.href }), true));
  });
  // a second launch (double-click on another file) hands its paths here; files of this launch are asked for once
  w.__mcDesktopOpen = (paths: string[]) => { void filesAt(paths).then(fs => { if (fs.length) open(fs); }); };
  void call<string[]>("launch_files").then(paths => { if (paths.length) (w.__mcDesktopOpen as (p: string[]) => void)(paths); }).catch(() => {});
}
