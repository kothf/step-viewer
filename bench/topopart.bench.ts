// TO2 (FR-TOP-008): how the kept shape becomes a part. The beam of topoapp.bench.ts is optimised, its grown iso
// surface turned into a solid by mesh to solid and cut back to the part by a Boolean common.
// node bench/run.mjs bench/topopart.bench.ts <budget> [target] [grow] [iso]
// @ts-expect-error no types for the node entry
import init from "opencascade.js/dist/node.js";
import { MeshBody } from "../src/sim/body";
import { boxTris } from "../src/flow/cases";
import { voxelise } from "../src/topo/voxel";
import { optimise } from "../src/topo/simp";
import { isoSurface, meshVolume } from "../src/topo/iso";
import { meshSolid } from "../src/kernel/meshSolid";

const [budget = "8000", target = "0.4", grow = "2", isoV = "0.5"] = process.argv.slice(2);
const lo = [0, 0, 0], hi = [100, 20, 20], all = boxTris(lo, hi);
const face = (a: number, s: number) => { const v = s ? hi[a] : lo[a], o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return Float64Array.from(o); };
const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, Number(budget));
const r = optimise(v.problem!, { target: Number(target), maxIt: 200 });
const oc = await init();
const vol = (s: any) => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(s, p, false, false, false); return p.Mass(); };
const t0 = performance.now();
const iso = isoSurface(v.grid, r.x, v.problem!.kind, Number(isoV), Number(grow));
const t1 = performance.now();
const m = meshSolid(oc, iso, null, { exact: false });
const t2 = performance.now();
const box = new oc.BRepPrimAPI_MakeBox_2(100, 20, 20).Shape();
const c = new oc.BRepAlgoAPI_Common_3(m.shape, box, new oc.Message_ProgressRange_1());
const t3 = performance.now();
const out = c.Shape();
let faces = 0; for (const ex = new oc.TopExp_Explorer_2(out, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); ex.More(); ex.Next()) faces++;
console.log(`live ${v.live}, its ${r.steps.length}, vol share ${r.vol.toFixed(3)}; iso ${iso.length / 9} tris vol ${meshVolume(iso).toFixed(0)} in ${(t1 - t0).toFixed(0)} ms`);
console.log(`meshSolid ${(t2 - t1).toFixed(0)} ms: solids ${m.solids} faces ${m.faces} closed ${m.report.closed} vol ${vol(m.shape).toFixed(0)}`);
console.log(`common ${(t3 - t2).toFixed(0)} ms: done ${c.IsDone()} faces ${faces} vol ${vol(out).toFixed(0)} (part 40000, share ${(vol(out) / 40000).toFixed(3)})`);
