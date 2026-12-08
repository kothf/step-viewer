// A macro run on many files (docs/FRS-scripting.md SC4c, FR-SC-087, AT-SC4-7..8).
import { test } from "node:test";
import assert from "node:assert/strict";
import { runMacro } from "../../src/script/run";
import { runBatch, kindOf, type BatchFile } from "../../src/script/batch";
import { packPart, unpackPart } from "../../src/model/file";
import { packAsm, unpackAsm } from "../../src/asm/file";
import type { ScriptHost } from "../../src/script/api";
import type { PartDoc } from "../../src/model/types";

const host: ScriptHost = { async build() { throw new Error("no builds here"); } };

async function plate(name: string, withHole: boolean): Promise<PartDoc> {
  const r = await runMacro(`const p = mc.newPart(${JSON.stringify(name)}); const s = p.sketch("XY"); s.rect(0, 0, 100, 60); p.extrude(s, 20);`
    + (withHole ? ` const h = p.sketch("XY"); h.circle(0, 0, 5); p.cut(h, { end: "through", name: "Hole" });` : ""), null, host, () => {});
  assert.ok(r.ok, r.error);
  return r.doc!;
}

/** Files kept in memory: what was written back is in `out`. */
function memFiles(files: Record<string, Uint8Array>, out: Record<string, Uint8Array>, writable = true): BatchFile[] {
  return Object.entries(files).map(([name, b]) => ({
    name,
    read: async () => b.slice().buffer,
    write: writable ? async (bytes: Uint8Array) => { out[name] = bytes; } : undefined,
  }));
}

// Deepens the extrude and removes the hole: a part with no hole makes the macro throw.
const MACRO = `part.edit(part.feature("Extrude1"), { depth: 30 });\npart.remove(part.feature("Hole"));`;

test("AT-SC4-7..8: two files saved with the change, the third named with its error", async () => {
  const files = {
    "A.mcadprt": await packPart(await plate("A", true), "test"),
    "B.mcadprt": await packPart(await plate("B", false), "test"),
    "C.mcadprt": await packPart(await plate("C", true), "test"),
  };
  const out: Record<string, Uint8Array> = {};
  const seen: string[] = [];
  const sum = await runBatch(memFiles(files, out), {
    app: "test",
    run: doc => runMacro(MACRO, doc, host, () => {}),
    download: () => assert.fail("nothing is downloaded when files can be written"),
    onDone: it => seen.push(`${it.name}:${it.outcome}${it.error ? ":" + it.error : ""}`),
  });
  assert.deepEqual(seen, ["A.mcadprt:saved", "B.mcadprt:failed:There is no feature \"Hole\"", "C.mcadprt:saved"]);
  assert.equal(sum.saved, 2);
  assert.equal(sum.failed, 1);
  assert.deepEqual(Object.keys(out).sort(), ["A.mcadprt", "C.mcadprt"]);
  for (const n of ["A.mcadprt", "C.mcadprt"]) {
    const d = await unpackPart(out[n].slice().buffer);
    assert.equal((d.features.find(f => f.name === "Extrude1") as { depth: { v: number } }).depth.v, 30);
    assert.ok(!d.features.some(f => f.name === "Hole"));
  }
  const b = sum.items[1];
  assert.match(b.error!, /Hole/);
  assert.equal(b.line, 2);
});

test("an unchanged file is not written; a file that cannot be written is downloaded", async () => {
  const files = { "A.mcadprt": await packPart(await plate("A", true), "test"), "B.mcadprt": await packPart(await plate("B", true), "test") };
  const out: Record<string, Uint8Array> = {}, got: string[] = [];
  const sum = await runBatch(memFiles(files, out, false), {
    app: "test",
    run: doc => runMacro(`if (part.name === "B") part.edit(part.feature("Extrude1"), { depth: 25 });`, doc, host, () => {}),
    download: (_b, n) => got.push(n),
  });
  assert.deepEqual(sum.items.map(x => x.outcome), ["unchanged", "downloaded"]);
  assert.deepEqual(got, ["B.mcadprt"]);
  assert.equal(sum.unchanged, 1);
  assert.equal(sum.saved, 1);
});

test("assemblies are run too; other files are skipped; Stop leaves the rest alone", async () => {
  const r = await runMacro(`const a = mc.newAsm("Frame"); const p = a.newPart("Post"); const s = p.sketch("XY"); s.circle(0, 0, 5); p.extrude(s, 40); a.insert(p);`, null, host, () => {});
  assert.ok(r.ok, r.error);
  const files = { "Frame.mcadasm": await packAsm(r.asm!, "test"), "notes.txt": new TextEncoder().encode("hi"), "P.mcadprt": await packPart(await plate("P", false), "test") };
  const out: Record<string, Uint8Array> = {};
  let stop = false;
  const sum = await runBatch(memFiles(files, out), {
    app: "test",
    run: async doc => { const res = await runMacro(`if (mc.asm) mc.asm.insert(mc.asm.parts()[0].key, { at: [50, 0, 0] });`, doc, host, () => {}); stop = doc.kind === "part" ? stop : false; return res; },
    download: () => {},
    onDone: it => { if (it.name === "notes.txt") stop = true; },
    stopped: () => stop,
  });
  assert.equal(kindOf("x.MCADASM"), "asm");
  assert.deepEqual(sum.items.map(x => `${x.name}:${x.outcome}`), ["Frame.mcadasm:saved", "notes.txt:skipped"]);
  assert.ok(sum.stopped);
  const a = await unpackAsm(out["Frame.mcadasm"].slice().buffer);
  assert.equal(a.components.length, 2);
});

test("a macro that makes a new part instead of changing the file fails that file", async () => {
  const files = { "A.mcadprt": await packPart(await plate("A", false), "test") };
  const sum = await runBatch(memFiles(files, {}), { app: "test", run: doc => runMacro(`mc.newPart("Other");`, doc, host, () => {}), download: () => {} });
  assert.equal(sum.items[0].outcome, "failed");
  assert.match(sum.items[0].error!, /new part/);
});
