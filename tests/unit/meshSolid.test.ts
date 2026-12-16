/** Mesh to solid, faceted (FR-MESH-001/002, slice 4a of the improvement program, R4-1/R4-6/R4-7). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { exportTriangles } from "../../src/kernel/occ";
import { meshSolid } from "../../src/kernel/meshSolid";
import { prepareMesh, meshVolume } from "../../src/model/meshPrep";

/** R4-1's block 60 × 40 × 10 with four through holes Ø 8, as a B-rep. */
async function block() {
  const oc = await occ();
  let s = new oc.BRepPrimAPI_MakeBox_2(60, 40, 10).Shape();
  for (const [x, y] of [[10, 10], [50, 10], [10, 30], [50, 30]]) {
    const ax = new oc.gp_Ax2_3(new oc.gp_Pnt_3(x, y, -1), new oc.gp_Dir_4(0, 0, 1));
    const cyl = new oc.BRepPrimAPI_MakeCylinder_3(ax, 4, 12).Shape();
    s = new oc.BRepAlgoAPI_Cut_3(s, cyl, new oc.Message_ProgressRange_1()).Shape();
  }
  return { oc, s };
}
const volumeOf = (oc: any, s: any) => { const p = new oc.GProp_GProps_1(); oc.BRepGProp.VolumeProperties_1(s, p, false, false, false); return p.Mass(); };

test("a closed mesh becomes one closed solid with its own volume, flat triangles merged", async () => {
  const { oc, s } = await block();
  const m = exportTriangles(oc, s, 0.05, 0.3);
  const mv = meshVolume(...((): [Float64Array, Uint32Array] => { const p = prepareMesh(m.pos, m.idx); return [p.pts, p.tris]; })());
  const r = meshSolid(oc, m.pos, m.idx, { exact: false });
  assert.equal(r.solids, 1);
  assert.ok(r.report.closed);
  assert.equal(r.report.holes, 0);
  const v = volumeOf(oc, r.shape);
  assert.ok(Math.abs(v - mv) / mv < 1e-6, `${v} vs mesh ${mv}`);
  assert.ok(Math.abs(v - (24000 - 4 * Math.PI * 16 * 10)) / 24000 < 0.01);
  // top, bottom and the four sides are one face each after merging
  assert.ok(r.faces < m.idx.length / 3, `${r.faces} faces`);
  assert.ok(r.report.merged > 0);
  assert.ok(new oc.BRepCheck_Analyzer(r.shape, true, false).IsValid_2());
});

test("a triangle soup with flipped triangles is wound one way and faces out", async () => {
  const { oc, s } = await block();
  const m = exportTriangles(oc, s, 0.2, 0.5);
  // every point its own (an STL) and every third triangle turned over
  const pos = new Float32Array(m.idx.length * 3);
  for (let t = 0; t < m.idx.length / 3; t++) {
    const order = t % 3 === 0 ? [0, 2, 1] : [0, 1, 2];
    for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) pos[9 * t + 3 * k + c] = m.pos[3 * m.idx[3 * t + order[k]] + c];
  }
  const r = meshSolid(oc, pos, null);
  assert.ok(r.report.flipped > 0);
  assert.equal(r.solids, 1);
  assert.ok(volumeOf(oc, r.shape) > 20000);
});

test("R4-6: a missing patch is reported, closed by a fill, volume within 0.5 %", async () => {
  const { oc, s } = await block();
  const m = exportTriangles(oc, s, 0.05, 0.3);
  // drop the triangles of the top face near one corner
  const keep: number[] = [];
  for (let t = 0; t < m.idx.length / 3; t++) {
    let top = true, near = true;
    for (let k = 0; k < 3; k++) { const p = m.idx[3 * t + k]; if (Math.abs(m.pos[3 * p + 2] - 10) > 1e-6) top = false; if (m.pos[3 * p] > 30 || m.pos[3 * p + 1] > 20) near = false; }
    if (!(top && near)) keep.push(m.idx[3 * t], m.idx[3 * t + 1], m.idx[3 * t + 2]);
  }
  assert.ok(keep.length < m.idx.length);
  const r = meshSolid(oc, m.pos, Uint32Array.from(keep));
  assert.ok(r.report.holes >= 1);
  assert.equal(r.report.filled, r.report.holes);
  assert.equal(r.solids, 1);
  const v = volumeOf(oc, r.shape), want = 24000 - 4 * Math.PI * 16 * 10;
  assert.ok(Math.abs(v - want) / want < 0.005, `${v} vs ${want}`);
});

test("R4-7: about 100,000 triangles make a faceted solid in time", async () => {
  const oc = await occ();
  const sph = new oc.BRepPrimAPI_MakeSphere_1(20).Shape();
  const m = exportTriangles(oc, sph, Number(process.env.MS_LIN ?? 0.0006), 0.05);
  const n = m.idx.length / 3;
  const t0 = Date.now();
  const r = meshSolid(oc, m.pos, m.idx, { merge: false });
  const ms = Date.now() - t0;
  console.log(`${n} triangles: ${ms} ms`);
  assert.ok(n > 50000, `${n}`);
  assert.equal(r.solids, 1);
  assert.ok(ms < 30000);
});

test("an open flat sheet stays a surface: no fill, no solid", async () => {
  const oc = await occ();
  const pos = [0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0];
  const r = meshSolid(oc, pos, [0, 1, 2, 0, 2, 3]);
  assert.equal(r.solids, 0);
  assert.equal(r.report.closed, false);
  assert.equal(r.report.filled, 0);
  assert.ok(r.report.holes >= 1);
});
