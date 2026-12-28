// Cosmetic threads go along with patterns, mirrors and body copies (Andrey 2026-12-28: a circular pattern of a tapped
// hole left the copies without their thread), in the view and in drawings: both place them with `carryThreads`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { modelItems } from "../../src/drawing/items";
import { threadOwners } from "../../src/model/threads";
import { syncHoleSketches } from "../../src/model/holePos";
import type { EdgeRef, Feature, PartDoc, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const sketch = (id: string, plane: unknown, ents: SkEnt[]) => ({ id, type: "sketch", name: id, plane, rels: [], dims: [], ents }) as unknown as Feature;
const disc: Feature[] = [sketch("s1", { std: "XY" }, [P("c", 0, 0), { id: "k", t: "circle", c: "c", r: 60 }]), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } } as Feature];
const tapped = (pts: [number, number][]): Feature[] => [sketch("s2", { face: { name: "f1:end" } }, pts.map((p, i) => P(`q${i}`, ...p))), { id: "h1", type: "hole", name: "Hole1", sketch: "s2", pts: [], kind: "tapped", size: "M6", diameter: { v: 5 }, major: 6, end: "blind", depth: { v: 15 }, threadDepth: { v: 12 } } as unknown as Feature];
const cir = (o: object = {}): Feature => ({ id: "p1", type: "cpattern", name: "CirPattern1", features: ["h1"], axis: { std: "Z" }, count: 6, angle: { v: 2 * Math.PI }, equal: true, ...o }) as unknown as Feature;
const run = async (features: Feature[]) => {
  const oc = await occ(), m = new Modeller(oc);
  const doc = { schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, naming: 4 } as PartDoc;
  syncHoleSketches(doc);
  const r = m.evaluate(doc);
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  const edge = (ref: EdgeRef) => { const ci = new oc.BRepAdaptor_Curve_2(m.resolveEdge(r.body, ref)).Circle(), l = ci.Location(), d = ci.Axis().Direction(); return { c: [l.X(), l.Y(), l.Z()] as V3, ax: [d.X(), d.Y(), d.Z()] as V3, r: ci.Radius() }; };
  const sketches = Object.fromEntries(Object.entries(r.sketches)) as never;
  return { r, threads: modelItems({ ...doc, features: doc.features }, r.frames, sketches, edge, r.copies).threads };
};
const at = (ts: { c: V3 }[]) => ts.map(t => t.c.map(x => Math.round(x * 1000) / 1000 + 0));

test("a circular pattern of a tapped hole is threaded in every copy", async () => {
  const { threads } = await run([...disc, ...tapped([[40, 0]]), cir()]);
  assert.equal(threads.length, 6);
  for (const t of threads) { assert.ok(Math.abs(Math.hypot(t.c[0], t.c[1]) - 40) < 1e-9); assert.equal(t.c[2], 20); assert.equal(t.d, 6); assert.equal(t.L, 12); assert.equal(t.size, "M6"); }
  assert.equal(new Set(at(threads).map(String)).size, 6);
});

test("skipped instances have no thread, a mirror of the pattern threads both sides", async () => {
  const a = await run([...disc, ...tapped([[40, 0]]), cir({ skip: ["3"] })]);
  assert.equal(a.threads.length, 5);
  assert.ok(!at(a.threads).some(c => c[0] === -40));
  // Seed at 10°, 3 copies in 60°: its mirror in YZ has 3 more.
  const seed: [number, number][] = [[40 * Math.cos(0.17), 40 * Math.sin(0.17)]];
  const b = await run([...disc, ...tapped(seed), cir({ count: 3, angle: { v: 1 } }), { id: "m1", type: "mirror", name: "Mirror1", features: ["p1"], plane: { std: "YZ" } } as unknown as Feature]);
  assert.equal(b.threads.length, 6);
  for (const t of b.threads) assert.ok(b.threads.some(o => Math.abs(o.c[0] + t.c[0]) < 1e-9 && Math.abs(o.c[1] - t.c[1]) < 1e-9), String(t.c));
});

test("a linear pattern of a stud copies its Cosmetic thread, put on before or after the pattern", async () => {
  const stud: Feature[] = [sketch("s3", { face: { name: "f1:end" } }, [P("b", -30, 0), { id: "bk", t: "circle", c: "b", r: 4 }]), { id: "f2", type: "extrude", name: "Extrude2", sketch: "s3", op: "boss", end: "blind", depth: { v: 15 } } as Feature];
  const thread = { id: "t1", type: "thread", name: "Thread1", edge: { faces: ["f2:end", "f2:side:bk"], hint: [-26, 0, 35] }, diameter: { v: 6.8 }, length: { v: 10 }, size: "M8" } as unknown as Feature;
  const lin = { id: "p1", type: "lpattern", name: "LPattern1", features: ["f2"], dir: { std: "X" }, count: 3, spacing: { v: 20 } } as unknown as Feature;
  for (const list of [[...disc, ...stud, thread, lin], [...disc, ...stud, lin, thread]]) {
    const { threads } = await run(list);
    assert.deepEqual(at(threads), [[-30, 0, 35], [-10, 0, 35], [10, 0, 35]]);
  }
});

test("Move body takes a tapped hole's thread along, Copy body leaves one behind", async () => {
  const move = (copy: boolean) => ({ id: "mv", type: "movebody", name: "Move1", bodies: [{ name: "f1:end" }], dx: { v: 200 }, dy: { v: 0 }, dz: { v: 5 }, ...(copy ? { copy } : {}) }) as unknown as Feature;
  assert.deepEqual(at((await run([...disc, ...tapped([[40, 0]]), move(false)])).threads), [[240, 0, 25]]);
  assert.deepEqual(at((await run([...disc, ...tapped([[40, 0]]), move(true)])).threads), [[40, 0, 20], [240, 0, 25]]);
});

test("a hole's edge names the hole, not the face it is in", () => {
  assert.deepEqual(threadOwners([...disc, ...tapped([[1, 1]])], ["f1:end", "h1:h0:2"]), ["h1"]);
});
