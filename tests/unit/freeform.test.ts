/** Freeform (FR-FT-107, slice 10c): a face shaped by a grid of control points. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { cardinal, freeField, freeSpans, gridOf, keepMoves, setMove } from "../../src/model/freeform";
import type { DeformFeature, Feature, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const rect = (id: string, w: number, h: number, cx = 0, cy = 0): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x: cx + x, y: cy + y });
  const ents: SkEnt[] = [
    P("1", -w / 2, -h / 2), P("2", w / 2, -h / 2), P("3", w / 2, h / 2), P("4", -w / 2, h / 2),
    { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
    { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` },
  ];
  return { id, type: "sketch", name: id, plane: { std: "XY" }, ents, rels: [], dims: [] };
};
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const block: Feature[] = [rect("s1", 60, 60), { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } }];

function run(m: Modeller, d: PartDoc) {
  const r = m.evaluate(d);
  const bad = r.statuses.filter(s => !s.ok);
  assert.deepEqual(bad, [], JSON.stringify(bad));
  return r;
}
async function vol(r: ReturnType<Modeller["evaluate"]>) {
  const oc = await occ();
  const p = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_2(r.body!.shape, p, 1e-7, false, false);
  return p.Mass();
}

test("freeform: cardinal splines are 1 at their point and 0 at the others", () => {
  for (const g1 of [false, true]) {
    const c = cardinal(4, g1);
    for (let k = 0; k < 4; k++) {
      const L = c.at(k / 3);
      L.forEach((x, i) => assert.ok(Math.abs(x - (i === k ? 1 : 0)) < 1e-12));
    }
    // Flat ends with g1 for an inner point.
    const s0 = c.slope(0)[1], s1 = c.slope(1)[1];
    if (g1) assert.ok(Math.abs(s0) < 1e-12 && Math.abs(s1) < 1e-12);
    else assert.ok(Math.abs(s0) > 0.1);
  }
  const f = freeField(4, 4, [{ i: 1, j: 2, d: [0, 0, 4] }, { i: 0, j: 1, d: [9, 9, 9] }], false);
  assert.equal(f.moves.length, 1, "border moves dropped");
  assert.deepEqual(f.at(1 / 3, 2 / 3).map(x => Math.round(x * 1e9) / 1e9), [0, 0, 4]);
  assert.deepEqual(f.at(0, 0.5), [0, 0, 0]);
  assert.deepEqual(gridOf([2, 12]), [3, 9]);
  assert.deepEqual(keepMoves([{ i: 3, j: 1, d: [0, 0, 1] }], 4, 4), []);
  assert.deepEqual(setMove([{ i: 1, j: 1, d: [0, 0, 1] }], 1, 1, [0, 0, 0]), []);
  assert.equal(freeSpans(4, 4) % 3, 0);
  assert.ok(freeSpans(4, 5) >= 16 && freeSpans(4, 5) % 12 === 0);
});

async function shaped(g1: boolean) {
  const oc = await occ();
  const m = new Modeller(oc);
  const r0 = run(m, doc(block));
  const top = r0.body!.names[r0.body!.faces.findIndex(f => {
    const g = new oc.GProp_GProps_1(); oc.BRepGProp.SurfaceProperties_1(f, g, false, false); return Math.abs(g.CentreOfMass().Z() - 20) < 1e-6;
  })];
  const probe: DeformFeature = { id: "f2", type: "deform", name: "Deform1", kind: "freeform", face: { name: top }, grid: [4, 4], g1, moves: [], distance: { v: 0 }, radius: { v: 0 } };
  const rp = run(m, doc([...block, probe]));
  const sp = rp.frames!["f2"].sp!;
  assert.equal(sp.length, 16);
  const p11 = sp[1 * 4 + 1][0];
  const want: V3 = [p11[0], p11[1], p11[2] + 4];
  const deform: DeformFeature = { ...probe, moves: [{ i: 1, j: 1, d: [0, 0, 4] }] };
  const r = run(m, doc([...block, deform]));
  return { oc, m, r, top, deform, want, sp };
}

test("freeform: top face of a block, 4 × 4 grid, one point up 4 (R10-5)", async () => {
  const { oc, r, top, want, sp } = await shaped(false);
  const tf = r.body!.faces[r.body!.names.indexOf(top)];
  const vtx = (p: V3) => new oc.BRepBuilderAPI_MakeVertex(new oc.gp_Pnt_3(...p)).Vertex();
  const dist = (p: V3) => new oc.BRepExtrema_DistShapeShape_2(vtx(p), tf, oc.Extrema_ExtFlag.Extrema_ExtFlag_MINMAX, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1()).Value();
  assert.ok(dist(want) < 0.02, `face misses the moved point by ${dist(want)}`);
  // Border points and the other inner points stay put.
  for (const k of [0, 3, 12, 15, 1, 4]) assert.ok(dist(sp[k][0]) < 0.02, `border point ${k} moved`);
  assert.ok(dist(sp[2 * 4 + 2][0]) < 0.02, "the other inner point stays");
  // Edges unchanged: the box is the block's in x, y and the bottom.
  const b = new oc.Bnd_Box_1(); oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  assert.ok(Math.abs(b.CornerMin().X() + 30) < 1e-3 && Math.abs(b.CornerMax().Y() - 30) < 1e-3 && Math.abs(b.CornerMin().Z()) < 1e-3);
  assert.equal(r.body!.names.length, 6);
  assert.ok((await vol(r)) > 72000 + 100);
});

/** Slope of the top across the edge nearest the moved point, by heights 0.05 and 0.25 in. */
async function edgeSlopeDeg(g1: boolean) {
  const { oc, r, top, want } = await shaped(g1);
  const tf = r.body!.faces[r.body!.names.indexOf(top)];
  const x = want[0] < 0 ? -30 : 30, s = Math.sign(-x);
  // Height of the face straight above (x, y): Newton on the face's (u, v) for that x, y.
  const ad = new oc.BRepAdaptor_Surface_2(tf, true);
  const at = (u: number, v: number) => { const p = ad.Value(u, v); return [p.X(), p.Y(), p.Z()]; };
  const h = (dx: number) => {
    const tx = x + s * dx, ty = want[1];
    let u = (ad.FirstUParameter() + ad.LastUParameter()) / 2, v = (ad.FirstVParameter() + ad.LastVParameter()) / 2;
    const e = 1e-6 * (1 + Math.abs(ad.LastUParameter() - ad.FirstUParameter()));
    for (let it = 0; it < 30; it++) {
      const p = at(u, v), pu = at(u + e, v), pv = at(u, v + e);
      const a = (pu[0] - p[0]) / e, b = (pv[0] - p[0]) / e, c = (pu[1] - p[1]) / e, d = (pv[1] - p[1]) / e;
      const rx = tx - p[0], ry = ty - p[1], det = a * d - b * c;
      u += (d * rx - b * ry) / det; v += (a * ry - c * rx) / det;
    }
    return at(u, v)[2] - 20;
  };
  return (Math.atan(Math.abs(h(0.25) - h(0.05)) / 0.2) * 180) / Math.PI;
}

test("freeform: G1 edges keep the normal across the border (R10-6)", async () => {
  const smooth = await edgeSlopeDeg(true);
  assert.ok(smooth < 1, `G1 slope at the edge ${smooth}°`);
  const sharp = await edgeSlopeDeg(false);
  assert.ok(sharp > 2, `G0 slope at the edge ${sharp}°`);
});

test("freeform: later features still build (R10-7)", async () => {
  const { m, r, top, deform } = await shaped(true);
  const v0 = await vol(r);
  const cut = run(m, doc([...block, deform, rect("s3", 6, 6, 0, 0), { id: "f3", type: "extrude", name: "Cut", sketch: "s3", op: "cut", end: "through2", depth: { v: 1 } } as Feature]));
  assert.ok((await vol(cut)) < v0 - 6 * 6 * 19);
  const side = r.body!.names.find(n => n !== top && /side/.test(n))!;
  const fil = run(m, doc([...block, deform, { id: "f4", type: "fillet", name: "Fillet1", radius: { v: 2 }, edges: [{ faces: [top, side] }] } as Feature]));
  assert.ok((await vol(fil)) < v0);
});
