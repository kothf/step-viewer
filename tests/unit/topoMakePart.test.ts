/** Topology optimisation TO2 (FR-TOP-008/009): a part from a topology result. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { meshSolid } from "../../src/kernel/meshSolid";
import { boxTris } from "../../src/flow/cases";
import { newStudy, type Study } from "../../src/sim/types";
import { lightenedDoc, mainFace } from "../../src/topo/makePart";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";

/** A round bar Ø 40 × 100 along Z. */
function barDoc(): PartDoc {
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [{ id: "c", t: "point", x: 0, y: 0 }, { id: "k", t: "circle", c: "c", r: 20 }],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 100 } };
  return { schema: 1, kind: "part", id: "bar", name: "Bar", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
}

function study(): Study {
  const st = newStudy([], "topology");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "f1:start" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "f1:end" }], comp: [{ v: 0 }, { v: -1000 }, { v: 0 }] } as Study["loads"][number]);
  st.topo = { target: 0.4, level: "coarse" };
  return st;
}

const vol = (oc: any, s: any) => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(s, p, false, false, false); return p.Mass(); };

test("the lightened part is the bar cut back to the kept shape, faces and study carried over", async () => {
  const oc = await occ();
  // the kept shape: a faceted slab 50 × 10 running past both ends, as mesh to solid makes it from an iso surface
  const m = meshSolid(oc, boxTris([-25, -5, -1], [25, 5, 101]), null, { exact: false });
  oc.BRepTools.Write_4(m.shape, "/keep.brep", false, false, oc.TopTools_FormatVersion.TopTools_FormatVersion_CURRENT, new oc.Message_ProgressRange_1());
  const brep = oc.FS.readFile("/keep.brep", { encoding: "utf8" }) as string;
  const src = barDoc(), st = study();
  assert.equal(mainFace(st)?.name, "f1:start");
  const doc = lightenedDoc(src, st, brep, { part: "Bar lightened", study: "Topology 1 check" });
  assert.notEqual(doc.id, src.id);
  assert.equal(doc.name, "Bar lightened");
  assert.equal(src.features.length, 2, "the source part is not touched");
  assert.deepEqual(doc.features.map(f => f.type), ["sketch", "extrude", "import", "combine"]);
  assert.equal(doc.studies?.length, 1);
  assert.equal(doc.studies![0].kind, "static");
  assert.equal(doc.studies![0].name, "Topology 1 check");
  assert.deepEqual(doc.studies![0].supports[0].faces, [{ name: "f1:start" }]);
  const r = new Modeller(oc).evaluate(doc);
  assert.ok(r.statuses.every(s => s.ok !== false), JSON.stringify(r.statuses));
  assert.ok(r.body);
  // bar ∩ slab: a 10 mm band across the Ø 40 circle, 100 long
  const h = 5, R = 20, band = 2 * (h * Math.sqrt(R * R - h * h) + R * R * Math.asin(h / R));
  const v = vol(oc, r.body!.shape);
  assert.ok(Math.abs(v / (band * 100) - 1) < 2e-3, `volume ${v} of ${band * 100}`);
  // the study's faces are still there under their names
  for (const n of ["f1:start", "f1:end"]) assert.ok(r.body!.names.includes(n), r.body!.names.join(" "));
});

test("crumbs the common leaves apart from the kept shape are dropped: one body", async () => {
  const oc = await occ();
  // one closed shape: the slab, an arm leaving the bar and a hook coming back into it, which the common cuts off
  const box = (a: number[], b: number[]) => new oc.BRepPrimAPI_MakeBox_4(new oc.gp_Pnt_3(a[0], a[1], a[2]), new oc.gp_Pnt_3(b[0], b[1], b[2])).Shape();
  let keep = box([-25, -5, -1], [25, 5, 101]);
  for (const [a, b] of [[[5, 4, 40], [7, 30, 42]], [[5, 28, 40], [15, 30, 42]], [[13, 12, 40], [15, 30, 42]]])
    keep = new oc.BRepAlgoAPI_Fuse_3(keep, box(a, b), new oc.Message_ProgressRange_1()).Shape();
  oc.BRepTools.Write_4(keep, "/keep2.brep", false, false, oc.TopTools_FormatVersion.TopTools_FormatVersion_CURRENT, new oc.Message_ProgressRange_1());
  const brep = oc.FS.readFile("/keep2.brep", { encoding: "utf8" }) as string;
  const doc = lightenedDoc(barDoc(), study(), brep, { part: "Bar lightened", study: "check" });
  const r = new Modeller(oc).evaluate(doc);
  assert.ok(r.statuses.every(s => s.ok !== false), JSON.stringify(r.statuses));
  const solids: any[] = [];
  const ex = new oc.TopExp_Explorer_2(r.body!.shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) solids.push(ex.Current());
  assert.equal(solids.length, 1);
  // the band plus the arm's stub inside the bar (2 × 2 × about 14.6), not the hook's piece
  const h = 5, R = 20, band = 2 * (h * Math.sqrt(R * R - h * h) + R * R * Math.asin(h / R));
  const v = vol(oc, r.body!.shape) - band * 100;
  assert.ok(v > 40 && v < 70, `left beside the band ${v}`);
});

test("a kept shape of two solids: the larger one is the tool and the other is dropped", async () => {
  const oc = await occ();
  const box = (a: number[], b: number[]) => new oc.BRepPrimAPI_MakeBox_4(new oc.gp_Pnt_3(a[0], a[1], a[2]), new oc.gp_Pnt_3(b[0], b[1], b[2])).Shape();
  const bb = new oc.BRep_Builder(), comp = new oc.TopoDS_Compound();
  bb.MakeCompound(comp);
  // the crumb comes first, so the tool's face name ":f0" lies on it
  bb.Add(comp, box([10, 12, 40], [12, 14, 42]));
  bb.Add(comp, box([-25, -5, -1], [25, 5, 101]));
  oc.BRepTools.Write_4(comp, "/keep3.brep", false, false, oc.TopTools_FormatVersion.TopTools_FormatVersion_CURRENT, new oc.Message_ProgressRange_1());
  const brep = oc.FS.readFile("/keep3.brep", { encoding: "utf8" }) as string;
  const doc = lightenedDoc(barDoc(), study(), brep, { part: "Bar lightened", study: "check" });
  const r = new Modeller(oc).evaluate(doc);
  assert.ok(r.statuses.every(s => s.ok !== false), JSON.stringify(r.statuses));
  const solids: any[] = [];
  const ex = new oc.TopExp_Explorer_2(r.body!.shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  for (; ex.More(); ex.Next()) solids.push(ex.Current());
  assert.equal(solids.length, 1);
  const h = 5, R = 20, band = 2 * (h * Math.sqrt(R * R - h * h) + R * R * Math.asin(h / R));
  assert.ok(Math.abs(vol(oc, r.body!.shape) - band * 100) < 1, `volume ${vol(oc, r.body!.shape)}`);
});

test("a study naming no face is refused", () => {
  const st = newStudy([], "topology");
  assert.throws(() => lightenedDoc(barDoc(), st, "", { part: "x", study: "y" }), /E-TOP-NOFACE/);
});

test("largestPiece keeps the biggest closed piece and the voids inside it", async () => {
  const { largestPiece, meshVolume } = await import("../../src/topo/iso");
  const big = Float32Array.from(boxTris([0, 0, 0], [10, 10, 10]));
  const small = Float32Array.from(boxTris([20, 0, 0], [22, 2, 2]));
  const hole = Float32Array.from(boxTris([4, 4, 4], [6, 6, 6]));
  for (let i = 0; i < hole.length; i += 9) for (let k = 0; k < 3; k++) { const a = hole[i + 3 + k]; hole[i + 3 + k] = hole[i + 6 + k]; hole[i + 6 + k] = a; }
  const all = new Float32Array(big.length + small.length + hole.length);
  all.set(small); all.set(big, small.length); all.set(hole, small.length + big.length);
  const kept = largestPiece(all);
  assert.equal(kept.length, big.length + hole.length);
  assert.ok(Math.abs(meshVolume(kept) - (1000 - 8)) < 1e-3);
});
