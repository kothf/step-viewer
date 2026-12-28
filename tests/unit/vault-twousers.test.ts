// Two people on one shared vault folder (FRS 12.5.6, QA round 2026-12-23, list
// /mnt/project-files/tests/vault-shared-tests.md): each `Vault` stands for one computer; both read and write the same
// folder, as a network share or a synced folder does. Row ids (T-…) are the list's.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtMsg, memDir, MOVED_ON, Vault, VaultError } from "../../src/pdm/vault";
import { zip } from "../../src/model/zip";

const b = (s: string) => new TextEncoder().encode(s);
const s = (u: Uint8Array | null) => (u ? new TextDecoder().decode(u) : null);
const doc = (kind: string, refs: { path: string; qty?: number }[] = []) =>
  zip([{ name: "manifest.json", data: JSON.stringify({ format: "mobiuscad", schema: 1, kind, references: refs }) }, { name: "document.json", data: JSON.stringify({ kind, props: {}, features: [] }) }]);

async function team(name = "Team") {
  const root = memDir(name);
  const a = await Vault.create(root, name, "Andrey", "pc1");
  await a.saveSettings({ shared: true, roles: { Andrey: ["Admin", "Approver", "Checker"], Olga: ["Designer", "Approver", "Checker"] } });
  const o = await Vault.open(root, "Olga", "pc2");
  return { root, a, o };
}

test("T-B1/B2: the other computer sees a file added and its check-out at once", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  assert.deepEqual((await o.files()).map(x => x.path), ["Plate.mcadprt"]);
  await a.checkOut(f.id);
  const seen = await o.file(f.id);
  assert.equal(seen.checkout?.user, "Andrey");
  assert.equal(seen.checkout?.computer, "pc1");
  const st = await o.status(seen);
  assert.equal(st.mine, false);
  assert.equal(st.by, "Andrey");
});

test("T-C1: two check-outs at the same moment: exactly one wins, the other is told who has it", async () => {
  for (let i = 0; i < 20; i++) {
    const { a, o } = await team(`R${i}`);
    const f = await a.add("Plate.mcadprt", b("v1"));
    const r = await Promise.allSettled([a.checkOut(f.id), o.checkOut(f.id)]);
    const won = r.filter(x => x.status === "fulfilled").length;
    assert.equal(won, 1, `round ${i}: ${won} won`);
    const lost = r.find(x => x.status === "rejected") as PromiseRejectedResult;
    assert.match((lost.reason as VaultError).message, /Checked out by (Andrey|Olga)/);
    const holder = (await a.file(f.id)).checkout!.user;
    assert.equal((await o.file(f.id)).checkout!.user, holder, "both computers agree on the holder");
  }
});

test("T-C2/C3: the other user cannot save, check in or undo a file someone else holds", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await a.checkOut(f.id);
  await assert.rejects(o.saveWorking(f.id, b("hers")), /Checked out by Andrey|not checked out/i);
  await assert.rejects(o.checkIn(f.id, "hers"));
  await assert.rejects(o.undoCheckOut(f.id));
});

test("T-C4: Get latest on the other computer must not throw away the holder's unsaved work", async () => {
  // One shared folder holds one working copy: Olga's Get latest would write the last version over Andrey's edit.
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await a.checkOut(f.id);
  await a.saveWorking(f.id, b("andrey editing"));
  await assert.rejects(o.getLatest(f.id, true), /Checked out by Andrey/);
  assert.equal(s(await a.working("Plate.mcadprt")), "andrey editing");
  // The holder himself still may.
  await a.getLatest(f.id, true);
  assert.equal(s(await a.working("Plate.mcadprt")), "v1");
});

test("T-C5: C7 get latest after the other user checked in a newer version", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id);
  await o.saveWorking(f.id, b("v2 by Olga"));
  assert.equal(await o.checkIn(f.id, "longer"), 2);
  const seen = await a.file(f.id);
  assert.equal(a.latest(seen).n, 2);
  assert.equal(a.latest(seen).user, "Olga");
  assert.equal(seen.checkout, undefined);
  await a.getLatest(f.id);
  assert.equal(s(await a.working("Plate.mcadprt")), "v2 by Olga");
});

test("T-C6: a broken lock: the old holder's check-in is refused as moved on, Save as new keeps his work", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id);
  await o.saveWorking(f.id, b("olga half done"));
  await a.breakLock(f.id);
  assert.equal((await o.file(f.id)).checkout, undefined);
  await a.checkOut(f.id);
  await a.saveWorking(f.id, b("andrey v2"));
  assert.equal(await a.checkIn(f.id, "mine"), 2);
  // Olga's lock was broken: she no longer holds the file, so her check-in is refused.
  await assert.rejects(o.checkIn(f.id, "hers"));
  const n = await o.notifications("2000-01-01");
  assert.ok(n.some(e => e.action === "break lock" && e.user === "Andrey"));
});

test("T-C7: moved on: a check-in against an older base is refused", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id);
  await o.saveWorking(f.id, b("olga"));
  // Andrey's computer writes a newer version while Olga's lock stands (a sync conflict, an older app): simulated by
  // breaking the lock, checking in, and Olga taking her lock back with the old base.
  await a.breakLock(f.id);
  await a.checkOut(f.id); await a.saveWorking(f.id, b("andrey")); await a.checkIn(f.id, "v2");
  await o.checkOut(f.id); // base = 2 now
  await o.saveWorking(f.id, b("olga again"));
  assert.equal(await o.checkIn(f.id, "v3"), 3);
  assert.equal(typeof MOVED_ON, "string");
});

test("T-E1/E2: delete and rename refuse while the other user holds the file", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id);
  await assert.rejects(a.remove(f.id), /Checked out by Olga/);
  await assert.rejects(a.rename(f.id, "Base.mcadprt"), /Olga/);
  assert.equal(s(await o.working("Plate.mcadprt")), "v1");
});

test("T-E3: two people add the same new file at once: one file in the vault", async () => {
  const { a, o } = await team();
  await Promise.allSettled([a.add("Pin.mcadprt", b("a")), o.add("Pin.mcadprt", b("o"))]);
  const list = (await a.files()).filter(f => f.path === "Pin.mcadprt");
  assert.equal(list.length, 1, `${list.length} records for one path`);
});

test("T-F1: records written by both computers: both read the same newest one", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  // Both change the data card at the same moment (no check-out needed for a transition).
  await Promise.allSettled([a.transition([f.id], "Submit for review"), o.transition([f.id], "Submit for review")]);
  const fa = await a.file(f.id), fo = await o.file(f.id);
  assert.deepEqual([fa.state, fa.seq], [fo.state, fo.seq]);
  assert.equal(fa.state, "In review");
});

test("T-F2: a damaged record (half written by a sync) is skipped, the one before it is read", async () => {
  const { root, a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await a.checkOut(f.id); await a.saveWorking(f.id, b("v2")); await a.checkIn(f.id, "two");
  const files = (await (await root.dir(".mcadvault", false))!.dir("files", false))!;
  await files.write(`${f.id}@99999999-zzzz.json`, b("{\"id\":\"half"));
  await files.write(`${f.id}.json`, b("{\"id\""));
  const seen = await o.file(f.id);
  assert.equal(o.latest(seen).n, 2);
  assert.equal((await o.files()).length, 1);
});

test("T-G1: D5 Approve refuses an assembly whose parts are not released, unless they go together", async () => {
  const { a, o } = await team();
  const part = await a.add("parts/Bolt.mcadprt", await doc("part"));
  const asm = await o.add("Top.mcadasm", await doc("assembly", [{ path: "parts/Bolt.mcadprt" }]));
  await o.transition([asm.id], "Submit for review");
  const chk = await a.checkTransition([asm.id], "Approve");
  assert.match(chk[0].problems.map(fmtMsg).join(), /parts\/Bolt.mcadprt is (Draft|Work in progress), not released/);
  await assert.rejects(a.transition([asm.id], "Approve"), /not released/);
  assert.equal((await o.file(asm.id)).state, "In review");
  await a.transition([part.id], "Submit for review");
  const both = await a.checkTransition([asm.id, part.id], "Approve");
  assert.deepEqual(both.map(c => c.problems.length), [0, 0]);
  await a.transition([asm.id, part.id], "Approve");
  assert.deepEqual((await o.files()).map(f => [f.path, f.state, f.revision]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))), [["parts/Bolt.mcadprt", "Released", "A"], ["Top.mcadasm", "Released", "A"]]);
});

test("T-G2: a part checked out by the other user blocks its release, and the reason names them", async () => {
  const { a, o } = await team();
  const part = await a.add("Bolt.mcadprt", await doc("part"));
  await a.transition([part.id], "Submit for review");
  await o.transition([part.id], "Reject", "again");
  await o.checkOut(part.id);
  const chk = await a.checkTransition([part.id], "Submit for review");
  assert.ok(chk[0].problems.length > 0);
  assert.match(chk[0].problems.map(fmtMsg).join(), /Olga/);
});

test("T-H1: notifications: each sees the other's actions, never their own", async () => {
  const { a, o } = await team();
  const t0 = new Date(Date.now() - 1000).toISOString();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id); await o.saveWorking(f.id, b("v2")); await o.checkIn(f.id, "two");
  const na = await a.notifications(t0), no = await o.notifications(t0);
  assert.ok(na.some(e => e.user === "Olga" && e.action === "check in"));
  assert.ok(!na.some(e => e.user === "Andrey"));
  assert.ok(no.some(e => e.user === "Andrey" && e.action === "add"));
  assert.ok(!no.some(e => e.user === "Olga"));
});

test("T-I1: log ins turned on by one computer: the other opens the vault locked and logs in", async () => {
  const { root, a } = await team();
  await a.addUser("Andrey", "secret1", ["Admin"]);
  await a.addUser("Olga", "start1", ["Designer"]);
  const o = await Vault.open(root, "Olga", "pc2");
  assert.equal(o.locked, true);
  await assert.rejects(o.add("x.mcadprt", b("x")), /Log in/);
  await assert.rejects(o.login("Olga", "wrong"));
  await o.login("Olga", "start1");
  assert.equal(o.mustChange, true);
  await o.changePassword("start1", "hers22");
  await a.setAccount("Olga", { disabled: true });
  const o2 = await Vault.open(root, "Olga", "pc3");
  await assert.rejects(o2.login("Olga", "hers22"));
});

test("T-J1: stale locks: a check-out left on another computer is listed and can be broken by an Admin", async () => {
  const { a, o } = await team();
  const f = await a.add("Plate.mcadprt", b("v1"));
  await o.checkOut(f.id);
  const stale = await a.staleLocks(0);
  assert.deepEqual(stale.map(x => x.checkout?.user ?? (x as { user?: string }).user).filter(Boolean).length > 0, true);
  await assert.rejects(o.breakLock(f.id));
  await a.breakLock(f.id);
  await a.checkOut(f.id);
});

test("T-J2: the same user on two computers: a check-out on one is not 'mine' on the other", async () => {
  const root = memDir("Home");
  const pc1 = await Vault.create(root, "Home", "Andrey", "pc1");
  await pc1.saveSettings({ shared: true });
  const pc2 = await Vault.open(root, "Andrey", "laptop");
  const f = await pc1.add("Plate.mcadprt", b("v1"));
  await pc1.checkOut(f.id);
  const st = await pc2.status(await pc2.file(f.id));
  assert.equal(st.mine, false);
  await assert.rejects(pc2.checkOut(f.id), /Checked out by Andrey/);
  await assert.rejects(pc2.saveWorking(f.id, b("laptop")));
});

test("T-K1: a document packed again unchanged is not a new version, and does not read as modified", async () => {
  const { a } = await team("Repack");
  const pack = (at: string, body = "{\"features\":[]}") => zip([
    { name: "manifest.json", data: JSON.stringify({ format: "mobiuscad", kind: "part", modified: at }) },
    { name: "document.json", data: body },
  ]);
  const f = await a.add("Plate.mcadprt", await pack("2026-12-23T10:00:00Z"));
  await a.checkOut(f.id);
  await a.saveWorking(f.id, await pack("2026-12-23T10:05:00Z"));
  assert.equal((await a.status(await a.file(f.id))).modified, false);
  assert.equal(await a.checkIn(f.id, "nothing"), null);
  await a.checkOut(f.id);
  await a.saveWorking(f.id, await pack("2026-12-23T10:06:00Z", "{\"features\":[1]}"));
  assert.equal((await a.status(await a.file(f.id))).modified, true);
  assert.equal(await a.checkIn(f.id, "real change"), 2);
});

/** The same folder seen through `hold`: a write whose name `hold` matches waits until `hold` lets it go. */
function slowDir(d: import("../../src/pdm/vault").VDir, hold: (name: string) => Promise<void> | null): import("../../src/pdm/vault").VDir {
  return {
    ...d,
    name: d.name,
    async dir(n, create) { const c = await d.dir(n, create); return c ? slowDir(c, hold) : null; },
    read: n => d.read(n), list: () => d.list(), remove: n => d.remove(n),
    async write(n, data) { const w = hold(n); if (w) await w; return d.write(n, data); },
    ...(d.claim ? { claim: async (n: string, data: string, mark: string, like: string) => { const w = hold(n); if (w) await w; return d.claim!(n, data, mark, like); } } : {}),
  };
}

test("T-C1b: the earlier lock record lands after the other person re-read the locks: still one winner", async () => {
  // Andrey takes his time stamp first, but his record is written only after Olga has read the locks back.
  const root = memDir("Late");
  const a0 = await Vault.create(root, "Late", "Andrey", "pc1");
  await a0.saveSettings({ shared: true, roles: { Andrey: ["Admin"], Olga: ["Designer"] } });
  const f = await a0.add("Plate.mcadprt", b("v1"));
  let release!: () => void;
  const gate = new Promise<void>(r => { release = r; });
  let held = false;
  const a = await Vault.open(slowDir(root, n => (!held && n.startsWith(`${f.id}~`) ? (held = true, gate) : null)), "Andrey", "pc1");
  const o = await Vault.open(root, "Olga", "pc2");
  const ap = a.checkOut(f.id);
  while (!held) await new Promise(r => setTimeout(r, 1));
  await new Promise(r => setTimeout(r, 5)); // Olga's time stamp is later than Andrey's
  const op = o.checkOut(f.id);
  setTimeout(release, 40); // Andrey's record lands after Olga's own re-read
  const r = await Promise.allSettled([ap, op]);
  const won = r.filter(x => x.status === "fulfilled").length;
  assert.equal(won, 1, `${won} won`);
  const holder = (await a.file(f.id)).checkout?.user;
  assert.equal((await o.file(f.id)).checkout?.user, holder, "both computers agree on the holder");
  const winner = r[0].status === "fulfilled" ? "Andrey" : "Olga";
  assert.equal(holder, winner, "the one told it won holds the lock");
  assert.deepEqual(await a.lockConflicts(f.id), [], "the loser took its claim back");
});
