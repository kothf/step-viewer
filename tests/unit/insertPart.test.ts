// Insert part with mates: hand values in /mnt/project-files/tests/insert-part-tests.md (IP rows).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { besideTf, newPartMate, partMateTypes, refInto } from "../../src/model/partMates";
import { bodyHash, holdsPart } from "../../src/model/partSource";
import { dependants } from "../../src/model/doc";
import { refreshExprs } from "../../src/model/params";
import { placeGeo } from "../../src/asm/solver";
import type { Feature, ImportFeature, PartDoc, PartMate, PlaneRef, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const doc = (id: string, features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id, name: id, units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming: 4 });
const circle = (id: string, x: number, y: number, r: number): SketchFeature => ({ id, type: "sketch", name: id, plane: { std: "XY" }, ents: [{ id: `${id}c`, t: "point", x, y }, { id: `${id}k`, t: "circle", c: `${id}c`, r } as SkEnt], rels: [], dims: [] });
const rect = (id: string, w: number, h: number): SketchFeature => {
  const c: [number, number][] = [[0, 0], [w, 0], [w, h], [0, h]];
  return { id, type: "sketch", name: id, plane: { std: "XY" }, ents: [...c.map(([x, y], i): SkEnt => ({ id: `p${i}`, t: "point", x, y })), ...c.map((_, i): SkEnt => ({ id: `l${i}`, t: "line", a: `p${i}`, b: `p${(i + 1) % 4}` }))], rels: [], dims: [] };
};
const ext = (id: string, sketch: string, o: Record<string, unknown>) => ({ id, type: "extrude", name: id, sketch, op: "boss", end: "blind", ...o }) as unknown as Feature;
const plate = (t = 10, hx = 30, hy = 20) => [rect("s", 100, 60), ext("e", "s", { depth: { v: t } }), circle("h", hx, hy, 6), ext("c", "h", { op: "cut", end: "through2", depth: { v: 1 } })];
const pin = (r = 10) => doc("pin", [circle("a", 0, 0, r), ext("head", "a", { depth: { v: 5 } }), circle("b", 0, 0, 6), ext("shaft", "b", { depth: { v: 20 }, flip: true })]);
const near = (a: number, b: number, tol = 1e-4) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);

/** The box of the inserted body's faces, and the whole result. */
async function rig() {
  const m = new Modeller(await occ());
  const insert = (src: PartDoc, o: Partial<ImportFeature> = {}): ImportFeature => {
    const body = m.evaluate(src).body!;
    return { id: "i", type: "import", name: "Pin", file: "pin.mcadprt", brep: m.brepText(body).brep, names: m.textNames(body), src: { id: src.id, hash: bodyHash(src) }, ...o };
  };
  const run = (features: Feature[]) => {
    const r = m.evaluate(doc("plate", features));
    const info = m.bodyInfo(r.body!, doc("plate", features)).find(b => b.key === "i");
    return { r, st: r.statuses.find(s => s.id === "i")!, box: info && m.props(info.part).box!, vol: m.props(r.body!).volume, at: r.placed.i };
  };
  return { m, insert, run };
}
const shaft: PartMate = { id: "m1", type: "concentric", a: { line: { face: { name: "i:shaft:side:bk" } } }, b: { line: { face: { name: "c:side:hk" } } } };
const seat = (o: Partial<PartMate> = {}): PartMate => ({ id: "m2", type: "coincident", align: "anti", a: { plane: { face: { name: "i:head:start" } } }, b: { plane: { face: { name: "e:end" } } }, ...o });

test("insert part: names of the source, and mates that seat a pin in a hole (IP-1…6)", async () => {
  const { insert, run } = await rig();
  const f = insert(pin());
  assert.ok(f.names!.includes("shaft:side:bk") && f.names!.includes("head:start"), f.names!.join());
  let g = run([...plate(), f]);
  near(g.vol, 62701.7664, 0.01);
  assert.equal(g.at.free, 6);
  near(g.box![0][2], -20); near(g.box![1][2], 5);
  g = run([...plate(), { ...f, tf: [1, 0, 0, 150, 0, 1, 0, 7, 0, 0, 1, 40], mates: [shaft, seat()] }]);
  assert.equal(g.st.ok, true); assert.equal(g.st.warning, undefined);
  const box = (b: [V3, V3] | undefined, x: number, y: number, z0: number, z1: number, r = 10) => { near(b![0][0], x - r); near(b![1][0], x + r); near(b![0][1], y - r); near(b![0][2], z0); near(b![1][2], z1); };
  box(g.box, 30, 20, -10, 15);
  assert.equal(g.at.free, 1);
  assert.deepEqual(g.at.slide, [false, false, false]);
  assert.deepEqual(run([...plate(), { ...f, mates: [shaft] }]).at.slide, [false, false, true]);
  assert.deepEqual(run([...plate(), { ...f, mates: [seat()] }]).at.slide, [true, true, false]);
  // Distance 3, the other way round, a thicker plate, a moved hole.
  box(run([...plate(), { ...f, mates: [shaft, seat({ type: "distance", value: { v: 3 } })] }]).box, 30, 20, -7, 18);
  box(run([...plate(), { ...f, mates: [shaft, seat({ align: "aligned" })] }]).box, 30, 20, 5, 30);
  box(run([...plate(16), { ...f, mates: [shaft, seat()] }]).box, 30, 20, -4, 21);
  box(run([...plate(10, 60, 40), { ...f, mates: [shaft, seat()] }]).box, 60, 40, -10, 15);
});

test("insert part: the source changes, its faces keep their names (IP-7)", async () => {
  const { m, insert, run } = await rig();
  const big = pin(12), f = insert(big, { mates: [shaft, seat()] });
  assert.notEqual(bodyHash(big), bodyHash(pin()));
  const rim = { id: "r", type: "fillet", name: "R", radius: { v: 1 }, edges: [{ faces: ["i:head:end", "i:head:side:ak"] }] } as Feature;
  const g = run([...plate(), f, rim]);
  assert.deepEqual(g.r.statuses.filter(s => !s.ok), []);
  near(m.props(m.evaluate(doc("p", [insert(big)])).body!).volume, 1440 * Math.PI, 0.01);
  near(g.box![0][0], 18); near(g.box![1][2], 15);
});

test("insert part: mates that fight, and one whose face is gone (IP-8, IP-9)", async () => {
  const { insert, run } = await rig();
  const tf = [1, 0, 0, 200, 0, 1, 0, 0, 0, 0, 1, 0], f = insert(pin(), { tf });
  let g = run([...plate(), { ...f, mates: [seat(), seat({ id: "m3", type: "distance", value: { v: 4 } })] }]);
  assert.equal(g.st.ok, true); assert.match(g.st.warning!, /cannot hold together/);
  assert.ok(g.at.bad.length); near(g.box![0][0], 190);
  g = run([...plate(), { ...f, mates: [shaft, seat({ b: { plane: { face: { name: "gone:end" } } } })] }]);
  assert.deepEqual(g.at.lost, ["m2"]); assert.match(g.st.warning!, /is gone: 2/);
  near(g.box![0][0], 20);
});

test("insert part: planes, edges, vertices and its own origin (IP-11), a value by a variable (IP-14)", async () => {
  const { insert, run } = await rig();
  const f = insert(pin());
  const std = (k: string) => ({ plane: { std: k } as PlaneRef });
  // Its own Top plane 25 above the part's, its axis on the plate's corner edge.
  const edge = { line: { edge: { faces: ["e:side:l0", "e:side:l3"] as [string, string] } } };
  let g = run([...plate(), { ...f, mates: [{ id: "x", type: "distance", a: std("XY"), b: std("XY"), value: { v: 25 }, flip: true }, { id: "y", type: "coincident", a: { line: { std: "Z" } }, b: edge }] }]);
  assert.equal(g.st.warning, undefined);
  near(g.box![0][0], -10); near(g.box![0][2], 5);
  g = run([...plate(), { ...f, mates: [{ id: "v", type: "coincident", a: { line: { std: "Z" } }, b: { point: { edge: { faces: ["e:end", "e:side:l1"], hint: [100, 30, 10] }, at: [100, 60, 10] } } }, seat()] }]);
  near((g.box![0][0] + g.box![1][0]) / 2, 100); near((g.box![0][1] + g.box![1][1]) / 2, 60);
  const d = doc("plate", [...plate(), { ...f, mates: [seat({ type: "distance", flip: true, value: { v: 0, expr: "gap*2" } })] }]);
  d.vars = [{ name: "gap", expr: "2", kind: "length" }] as PartDoc["vars"];
  assert.deepEqual(refreshExprs(d), []);
  near((d.features[4] as ImportFeature).mates![0].value!.v, 4);
});

test("insert part: a new mate starts as the parts lie, and picks go into the inserted part's coordinates", async () => {
  const tf = [0, -1, 0, 5, 1, 0, 0, 6, 0, 0, 1, 7], up = { k: "plane" as const, p: [0, 0, 10] as V3, n: [0, 0, 1] as V3 };
  const ga = placeGeo({ k: "plane", p: [0, 0, 0], n: [0, 0, -1] }, tf);
  assert.equal(partMateTypes(ga, up)[0], "coincident");
  assert.equal(newPartMate("m", "coincident", ga, up, tf, {}, {}).align, "anti");
  const d = newPartMate("m", "distance", ga, up, tf, {}, {});
  near(d.value!.v, 3);
  assert.deepEqual(refInto({ plane: { face: { name: "i:x", hint: [5, 7, 7] } } }, tf), { plane: { face: { name: "i:x", hint: [1, 0, 0] } } });
  assert.equal(besideTf([[-10, -10, -20], [10, 10, 5]], null), null);
  near(besideTf([[-10, -10, -20], [10, 10, 5]], [[0, 0, 0], [100, 60, 10]])![3], 125);
  assert.equal(besideTf([[200, 0, 0], [210, 5, 5]], [[0, 0, 0], [100, 60, 10]]), null);
});

test("insert part: no part inside itself (IP-16); deleting what a mate holds on to finds the inserted part", () => {
  const here = doc("plate", []), src = pin();
  assert.equal(holdsPart(src, here), false);
  assert.equal(holdsPart(here, here), true);
  src.features.push({ id: "q", type: "import", name: "q", file: "", brep: "", src: { id: "plate", hash: "" } });
  assert.equal(holdsPart(src, here), true);
  const d = doc("plate", [...plate(), { id: "i", type: "import", name: "Pin", file: "", brep: "", mates: [shaft, seat()] }]);
  assert.deepEqual(dependants(d, "c").map(f => f.id), ["i"]);
  const commented = pin(); commented.features[0].comment = "x";
  assert.equal(bodyHash(commented), bodyHash(pin()));
});
