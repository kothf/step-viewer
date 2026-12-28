// Names of the standard planes and the origin, and what a feature may be called.
import { test } from "node:test";
import assert from "node:assert/strict";
import { newPart } from "../../src/model/doc";
import { featureNameProblem } from "../../src/model/partRows";
import { setStdName } from "../../src/model/stdNames";
import { stepName } from "../../src/asm/steps";
import { IDENTITY } from "../../src/asm/math";
import type { AsmDoc } from "../../src/asm/types";
import type { PartDoc } from "../../src/model/types";

const part = (features: object[]) => ({ ...newPart("P"), features }) as unknown as PartDoc;
const asm = (d: PartDoc, more: object = {}) => ({ schema: 1, kind: "assembly", id: "a", name: "A", parts: { p: { name: "P", doc: d } }, components: [{ id: "c", name: "P<1>", part: "p", tf: IDENTITY }], ...more }) as unknown as AsmDoc;
const same = (s: string) => s;

test("a standard plane takes a name; an empty or the default one leaves nothing in the document", () => {
  const d = newPart("P");
  setStdName(d, "XZ", "  Mounting face ");
  setStdName(d, "O", "Datum");
  assert.deepEqual(d.stdNames, { XZ: "Mounting face", O: "Datum" });
  setStdName(d, "XZ", "");
  setStdName(d, "O", "Начало координат", "Начало координат");
  assert.ok(!("stdNames" in d));
});

test("undo in the assembly names what was renamed: its own plane, a part's plane, a part's feature", () => {
  const d = part([{ id: "e1", type: "extrude", name: "Extrude1" }]), a = asm(d), is = (b: AsmDoc, old: string, name: string) => assert.deepEqual(stepName(a, b), { key: "Rename {old} to {name}", params: { old, name } });
  is(asm(d, { stdNames: { XY: "Floor" } }), "Top (XY)", "Floor");
  is(asm({ ...d, stdNames: { YZ: "Side" } }), "Right (YZ)", "Side");
  is(asm(part([{ id: "e1", type: "extrude", name: "Plate" }])), "Extrude1", "Plate");
});

test("a feature's name is its own; a sketch that equations use keeps to a name they can read", () => {
  const sk = (id: string, name: string) => ({ id, type: "sketch", name, plane: { std: "XY" }, ents: [], rels: [], dims: [{ id: "d", name: "D1", kind: "distance", e: [], val: { v: 5 } }] });
  const d = part([sk("s1", "Sketch1"), { id: "e1", type: "extrude", name: "Extrude1", sketch: "s1", op: "add", end: "blind", depth: { v: 5, expr: "D1@Sketch1 * 2" } }, sk("s2", "Sketch2")]);
  assert.match(featureNameProblem(d, "s2", "Extrude1", same)!.key, /already in this part/);
  assert.match(featureNameProblem(d, "s2", "Эскиз1", n => n.replace("Sketch", "Эскиз"))!.key, /already in this part/);
  assert.equal(featureNameProblem(d, "s2", "Bolt circle", same), null);
  assert.match(featureNameProblem(d, "s1", "Bolt circle", same)!.key, /^Equations use/);
  assert.equal(featureNameProblem(d, "s1", "Bolt_circle", same), null);
});
