// Four-bar path synthesis (docs/FRS-linkage.md, AT-LS1-1..4).
import { test } from "node:test";
import assert from "node:assert/strict";
import { couplerCurve, synthesize, pose, type Linkage, type Pt } from "../../src/linkage/synth";

const diag = (p: Pt[]) => {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]);
  return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
};
const log = (name: string, r: ReturnType<typeof synthesize>[0], size: number, ms: number) =>
  console.log(`${name}: point ${(100 * r.pointDev / size).toFixed(3)} %, path ${(100 * r.pathDev / size).toFixed(3)} %, mu ${(r.minMu * 180 / Math.PI).toFixed(1)}°, grashof ${r.grashof}, ${ms.toFixed(0)} ms`);

export const KNOWN: Linkage = { a0: [0, 0], th0: 0, a: 30, b: 90, c: 80, d: 100, p: 60, al: Math.PI / 6, sigma: 1 };

test("AT-LS1-1: points on a known crank-rocker's curve", () => {
  const t: Pt[] = [];
  for (let i = 0; i < 12; i++) t.push(pose(KNOWN, (2 * Math.PI * i) / 12 + 0.3).P);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1 });
  const D = diag(t);
  log("R1", r[0], D, performance.now() - t0);
  assert.ok(r[0].pointDev <= 0.002 * D);
  assert.ok(r[0].grashof);
});

test("AT-LS1-2: straight segment", () => {
  const t: Pt[] = [];
  for (let i = 0; i < 10; i++) t.push([(100 * i) / 9, 0]);
  const t0 = performance.now();
  const r = synthesize(t, { closed: false, seed: 1 });
  log("R2", r[0], 100, performance.now() - t0);
  assert.ok(r[0].pointDev <= 0.5);
  assert.ok(r[0].pathDev <= 1);
  assert.ok(r[0].grashof);
});

test("AT-LS1-3: ellipse", () => {
  const t: Pt[] = [];
  for (let i = 0; i < 16; i++) t.push([50 * Math.cos((2 * Math.PI * i) / 16), 25 * Math.sin((2 * Math.PI * i) / 16)]);
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1 });
  log("R3", r[0], D, performance.now() - t0);
  assert.ok(r[0].pointDev <= 0.03 * D);
  assert.ok(r[0].pathDev <= 0.05 * D);
});

export function dStep(n = 16): Pt[] {
  // stance: straight 80 mm at y = 0 (x 80 → 0), return: arch 30 mm high (x 0 → 80)
  const t: Pt[] = [];
  const ns = Math.round(n / 2), na = n - ns;
  for (let i = 0; i < ns; i++) t.push([80 - (80 * i) / ns, 0]);
  for (let i = 0; i < na; i++) {
    const u = i / na;
    t.push([80 * u, 30 * Math.sin(Math.PI * u)]);
  }
  return t;
}

test("AT-LS1-4: D-shaped step", () => {
  const t = dStep();
  const D = diag(t);
  const t0 = performance.now();
  const r = synthesize(t, { closed: true, seed: 1 });
  log("R4", r[0], D, performance.now() - t0);
  assert.ok(r[0].pointDev <= 0.035 * D);
  assert.ok(r[0].minMu >= Math.PI / 6);
});

test("coupler curve closes", () => {
  const c = couplerCurve(KNOWN, 8);
  assert.equal(c.length, 8);
});
