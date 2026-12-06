// A sheet-metal-like case (thin walls) as the flow region: does the region check close it, and at what cells?
// CASE_T wall mm (2), CASE_H cell mm (36 = the app's check of a Ø110 fan hole), CASE_WALL wall levels (1), CASE_K samples (6).
import { Modeller } from "../src/kernel/model";
import { simGeometry } from "../src/kernel/simgeo";
import { faceLoops, lidAt } from "../src/flow/lids";
import { modelRegion } from "../src/flow/region";
import { occ } from "../tests/unit/occ";
import type { Feature, PartDoc, SketchFeature } from "../src/model/types";

{
  const oc = await occ();
  const T = +(process.env.CASE_T ?? 2), W = 264, H = 184, D = 149;
  const s1: SketchFeature = { id: "s1", type: "sketch", name: "S1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [{ id: "a", t: "point", x: -W / 2, y: -H / 2 }, { id: "b", t: "point", x: W / 2, y: -H / 2 }, { id: "c", t: "point", x: W / 2, y: H / 2 }, { id: "d", t: "point", x: -W / 2, y: H / 2 },
      { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" }] } as never;
  const s2: SketchFeature = { id: "s2", type: "sketch", name: "S2", plane: { std: "YZ" }, rels: [], dims: [],
    ents: [{ id: "o", t: "point", x: 0, y: 74.5 }, { id: "k", t: "circle", c: "o", r: 55 }] } as never;
  const feats: Feature[] = [s1, { id: "f1", type: "extrude", name: "E1", sketch: "s1", op: "boss", end: "blind", depth: { v: D } } as never,
    { id: "f2", type: "shell", name: "Sh", thickness: { v: T }, faces: [] } as never, s2,
    { id: "f3", type: "extrude", name: "E2", sketch: "s2", op: "cut", end: "through2", depth: { v: 10 } } as never];
  const doc: PartDoc = { schema: 1, kind: "part", id: "c", name: "case", units: { length: "mm", decimals: 2 }, props: {}, features: feats, rollback: null } as never;
  const m = new Modeller(oc as never), r = m.evaluate(doc);
  const geo = simGeometry(oc as never, r.body!.shape, r.body!.faces, 0.05, 0.2);
  const names = r.body!.names;
  const lids = [-W / 2, W / 2].map(x => {
    for (let f = 0; f < names.length; f++) { const l = lidAt(geo.tris, geo.face, f, [x, 0, 74.5 + 57], 300); if (l && Math.abs(l.o[0] - x) < 1 && Math.abs(l.r - 55) < 1) return l; }
    return null;
  });
  console.log("lids", lids.map(l => l && [l.o.map(v => +v.toFixed(1)), +l.r.toFixed(1)]));
  void faceLoops;
  const h = +(process.env.CASE_H ?? 36) * 1e-3, wl = +(process.env.CASE_WALL ?? 1), k = +(process.env.CASE_K ?? 6);
  for (let i = 0; i < 4; i++) {
    const t0 = performance.now(), hh = h / 1.5 ** i;
    const rg = modelRegion(geo.tris, geo.lo, geo.hi, lids as never, { h: hh, wallLevel: wl, k, thin: process.env.CASE_THIN ? +process.env.CASE_THIN : undefined });
    if (rg.leak) console.log("leak", Array.from(rg.leak, v => +(v * 1e3).toFixed(1)).join(" "));
    console.log(`h ${(hh * 1e3).toFixed(1)} mm wall ${wl}: cells ${rg.mesh.nc}, leak ${!!rg.leak}, volume ${(rg.volume * 1e3).toFixed(2)} L (inside ${((W - 2 * T) * (H - 2 * T) * (D - 2 * T) * 1e-6).toFixed(2)}), ${(performance.now() - t0).toFixed(0)} ms`);
  }
}
