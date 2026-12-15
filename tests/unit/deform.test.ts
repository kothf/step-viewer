/** Deform at a point (FR-FT-106, slice 10a). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { deformAmount, deformJacobian, deformMap, falloff, holdFactor, HOLD_FLAT } from "../../src/model/deform";
import type { DeformFeature, Feature, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const rect = (id: string, w: number, h: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  const ents: SkEnt[] = [
    P("1", -w / 2, -h / 2), P("2", w / 2, -h / 2), P("3", w / 2, h / 2), P("4", -w / 2, h / 2),
    { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
    { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` },
  ];
  return { id, type: "sketch", name: id, plane: { std: "XY" }, ents, rels: [], dims: [] };
};
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const plate: Feature[] = [rect("s1", 100, 100), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 5 } }];

async function facts(r: ReturnType<Modeller["evaluate"]>) {
  const oc = await occ();
  const p = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_2(r.body!.shape, p, 1e-7, false, false);
  const b = new oc.Bnd_Box_1(); oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const centre = (f: any): V3 => { const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(f, g, false, false); const c = g.CentreOfMass(); return [c.X(), c.Y(), c.Z()]; };
  return { v: p.Mass(), hi: [b.CornerMax().X(), b.CornerMax().Y(), b.CornerMax().Z()] as V3, lo: [b.CornerMin().X(), b.CornerMin().Y(), b.CornerMin().Z()] as V3, centres: r.body!.faces.map(centre), names: r.body!.names, oc };
}
function run(m: Modeller, d: PartDoc) {
  const r = m.evaluate(d);
  const bad = r.statuses.filter(s => !s.ok);
  assert.deepEqual(bad, [], JSON.stringify(bad));
  return r;
}
const nameAt = (f: Awaited<ReturnType<typeof facts>>, test: (c: V3) => boolean) => f.names[f.centres.findIndex(test)];

test("deform map: falloff, hold and fold limit", () => {
  assert.equal(falloff(0), 1);
  assert.equal(falloff(1), 0);
  assert.equal(holdFactor(HOLD_FLAT / 2), 0);
  assert.equal(holdFactor(2), 1);
  const m = deformMap([0, 0, 0], [0, 0, 2], 5, 30);
  assert.equal(deformAmount(m, [0, 0, 0]), 5);
  assert.equal(deformAmount(m, [30, 0, 0]), 0);
  assert.ok(deformJacobian(m, [0, 0, 0]) > 0.99);
  assert.throws(() => deformMap([0, 0, 0], [0, 0, 1], 20, 30), /fold/);
  // A held point stops the push near it.
  const h = deformMap([0, 0, 0], [0, 0, 1], 5, 30, Float64Array.from([10, 0, 0]));
  assert.equal(deformAmount(h, [10.5, 0, 0]), 0);
  assert.ok(deformAmount(h, [0, 0, 0]) > 0 && deformAmount(h, [0, 0, 0]) < 5);
});

test("deform: a plate's top pushed up 5 mm at its middle (R10-1, R10-7)", async () => {
  const m = new Modeller(await occ());
  const r0 = run(m, doc(plate));
  const f0 = await facts(r0);
  const top = nameAt(f0, c => Math.abs(c[2] - 5) < 1e-6)!;
  const side = nameAt(f0, c => Math.abs(c[0] - 50) < 1e-6)!;
  const deform: DeformFeature = { id: "f2", type: "deform", name: "Deform1", kind: "point", face: { name: top }, at: [0, 0, 5], distance: { v: 5 }, radius: { v: 30 } };
  const t0 = Date.now();
  const r = run(m, doc([...plate, deform]));
  const f = await facts(r);
  const oc = f.oc, tf = r.body!.faces[f.names.indexOf(top)];
  const heightAt = (x: number, y: number) => 20 - new oc.BRepExtrema_DistShapeShape_2(new oc.BRepBuilderAPI_MakeVertex(new oc.gp_Pnt_3(x, y, 20)).Vertex(), tf, oc.Extrema_ExtFlag.Extrema_ExtFlag_MINMAX, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1()).Value();
  const peak = heightAt(0, 0);
  assert.ok(Math.abs(peak - 10) < 0.01, `peak ${peak}`);
  // The whole ball moves, bottom too: ∫ d·w over the plane at height h below the point = d·(πR²/4)(1 − h²/R²)⁴.
  const bump = (h: number) => 5 * (Math.PI * 900 / 4) * (1 - h * h / 900) ** 4;
  const want = 50000 + bump(0) - bump(5);
  assert.ok(Math.abs(f.v - want) < 0.02 * (bump(0) - bump(5)), `volume ${f.v} ≠ ${want}`);
  assert.equal(f.names.length, 6);
  // Side faces untouched.
  const si = f.names.indexOf(side);
  assert.ok(Math.abs(f.centres[si][0] - 50) < 1e-9);
  // A later feature still builds on the deformed top.
  const r2 = run(m, doc([...plate, deform, rect("s3", 10, 10), { id: "f3", type: "extrude", name: "Cut", sketch: "s3", op: "cut", end: "through2", depth: { v: 1 } } as Feature]));
  const f3 = await facts(r2);
  assert.ok(f3.v < f.v - 100);
});

test("deform: a held side face does not move (R10-2)", async () => {
  const m = new Modeller(await occ());
  const f0 = await facts(run(m, doc(plate)));
  const top = nameAt(f0, c => Math.abs(c[2] - 5) < 1e-6)!;
  const side = nameAt(f0, c => Math.abs(c[0] - 50) < 1e-6)!;
  const deform: DeformFeature = { id: "f2", type: "deform", name: "Deform1", kind: "point", face: { name: top }, at: [35, 0, 5], distance: { v: 4 }, radius: { v: 30 }, hold: [{ name: side }] };
  const r = run(m, doc([...plate, deform]));
  const f = await facts(r);
  const oc = f.oc;
  const sf = r.body!.faces[f.names.indexOf(side)];
  const b = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(sf, b, false);
  assert.ok(Math.abs(b.CornerMax().Z() - 5) < 1e-6, `side top ${b.CornerMax().Z()}`);
  assert.ok(Math.abs(b.CornerMin().X() - 50) < 1e-6 && Math.abs(b.CornerMax().X() - 50) < 1e-6);
  assert.ok(f.hi[2] > 7.5, `peak ${f.hi[2]}`);
});
