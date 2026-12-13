// Matching holes (FR-ASM-031): the holes a part mated into one hole would also go into.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { partRefs } from "../../src/asm/refGeo";
import { partHoles, matchingHoles, featureOf, swapRef, usedFaces } from "../../src/asm/similarHoles";
import type { Feature, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const rect = (id: string, w: number, h: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  return { id, type: "sketch", name: id, plane: { std: "XY" }, rels: [], dims: [], ents: [P("1", -w / 2, -h / 2), P("2", w / 2, -h / 2), P("3", w / 2, h / 2), P("4", -w / 2, h / 2),
    { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` }, { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` }] };
};
const top = { face: { name: "f1:end" } } as never, bottom = { face: { name: "f1:start" } } as never;
const hole = (id: string, name: string, plane: never, pts: [number, number][], dia: number, end = "through", depth = 0) =>
  ({ id, type: "hole", name, plane, pts, kind: "simple", diameter: { v: dia }, end, depth: { v: depth } }) as unknown as Feature;
const part = (more: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "Plate", units: { length: "mm", decimals: 2 }, props: {}, rollback: null,
  features: [rect("s1", 100, 60), { id: "f1", type: "extrude", name: "Base", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } } as Feature, ...more] } as PartDoc);

async function build(d: PartDoc) {
  const m = new Modeller(await occ());
  const r = m.evaluate(d);
  assert.ok(r.body, JSON.stringify(r.statuses));
  const data = analyzeMesh(m.mesh(r.body!, d.name, [0.7, 0.7, 0.7]) as never), names = r.body!.names;
  const id = (p: V3) => p, holes = partHoles(data, names, id, id), geo = partRefs(data, names, id, id);
  return { holes, geo, types: new Map(d.features.map(f => [f.id, f.type] as [string, string])) };
}
const at = (holes: ReturnType<typeof partHoles>, x: number, y: number) => {
  const h = holes.find(q => Math.hypot(q.p[0] - x, q.p[1] - y) < 1e-3);
  assert.ok(h, `no hole at ${x}, ${y}: ${holes.map(q => q.p.map(v => v.toFixed(1)).join(",")).join(" ")}`);
  return h!;
};

test("R1: same feature and same face, larger hole and blind hole from below left out", async () => {
  const d = part([
    hole("h1", "Hole1", top, [[-30, -15], [30, -15], [-30, 15], [30, 15]], 6.6),
    hole("h2", "Hole2", top, [[0, -20], [0, 20]], 6.6),
    hole("h3", "Hole3", top, [[15, 0]], 9),
    hole("h4", "Hole4", bottom, [[-15, 0]], 6.6, "blind", 10),
  ]);
  const b = await build(d);
  // Holes are found and shafts are not: 4 + 2 + 1 + 1.
  assert.equal(b.holes.length, 8);
  const seed = at(b.holes, -30, -15);
  const seat = [...b.geo].find(([n, g]) => g.k === "plane" && !n.startsWith("@") && Math.abs(g.p[2] - 20) < 1e-6 && g.n[2] > 0.99)![0];
  const t0 = performance.now();
  const m = matchingHoles({ holes: b.holes, geo: b.geo, hole: seed.face, seat, used: new Set(), types: b.types, size: 120 });
  const ms = performance.now() - t0;
  assert.equal(m.length, 5, JSON.stringify(m));
  assert.equal(m.filter(x => x.why === "feature").length, 3);
  for (const x of m) { assert.equal(x.seat, seat); assert.ok(Math.abs(x.shift[2]) < 1e-6); }
  // Shifts take the part from (−30, −15) to each hole centre.
  const ends = m.map(x => [x.shift[0] - 30, x.shift[1] - 15].map(v => Math.round(v * 1e3) / 1e3).join(",")).sort();
  assert.deepEqual(ends, ["-30,15", "0,-20", "0,20", "30,-15", "30,15"].sort());
  assert.ok(ms < 50, `${ms} ms`);
  // R5: a hole a mate already uses is left out.
  const used = usedFaces([at(b.holes, 30, 15).face, "@e:x|y"]);
  assert.equal(matchingHoles({ holes: b.holes, geo: b.geo, hole: seed.face, seat, used, types: b.types, size: 120 }).length, 4);
  // Without a seat only the same feature's holes, at the same depth.
  const free = matchingHoles({ holes: b.holes, geo: b.geo, hole: seed.face, at: [-30, -15, 12], used: new Set(), types: b.types, size: 120 });
  assert.equal(free.length, 3);
  for (const x of free) assert.ok(Math.abs(x.shift[2]) < 1e-6);
});

test("R2: pattern copies of a hole belong to its feature", async () => {
  const d = part([
    hole("h1", "Hole1", top, [[-30, 0]], 6.6),
    { id: "p1", type: "lpattern", name: "LP", features: ["h1"], dir: { edge: { faces: ["f1:side:s1l1", "f1:end"] } }, spacing: { v: 15 }, count: 4 } as unknown as Feature,
  ]);
  const b = await build(d);
  assert.equal(b.holes.length, 4);
  const seed = b.holes.find(h => !h.face.startsWith("p1"))!;
  assert.equal(featureOf("p1:i1s0:h1:h0:1", b.types), "h1");
  const m = matchingHoles({ holes: b.holes, geo: b.geo, hole: seed.face, at: seed.p, used: new Set(), types: b.types, size: 120 });
  assert.equal(m.length, 3);
  assert.ok(m.every(x => x.why === "feature"));
});

test("swapping references", () => {
  const map = new Map([["h", "h2"], ["top", "top"]]);
  assert.equal(swapRef("h", map), "h2");
  assert.equal(swapRef("@e:h|top", map), "@e:h2|top");
  assert.equal(swapRef("other", map), null);
  assert.equal(featureOf("i1:f3", new Map([["i1", "import"]])), null);
});
