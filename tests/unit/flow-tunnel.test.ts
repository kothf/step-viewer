// Flow analysis: the wind tunnel (src/flow/tunnel.ts, docs/FRS-flow.md FL2): the box around a model, its frontal
// area, the air around it as a region, and the drag of a sphere against the published curve (AT-FL2-1, 5, 6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxTris, sphereTris } from "../../src/flow/cases";
import { solveFlow, wallForce, wallLoads } from "../../src/flow/solve";
import { TUNNEL_SIZE, defaultUp, frontalArea, runTunnel, tunnelBox, tunnelMesh, type TunnelSetup } from "../../src/flow/tunnel";

const D = 100, lo = [-D / 2, -D / 2, -D / 2], hi = [D / 2, D / 2, D / 2];
const setup: TunnelSetup = { wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: TUNNEL_SIZE };

test("tunnel box: 3 lengths ahead, 8 behind, 3 beside and above; the ground sits under the model", () => {
  const b = tunnelBox([0, 0, 0], [200, 50, 80], setup);
  assert.deepEqual(b.lo, [-600, -600, -600]);
  assert.deepEqual(b.hi, [200 + 1600, 50 + 600, 80 + 600]);
  const back = tunnelBox([0, 0, 0], [200, 50, 80], { ...setup, wind: { axis: 0, sign: -1 }, ground: "fixed" });
  assert.equal(back.lo[0], -1600); assert.equal(back.hi[0], 800);
  assert.equal(back.lo[2], 0); assert.equal(back.hi[2], 680);
  const down = tunnelBox([0, 0, 0], [200, 50, 80], { ...setup, up: { axis: 2, sign: -1 }, ground: "moving" });
  assert.equal(down.hi[2], 80); assert.equal(down.lo[2], -600);
});

test("up is never along the wind", () => {
  for (let a = 0; a < 3; a++) assert.notEqual(defaultUp({ axis: a, sign: 1 }).axis, a);
});

test("frontal area: a box exactly, a sphere within 0.5 %, a tilted plate by its shadow", () => {
  assert.ok(Math.abs(frontalArea(boxTris([0, 0, 0], [30, 40, 50]), 0) / 2000 - 1) < 2e-3);
  assert.ok(Math.abs(frontalArea(boxTris([0, 0, 0], [30, 40, 50]), 1) / 1500 - 1) < 2e-3);
  assert.ok(Math.abs(frontalArea(sphereTris(D, 5), 2) / (Math.PI * D * D / 4) - 1) < 5e-3);
  // two boxes one behind the other shade one another: the area is counted once
  const two = new Float64Array([...boxTris([0, 0, 0], [10, 40, 50]), ...boxTris([30, 10, 10], [40, 60, 30])]);
  assert.ok(Math.abs(frontalArea(two, 0) / (2000 + 20 * 20) - 1) < 3e-3);
});

test("the air around a model: nothing inside it, a hollow counts as a pocket", () => {
  const solid = tunnelMesh({ ...setup, tris: sphereTris(D), lo, hi }, D * 1e-3 / 8, 2);
  assert.equal(solid.mesh.pockets ?? 0, 0);
  // a shell: the same sphere with a smaller one inside, turned inside out
  const inner = sphereTris(D * 0.6);
  for (let i = 0; i < inner.length; i += 9) for (let k = 0; k < 3; k++) { const t = inner[i + 3 + k]; inner[i + 3 + k] = inner[i + 6 + k]; inner[i + 6 + k] = t; }
  const shell = tunnelMesh({ ...setup, tris: new Float64Array([...sphereTris(D), ...inner]), lo, hi }, D * 1e-3 / 8, 2);
  assert.ok((shell.mesh.pockets ?? 0) > 0, "the hollow is a pocket");
  const vol = (m: typeof solid.mesh) => m.vol.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(vol(shell.mesh) / vol(solid.mesh) - 1) < 1e-9, "and holds no air of the tunnel");
  // with a ground the box starts at the model's lowest point
  const g = tunnelMesh({ ...setup, ground: "fixed", tris: sphereTris(D), lo, hi }, D * 1e-3 / 8, 2);
  assert.ok(Math.abs(g.box.lo[2] - lo[2]) < 1e-9);
});

test("sphere at Re 100: drag within 3 % of the Schiller-Naumann curve, no lift, blockage under 3 %", () => {
  const speed = 1, rho = 1, mu = rho * speed * D * 1e-3 / 100;
  let its = 0;
  const r = runTunnel({ ...setup, tris: sphereTris(D), lo, hi, speed, rho, mu, level: 2 }, p => { if (p.stage === "solve") its++; });
  console.log(`sphere Re 100: ${r.cells} cells, ${r.iterations} iterations, Cd ${r.cd.toFixed(4)} (pressure ${r.cdPressure.toFixed(3)}, friction ${r.cdFriction.toFixed(3)}), blockage ${(100 * r.blockage).toFixed(2)} %`);
  assert.ok(r.converged && its === r.iterations && !r.turbulent && r.averaged === 0);
  assert.ok(Math.abs(r.cd / 1.0917 - 1) < 0.03, `Cd ${r.cd}`);
  assert.ok(Math.abs(r.cl) < 0.01 && Math.abs(r.cs) < 0.01);
  assert.ok(Math.abs(r.frontal / (Math.PI * 0.1 * 0.1 / 4) - 1) < 5e-3);
  assert.ok(r.blockage > 0.005 && r.blockage < 0.03);
  assert.ok(Math.abs(r.cdPressure + r.cdFriction - r.cd) < 1e-12);
  assert.ok(Math.abs(r.re - 100) < 1e-9);
});

test("a cube on the ground: drag and a flow that settles, fixed or moving ground", () => {
  const speed = 1, rho = 1, mu = rho * speed * D * 1e-3 / 100, tris = boxTris(lo, hi);
  const fixed = runTunnel({ ...setup, ground: "fixed", tris, lo, hi, speed, rho, mu, level: 1 });
  const moving = runTunnel({ ...setup, ground: "moving", tris, lo, hi, speed, rho, mu, level: 1 });
  console.log(`cube on the ground Re 100: fixed Cd ${fixed.cd.toFixed(3)}, moving Cd ${moving.cd.toFixed(3)}`);
  assert.ok(fixed.converged && moving.converged);
  assert.ok(fixed.cd > 0.8 && fixed.cd < 2.5, `Cd ${fixed.cd}`);
  // the moving ground brings no slow layer to the cube's foot: more drag
  assert.ok(moving.cd > fixed.cd, `moving ${moving.cd} fixed ${fixed.cd}`);
  assert.ok(Math.abs(fixed.box.lo[2] - lo[2]) < 1e-9);
});

test("a flow that does not settle: forces are the mean of the last iterations", () => {
  const speed = 1, rho = 1, mu = rho * speed * D * 1e-3 / 1000;
  const r = runTunnel({ ...setup, tris: sphereTris(D), lo, hi, speed, rho, mu, level: 1, iterations: 120 });
  console.log(`sphere Re 1000, 120 iterations: Cd ${r.cd.toFixed(3)} ± ${r.cdSwing.toFixed(3)} over ${r.averaged}`);
  assert.ok(!r.converged && r.averaged > 0 && r.averaged <= 200);
  assert.ok(Number.isFinite(r.cd) && r.cd > 0.3 && r.cd < 0.8, `Cd ${r.cd}`);
  assert.ok(r.cdSwing >= 0);
});

test("wall loads: pressure and friction add up to the wall force", () => {
  const made = tunnelMesh({ ...setup, tris: sphereTris(D), lo, hi }, D * 1e-3 / 8, 2);
  const pb = { mesh: made.mesh, rho: 1, mu: 1e-3, bc: [{ kind: "inlet" as const, u: [1, 0, 0] as [number, number, number] }, { kind: "outlet" as const, p: 0 }, ...[0, 1, 2, 3].map(() => ({ kind: "empty" as const }))] };
  const r = solveFlow(pb, { iterations: 30 }), l = wallLoads(pb, r), f = wallForce(pb, r);
  for (let a = 0; a < 3; a++) assert.ok(Math.abs(l.pressure[a] + l.friction[a] - f[a]) < 1e-12 * (1 + Math.abs(f[a])));
  assert.ok(l.pressure[0] > 0 && l.friction[0] > 0);
});
