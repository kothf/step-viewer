import { test } from "node:test";
import assert from "node:assert/strict";
import { drawingSource, fieldFromModel, modelProps, propKey, propViewOf } from "../../src/drawing/modelProps";
import { expandProps } from "../../src/drawing/annot";
import { newPart } from "../../src/model/doc";
import type { DrawingDoc, Sheet } from "../../src/drawing/types";
import type { PartDoc } from "../../src/model/types";
import { RU } from "../../src/i18n.ru";

const part = (): PartDoc => {
  const p = newPart("Bracket");
  p.props = { title: "Bracket", partNumber: "P-100", custom: { Finish: "Anodised", Weight: '$PRP:"Mass"' } };
  p.configs = [{ id: "c1", name: "Default", values: {} } as never, { id: "c2", name: "Long", values: {}, props: { PartNumber: "P-100-L" } } as never];
  p.config = "Default";
  return p;
};
const sheet = (views: Partial<Sheet["views"][number]>[] = [{ id: "v1", name: "Front" }]): Sheet => ({ id: "s1", size: "A3", scale: [1, 1], projection: "first", views, annots: [] } as unknown as Sheet);
const drawing = (doc: PartDoc, sh: Sheet): DrawingDoc => ({ name: "Bracket", source: { kind: "part", doc, name: "Bracket.mcadprt" }, sheets: [sh], props: {} } as unknown as DrawingDoc);

test("model props: names ignore case, spaces and punctuation", () => {
  assert.equal(propKey("Part No."), "partno");
  assert.equal(propKey("Покрытие"), "покрытие");
});

test("model props: a configuration's own value wins over the custom one (case 1)", () => {
  const p = part(), sh = sheet([{ id: "v1", name: "Front", config: "Long" }]);
  const m = modelProps(drawingSource(drawing(p, sh), sh)).values;
  assert.equal(fieldFromModel("number", m), "P-100-L");
  const sh2 = sheet();
  assert.equal(fieldFromModel("number", modelProps(drawingSource(drawing(p, sh2), sh2)).values), "P-100");
});

test("model props: $PRPSHEET reads the model, $PRP the drawing first (case 2)", () => {
  const p = part(), sh = sheet();
  const m = modelProps(drawingSource(drawing(p, sh), sh, { kg: 0.25 })).values;
  assert.equal(expandProps('Finish: $PRPSHEET:"Finish"', {}, m), "Finish: Anodised");
  assert.equal(expandProps('$PRP:"Title"', { title: "Typed" }, m), "Typed");
  assert.equal(expandProps('$PRPSHEET:"Title"', { title: "Typed" }, m), "Bracket");
  assert.equal(expandProps('$PRP:"Nope"', {}, m), '$PRP:"Nope"');
});

test("model props: links inside values are followed (case 6)", () => {
  const p = part(), sh = sheet();
  const m = modelProps(drawingSource(drawing(p, sh), sh, { kg: 0.25, material: "Steel" })).values;
  assert.equal(m.weight, "0.250 kg");
  assert.equal(fieldFromModel("mass", m), "0.250 kg");
  assert.equal(m.material, "Steel");
  assert.equal(m.filename, "Bracket");
});

test("model props: global variables come with their unit (case 6)", () => {
  const p = part();
  p.vars = [{ name: "Width", expr: "40mm", kind: "length" }, { name: "Count", expr: "4", kind: "number" }];
  const sh = sheet();
  const m = modelProps(drawingSource(drawing(p, sh), sh)).values;
  assert.equal(m.width, "40 mm");
  assert.equal(m.count, "4");
});

test("model props: an assembly's properties (case 4)", () => {
  const sh = sheet();
  const d = { name: "Gearbox", source: { kind: "asm", doc: { name: "Gearbox", props: { title: "Gearbox", partNumber: "GB-1" } }, flat: {}, name: "Gearbox.mcadasm" }, sheets: [sh], props: {} } as unknown as DrawingDoc;
  const m = modelProps(drawingSource(d, sh)).values;
  assert.equal(fieldFromModel("title", m), "Gearbox");
  assert.equal(fieldFromModel("number", m), "GB-1");
});

test("model props: Properties from view picks the sheet's view", () => {
  const sh = sheet([{ id: "a", name: "Front" }, { id: "b", name: "Side", config: "Long" }]);
  assert.equal(propViewOf(sh)?.id, "a");
  sh.propView = "b";
  assert.equal(propViewOf(sh)?.id, "b");
  assert.equal(fieldFromModel("number", modelProps(drawingSource(drawing(part(), sh), sh)).values), "P-100-L");
});

test("model props: new texts have Russian entries", () => {
  for (const k of ["Custom properties", "Configuration-specific properties", "Assembly properties", "Properties from view", "Model property", "Add property"]) assert.ok(RU[k], k);
});

test("model props: a title block cell keyed to a model property shows it (case 5)", async () => {
  const { validFormat } = await import("../../src/drawing/formats");
  const { userBlock } = await import("../../src/drawing/sheet");
  const tb = validFormat({ w: 60, h: 20, cells: [{ x: 0, y: 0, w: 60, h: 20, key: "title", prop: " Finish ", label: "Finish" }] })!;
  assert.equal(tb.cells[0].prop, "Finish");
  assert.equal(tb.cells[0].key, undefined);
  const p = part(), sh = sheet();
  const m = modelProps(drawingSource(drawing(p, sh), sh)).values;
  const prims = userBlock(sh, tb, 0, 0, { model: m } as never, s => s);
  assert.ok(prims.some(x => x.t === "t" && x.s === "Anodised"));
});
