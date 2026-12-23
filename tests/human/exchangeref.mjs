// Reference values for the import/export tests, straight from OpenCASCADE (opencascade.js), with no app code:
// per file the solids (volume, centre of mass), total area, the B-rep box and, with --cut axis=offset, the area
// of the section through that plane. One file per process (a crash in OCCT takes only that file).
// node tests/human/exchangeref.mjs <file> [--cut x=12.5] → one JSON line {name: {...}}
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const init = (await import(require.resolve("opencascade.js/dist/node.js"))).default;
const [file, ...rest] = process.argv.slice(2);
const cut = rest[0] === "--cut" ? rest[1].split("=") : null;
// --clash: for every pair of solids, the volume they share and the gap between them (where the parts sit)
const clash = rest.includes("--clash");
const oc = await init();
const name = file.split("/").pop(), ext = name.split(".").pop().toLowerCase();
oc.FS.writeFile("/in", new Uint8Array(readFileSync(file)));
let shape;
if (ext === "brep") { shape = new oc.TopoDS_Shape(); oc.BRepTools.Read_2(shape, "/in", new oc.BRep_Builder(), new oc.Message_ProgressRange_1()); }
else {
  const r = ext === "igs" || ext === "iges" ? new oc.IGESControl_Reader_1() : new oc.STEPControl_Reader_1();
  r.ReadFile("/in"); r.TransferRoots(new oc.Message_ProgressRange_1()); shape = r.OneShape();
}
const solids = [], shapes = [];
for (const ex = new oc.TopExp_Explorer_2(shape, oc.TopAbs_ShapeEnum.TopAbs_SOLID, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) {
  const p = new oc.GProp_GProps_1();
  // the adaptive integration (relative error 1e-9), not the quick fixed-point one the app tries first
  oc.BRepGProp.VolumeProperties_2(ex.Current(), p, 1e-9, true, false);
  const c = p.CentreOfMass();
  solids.push({ v: p.Mass(), c: [c.X(), c.Y(), c.Z()] });
  shapes.push(ex.Current());
}
const sp = new oc.GProp_GProps_1();
oc.BRepGProp.SurfaceProperties_2(shape, sp, 1e-9, false);
// the tight box of the solids (the plain one grows round B-spline poles and tolerances; supplemental geometry
// and PMI planes are no part of the solids), or of everything when there is no solid
const b = new oc.Bnd_Box_1();
for (const s of shapes.length ? shapes : [shape]) oc.BRepBndLib.AddOptimal(s, b, false, false);
const mn = b.CornerMin(), mx = b.CornerMax();
const out = { solids: solids.length, volume: solids.reduce((s, x) => s + x.v, 0), area: sp.Mass(), box: [mn.X(), mn.Y(), mn.Z(), mx.X(), mx.Y(), mx.Z()], parts: solids };
if (cut) {
  const k = "xyz".indexOf(cut[0]), o = +cut[1], n = [0, 0, 0]; n[k] = 1;
  const pln = new oc.gp_Pln_3(new oc.gp_Pnt_3(n[0] * o, n[1] * o, n[2] * o), new oc.gp_Dir_4(n[0], n[1], n[2]));
  const face = new oc.BRepBuilderAPI_MakeFace_9(pln, -1e5, 1e5, -1e5, 1e5).Face();
  const com = new oc.BRepAlgoAPI_Common_3(shape, face, new oc.Message_ProgressRange_1());
  const cp = new oc.GProp_GProps_1();
  oc.BRepGProp.SurfaceProperties_2(com.Shape(), cp, 1e-9, false);
  out.cut = { axis: cut[0], at: o, area: cp.Mass() };
}
if (clash) {
  const boxes = shapes.map(sh => { const b = new oc.Bnd_Box_1(); oc.BRepBndLib.Add(sh, b, false); b.Enlarge(1); return b; });
  out.pairs = [];
  for (let i = 0; i < shapes.length; i++) for (let j = i + 1; j < shapes.length; j++) {
    if (boxes[i].IsOut_4(boxes[j])) continue;
    const d = new oc.BRepExtrema_DistShapeShape_2(shapes[i], shapes[j], oc.Extrema_ExtFlag.Extrema_ExtFlag_MIN, oc.Extrema_ExtAlgo.Extrema_ExtAlgo_Grad, new oc.Message_ProgressRange_1());
    const gap = d.IsDone() ? d.Value() : NaN;
    let common = 0;
    if (gap < 1e-6) {
      const cm = new oc.BRepAlgoAPI_Common_3(shapes[i], shapes[j], new oc.Message_ProgressRange_1());
      const g = new oc.GProp_GProps_1();
      oc.BRepGProp.VolumeProperties_1(cm.Shape(), g, true, false, false);
      common = Math.abs(g.Mass());
    }
    out.pairs.push({ i, j, gap, common });
  }
}
console.log(JSON.stringify({ [name]: out }));
