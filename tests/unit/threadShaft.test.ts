// Modelled thread on a long shaft with a shoulder (the "Kernel error: 19032712" report): the groove is cut
// along the whole shaft from either end, and stops short of the shoulder.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";
import { occ } from "./occ";
import { FEATURE_KERNEL_FAILED, KERNEL_FAILED, errorText, plainKernelText } from "../../src/kernel/kernelError";

const circle = (id: string, r: number, plane: SketchFeature["plane"]): SketchFeature => ({
  id, type: "sketch", name: id, plane, rels: [], dims: [],
  ents: [{ id: `${id}c`, t: "point", x: 0, y: 0 }, { id: `${id}k`, t: "circle", c: `${id}c`, r }],
});
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });

/** M10 × 1.5 external groove volume per mm of thread: a V 0.812 deep (to the 8.376 minor diameter), 0.1 P over the surface. */
const PER_MM = (() => {
  const P = 1.5, h = 5 - 8.376 / 2, over = 0.1 * P, half = Math.min((h + over) * Math.tan(Math.PI / 6), 0.45 * P);
  return (0.5 * 2 * half * (h / (h + over)) * h * 2 * Math.PI * (5 - h / 3)) / P;
})();

function shaft(len: number, from: "free" | "shoulder", extra: object = {}) {
  const s1 = circle("s1", 5, { std: "XY" });
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: len } };
  const s2 = circle("s2", 7, { face: { name: "f1:end" } } as SketchFeature["plane"]);
  const ex2: Feature = { id: "f2", type: "extrude", name: "Extrude2", sketch: "s2", op: "boss", end: "blind", depth: { v: 3 } };
  const edge = { faces: (from === "free" ? ["f1:start", "f1:side:s1k"] : ["f2:start", "f1:side:s1k"]) as [string, string] };
  const th = { id: "t", type: "thread", name: "Thread1", edge, size: "M10", pitch: 1.5, diameter: { v: 8.376 }, length: { v: 10 }, upToEnd: true, internal: false, modelled: true, ...extra } as Feature;
  return { base: doc([s1, ex, s2, ex2]), threaded: doc([s1, ex, s2, ex2, th]) };
}

test("modelled thread along a 100 mm shaft up to its shoulder, from either end", async () => {
  const m = new Modeller(await occ());
  for (const from of ["free", "shoulder"] as const) {
    const d = shaft(100, from);
    const v0 = m.props(m.evaluate(d.base).body!).volume;
    const t0 = performance.now();
    const r = m.evaluate(d.threaded);
    assert.deepEqual(r.statuses.filter(s => !s.ok), []);
    const removed = v0 - m.props(r.body!).volume;
    console.log(`thread from the ${from} end: ${removed.toFixed(1)} mm³ (${(PER_MM * 100).toFixed(1)} for 100 mm) in ${(performance.now() - t0).toFixed(0)} ms`);
    assert.ok(removed > PER_MM * 100 * 0.97 && removed < PER_MM * 100 * 1.03, `removed ${removed}`);
    // The shoulder is whole: nothing above the shaft's end was cut.
    assert.equal(m.props(r.body!).solids ?? 1, 1);
  }
});

test("modelled thread of a set length next to the shoulder stays on the shaft", async () => {
  const m = new Modeller(await occ());
  const d = shaft(40, "shoulder", { upToEnd: false, length: { v: 12 } });
  const v0 = m.props(m.evaluate(d.base).body!).volume;
  const r = m.evaluate(d.threaded);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const removed = v0 - m.props(r.body!).volume;
  assert.ok(removed > PER_MM * 12 * 0.85 && removed < PER_MM * 12 * 1.1, `removed ${removed} for ${PER_MM * 12}`);
});

test("a bare OpenCASCADE exception number never reaches the screen", () => {
  assert.equal(errorText(null, 19032712), KERNEL_FAILED);
  assert.equal(errorText(null, new Error("Pick an edge.")), "Pick an edge.");
  for (const raw of ["Kernel error: 19032712", "OpenCASCADE error 5", "OCCT exception 77", "19032712"]) assert.equal(plainKernelText(raw), KERNEL_FAILED);
  assert.equal(plainKernelText("Pick at least one edge."), "Pick at least one edge.");
  assert.ok(!/\d/.test(FEATURE_KERNEL_FAILED) && !/\d/.test(KERNEL_FAILED));
});

test("long springs and a long helical groove keep their volume (helix of many turns)", async () => {
  const m = new Modeller(await occ());
  const hs = circle("hs", 10, { std: "XY" });
  const helix = (revs: number, pitch: number, sketch = "hs"): Feature => ({ id: "h1", type: "helix", name: "Helix1", sketch, mode: "pitchRev", pitch: { v: pitch }, revs: { v: revs }, height: { v: pitch * revs } } as Feature);
  const sweep = (op: "boss" | "cut", d: number): Feature => ({ id: "w1", type: "sweep", name: "Sweep1", op, circular: { v: d }, path: { helix: "h1" } } as Feature);
  // A wire 2 mm across: volume = π × the helix length. One edge gave half of it at 60 turns and failed at 150.
  for (const [revs, pitch] of [[60, 5], [150, 3]] as const) {
    const r = m.evaluate(doc([hs, helix(revs, pitch), sweep("boss", 2)]));
    assert.deepEqual(r.statuses.filter(s => !s.ok), []);
    const want = Math.PI * revs * Math.hypot(2 * Math.PI * 10, pitch), got = m.props(r.body!).volume;
    assert.ok(Math.abs(got - want) < want * 1e-3, `${revs} turns: ${got} for ${want}`);
  }
  // A round groove along a shaft: 40 turns take four times what 10 turns take.
  const s1 = circle("s1", 5, { std: "XY" });
  const cutOf = (revs: number) => {
    const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 130 } };
    const v0 = m.props(m.evaluate(doc([s1, ex])).body!).volume;
    const r = m.evaluate(doc([s1, ex, helix(revs, 3, "s1"), sweep("cut", 1.5)]));
    assert.deepEqual(r.statuses.filter(s => !s.ok), []);
    return v0 - m.props(r.body!).volume;
  };
  const a = cutOf(10), b = cutOf(40);
  assert.ok(Math.abs(b / a - 4) < 0.05, `10 turns ${a}, 40 turns ${b}`);
});
