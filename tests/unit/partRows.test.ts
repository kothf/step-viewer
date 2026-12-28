// The feature rows of a part, shared by the part's tree and the assembly's (FR-ASM-007).
import { test } from "node:test";
import assert from "node:assert/strict";
import { newPart } from "../../src/model/doc";
import { deleteFeature, flatRows, frozenFeature, onlyImported, partRows, renameFeature, tidyPart, type PartRow } from "../../src/model/partRows";
import type { PartDoc } from "../../src/model/types";

const sk = (id: string, name: string) => ({ id, type: "sketch", name, plane: { std: "XY" }, ents: [], rels: [], dims: [{ id: "d", name: "D1", kind: "distance", e: [], val: { v: 5 } }] });
const ex = (id: string, sketch: string, depth: object = { v: 10 }) => ({ id, type: "extrude", name: id, sketch, op: "add", end: "blind", depth });
const part = (features: object[], more: object = {}) => ({ ...newPart("P"), features, ...more }) as unknown as PartDoc;
const text = (rows: PartRow[]): string => rows.map(r => ("feature" in r ? `${r.feature.id}${r.rolled ? "!" : ""}${r.sketches.length ? `(${r.sketches.map(k => k.id)})` : ""}` : `${r.folder.name}[${text(r.rows)}]`)).join(" ");

test("a sketch one feature uses stands under it, one that two use stays on its own", () => {
  assert.equal(text(partRows(part([sk("s1", "Sketch1"), ex("e1", "s1"), sk("s2", "Sketch2"), ex("e2", "s2"), ex("e3", "s2")]))), "e1(s1) s2 e2 e3");
});
test("a folder stands where its first feature does and holds them all; features under the rollback bar are marked", () => {
  const d = part([sk("s1", "Sketch1"), ex("e1", "s1"), sk("s2", "Sketch2"), ex("e2", "s2"), ex("e3", "s9")], { folders: [{ id: "g", name: "Bosses", ids: ["e1", "e3"] }], rollback: 4 });
  assert.equal(text(partRows(d)), "Bosses[e1(s1) e3!] e2(s2)");
  assert.deepEqual(flatRows(d).map(r => r.feature.id), ["e1", "e3", "e2"]);
});
test("a part of imported bodies alone has nothing to edit; an empty one is not that", () => {
  const imp = { id: "i", type: "import", name: "Imported1", file: "a.step", brep: "" };
  assert.equal(onlyImported(part([imp])), true);
  assert.equal(onlyImported(part([imp, sk("s1", "Sketch1")])), false);
  assert.equal(onlyImported(part([])), false);
});
test("renaming a sketch takes the expressions along; deleting one takes its users and an empty folder", () => {
  const d = part([sk("s1", "Sketch1"), ex("e1", "s1", { v: 5, expr: "D1@Sketch1 * 2" }), sk("s2", "Sketch2")], { folders: [{ id: "g", name: "F", ids: ["e1"] }] });
  renameFeature(d, "s1", "Base");
  assert.match(JSON.stringify(d.features[1]), /D1@Base \* 2/);
  deleteFeature(d, "s1");
  tidyPart(d);
  assert.deepEqual(d.features.map(f => f.id), ["s2"]);
  assert.equal(d.folders, undefined);
});
test("features up to the freeze bar are frozen", () => {
  const d = part([sk("s1", "Sketch1"), ex("e1", "s1"), sk("s2", "Sketch2")], { freezeAfter: "e1" });
  assert.deepEqual(["s1", "e1", "s2"].map(x => frozenFeature(d, x)), [true, true, false]);
  assert.equal(frozenFeature(part([sk("s1", "Sketch1")]), "s1"), false);
});
