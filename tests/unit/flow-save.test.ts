// A solved flow kept with the model (src/flow/save.ts) against the solve itself. The limits were set before the code:
// cut plane speed and pressure within 0.1 % of their range, the same streamlines, wall pressure and films within
// 0.5 %, through the results file and back, at grid level 2 (the app's coarse levels).
import { test } from "node:test";
import assert from "node:assert/strict";
import { fieldOf, filmValues, planeSlice, streamlines, surfaceValues, type FlowSolution } from "../../src/flow/plots";
import { runFlow } from "../../src/flow/run";
import { runTunnel } from "../../src/flow/tunnel";
import { lidAt } from "../../src/flow/lids";
import { boxTris } from "../../src/flow/cases";
import { FLOW_SAVE_LIMIT, keepFrames, packFlow, unpackFlow, type FlowSaved } from "../../src/flow/save";
import { decodeValue, encodeValue } from "../../src/sim/resultsFile";
import { cellAt } from "../../src/flow/mesh";

/** A tube along z: outer radius R, bore r, length L (mm); faces 0 = bore, 1 = outside, 2 = bottom ring, 3 = top ring. */
function tube(R: number, r: number, L: number, n = 48) {
  const t: number[] = [], f: number[] = [];
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...a, ...b, ...c); f.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 0); tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 0);
    tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 1); tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2); tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2);
    tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3);
  }
  return { tris: Float64Array.from(t), face: Int32Array.from(f), lo: [-R, -R, 0], hi: [R, R, L] };
}

const g = tube(15, 10, 60), size = Math.hypot(30, 30, 60);
const lids = [lidAt(g.tris, g.face, 2, [12, 0, 0], size)!, lidAt(g.tris, g.face, 3, [12, 0, 60], size)!];
const water = { tris: g.tris, lo: g.lo, hi: g.hi, lids, rho: 998, mu: 1e-3 };

function through(sol: FlowSolution): { back: FlowSolution; bytes: number; saved: FlowSaved } {
  const got = packFlow(sol, fieldOf(sol))!;
  const { json, bin } = encodeValue(got.saved, true);
  const saved = decodeValue(json, bin) as FlowSaved;
  return { back: unpackFlow(saved), bytes: bin.length, saved };
}
const worst = (a: ArrayLike<number>, b: ArrayLike<number>, range: number) => { let w = 0; for (let i = 0; i < a.length; i++) { assert.equal(Number.isNaN(a[i]), Number.isNaN(b[i]), `value ${i}`); if (!Number.isNaN(a[i])) w = Math.max(w, Math.abs(a[i] - b[i]) / range); } return w; };

test("an internal flow with heat, at 1 bar, comes back from the file with its plots, films and wall pressures", () => {
  let sol: FlowSolution | null = null;
  runFlow({ ...water, openings: [{ type: "flow", out: false, value: 2 / 6e4 }, { type: "pressure", value: 1e5 }], level: 2, heat: { cp: 4182, k: 0.6, inlet: 20, walls: { kind: "temp", T: 60 } } }, () => {}, s => { sol = s; });
  const s0 = sol! as FlowSolution, { back, bytes } = through(s0), a = fieldOf(s0), b = fieldOf(back);
  assert.equal(b.mesh.nc, a.mesh.nc);
  assert.ok(bytes / a.mesh.nc < 140, `${bytes / a.mesh.nc} bytes a cell`);
  for (let i = 0; i < 400; i++) { const x = -0.012 + 0.024 * ((i * 37) % 97) / 97, y = -0.012 + 0.024 * ((i * 53) % 89) / 89, z = 0.06 * ((i * 71) % 83) / 83; assert.equal(cellAt(b.mesh, x, y, z), cellAt(a.mesh, x, y, z)); }
  for (const axis of [0, 2]) {
    const p = planeSlice(a, axis, axis ? 0.03 : 0.0004), q = planeSlice(b, axis, axis ? 0.03 : 0.0004);
    assert.ok(worst(p.speed, q.speed, a.top) < 1e-3);
    // a slice holds 32-bit floats: at 1 bar they are 0.008 Pa apart
    assert.ok(worst(p.p, q.p, 1) < 1e-3 * (a.pmax - a.pmin) + 0.008, "pressure differences of a few pascals at 1 bar");
    assert.ok(worst(p.t!, q.t!, 40) < 1e-3);
  }
  const seeds = [0, 0, 0.001, 0.004, 0, 0.001, 0, -0.007, 0.001], l = streamlines(a, seeds), m = streamlines(b, seeds);
  assert.equal(l.counts.length, m.counts.length);
  l.counts.forEach((n, i) => assert.ok(Math.abs(n - m.counts[i]) <= 1));
  // points on the bore
  const pos: number[] = [], nrm: number[] = [];
  for (let i = 0; i < 24; i++) for (const z of [0.01, 0.03, 0.05]) { const c = Math.cos(i * 0.26), s = Math.sin(i * 0.26); pos.push(0.01 * c, 0.01 * s, z); nrm.push(-c, -s, 0); }
  const w = surfaceValues(a, pos, nrm, false), v = surfaceValues(b, pos, nrm, false);
  assert.ok(w.n > 60);
  assert.ok(worst(w.p, v.p, a.pmax - a.pmin) < 5e-3);
  assert.ok(worst(w.tau, v.tau, w.tmax) < 5e-3);
  const f = filmValues(a, pos, nrm), g = filmValues(b, pos, nrm), top = Math.max(...f.h.filter(x => !Number.isNaN(x)));
  assert.ok(f.n > 60 && worst(f.h, g.h, top) < 5e-3 && worst(f.t, g.t, 40) < 5e-3);
});

test("a wind tunnel at an angle comes back in the model's axes", () => {
  let sol: FlowSolution | null = null;
  const tris = boxTris([0, 0, 0], [100, 60, 20]);
  runTunnel({ tris, lo: [0, 0, 0], hi: [100, 60, 20], wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: { ahead: 2, behind: 3, side: 1.5, above: 1.5 }, angle: { attack: 5, slip: 0 }, speed: 10, rho: 1.2, mu: 1.8e-5, level: 1, iterations: 40 } as never, () => {}, s => { sol = s; });
  const s0 = sol! as FlowSolution, { back } = through(s0), a = fieldOf(s0), b = fieldOf(back);
  assert.ok(s0.turn && back.turn);
  const win = { lo: [-0.05, -0.05], hi: [0.2, 0.1] }, p = planeSlice(a, 1, 0.031, 120), q = planeSlice(b, 1, 0.031, 120);
  void win;
  assert.ok(worst(p.speed, q.speed, a.top) < 1e-3 && worst(p.p, q.p, a.pmax - a.pmin) < 1e-3);
  const pos = [0.05, 0.03, 0.02, 0.02, 0.01, 0.02], nrm = [0, 0, 1, 0, 0, 1], w = surfaceValues(a, pos, nrm), v = surfaceValues(b, pos, nrm);
  assert.ok(worst(w.p, v.p, a.pmax - a.pmin) < 5e-3 && worst(w.tau, v.tau, Math.max(w.tmax, 1e-9)) < 5e-3);
});

test("a long run in time keeps evenly spaced pictures, and a flow past the limit only its numbers", () => {
  assert.deepEqual(keepFrames(5, 9), [0, 1, 2, 3, 4]);
  assert.deepEqual(keepFrames(121, 5), [0, 30, 60, 90, 120]);
  assert.deepEqual(keepFrames(10, 1), []);
  let sol: FlowSolution | null = null;
  runFlow({ ...water, openings: [{ type: "flow", out: false, value: 2 / 6e4 }, { type: "pressure", value: 0 }], level: 1 }, () => {}, s => { sol = s; });
  const s0 = sol! as FlowSolution, nc = s0.mesh.nc, f = (k: number) => Float32Array.from({ length: nc }, (_, c) => s0.w[c] * k);
  const ks = [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5];
  s0.frames = { t: ks, u: ks.map(f), v: ks.map(f), w: ks.map(f), p: ks.map(f) };
  assert.equal(packFlow(s0, fieldOf(s0), 1000), null);
  let cut = 0; for (let c = 0; c < nc; c++) if (s0.mesh.wallA[c] > 0 || s0.mesh.share[c] !== 1) cut++;
  const tight = packFlow(s0, fieldOf(s0), nc * 66 + 64 * cut + 3 * 8 * nc)!;
  assert.deepEqual(tight.frames, [0, 3, 6]);
  const { back } = through(s0);
  assert.equal(back.frames!.t.length, 7);
  const top = Math.max(...s0.frames.w[6].map(Math.abs));
  assert.ok(worst(s0.frames.w[4], back.frames!.w[4], top) < 1e-3);
  // a picture's own plane, whose gradients are made again from the neighbours
  const pic = (s: FlowSolution) => fieldOf({ ...s, u: Float64Array.from(s.frames!.u[4]), v: Float64Array.from(s.frames!.v[4]), w: Float64Array.from(s.frames!.w[4]), p: Float64Array.from(s.frames!.p[4]), frames: undefined, plots: undefined });
  const a = planeSlice(pic(s0), 0, 0.0004), b = planeSlice(pic(back), 0, 0.0004);
  let sum = 0, n = 0; for (let i = 0; i < a.speed.length; i++) if (!Number.isNaN(a.speed[i])) { sum += Math.abs(a.speed[i] - b.speed[i]); n++; }
  assert.ok(sum / n / a.vmax < 0.02, `pictures ${sum / n / a.vmax}`);
  assert.ok(FLOW_SAVE_LIMIT > 1e8);
});
