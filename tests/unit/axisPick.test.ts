// An axis from any round face or edge (Andrey 2026-12-28): a cone, a torus, a turned spline and a round edge give the
// pattern the same axis as the cylinder, and the outlines the page draws land where the kernel builds the copies.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { copyPlaces } from "../../src/model/copyPlaces";
import type { Feature, LineRef, PartDoc, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const P = (id: string, x: number, y: number, cons?: boolean): SkEnt => ({ id, t: "point", x, y, ...(cons ? { cons } : {}) });
const sketch = (id: string, plane: unknown, ents: SkEnt[]) => ({ id, type: "sketch", name: id, plane, rels: [], dims: [], ents }) as unknown as Feature;
const L = (id: string, a: string, b: string): SkEnt => ({ id, t: "line", a, b });
// A turned part on the line x = 30 of the XZ plane: a foot, a cone, a spline neck and a top, with a fillet round the foot.
const turned: Feature[] = [
  sketch("s1", { std: "XZ" }, [P("a", 30, 0), P("b", 60, 0), P("c", 60, 10), P("d", 50, 20), P("e", 40, 30), P("m", 44, 25), P("f", 40, 40), P("g", 30, 40), L("l1", "a", "b"), L("l2", "b", "c"), L("l3", "c", "d"), { id: "sp", t: "spline", pts: ["d", "m", "e"] } as unknown as SkEnt, L("l4", "e", "f"), L("l5", "f", "g"), L("ax", "g", "a")]),
  { id: "r1", type: "revolve", name: "Revolve1", sketch: "s1", op: "boss", axis: "ax", angle: { v: 2 * Math.PI } } as unknown as Feature,
  { id: "fl", type: "fillet", name: "Fillet1", radius: { v: 2 }, edges: [{ faces: ["r1:side:l1", "r1:side:l2"] }] } as unknown as Feature,
  sketch("s2", { std: "XY" }, [P("q", 50, 0), { id: "k", t: "circle", c: "q", r: 2 }]),
  { id: "c1", type: "extrude", name: "Cut1", sketch: "s2", op: "cut", end: "through", depth: { v: 0 }, flip: true } as unknown as Feature,
];
const pattern = (axis: LineRef): Feature => ({ id: "p1", type: "cpattern", name: "CirPattern1", features: ["c1"], axis, count: 5, angle: { v: 2 * Math.PI }, equal: true }) as unknown as Feature;

test("cylinder, cone, turned spline, torus and round edge: one axis", async () => {
  const oc = await occ();
  const run = (features: Feature[]) => { const m = new Modeller(oc); const r = m.evaluate({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming: 4 } as PartDoc); return { m, r }; };
  const base = run(turned);
  assert.ok(base.r.statuses.every(s => s.ok), JSON.stringify(base.r.statuses));
  const fillet = base.r.body!.names.find(n => n.startsWith("fl:"))!;
  const want = run([...turned, pattern({ face: { name: "r1:side:l4" } })]);
  const v = want.m.props(want.r.body!).volume;
  assert.ok(want.r.statuses.at(-1)!.ok, want.r.statuses.at(-1)!.message);
  for (const ref of [{ face: { name: "r1:side:l3" } }, { face: { name: "r1:side:sp" } }, { face: { name: fillet } }, { edge: { faces: ["r1:side:l4", "r1:side:l5"] } }] as LineRef[]) {
    const { m, r } = run([...turned, pattern(ref)]);
    assert.ok(r.statuses.at(-1)!.ok, `${JSON.stringify(ref)}: ${r.statuses.at(-1)!.message}`);
    assert.ok(Math.abs(m.props(r.body!).volume - v) < 1e-6 * v, JSON.stringify(ref));
    // A reference axis made from the same pick.
    const a = run([...turned, { id: "a1", type: "axis", name: "Axis1", ...("face" in ref ? { mode: "cylinder", face: ref.face } : { mode: "edge", edge: ref.edge }) } as unknown as Feature]);
    const fr = a.r.frames.a1;
    assert.ok(fr && Math.abs(Math.abs(fr.n[2]) - 1) < 1e-9 && Math.hypot(fr.o[0] - 30, fr.o[1]) < 1e-9, JSON.stringify(fr));
  }
});

test("outlined copies land where the kernel puts them", async () => {
  const oc = await occ();
  const spots = (f: Feature) => { const m = new Modeller(oc); return m.evaluate({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features: [...turned, f], rollback: null, naming: 4 } as PartDoc); };
  const geo = { line: (r?: LineRef) => (r?.std === "X" ? { o: [0, 0, 0] as V3, d: [1, 0, 0] as V3 } : r?.std === "Y" ? { o: [0, 0, 0] as V3, d: [0, 1, 0] as V3 } : { o: [30, 0, 0] as V3, d: [0, 0, 1] as V3 }), plane: () => ({ o: [30, 0, 0] as V3, n: [1, 0, 0] as V3 }) };
  for (const extra of [{}, { flip: true, skip: ["2"] }, { dir2: true, sym: true, count: 3, angle: { v: 1 } }, { dir2: true, count: 3, angle: { v: 1 }, equal: false, count2: 2, angle2: { v: 0.4 } }]) {
    const f = { ...pattern({ face: { name: "r1:side:l4" } }), ...extra } as never, r = spots(f), got = r.copies.p1.tf, here = copyPlaces(f, geo)!;
    // The kernel's axis may run the other way along the face: the outlines take theirs from the same face, so only here are both signs tried.
    const same = (a: number[][], b: number[][]) => a.length === b.length && a.every((m, i) => m.every((x, k) => Math.abs(x - b[i][k]) < 1e-6));
    const back = copyPlaces(f, { ...geo, line: () => ({ o: [30, 0, 0], d: [0, 0, -1] }) })!;
    assert.ok(same(got, here.map(q => q.m)) || same(got, back.map(q => q.m)), JSON.stringify(extra));
  }
  const lin = { id: "p1", type: "lpattern", name: "L", features: ["c1"], dir: { std: "X" }, count: 3, spacing: { v: -0 + 4 }, dir2: { std: "Y" }, count2: 2, spacing2: { v: 6 }, flip: true } as never;
  assert.deepEqual(copyPlaces(lin, geo)!.map(q => q.m.map(x => Math.round(x * 1e6) / 1e6 + 0)), spots(lin).copies.p1.tf.map(m => m.map(x => Math.round(x * 1e6) / 1e6 + 0)));
  const mir = { id: "p1", type: "mirror", name: "M", features: ["c1"], plane: { std: "YZ" } } as never;
  assert.deepEqual(copyPlaces(mir, { ...geo, plane: () => ({ o: [0, 0, 0], n: [1, 0, 0] }) })!.map(q => q.m.map(x => x + 0)), spots(mir).copies.p1.tf.map(m => m.map(x => x + 0)));
});
