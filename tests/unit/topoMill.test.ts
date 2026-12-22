/** Topology optimisation, part for milling (FR-TOP-016): pocket outlines and the part made from them. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { MeshBody } from "../../src/sim/body";
import { boxTris } from "../../src/flow/cases";
import { newStudy, type Study } from "../../src/sim/types";
import { voxelise } from "../../src/topo/voxel";
import { optimise } from "../../src/topo/simp";
import { millPockets, MILL_CORNER } from "../../src/topo/mill";
import { milledDoc } from "../../src/topo/makePart";
import type { Feature, PartDoc, SketchFeature } from "../../src/model/types";

const L = 100, W = 40, T = 10;

/** The plate 100 × 40 × 10: a rectangle on XY extruded along Z. */
function plateDoc(): PartDoc {
  const sk: SketchFeature = {
    id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [],
    ents: [
      { id: "a", t: "point", x: 0, y: 0 }, { id: "b", t: "point", x: L, y: 0 }, { id: "c", t: "point", x: L, y: W }, { id: "d", t: "point", x: 0, y: W },
      { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" },
    ],
  };
  const ex: Feature = { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: T } };
  return { schema: 1, kind: "part", id: "plate", name: "Plate", units: { length: "mm", decimals: 2 }, props: {}, features: [sk, ex], rollback: null };
}

function study(): Study {
  const st = newStudy([], "topology");
  st.supports.push({ id: "s1", type: "fixed", faces: [{ name: "f1:side:l4" }] });
  st.loads.push({ id: "l1", type: "force", faces: [{ name: "f1:side:l2" }], comp: [{ v: 0 }, { v: -1000 }, { v: 0 }] } as Study["loads"][number]);
  st.topo = { target: 0.35, level: "coarse" };
  return st;
}

/** The plate held at x = 0, 1 kN along −Y at x = 100, 35 % kept, the same through the thickness. */
function solved() {
  const lo = [0, 0, 0], hi = [L, W, T], all = boxTris(lo, hi);
  const face = (a: number, s: number) => { const v = s ? hi[a] : lo[a], o: number[] = []; for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every(q => Math.abs(all[t + q + a] - v) < 1e-12)) o.push(...all.slice(t, t + 9)); return Float64Array.from(o); };
  const v = voxelise(new MeshBody(all), { fixed: [{ tris: face(0, 0) }], loads: [{ tris: face(0, 1), force: [0, -1000, 0] }], problems: [], supportIds: ["s"] }, 210000, 0.3, 8000);
  const free = optimise(v.problem!, { target: 0.35, maxIt: 200, settle: 0.002, project: 8 });
  const r = optimise(v.problem!, { target: 0.35, maxIt: 200, settle: 0.002, project: 8, along: 2 });
  return { v, r, free };
}

test("milling: uniform columns, pockets of lines and arcs with corner radii, one prismatic body", async () => {
  const { v, r, free } = solved(), g = v.grid, kind = v.problem!.kind;
  // every column has one density through the thickness
  let spread = 0;
  for (let j = 0; j < g.ny; j++) for (let i = 0; i < g.nx; i++) {
    let a = Infinity, b = -Infinity;
    for (let k = 0; k < g.nz; k++) { const e = i + g.nx * (j + g.ny * k); if (kind[e] === 1) { a = Math.min(a, r.x[e]); b = Math.max(b, r.x[e]); } }
    if (b >= a) spread = Math.max(spread, b - a);
  }
  assert.ok(spread < 1e-9, `spread ${spread}`);
  // the price of the constraint: within 15 % of the free shape
  assert.ok(r.c / free.c < 1.15, `compliance ${r.c / free.c} of the free shape`);

  const oc = await occ();
  for (const R of [2, 3]) {
    const m = millPockets(g, r.x, kind, { along: 2, radius: R });
    assert.equal(m.apart, false);
    assert.deepEqual([m.u, m.v], [0, 1]);
    // a 4 mm cutter follows the shape; a 6 mm one cannot enter the narrow ends of the pockets and leaves a few points more
    assert.ok(R === 2 ? Math.abs(m.share - 0.35) < 0.02 : m.share > 0.35 && m.share < 0.43, `R ${R}: kept ${m.share}`);
    for (const l of m.loops) l.segs.forEach((s, i) => {
      const n = l.segs[(i + 1) % l.segs.length];
      assert.ok(Math.hypot(s.b[0] - n.a[0], s.b[1] - n.a[1]) < 1e-9, "pieces join");
      if (s.t === "arc") {
        assert.ok(Math.abs(Math.hypot(s.a[0] - s.c[0], s.a[1] - s.c[1]) - s.r) < 1e-6 && Math.abs(Math.hypot(s.b[0] - s.c[0], s.b[1] - s.c[1]) - s.r) < 1e-6, "arc ends on its circle");
        // an inside corner of the material is one the cutter has to fit into
        if (s.ccw) assert.ok(s.r >= R * MILL_CORNER - 1e-9, `R ${R}: inside radius ${s.r}`);
      }
    });
    const doc = milledDoc(plateDoc(), study(), m, { part: "Plate for milling", study: "Topology 1 check" });
    assert.deepEqual(doc.features.map(f => f.type), ["sketch", "extrude", "sketch", "extrude"]);
    assert.equal(doc.studies![0].kind, "static");
    const res = new Modeller(oc).evaluate(doc);
    assert.ok(res.statuses.every(s => s.ok !== false), JSON.stringify(res.statuses));
    const count = (what: any) => { let n = 0; const ex = new oc.TopExp_Explorer_2(res.body!.shape, what, oc.TopAbs_ShapeEnum.TopAbs_SHAPE); for (; ex.More(); ex.Next()) n++; return n; };
    assert.equal(count(oc.TopAbs_ShapeEnum.TopAbs_SOLID), 1, "one body");
    const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(res.body!.shape, p, false, false, false);
    const share = p.Mass() / (L * W * T);
    assert.ok(Math.abs(share - m.share) < 0.05 * 0.35 + 0.01, `R ${R}: made ${share} against ${m.share}`);
    // planes and cylinders only
    const ex = new oc.TopExp_Explorer_2(res.body!.shape, oc.TopAbs_ShapeEnum.TopAbs_FACE, oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
    for (; ex.More(); ex.Next()) {
      const t = new oc.BRepAdaptor_Surface_2(oc.TopoDS.Face_1(ex.Current()), true).GetType();
      assert.ok(t === oc.GeomAbs_SurfaceType.GeomAbs_Plane || t === oc.GeomAbs_SurfaceType.GeomAbs_Cylinder, "plane or cylinder");
    }
    // the faces the study names are still there
    for (const n of ["f1:side:l4", "f1:side:l2"]) assert.ok(res.body!.names.includes(n), n);
    console.log(`R ${R}: ${m.pockets} pockets, kept ${m.share.toFixed(3)}, made ${share.toFixed(3)}, faces ${count(oc.TopAbs_ShapeEnum.TopAbs_FACE)}`);
  }
  // a cutter too big for the asked share leaves more rather than cutting the load off
  const big = millPockets(g, r.x, kind, { along: 2, radius: 5 });
  assert.equal(big.apart, false);
  assert.ok(big.share > 0.35 && big.share < 0.65, `R 5 kept ${big.share}`);
});
