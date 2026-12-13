// Macros reading and changing the vault (FRS-scripting SC12c, AT-SC12c-1..5).
import { test } from "node:test";
import assert from "node:assert/strict";
import { memDir, Vault } from "../../src/pdm/vault";
import { zip } from "../../src/model/zip";
import { vaultIntro, vaultQuery, type VaultFileInfo, type VaultTree, type VaultVersion } from "../../src/script/vaultApi";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";

const doc = (kind: string, refs: { path: string; qty?: number }[] = [], props: Record<string, unknown> = {}) =>
  zip([{ name: "manifest.json", data: JSON.stringify({ format: "mobiuscad", schema: 1, kind, references: refs }) }, { name: "document.json", data: JSON.stringify({ kind, props, features: [] }) }]);

async function shop() {
  const v = await Vault.create(memDir("Projects"), "Shop", "Andrey", "pc1");
  const plate = await v.add("parts/Plate.mcadprt", await doc("part", [], { description: "Base plate" }));
  const pin = await v.add("parts/Pin.mcadprt", await doc("part"));
  const box = await v.add("asm/Box.mcadasm", await doc("assembly", [{ path: "../parts/Plate.mcadprt" }, { path: "../parts/Pin.mcadprt", qty: 2 }]));
  return { v, plate, pin, box };
}

const hostOf = (v: Vault): ScriptHost => ({
  async build() { throw new Error("no builds here"); },
  vault: r => vaultQuery(v, r),
});

/** Runs a macro against the vault, its return value or its error. */
async function run(v: Vault, code: string, intro = vaultIntro(v, null, null)) {
  const r = await runMacro(code, null, hostOf(v), () => {}, "dev", undefined, undefined, undefined, undefined, undefined, intro);
  return r;
}

test("AT-SC12c-1 search by text, by key, and an unknown key refused", async () => {
  const { v } = await shop();
  const a = await vaultQuery(v, { op: "search", q: { text: "plate" } }) as VaultFileInfo[];
  assert.deepEqual(a.map(f => f.path), ["parts/Plate.mcadprt"]);
  const b = await vaultQuery(v, { op: "search", q: { kind: "assembly" } }) as VaultFileInfo[];
  assert.deepEqual(b.map(f => f.path), ["asm/Box.mcadasm"]);
  const r = await run(v, `return await mc.vault.search({ colour: "red" });`);
  assert.equal(r.ok, false);
  assert.match(r.error!, /colour/);
  const ok = await run(v, `return (await mc.vault.search("plate")).map(f => f.name);`);
  assert.ok(ok.ok, ok.error);
  assert.deepEqual(JSON.parse(String(ok.value)), ["Plate.mcadprt"]);
});

test("AT-SC12c-2 history, where used and contains", async () => {
  const { v, pin } = await shop();
  for (const c of ["Longer", "Chamfer"]) {
    await v.checkOut(pin.id);
    await v.saveWorking(pin.id, await doc("part", [], { description: c }));
    await v.checkIn(pin.id, c);
  }
  const h = await vaultQuery(v, { op: "history", ref: "Pin.mcadprt" }) as VaultVersion[];
  assert.deepEqual(h.map(x => [x.version, x.comment]), [[1, "Added"], [2, "Longer"], [3, "Chamfer"]]);
  const wu = await vaultQuery(v, { op: "whereUsed", ref: "Pin.mcadprt" }) as VaultTree[];
  assert.deepEqual(wu.map(x => x.path), ["asm/Box.mcadasm"]);
  const c = await vaultQuery(v, { op: "contains", ref: "Box.mcadasm" }) as VaultTree[];
  assert.deepEqual(c.map(x => [x.path, x.qty]).sort(), [["parts/Pin.mcadprt", 2], ["parts/Plate.mcadprt", 1]]);
});

test("AT-SC12c-3 a name in two folders is refused naming both paths", async () => {
  const { v } = await shop();
  await v.add("old/Plate.mcadprt", await doc("part"));
  await assert.rejects(vaultQuery(v, { op: "file", ref: "Plate.mcadprt" }), /old\/Plate\.mcadprt.*parts\/Plate\.mcadprt|parts\/Plate\.mcadprt.*old\/Plate\.mcadprt/);
  const f = await vaultQuery(v, { op: "file", ref: "old/Plate.mcadprt" }) as VaultFileInfo;
  assert.equal(f.folder, "old");
  await assert.rejects(vaultQuery(v, { op: "file", ref: "Plat.mcadprt" }), /did you mean/);
});

test("AT-SC12c-4 checkOut and checkIn are asked of the page after the run", async () => {
  const { v, plate } = await shop();
  const r = await run(v, `mc.vault.checkOut(); mc.vault.checkIn("Added a hole");`, vaultIntro(v, plate, 1));
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.vault, { checkOut: true, checkIn: { comment: "Added a hole", keep: false } });
  // What the page then does with it.
  await v.checkOut(plate.id);
  await v.saveWorking(plate.id, await doc("part", [], { description: "With a hole" }));
  assert.equal(await v.checkIn(plate.id, r.vault!.checkIn!.comment, r.vault!.checkIn!.keep), 2);
  assert.equal((await v.file(plate.id)).checkout, undefined);
  // Nothing asked, nothing to do; an older version on screen is refused.
  assert.equal((await run(v, `mc.vault.current.version`, vaultIntro(v, await v.file(plate.id), 2))).vault, undefined);
  const old = await run(v, `mc.vault.checkOut();`, vaultIntro(v, await v.file(plate.id), 1));
  assert.equal(old.ok, false);
  assert.match(old.error!, /newer version/);
  // A comment is needed where the vault says so.
  const need = { ...vaultIntro(v, await v.file(plate.id), 2), commentRequired: true };
  const blank = await run(v, `mc.vault.checkOut(); mc.vault.checkIn(" ");`, need);
  assert.equal(blank.ok, false);
  assert.match(blank.error!, /needs a comment/);
});

test("AT-SC12c-5 a file checked out by someone else stops the run naming them", async () => {
  const { v, plate } = await shop();
  const olga = await Vault.open(v.root, "Olga", "pc2");
  await olga.checkOut(plate.id);
  const intro = vaultIntro(v, await v.file(plate.id), 1);
  assert.equal(intro.current!.checkedOutBy, "Olga");
  const r = await run(v, `mc.vault.checkOut();`, intro);
  assert.equal(r.ok, false);
  assert.match(r.error!, /checked out by Olga/);
  assert.equal(r.vault, undefined);
  const n = await run(v, `mc.vault.checkIn("x");`, intro);
  assert.match(n.error!, /checked out by Olga/);
});
