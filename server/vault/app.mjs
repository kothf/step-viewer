// The cloud vault's HTTP side.
//
//   /vault/connect   the only page behind Cloudflare Access: whoever signed in there lets one device in
//   /vault/api/…     the app's requests, each with the device's own key (Authorization: Bearer …)
//
// Signing in works like a TV app: the app asks for a code, opens /vault/connect with it, and waits. On that page
// the signed-in person sees the code and the device's name and presses Allow; the app then gets its key. It works
// the same from the website, a copy of the app elsewhere and the desktop app, and needs no Cloudflare cookie there.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { createReadStream } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Refused } from "./store.mjs";
import { connectPage, messagePage } from "./pages.mjs";

export const VERSION = 1;
const CODE = "BCDFGHJKLMNPQRSTVWXZ23456789";
const CODE_MS = 10 * 60e3, PENDING_MAX = 200;
/** A device not used for this long has to sign in again. */
export const IDLE_DAYS = 60;
/** The largest piece of a file in one request (Cloudflare's free plan takes up to 100 MB). */
export const PIECE = 16 * 1024 ** 2;
const BATCH_MAX = 8 * 1024 ** 2;

const sha = s => createHash("sha256").update(s).digest("hex");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function loadConfig(env = process.env) {
  const problems = [], team = (env.ACCESS_TEAM ?? "").trim().replace(/\/+$/, "").replace(/^(?!https?:)/, "https://");
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/i.test(team)) problems.push("ACCESS_TEAM: your team's address, like yourteam.cloudflareaccess.com");
  const aud = (env.ACCESS_AUD ?? "").trim();
  if (!/^[0-9a-f]{64}$/i.test(aud)) problems.push("ACCESS_AUD: the application's Audience (AUD) tag, 64 characters");
  // "a@example.com, b@example.com=Name shown in the vault"
  const people = new Map();
  for (const x of (env.VAULT_USERS ?? "").split(",").map(s => s.trim()).filter(Boolean)) {
    const [mail, ...rest] = x.split("="), m = mail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+$/.test(m)) problems.push(`VAULT_USERS: "${mail}" is not an e-mail address`);
    else people.set(m, rest.join("=").trim() || m.split("@")[0]);
  }
  if (!people.size) problems.push("VAULT_USERS: the e-mail addresses that may use the vault");
  const gb = Number(env.VAULT_LIMIT_GB ?? 5);
  if (!(gb > 0)) problems.push("VAULT_LIMIT_GB: a number of gigabytes");
  return { problems, config: { team, aud, keysFile: env.ACCESS_KEYS_FILE || "", people, limit: Math.round(gb * 1024 ** 3), data: env.VAULT_DATA || "/data", port: Number(env.PORT || 8080), base: "/vault" } };
}

/** Devices that are signed in; only the hash of a device's key is kept. */
export class Devices {
  constructor(file, now = () => Date.now()) { this.file = file; this.now = now; this.byHash = new Map(); this.saving = Promise.resolve(); this.savedAt = 0; }
  async open() { try { for (const d of JSON.parse(await readFile(this.file, "utf8"))) this.byHash.set(d.hash, d); } catch { /* none yet */ } return this; }
  save() {
    this.savedAt = this.now();
    return (this.saving = this.saving.then(async () => { await writeFile(`${this.file}.new`, JSON.stringify([...this.byHash.values()]), { mode: 0o600 }); await rename(`${this.file}.new`, this.file); }).catch(() => {}));
  }
  async add(email, device) {
    const key = randomBytes(32).toString("base64url"), t = this.now();
    this.byHash.set(sha(key), { id: randomBytes(8).toString("hex"), hash: sha(key), email, device, created: t, seen: t });
    await this.save();
    return key;
  }
  find(key) {
    const d = this.byHash.get(sha(key));
    if (!d) return null;
    const t = this.now();
    if (t - d.seen > IDLE_DAYS * 864e5) { this.byHash.delete(d.hash); void this.save(); return null; }
    d.seen = t;
    if (t - this.savedAt > 600e3) void this.save();
    return d;
  }
  of(email) { return [...this.byHash.values()].filter(d => d.email === email); }
  async remove(d) { this.byHash.delete(d.hash); await this.save(); }
}

export function createApp({ config, store, devices, access, log = () => {}, now = () => Date.now() }) {
  /** code -> { secret (hash), device, until, state: wait|yes|no, key } */
  const pending = new Map();
  const formKey = randomBytes(32), hits = new Map();
  const { base, people } = config;
  const stampOf = (code, email) => createHmac("sha256", formKey).update(`${code}|${email}`).digest("base64url");
  /** At most `n` requests a minute from one address. */
  const calm = (req, what, n) => {
    const k = `${what}|${req.headers["x-real-ip"] ?? req.socket.remoteAddress}`, m = Math.floor(now() / 60e3), h = hits.get(k);
    if (hits.size > 5000) hits.clear();
    const c = h?.m === m ? h.c + 1 : 1;
    hits.set(k, { m, c });
    if (c > n) throw new Refused(429, "slow");
  };
  const sweep = () => { for (const [c, p] of pending) if (p.until < now()) pending.delete(c); };
  const text = (req, max = 64 * 1024) => new Promise((res, rej) => {
    let n = 0; const a = [];
    req.on("data", d => { n += d.length; if (n > max) { rej(new Refused(413, "size")); req.pause(); } else a.push(d); }).on("end", () => res(Buffer.concat(a).toString("utf8"))).on("error", rej);
  });
  const json = async (req, max) => { try { const v = JSON.parse(await text(req, max)); if (v && typeof v === "object") return v; } catch (e) { if (e instanceof Refused) throw e; } throw new Refused(400, "json"); };
  const send = (res, status, body) => { const b = JSON.stringify(body); res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "content-length": Buffer.byteLength(b) }); res.end(b); };
  const page = (res, status, html) => {
    res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" });
    res.end(html);
  };

  // ---------- the page behind Cloudflare Access ----------

  async function connect(req, res, url) {
    const ru = /^\s*ru\b/i.test(req.headers["accept-language"] ?? "");
    const email = await access(req.headers["cf-access-jwt-assertion"]);
    if (!email) { log("connect: refused, no valid Cloudflare Access token"); return page(res, 403, messagePage("noaccess", ru)); }
    if (!people.has(email)) { log("connect: refused, not in VAULT_USERS"); return page(res, 403, messagePage("notyou", ru, email)); }
    sweep();
    if (req.method === "GET") {
      const code = (url.searchParams.get("code") ?? "").toUpperCase(), p = pending.get(code);
      if (!p || p.state !== "wait") return page(res, 410, messagePage("old", ru));
      return page(res, 200, connectPage({ code, device: p.device, email, stamp: stampOf(code, email), action: `${base}/connect`, ru }));
    }
    if (req.method !== "POST") throw new Refused(405, "method");
    // The form must come from the page above: its stamp fits only this code and this person.
    const f = new URLSearchParams(await text(req, 4096)), code = f.get("code") ?? "", p = pending.get(code);
    if (!same(f.get("stamp") ?? "", stampOf(code, email))) return page(res, 400, messagePage("old", ru));
    if (!p || p.state !== "wait") return page(res, 410, messagePage("old", ru));
    if (f.get("answer") !== "allow") { p.state = "no"; return page(res, 200, messagePage("denied", ru)); }
    p.key = await devices.add(email, p.device);
    p.state = "yes";
    log(`connect: a device was let in (${p.device})`);
    return page(res, 200, messagePage("done", ru));
  }

  // ---------- the app's requests ----------

  async function api(req, res, url) {
    const path = url.pathname.slice(base.length + 5), m = req.method, q = url.searchParams;
    if (path === "hello" && m === "GET") return send(res, 200, { app: "mobiuscad-vault", version: VERSION });
    if (path === "signin" && m === "POST") {
      calm(req, "signin", 20);
      const b = await json(req);
      sweep();
      if (pending.size >= PENDING_MAX) throw new Refused(429, "slow");
      const device = String(b.device ?? "").replace(/[\0-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, " ").trim().slice(0, 80) || "?";
      let code; do { code = Array.from({ length: 8 }, () => CODE[randomInt(CODE.length)]).join("").replace(/^(.{4})/, "$1-"); } while (pending.has(code));
      const secret = randomBytes(32).toString("base64url");
      pending.set(code, { secret: sha(secret), device, until: now() + CODE_MS, state: "wait" });
      return send(res, 200, { code, secret, path: `${base}/connect?code=${code}`, seconds: CODE_MS / 1000 });
    }
    if (path === "signin/answer" && m === "POST") {
      calm(req, "answer", 120);
      const b = await json(req), h = sha(String(b.secret ?? ""));
      sweep();
      const [code, p] = [...pending].find(([, x]) => same(x.secret, h)) ?? [];
      if (!p) throw new Refused(410, "old");
      if (p.state === "wait") return send(res, 202, { waiting: true });
      pending.delete(code);
      if (p.state === "no") throw new Refused(403, "denied");
      return send(res, 200, { key: p.key });
    }

    const key = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization ?? "")?.[1], me = key ? devices.find(key) : null;
    // A person taken out of VAULT_USERS is out at once, whatever keys their devices hold.
    if (!me || !people.has(me.email)) { if (!key) calm(req, "nokey", 120); throw new Refused(401, "signin"); }
    const [what, a, b] = path.split("/").map(decodeURIComponent);
    if (what === "me" && m === "GET") return send(res, 200, { email: me.email, name: people.get(me.email), ...store.list() });
    if (what === "signout" && m === "POST") { await devices.remove(me); return send(res, 200, {}); }
    if (what === "devices") {
      if (m === "GET") return send(res, 200, { devices: devices.of(me.email).map(d => ({ id: d.id, device: d.device, created: d.created, seen: d.seen, here: d === me })).sort((x, y) => y.seen - x.seen) });
      if (m === "DELETE") { const d = devices.of(me.email).find(x => x.id === a); if (!d) throw new Refused(404, "nodevice"); await devices.remove(d); return send(res, 200, {}); }
    }
    if (what === "vaults") {
      if (m === "POST") return send(res, 200, await store.create((await json(req)).name));
      if (m === "DELETE") return send(res, 200, await store.remove(a));
    }
    if (what === "deleted") {
      if (m === "POST") return send(res, 200, await store.restore(a));
      if (m === "DELETE") { await store.destroy(a); return send(res, 200, {}); }
    }
    if (what === "tree" && m === "GET") return send(res, 200, store.tree(a, q.get("since")));
    if (what === "batch" && m === "POST") {
      // Many small records in one answer; the ones past the size limit are left out and asked for again.
      const { shas } = await json(req, 2 * 1024 ** 2), out = {};
      let n = 0;
      for (const s of Array.isArray(shas) ? shas.slice(0, 20_000) : []) {
        let f; try { f = store.blobPath(a, s); } catch { continue; }
        if (n && n + f.size > BATCH_MAX) continue;
        n += f.size;
        try { out[s] = (await readFile(f.path)).toString("base64"); } catch { /* replaced meanwhile */ }
      }
      return send(res, 200, { files: out });
    }
    if (what === "blob" && m === "GET") {
      const f = store.blobPath(a, b);
      await new Promise((done, rej) => {
        const s = createReadStream(f.path);
        s.on("open", () => { res.writeHead(200, { "content-type": "application/octet-stream", "content-length": f.size, "cache-control": "private, max-age=31536000, immutable", vary: "Authorization" }); s.pipe(res); });
        s.on("error", e => (res.headersSent ? (res.destroy(), done()) : rej(e.code === "ENOENT" ? new Refused(404, "nofile") : e))).on("close", done);
        res.on("close", () => { s.destroy(); done(); });
      });
      return;
    }
    if (what === "file") {
      const file = q.get("path");
      if (m === "PUT" && q.get("copy")) return send(res, 200, await store.copy(a, file, q.get("copy")));
      if (m === "PUT") {
        if (Number(req.headers["content-length"] ?? 0) > PIECE) throw new Refused(413, "size");
        return send(res, 200, await store.put(a, { path: file, size: Number(q.get("size") ?? NaN), sha: q.get("sha"), at: Number(q.get("at") ?? 0), upload: q.get("upload") ?? undefined, guard: q.has("since") ? { since: q.get("since"), like: q.get("like") ?? "" } : undefined }, req));
      }
      if (m === "DELETE") return send(res, 200, await store.delete(a, file));
    }
    throw new Refused(404, "nothing");
  }

  return async (req, res) => {
    const url = new URL(req.url, "http://x");
    try {
      if (url.pathname === "/healthz") { res.writeHead(200); res.end("ok"); return; }
      if (url.pathname === `${base}/connect`) return await connect(req, res, url);
      if (url.pathname.startsWith(`${base}/api/`)) {
        // Any copy of the app may ask: no cookie counts here, only the key the device was given.
        for (const [k, v] of Object.entries({ "access-control-allow-origin": "*", "cross-origin-resource-policy": "cross-origin", "x-content-type-options": "nosniff" })) res.setHeader(k, v);
        if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-methods": "GET, POST, PUT, DELETE", "access-control-allow-headers": "authorization, content-type", "access-control-max-age": "86400" }); res.end(); return; }
        return await api(req, res, url);
      }
      throw new Refused(404, "nothing");
    } catch (e) {
      if (!(e instanceof Refused)) log(`error: ${req.method} ${url.pathname.split("/").slice(0, 4).join("/")}: ${e.stack ?? e}`);
      if (res.headersSent) { res.destroy(); return; }
      const r = e instanceof Refused ? e : new Refused(500, "server");
      // The rest of a refused upload is not read.
      if (!req.complete) res.setHeader("connection", "close");
      send(res, r.status, { error: r.code, ...r.info });
      if (!req.complete) req.resume();
    }
  };
}

export const devicesFile = config => join(config.data, "state", "devices.json");
