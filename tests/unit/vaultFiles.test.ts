// Ordinary files in a vault (FR-PDM-004): which ones the vault shows itself, and a new version from a picked file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { memDir, Vault } from "../../src/pdm/vault";
import { sameType, viewKind } from "../../src/pdm/fileKinds";

const bytes = (s: string) => new TextEncoder().encode(s);

test("the vault shows PDFs, pictures and texts; models and boards go to the app", () => {
  const k = (p: string, d = "") => viewKind(p, bytes(d));
  assert.equal(k("a/Data.PDF"), "pdf");
  assert.equal(k("x.jpeg"), "image");
  assert.equal(k("notes.txt", "hello"), "text");
  assert.equal(k("offer.xlsx"), "none");
  for (const p of ["a.mcadprt", "a.step", "a.stl", "a.gbr", "a.zip", "a.dxf", "README"]) assert.equal(k(p), null, p);
  assert.equal(k("drill.txt", "M48\nMETRIC\n"), null, "an Excellon drill file");
  assert.equal(k("top.txt", "%FSLAX46Y46*%\n"), null, "a Gerber file");
  assert.equal(k("heat.csv", "designator,p_total_W\nQ1,2\n"), null, "a board's heat sources");
  assert.ok(sameType("a.jpg", "b.JPEG") && sameType("a.stp", "b.step") && !sameType("a.pdf", "b.png"));
});

test("a new version from a file: checked in at once, the same content makes none, a held file is left alone", async () => {
  const root = memDir(), v = await Vault.create(root, "Papers", "Ann", "pc");
  v.info.commentRequired = false;
  const f = await v.add("sheet.pdf", bytes("one"));
  assert.equal(await v.putVersion(f.id, bytes("two"), "Rev B"), 2);
  let r = await v.file(f.id);
  assert.equal(r.checkout, undefined);
  assert.equal(r.versions[1].comment, "Rev B");
  assert.deepEqual(await v.versionBytes(f.id, 1), bytes("one"));
  assert.equal(await v.putVersion(f.id, bytes("two"), ""), null, "no changes, no version");
  assert.equal((await v.file(f.id)).checkout, undefined);
  await v.checkOut(f.id);
  assert.equal(await v.putVersion(f.id, bytes("three"), ""), 3);
  assert.equal((await v.file(f.id)).checkout?.user, "Ann", "a check-out held before stays");
  const other = await Vault.open(root, "Bob", "laptop");
  await assert.rejects(other.putVersion(f.id, bytes("bob"), "mine"), /Checked out by/);
  r = await v.file(f.id);
  assert.equal(r.versions.length, 3);
  assert.equal(r.checkout?.user, "Ann");
});

test("a required comment is asked for before anything is touched", async () => {
  const v = await Vault.create(memDir(), "Papers", "Ann", "pc");
  v.info.commentRequired = true;
  const f = await v.add("sheet.pdf", bytes("one"));
  await assert.rejects(v.putVersion(f.id, bytes("two"), " "), /comment/);
  const r = await v.file(f.id);
  assert.equal(r.checkout, undefined);
  assert.equal(r.versions.length, 1);
});
