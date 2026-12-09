// Disk cache of built geometry (IndexedDB "mc-build-cache"): a part's rebuild result, an assembly part's body and
// analysed mesh, a drawing's loaded model and its exact views. Reopening a document then reads them instead of
// running the kernel again.
//
// Correctness first: every key is a SHA-256 of the build id of its kind (scripts/build-ids.mjs: a hash of the code
// that builds such an entry and the locked packages, so a new kernel misses while a release that changes only other
// code keeps the entries), the kind of entry and everything the result is made from
// (the whole document JSON or the file's bytes, the request). A failed read or write only costs the speed-up:
// every call here swallows its errors. `?nocache` turns it off; it is off in the dev server (whose sources change
// under a fixed build id) unless `?diskcache`.

const DB = "mc-build-cache";
/** Entries `{ v }` and their bookkeeping `{ size, at }` by key, in two stores so eviction reads only the small one. */
const DATA = "e", META = "m";
/**
 * Devices with more than 4 GB of memory (or that do not say) keep bigger entries: the mesh of a 2000-solid STEP
 * (2.1 M triangles) is about 180 MB, and missing the cache cost it 70 s of reading on every open.
 */
const roomy = (((globalThis as { navigator?: { deviceMemory?: number } }).navigator?.deviceMemory) ?? 8) > 4;
/** The cache's size before the least recently used entries go (bytes, estimated). */
export const CACHE_LIMIT = (roomy ? 1024 : 400) * 1048576;
/** One entry larger than this is not stored. */
export const ENTRY_MAX = (roomy ? 320 : 96) * 1048576;

/** Hits, misses and writes so far (for `?debug` and the smoke test). */
export const cacheStats = { hits: 0, misses: 0, puts: 0, errors: 0 };

/** Settings ▸ Performance keys (read here directly: workers import this module without prefs.ts). */
const ON_KEY = "mc:diskCache", LIMIT_KEY = "mc:cacheLimit";
const stored = (k: string): string | null => { try { return typeof localStorage !== "undefined" ? localStorage.getItem(k) : null; } catch { return null; } };

/** The limit a worker was given by the page (`cacheEnable`), since a worker has no localStorage. */
let workerLimit = 0;
/** The cache's size before the least recently used entries go: the Settings value (MB), else `CACHE_LIMIT`. */
export function cacheLimit(): number {
  const mb = Number(stored(LIMIT_KEY));
  if (Number.isFinite(mb) && mb > 0) return mb * 1048576;
  return workerLimit || CACHE_LIMIT;
}

let on: boolean | null = null;
/** Whether the disk cache is used on this page (Settings ▸ Performance can turn it off). */
export function cacheOn(): boolean {
  return stored(ON_KEY) !== "0" && cacheUsable();
}

/** The cache can be had in this page (indexedDB, not `?nocache`, not the dev server), whatever Settings say: Settings ▸ Performance still measures and clears what an earlier session stored. */
function cacheUsable(): boolean {
  if (on !== null) return on;
  try {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
    const dev = typeof import.meta !== "undefined" && !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV;
    on = typeof indexedDB !== "undefined" && typeof crypto !== "undefined" && !!crypto.subtle && !q?.has("nocache") && (!dev || !!q?.has("diskcache"));
  } catch { on = false; }
  return on;
}

/** Turns the cache on in a worker the page handed a key to (a worker's own URL has no `?nocache` to read); `limit` = the page's `cacheLimit()`. */
export function cacheEnable(limit?: number) { on = typeof indexedDB !== "undefined"; if (limit && limit > 0) workerLimit = limit; }

let db: Promise<IDBDatabase | null> | null = null;
/** The database once open: `cachePut` then takes its copy of the value before it returns. */
let opened: IDBDatabase | null = null;
/** Opens the database ahead of a `cachePut` whose value is about to be transferred or changed. */
export function cacheOpen(): Promise<unknown> { return open(); }
function open(any = false): Promise<IDBDatabase | null> {
  if (!(any ? cacheUsable() : cacheOn())) return Promise.resolve(null);
  db ??= new Promise<IDBDatabase | null>(resolve => {
    try {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(DATA); r.result.createObjectStore(META); };
      r.onsuccess = () => { opened = r.result; resolve(r.result); };
      r.onerror = () => resolve(null);
      r.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return db;
}

function done(tx: IDBTransaction): Promise<boolean> {
  return new Promise(resolve => { tx.oncomplete = () => resolve(true); tx.onerror = tx.onabort = () => resolve(false); });
}

const enc = new TextEncoder();
/**
 * The key of an entry: SHA-256 (hex) of the build id of `kind`, `kind` and `parts` (JSON; byte arrays as
 * their own hash, so a file is keyed by its content). Null when the cache is off.
 */
export async function cacheKey(kind: string, ...parts: unknown[]): Promise<string | null> {
  if (!cacheOn()) return null;
  try {
    const bins: string[] = [];
    for (const p of parts) if (p instanceof Uint8Array || p instanceof ArrayBuffer) bins.push(hex(await crypto.subtle.digest("SHA-256", p)));
    const text = JSON.stringify([buildIdOf(kind), kind, bins, parts.map(p => (p instanceof Uint8Array || p instanceof ArrayBuffer ? null : p))]);
    return `${kind}:${hex(await crypto.subtle.digest("SHA-256", enc.encode(text)))}`;
  } catch { cacheStats.errors++; return null; }
}

/** The build id that keys entries of `kind`: its own when scripts/build-ids.mjs lists it, else every source's. */
export function buildIdOf(kind: string): string {
  if (typeof __BUILD_IDS__ === "undefined") return "";
  return __BUILD_IDS__[kind] ?? __BUILD_IDS__.all ?? "";
}

function hex(b: ArrayBuffer): string {
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
}

/** The stored value, or undefined. */
export async function cacheGet<T>(key: string | null): Promise<T | undefined> {
  if (!key) return undefined;
  const d = await open();
  if (!d) return undefined;
  try {
    const tx = d.transaction([DATA, META], "readwrite");
    const req = tx.objectStore(DATA).get(key);
    const v = await new Promise<{ v: T; b?: Blob } | undefined>(resolve => { req.onsuccess = () => resolve(req.result); req.onerror = () => resolve(undefined); });
    if (v) {
      // Used now: it is the last to go.
      const m = tx.objectStore(META), mr = m.get(key);
      mr.onsuccess = () => { if (mr.result) m.put({ ...mr.result, at: Date.now() }, key); };
    }
    await done(tx);
    if (v) cacheStats.hits++; else cacheStats.misses++;
    if (v?.b) await fromBlobs(v.v, v.b);
    return v?.v;
  } catch { cacheStats.errors++; return undefined; }
}

/**
 * Stores `value` (cloned by IndexedDB) and drops the oldest entries past `CACHE_LIMIT`. When the database is
 * already open (`cacheOpen`), the copy is taken before this returns, so the caller may then transfer or change it.
 */
export async function cachePut(key: string | null, value: unknown): Promise<void> {
  if (!key) return;
  const size = sizeOf(value);
  if (size > ENTRY_MAX) return;
  // Taken now, so the caller may transfer or change the arrays as soon as this returns.
  const entry = size > BLOB_OVER ? toBlobs(value) : { v: value };
  const d = opened ?? await open();
  if (!d) return;
  try {
    const tx = d.transaction([DATA, META], "readwrite");
    tx.objectStore(DATA).put(entry, key);
    tx.objectStore(META).put({ size, at: Date.now() }, key);
    if (await done(tx)) cacheStats.puts++;
    await evict(d);
  } catch { cacheStats.errors++; }
}

/**
 * Chrome refuses an IndexedDB value whose serialized size passes about 127 MB ("The serialized keys and/or value are
 * too large"), so a 2000-solid STEP's mesh (160 MB) was never cached; a blob is stored beside the value and does not
 * count. Entries over this size keep all their typed arrays in one blob (one blob per array would be a file each).
 */
const BLOB_OVER = 64 * 1048576, BLOB = "__mcBlob";
const VIEWS: Record<string, new (b: ArrayBuffer) => ArrayBufferView> = {
  Float32Array, Float64Array, Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array,
};
const plain = (v: object) => { const p = Object.getPrototypeOf(v); return p === Object.prototype || p === null; };
/** A copy of `v` whose typed arrays are places in the blob `b` (the arrays' bytes, copied now); `v` is left alone. */
export function toBlobs(v: unknown): { v: unknown; b: Blob } {
  const bits: ArrayBufferView[] = [];
  let at = 0;
  const walk = (x: unknown, depth: number): unknown => {
    if (x == null || typeof x !== "object" || depth > 12) return x;
    if (ArrayBuffer.isView(x)) {
      const t = x.constructor.name;
      if (!VIEWS[t]) return x;
      bits.push(x);
      const r = { [BLOB]: at, t, n: x.byteLength };
      at += x.byteLength;
      return r;
    }
    if (Array.isArray(x)) return x.map(y => walk(y, depth + 1));
    if (!plain(x)) return x;
    const o: Record<string, unknown> = {};
    for (const k in x as Record<string, unknown>) o[k] = walk((x as Record<string, unknown>)[k], depth + 1);
    return o;
  };
  const out = walk(v, 0);
  return { v: out, b: new Blob(bits as BlobPart[]) };
}
/** Puts the typed arrays `toBlobs` took out back, in place (each on its own buffer, so it may be transferred). */
export async function fromBlobs(v: unknown, blob: Blob): Promise<void> {
  const all = await blob.arrayBuffer();
  const walk = (x: unknown, set: (y: unknown) => void, depth: number) => {
    if (x == null || typeof x !== "object" || depth > 13 || ArrayBuffer.isView(x)) return;
    const o = (x as Record<string, unknown>)[BLOB];
    if (typeof o === "number") {
      const { t, n } = x as { t: string; n: number };
      set(new VIEWS[t](all.slice(o, o + n)));
      return;
    }
    if (Array.isArray(x)) { x.forEach((y, i) => walk(y, z => { x[i] = z; }, depth + 1)); return; }
    if (!plain(x)) return;
    for (const k in x as Record<string, unknown>) walk((x as Record<string, unknown>)[k], z => { (x as Record<string, unknown>)[k] = z; }, depth + 1);
  };
  walk(v, () => {}, 0);
}

/** Drops one entry (a result found to differ from a fresh build). */
export async function cacheDelete(key: string | null): Promise<void> {
  if (!key) return;
  const d = await open();
  if (!d) return;
  try {
    const tx = d.transaction([DATA, META], "readwrite");
    tx.objectStore(DATA).delete(key);
    tx.objectStore(META).delete(key);
    await done(tx);
  } catch { cacheStats.errors++; }
}

/** Empties the cache. */
export async function cacheClear(): Promise<void> {
  const d = await open(true);
  if (!d) return;
  try {
    const tx = d.transaction([DATA, META], "readwrite");
    tx.objectStore(DATA).clear();
    tx.objectStore(META).clear();
    await done(tx);
  } catch { cacheStats.errors++; }
}

/** Entries and their estimated bytes. */
export async function cacheSize(): Promise<{ entries: number; bytes: number }> {
  const d = await open(true);
  if (!d) return { entries: 0, bytes: 0 };
  const all = await metas(d);
  return { entries: all.length, bytes: all.reduce((s, m) => s + m.size, 0) };
}

async function metas(d: IDBDatabase): Promise<{ key: string; size: number; at: number }[]> {
  const tx = d.transaction(META, "readonly"), st = tx.objectStore(META);
  const ks = st.getAllKeys(), vs = st.getAll();
  await done(tx);
  return (ks.result as string[]).map((key, i) => ({ key, size: vs.result[i]?.size ?? 0, at: vs.result[i]?.at ?? 0 }));
}

async function evict(d: IDBDatabase) {
  const all = await metas(d);
  let total = all.reduce((s, m) => s + m.size, 0);
  const limit = cacheLimit();
  if (total <= limit) return;
  all.sort((a, b) => a.at - b.at);
  const tx = d.transaction([DATA, META], "readwrite");
  for (const m of all) {
    if (total <= limit * 0.8) break;
    tx.objectStore(DATA).delete(m.key);
    tx.objectStore(META).delete(m.key);
    total -= m.size;
  }
  await done(tx);
}

/** A rough size in bytes: typed arrays by their length, strings at 2 bytes a character, 8 bytes a number. */
export function sizeOf(v: unknown, depth = 0): number {
  if (v == null || depth > 12) return 8;
  if (typeof v === "string") return 2 * v.length;
  if (typeof v !== "object") return 8;
  if (ArrayBuffer.isView(v)) return v.byteLength;
  if (v instanceof ArrayBuffer) return v.byteLength;
  let s = 16;
  if (Array.isArray(v)) { for (const x of v) s += sizeOf(x, depth + 1); return s; }
  for (const k in v as Record<string, unknown>) s += 2 * k.length + sizeOf((v as Record<string, unknown>)[k], depth + 1);
  return s;
}
