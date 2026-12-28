import assert from "node:assert/strict";
import { createHash, createSign, generateKeyPairSync } from "node:crypto";
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { accessCheck } from "../access.mjs";
import { createApp, Devices, devicesFile, loadConfig } from "../app.mjs";
import { SLACK, Store } from "../store.mjs";

const TEAM = "https://team.cloudflareaccess.com", AUD = "a".repeat(64), MB = 1024 ** 2;
const good = generateKeyPairSync("rsa", { modulusLength: 2048 }), bad = generateKeyPairSync("rsa", { modulusLength: 2048 });
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const sha = d => createHash("sha256").update(d).digest("hex");
const token = (claims = {}, key = good.privateKey, head = {}) => {
  const t = Math.floor(Date.now() / 1000), h = b64({ alg: "RS256", kid: "k1", ...head }), p = b64({ iss: TEAM, aud: [AUD], email: "owner@example.com", iat: t, exp: t + 600, ...claims });
  return `${h}.${p}.${createSign("RSA-SHA256").update(`${h}.${p}`).sign(key).toString("base64url")}`;
};
let dir, server, url, store, devices, config, clock = 0;
const access = accessCheck({ team: TEAM, aud: AUD, fetchKeys: async () => ({ keys: [{ ...good.publicKey.export({ format: "jwk" }), kid: "k1" }] }) });

async function start(limit = 60 * MB) {
  config = { ...loadConfig({ ACCESS_TEAM: "team.cloudflareaccess.com", ACCESS_AUD: AUD, VAULT_USERS: "owner@example.com=Owner, second@example.com" }).config, data: dir, limit };
  store = await new Store(dir, limit).open();
  const now = () => Date.now() + clock;
  devices = await new Devices(devicesFile(config), now).open();
  server = createServer(createApp({ config, store, devices, access, now }));
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${server.address().port}/vault`;
}
const stop = async () => { server.closeAllConnections(); await new Promise(r => server.close(r)); await store.close(); await devices.save(); };
const call = async (key, method, path, body, raw) => {
  const r = await fetch(`${url}/api/${path}`, { method, headers: key ? { authorization: `Bearer ${key}` } : {}, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const put = (key, vault, path, data, more = "") => call(key, "PUT", `file/${vault}?path=${encodeURIComponent(path)}&size=${data.length}&sha=${sha(data)}${more}`, null, data);
async function signIn(email = "owner@example.com", answer = "allow") {
  const s = (await call(null, "POST", "signin", { device: "Test laptop" })).body;
  const html = await (await fetch(`${url}/connect?code=${s.code}`, { headers: { "cf-access-jwt-assertion": token({ email }) } })).text();
  const stamp = /name="stamp" value="([^"]+)"/.exec(html)[1];
  await fetch(`${url}/connect`, { method: "POST", headers: { "cf-access-jwt-assertion": token({ email }) }, body: new URLSearchParams({ code: s.code, stamp, answer }) });
  return call(null, "POST", "signin/answer", { secret: s.secret });
}

before(async () => { dir = await mkdtemp(join(tmpdir(), "mcv-")); await start(); });
after(async () => { await stop(); await rm(dir, { recursive: true, force: true }); });

test("settings: what is missing is named, and nothing starts without it", () => {
  assert.equal(loadConfig({}).problems.length, 3);
  assert.equal(loadConfig({ ACCESS_TEAM: "t.cloudflareaccess.com", ACCESS_AUD: AUD, VAULT_USERS: "a@b.c" }).config.limit, 5 * 1024 ** 3);
});

test("Access tokens: signature, team, application, times and e-mail are all checked", async () => {
  assert.equal(await access(token()), "owner@example.com");
  const t = Math.floor(Date.now() / 1000);
  for (const [why, x] of Object.entries({
    none: undefined, junk: "a.b.c", "other key": token({}, bad.privateKey), "other team": token({ iss: "https://evil.cloudflareaccess.com" }),
    "other application": token({ aud: ["b".repeat(64)] }), expired: token({ exp: t - 100 }), "no end": token({ exp: undefined }), "not yet": token({ nbf: t + 600 }), "service token": token({ email: undefined }),
    "no signature": token().replace(/\.[^.]*$/, "."), "alg none": token({}, good.privateKey, { alg: "none" }), "unknown key": token({}, good.privateKey, { kid: "k9" }),
  })) assert.equal(await access(x), null, why);
});

test("signing in: a key comes only after the signed-in person allows that code", async () => {
  const s = (await call(null, "POST", "signin", { device: "Laptop <b>" })).body;
  assert.match(s.code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.equal((await call(null, "POST", "signin/answer", { secret: s.secret })).status, 202);
  assert.equal((await fetch(`${url}/connect?code=${s.code}`)).status, 403, "without Cloudflare's token");
  assert.equal((await fetch(`${url}/connect?code=${s.code}`, { headers: { "cf-access-jwt-assertion": token({ email: "stranger@example.com" }) } })).status, 403, "someone not on the list");
  const html = await (await fetch(`${url}/connect?code=${s.code}`, { headers: { "cf-access-jwt-assertion": token() } })).text();
  assert.ok(html.includes("Laptop &lt;b&gt;") && html.includes(s.code));
  const forged = await fetch(`${url}/connect`, { method: "POST", headers: { "cf-access-jwt-assertion": token() }, body: new URLSearchParams({ code: s.code, stamp: "x".repeat(43), answer: "allow" }) });
  assert.equal(forged.status, 400, "a form from another site");
  assert.equal((await call(null, "POST", "signin/answer", { secret: s.secret })).status, 202);
  assert.equal((await signIn("owner@example.com", "cancel")).status, 403);
  const ok = await signIn();
  assert.equal(ok.status, 200);
  const me = (await call(ok.body.key, "GET", "me")).body;
  assert.deepEqual([me.name, me.limit], ["Owner", 60 * MB]);
  assert.ok(!(await readFile(devicesFile(config), "utf8")).includes(ok.body.key), "the key itself is not stored");
});

test("codes end after 10 minutes, devices after 60 days without use, and sign out ends a key", async () => {
  const s = (await call(null, "POST", "signin", { device: "x" })).body;
  clock = 11 * 60e3;
  assert.equal((await call(null, "POST", "signin/answer", { secret: s.secret })).status, 410);
  const { key } = (await signIn()).body;
  clock += 59 * 864e5; assert.equal((await call(key, "GET", "me")).status, 200);
  clock += 61 * 864e5; assert.equal((await call(key, "GET", "me")).status, 401);
  clock = 0;
  const two = (await signIn()).body.key;
  await call(two, "POST", "signout");
  assert.equal((await call(two, "GET", "me")).status, 401);
});

test("without a key nothing can be read or written, and one person cannot sign out another's device", async () => {
  for (const [m, p] of [["GET", "me"], ["GET", "tree/x"], ["POST", "vaults"], ["PUT", "file/x?path=a"], ["DELETE", "vaults/x"], ["GET", `blob/x/${AUD}`]]) assert.equal((await call(null, m, p)).status, 401, p);
  const a = (await signIn()).body.key, b = (await signIn("second@example.com")).body.key;
  const id = (await call(a, "GET", "devices")).body.devices.find(d => d.here).id;
  assert.equal((await call(b, "DELETE", `devices/${id}`)).status, 404);
  config.people.delete("second@example.com");
  assert.equal((await call(b, "GET", "me")).status, 401, "taken off the list = out at once");
  config.people.set("second@example.com", "second");
});

test("files: write, list, changes since, read, copy, delete; the same content counts once", async () => {
  const { key } = (await signIn()).body, base = store.used;
  assert.equal((await call(key, "POST", "vaults", { name: "Gearbox" })).status, 200);
  assert.equal((await call(key, "POST", "vaults", { name: "gearbox" })).status, 409);
  const d = Buffer.alloc(3 * MB, 7), h = sha(d);
  const r1 = (await put(key, "Gearbox", `.mcadvault/objects/${h}`, d)).body.rev;
  assert.equal((await call(key, "PUT", `file/Gearbox?path=${encodeURIComponent("parts/Вал 1.mcadprt")}&copy=${h}`)).status, 200);
  assert.equal(store.used - base, 3 * MB, "object and working copy share one place");
  assert.equal((await stat(join(dir, "vaults/Gearbox/parts/Вал 1.mcadprt"))).nlink, 2);
  const t = (await call(key, "GET", `tree/Gearbox?since=${r1}`)).body;
  assert.deepEqual([t.part, Object.keys(t.files)], [true, ["parts/Вал 1.mcadprt"]]);
  assert.equal(Object.keys((await call(key, "GET", "tree/Gearbox?since=old.1")).body.files).length, 2);
  const blob = await fetch(`${url}/api/blob/Gearbox/${h}`, { headers: { authorization: `Bearer ${key}` } });
  assert.equal(sha(Buffer.from(await blob.arrayBuffer())), h);
  assert.match(blob.headers.get("cache-control"), /^private/);
  // Overwriting the working copy leaves the stored version alone.
  await put(key, "Gearbox", "parts/Вал 1.mcadprt", Buffer.from("new"));
  assert.equal(sha(await readFile(join(dir, `vaults/Gearbox/.mcadvault/objects/${h}`))), h);
  const b = (await call(key, "POST", "batch/Gearbox", { shas: [sha(Buffer.from("new")), AUD] })).body.files;
  assert.deepEqual(Object.values(b).map(x => Buffer.from(x, "base64").toString()), ["new"]);
  await call(key, "DELETE", `file/Gearbox?path=${encodeURIComponent("parts")}`);
  assert.deepEqual(await readdir(join(dir, "vaults/Gearbox")), [".mcadvault"], "empty folders go");
});

test("paths cannot leave the vault", async () => {
  const { key } = (await signIn()).body;
  for (const p of ["../x", "a/../../x", "/etc/x", "a//b", "a\\b", "", ".", "a/\0"]) assert.equal((await put(key, "Gearbox", p, Buffer.from("x"))).status, 400, p);
  for (const n of ["..", "../a", ".hidden", "a/b", ""]) assert.equal((await call(key, "POST", "vaults", { name: n })).status, 400, n);
  assert.equal((await put(key, "Gearbox", "a/b", Buffer.from("x"))).status, 200);
  assert.equal((await put(key, "Gearbox", "a/b/c", Buffer.from("x"))).status, 409);
  assert.equal((await put(key, "Gearbox", "a", Buffer.from("x"))).status, 409);
});

test("big files come in pieces; a wrong hash, a gap or a cut leaves nothing behind", async () => {
  const { key } = (await signIn()).body, d = Buffer.alloc(5 * MB, 1); d.writeUInt32LE(99, 4 * MB);
  const q = `file/Gearbox?path=big.step&size=${d.length}&sha=${sha(d)}`;
  const a = (await call(key, "PUT", q, null, d.subarray(0, 2 * MB))).body;
  assert.equal(a.at, 2 * MB);
  assert.equal((await call(key, "PUT", `${q}&upload=${a.upload}&at=${3 * MB}`, null, d.subarray(3 * MB))).status, 409);
  assert.equal((await call(key, "PUT", `${q}&upload=${a.upload}&at=${2 * MB}`, null, d.subarray(2 * MB))).status, 200);
  assert.equal(sha(await readFile(join(dir, "vaults/Gearbox/big.step"))), sha(d));
  assert.equal((await call(key, "PUT", `file/Gearbox?path=bad&size=3&sha=${sha("xyz")}`, null, "abc")).status, 400);
  assert.deepEqual([store.reserved, (await readdir(join(dir, "tmp"))).length, store.vaults.get("Gearbox").files.has("bad")], [0, 0, false]);
});

test("a full vault refuses files, says how full it is, and can still be tidied", async () => {
  const { key } = (await signIn()).body;
  const left = config.limit - store.used, r = await call(key, "PUT", `file/Gearbox?path=more&size=${left + 1}&sha=${AUD}`, null, "the first piece");
  assert.equal(r.status, 507);
  assert.deepEqual([r.body.error, r.body.limit], ["full", config.limit]);
  store.reserved = left; // as if the rest were on its way
  assert.equal((await put(key, "Gearbox", "x", Buffer.from("no room"))).status, 507);
  assert.equal((await put(key, "Gearbox", ".mcadvault/log/1.json", Buffer.from("a record"))).status, 200);
  assert.equal((await put(key, "Gearbox", "copy", await readFile(join(dir, "vaults/Gearbox/big.step")))).status, 200, "a content it has already takes no room");
  store.reserved = left + SLACK;
  assert.equal((await put(key, "Gearbox", ".mcadvault/log/2.json", Buffer.from("no slack left"))).status, 507);
  store.reserved = 0;
});

test("a guarded write goes in only while nothing under its prefix changed: of ten at once one is taken", async () => {
  const { key } = (await signIn()).body, d = n => Buffer.from(`record ${n}`), like = p => encodeURIComponent(p);
  await call(key, "POST", "vaults", { name: "Guard" });
  const rev = async () => (await call(key, "GET", "tree/Guard")).body.rev;
  await put(key, "Guard", "locks/a~0", d("0"));
  const since = await rev();
  const all = await Promise.all(Array.from({ length: 10 }, (_, i) => put(key, "Guard", `locks/a~${i + 1}`, d(i + 1), `&since=${since}&like=${like("locks/a~")}`)));
  assert.deepEqual(all.map(r => r.status).sort(), [200, ...Array(9).fill(409)]);
  assert.deepEqual(all.filter(r => r.status === 409).map(r => r.body.error), Array(9).fill("moved"));
  const won = all.findIndex(r => r.status === 200) + 1;
  assert.equal(all[won - 1].body.checked, true);
  assert.deepEqual(Object.keys((await call(key, "GET", "tree/Guard")).body.files).sort(), ["locks/a~0", `locks/a~${won}`].sort());
  // Sent again because the answer got lost: it is in already, so that is fine. Another file's records do not count.
  assert.equal((await put(key, "Guard", `locks/a~${won}`, d(won), `&since=${since}&like=${like("locks/a~")}`)).status, 200);
  assert.equal((await put(key, "Guard", "locks/b~1", d("b"), `&since=${since}&like=${like("locks/b~")}`)).status, 200);
  // A removed file is a change too, and a revision the server cannot place is refused.
  const now = await rev();
  await call(key, "DELETE", `file/Guard?path=locks/a~0`);
  assert.equal((await put(key, "Guard", "locks/a~x", d("x"), `&since=${now}&like=${like("locks/a~")}`)).status, 409);
  for (const bad of ["", "zz.1", `${now.split(".")[0]}.999`, `${now.split(".")[0]}.`]) assert.equal((await put(key, "Guard", "locks/c~1", d("c"), `&since=${bad}&like=locks`)).status, 409, bad);
  assert.equal((await put(key, "Guard", "locks/a~x", d("x"), `&since=${await rev()}&like=${like("locks/a~")}`)).status, 200);
  await call(key, "DELETE", `deleted/${(await call(key, "DELETE", "vaults/Guard")).body.id}`);
});

test("ten writers at once: all in, and the count stays right", async () => {
  const { key } = (await signIn()).body, was = store.used;
  await Promise.all(Array.from({ length: 10 }, (_x, i) => put(key, "Gearbox", `.mcadvault/locks/${i}.json`, Buffer.from(`lock ${i}`))));
  await Promise.all(Array.from({ length: 10 }, (_x, i) => put(key, "Gearbox", "same.txt", Buffer.from(`text number ${i}`))));
  assert.equal(store.used - was, 60 + 13);
});

test("a deleted vault can be put back, and goes for good on request or after 30 days", async () => {
  const { key } = (await signIn()).body;
  const { id } = (await call(key, "DELETE", "vaults/Gearbox")).body;
  let me = (await call(key, "GET", "me")).body;
  assert.deepEqual([me.vaults.length, me.deleted[0].name], [0, "Gearbox"]);
  await call(key, "POST", "vaults", { name: "Gearbox" });
  assert.equal((await call(key, "POST", `deleted/${id}`)).body.name, "Gearbox (2)");
  const again = (await call(key, "DELETE", "vaults/Gearbox%20(2)")).body.id;
  await store.emptyOld(Date.now() + 29 * 864e5); assert.ok(store.trash.has(again));
  await call(key, "DELETE", `deleted/${again}`);
  assert.equal(store.used, 0);
});

test("after a restart: same files, same count, devices still signed in", async () => {
  const { key } = (await signIn()).body;
  await put(key, "Gearbox", "a.txt", Buffer.from("hello"));
  const was = [store.used, (await call(key, "GET", "tree/Gearbox")).body.files];
  await stop(); await start();
  assert.deepEqual([store.used, (await call(key, "GET", "tree/Gearbox")).body.files], was);
});

test("other origins may ask, but no cookie is ever used", async () => {
  const r = await fetch(`${url}/api/me`, { method: "OPTIONS" });
  assert.deepEqual([r.status, r.headers.get("access-control-allow-origin"), r.headers.get("access-control-allow-credentials")], [204, "*", null]);
  assert.equal((await fetch(`${url}/api/me`, { headers: { cookie: `CF_Authorization=${token()}` } })).status, 401);
});

test("a closed-off vault reads Cloudflare's keys from a file somebody else keeps fresh", async () => {
  const file = join(dir, "certs.json"), jwk = (k, kid) => ({ ...k.publicKey.export({ format: "jwk" }), kid });
  let t = Date.now();
  const check = accessCheck({ team: TEAM, aud: AUD, keysFile: file, now: () => t });
  assert.equal(await check(token()), null, "no file yet");
  await writeFile(file, JSON.stringify({ keys: [jwk(good, "k1")] }));
  t += 31e3;
  assert.equal(await check(token()), "owner@example.com");
  assert.equal(await check(token({}, bad.privateKey)), null);
  // Cloudflare changed its key: found within half a minute, without a restart
  await writeFile(file, JSON.stringify({ keys: [jwk(bad, "k2")] }));
  t += 31e3;
  assert.equal(await check(token({}, bad.privateKey, { kid: "k2" })), "owner@example.com");
});
