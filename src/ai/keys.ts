// Provider keys at rest (FR-AI-003): AES-GCM ciphertext in localStorage `mc:aiKeys`, the AES key itself a
// non-extractable CryptoKey kept in IndexedDB `mc-ai`, so the stored text alone gives nothing away. The key never
// goes into a settings file (src/settingsFile.ts lists what it exports) and is read only to send a request.
import { KEYS_KEY, type ProviderId } from "./config";

/** Whose key: a model provider's, or this device's key to the user's cloud vault (src/pdm/cloud.ts). */
export type KeyId = ProviderId | "cloud";
/** Where the ciphertext lives (localStorage in the app, a map in tests). */
export interface TextStore { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
/** Gives the AES key (made once, kept non-extractable). */
export type MasterKey = () => Promise<CryptoKey>;

const DB = "mc-ai", OS = "keys", ID = "master";

function idb<T>(fn: (os: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T> {
  return new Promise((res, rej) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(OS);
    open.onerror = () => rej(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(OS, mode);
      const r = fn(tx.objectStore(OS));
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      tx.oncomplete = () => db.close();
    };
  });
}

let master: Promise<CryptoKey> | null = null;
/** The browser's master key: read from IndexedDB, else made (non-extractable) and stored there. */
export const browserMaster: MasterKey = () => (master ??= (async () => {
  const old = await idb<CryptoKey | undefined>(os => os.get(ID) as IDBRequest<CryptoKey | undefined>, "readonly").catch(() => undefined);
  if (old) return old;
  const k = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  await idb(os => os.put(k, ID), "readwrite");
  return k;
})());

const b64 = (b: ArrayBuffer | Uint8Array) => { let s = ""; for (const c of new Uint8Array(b)) s += String.fromCharCode(c); return btoa(s); };
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

function readAll(store: TextStore): Record<string, { iv: string; ct: string }> {
  try { const d = JSON.parse(store.getItem(KEYS_KEY) ?? "{}"); return d && typeof d === "object" ? d : {}; } catch { return {}; }
}

export async function setKey(id: KeyId, key: string, store: TextStore = localStorage, mk: MasterKey = browserMaster) {
  const all = readAll(store);
  const text = key.trim();
  if (!text) { delete all[id]; }
  else {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await mk(), new TextEncoder().encode(text));
    all[id] = { iv: b64(iv), ct: b64(ct) };
  }
  if (Object.keys(all).length) store.setItem(KEYS_KEY, JSON.stringify(all)); else store.removeItem(KEYS_KEY);
}

/** The provider's key, or "" when none is stored or it cannot be read (the browser's data was cleared). */
export async function getKey(id: KeyId, store: TextStore = localStorage, mk: MasterKey = browserMaster): Promise<string> {
  const e = readAll(store)[id];
  if (!e) return "";
  try {
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(e.iv) }, await mk(), unb64(e.ct));
    return new TextDecoder().decode(pt);
  } catch { return ""; }
}

export const clearKey = (id: KeyId, store: TextStore = localStorage) => setKey(id, "", store);
