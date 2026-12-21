// Topology optimisation (FR-TOP-003..006, FR-TOP-009): a part on a voxel grid, and the result as a closed surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MeshBody } from "../../src/sim/body";
import { boxTris } from "../../src/flow/cases";
import { voxelise, facePoints } from "../../src/topo/voxel";
import { isoSurface, matchIso, meshVolume, nodeField, shareAt } from "../../src/topo/iso";
import { optimise } from "../../src/topo/simp";
import type { StudyProblem } from "../../src/sim/run";

/** Triangles of the box face on side `s` (0/1) of axis `a`. */
function face(lo: number[], hi: number[], a: number, s: number): Float64Array {
  const all = boxTris(lo, hi), out: number[] = [], v = s ? hi[a] : lo[a];
  for (let t = 0; t < all.length; t += 9) if ([0, 3, 6].every((q) => Math.abs(all[t + q + a] - v) < 1e-12)) out.push(...all.slice(t, t + 9));
  return Float64Array.from(out);
}

const lo = [0, 0, 0], hi = [100, 20, 20];
const body = new MeshBody(boxTris(lo, hi));
const study = (extra: Partial<StudyProblem> = {}): StudyProblem => ({
  fixed: [{ tris: face(lo, hi, 0, 0) }],
  loads: [{ tris: face(lo, hi, 0, 1), force: [0, -1000, 0] }],
  problems: [], supportIds: ["s1"], ...extra,
});

test("face points cover the area", () => {
  const fp = facePoints(face(lo, hi, 0, 1), 3);
  const a = fp.w.reduce((x, y) => x + y, 0);
  assert.ok(Math.abs(a - 400) < 1e-9, `area ${a}`);
  for (let t = 0; t < fp.n.length; t += 3) assert.ok(Math.abs(fp.n[t] - 1) < 1e-12);
});

test("a beam on the grid: size, held end, the whole load, kept layers", () => {
  const v = voxelise(body, study(), 210000, 0.3, 4000, { supports: ["s1"], loads: ["l1"] });
  assert.deepEqual(v.problems, []);
  const p = v.problem!;
  assert.ok(v.live > 2800 && v.live < 5200, `live ${v.live}`);
  assert.equal(v.live, p.nx * p.ny * p.nz);
  assert.ok(Math.abs(v.applied[1] + 1000) < 1e-9 && Math.abs(v.applied[0]) < 1e-12);
  const mx = p.nx + 1, my = p.ny + 1;
  for (let k = 0; k <= p.nz; k++) for (let j = 0; j <= p.ny; j++) for (let i = 0; i <= p.nx; i++) {
    const q = i + mx * (j + my * k);
    assert.equal(p.held[3 * q], i === 0 ? 1 : 0, `node ${i} ${j} ${k} of ${p.nx} ${p.ny} ${p.nz} h ${p.h} o ${v.grid.o}`);
  }
  assert.equal(v.kept, 2 * p.ny * p.nz);
});

test("what a voxel grid cannot carry is refused", () => {
  const tilt = new Float64Array([0, 0, 0, 10, 0, 5, 0, 10, 0]);
  const codes = (pb: StudyProblem) => voxelise(body, pb, 210000, 0.3, 500).problems.map((x) => x.code);
  assert.deepEqual(codes(study({ fixed: [{ tris: tilt, mode: "sliding" }] })), ["E-TOP-SUPPORT"]);
  assert.deepEqual(codes(study({ fixed: [{ tris: face(lo, hi, 0, 0), spring: { kn: 1, kt: 1 } }] })), ["E-TOP-SUPPORT"]);
  assert.deepEqual(codes(study({ loads: [{ tris: face(lo, hi, 0, 1), moment: [1, 0, 0] }] })), ["E-TOP-LOAD"]);
  assert.deepEqual(codes(study({ gravity: [0, 0, -9810] })), ["E-TOP-BODYLOAD"]);
  assert.deepEqual(codes(study({ fixed: [] })), ["E-TOP-NOSUPPORT"]);
  // A sliding face along an axis holds only that axis.
  const v = voxelise(body, study({ fixed: [{ tris: face(lo, hi, 0, 0), mode: "sliding" }, { tris: face(lo, hi, 2, 0), mode: "dirs", dirs: [false, true, true] }] }), 210000, 0.3, 500);
  assert.deepEqual(v.problems, []);
  let x = 0, y = 0;
  for (let q = 0; q < v.problem!.held.length; q += 3) { x += v.problem!.held[q]; y += v.problem!.held[q + 1]; }
  assert.ok(x > 0 && y > 0);
});

test("pressure pushes against the outward normal", () => {
  const v = voxelise(body, study({ loads: [{ tris: face(lo, hi, 1, 1), pressure: 2 }] }), 210000, 0.3, 500);
  assert.ok(Math.abs(v.applied[1] + 2 * 2000) < 1e-6, `${v.applied}`);
});

test("solid block: closed surface with the block's volume", () => {
  const v = voxelise(body, study(), 210000, 0.3, 1500);
  const p = v.problem!;
  const x = new Float32Array(p.kind.length).fill(1);
  const t = isoSurface(v.grid, x, p.kind, 0.5);
  const vol = meshVolume(t);
  assert.ok(vol > 0, `volume ${vol}`);
  // Cut at 0.5 halfway to the padding: the grid's box grown by half a cell all round.
  const g = v.grid, e = (n: number) => n * g.h + g.h;
  assert.ok(Math.abs(vol / (e(g.nx) * e(g.ny) * e(g.nz)) - 1) < 0.02, `${vol}`);
});

test("optimised beam: kept volume near the target, stiffer than a uniform part of that weight", () => {
  const v = voxelise(body, study(), 210000, 0.3, 2500);
  const r = optimise(v.problem!, { target: 0.4, maxIt: 60, rmin: 1.5 });
  assert.ok(Math.abs(r.vol - 0.4) < 0.01, `vol ${r.vol}`);
  // A uniform density of 0.4 is 0.4³ as stiff under SIMP (15.6 × the compliance); a beam layout of 40 % does
  // about as well as 2.5 to 3.5 × the full part's.
  assert.ok(r.c < 3.5 * r.cFull, `c ${r.c} full ${r.cFull}`);
  const vol = meshVolume(isoSurface(v.grid, r.x, v.problem!.kind));
  // the surface stands half a cell out of the part, so its own volume reads high: the share inside the part is the measure
  assert.ok(vol > 0.3 * 40000 && vol < 0.7 * 40000, `iso volume ${vol}`);
  const iso = matchIso(v.grid, r.x, v.problem!.kind);
  const share = shareAt(v.grid, v.problem!.kind, nodeField(v.grid, r.x, v.problem!.kind), iso);
  assert.ok(Math.abs(share - r.vol) < 0.02, `share ${share} at ${iso}`);
});
