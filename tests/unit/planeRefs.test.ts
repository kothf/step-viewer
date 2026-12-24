// Row P1 of /mnt/project-files/tests/planes-tests.md: a part's plane from references, built by the kernel on a real body.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { planeItems, setPlaneItems } from "../../src/model/planeRefs";
import { featureRefs } from "../../src/model/doc";
import type { EdgeRef, Feature, PartDoc, PlaneFeature, PlaneItem, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";

// A tube of outer radius 10 and 20 high on the origin: `side` its outside, `end` its top.
const sk: SketchFeature = { id: "s", type: "sketch", name: "s", plane: { std: "XY" }, rels: [], dims: [], ents: [{ id: "c", t: "point", x: 0, y: 0 }, { id: "k", t: "circle", c: "c", r: 10 }] };
const ex: Feature = { id: "e", type: "extrude", name: "e", sketch: "s", op: "boss", end: "blind", depth: { v: 20 } };
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const plane = (id: string, refs: PlaneItem[], more: Partial<PlaneFeature> = {}): PlaneFeature => ({ id, type: "plane", name: id, base: { std: "XY" }, mode: "refs", offset: { v: 10 }, refs, ...more });
const near = (a: readonly number[], b: readonly number[]) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-6), `${a} is not ${b}`);

test("P1 planes from the body's faces and edges", async () => {
  const m = new Modeller(await occ());
  const first = m.evaluate(doc([sk, ex]));
  const side = first.body!.names.find((n: string) => n.startsWith("e:side"))!, rim: EdgeRef = { faces: [side, "e:end"], hint: [10, 0, 20] };
  const fs: Feature[] = [sk, ex,
    plane("mid", [{ plane: { face: { name: "e:end" } }, how: "mid" }, { plane: { std: "XY" }, how: "mid" }]),
    plane("tan", [{ line: { face: { name: side } }, how: "tangent" }, { plane: { std: "YZ" }, how: "parallel" }]),
    plane("rim", [{ line: { edge: rim }, how: "coincident" }]),
    plane("up", [{ plane: { plane: "rim" }, how: "offset", flip: true }], { offset: { v: 3 } }),
    plane("turn", [{ plane: { std: "XZ" }, how: "angle" }, { line: { std: "Z" }, how: "coincident" }], { angle: { v: Math.PI / 6 } }),
    plane("bad", [{ plane: { std: "XY" }, how: "parallel" }])];
  const r = m.evaluate(doc(fs)), f = r.frames, st = (id: string) => r.statuses.find(s => s.id === id)!;
  near(f.mid.o, [0, 0, 10]); near(f.tan.o, [10, 0, 0]); near(f.rim.o, [0, 0, 20]);
  assert.ok(Math.abs(f.up.o[2] - (20 - 3 * Math.sign(f.rim.n[2]))) < 1e-9);
  assert.equal(st("bad").code, "E-PLN-MORE");
  // the same plane through the old way of storing it
  const old: PlaneFeature = { id: "turn", type: "plane", name: "turn", base: { std: "XZ" }, mode: "angle", offset: { v: 0 }, angle: { v: Math.PI / 6 }, about: { std: "Z" } };
  near(f.turn.n, m.evaluate(doc([old])).frames.turn.n);
  // two planes from an edge and faces name their parents
  assert.deepEqual(featureRefs(fs[4] as Feature).faces.sort(), ["e:end", side].sort());
  assert.deepEqual(featureRefs(fs[5]).features, ["rim"]);
});

test("simple planes stay stored as every version reads them", () => {
  const f: PlaneFeature = { id: "p", type: "plane", name: "p", base: { std: "XY" }, mode: "offset", offset: { v: 10 }, flip: true };
  const yes = () => true;
  assert.deepEqual(planeItems(f), [{ plane: { std: "XY" }, how: "offset", flip: true }]);
  const g = structuredClone(f); setPlaneItems(g, planeItems(f), yes); assert.deepEqual(g, f);
  setPlaneItems(g, [{ plane: { std: "XY" }, how: "angle" }, { line: { std: "X" }, how: "coincident" }], yes);
  assert.equal(g.mode, "angle"); assert.deepEqual(g.about, { std: "X" }); assert.equal(g.flip, undefined);
  assert.deepEqual(planeItems(g).map(i => i.how), ["angle", "coincident"]);
  setPlaneItems(g, [{ plane: { std: "XY" }, how: "parallel" }, { point: { point: "q" }, how: "coincident" }], yes);
  assert.equal(g.mode, "refs"); assert.equal(planeItems(g).length, 2);
});
