// The cloud vault's files on disk. A vault is a plain folder (`vaults/<name>/…`), the same layout as a vault in a
// folder on a computer, so it can be copied, backed up or opened without this server.
//
// Every file is known by its SHA-256. Files with the same content share one place on the disk (hard links), and
// only the first counts against the limit: a vault keeps each version once in `objects/` and the latest again as
// the working copy.
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { copyFile, link, mkdir, readdir, readFile, rename, rm, rmdir, stat, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export class Refused extends Error {
  constructor(status, code, info = {}) { super(code); this.status = status; this.code = code; this.info = info; }
}

/** The vault's own small records may go this far past the limit, so a full vault can still be tidied. */
export const SLACK = 20 * 1024 ** 2;
const SMALL = 256 * 1024;
export const TRASH_DAYS = 30;
const UPLOAD_MS = 60 * 60e3;
const JOURNAL = 5000;

/** Splits a path into segments; refuses anything that could leave the vault's folder. */
export function segments(path) {
  const parts = String(path ?? "").split("/");
  if (!parts.length || parts.length > 24) throw new Refused(400, "path");
  for (const p of parts) if (!p || p === "." || p === ".." || /[\\\0-\x1f\x7f]/.test(p) || Buffer.byteLength(p) > 240) throw new Refused(400, "path");
  return parts;
}
export function vaultName(name) {
  const n = String(name ?? "").trim();
  if (!n || n.startsWith(".") || /[\\/:*?"<>|\0-\x1f\x7f]/.test(n) || Buffer.byteLength(n) > 120) throw new Refused(400, "name");
  return n;
}
const isSha = s => /^[0-9a-f]{64}$/.test(s ?? "");
const newId = () => randomBytes(12).toString("hex");
const hashFile = path => new Promise((res, rej) => {
  const h = createHash("sha256");
  createReadStream(path).on("data", d => h.update(d)).on("error", rej).on("end", () => res(h.digest("hex")));
});

export class Store {
  constructor(dir, limit, log = () => {}) {
    this.dir = dir; this.limit = limit; this.log = log;
    this.boot = randomBytes(4).toString("hex");
    /** name -> { files: Map(path -> {size, sha, mtime}), rev, journal, created } */
    this.vaults = new Map();
    /** id -> { name, at, files } (deleted vaults, kept TRASH_DAYS) */
    this.trash = new Map();
    /** sha -> { size, n } over all vaults and the trash */
    this.blobs = new Map();
    this.used = 0;
    this.reserved = 0;
    this.uploads = new Map();
    this.queue = Promise.resolve();
    this.saving = null;
    this.now = () => Date.now();
  }

  at(...p) { return join(this.dir, ...p); }

  /** Reads what is on the disk; hashes are taken from the last index while size and time still fit. */
  async open() {
    for (const d of ["vaults", "trash", "state"]) await mkdir(this.at(d), { recursive: true });
    await rm(this.at("tmp"), { recursive: true, force: true });
    await mkdir(this.at("tmp"));
    let index = {};
    try { index = JSON.parse(await readFile(this.at("state", "index.json"), "utf8")); } catch { /* made again */ }
    const scan = async root => {
      const files = new Map(), old = index[root] ?? {};
      const walk = async (rel) => {
        for (const e of await readdir(this.at(root, rel), { withFileTypes: true })) {
          const p = rel ? `${rel}/${e.name}` : e.name;
          if (e.isDirectory()) await walk(p);
          else if (e.isFile()) {
            const s = await stat(this.at(root, p)), was = old[p];
            const sha = was && was[0] === s.size && was[1] === s.mtimeMs ? was[2] : await hashFile(this.at(root, p));
            files.set(p, { size: s.size, sha, mtime: s.mtimeMs });
          }
        }
      };
      await walk("");
      return files;
    };
    for (const e of await readdir(this.at("vaults"), { withFileTypes: true })) if (e.isDirectory()) this.vaults.set(e.name, { files: await scan(join("vaults", e.name)), rev: 0, journal: [] });
    for (const e of await readdir(this.at("trash"), { withFileTypes: true })) {
      const m = e.isDirectory() && /^([0-9a-f]{24})~(\d+)~(.+)$/.exec(e.name);
      if (m) this.trash.set(m[1], { name: m[3], at: +m[2], folder: e.name, files: await scan(join("trash", e.name)) });
    }
    for (const x of [...this.vaults.values(), ...this.trash.values()]) for (const f of x.files.values()) this.count(f, 1);
    await this.emptyOld();
    await this.saveIndex();
    return this;
  }

  /** One change after another: a change never sees another half done. */
  serial(work) { const p = this.queue.then(work); this.queue = p.catch(() => {}); return p; }

  count(f, d) {
    let b = this.blobs.get(f.sha);
    if (!b) { b = { size: f.size, n: 0 }; this.blobs.set(f.sha, b); }
    if (!b.n && d > 0) this.used += b.size;
    b.n += d;
    if (b.n <= 0) { this.used -= b.size; this.blobs.delete(f.sha); }
  }

  async saveIndex() {
    const out = {};
    for (const [n, v] of this.vaults) out[join("vaults", n)] = Object.fromEntries([...v.files].map(([p, f]) => [p, [f.size, f.mtime, f.sha]]));
    for (const t of this.trash.values()) out[join("trash", t.folder)] = Object.fromEntries([...t.files].map(([p, f]) => [p, [f.size, f.mtime, f.sha]]));
    const tmp = this.at("state", "index.new");
    await writeFile(tmp, JSON.stringify(out));
    await rename(tmp, this.at("state", "index.json"));
  }
  saveSoon() { this.saving ??= setTimeout(() => { this.saving = null; this.serial(() => this.saveIndex()).catch(e => this.log(`index: ${e.message}`)); }, 5000); this.saving.unref?.(); }
  async close() { clearTimeout(this.saving); this.saving = null; await this.serial(() => this.saveIndex()); }

  // ---------- vaults ----------

  vault(name) { const v = this.vaults.get(name); if (!v) throw new Refused(404, "novault"); return v; }
  bytesOf(files) { const seen = new Set(); let n = 0; for (const f of files.values()) if (!seen.has(f.sha)) { seen.add(f.sha); n += f.size; } return n; }
  list() {
    const one = (name, x) => {
      let changed = 0;
      for (const f of x.files.values()) if (f.mtime > changed) changed = f.mtime;
      return { name, bytes: this.bytesOf(x.files), changed: Math.round(changed) };
    };
    return {
      used: this.used, limit: this.limit,
      vaults: [...this.vaults].map(([n, v]) => one(n, v)).sort((a, b) => a.name.localeCompare(b.name)),
      deleted: [...this.trash].map(([id, t]) => ({ id, at: t.at, until: t.at + TRASH_DAYS * 864e5, ...one(t.name, t) })).sort((a, b) => b.at - a.at),
    };
  }
  taken(name) { const n = name.toLowerCase(); return [...this.vaults.keys()].some(x => x.toLowerCase() === n); }
  create(name) {
    return this.serial(async () => {
      name = vaultName(name);
      if (this.taken(name)) throw new Refused(409, "taken");
      await mkdir(this.at("vaults", name));
      this.vaults.set(name, { files: new Map(), rev: 0, journal: [] });
      return { name };
    });
  }
  /** Deleted vaults stay TRASH_DAYS days, so a wrong click can be taken back. */
  remove(name) {
    return this.serial(async () => {
      const v = this.vault(name), id = newId(), at = Date.now(), folder = `${id}~${at}~${name}`;
      await rename(this.at("vaults", name), this.at("trash", folder));
      this.vaults.delete(name);
      this.trash.set(id, { name, at, folder, files: v.files });
      await this.saveIndex();
      return { id };
    });
  }
  restore(id) {
    return this.serial(async () => {
      const t = this.trash.get(id);
      if (!t) throw new Refused(404, "novault");
      let name = t.name;
      for (let k = 2; this.taken(name); k++) name = `${t.name} (${k})`;
      await rename(this.at("trash", t.folder), this.at("vaults", name));
      this.trash.delete(id);
      this.vaults.set(name, { files: t.files, rev: 0, journal: [] });
      await this.saveIndex();
      return { name };
    });
  }
  async drop(id) {
    const t = this.trash.get(id);
    if (!t) throw new Refused(404, "novault");
    await rm(this.at("trash", t.folder), { recursive: true, force: true });
    this.trash.delete(id);
    for (const f of t.files.values()) this.count(f, -1);
  }
  destroy(id) { return this.serial(async () => { await this.drop(id); await this.saveIndex(); }); }
  async emptyOld(now = Date.now()) { for (const [id, t] of this.trash) if (now - t.at > TRASH_DAYS * 864e5) { await this.drop(id); this.log(`emptied a deleted vault after ${TRASH_DAYS} days`); } }

  // ---------- files ----------

  revOf(v) { return `${this.boot}.${v.rev}`; }
  /** The vault's files: all of them, or only what changed since `since` (null = gone). */
  tree(name, since) {
    const v = this.vault(name), rev = this.revOf(v), row = f => [f.size, f.sha];
    const [boot, n] = String(since ?? "").split(".");
    if (boot === this.boot && +n <= v.rev && (v.rev === +n || v.journal[0]?.[0] <= +n + 1)) {
      const files = {};
      for (const [r, p] of v.journal) if (r > +n) { const f = v.files.get(p); files[p] = f ? row(f) : null; }
      return { rev, now: this.now(), part: true, files };
    }
    return { rev, now: this.now(), part: false, files: Object.fromEntries([...v.files].map(([p, f]) => [p, row(f)])) };
  }
  note(v, path) { v.rev++; v.journal.push([v.rev, path]); if (v.journal.length > JOURNAL) v.journal.splice(0, v.journal.length - JOURNAL); this.saveSoon(); }

  /** Where a content of this vault is on the disk. */
  blobPath(name, sha) {
    const v = this.vault(name);
    if (!isSha(sha)) throw new Refused(400, "sha");
    if (v.byRev !== v.rev) { v.byRev = v.rev; v.bySha = new Map(); for (const [p, f] of v.files) v.bySha.set(f.sha, p); }
    const p = v.bySha.get(sha);
    if (p === undefined) throw new Refused(404, "nofile");
    return { path: this.at("vaults", name, p), size: v.files.get(p).size };
  }

  /** Room for `size` more bytes at `path`? Small records of the vault itself have a little slack. */
  room(path, size, sha) {
    if (this.blobs.has(sha)) return;
    const own = path.startsWith(".mcadvault/") && !path.startsWith(".mcadvault/objects/") && size <= SMALL;
    if (this.used + this.reserved + size > this.limit + (own ? SLACK : 0)) throw new Refused(507, "full", { used: this.used, limit: this.limit, size });
  }

  /** Puts the finished temporary file (or a content the vault has already) at `path`. */
  async place(name, path, sha, size, tmp, guard) {
    const v = this.vault(name), segs = segments(path), to = this.at("vaults", name, ...segs);
    const was = v.files.get(path);
    if (was?.sha === sha) { if (tmp) await rm(tmp, { force: true }); return { rev: this.revOf(v), checked: !!guard }; }
    if (guard && this.changedSince(v, guard)) throw new Refused(409, "moved");
    if ([...segs.keys()].slice(1).some(i => v.files.has(segs.slice(0, i).join("/")))) throw new Refused(409, "path");
    let have = null;
    try { have = this.blobPath(name, sha).path; } catch { /* a content new to this vault */ }
    if (!have && !tmp) throw new Refused(404, "nofile");
    const next = this.at("tmp", newId());
    if (have) await link(have, next).catch(() => copyFile(have, next)); else await rename(tmp, next);
    try {
      await mkdir(dirname(to), { recursive: true });
      await rename(next, to);
    } catch (e) {
      await rm(next, { force: true });
      if (["ENOTDIR", "EEXIST", "EISDIR", "ENOTEMPTY"].includes(e.code)) throw new Refused(409, "path");
      throw e;
    }
    // rename() of a hard link onto another name of the same file does nothing and leaves the source.
    if (have) await rm(next, { force: true });
    if (have && tmp) await rm(tmp, { force: true });
    const f = { size, sha, mtime: (await stat(to)).mtimeMs };
    this.count(f, 1);
    if (was) this.count(was, -1);
    v.files.set(path, f);
    this.note(v, path);
    return { rev: this.revOf(v), checked: !!guard };
  }
  /** Did a path starting with `like` change since `since`? Yes, too, when that is too long ago to tell. */
  changedSince(v, { since, like }) {
    const [boot, n] = String(since).split(".");
    if (boot !== this.boot || !/^\d+$/.test(n ?? "") || +n > v.rev || (v.rev !== +n && !(v.journal[0]?.[0] <= +n + 1))) return true;
    return v.journal.some(([r, p]) => r > +n && p.startsWith(like));
  }

  /** The file at `path` becomes a content this vault has already (no upload); 404 when it does not have it. */
  copy(name, path, sha) {
    return this.serial(async () => { segments(path); const b = this.blobPath(name, sha); return this.place(name, path, sha, b.size, null); });
  }

  /**
   * Takes a file, whole or in pieces: `at` is where this piece starts, `size` and `sha` are of the whole file. The
   * first piece answers with an upload id for the next ones; the last one puts the file in place. `guard` {since,
   * like}: only while no path starting with `like` changed since the revision `since` (409 "moved"), so of two
   * people taking the same thing at once one gets it.
   */
  async put(name, { path, size, sha, at = 0, upload, guard }, body) {
    segments(path);
    this.vault(name);
    if (!Number.isSafeInteger(size) || size < 0 || !isSha(sha) || !Number.isSafeInteger(at) || at < 0) throw new Refused(400, "size");
    let u;
    if (upload) {
      u = this.uploads.get(upload);
      if (!u || u.busy || u.at !== at || u.size !== size || u.sha !== sha || u.path !== path || u.name !== name) throw new Refused(409, "upload");
    } else {
      if (at) throw new Refused(409, "upload");
      for (const [id, x] of this.uploads) if (Date.now() - x.seen > UPLOAD_MS) await this.abandon(id);
      this.room(path, size, sha);
      const id = newId();
      u = { id, name, path, size, sha, at: 0, hash: createHash("sha256"), tmp: this.at("tmp", id), seen: Date.now() };
      this.uploads.set(id, u);
      this.reserved += size;
    }
    u.busy = true;
    try {
      const out = createWriteStream(u.tmp, { flags: at ? "a" : "w" });
      await new Promise((res, rej) => {
        out.on("error", rej).on("finish", res);
        body.on("error", rej).on("aborted", () => rej(new Refused(400, "cut")));
        body.on("data", d => {
          u.at += d.length;
          if (u.at > size) { rej(new Refused(400, "size")); body.pause?.(); return; }
          u.hash.update(d);
          if (!out.write(d)) { body.pause(); out.once("drain", () => body.resume()); }
        }).on("end", () => out.end());
      }).finally(() => out.destroy());
      u.seen = Date.now();
      if (u.at < size) return { upload: u.id, at: u.at };
      if (u.hash.digest("hex") !== sha) throw new Refused(400, "sha");
      const r = await this.serial(() => this.place(name, path, sha, size, u.tmp, guard));
      this.forget(u);
      return r;
    } catch (e) {
      await this.abandon(u.id);
      if (e.code === "ENOSPC") throw new Refused(507, "disk");
      throw e;
    } finally { u.busy = false; }
  }
  forget(u) { if (this.uploads.delete(u.id)) this.reserved -= u.size; }
  async abandon(id) { const u = this.uploads.get(id); if (u) { this.forget(u); await rm(u.tmp, { force: true }); } }

  /** Removes a file, or a folder with everything in it. */
  delete(name, path) {
    return this.serial(async () => {
      const v = this.vault(name), segs = segments(path);
      const gone = v.files.has(path) ? [path] : [...v.files.keys()].filter(p => p.startsWith(`${path}/`));
      for (const p of gone) {
        await unlink(this.at("vaults", name, ...segments(p))).catch(e => { if (e.code !== "ENOENT") throw e; });
        this.count(v.files.get(p), -1);
        v.files.delete(p);
        this.note(v, p);
        for (let s = segments(p).slice(0, -1); s.length; s = s.slice(0, -1)) { try { await rmdir(this.at("vaults", name, ...s)); } catch { break; } }
      }
      return { rev: this.revOf(v), gone: gone.length, segs: segs.length };
    });
  }
}
