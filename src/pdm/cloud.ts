// A vault on the user's own server (server/vault): the same folder layout as a vault on disk, reached through the
// same `VDir` interface, so everything the vault does works there unchanged. The server keeps the files, checks who
// signed in with Cloudflare and holds the size limit; this side keeps the list of files in step with it (one small
// question instead of one per file) and never sends a content the server has already.
import { getKey, setKey } from "../ai/keys";
import { storage } from "../ui";
import { sha256, VaultError, type VDir } from "./vault";

export interface CloudVault { name: string; bytes: number; changed: number }
export interface CloudDeleted extends CloudVault { id: string; at: number; until: number }
export interface CloudMe { email: string; name: string; used: number; limit: number; vaults: CloudVault[]; deleted: CloudDeleted[] }
export interface CloudDevice { id: string; device: string; created: number; seen: number; here: boolean }
/** Whether the server can be used now: not connected yet, signed in, signed out by the server, or not reachable. */
export type CloudState = "none" | "ok" | "signedout" | "offline";
export interface Transfer { name: string; up: boolean; done: number; total: number }

const T = {
  offline: "The cloud vault cannot be reached. Check the internet connection and try again.",
  signedout: "You are signed out of the cloud vault. Sign in again to go on.",
  full: "The cloud vault is full: {used} of {limit} are used. Purge old versions or delete a vault to make room.",
  server: "The cloud vault's server had a problem. Try again in a minute.",
  gone: "This vault is no longer in the cloud.",
  taken: "A cloud vault with this name exists already.",
  path: "The cloud vault cannot store a file with this name: {path}",
  name: "A vault name cannot contain \\ / : * ? \" < > | or start with a dot.",
  slow: "Too many tries in a short time. Wait a minute and try again.",
} as const;
export class CloudError extends VaultError {
  constructor(readonly kind: keyof typeof T | "old" | "denied" | "nofile" | "upload" | "moved", params: Record<string, string | number> = {}, readonly status = 0) { super(T[kind as keyof typeof T] ?? T.server, params); }
}

/** A size in words, up to gigabytes. */
export const cloudSize = (n: number) => (n < 1024 ** 2 ? `${Math.max(n ? 1 : 0, Math.round(n / 1024))} KB` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(n < 10 * 1024 ** 2 ? 1 : 0)} MB` : `${+(n / 1024 ** 3).toFixed(2)} GB`);

/** The server's address from what was typed ("example.com" = https://example.com/vault); null when it is no address. */
export function cloudUrl(typed: string): string | null {
  const s = typed.trim();
  if (!s || /\s/.test(s)) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
    if ((u.protocol !== "https:" && !local) || (!u.hostname.includes(".") && !local) || u.username || u.password) return null;
    const path = u.pathname.replace(/\/+$/, "").replace(/\/connect$/, "");
    return `${u.origin}${path || "/vault"}`;
  } catch { return null; }
}

/** What the sign-in page calls this copy of the app: enough to know it by in the list of devices. */
export function deviceName(ua: string, app: boolean): string {
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux|X11/.test(ua) ? "Linux" : "";
  const br = app ? "MöbiusCAD app" : /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Browser";
  return os ? `${br}, ${os}` : br;
}

const STORE_KEY = "mc:cloud";
const META_MS = 20_000, FRESH_MS = 100, SMALL = 64 * 1024, CACHE_MAX = 64 * 1024 ** 2, PIECE = 4 * 1024 ** 2;
/** Transfers from this size on are shown. */
const SHOW = 1024 ** 2;
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

export class Cloud {
  url = "";
  state: CloudState = "none";
  /** What the server said last about the person, the vaults and the room (kept, so the menu has it at once). */
  me: CloudMe | null = null;
  transfer: Transfer | null = null;
  /** A file was refused for lack of room since the last look at the room left. */
  full = false;
  readonly listeners = new Set<() => void>();
  private key: string | null = null;
  private asked: Promise<CloudMe> | null = null;
  private meAt = 0;

  constructor() {
    try { const d = JSON.parse(storage.get(STORE_KEY) || "{}") as { url?: string; me?: CloudMe }; if (d.url) { this.url = d.url; this.me = d.me ?? null; this.state = d.me ? "ok" : "signedout"; } } catch { /* not connected */ }
  }
  private save() { if (this.url) storage.set(STORE_KEY, JSON.stringify({ url: this.url, me: this.me })); else storage.remove(STORE_KEY); }
  private told = "";
  private tell(force = false) {
    const now = `${this.state}|${this.me?.used}|${this.me?.vaults.length}|${this.me?.deleted.length}|${this.transfer ? `${this.transfer.name}${Math.floor(this.transfer.done / this.transfer.total * 100)}` : ""}`;
    if (now === this.told && !force) return;
    this.told = now;
    for (const fn of this.listeners) fn();
  }
  private set(s: CloudState) { if (this.state !== s) { this.state = s; this.tell(); } }
  get host() { try { return new URL(this.url).host; } catch { return ""; } }

  // ---------- requests ----------

  async request(method: string, path: string, o: { body?: BodyInit; json?: unknown; ms?: number; url?: string; open?: boolean } = {}): Promise<Response> {
    const headers: Record<string, string> = {};
    if (!o.open) {
      this.key ??= await getKey("cloud");
      if (!this.key) { this.set("signedout"); throw new CloudError("signedout"); }
      headers.authorization = `Bearer ${this.key}`;
    }
    if (o.json !== undefined) headers["content-type"] = "application/json";
    let r: Response;
    for (let go = 0; ; go++) {
      try {
        r = await fetch(`${o.url ?? this.url}/api/${path}`, { method, headers, body: o.json !== undefined ? JSON.stringify(o.json) : o.body, signal: AbortSignal.timeout(o.ms ?? META_MS), credentials: "omit", redirect: "error" });
        // The server is restarting, or something in front of it answers instead.
        if (!r.ok && !r.headers.get("content-type")?.includes("json")) throw new Error("gateway");
        break;
      } catch {
        if (go < 1 && method === "GET") { await wait(400); continue; }
        if (!o.open) this.set("offline");
        throw new CloudError("offline");
      }
    }
    if (!o.open && r.status !== 401 && this.state !== "ok") this.set("ok");
    if (r.ok) return r;
    const e = await r.json().catch(() => ({})) as { error?: string; used?: number; limit?: number };
    if (r.status === 401) { this.key = null; this.set("signedout"); throw new CloudError("signedout", {}, 401); }
    if (e.error === "full") { if (this.me && e.used !== undefined) { this.me.used = e.used; this.me.limit = e.limit ?? this.me.limit; this.full = true; this.tell(true); } throw new CloudError("full", { used: cloudSize(e.used ?? 0), limit: cloudSize(e.limit ?? 0) }, 507); }
    const kinds: Record<string, CloudError["kind"]> = { novault: "gone", taken: "taken", name: "name", path: "path", slow: "slow", old: "old", denied: "denied", nofile: "nofile", upload: "upload", moved: "moved" };
    throw new CloudError(kinds[e.error ?? ""] ?? "server", {}, r.status);
  }
  private async ask<R>(method: string, path: string, o: Parameters<Cloud["request"]>[2] = {}): Promise<R> { return await (await this.request(method, path, o)).json() as R; }

  // ---------- connecting ----------

  /** Whether a cloud vault answers at `url`. */
  async hello(url: string): Promise<boolean> {
    try { return ((await (await this.request("GET", "hello", { url, open: true, ms: 10_000 })).json()) as { app?: string }).app === "mobiuscad-vault"; } catch { return false; }
  }
  /** Starts signing in: the code to compare, and the page to open in a browser. */
  async signIn(url: string, device: string): Promise<{ code: string; secret: string; page: string; seconds: number }> {
    const r = await this.ask<{ code: string; secret: string; path: string; seconds: number }>("POST", "signin", { url, open: true, json: { device } });
    return { code: r.code, secret: r.secret, seconds: r.seconds, page: new URL(r.path, url).href };
  }
  /** Asks whether the person has allowed this device yet; false = not yet. Throws "old" or "denied". */
  async signedIn(url: string, secret: string): Promise<boolean> {
    const r = await this.request("POST", "signin/answer", { url, open: true, json: { secret } });
    if (r.status === 202) return false;
    const { key } = await r.json() as { key: string };
    await setKey("cloud", key);
    this.key = key;
    this.url = url;
    this.state = "ok";
    this.me = null;
    await this.refresh();
    return true;
  }
  /** Signs this device out (also when the server cannot be told). */
  async signOut() {
    try { await this.request("POST", "signout"); } catch { /* the key is forgotten here; the device can be signed out from another one */ }
    await setKey("cloud", "");
    this.key = null; this.url = ""; this.me = null; this.state = "none";
    this.save();
    this.tell(true);
  }

  // ---------- vaults ----------

  /** The person, the vaults and the room, from the server. */
  refresh(): Promise<CloudMe> {
    return (this.asked ??= this.ask<CloudMe>("GET", "me").then(me => { this.me = me; this.full = false; this.meAt = Date.now(); this.save(); this.tell(); return me; }).finally(() => { this.asked = null; }));
  }
  /** Asks again in the background when the last answer is older than `ms`. */
  touch(ms = 15_000) { if (this.url && this.state !== "signedout" && Date.now() - this.meAt > ms) { this.meAt = Date.now(); void this.refresh().catch(() => {}); } }
  private soonT: ReturnType<typeof setTimeout> | undefined;
  /** Something was written: the room used is asked for once the writing has paused. */
  soon() { clearTimeout(this.soonT); this.soonT = setTimeout(() => { if (this.state === "ok" && this.me) void this.refresh().catch(() => {}); }, 1200); }
  async create(name: string) { const r = await this.ask<{ name: string }>("POST", "vaults", { json: { name } }); await this.refresh(); return r.name; }
  async remove(name: string) { const r = await this.ask<{ id: string }>("DELETE", `vaults/${encodeURIComponent(name)}`); await this.refresh(); return r.id; }
  async restore(id: string) { const r = await this.ask<{ name: string }>("POST", `deleted/${id}`); await this.refresh(); return r.name; }
  async destroy(id: string) { await this.request("DELETE", `deleted/${id}`); await this.refresh(); }
  async devices() { return (await this.ask<{ devices: CloudDevice[] }>("GET", "devices")).devices; }
  async dropDevice(id: string) { await this.request("DELETE", `devices/${id}`); }

  /** A cloud vault as a directory. */
  dir(vault: string): VDir { return new Tree(this, vault).at(""); }

  shown(t: Transfer | null) { this.transfer = t && t.total >= SHOW ? t : null; this.tell(); }
}

let one: Cloud | null = null;
/** The user's cloud (one server per copy of the app). */
export const cloud = () => (one ??= new Cloud());

type Row = [size: number, sha: string];
/** The files of one cloud vault, in step with the server. */
class Tree {
  private files = new Map<string, Row>();
  private rev = "";
  private readAt = -Infinity;
  /** How far the server's clock is ahead of this computer's. */
  private ahead = 0;
  private asking: Promise<void> | null = null;
  private cache = new Map<string, Uint8Array>();
  private cached = 0;
  private batching = new Map<string, Promise<void>>();
  private v: string;
  /** Folders asked for that hold nothing yet. */
  private made = new Set<string>();
  constructor(private c: Cloud, readonly name: string) { this.v = encodeURIComponent(name); }

  /** Reads what changed on the server, unless that was just done. */
  private fresh(): Promise<void> {
    if (performance.now() - this.readAt < FRESH_MS) return Promise.resolve();
    return (this.asking ??= (async () => {
      const began = performance.now();
      const r = await (await this.c.request("GET", `tree/${this.v}${this.rev ? `?since=${encodeURIComponent(this.rev)}` : ""}`)).json() as { rev: string; now: number; part: boolean; files: Record<string, Row | null> };
      this.ahead = r.now - Date.now();
      if (!r.part) this.files.clear();
      for (const [p, x] of Object.entries(r.files)) if (x) this.files.set(p, x); else this.files.delete(p);
      this.rev = r.rev;
      this.readAt = began;
    })().finally(() => { this.asking = null; }));
  }
  /** Something changed here: the next look asks the server (an answer already on its way may miss it). */
  private async changed() { this.c.soon(); this.readAt = -Infinity; const a = this.asking; if (a) { await a.catch(() => {}); this.readAt = -Infinity; } }

  private keep(sha: string, d: Uint8Array) {
    if (d.length > CACHE_MAX / 4 || this.cache.has(sha)) return;
    this.cache.set(sha, d);
    this.cached += d.length;
    for (const [k, x] of this.cache) { if (this.cached <= CACHE_MAX) break; this.cache.delete(k); this.cached -= x.length; }
  }

  /** The vault's small records in one folder come together: a list of them is always read whole. */
  private batch(folder: string): Promise<void> {
    let p = this.batching.get(folder);
    if (!p) {
      p = (async () => {
        const shas = [...new Set([...this.files].filter(([f, x]) => x[0] <= SMALL && f.startsWith(folder) && !f.slice(folder.length).includes("/") && !this.cache.has(x[1])).map(([, x]) => x[1]))];
        if (!shas.length) return;
        const r = await (await this.c.request("POST", `batch/${this.v}`, { json: { shas }, ms: 60_000 })).json() as { files: Record<string, string> };
        for (const [s, b] of Object.entries(r.files)) this.keep(s, Uint8Array.from(atob(b), ch => ch.charCodeAt(0)));
      })().finally(() => this.batching.delete(folder));
      this.batching.set(folder, p);
    }
    return p;
  }

  private async read(path: string): Promise<Uint8Array | null> {
    for (let go = 0; ; go++) {
      await this.fresh();
      const f = this.files.get(path);
      if (!f) return null;
      const [size, sha] = f;
      const have = this.cache.get(sha);
      if (have) return have;
      const cut = path.lastIndexOf("/") + 1;
      if (size <= SMALL && /^\.mcadvault\/(?!objects|thumbs)/.test(path)) {
        await this.batch(path.slice(0, cut));
        const d = this.cache.get(sha);
        if (d) return d;
      }
      try {
        const d = await this.load(path, size, sha);
        this.keep(sha, d);
        return d;
      } catch (e) {
        // Replaced on the server since the list was read: look again.
        if (e instanceof CloudError && e.kind === "nofile" && go < 3) { await this.changed(); continue; }
        throw e;
      }
    }
  }
  private async load(path: string, size: number, sha: string): Promise<Uint8Array> {
    const r = await this.c.request("GET", `blob/${this.v}/${sha}`, { ms: 30_000 + Math.round(size / 20) });
    const out = new Uint8Array(size), name = path.startsWith(".mcadvault/") ? "" : path.split("/").pop()!;
    let at = 0;
    try {
      const rd = r.body!.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        if (at + value.length > size) throw new Error("size");
        out.set(value, at); at += value.length;
        this.c.shown({ name, up: false, done: at, total: size });
      }
    } catch { throw new CloudError("offline"); } finally { this.c.shown(null); }
    if (at !== size || await sha256(out) !== sha) throw new CloudError("offline");
    return out;
  }

  /** Writes a file; with `guard` only while nothing under `like` changed since. True = the server checked that. */
  private async write(path: string, data: Uint8Array, guard?: { since: string; like: string }): Promise<boolean> {
    const sha = await sha256(data);
    await this.fresh();
    if (this.files.get(path)?.[1] === sha) return false;
    const to = `file/${this.v}?path=${encodeURIComponent(path)}${guard ? `&since=${encodeURIComponent(guard.since)}&like=${encodeURIComponent(guard.like)}` : ""}`;
    const placed = () => { this.files.set(path, [data.length, sha]); this.keep(sha, data.slice()); };
    try {
      // The server has this content (a check-in's working copy and stored version are the same): nothing to send.
      if (!guard && [...this.files.values()].some(x => x[1] === sha)) {
        try { await this.c.request("PUT", `${to}&copy=${sha}`); placed(); return false; } catch (e) { if (!(e instanceof CloudError && e.kind === "nofile")) throw e; }
      }
      for (let go = 0; ; go++) {
        try { const sure = await this.send(to, path, data, sha); placed(); return sure; }
        catch (e) { if (!(e instanceof CloudError) || (e.kind !== "offline" && e.kind !== "upload") || go >= 2) throw e; await wait(800 * (go + 1)); }
      }
    } catch (e) {
      if (e instanceof CloudError && e.kind === "path") throw new CloudError("path", { path });
      throw e;
    } finally { this.c.shown(null); await this.changed(); }
  }
  private async send(to: string, path: string, data: Uint8Array, sha: string): Promise<boolean> {
    let at = 0, upload = "", sure = false;
    const name = path.startsWith(".mcadvault/") ? "" : path.split("/").pop()!;
    do {
      const piece = data.subarray(at, at + PIECE);
      this.c.shown({ name, up: true, done: at, total: data.length });
      const r = await (await this.c.request("PUT", `${to}&size=${data.length}&sha=${sha}&at=${at}${upload ? `&upload=${upload}` : ""}`, { body: piece as BodyInit, ms: 120_000 })).json() as { upload?: string; checked?: boolean };
      at += piece.length;
      upload = r.upload ?? "";
      sure = !!r.checked;
    } while (at < data.length);
    return sure;
  }

  at(folder: string): VDir {
    const pre = folder ? `${folder}/` : "", made = this.made;
    const isDir = (p: string) => { for (const f of this.files.keys()) if (f.startsWith(`${p}/`)) return true; return false; };
    return {
      name: folder ? folder.split("/").pop()! : this.name,
      // Folders are there with their files; one asked for is made with its first file, and the
      // vault's own folders need no making (an empty list of locks is no missing folder).
      dir: async (n, create = false) => { if (!create && !made.has(pre + n)) { await this.fresh(); if (!isDir(pre + n) && !(folder === ".mcadvault" && isDir(folder))) return null; } if (create) made.add(pre + n); return this.at(pre + n); },
      clock: () => Date.now() + this.ahead,
      read: n => this.read(pre + n),
      write: async (n, d) => { await this.write(pre + n, typeof d === "string" ? new TextEncoder().encode(d) : d); },
      mark: async () => { await this.fresh(); return this.rev; },
      claim: async (n, d, since, like) => {
        try { return await this.write(pre + n, new TextEncoder().encode(d), { since, like: pre + like }) ? "yes" : "unsure"; }
        catch (e) { if (e instanceof CloudError && e.kind === "moved") return "moved"; throw e; }
      },
      stat: async n => { await this.fresh(); const f = this.files.get(pre + n); return f ? { size: f[0], sha: f[1] } : null; },
      list: async () => {
        await this.fresh();
        const out = new Map<string, "file" | "dir">();
        for (const p of this.files.keys()) if (p.startsWith(pre)) { const rest = p.slice(pre.length), k = rest.indexOf("/"); if (k < 0) out.set(rest, "file"); else out.set(rest.slice(0, k), "dir"); }
        return [...out].map(([name, kind]) => ({ name, kind }));
      },
      remove: async n => { try { await this.c.request("DELETE", `file/${this.v}?path=${encodeURIComponent(pre + n)}`); } finally { await this.changed(); } },
    };
  }
}

/** The check-out of a cloud vault goes with the person, not the computer: the working copies are on the server. */
export const CLOUD_COMPUTER = "Cloud";

/**
 * Copies a vault's files (`Vault.exportEntries`) into the cloud vault `to`, several at a time, the vault's own
 * record last, so a copy cut short is never taken for a vault. `user` = the person's name there: their check-outs
 * and Admin rights come along from `was`.
 */
export async function copyToCloud(to: VDir, entries: { name: string; data: Uint8Array }[], was: { user: string; computer: string }, user: string, on: (done: number, total: number) => void): Promise<void> {
  const dec = new TextDecoder(), INFO = ".mcadvault/vault.json";
  const put = async (e: { name: string; data: Uint8Array | string }) => {
    const parts = e.name.split("/").filter(Boolean);
    let d = to;
    for (const s of parts.slice(0, -1)) d = (await d.dir(s, true))!;
    await d.write(parts[parts.length - 1], e.data);
  };
  const info = entries.find(e => e.name === INFO);
  if (!info) throw new VaultError("Not a vault backup.");
  // Stored versions go first: the working copies that match them are then not sent a second time.
  const objects = entries.filter(e => e.name.startsWith(".mcadvault/objects/")), rest = entries.filter(e => e !== info && !objects.includes(e));
  let done = 0;
  const all = async (list: typeof entries) => {
    let i = 0, bad: unknown;
    await Promise.all(Array.from({ length: 6 }, async () => {
      while (i < list.length && !bad) {
        const e = list[i++];
        try {
          let data: Uint8Array | string = e.data;
          if (/^\.mcadvault\/files\/[^/@]+\.json$/.test(e.name)) {
            const f = JSON.parse(dec.decode(e.data)) as { checkout?: { user: string; computer: string } };
            if (f.checkout?.user === was.user && f.checkout.computer === was.computer) { f.checkout.user = user; f.checkout.computer = CLOUD_COMPUTER; data = JSON.stringify(f, null, 2); }
          }
          await put({ name: e.name, data });
          on(++done, entries.length);
        } catch (x) { bad ??= x; }
      }
    }));
    if (bad) throw bad;
  };
  await all(objects);
  await all(rest);
  const v = JSON.parse(dec.decode(info.data)) as { users?: string[]; shared?: boolean };
  v.shared = true;
  v.users = [user, ...(v.users ?? []).filter(u => u !== user && u !== was.user)];
  await put({ name: INFO, data: JSON.stringify(v, null, 2) });
  on(entries.length, entries.length);
}
