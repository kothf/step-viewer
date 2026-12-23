// Long work (docs/long-work-tests.md B4): renaming a feature changes nothing built, so the rebuild after it (and its
// undo) takes every feature from the cache; a changed face reference inside a feature still builds again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const sketch: SketchFeature = { id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
  ents: [P("a", 0, 0), P("b", 40, 0), P("c", 40, 30), P("d", 0, 30),
    { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" }] };
const doc = (name: string, edge = "f1:side:l1"): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, rollback: null,
  features: [structuredClone(sketch), { id: "f1", type: "extrude", name, sketch: "s1", op: "boss", end: "blind", depth: { v: 10 } } as Feature,
    { id: "r1", type: "fillet", name: "Fillet1", edges: [{ faces: [edge, "f1:end"] }], radius: { v: 2 } } as Feature] });

test("a renamed feature is not built again; a changed reference is", async () => {
  const m = new Modeller(await occ());
  const built: string[] = [];
  m.onFeature = (_i, _of, name) => built.push(name);
  const r0 = m.evaluate(doc("Extrude1"));
  assert.ok(r0.statuses.every(s => s.ok), JSON.stringify(r0.statuses));
  const v0 = m.props(r0.body!).volume;
  built.length = 0;
  const r1 = m.evaluate(doc("Boss of the plate"));
  assert.deepEqual(built, [], "nothing rebuilt after a rename");
  assert.ok(Math.abs(m.props(r1.body!).volume - v0) < 1e-9);
  // A face name inside a feature is not the feature's own name: changing it builds the fillet again.
  m.evaluate(doc("Boss of the plate", "f1:side:l2"));
  assert.deepEqual(built, ["Fillet1"]);
});
