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
