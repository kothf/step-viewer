// Folders used before, kept as handles in IndexedDB so each opens again without the folder picker: vault folders
// (`pdm/folders.ts`) and the folders of the Files panel (`files/panel.ts`). A browser asks for access to a folder
// again once per session; that needs a click, which the menu entry or button is.

import { revive } from "./desktop";
export interface KeptFolder {
  /** The folder's name (a page never learns the full path). */
  name: string;
  /** When it was opened last (ms). */
  at: number;
}
interface Stored extends KeptFolder { key: string; handle: FileSystemDirectoryHandle }
type PermHandle = FileSystemDirectoryHandle & {
  queryPermission?(o: { mode: "readwrite" }): Promise<PermissionState>;
  requestPermission?(o: { mode: "readwrite" }): Promise<PermissionState>;
  isSameEntry(o: FileSystemHandle): Promise<boolean>;
};

export const FOLDERS_MAX = 8;
const STORE = "folders";
const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}

/** The folder list kept in the database `DB`, newest first, at most FOLDERS_MAX. */
export function folderMemory(DB: string) {
  /**
   * Tests keep the list in memory: headless Chromium crashes when a handle of the origin's private file system
   * (what the smoke test hands out in place of a picked folder) goes into IndexedDB.
   */
  let mem: Stored[] | null = null;
  function open(): Promise<IDBDatabase> {
    return new Promise((res, rej) => {
      if (typeof indexedDB === "undefined") { rej(new Error("no IndexedDB")); return; }
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "key" }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function all(db: IDBDatabase): Promise<Stored[]> {
    return ((await req(db.transaction(STORE).objectStore(STORE).getAll())) as Stored[]).sort((a, b) => b.at - a.at);
  }

  /** The remembered folders, newest first (empty when storage is unavailable). */
  async function list(): Promise<(KeptFolder & { key: string })[]> {
    if (mem) return [...mem].sort((a, b) => b.at - a.at).map(({ key, name, at }) => ({ key, name, at }));
    try {
      const db = await open();
      try { return (await all(db)).map(({ key, name, at }) => ({ key, name, at })); } finally { db.close(); }
    } catch { return []; }
  }

  /** Remembers a folder just opened or created. The same folder picked again replaces its entry. */
  async function remember(h: FileSystemDirectoryHandle): Promise<void> {
    if (mem) {
      let old: Stored | undefined;
      for (const x of mem) if (await (revive(x.handle) as PermHandle).isSameEntry(h).catch(() => false)) old = x;
      mem = [{ key: old?.key ?? newKey(), name: h.name, at: Date.now(), handle: h }, ...mem.filter(x => x !== old)].slice(0, FOLDERS_MAX);
      return;
    }
    try {
      const db = await open();
      try {
        const kept = await all(db);
        let key = "";
        for (const x of kept) if (await (revive(x.handle) as PermHandle).isSameEntry(h).catch(() => false)) { key = x.key; break; }
        const tx = db.transaction(STORE, "readwrite"), st = tx.objectStore(STORE);
        st.put({ key: key || newKey(), name: h.name, at: Date.now(), handle: h } satisfies Stored);
        for (const x of kept.filter(x => x.key !== key).slice(FOLDERS_MAX - 1)) st.delete(x.key);
        await new Promise<void>((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); });
      } finally { db.close(); }
    } catch { /* the folder is just not remembered */ }
  }

  /**
   * The handle of a remembered folder with read and write access, asking the user when the browser wants that.
   * "denied" = the user said no (or, with `ask` false, would have to be asked); null = the entry is gone.
   */
  async function handle(key: string, ask = true): Promise<FileSystemDirectoryHandle | "denied" | null> {
    let rec: Stored | undefined = mem?.find(x => x.key === key);
    if (!mem) try {
      const db = await open();
      try { rec = (await req(db.transaction(STORE).objectStore(STORE).get(key))) as Stored | undefined; } finally { db.close(); }
    } catch { return null; }
    if (!rec) return null;
    const h = revive(rec.handle) as PermHandle;
    try {
      if (h.queryPermission && await h.queryPermission({ mode: "readwrite" }) !== "granted") {
        if (!ask || !h.requestPermission || await h.requestPermission({ mode: "readwrite" }) !== "granted") return "denied";
      }
    } catch { return "denied"; }
    return h;
  }

  async function forget(key: string): Promise<void> {
    if (mem) { mem = mem.filter(x => x.key !== key); return; }
    try {
      const db = await open();
      try { await req(db.transaction(STORE, "readwrite").objectStore(STORE).delete(key)); } finally { db.close(); }
    } catch { /* nothing to forget */ }
  }
  return { useMemory: () => { mem = []; }, list, remember, handle, forget };
}
export type FolderMemory = ReturnType<typeof folderMemory>;
