// Slider-crank synthesis (docs/FRS-linkage.md LS4, AT-LS4-1..6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { couplerAngle, isCrankRocker, pose, synthesize, wrapAngle, type Linkage, type Pt, type SynthResult } from "../../src/linkage/synth";

const deg = Math.PI / 180;
const diag = (p: Pt[]) => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};
const log = (name: string, r: SynthResult, D: number, ms: number) =>
  console.log(`${name}: point ${(100 * r.pointDev / D).toFixed(3)} %, path ${(100 * r.pathDev / D).toFixed(3)} %, timed ${(100 * r.timeDev / D).toFixed(3)} %, angle ${(r.angleDev / deg).toFixed(3)}°, a ${r.linkage.a.toFixed(2)} b ${r.linkage.b.toFixed(2)} e ${(r.linkage.e ?? 0).toFixed(2)}, ${ms.toFixed(0)} ms`);

export const SLIDER: Linkage = { a0: [0, 0], th0: 0, a: 30, b: 90, c: 0, d: 0, p: 50, al: 40 * deg, sigma: 1, slider: true, e: 15 };

test("slider pose keeps B on the line and the rod length", () => {
  for (let i = 0; i < 12; i++) {
    const q = pose(SLIDER, i * 30 * deg);
    assert.ok(Math.abs(q.B[1] - 15) < 1e-9);
    assert.ok(Math.abs(Math.hypot(q.B[0] - q.A[0], q.B[1] - q.A[1]) - 90) < 1e-9);
  }
  assert.ok(isCrankRocker(SLIDER));
  assert.ok(!isCrankRocker({ ...SLIDER, b: 40 }));
});

test("AT-LS4-1: known slider-crank, 12 points", () => {
  const t = Array.from({ length: 12 }, (_, i) => pose(SLIDER, i * 30 * deg + 0.3).P);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, kind: "slider" })[0];
  log("S1", r, D, performance.now() - t0);
  assert.ok(r.linkage.slider);
  assert.ok(r.pointDev <= 0.002 * D, `point ${r.pointDev / D}`);
});

test("AT-LS4-2: straight 100 mm run, 10 points", () => {
  const t: Pt[] = Array.from({ length: 10 }, (_, i) => [100 * i / 9, 0]);
  const t0 = performance.now();
  const r = synthesize(t, { closed: false, seed: 1, kind: "slider" })[0];
  log("S2", r, 100, performance.now() - t0);
  assert.ok(r.pointDev <= 0.005 * 100, `point ${r.pointDev}`);
});

test("AT-LS4-3: ellipse, 16 points", () => {
  const t: Pt[] = Array.from({ length: 16 }, (_, i) => [50 * Math.cos(i * TAU16), 25 * Math.sin(i * TAU16)]);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, kind: "slider" })[0];
  log("S3", r, D, performance.now() - t0);
  assert.ok(r.pointDev <= 0.05 * D, `point ${r.pointDev / D}`);
});
const TAU16 = (2 * Math.PI) / 16;

test("AT-LS4-4: known slider-crank, timed 30° steps", () => {
  const timing = Array.from({ length: 12 }, (_, i) => i * 30 * deg);
  const t = timing.map(v => pose(SLIDER, v + 0.3).P);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, kind: "slider", timing })[0];
  log("S4", r, D, performance.now() - t0);
  assert.ok(r.timeDev <= 0.002 * D, `timed ${r.timeDev / D}`);
});

test("AT-LS4-5: five coupler poses of a known slider-crank", () => {
  const qs = [0, 60, 130, 200, 270].map(v => pose(SLIDER, v * deg + 0.3));
  const t = qs.map(q => q.P);
  const orient = qs.map(q => wrapAngle(couplerAngle(q) + 25 * deg));
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: false, seed: 1, kind: "slider", orient })[0];
  log("S5", r, D, performance.now() - t0);
  assert.ok(r.timeDev <= 0.002 * D, `timed ${r.timeDev / D}`);
  assert.ok(r.angleDev <= 0.2 * deg, `angle ${r.angleDev / deg}°`);
});

test("AT-LS4-6: one or two coupler angles are refused for a slider-crank", () => {
  const t: Pt[] = Array.from({ length: 6 }, (_, i) => [10 * i, i % 2]);
  assert.throws(() => synthesize(t, { closed: false, kind: "slider", orient: [0, 0.2, null, null, null, null] }), /E-LS-ORIENT3/);
});

test("slider results leave the caller's limits alone", () => {
  const t: Pt[] = Array.from({ length: 8 }, (_, i) => [10 * i, 3 * Math.sin(i)]);
  const limits = { b0: [100, 0] as Pt };
  synthesize(t, { closed: false, seed: 1, kind: "slider", limits });
  assert.deepEqual(limits.b0, [100, 0]);
});

// AT-LS4-7: the built slider-crank's coupler point stays on the solver's curve.
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import { partRefs } from "../../src/asm/refGeo";
import { solve, type Geo } from "../../src/asm/solver";
import { checkAsm } from "../../src/script/api";
import { buildLinkage, placements } from "../../src/linkage/build";
import { occ } from "./occ";

test("AT-LS4-7 built slider-crank: the coupler point follows the solver's curve", async () => {
  for (const L of [SLIDER, { ...SLIDER, e: -12, th0: 0.3, a0: [5, -8] as [number, number] }]) {
    const b = buildLinkage(L, 0.4, 1);
    const d = b.doc;
    checkAsm(d);
    assert.deepEqual(d.components.map(c => c.name), ["Ground", "Crank", "Coupler", "Slider"]);
    assert.equal(d.mates?.length, 7);
    const m = new Modeller(await occ());
    const geos = new Map<string, Map<string, Geo>>();
    for (const [k, e] of Object.entries(d.parts)) {
      const r = m.evaluate(e.doc as PartDoc);
      assert.ok(r.body, `${e.name} builds`);
      const data = analyzeMesh(m.mesh(r.body, e.name, [0.7, 0.7, 0.7]) as never);
      geos.set(k, partRefs(data, r.body.names, p => p, v => v));
    }
    const geo = (p: string, f: string) => geos.get(p)?.get(f) ?? null;
    const apply = (tf: number[], p: number[]) => [tf[0] * p[0] + tf[1] * p[1] + tf[2] * p[2] + tf[3], tf[4] * p[0] + tf[5] * p[1] + tf[6] * p[2] + tf[7]];
    let worst = 0;
    for (let k = 0; k < 12; k++) {
      const th = 0.4 + (k * Math.PI * 2) / 12;
      const at = placements(L, th - 0.05, b.t), now = placements(L, th, b.t);
      const doc: AsmDoc = JSON.parse(JSON.stringify(d));
      for (const c of doc.components) {
        if (c.id === b.ids.crank) { c.tf = now.crank; c.fixed = true; }
        else if (c.id === b.ids.coupler) c.tf = at.coupler;
        else if (c.id === b.ids.rocker) c.tf = at.rocker;
      }
      const s = solve({ doc, geo, size: 100 });
      assert.ok(s.ok, `angle ${k}: ${s.bad} ${s.missing}`);
      const P = apply(s.tfs[b.ids.coupler] ?? doc.components.find(c => c.id === b.ids.coupler)!.tf, b.p);
      const want = pose(L, th).P;
      worst = Math.max(worst, Math.hypot(P[0] - want[0], P[1] - want[1]));
    }
    console.log(`S7 e=${L.e}: worst ${worst.toExponential(2)} mm`);
    assert.ok(worst <= 1e-3 * 120, `worst ${worst}`);
  }
});
