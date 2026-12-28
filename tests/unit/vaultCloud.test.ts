// The cloud vault from the app's side (src/pdm/cloud.ts) against a real server (server/vault): what goes over the
// wire, two devices of one person, two people, a full vault, a lost connection, copying a vault up.
import test from "node:test";
import assert from "node:assert/strict";
import { cloudServer } from "./cloudRig";
import { CLOUD_COMPUTER, cloudSize, cloudUrl, CloudError, copyToCloud, deviceName, type Cloud } from "../../src/pdm/cloud";
import { memDir, Vault } from "../../src/pdm/vault";

const b = (s: string) => new TextEncoder().encode(s), text = (d: Uint8Array | null) => new TextDecoder().decode(d ?? new Uint8Array());
const big = (n: number, k: number) => { const d = new Uint8Array(n); for (let i = 0; i < n; i += 997) d[i] = (i * k) & 255; d[0] = k; return d; };
const kind = (k: string) => (e: unknown) => e instanceof CloudError && e.kind === k;
const open = (c: Cloud, name: string, who: string) => Vault.open(c.dir(name), who, CLOUD_COMPUTER);
/** Counts the requests a piece of work makes. */
async function requests(work: () => Promise<unknown>) {
  const f = globalThis.fetch, seen: string[] = []; let sent = 0;
  globalThis.fetch = ((u: string, o?: RequestInit) => { seen.push(`${o?.method ?? "GET"} ${String(u).split("/api/")[1].split("/")[0]}`); if (o?.body instanceof Uint8Array) sent += o.body.length; return f(u, o); }) as typeof fetch;
  try { await work(); } finally { globalThis.fetch = f; }
  return { seen, sent };
}

test("addresses: what people type becomes the server's address", () => {
  for (const [a, x] of [["example.com", "https://example.com/vault"], [" https://example.com/ ", "https://example.com/vault"], ["example.com/files/vault/", "https://example.com/files/vault"], ["https://example.com/vault/connect?code=1", "https://example.com/vault"], ["http://localhost:8080", "http://localhost:8080/vault"], ["http://example.com", null], ["example", null], ["", null], ["a b.com", null], ["ftp://example.com", null], ["me:pw@example.com", null]] as const) assert.equal(cloudUrl(a), x, a);
});
test("sizes and device names read well", () => {
  assert.deepEqual([0, 10, 3e6, 5 * 1024 ** 3, 1.234 * 1024 ** 3].map(cloudSize), ["0 KB", "1 KB", "2.9 MB", "5 GB", "1.23 GB"]);
  assert.equal(deviceName("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36", false), "Chrome, Linux");
  assert.equal(deviceName("Mozilla/5.0 (iPhone; CPU iPhone OS 18) AppleWebKit Safari/604", false), "Safari, iOS");
});

test("opening a vault of 60 files takes a handful of requests and downloads no file", async () => {
  const s = await cloudServer(), c = await s.device();
  await c.create("Shop");
  const v = await Vault.create(c.dir("Shop"), "Shop", "Andrey", CLOUD_COMPUTER, true);
  for (let i = 0; i < 60; i++) await v.add(`parts/p${i}.txt`, big(50_000, i + 1));
  const fresh = await s.device();
  const r = await requests(async () => {
    const o = await open(fresh, "Shop", "Andrey"), files = await o.files();
    assert.equal(files.length, 60);
    for (const f of files) assert.deepEqual([(await o.status(f)).modified, (await o.status(f)).missing], [false, false]);
    await o.notifications("");
  });
  assert.ok(!r.seen.includes("GET blob"), r.seen.join());
  assert.ok(r.seen.length <= 25, `${r.seen.length}: ${r.seen.join()}`);
});

test("a check-in sends the file once, though it is kept twice", async () => {
  const s = await cloudServer(), c = await s.device();
  await c.create("V");
  const v = await Vault.create(c.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), d = big(6_000_000, 3);
  const r = await requests(() => v.add("a.step", d));
  assert.ok(r.sent < d.length + 20_000, `${r.sent}`);
  assert.ok(s.store.used < d.length + 20_000, `${s.store.used}`);
  assert.deepEqual(await (await open(await s.device(), "V", "Andrey")).working("a.step"), d);
});

test("one person on two devices: the check-out goes along; another person sees the lock", async () => {
  const s = await cloudServer(), pc = await s.device(), laptop = await s.device(), other = await s.device("b@example.com");
  await pc.create("V");
  const a = await Vault.create(pc.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), f = await a.add("x.txt", b("one"));
  await a.checkOut(f.id);
  await a.saveWorking(f.id, b("two"));
  const l = await open(laptop, "V", "Andrey");
  assert.equal(text(await l.working("x.txt")), "two");
  const st = await l.status(await l.file(f.id));
  assert.deepEqual([st.mine, st.modified], [true, true]);
  const o = await open(other, "V", "Boris");
  await assert.rejects(o.checkOut(f.id), /Checked out by Andrey/);
  assert.equal(await l.checkIn(f.id, "from the laptop"), 2);
  await new Promise(r => setTimeout(r, 150));
  assert.equal((await o.checkOut(f.id)).checkout?.user, "Boris");
  assert.equal((await a.file(f.id)).versions.length, 2);
});

test("a computer whose clock is 10 minutes slow: its check-in still comes after the check-out", async () => {
  const s = await cloudServer(), pc = await s.device(), slow = await s.device();
  await pc.create("V");
  const a = await Vault.create(pc.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), f = await a.add("x.txt", b("one")), real = Date.now;
  await a.checkOut(f.id);
  const l = await open(slow, "V", "Andrey");
  await l.files();
  s.store.now = () => real();
  Date.now = () => real() - 600e3;
  try { await slow.refresh(); await new Promise(r => setTimeout(r, 120)); await l.saveWorking(f.id, b("two")); assert.equal(await l.checkIn(f.id, "2"), 2); } finally { Date.now = real; }
  await new Promise(r => setTimeout(r, 120));
  assert.equal((await a.file(f.id)).checkout, undefined);
});

test("two people check out at the same moment, 10 times: one gets it each time", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com");
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris");
  for (let i = 0; i < 10; i++) {
    const f = await a.add(`f${i}.txt`, b(`${i}`));
    const got = (await Promise.allSettled([a.checkOut(f.id), o.checkOut(f.id)])).filter(r => r.status === "fulfilled").length;
    assert.equal(got, 1, `round ${i}`);
  }
});

/** Holds back the first request of `who`'s next record in `folder` by `ms`: a slow connection. */
function slowRecord(folder: string, ms: number) {
  const real = globalThis.fetch; let held = false;
  globalThis.fetch = (async (u: string, o?: RequestInit) => {
    if (!held && o?.method === "PUT" && decodeURIComponent(String(u)).includes(`path=.mcadvault/${folder}/`)) { held = true; await new Promise(r => setTimeout(r, ms)); }
    return real(u, o);
  }) as typeof fetch;
  return () => { globalThis.fetch = real; };
}

test("two check-outs in the same millisecond: one gets it, and both sides name the same person", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com"), real = Date.now;
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris");
  for (let i = 0; i < 6; i++) {
    const f = await a.add(`f${i}.txt`, b(`${i}`)), t = real() + 5;
    s.store.now = () => t; Date.now = () => t;
    let r; try { r = await Promise.allSettled([a.checkOut(f.id), o.checkOut(f.id)]); } finally { s.store.now = () => real(); Date.now = real; }
    assert.equal(r.filter(k => k.status === "fulfilled").length, 1, `round ${i}`);
    await new Promise(k => setTimeout(k, 120));
    const who = (await a.file(f.id)).checkout!.user;
    assert.equal(who, r[0].status === "fulfilled" ? "Andrey" : "Boris");
    assert.equal((await o.file(f.id)).checkout!.user, who);
  }
});

test("a server from before 1.1057 that cannot check a claim: the check-out still works, one at a time", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com"), put = s.store.put.bind(s.store);
  s.store.put = async (n: string, q: Record<string, unknown>, body: unknown) => { const { checked, ...r } = await put(n, { ...q, guard: undefined }, body); void checked; return r; };
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris");
  for (let i = 0; i < 3; i++) {
    const f = await a.add(`f${i}.txt`, b(`${i}`)), r = await Promise.allSettled([a.checkOut(f.id), o.checkOut(f.id)]);
    assert.equal(r.filter(k => k.status === "fulfilled").length, 1, `round ${i}`);
  }
});

test("a check-out over a slow connection, started first, lands after another one is done: only one has the file", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com");
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris"), f = await a.add("f.txt", b("1"));
  const back = slowRecord("locks", 900);
  try {
    const first = a.checkOut(f.id).then(() => "got it", e => String(e.message));
    await new Promise(r => setTimeout(r, 60));
    assert.equal((await o.checkOut(f.id)).checkout?.user, "Boris");
    assert.equal(await first, "Checked out by Boris.");
  } finally { back(); }
  await new Promise(r => setTimeout(r, 120));
  for (const v of [a, o]) { assert.equal((await v.file(f.id)).checkout?.user, "Boris"); assert.deepEqual(await v.lockConflicts(f.id), []); }
});

test("two people add the same path, the first one over a slow connection: one file in the vault", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com");
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris");
  const back = slowRecord("files", 900);
  try {
    const first = a.add("same.txt", b("a")).then(() => "added", e => String(e.message));
    await new Promise(r => setTimeout(r, 60));
    await o.add("same.txt", b("b"));
    assert.match(await first, /already in the vault/);
  } finally { back(); }
  await new Promise(r => setTimeout(r, 120));
  for (const v of [a, o]) assert.equal((await v.files()).length, 1);
  assert.equal(text(await a.working("same.txt")), "b");
});

test("two people take part numbers at the same time: no number twice", async () => {
  const s = await cloudServer(), x = await s.device(), y = await s.device("b@example.com");
  await x.create("V");
  const a = await Vault.create(x.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), o = await open(y, "V", "Boris");
  const got: string[] = [];
  for (let i = 0; i < 5; i++) got.push(...await Promise.all([a.issueNumber(), o.issueNumber()]));
  assert.equal(new Set(got).size, 10, got.join());
});

test("a full cloud: the file is refused with the sizes, nothing else changes, and purging makes room", async () => {
  const s = await cloudServer(10_000_000), c = await s.device();
  await c.refresh(); await c.create("V");
  const v = await Vault.create(c.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), f = await v.add("a.txt", big(4_000_000, 1));
  await v.checkOut(f.id); await v.saveWorking(f.id, big(4_000_000, 2)); await v.checkIn(f.id, "2", true);
  await assert.rejects(v.saveWorking(f.id, big(4_000_000, 3)), (e: Error) => kind("full")(e) && /7\.\d MB of 9\.5 MB/.test(e.message));
  assert.equal((await v.working("a.txt"))![0], 2);
  assert.ok(await v.purge(1) >= 4_000_000);
  await v.saveWorking(f.id, big(4_000_000, 3));
  assert.equal(await v.checkIn(f.id, "3"), 3);
});

test("no connection: a clear refusal, nothing half done, and it works again after", async () => {
  const s = await cloudServer(), c = await s.device();
  await c.create("V");
  const v = await Vault.create(c.dir("V"), "V", "Andrey", CLOUD_COMPUTER, true), f = await v.add("a.txt", b("one"));
  await v.checkOut(f.id);
  const real = globalThis.fetch;
  globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch;
  try { await assert.rejects(v.saveWorking(f.id, b("two")), kind("offline")); assert.equal(c.state, "offline"); } finally { globalThis.fetch = real; }
  assert.equal(text(await v.working("a.txt")), "one");
  await v.saveWorking(f.id, b("two"));
  assert.equal(c.state, "ok");
  // A connection that breaks in the middle of a big file: sent again from the start, whole.
  let n = 0; const d = big(10_000_000, 9);
  globalThis.fetch = ((u: string, o?: RequestInit) => (o?.method === "PUT" && String(u).includes("upload=") && !n++ ? Promise.reject(new TypeError("cut")) : real(u, o))) as typeof fetch;
  try { await v.saveWorking(f.id, d); } finally { globalThis.fetch = real; }
  assert.equal(n > 0, true);
  assert.deepEqual(await (await open(await s.device(), "V", "Andrey")).working("a.txt"), d);
});

test("signed out from another device: the next request says so", async () => {
  const s = await cloudServer(), a = await s.device(), z = await s.device();
  await a.create("V");
  const list = await a.devices();
  assert.equal(list.length, 2);
  await a.dropDevice(list.find(x => !x.here)!.id);
  await assert.rejects(z.refresh(), kind("signedout"));
  assert.equal(z.state, "signedout");
});

test("a vault copied up keeps versions, history, check-out and rights; stopping leaves no vault", async () => {
  const s = await cloudServer(), c = await s.device();
  const v = await Vault.create(memDir("Old"), "Old", "me", "pc7"), f = await v.add("sub/a.txt", b("1")), g = await v.add("b.txt", b("B"));
  for (const x of ["2", "3"]) { await v.checkOut(f.id); await v.saveWorking(f.id, b(x)); await v.checkIn(f.id, x); }
  await v.checkOut(g.id); await v.saveWorking(g.id, b("B, not checked in"));
  const entries = await v.exportEntries(false);
  await c.create("Old");
  await copyToCloud(c.dir("Old"), entries, { user: v.user, computer: v.computer }, "Andrey", () => {});
  const o = await open(await s.device(), "Old", "Andrey");
  const files = await o.files();
  assert.deepEqual(files.map(x => [x.path, x.versions.length]), [["b.txt", 1], ["sub/a.txt", 3]]);
  assert.equal(text(await o.versionBytes(f.id, 2)), "2");
  assert.equal((await o.status(files[0])).mine, true);
  assert.equal(await o.checkIn(g.id, "finished in the cloud"), 2);
  assert.ok(o.has("Admin"));
  assert.ok((await o.auditTrail()).length >= 9);
  assert.deepEqual([(await o.verify()).missing, (await o.verify()).corrupt], [[], []]);
  await c.create("Cut");
  await assert.rejects(copyToCloud(c.dir("Cut"), entries, v, "Andrey", i => { if (i === 3) throw new Error("stop"); }), /stop/);
  await assert.rejects(open(c, "Cut", "Andrey"), /not a vault/);
});
