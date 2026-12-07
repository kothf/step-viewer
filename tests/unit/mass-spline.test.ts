// Mass properties of parts with spline faces (big test 2026-12-07): OCCT's quick integration read a NACA 0012
// wing 0.4 % light and its centroid 0.2 mm aft; massOf now integrates such shapes span by span.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const X = "((1+cos(t))/2)", h = "cos(t/2)";
const y = `100*(0.6*(0.2969*${h}-${h}*abs(${h})*(0.126+0.3516*${X}-0.2843*${X}^2+0.1036*${X}^3)))`, x = `25+100*(${X}-0.25)`;
const naca = (id: string, plane: SketchFeature["plane"]): SketchFeature => ({ id, type: "sketch", name: id, plane, rels: [], dims: [], ents: [
  { id: "a", t: "point", x: 100, y: 0 }, { id: "b", t: "point", x: 0, y: 0 },
  { id: "c1", t: "spline", pts: ["a", "b"], kind: "eqn", eq: { mode: "param", x, y, t0: "0", t1: "pi" } },
  { id: "c2", t: "spline", pts: ["b", "a"], kind: "eqn", eq: { mode: "param", x, y, t0: "pi", t1: "2*pi" } }] as SkEnt[] });
// ∫ of the closed-edge NACA 0012 thickness over the chord: 0.0817060 c²; centroid 0.41789 c from the nose.
const AREA = 817.060, XC = 41.789;

test("a NACA 0012 wing weighs and balances as its section says", async () => {
  const m = new Modeller(await occ());
  const ex: Feature = { id: "e", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 300 } };
  const r = m.evaluate(doc([naca("s1", { std: "XZ" }), ex]));
  const p = m.props(r.body!);
  assert.ok(Math.abs(p.volume / (AREA * 300) - 1) < 3e-4, `volume ${p.volume}`);
  assert.ok(Math.abs(p.com[0] - XC) < 0.03, `centroid ${p.com}`);
  const lo = { id: "l", type: "loft", name: "L", op: "boss", profiles: ["s1", "s2"], ruled: true } as unknown as Feature;
  const pl = { id: "p", type: "plane", name: "P", mode: "offset", base: { std: "XZ" }, offset: { v: 300 } } as unknown as Feature;
  const r2 = m.evaluate(doc([naca("s1", { std: "XZ" }), pl, naca("s2", { plane: "p" } as SketchFeature["plane"]), lo]));
  const p2 = m.props(r2.body!);
  assert.ok(Math.abs(p2.volume / (AREA * 300) - 1) < 3e-4, `loft volume ${p2.volume}`);
});

test("a rod swept along a spline is weighed at once", async () => {
  // The span-wise integration with centre and inertia took a minute on this one-span tube (smoke "model 1.82").
  const m = new Modeller(await occ());
  const xyz = { id: "c1", type: "curve", name: "Curve1", kind: "xyz", pts: [[50, 0, 0], [50, 0, 10], [50, 0, 20], [50, 0, 30]] } as unknown as Feature;
  const sw = { id: "w1", type: "sweep", name: "Sweep1", op: "boss", circular: { v: 4 }, path: { curve: "c1" } } as unknown as Feature;
  const t = Date.now();
  const p = m.props(m.evaluate(doc([xyz, sw])).body!);
  assert.ok(Math.abs(p.volume / (Math.PI * 4 * 30) - 1) < 1e-6, `volume ${p.volume}`);
  assert.ok(Date.now() - t < 10000, `took ${Date.now() - t} ms`);
});
