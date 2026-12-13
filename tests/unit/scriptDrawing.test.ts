// Drawings from macros (docs/FRS-scripting.md SC4b, FR-SC-086): the run records what to draw; the page makes it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { runMacro } from "../../src/script/run";
import { EXAMPLES } from "../../src/script/macros";
import type { ScriptHost } from "../../src/script/api";

const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const run = (code: string) => runMacro(code, null, host, () => {});
const PLATE = `const p = mc.newPart("Plate"); const s = p.sketch("XY"); s.rect(0, 0, 100, 60); p.extrude(s, 20);\n`;

test("mc.drawing records a request with defaults (FR-SC-086)", async () => {
  const r = await run(PLATE + `mc.drawing().exportPdf("plate").exportDxf("plate.DXF");`);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.drawing, { of: "part", size: "A3", format: "iso", projection: "first", views: "standard", ops: [], exports: [{ kind: "pdf", name: "plate.pdf" }, { kind: "dxf", name: "plate.DXF" }] });
});

test("ANSI sizes default to the ANSI format and third angle; title block text goes along", async () => {
  const r = await run(PLATE + `const d = mc.drawing({ size: "ANSI B", title: "Plate", number: "PL-1", views: "none" }); return d.json();`);
  assert.ok(r.ok, r.error);
  assert.equal(r.drawing!.format, "ansi");
  assert.equal(r.drawing!.projection, "third");
  assert.equal(r.drawing!.views, "none");
  assert.equal(r.drawing!.title, "Plate");
  assert.equal(r.drawing!.number, "PL-1");
  assert.deepEqual(r.drawing!.exports, []);
});

test("an assembly is drawn when one is open or made", async () => {
  const r = await run(`const a = mc.newAsm("A"); const p = a.newPart("P"); const s = p.sketch("XY"); s.circle(0, 0, 5); p.extrude(s, 10); a.insert(p); mc.drawing();`);
  assert.ok(r.ok, r.error);
  assert.equal(r.drawing!.of, "asm");
});

test("bad requests are refused with a message", async () => {
  const bad: [string, RegExp][] = [
    [`mc.drawing();`, /no part to draw/],
    [PLATE + `mc.drawing({ size: "B5" });`, /size "B5"/],
    [PLATE + `mc.drawing({ format: "din" });`, /format "din"/],
    [PLATE + `mc.drawing({ projection: "second" });`, /projection "second"/],
    [PLATE + `mc.drawing({ views: "all" });`, /views "all"/],
    [PLATE + `mc.drawing({ title: 5 });`, /title must be text/],
    [PLATE + `mc.drawing(); mc.drawing();`, /one drawing per run/],
    [PLATE + `mc.drawing().exportPdf("a/b");`, /file name/],
    [PLATE + `mc.drawing({ of: "asm" });`, /no assembly to draw/],
  ];
  for (const [code, err] of bad) {
    const r = await run(code);
    assert.equal(r.ok, false, code);
    assert.match(r.error ?? "", err, code);
  }
});

test("the drawing example asks for a PDF and a DXF of a new plate", async () => {
  const ex = EXAMPLES.find(e => e.id === "drawing")!;
  const r = await run(ex.code);
  assert.ok(r.ok, r.error);
  assert.equal(r.isNew, true);
  assert.deepEqual(r.drawing!.exports.map(x => x.name), ["plate-100.pdf", "plate-100.dxf"]);
  assert.equal(r.drawing!.material, "Steel");
});
