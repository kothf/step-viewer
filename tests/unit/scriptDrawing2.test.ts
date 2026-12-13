// Macros that build and change drawings (docs/FRS-scripting.md SC10, AT-SC10-1..6): the run records steps
// by view name; the page carries them out (hands-on tests/human/macros10.mjs checks that side).
import { test } from "node:test";
import assert from "node:assert/strict";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { DEFAULT_LABELS, scaleOf, type DrawingInfo } from "../../src/script/drawingApi";

const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
const PLATE = `const p = mc.newPart("Plate"); const s = p.sketch("XY"); s.rect(0, 0, 100, 60); p.extrude(s, 20);\n`;
const run = (code: string, drawing?: DrawingInfo) => runMacro(code, null, host, () => {}, "dev", undefined, undefined, undefined, undefined, drawing);
const OPEN: DrawingInfo = {
  labels: DEFAULT_LABELS,
  open: {
    name: "Bracket", of: "part", projection: "first", sheet: 0, letters: ["A"],
    sheets: [{ name: "Sheet1", size: "A3", views: [
      { name: "Drawing View1", kind: "model", orient: "front" },
      { name: "Drawing View2", kind: "projected", of: "Drawing View1" },
      { name: "Section View A-A", kind: "section", of: "Drawing View1", letter: "A" },
    ] }],
  },
};

test("AT-SC10-1 a new drawing records its views and steps in order", async () => {
  const r = await run(PLATE + `
const d = mc.drawing({ views: "none", size: "A2" });
const [f, t, sd] = d.standard();
const iso = d.modelView("iso", { at: [400, 300], scale: 0.5, style: "shaded" });
const cut = d.section(f, { through: [50, 30, 10] });
const det = d.detail(t, { center: [100, 60, 20], radius: 8 });
d.dimensions(f).note("Break sharp edges", [30, 40]).setProps({ revision: "B" });
return [f.name, t.name, sd.name, iso.name, cut.name, cut.letter, det.name, det.letter, d.sheets[0].views.length];`);
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.value && JSON.parse(r.value), ["Drawing View1", "Drawing View2", "Drawing View3", "Drawing View4", "Section View A-A", "A", "Detail View B", "B", 6]);
  const ops = r.drawing!.ops!;
  assert.deepEqual(ops.map(o => o.op), ["std3", "view", "section", "detail", "dims", "note", "props"]);
  assert.deepEqual(ops[1], { op: "view", name: "Drawing View4", orient: "iso", at: [400, 300], scale: [1, 2], style: "shaded" });
  assert.deepEqual(ops[2], { op: "section", name: "Section View A-A", letter: "A", of: "Drawing View1", through: [50, 30, 10], dir: "h", side: "below", auto: true });
  assert.equal(r.drawing!.open, undefined);
});

test("AT-SC10-2 the open drawing: views by name, letters taken, one handle per run", async () => {
  const r = await run(`
const d = mc.activeDrawing;
if (d !== mc.activeDrawing) throw new Error("two handles");
const det = d.detail("Drawing View1", { center: [0, 0, 0], radius: 5 });
d.move("Drawing View1", [120, 180]).setScale(det, "4:1");
d.remove("Drawing View2");
return [d.name, d.projection, det.letter, d.views().map(v => v.name)];`, OPEN);
  assert.ok(r.ok, r.error);
  assert.deepEqual(JSON.parse(r.value!), ["Bracket", "first", "B", ["Drawing View1", "Section View A-A", "Detail View B"]]);
  assert.equal(r.drawing!.open, true);
  assert.deepEqual(r.drawing!.ops!.map(o => o.op), ["detail", "move", "scale", "remove"]);
});

test("AT-SC10-3 with a drawing open, parts and assemblies are out of reach, and no new drawing", async () => {
  for (const code of [`mc.newPart("X");`, `mc.newAsm("X");`, `mc.drawing();`]) {
    const r = await run(code, OPEN);
    assert.equal(r.ok, false, code);
    assert.match(r.error!, /A drawing is open/);
  }
  const r = await run(`return mc.activeDrawing === null;`, { labels: DEFAULT_LABELS, open: null });
  assert.equal(r.value, "true");
});

test("AT-SC10-4 wrong steps are refused with a message that says what to give", async () => {
  const cases: [string, RegExp][] = [
    [`d.modelView("sideways");`, /orient "sideways": use "front"/],
    [`d.projected("Nope", "right");`, /there is no view "Nope" \(views: Drawing View1/],
    [`d.projected("Drawing View1", "up");`, /side "up"/],
    [`d.section("Drawing View1", { through: [0, 0] });`, /give \[x, y, z\]/],
    [`d.section("Drawing View1", { through: [0, 0, 0], dir: "h", side: "right" });`, /side "right": use "above", "below"/],
    [`d.detail("Drawing View1", { center: [0, 0, 0], radius: 0 });`, /radius is a number above 0/],
    [`d.setScale("Drawing View2", 2);`, /keeps its parent's scale/],
    [`d.modelView("front", { name: "Drawing View1" });`, /named "Drawing View1" already/],
    [`d.modelView("front", { colour: 1 });`, /unknown option "colour"/],
    [`d.standard();`, /the sheet has views already/],
    [`d.bom();`, /for drawings of an assembly/],
    [`d.useSheet(4);`, /there is no sheet 4/],
    [`d.note("", [0, 0]);`, /not empty/],
  ];
  for (const [code, re] of cases) {
    const r = await run(PLATE + `const d = mc.drawing();\n${code}`);
    assert.equal(r.ok, false, code);
    assert.match(r.error!, re, code);
  }
});

test("AT-SC10-5 sheets: added, used by name or number; views follow the current sheet", async () => {
  const r = await run(PLATE + `
const d = mc.drawing();
d.addSheet({ size: "A4" });
const v = d.modelView("top");
d.useSheet("Sheet1");
return [d.sheets.map(s => [s.name, s.size, s.views.length]), d.sheet, v.sheet];`);
  assert.ok(r.ok, r.error);
  assert.deepEqual(JSON.parse(r.value!), [[["Sheet1", "A3", 3], ["Sheet2", "A4", 1]], "Sheet1", "Sheet2"]);
  const bad = await run(PLATE + `const d = mc.drawing(); d.addSheet(); d.dimensions("Drawing View1");`);
  assert.match(bad.error!, /on another sheet; use useSheet\(\) first/);
});

test("AT-SC10-6 scales and labels: numbers and ratios, the page's own view names", async () => {
  assert.deepEqual(scaleOf(2, "x"), [2, 1]);
  assert.deepEqual(scaleOf(0.2, "x"), [1, 5]);
  assert.deepEqual(scaleOf("1 : 2.5", "x"), [1, 2.5]);
  assert.throws(() => scaleOf("big", "x"), /give a scale like "1:2"/);
  const ru: DrawingInfo = { labels: { view: "Чертёжный вид", section: "Разрез", detail: "Выносной элемент" }, open: null };
  const r = await run(PLATE + `const d = mc.drawing(); return [d.views()[0].name, d.section(d.views()[0], { through: [0, 0, 0], dir: "v" }).name];`, ru);
  assert.deepEqual(JSON.parse(r.value!), ["Чертёжный вид1", "Разрез A-A"]);
  const asm = await run(`const a = mc.newAsm("A"); const q = a.newPart("Q"); const k = q.sketch("XY"); k.rect(0, 0, 10, 10); q.extrude(k, 5); a.insert(q);
const d = mc.drawing(); d.balloons("Drawing View1").bom({ mode: "parts" }); return d.of;`);
  assert.ok(asm.ok, asm.error);
  assert.deepEqual(asm.drawing!.ops, [{ op: "balloons", view: "Drawing View1" }, { op: "bom", mode: "parts" }]);
});
