// Linkage synthesis limits and paths from sketches (docs/FRS-linkage.md, AT-LS2-1..6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { limitMisses, limitProblem, pose, rockerPivot, score, synthesize, type Linkage, type Pt, type SynthResult } from "../../src/linkage/synth";
import { sketchPoints } from "../../src/linkage/fromSketch";
import { loopPolygon, sketchPath } from "../../src/sketch/profile";
import type { SketchFeature } from "../../src/model/types";
import { KNOWN } from "./linkage.test";

const diag = (p: Pt[]) => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};
const near = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const ellipse = (): Pt[] => {
  const t: Pt[] = [];
  for (let i = 0; i < 16; i++) t.push([50 * Math.cos((2 * Math.PI * i) / 16), 25 * Math.sin((2 * Math.PI * i) / 16)]);
  return t;
};
const log = (name: string, r: SynthResult, D: number, ms: number) =>
  console.log(`${name}: point ${(100 * r.pointDev / D).toFixed(3)} %, mu ${(r.minMu * 180 / Math.PI).toFixed(1)}°, misses ${r.misses.join(",") || "none"}, ${ms.toFixed(0)} ms`);

test("AT-LS2-1: both pivots fixed on a known crank-rocker", () => {
  const t: Pt[] = [];
  for (let i = 0; i < 12; i++) t.push(pose(KNOWN, (2 * Math.PI * i) / 12 + 0.3).P);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, limits: { a0: [0, 0], b0: [100, 0] } })[0];
  const D = diag(t);
  log("L1", r, D, performance.now() - t0);
  assert.ok(r.pointDev <= 0.002 * D);
  assert.ok(near(r.linkage.a0, [0, 0]) < 1e-9);
  assert.ok(near(rockerPivot(r.linkage), [100, 0]) < 1e-9);
  assert.deepEqual(r.misses, []);
});

test("AT-LS2-2: D step with the crank pivot fixed", () => {
  const t: Pt[] = [];
  for (let i = 0; i < 8; i++) t.push([80 - 10 * i, 0]);
  for (let i = 0; i < 8; i++) t.push([10 * i, 30 * Math.sin((Math.PI * i) / 8)]);
  const D = diag(t);
  for (const seed of [1, 2]) {
    const t0 = performance.now();
    const r = synthesize(t, { closed: true, seed, limits: { a0: [40, -60] } })[0];
    log(`L2 seed ${seed}`, r, D, performance.now() - t0);
    assert.ok(r.pointDev <= 0.06 * D);
    assert.ok(near(r.linkage.a0, [40, -60]) < 1e-9);
    assert.deepEqual(r.misses, []);
  }
});

test("AT-LS2-3: ellipse with both pivots in a region", () => {
  const t = ellipse(), D = diag(t);
  const g: [number, number, number, number] = [-60, -110, 60, -40];
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, limits: { region: g } })[0];
  log("L3", r, D, performance.now() - t0);
  assert.ok(r.pointDev <= 0.03 * D);
  for (const P of [r.linkage.a0, rockerPivot(r.linkage)]) {
    assert.ok(P[0] >= g[0] - 1e-3 * D && P[0] <= g[2] + 1e-3 * D);
    assert.ok(P[1] >= g[1] - 1e-3 * D && P[1] <= g[3] + 1e-3 * D);
  }
  assert.deepEqual(r.misses, []);
});

test("AT-LS2-4: ellipse with the longest bar limited", () => {
  const t = ellipse(), D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1, limits: { maxLen: 0.8 * D } })[0];
  log("L4", r, D, performance.now() - t0);
  const L = r.linkage;
  assert.ok(r.pointDev <= 0.03 * D);
  assert.ok(Math.max(L.a, L.b, L.c, L.d) <= 0.8 * D * (1 + 1e-3));
  assert.deepEqual(r.misses, []);
});

const sketch = (): SketchFeature => ({
  id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" } as SketchFeature["plane"], rels: [], dims: [],
  ents: [
    { id: "p1", t: "point", x: 0, y: 0 },
    { id: "p2", t: "point", x: 60, y: 0 },
    { id: "c", t: "point", x: 60, y: 20 },
    { id: "p3", t: "point", x: 80, y: 20 },
    { id: "q1", t: "point", x: 70, y: 50 },
    { id: "q2", t: "point", x: 30, y: 60 },
    { id: "l1", t: "line", a: "p1", b: "p2" },
    { id: "a1", t: "arc", c: "c", a: "p2", b: "p3" },
    { id: "s1", t: "spline", pts: ["p3", "q1", "q2"] },
  ],
});

test("AT-LS2-5: points along a sketch chain lie on its curves, evenly", () => {
  const sk = sketch();
  const { pts, closed } = sketchPoints(sk, 16);
  assert.equal(pts.length, 16);
  assert.equal(closed, false);
  const segs = sketchPath(sk).segs;
  const spl = segs.find(s => s.kind === "spline")!;
  const fine = loopPolygon([spl], 40000);
  for (const p of pts) {
    const onLine = Math.abs(p[1]) < 1e-6 && p[0] >= -1e-6 && p[0] <= 60 + 1e-6;
    const onArc = Math.abs(Math.hypot(p[0] - 60, p[1] - 20) - 20) < 1e-6 && p[0] >= 60 - 1e-6;
    let d = Infinity;
    for (const q of fine) d = Math.min(d, near(p, q));
    assert.ok(onLine || onArc || d < 1e-2, `point ${p} off the chain (${d})`);
  }
  // Length along the chain from a dense polyline.
  const poly = [...loopPolygon(segs, 4000), [30, 60] as Pt];
  const cum = [0];
  for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + near(poly[i], poly[i - 1]));
  const along = (p: Pt) => {
    let best = Infinity, s = 0;
    for (let i = 1; i < poly.length; i++) {
      const a = poly[i - 1], b = poly[i], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2));
      const d = near(p, [a[0] + u * dx, a[1] + u * dy]);
      if (d < best) { best = d; s = cum[i - 1] + u * Math.sqrt(L2); }
    }
    return s;
  };
  const s = pts.map(along);
  const step = cum[cum.length - 1] / 15;
  for (let i = 1; i < s.length; i++) assert.ok(Math.abs(s[i] - s[i - 1] - step) < 0.01 * step, `gap ${i}: ${s[i] - s[i - 1]} vs ${step}`);
});

test("AT-LS2-6: limits that cannot hold are refused; a miss ranks last", () => {
  assert.equal(limitProblem({ a0: [0, 200], region: [-60, -110, 60, -40] }), "E-LS-PIVOTOUT");
  assert.equal(limitProblem({ region: [-0.5, -0.5, 0.5, 0.5], minLen: 30 }), "E-LS-GROUNDSHORT");
  assert.equal(limitProblem({ minLen: 50, maxLen: 40 }), "E-LS-LENS");
  assert.equal(limitProblem({ a0: [0, 0], b0: [0, 0] }), "E-LS-SAMEPIVOT");
  assert.equal(limitProblem({ a0: [0, 0], b0: [100, 0], maxLen: 80 }), "E-LS-GROUNDLONG");
  assert.equal(limitProblem({ region: [0, 0, 10, 0] }), "E-LS-REGION");
  assert.equal(limitProblem({ a0: [0, 0], region: [-10, -10, 10, 10], maxLen: 100, minLen: 5 }), null);
  assert.throws(() => synthesize(ellipse(), { closed: true, limits: { a0: [0, 200], region: [-60, -110, 60, -40] } }), /E-LS-PIVOTOUT/);
  const L: Linkage = { ...KNOWN };
  assert.deepEqual(limitMisses(L, { maxLen: 50, region: [-10, -10, 10, 10] }, 1e-6), ["region", "max"]);
  const base = { linkage: L, thetas: [], dir: 1, pointDev: 1, pathDev: 1, minMu: 1, grashof: true } as unknown as SynthResult;
  const keep = { ...base, pointDev: 20, misses: [] }, miss = { ...base, pointDev: 0.1, misses: ["max"] } as SynthResult;
  assert.ok(score(miss, 100) > score(keep as SynthResult, 100));
});
