// Makes large STEP files for the open-time and memory checks of the December test round (tests/human/large.mjs):
// big-many.step = N × M separate solids (a block with four holes and rounded vertical edges, each its own named
// product), big-plate.step = one plate with a grid of counterbored holes (one solid with thousands of faces).
// Run: OUT=<folder> N=40 M=50 HOLES=50 node bench/run.mjs tests/fixtures/big/make-big.ts   (default /mnt/project-files/test-round-dec/large)
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { occ } from "../../unit/occ";
import { Kernel } from "../../../src/kernel/occ";

const out = process.env.OUT || "/mnt/project-files/test-round-dec/large";
const N = +(process.env.N || 40), M = +(process.env.M || 50), H = +(process.env.HOLES || 50);
mkdirSync(out, { recursive: true });
const oc = await occ();
const pr = () => new oc.Message_ProgressRange_1();
const pt = (x: number, y: number, z: number) => new oc.gp_Pnt_3(x, y, z);
const up = () => new oc.gp_Dir_4(0, 0, 1);
const cyl = (x: number, y: number, z: number, r: number, h: number) => new oc.BRepPrimAPI_MakeCylinder_3(new oc.gp_Ax2_3(pt(x, y, z), up()), r, h).Shape();
function cutAll(base: any, tools: any[]) {
  const args = new oc.TopTools_ListOfShape_1(), tl = new oc.TopTools_ListOfShape_1();
  args.Append_1(base);
  for (const t of tools) tl.Append_1(t);
  const c = new oc.BRepAlgoAPI_Cut_1();
  c.SetArguments(args); c.SetTools(tl); c.Build(pr());
  return c.Shape();
}
const moved = (s: any, x: number, y: number) => {
  const t = new oc.gp_Trsf_1();
  t.SetTranslation_1(new oc.gp_Vec_4(x, y, 0));
  return new oc.BRepBuilderAPI_Transform_2(s, t, true).Shape();
};

// one block: 30 × 20 × 10, four Ø4 holes, vertical edges rounded R2
let block = new oc.BRepPrimAPI_MakeBox_4(pt(0, 0, 0), pt(30, 20, 10)).Shape();
const f = new oc.BRepFilletAPI_MakeFillet(block, oc.ChFi3d_FilletShape.ChFi3d_Rational);
for (const ex = new oc.TopExp_Explorer_2(block, oc.TopAbs_ShapeEnum.TopAbs_EDGE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
  const e = oc.TopoDS.Edge_1(ex.Current()), c = new oc.BRepAdaptor_Curve_2(e);
  const a = c.Value(c.FirstParameter()), b = c.Value(c.LastParameter());
  if (Math.abs(a.Z() - b.Z()) > 5) f.Add_2(2, e);
}
block = f.Shape();
block = cutAll(block, [[6, 5], [24, 5], [6, 15], [24, 15]].map(([x, y]) => cyl(x, y, -1, 2, 12)));

const k = new Kernel(oc);
let t0 = Date.now();
k.meshes = [];
for (let i = 0; i < N; i++) for (let j = 0; j < M; j++)
  k.meshes.push({ shape: moved(block, i * 40, j * 30), faces: [], name: `Block ${i + 1}-${j + 1}`, color: [0.55 + 0.1 * (i % 3), 0.6, 0.7 - 0.1 * (j % 3)], solid: true });
let stp = k.writeStep(k.meshes.map((_, i) => i)).slice();
writeFileSync(join(out, "big-many.step"), stp);
console.log(`big-many.step: ${N * M} solids, ${(stp.length / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);

// one plate with H × H counterbored holes (Ø6 through, Ø10 × 3 deep)
t0 = Date.now();
const S = 12, W = H * S + 10;
let plate = new oc.BRepPrimAPI_MakeBox_4(pt(0, 0, 0), pt(W, W, 12)).Shape();
const tools: any[] = [];
for (let i = 0; i < H; i++) for (let j = 0; j < H; j++) {
  const x = 10 + i * S, y = 10 + j * S;
  tools.push(cyl(x, y, -1, 3, 14), cyl(x, y, 9, 5, 4));
}
plate = cutAll(plate, tools);
k.meshes = [{ shape: plate, faces: [], name: "Plate", color: [0.7, 0.72, 0.75], solid: true }];
stp = k.writeStep([0]).slice();
writeFileSync(join(out, "big-plate.step"), stp);
console.log(`big-plate.step: ${H * H} holes, ${(stp.length / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
