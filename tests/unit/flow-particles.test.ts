// Flow analysis, particle paths (src/flow/particles.ts): drag, settling and walls against closed forms and a fine
// integration of the same law, then deposition in a solved laminar pipe against the parabola's own answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { fieldOf, streamlines } from "../../src/flow/plots";
import { dragFactor, FATE_OUT, FATE_WALL, particlePaths, settling } from "../../src/flow/particles";
import { lidAt } from "../../src/flow/lids";
import { runFlow } from "../../src/flow/run";
import type { FlowSolution } from "../../src/flow/plots";

/** A box of cells 0.1 m with one velocity everywhere. */
function box(n: [number, number, number], U: [number, number, number], mu: number, rho: number, h = 0.1) {
  const mesh = buildMesh({ n, h: [h, h, h], o: [0, 0, 0] }, {});
  const f = (k: number) => new Float64Array(mesh.nc).fill(U[k]);
  return fieldOf({ mesh, u: f(0), v: f(1), w: f(2), p: new Float64Array(mesh.nc), mu, rho });
}

/** The same law integrated by RK4 with tiny steps: velocity along x at time T of a particle at rest in a uniform flow U. */
function fine(U: number, d: number, rp: number, rho: number, mu: number, T: number) {
  const tau = rp * d * d / (18 * mu), a = (v: number) => (U - v) / tau * dragFactor(rho * Math.abs(U - v) * d / mu);
  let v = 0, x = 0;
  const n = 20000, h = T / n;
  for (let i = 0; i < n; i++) {
    const k1 = a(v), k2 = a(v + 0.5 * h * k1), k3 = a(v + 0.5 * h * k2), k4 = a(v + h * k3);
    x += h * (v + h * (k1 + k2 + k3) / 6); v += h * (k1 + 2 * k2 + 2 * k3 + k4) / 6;
  }
  return { v, x };
}

test("a small particle at rest in a slow uniform flow takes its speed as 1 − e^(−t/τ) (Stokes), whatever the step", () => {
  // 20 µm, Re 0.007 at the start: Schiller and Naumann's factor 1.005 there (so up to 0.2 % off Stokes); cells of 10 µm, steps of about τ / 2
  const mu = 1.8e-5, rho = 1.2, d = 20e-6, rp = 1000, U = 0.005;
  const f = box([400, 4, 4], [U, 0, 0], mu, rho, 1e-5);
  const r = particlePaths(f, [1e-5, 2e-5, 2e-5], { d, rho: rp }, { start: "rest" });
  const tau = rp * d * d / (18 * mu);
  assert.ok(Math.abs(r.tau / tau - 1) < 1e-12);
  let worst = 0, law = 0, n = 0;
  for (let i = 1; i < r.counts[0]; i++) {
    const t = r.t[i]; if (t > 5 * tau) break; n++;
    worst = Math.max(worst, Math.abs(r.pts[4 * i + 3] - U * (1 - Math.exp(-t / tau))) / U);
    law = Math.max(law, Math.abs(r.pts[4 * i + 3] - fine(U, d, rp, rho, mu, t).v) / U);
  }
  console.log(`Stokes relaxation: ${n} points within 5 τ, worst ${(worst * 100).toFixed(4)} % of U off Stokes, ${(law * 100).toFixed(4)} % off the fine integration`);
  assert.ok(n >= 5 && worst < 3e-3 && law < 5e-4, `${n} points, ${worst}, ${law}`);
  assert.equal(r.fate[0], FATE_OUT); assert.equal(r.exit[0], 1);
});

test("sand of 50 µm thrown into a 5 m/s air flow: speed and distance as the fine integration of the same drag law", () => {
  const mu = 1.8e-5, rho = 1.2, d = 50e-6, rp = 2650, U = 5;
  const f = box([40, 4, 4], [U, 0, 0], mu, rho);
  for (const cfl of [0.3, 0.1]) {
    const r = particlePaths(f, [0.01, 0.2, 0.2], { d, rho: rp }, { start: "rest", cfl });
    let worstV = 0, worstX = 0;
    for (let i = 1; i < r.counts[0]; i++) { const ref = fine(U, d, rp, rho, mu, r.t[i]); worstV = Math.max(worstV, Math.abs(r.pts[4 * i + 3] - ref.v) / U); worstX = Math.max(worstX, Math.abs(r.pts[4 * i] - 0.01 - ref.x) / Math.max(ref.x, 0.05)); if (r.t[i] > 4 * r.tau) break; }
    console.log(`sand 50 µm, cfl ${cfl}: ${r.counts[0]} points, worst speed ${(worstV * 100).toFixed(3)} % of U, worst distance ${(worstX * 100).toFixed(3)} %`);
    assert.ok(worstV < 0.005 && worstX < 0.005, `cfl ${cfl}: ${worstV} ${worstX}`);
  }
});

test("settling in still water: Stokes for 10 µm, the drag law's balance for 100 µm sand", () => {
  const mu = 1e-3, rho = 998, rp = 2650, g = 9.81;
  const stokes = (rp - rho) * g * 10e-6 ** 2 / (18 * mu);
  // Schiller and Naumann's factor is 1 + 0.15 Re^0.687, not 1, at Re 1e-3: 0.12 % slower than Stokes
  assert.ok(Math.abs(settling(10e-6, rp, rho, mu) / stokes - 1) < 3e-3, `${settling(10e-6, rp, rho, mu)} against ${stokes}`);
  const v = settling(100e-6, rp, rho, mu), re = rho * v * 100e-6 / mu, cd = 24 / re * dragFactor(re);
  // weight less buoyancy = drag
  const W = (rp - rho) * g * Math.PI * 1e-12 / 6, D = 0.5 * rho * v * v * cd * Math.PI * 1e-8 / 4;
  console.log(`settling 100 µm sand: ${(v * 1000).toFixed(3)} mm/s (Stokes ${((rp - rho) * g * 1e-8 / (18 * mu) * 1000).toFixed(3)}), Re ${re.toFixed(3)}`);
  assert.ok(Math.abs(D / W - 1) < 1e-9);
  // the path itself ends at that speed
  const f = box([2, 2, 20], [0, 0, 0], mu, rho);
  const r = particlePaths(f, [0.1, 0.1, 1.9], { d: 100e-6, rho: rp, g: [0, 0, -g] }, { start: "rest", exits: p => p !== 4 });
  const i = r.counts[0] - 2;
  assert.equal(r.fate[0], FATE_WALL);
  assert.ok(Math.abs(r.pts[4 * i + 3] / v - 1) < 1e-3, `${r.pts[4 * i + 3]} against ${v}`);
  assert.ok(Math.abs(r.end[2]) < 1e-3);
});

test("a wall with restitution 0.5 throws the particle back at half its speed into it", () => {
  const mu = 1.8e-5, rho = 1.2, rp = 1000, d = 1e-3;
  const f = box([2, 2, 20], [0, 0, 0], mu, rho);
  const r = particlePaths(f, [0.1, 0.1, 1.0], { d, rho: rp, g: [0, 0, -9.81], e: 0.5 }, { start: "rest", exits: p => p !== 4, maxSteps: 3000 });
  assert.ok(r.bounces[0] >= 2, `bounces ${r.bounces[0]}`);
  // the first point after the first hit: its upward speed is half the speed it hit with
  let hit = -1;
  for (let i = 1; i < r.counts[0]; i++) if (r.pts[4 * i + 2] < 1e-3) { hit = i; break; }
  assert.ok(hit > 0);
  const before = r.pts[4 * (hit - 1) + 3], after = r.pts[4 * hit + 3];
  console.log(`bounce: ${before.toFixed(4)} → ${after.toFixed(4)} m/s, ${r.bounces[0]} wall hits`);
  assert.ok(Math.abs(after / before - 0.5) < 0.03, `${after / before}`);
});

test("a neutral tracer follows the streamline", () => {
  const mu = 1.8e-5, rho = 1.2;
  const mesh = buildMesh({ n: [8, 8, 2], h: [0.1, 0.1, 0.1], o: [0, 0, 0] }, {});
  // a solid-body turn about (0.4, 0.4)
  const u = new Float64Array(mesh.nc), v = new Float64Array(mesh.nc);
  for (let c = 0; c < mesh.nc; c++) { u[c] = -(mesh.cx[3 * c + 1] - 0.4); v[c] = mesh.cx[3 * c] - 0.4; }
  const f = fieldOf({ mesh, u, v, w: new Float64Array(mesh.nc), p: new Float64Array(mesh.nc), mu, rho });
  const r = particlePaths(f, [0.6, 0.4, 0.1], { d: 1e-7, rho }, { maxTime: 6 });
  const s = streamlines(f, [0.6, 0.4, 0.1], { maxSteps: 400 });
  let worst = 0;
  for (let i = 0; i < r.counts[0]; i++) worst = Math.max(worst, Math.abs(Math.hypot(r.pts[4 * i] - 0.4, r.pts[4 * i + 1] - 0.4) - 0.2));
  console.log(`tracer on a circle of 0.2 m: worst radius error ${(worst * 1000).toFixed(3)} mm (${s.counts[0]} streamline points)`);
  assert.ok(worst < 0.01);
});

// --- on a solved flow: a laminar pipe along z, gravity across it (−y) -----------------------------------------
function tube(R: number, r: number, L: number, n = 48) {
  const t: number[] = [], fc: number[] = [];
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...a, ...b, ...c); fc.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 0); tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 0);
    tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 1); tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2); tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2);
    tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3);
  }
  return { tris: Float64Array.from(t), face: Int32Array.from(fc), lo: [-R, -R, 0], hi: [R, R, L] };
}

test("sand settling in a laminar pipe lands where the parabola says, at the app's grid levels", () => {
  const R = 10, r = 6, L = 100, rho = 998, mu = 1e-3, rp = 2650;
  const g = tube(R, r, L), size = Math.hypot(2 * R, 2 * R, L);
  const lids = [lidAt(g.tris, g.face, 2, [8, 0, 0], size)!, lidAt(g.tris, g.face, 3, [8, 0, L], size)!];
  const Re = 20, U = Re * mu / (rho * 2 * r * 1e-3), Q = U * Math.PI * (r * 1e-3) ** 2;
  // a vertical fall from y0 = 0.8 r through the axis: Δz = umax / vt · ∫ (1 − y²/r²) dy from −r to y0
  const y0 = 0.8, shape = (y0 - y0 ** 3 / 3) + 2 / 3, d = 25e-6, vt = settling(d, rp, rho, mu);
  const want = 2 * U / vt * r * shape;
  for (const level of [2, 3]) {
    let sol: FlowSolution | null = null;
    const res = runFlow({ tris: g.tris, lo: g.lo, hi: g.hi, lids, rho, mu, level, openings: [{ type: "flow", value: Q }, { type: "pressure", value: 0 }] }, () => {}, s => { sol = s; });
    const f = fieldOf(sol!);
    const z0 = 15e-3, p = particlePaths(f, [0, y0 * r * 1e-3, z0], { d, rho: rp, g: [0, -9.81, 0] });
    const got = (p.end[2] - z0) * 1000;
    console.log(`pipe level ${level}: ${res.cells} cells, umax ${(res.maxSpeed / (2 * U)).toFixed(3)} of 2U, lands ${got.toFixed(2)} mm on (parabola ${want.toFixed(2)} mm, ${((got / want - 1) * 100).toFixed(1)} %), end y ${(p.end[1] * 1000).toFixed(2)} mm, ${p.counts[0]} points`);
    assert.equal(p.fate[0], FATE_WALL);
    assert.ok(Math.abs(got / want - 1) < 0.05, `level ${level}: ${got} against ${want}`);
  }
});
