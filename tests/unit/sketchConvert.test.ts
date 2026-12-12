// Convert Entities from faces and sketches (1.937.0): a face's edges as loops (outer first), Inner loops off keeps
// only the outline, and a curve converted from an earlier sketch follows that sketch on every rebuild.
import { test } from "node:test";
import assert from "node:assert/strict";
import { edgeLoops, loopOf, pickedEdges, sketchEntEdge, type ConvItem } from "../../src/sketch/convert";
import { lineEdge, circleEdge } from "../../src/sketch/silhouette";
import { projectEdge, type ModelEdge } from "../../src/sketch/external";
import { featureRefs } from "../../src/model/doc";
import { Modeller } from "../../src/kernel/model";
import type { Feature, Frame, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const XY: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] } as Frame;

/** R1: the top face of a 100 × 60 plate at z 10 with two Ø10 holes. */
function plateTop(): ModelEdge[] {
  const c: V3[] = [[-50, -30, 10], [50, -30, 10], [50, 30, 10], [-50, 30, 10]];
  return [
    lineEdge(c[0], c[1]), circleEdge([-25, 0, 10], [0, 0, 1], 5), lineEdge(c[1], c[2]),
    lineEdge(c[2], c[3]), circleEdge([25, 0, 10], [0, 0, 1], 5), lineEdge(c[3], c[0]),
  ];
}

test("edge loops: the outline first, then one loop per hole", () => {
  const loops = edgeLoops(plateTop());
  assert.equal(loops.length, 3);
  assert.equal(loops[0].length, 4);
  assert.ok(loops[0].every(e => e.type === "line"));
  assert.deepEqual(loops.slice(1).map(l => l.map(e => e.type)), [["circle"], ["circle"]]);
  // Select chain: an edge's loop.
  const es = plateTop();
  assert.equal(loopOf(es, es[2]).length, 4);
  assert.equal(loopOf(es, es[1]).length, 1);
});

test("picked edges: Inner loops off keeps the outline, the same edge picked twice counts once", () => {
  const loops = edgeLoops(plateTop()).map(l => l.map(ed => ({ ed, ref: null })));
  const face: ConvItem = { key: "f:1", kind: "face", label: "Face", loops };
  const edge: ConvItem = { key: "e:1", kind: "edge", label: "Edge", loops: [[loops[0][0]]] };
  assert.equal(pickedEdges([face], true).length, 6);
  assert.equal(pickedEdges([face], false).length, 4);
  assert.equal(pickedEdges([face, edge], true).length, 6);
  // Every one projects onto a sketch parallel to the face.
  assert.ok(pickedEdges([face], true).every(p => projectEdge(p.ed, XY)));
});

const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const rect = (id: string, w: number, h: number): SketchFeature => ({ id, type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
  ents: [P("a", 0, 0), P("b", w, 0), P("c", w, h), P("d", 0, h),
    { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" }] });

test("a sketch curve as a 3D edge: lines, circles and arcs keep their kind", () => {
  const sk = rect("s1", 100, 60);
  sk.ents.push(P("o", 10, 10), { id: "ci", t: "circle", c: "o", r: 4 }, P("p", 50, 30), P("q", 60, 30), P("r", 50, 40), { id: "ar", t: "arc", c: "p", a: "q", b: "r" });
  const up: Frame = { o: [0, 0, 20], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] } as Frame;
  const l = sketchEntEdge(sk, "l2", up)!;
  assert.equal(l.type, "line");
  assert.deepEqual(l.start, [100, 0, 20]);
  const c = sketchEntEdge(sk, "ci", up)!;
  assert.equal(c.type, "circle");
  assert.equal(c.radius, 4);
  assert.equal(sketchEntEdge(sk, "ar", up)!.type, "arc");
  assert.equal(sketchEntEdge(sk, "nope", up), null);
});

/** R5: Sketch1's rectangle converted into Sketch2 on a plane 10 above, extruded 5. */
function converted(w: number, h: number): Feature[] {
  const s2 = rect("s2", 100, 60);
  s2.name = "Sketch2";
  s2.plane = { plane: "p1" };
  s2.rels = ["l1", "l2", "l3", "l4"].map((l, i) => ({ id: `r${i}`, t: "fix", e: [l], ext: { faces: ["", ""], sk: { sketch: "s1", ent: l } } }));
  return [
    rect("s1", w, h),
    { id: "p1", type: "plane", name: "Plane1", base: { std: "XY" }, mode: "offset", offset: { v: 10 } } as Feature,
    s2,
    { id: "e1", type: "extrude", name: "Extrude1", sketch: "s2", op: "boss", end: "blind", depth: { v: 5 } } as Feature,
  ];
}
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });

test("converted sketch curves follow their sketch (R5)", async () => {
  assert.deepEqual(featureRefs(converted(100, 60)[2]).features, ["p1", "s1"]);
  const m = new Modeller(await occ());
  let r = m.evaluate(doc(converted(100, 60)));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  assert.ok(Math.abs(m.props(r.body!).volume - 30000) < 1e-6);
  // Sketch1 grows to 120 × 70: the copy and the boss follow.
  r = m.evaluate(doc(converted(120, 70)));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  assert.ok(Math.abs(m.props(r.body!).volume - 42000) < 1e-6, `${m.props(r.body!).volume}`);
  const moved = r.sketches?.s2 as SketchFeature;
  assert.ok(moved);
  const c = moved.ents.find(e => e.id === "c");
  assert.ok(c?.t === "point" && Math.abs(c.x - 120) < 1e-9 && Math.abs(c.y - 70) < 1e-9);
  assert.ok(!moved.rels.some(x => x.dangling));
  // The source curve deleted: the copies dangle and stay where they were.
  const fs = converted(120, 70);
  (fs[0] as SketchFeature).ents = (fs[0] as SketchFeature).ents.filter(e => e.id !== "l2");
  r = m.evaluate(doc(fs));
  const d = r.sketches?.s2 as SketchFeature | undefined;
  assert.ok(d?.rels.some(x => x.id === "r1" && x.dangling));
});
