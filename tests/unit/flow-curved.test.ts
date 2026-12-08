// Where the wind tunnel makes cells finer for curvature: a wing's nose asks for them, a flat plate, a sphere far
// larger than its cells and a sharp box edge do not (src/flow/curved.ts).
import test from "node:test";
import assert from "node:assert/strict";
import { curveLevels, curvedSurface, CURVE_CELLS, CURVE_MIN } from "../../src/flow/curved";
import { nacaWing, sphereTris, boxTris } from "../../src/flow/cases";

test("levels by radius: none for a gentle curve or an edge, one more for each halving below four cells per radius", () => {
  assert.equal(curveLevels(CURVE_CELLS, 1), 0);
  assert.equal(curveLevels(2, 1), 1);
  assert.equal(curveLevels(1, 1), 2);
  assert.equal(curveLevels(0.5, 1), 3);
  assert.equal(curveLevels(0.3, 1), 3);
  assert.equal(curveLevels(CURVE_MIN / 2, 1), 0);
  assert.equal(curveLevels(1, 1, 1), 1);
  assert.equal(curveLevels(NaN, 1), 0);
});

test("NACA 0012 with 96 cells per chord: finer cells at the nose only", () => {
  const chord = 1000, tris = nacaWing("0012", chord, 4000, 200), h = chord / 96;
  const s = curvedSurface(tris, h);
  assert.ok(s.levels.length > 0, "no samples");
  let xmax = 0; const seen = new Set<number>();
  for (let i = 0; i < s.levels.length; i++) { xmax = Math.max(xmax, s.pts[3 * i]); seen.add(s.levels[i]); }
  console.log(`NACA 0012 nose: ${s.levels.length} samples up to x ${xmax.toFixed(1)} mm, levels ${[...seen]}, smallest radius ${s.radius.toFixed(2)} mm (nose radius 15.9)`);
  assert.ok(xmax < 0.1 * chord, `samples reach x ${xmax}`);
  assert.ok(seen.size <= 2, `levels ${[...seen]}`);
  assert.ok(s.radius > 5 && s.radius < 40, `radius ${s.radius}`);
  assert.ok(s.at(0, 0, 0, h) >= 1);
  assert.equal(s.at(500, 0, 60, h), 0);
  assert.equal(s.at(1000, 0, 0, h), 0);
  // capped by the caller
  const one = curvedSurface(tris, h, 1);
  for (let i = 0; i < one.levels.length; i++) assert.equal(one.levels[i], 1);
});

test("the same wing wound inside out gives the same answer", () => {
  const tris = nacaWing("0012", 1000, 4000, 200), flip = new Float64Array(tris.length);
  for (let t = 0; t < tris.length / 9; t++) for (let a = 0; a < 3; a++) { flip[9 * t + a] = tris[9 * t + a]; flip[9 * t + 3 + a] = tris[9 * t + 6 + a]; flip[9 * t + 6 + a] = tris[9 * t + 3 + a]; }
  const a = curvedSurface(tris, 1000 / 96), b = curvedSurface(flip, 1000 / 96);
  assert.equal(a.levels.length, b.levels.length);
  assert.ok(Math.abs(a.radius - b.radius) < 1e-9 * a.radius);
});

test("a sphere of 40 cells across and a box ask for nothing", () => {
  assert.equal(curvedSurface(sphereTris(1000, 5), 1000 / 40).levels.length, 0);
  assert.equal(curvedSurface(boxTris([0, 0, 0], [100, 50, 20]), 5).levels.length, 0);
});

test("a sphere of 4 cells across asks for nothing: a dome is not a nose", () => {
  assert.equal(curvedSurface(sphereTris(1000, 5), 250).levels.length, 0);
});

// a tube along x, or (half) only its side facing −y
const tube = (R: number, n: number, len: number, half = false): Float64Array => {
  const T: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
    if (half && Math.sin((a + b) / 2) > 0) continue;
    const p = [0, R * Math.sin(a), R * Math.cos(a)], q = [0, R * Math.sin(b), R * Math.cos(b)], p2 = [len, p[1], p[2]], q2 = [len, q[1], q[2]];
    T.push(...p, ...p2, ...q2, ...p, ...q2, ...q);
  }
  return Float64Array.from(T);
};

test("a round nose two cells in radius asks for finer cells; the same tube all the way round does not", () => {
  // half a tube = a rounded edge facing one way (a wing's nose); the whole tube = a thin body, the grid level's business
  const nose = curvedSurface(tube(100, 64, 3000, true), 50);
  assert.ok(nose.levels.length > 0);
  assert.ok(nose.at(1500, -100, 0, 50) >= 1);
  assert.equal(curvedSurface(tube(100, 64, 3000), 50).levels.length, 0);
});

test("a rounded spot shorter than eight cells asks for nothing", () => {
  assert.equal(curvedSurface(tube(100, 64, 300, true), 50).levels.length, 0);
});

test("a round tube of coarse facets (0.2 rad each) and 10 cells per radius asks for nothing", () => {
  // the app's tessellation: 32 flat strips round a tube of radius 600, cells of 60
  const R = 600, n = 32, len = 3000, T: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n, b = (2 * Math.PI * (i + 1)) / n;
    const p = [0, R * Math.cos(a), R * Math.sin(a)], q = [0, R * Math.cos(b), R * Math.sin(b)], p2 = [len, p[1], p[2]], q2 = [len, q[1], q[2]];
    T.push(...p, ...q, ...q2, ...p, ...q2, ...p2);
  }
  assert.equal(curvedSurface(Float64Array.from(T), 60).levels.length, 0);
});
