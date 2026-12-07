// Flow analysis: which holes of a real part are offered as openings (FRS-flow FR-FSTU-010/014). Parts built by
// the kernel: a plate with drilled holes and a port, a blind hole, a shaft with a cross hole.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { simGeometry } from "../../src/kernel/simgeo";
import { faceLids, lidAt, lidRound, lidThrough, lidWithin, type LidLoop } from "../../src/flow/lids";
import type { Feature, PartDoc, SketchEnt, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";

const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "t", name: "p", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const rect = (id: string, x0: number, y0: number, x1: number, y1: number): SketchEnt[] => [
  { id: `${id}a`, t: "point", x: x0, y: y0 }, { id: `${id}b`, t: "point", x: x1, y: y0 }, { id: `${id}c`, t: "point", x: x1, y: y1 }, { id: `${id}d`, t: "point", x: x0, y: y1 },
  { id: `${id}1`, t: "line", a: `${id}a`, b: `${id}b` }, { id: `${id}2`, t: "line", a: `${id}b`, b: `${id}c` }, { id: `${id}3`, t: "line", a: `${id}c`, b: `${id}d` }, { id: `${id}4`, t: "line", a: `${id}d`, b: `${id}a` },
] as SketchEnt[];
const circle = (id: string, x: number, y: number, r: number): SketchEnt[] => [{ id: `${id}p`, t: "point", x, y }, { id, t: "circle", c: `${id}p`, r }] as SketchEnt[];
const sketch = (id: string, plane: "XY" | "XZ", ents: SketchEnt[]): SketchFeature => ({ id, type: "sketch", name: id, plane: { std: plane }, rels: [], dims: [], ents });

async function build(features: Feature[]) {
  const oc = await occ(), m = new Modeller(oc), r = m.evaluate(doc(features));
  assert.ok(r.body, JSON.stringify(r.status));
  const geo = simGeometry(oc, r.body!.shape, r.body!.faces, 0.01, 0.05), names = r.body!.names;
  const size = Math.hypot(geo.hi[0] - geo.lo[0], geo.hi[1] - geo.lo[1], geo.hi[2] - geo.lo[2]);
  const all: { f: number; l: LidLoop }[] = [];
  names.forEach((_, f) => { for (const l of faceLids(geo.tris, geo.face, f, size).lids) all.push({ f, l }); });
  return { geo, names, size, all };
}

test("plate with two drilled holes and a square port: every mouth is offered, the outside is not", async () => {
  const sk = sketch("s1", "XY", [...rect("o", -30, -20, 30, 20), ...circle("h1", -15, 0, 5), ...circle("h2", 5, 8, 2), ...rect("q", 12, -10, 22, 0)]);
  const { geo, names, size, all } = await build([sk, { id: "f1", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } } as Feature]);
  const top = names.indexOf("f1:end"), tl = faceLids(geo.tris, geo.face, top, size);
  assert.ok(tl.flat && tl.lids.length === 3, `top lids ${tl.lids.length}`);
  // a click near the small hole takes it, not the big one
  const small = lidAt(geo.tris, geo.face, top, [8, 8, 20], size)!;
  assert.ok(Math.abs(small.r - 2) < 0.05 && lidRound(small) && small.n[2] > 0.99);
  const port = lidAt(geo.tris, geo.face, top, [17, 1, 20], size)!;
  assert.ok(!lidRound(port) && Math.abs(port.area - 100) < 0.5, `port ${port.area}`);
  // outer side faces offer nothing; each bore wall offers its two ends
  for (let f = 0; f < names.length; f++) {
    const fl = faceLids(geo.tris, geo.face, f, size);
    if (fl.flat && f !== top && names[f] !== "f1:start") assert.equal(fl.lids.length, fl.lids.filter(l => Math.abs(l.area - 100) < 0.5).length, `side face ${names[f]} offers ${fl.lids.length}`);
  }
  assert.equal(all.filter(a => Math.abs(a.l.r - 5) < 0.05).length, 4, "big hole: two mouths from the flat faces, two from its wall");
  // looking straight down into the big hole: the top mouth is the one the ray passes first
  const lids = all.map(a => a.l), k = lidThrough(lids, [-15, 1, 100], [0, 0, -1]);
  assert.ok(k >= 0 && Math.abs(lids[k].o[2] - 20) < 1e-6 && Math.abs(lids[k].r - 5) < 0.05);
  // a ray onto solid top (stopped there) passes no mouth
  assert.equal(lidThrough(lids, [-28, 18, 100], [0, 0, -1], 80), -1);
});

test("tube: the outside wall is not an opening", async () => {
  const sk = sketch("s1", "XY", [...circle("ko", 0, 0, 10), ...circle("ki", 0, 0, 6)]);
  const { all } = await build([sk, { id: "f1", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 40 } } as Feature]);
  assert.ok(all.length > 0 && all.every(a => Math.abs(a.l.r - 6) < 0.05), all.map(a => a.l.r.toFixed(2)).join(" "));
});

test("blind hole: its mouth is offered, its floor is not", async () => {
  const sk = sketch("s1", "XY", rect("o", -20, -20, 20, 20)), s2: SketchFeature = { ...sketch("s2", "XY", circle("h", 0, 0, 4)), plane: { face: { name: "f1:end" } } as never };
  const { all } = await build([sk, { id: "f1", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } } as Feature,
    s2, { id: "f2", type: "extrude", name: "C", sketch: "s2", op: "cut", end: "blind", depth: { v: 12 } } as Feature]);
  assert.ok(all.length >= 1 && all.every(a => Math.abs(a.l.o[2] - 20) < 1e-6), all.map(a => a.l.o[2].toFixed(2)).join(" "));
});

test("cross hole in a round shaft: its saddle mouths are counted as curved, none is offered", async () => {
  const sk = sketch("s1", "XY", circle("k", 0, 0, 10)), s2 = sketch("s2", "XZ", circle("h", 0, 20, 3));
  const { geo, names, size, all } = await build([sk, { id: "f1", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 40 } } as Feature,
    s2, { id: "f2", type: "extrude", name: "C", sketch: "s2", op: "cut", end: "through2", depth: { v: 10 } } as Feature]);
  assert.equal(all.length, 0, all.map(a => `${names[a.f]} r ${a.l.r.toFixed(2)}`).join("; "));
  const curved = names.map((_, f) => faceLids(geo.tris, geo.face, f, size).curved.length).reduce((a, b) => a + b, 0);
  assert.equal(curved, 4, "two on the bore, the same two seen from the shaft's outside");
});

test("a lid grown by a margin covers that margin all round, a long slot's long sides too", () => {
  // a 340 × 120 slot on the plane x = 280 (the fan test chamber's outlet): its plate reaches 3 mm past every side
  const pts = new Float64Array([280, -170, 20, 280, 170, 20, 280, 170, 140, 280, -170, 140]);
  const l = { o: [280, 0, 80] as [number, number, number], n: [1, 0, 0] as [number, number, number], r: Math.hypot(170, 60), area: 340 * 120, pts };
  const on = lidWithin(l), plate = lidWithin(l, 3);
  assert.ok(on(280, 0, 80) && on(280, 169, 139) && !on(280, 0, 141) && !on(280, 171, 80));
  for (const [y, z] of [[0, 142.5], [0, 17.5], [-166, 142.5], [172.5, 80], [-172.5, 30], [172, 142], [-172, 18]]) assert.ok(plate(280, y, z), `covered at ${y}, ${z}`);
  for (const [y, z] of [[0, 143.5], [0, 16.5], [173.5, 80], [-173.5, 80], [172.5, 142.5]]) assert.ok(!plate(280, y, z), `open at ${y}, ${z}`);
});
