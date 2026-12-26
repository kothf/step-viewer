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

test("a long thread built from repeated cells is the same body as the whole cut", async () => {
  const oc = await occ();
  const d = shaft(60, "free");
  const whole = new Modeller(oc);
  whole.threadCells = false;
  const a = whole.evaluate(d.threaded), pa = whole.props(a.body!);
  const quick = new Modeller(oc);
  const b = quick.evaluate(d.threaded), pb = quick.props(b.body!);
  assert.deepEqual(b.statuses.filter(s => !s.ok), []);
  // More faces than the whole cut: the shaft's surface and the groove are split at every cell.
  assert.ok(b.body!.faces.length > a.body!.faces.length, "the quick way was not taken");
  assert.ok(new oc.BRepCheck_Analyzer(b.body!.shape, true, false).IsValid_2(), "valid solid");
  assert.ok(Math.abs(pa.volume - pb.volume) < pa.volume * 1e-4, `volume ${pa.volume} / ${pb.volume}`);
  assert.ok(Math.abs(pa.area - pb.area) < pa.area * 1e-4, `area ${pa.area} / ${pb.area}`);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(pa.com[i] - pb.com[i]) < 1e-2, `centre of mass ${pa.com} / ${pb.com}`);
  // The volume and area it reports are those of the solid itself.
  const vp = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_1(b.body!.shape, vp, true, false, false);
  assert.ok(Math.abs(vp.Mass() - pb.volume) < pb.volume * 1e-4, `measured ${vp.Mass()} / ${pb.volume}`);
  // Names other features hold on to are still there, and no cell-internal name is left.
  for (const name of ["f1:start", "f1:side:s1k", "f2:start", "f2:end"]) assert.ok(b.body!.names.includes(name), name);
  assert.ok(!b.body!.names.some(n => n === "t:cell" || n === ""), "no leftover names");
});

test("end chamfer of a modelled thread: at free ends only, as on a screw", async () => {
  const oc = await occ();
  const m = new Modeller(oc);
  const plain = shaft(30, "free"), cham = shaft(30, "free", { chamfer: { v: 1 } });
  const v0 = m.props(m.evaluate(plain.threaded).body!).volume;
  const r = m.evaluate(cham.threaded);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.ok(new oc.BRepCheck_Analyzer(r.body!.shape, true, false).IsValid_2(), "valid solid");
  // The cone ring is 0.5 · d² · 2π · (r − d/3) = 14.66 mm³; the groove had already taken part of it.
  const extra = v0 - m.props(r.body!).volume;
  assert.ok(extra > 5 && extra < 14.7, `chamfer took ${extra}`);
  assert.ok(r.body!.names.includes("t:chamfer"), "chamfer face at the picked end");
  assert.ok(!r.body!.names.includes("t:chamfer2"), "none at the shoulder");
  // Started at the shoulder, the thread's other end is the free one.
  const far = m.evaluate(shaft(30, "shoulder", { chamfer: { v: 1 } }).threaded);
  assert.deepEqual(far.statuses.filter(s => !s.ok), []);
  assert.ok(far.body!.names.includes("t:chamfer2") && !far.body!.names.includes("t:chamfer"), "chamfer at the far free end only");
  // Too large for the shaft: said so, in words.
  const big = m.evaluate(shaft(30, "free", { chamfer: { v: 6 } }).threaded);
  assert.equal(big.statuses.find(s => !s.ok)?.code, "E-THR-CHAMFER");
});

test("a set length that runs out at the free end gets its chamfer there; a pattern copies a long thread", async () => {
  const m = new Modeller(await occ());
  const r = m.evaluate(shaft(30, "shoulder", { chamfer: { v: 1 }, upToEnd: false, length: { v: 30 } }).threaded);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.ok(r.body!.names.includes("t:chamfer2") && !r.body!.names.includes("t:chamfer"), "chamfer at the far free end");

  // The shaft on a wide plate, then shaft and thread copied 20 mm along X (a pattern of a modelled thread never built).
  const d = shaft(60, "free", { chamfer: { v: 1 } });
  d.threaded.naming = 4;
  (d.threaded.features[2] as SketchFeature).ents[1] = { id: "s2k", t: "circle", c: "s2c", r: 40 };
  const one = Math.PI * 1600 * 3, seed = m.props(m.evaluate(d.threaded).body!).volume - one;
  d.threaded.features.push({ id: "p", type: "lpattern", name: "Pattern1", features: ["f1", "t"], dir: { std: "X" }, count: 2, spacing: { v: 20 } } as unknown as Feature);
  const p = m.evaluate(d.threaded);
  assert.deepEqual(p.statuses.filter(s => !s.ok), []);
  const both = m.props(p.body!).volume - one;
  assert.ok(Math.abs(both - 2 * seed) < seed * 2e-3, `two shafts ${both}, one ${seed}`);
});
