// Every fault found in the assembly mates check of 2026-12-28 (list tests/assembly-mates-tests.md in the project files),
// against hand values: pure geometry, no kernel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { alignField, mateDefaults, solve, tangentSides, typesFor, type Geo } from "../../src/asm/solver";
import { solveAsm } from "../../src/asm/solveAsm";
import { applySolved, expandPatterns, solveView } from "../../src/asm/patterns";
import { usersOf } from "../../src/asm/planes";
import { applyDir, applyPoint, compose, IDENTITY, rotation, translation } from "../../src/asm/math";
import type { AsmDoc, Component, Mate, Tf } from "../../src/asm/types";
import type { PartDoc, V3 } from "../../src/model/types";

const stub = { schema: 1, kind: "part", id: "x", name: "x", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features: [] } as unknown as PartDoc;
/** A plate 100 x 100 x 10 (top z 10) with a bore of radius 20, and a pin of radius 5, 40 long. */
const geos: Record<string, Record<string, Geo>> = {
  plate: { top: { k: "plane", p: [0, 0, 10], n: [0, 0, 1] }, side: { k: "plane", p: [50, 0, 0], n: [1, 0, 0] }, bore: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 20 } },
  pin: { side: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 5 }, end: { k: "plane", p: [0, 0, 40], n: [0, 0, 1] }, foot: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] }, ball: { k: "point", p: [0, 0, 0], r: 4 } },
};
const geo = (part: string, face: string) => geos[part.split("/").at(-1)!]?.[face] ?? null;
const q0 = translation([30, 7, 25]);
const entry = (name: string) => ({ name, file: `${name}.mcadprt`, doc: stub });
const doc = (mates: Mate[], tf: Tf = q0, more: Partial<AsmDoc> = {}): AsmDoc => ({
  schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 }, parts: { plate: entry("plate"), pin: entry("pin") },
  components: [{ id: "p", name: "plate<1>", part: "plate", tf: IDENTITY, fixed: true }, { id: "q", name: "pin<1>", part: "pin", tf }], mates, ...more,
});
const mate = (type: Mate["type"], a: string, b: string, more: Partial<Mate> = {}): Mate => ({ id: `m${type}${a}${b}`, name: type, type, a: { comp: "p", face: a }, b: { comp: "q", face: b }, ...more });
const run = (d: AsmDoc, more = {}) => solveAsm({ doc: d, geo, size: 100, ...more });
const near = (a: readonly number[], b: readonly number[], eps = 1e-4) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < eps), `${a} is not ${b}`);
const up = (t: Tf) => applyDir(t, [0, 0, 1]);

test("the way round counts for Concentric, Parallel, Limit distance and two axes; without one either holds", () => {
  for (const m of [mate("concentric", "bore", "side"), mate("parallel", "top", "end"), mate("limitdist", "top", "end", { min: 0, max: 500 }), mate("coincident", "bore", "side"), mate("distance", "bore", "side", { value: 12 })]) {
    const free = run(doc([m])), same = run(doc([{ ...m, way: "aligned" }])), over = run(doc([{ ...m, way: "anti" }]));
    assert.ok(free.ok && same.ok && over.ok, m.type);
    near(up(free.tfs.q), [0, 0, 1]); near(up(same.tfs.q), [0, 0, 1]); near(up(over.tfs.q), [0, 0, -1]);
    // An `align` stored by an older version for these mates still says nothing.
    near(up(run(doc([{ ...m, align: "anti" }])).tfs.q), [0, 0, 1]);
  }
});

test("alignField: only pairs with a way round have one", () => {
  const pl = geos.plate.top, ax = geos.pin.side, ball = geos.pin.ball;
  assert.equal(alignField("coincident", pl, pl), "align");
  assert.equal(alignField("coincident", pl, ax), null);
  assert.equal(alignField("concentric", ax, ax), "way");
  assert.equal(alignField("parallel", pl, ax), null);
  assert.equal(alignField("tangent", pl, ax), "way");
  assert.equal(alignField("tangent", ax, ax), null);
  assert.equal(alignField("coincident", ball, pl), null);
});

test("Tangent: the picked side of a flat face, and a roller inside a bore", () => {
  const flat = (way?: "aligned" | "anti", z = 30) => run(doc([mate("tangent", "top", "side", { way })], compose(translation([0, 0, z]), rotation([0, 0, 0], [0, 1, 0], Math.PI / 2))));
  assert.ok(Math.abs(flat().tfs.q[11] - 15) < 1e-4);
  assert.ok(Math.abs(flat("aligned", 8).tfs.q[11] - 15) < 1e-4, "in front of the face, although the pin starts behind it");
  assert.ok(Math.abs(flat("anti").tfs.q[11] - 5) < 1e-4);
  // Bore radius 20, roller radius 5: the axes are 25 apart from outside, 15 from inside.
  const off = (t: Tf) => Math.hypot(t[3], t[7]);
  const out = run(doc([mate("tangent", "bore", "side")])), ins = run(doc([mate("tangent", "bore", "side", { flip: true })]));
  assert.ok(out.ok && ins.ok);
  assert.ok(Math.abs(off(out.tfs.q) - 25) < 1e-4); assert.ok(Math.abs(off(ins.tfs.q) - 15) < 1e-4);
  assert.equal(tangentSides(geos.plate.bore, geos.pin.side), "inside");
  assert.equal(tangentSides(geos.pin.side, geos.pin.side), null);
  const at = (x: number): Geo => ({ k: "axis", p: [x, 0, 0], d: [0, 0, 1], r: 5 });
  assert.equal(mateDefaults("tangent", geos.plate.bore, at(14)).flip, true);
  assert.equal(mateDefaults("tangent", geos.plate.bore, at(26)).flip, undefined);
  // A ball of radius 4 rolling in the bore.
  const b = run(doc([mate("tangent", "bore", "ball", { flip: true })]));
  assert.ok(b.ok && Math.abs(off(b.tfs.q) - 16) < 1e-4);
});

test("Angle between an axis and a flat face: 0° lies along it, 90° stands on it", () => {
  assert.ok(typesFor(geos.plate.top, geos.pin.side).includes("angle"));
  const d = mateDefaults("angle", geos.plate.top, geos.pin.side);
  assert.ok(Math.abs(d.value! - Math.PI / 2) < 1e-9 && !d.flip);
  for (const [deg, flip] of [[0, false], [30, false], [30, true], [75, false]] as const) {
    const r = run(doc([mate("angle", "top", "side", { value: (deg * Math.PI) / 180, flip })], compose(q0, rotation([0, 0, 0], [1, 0, 0], 0.4))));
    assert.ok(r.ok, `${deg}`);
    assert.ok(Math.abs(up(r.tfs.q)[2] - (flip ? -1 : 1) * Math.sin((deg * Math.PI) / 180)) < 1e-6, `${deg} ${flip} ${up(r.tfs.q)}`);
  }
});

test("Angle: −30° from parallel faces turns the other way than +30° about its axis", () => {
  const at = (v: number) => run(doc([mate("angle", "top", "end", { value: v, about: [0, 1, 0] })]));
  const a = at(Math.PI / 6), b = at(-Math.PI / 6);
  assert.ok(a.ok && b.ok);
  near(up(a.tfs.q), [0.5, 0, Math.sqrt(3) / 2]); near(up(b.tfs.q), [-0.5, 0, Math.sqrt(3) / 2]);
});

test("Gear 20:13 keeps its ratio through ten turns, solved step by step like a drag or a motor", () => {
  const ratio = 20 / 13, wheel = (id: string, x: number): Component => ({ id, name: id, part: "pin", tf: translation([x, 0, 0]) });
  const hinge = (id: string, x: number): Mate[] => [{ id: `c${id}`, name: "", type: "distance", a: { comp: "p", face: "bore" }, b: { comp: id, face: "side" }, value: x }, { id: `f${id}`, name: "", type: "coincident", a: { comp: "p", face: "top" }, b: { comp: id, face: "foot" }, align: "anti" }];
  const A = translation([30, 0, 10]), B = translation([63, 0, 10]);
  const gear: Mate = { id: "g", name: "Gear1", type: "gear", a: { comp: "a", face: "side" }, b: { comp: "b", face: "side" }, ratio, t0: [A, B] };
  const spin = (c: string, x: number, u: number): Mate => ({ id: `r${c}`, name: "", type: "lock", a: { comp: "p", face: "" }, b: { comp: c, face: "" }, rel: compose(translation([x, 0, 10]), rotation([0, 0, 0], [0, 0, 1], u)) });
  const d0: AsmDoc = { ...doc([]), components: [{ id: "p", name: "plate", part: "plate", tf: IDENTITY, fixed: true }, { ...wheel("a", 30), tf: A }, { ...wheel("b", 63), tf: B }], mates: [...hinge("b", 63), gear] };
  let tfs: Record<string, Tf> = { p: IDENTITY, a: A, b: B };
  const step = Math.PI / 5;
  let turned = 0, last = 0;
  for (let k = 1; k <= 100; k++) {
    const r = solve({ doc: d0, geo, size: 100, dof: false, start: tfs, extra: [spin("a", 30, k * step)] });
    assert.ok(r.ok, `step ${k}`);
    tfs = r.tfs;
    // b's own turn, unwrapped from step to step: −ratio × a's.
    const now = Math.atan2(tfs.b[4], tfs.b[0]);
    let dt = now - last; dt -= 2 * Math.PI * Math.round(dt / (2 * Math.PI)); last = now; turned += dt;
    assert.ok(Math.abs(turned + ratio * k * step) < 1e-3, `step ${k}: b turned ${turned}, not ${-ratio * k * step}`);
  }
});

test("a mate of a suppressed component rests: no error, and it holds again when the component comes back", () => {
  const m = mate("concentric", "bore", "side"), d = doc([m]);
  d.components[1].suppressed = true;
  const r = run(d);
  assert.deepEqual([r.ok, r.missing, r.bad, r.asleep], [true, [], [], [m.id]]);
  delete d.components[1].suppressed;
  assert.deepEqual(run(d).asleep, []);
});

/** A sub-assembly: the pin standing at x = 40 inside it, turned over, beside a second pin at the origin. */
const sub = (): AsmDoc => ({ ...doc([]), id: "s", parts: { pin: entry("pin") }, components: [{ id: "k", name: "pin<1>", part: "pin", tf: IDENTITY, fixed: true }, { id: "j", name: "pin<2>", part: "pin", tf: compose(translation([40, 0, 0]), rotation([0, 0, 0], [1, 0, 0], Math.PI)) }] });

test("a face inside a rigid sub-assembly takes a mate: the whole sub-assembly moves to it", () => {
  const d = doc([], q0);
  d.parts.S = { name: "S", file: "s.mcadasm", doc: stub, asm: sub() };
  d.components.push({ id: "S1", name: "S<1>", part: "S", tf: translation([5, 5, 5]) });
  d.mates = [{ id: "i", name: "Concentric1", type: "concentric", a: { comp: "p", face: "bore" }, b: { comp: "S1/j", face: "side" } }, { id: "f", name: "Coincident1", type: "coincident", a: { comp: "p", face: "top" }, b: { comp: "S1/k", face: "foot" }, align: "anti" }];
  const r = run(solveView(d));
  assert.ok(r.ok, JSON.stringify([r.bad, r.missing]));
  // The inner pin's place in the sub-assembly (40, 0, 0) is on the bore's axis; the other pin stands on the plate.
  const p = applyPoint(r.tfs.S1, [40, 0, 0]);
  near([p[0], p[1]], [0, 0]); near([r.tfs.S1[11]], [10]);
  assert.equal(r.dof.S1, 1);
  // Two levels down.
  const top = { ...doc([]), id: "t", parts: { S: d.parts.S }, components: [{ id: "S1", name: "S", part: "S", tf: translation([0, 100, 0]) }] };
  d.parts.T = { name: "T", file: "t.mcadasm", doc: stub, asm: top };
  d.components.push({ id: "T1", name: "T", part: "T", tf: IDENTITY });
  d.mates = [{ id: "i", name: "", type: "concentric", a: { comp: "p", face: "bore" }, b: { comp: "T1/S1/j", face: "side" } }];
  const r2 = run(solveView(d));
  assert.ok(r2.ok, JSON.stringify(r2.missing));
  const p2 = applyPoint(r2.tfs.T1, [40, 100, 0]);
  near([p2[0], p2[1]], [0, 0]);
});

test("a pattern's copy takes a mate, and the mated part follows it when the seed moves", () => {
  const d = doc([], q0);
  d.components.push({ id: "r", name: "pin<9>", part: "pin", tf: translation([0, 80, 0]) });
  d.patterns = [{ id: "P", name: "Pattern1", kind: "linear", seeds: ["q"], dir: { comp: "p", face: "side" }, count: 3, spacing: 25 } as unknown as NonNullable<AsmDoc["patterns"]>[number]];
  const world = (d: AsmDoc) => (ref: { comp: string; face: string }) => { const c = d.components.find(x => x.id === ref.comp)!, g = geo(c.part, ref.face)!; return g.k === "plane" ? { ...g, p: applyPoint(c.tf, g.p) as V3 } : g; };
  const copies = (d: AsmDoc) => new Map(expandPatterns(d, world(d)).doc.components.map(c => [c.id, c]));
  d.mates = [{ id: "c", name: "", type: "distance", a: { comp: "p", face: "side" }, b: { comp: "q", face: "side" }, value: 10 }, { id: "i", name: "", type: "concentric", a: { comp: "P~q~2", face: "side" }, b: { comp: "r", face: "side" } }];
  const r = solveAsm({ doc: solveView(d), geo, size: 100 }, copies);
  assert.ok(r.ok, JSON.stringify([r.bad, r.missing]));
  near([r.tfs.q[3]], [60]);
  // The second copy stands 50 mm further along X than the seed, wherever the seed went.
  near([r.tfs.r[3], r.tfs.r[7]], [110, 7]);
  assert.deepEqual(solveAsm({ doc: solveView(d), geo, size: 100 }).missing, ["i"], "without the copies the mate is missing, not wrong");
});

test("deleting a component takes the mates that only use it as a third or fourth reference, or inside it", () => {
  const d = doc([]);
  d.mates = [{ ...mate("symmetric", "side", "side"), id: "s", c: { comp: "z", face: "top" } }, { ...mate("concentric", "bore", "side"), id: "n", b: { comp: "z/j", face: "side" } }, mate("parallel", "top", "end")];
  assert.deepEqual(usersOf(d, r => r.comp.split("/")[0] === "z").mates, ["s", "n"]);
});

test("Symmetric takes two points", () => {
  const d = doc([]);
  d.components.push({ id: "r", name: "pin<2>", part: "pin", tf: translation([-20, 50, 3]) });
  d.mates = [{ id: "s", name: "", type: "symmetric", a: { comp: "r", face: "ball" }, b: { comp: "q", face: "ball" }, c: { comp: "p", face: "side" } }, { id: "l", name: "", type: "lock", a: { comp: "p", face: "" }, b: { comp: "r", face: "" }, rel: translation([-20, 50, 3]) }];
  const r = run(d);
  assert.ok(r.ok);
  applySolved(d, r.tfs);
  near(applyPoint(d.components[1].tf, [0, 0, 0]), [120, 50, 3]);
});
