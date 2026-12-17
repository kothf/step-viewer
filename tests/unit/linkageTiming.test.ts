// Linkage synthesis with timing and coupler angles (docs/FRS-linkage.md, AT-LS3-1..4, AT-LS3-6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { couplerAngle, pose, synthesize, wrapAngle, type Pt, type SynthResult } from "../../src/linkage/synth";
import { KNOWN } from "./linkage.test";

const deg = Math.PI / 180;
const diag = (p: Pt[]) => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};
const log = (name: string, r: SynthResult, D: number, ms: number) =>
  console.log(`${name}: timed ${(100 * r.timeDev / D).toFixed(3)} %, point ${(100 * r.pointDev / D).toFixed(3)} %, angle ${(r.angleDev / deg).toFixed(3)}°, mu ${(r.minMu / deg).toFixed(1)}°, ${ms.toFixed(0)} ms`);
/** The crank angles of a result, from its first point. */
const steps = (r: SynthResult) => r.thetas.map(v => r.dir * (v - r.thetas[0]));

test("AT-LS3-1: known crank-rocker, 12 points at 30° crank steps", () => {
  const timing = Array.from({ length: 12 }, (_, i) => i * 30 * deg);
  const t = timing.map(v => pose(KNOWN, v + 0.3).P);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, timing })[0];
  log("T1", r, D, performance.now() - t0);
  assert.ok(r.timeDev <= 0.002 * D, `timed ${r.timeDev / D}`);
  steps(r).forEach((v, i) => assert.ok(Math.abs(v - timing[i]) < 1e-9));
});

test("AT-LS3-2: straight 100 mm run, 6 points 20° apart", () => {
  const timing = Array.from({ length: 6 }, (_, i) => i * 20 * deg);
  const t: Pt[] = timing.map((_, i) => [20 * i, 0]);
  const t0 = performance.now();
  const r = synthesize(t, { closed: false, seed: 1, timing })[0];
  log("T2", r, 100, performance.now() - t0);
  assert.ok(r.timeDev <= 0.01 * 100, `timed ${r.timeDev}`);
});

test("AT-LS3-3: five coupler poses of a known linkage (motion generation)", () => {
  const th = [0, 60, 120, 180, 240].map(v => v * deg);
  const qs = th.map(v => pose(KNOWN, v + 0.3));
  const t = qs.map(q => q.P);
  const orient = qs.map(q => wrapAngle(couplerAngle(q) + 40 * deg));
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: false, seed: 1, orient })[0];
  log("T3", r, D, performance.now() - t0);
  assert.ok(r.timeDev <= 0.002 * D, `timed ${r.timeDev / D}`);
  assert.ok(r.angleDev <= 0.2 * deg, `angle ${r.angleDev / deg}°`);
  r.thetas.forEach((v, i) => {
    const e = wrapAngle(couplerAngle(pose(r.linkage, v)) + r.beta - orient[i]);
    assert.ok(Math.abs(e) <= 0.2 * deg);
  });
});

test("AT-LS3-4: ellipse, 16 evenly timed points", () => {
  const timing = Array.from({ length: 16 }, (_, i) => (i * 360 / 16) * deg);
  const t: Pt[] = timing.map(v => [50 * Math.cos(v), 25 * Math.sin(v)]);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, timing })[0];
  log("T4", r, D, performance.now() - t0);
  assert.ok(r.timeDev <= 0.05 * D, `timed ${r.timeDev / D}`);
});

test("AT-LS3-6: bad timing or angles are refused", () => {
  const t: Pt[] = Array.from({ length: 6 }, (_, i) => [10 * i, i % 2]);
  const bad = (o: object, code: string) => assert.throws(() => synthesize(t, { closed: false, ...o }), new RegExp(code));
  bad({ timing: [0, 1, 2] }, "E-LS-TIMING");
  bad({ timing: [0, 1, 1, 2, 3, 4] }, "E-LS-TIMING");
  bad({ timing: [0, 1, 2, 3, 4, 7] }, "E-LS-TIMING");
  bad({ timing: [0, 1, 2, 3, 4, NaN] }, "E-LS-TIMING");
  bad({ orient: [0, null, null, null, null, null] }, "E-LS-ORIENT");
  bad({ orient: [0, 1] }, "E-LS-ORIENT");
});
