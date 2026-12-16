/** Mesh to solid with exact cylinders and cones (FR-MESH-003, slice 4b of the improvement program, R4-1/R4-2). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { exportTriangles } from "../../src/kernel/occ";
import { meshSolid } from "../../src/kernel/meshSolid";

const ls = (oc: any) => new oc.Message_ProgressRange_1();
const volumeOf = (oc: any, s: any) => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(s, p, false, false, false); return p.Mass(); };
/** Faces by kind, and the radii of the cylinders. */
function faces(oc: any, s: any) {
  const ex = new oc.TopExp_Explorer_2(s, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const out = { plane: 0, cyl: 0, cone: 0, other: 0, radii: [] as number[] };
  for (; ex.More(); ex.Next()) {
    const a = new oc.BRepAdaptor_Surface_2(oc.TopoDS.Face_1(ex.Current()), true);
    const t = a.GetType();
    if (t === oc.GeomAbs_SurfaceType.GeomAbs_Plane) out.plane++;
    else if (t === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder) { out.cyl++; out.radii.push(a.Cylinder().Radius()); }
    else if (t === oc.GeomAbs_SurfaceType.GeomAbs_Cone) out.cone++;
    else out.other++;
  }
  return out;
}
async function block() {
  const oc = await occ();
  let s = new oc.BRepPrimAPI_MakeBox_2(60, 40, 10).Shape();
  for (const [x, y] of [[10, 10], [50, 10], [10, 30], [50, 30]]) {
    const ax = new oc.gp_Ax2_3(new oc.gp_Pnt_3(x, y, -1), new oc.gp_Dir_4(0, 0, 1));
    s = new oc.BRepAlgoAPI_Cut_3(s, new oc.BRepPrimAPI_MakeCylinder_3(ax, 4, 12).Shape(), ls(oc)).Shape();
  }
  return { oc, s };
}
const exact = 24000 - 4 * Math.PI * 16 * 10;

for (const [name, lin, ang, dia] of [["R4-1 Fine", 0.01, 5 * Math.PI / 180, 0.01], ["R4-2 Coarse", 0.1, 0.5, 0.05]] as const) {
  test(`${name}: four holes come back as exact cylinders`, async () => {
    const { oc, s } = await block();
    const m = exportTriangles(oc, s, lin, ang);
    const r = meshSolid(oc, m.pos, m.idx);
    assert.equal(r.solids, 1);
    assert.equal(r.report.cylinders, 4, JSON.stringify(r.report));
    const f = faces(oc, r.shape);
    assert.equal(f.cyl, 4); assert.equal(f.other, 0);
    assert.equal(f.plane + f.cyl, 10, JSON.stringify(f));
    for (const rad of f.radii) assert.ok(Math.abs(2 * rad - 8) < dia, `Ø ${2 * rad}`);
    const v = volumeOf(oc, r.shape);
    assert.ok(Math.abs(v - exact) / exact < 0.001, `${v} vs ${exact}`);
    assert.ok(new oc.BRepCheck_Analyzer(r.shape, true, false).IsValid_2());
  });
}

test("a boss and a countersink cone come back exact", async () => {
  const oc = await occ();
  let s = new oc.BRepPrimAPI_MakeBox_2(40, 40, 10).Shape();
  const up = new oc.gp_Dir_4(0, 0, 1);
  s = new oc.BRepAlgoAPI_Fuse_3(s, new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(new oc.gp_Pnt_3(28, 28, 10), up), 6, 8).Shape(), ls(oc)).Shape();
  s = new oc.BRepAlgoAPI_Cut_3(s, new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(new oc.gp_Pnt_3(10, 10, -1), up), 3, 12).Shape(), ls(oc)).Shape();
  s = new oc.BRepAlgoAPI_Cut_3(s, new oc.BRepPrimAPI_MakeCone_3(new oc.gp_Ax2_3(new oc.gp_Pnt_3(10, 10, 7), up), 3, 6, 3.0001).Shape(), ls(oc)).Shape();
  const want = volumeOf(oc, s);
  const m = exportTriangles(oc, s, 0.01, 5 * Math.PI / 180);
  const r = meshSolid(oc, m.pos, m.idx);
  assert.equal(r.solids, 1);
  assert.equal(r.report.cylinders, 2, JSON.stringify(r.report));
  assert.equal(r.report.cones, 1, JSON.stringify(r.report));
  const f = faces(oc, r.shape);
  assert.equal(f.other, 0, JSON.stringify(f));
  assert.ok(Math.abs(volumeOf(oc, r.shape) - want) / want < 0.001);
  assert.ok(new oc.BRepCheck_Analyzer(r.shape, true, false).IsValid_2());
});

test("a fillet on a box comes back as an exact round (4c)", async () => {
  const oc = await occ();
  const box = new oc.BRepPrimAPI_MakeBox_2(30, 20, 10).Shape();
  const mk = new oc.BRepFilletAPI_MakeFillet(box, oc.ChFi3d_FilletShape.ChFi3d_Rational);
  const ex = new oc.TopExp_Explorer_2(box, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  mk.Add_2(3, oc.TopoDS.Edge_1(ex.Current()));
  const s = mk.Shape();
  const m = exportTriangles(oc, s, 0.01, 5 * Math.PI / 180);
  const r = meshSolid(oc, m.pos, m.idx);
  assert.equal(r.solids, 1);
  assert.equal(r.report.fillets, 1, JSON.stringify(r.report));
  assert.equal(r.report.faceted, 0, JSON.stringify(r.report));
  assert.equal(faces(oc, r.shape).plane + faces(oc, r.shape).cyl, 7);
  assert.ok(Math.abs(volumeOf(oc, r.shape) - volumeOf(oc, s)) / volumeOf(oc, s) < 0.002);
});

test("a ball on a rod comes back as one plane, one cylinder and one sphere (4c)", async () => {
  const oc = await occ();
  const P = () => new oc.Message_ProgressRange_1();
  const ax = new oc.gp_Ax2_3(new oc.gp_Pnt_3(0, 0, 0), new oc.gp_Dir_4(0, 0, 1));
  const c = new oc.BRepPrimAPI_MakeCylinder_3(ax, 6, 30).Shape();
  const b = new oc.BRepPrimAPI_MakeSphere_5(new oc.gp_Pnt_3(0, 0, 30), 6).Shape();
  const u = new oc.BRepAlgoAPI_Fuse_3(c, b, P()); u.Build(P());
  const g = new oc.ShapeUpgrade_UnifySameDomain_2(u.Shape(), true, true, false); g.Build();
  const s = g.Shape();
  const m = exportTriangles(oc, s, 0.02, 8 * Math.PI / 180);
  const r = meshSolid(oc, m.pos, m.idx);
  assert.equal(r.report.spheres, 1, JSON.stringify(r.report));
  assert.equal(r.report.cylinders, 1, JSON.stringify(r.report));
  const f = faces(oc, r.shape);
  assert.equal(f.plane + f.cyl + f.other, 3, JSON.stringify(f));
  assert.ok(Math.abs(volumeOf(oc, r.shape) - volumeOf(oc, s)) / volumeOf(oc, s) < 0.002);
});

test("exact: false keeps the faceted solid", async () => {
  const { oc, s } = await block();
  const m = exportTriangles(oc, s, 0.05, 0.3);
  const r = meshSolid(oc, m.pos, m.idx, { exact: false });
  assert.equal(r.report.cylinders, 0);
  assert.ok(faces(oc, r.shape).other + faces(oc, r.shape).plane > 10);
});
