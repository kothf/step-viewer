// Flow analysis: the wind tunnel (src/flow/tunnel.ts, docs/FRS-flow.md FL2): the box around a model, its frontal
// area, the air around it as a region, and the drag of a sphere against the published curve (AT-FL2-1, 5, 6).
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxTris, sphereTris } from "../../src/flow/cases";
import { fieldOf, surfaceValues, type FlowSolution } from "../../src/flow/plots";
import { solveFlow, wallForce, wallLoads } from "../../src/flow/solve";
import { TUNNEL_SIZE, clipTris, defaultUp, frontalArea, runTunnel, symmetryProblem, tunnelBox, tunnelMesh, type TunnelSetup } from "../../src/flow/tunnel";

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
  let its = 0, kept: FlowSolution | null = null as FlowSolution | null;
  const r = runTunnel({ ...setup, tris: sphereTris(D), lo, hi, speed, rho, mu, level: 2 }, p => { if (p.stage === "solve") its++; }, sol => { kept = sol; });
  console.log(`sphere Re 100: ${r.cells} cells, ${r.iterations} iterations, Cd ${r.cd.toFixed(4)} (pressure ${r.cdPressure.toFixed(3)}, friction ${r.cdFriction.toFixed(3)}), blockage ${(100 * r.blockage).toFixed(2)} %`);
  assert.ok(r.converged && its === r.iterations && !r.turbulent && r.averaged === 0);
  assert.ok(Math.abs(r.cd / 1.0917 - 1) < 0.03, `Cd ${r.cd}`);
  assert.ok(Math.abs(r.cl) < 0.01 && Math.abs(r.cs) < 0.01);
  assert.ok(Math.abs(r.frontal / (Math.PI * 0.1 * 0.1 / 4) - 1) < 5e-3);
  assert.ok(r.blockage > 0.005 && r.blockage < 0.03);
  assert.ok(Math.abs(r.cdPressure + r.cdFriction - r.cd) < 1e-12);
  assert.ok(Math.abs(r.re - 100) < 1e-9);
  // the surface plot: Cp about 1 where the wind meets the sphere, below zero on its sides; no shear at the front point, most of it before the sides
  const c = [0, 1, 2].map(i => 0.5e-3 * (lo[i] + hi[i])), R = 0.5e-3 * D, w = setup.wind.axis, sd = (w + 1) % 3, pos: number[] = [], nrm: number[] = [];
  for (const deg of [180, 120, 90, 0]) { const n = [0, 0, 0]; n[w] = setup.wind.sign * Math.cos(deg * Math.PI / 180); n[sd] = Math.sin(deg * Math.PI / 180); nrm.push(...n); pos.push(c[0] + R * n[0], c[1] + R * n[1], c[2] + R * n[2]); }
  const sv = surfaceValues(fieldOf(kept!), pos, nrm), cp = Array.from(sv.p, v => v / r.q);
  console.log(`  Cp front ${cp[0].toFixed(3)}, 60° ${cp[1].toFixed(3)}, side ${cp[2].toFixed(3)}, rear ${cp[3].toFixed(3)}; shear ${Array.from(sv.tau, v => v.toFixed(4)).join(" ")} Pa`);
  assert.equal(sv.n, 4);
  assert.ok(cp[0] > 0.9 && cp[0] < 1.3, `front ${cp[0]}`);
  assert.ok(cp[2] < -0.2 && cp[2] > -1 && cp[3] < 0.1, `side ${cp[2]}, rear ${cp[3]}`);
  assert.ok(sv.tau[1] > 3 * sv.tau[0] && sv.tau[1] > sv.tau[3], `shear ${sv.tau}`);
});

test("symmetry plane: holds the wind, is not the ground's, cuts the model; the tunnel ends on it", () => {
  const sym = (axis: number, at = 0) => ({ ...setup, symmetry: { axis, at } });
  assert.equal(symmetryProblem(sym(1), lo, hi), "");
  assert.equal(symmetryProblem(sym(0), lo, hi), "wind");
  assert.equal(symmetryProblem(sym(2), lo, hi), "");
  assert.equal(symmetryProblem({ ...sym(2), ground: "fixed" }, lo, hi), "ground");
  assert.equal(symmetryProblem(sym(1, D / 2), lo, hi), "outside");
  const b = tunnelBox(lo, hi, sym(1));
  assert.equal(b.lo[1], 0); assert.equal(b.hi[1], D / 2 + 3 * D);
  // the half of a box beside the plane: half the shadow, nothing on the other side
  const half = clipTris(boxTris([0, -20, 0], [30, 20, 50]), 1, 0);
  assert.ok(Math.abs(frontalArea(half, 0) / 1000 - 1) < 3e-3);
  for (let i = 1; i < half.length; i += 3) assert.ok(half[i] >= 0);
  assert.throws(() => runTunnel({ ...sym(0), tris: sphereTris(D), lo, hi, speed: 1, rho: 1, mu: 1e-3, level: 1 }), /E-FL-SYMMETRY/);
});

test("AT-FL2-4: half a sphere beside a symmetry plane: half the cells, the whole sphere's drag within 1 %", () => {
  const speed = 1, rho = 1, mu = rho * speed * D * 1e-3 / 100, inp = { ...setup, tris: sphereTris(D), lo, hi, speed, rho, mu, level: 2 };
  const whole = runTunnel(inp), half = runTunnel({ ...inp, symmetry: { axis: 1, at: 0 } });
  console.log(`sphere Re 100: whole ${whole.cells} cells Cd ${whole.cd.toFixed(4)}, half ${half.cells} cells Cd ${half.cd.toFixed(4)}`);
  assert.ok(half.half && !whole.half && half.converged);
  assert.ok(half.cells < 0.55 * whole.cells, `${half.cells} of ${whole.cells}`);
  assert.ok(Math.abs(half.cd / whole.cd - 1) < 0.01, `half ${half.cd} whole ${whole.cd}`);
  assert.ok(Math.abs(half.frontal / whole.frontal - 1) < 5e-3 && Math.abs(half.blockage / whole.blockage - 1) < 0.2, `frontal ${half.frontal} ${whole.frontal}, blockage ${half.blockage} ${whole.blockage}`);
  // nothing pushes across the plane, and only the moment about its normal is left
  assert.equal(half.force[1], 0); assert.equal(half.moment[0], 0); assert.equal(half.moment[2], 0);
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

test("a low block in air on a fixed ground at level 2: no slow zone grows ahead of it, drag within 30 % of the moving ground's", () => {
  // the wall's own speed in the gradients of convection gave the floor cells a slope they do not have (wall
  // function): a slow zone 12 block heights long grew ahead of the block and its drag read a third
  const blo = [-50, -30, 0], bhi = [50, 30, 20], tris = boxTris(blo, bhi), air = { speed: 10, rho: 1.204, mu: 1.825e-5 };
  const fixed = runTunnel({ ...setup, ground: "fixed", tris, lo: blo, hi: bhi, ...air, level: 2 });
  const moving = runTunnel({ ...setup, ground: "moving", tris, lo: blo, hi: bhi, ...air, level: 2 });
  console.log(`block on the ground, air 10 m/s: fixed Cd ${fixed.cd.toFixed(3)}, moving Cd ${moving.cd.toFixed(3)}`);
  assert.ok(fixed.turbulent && fixed.converged, "settles");
  assert.ok(fixed.cd > 0.7 * moving.cd && fixed.cd <= 1.05 * moving.cd, `fixed ${fixed.cd} moving ${moving.cd}`);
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

test("forces per body: two cubes in a row add up to the whole, the one in the wake has far less drag", () => {
  const a = boxTris([0, 0, 0], [40, 40, 40]), b = boxTris([100, 0, 0], [140, 40, 40]), tris = new Float64Array(a.length + b.length);
  tris.set(a); tris.set(b, a.length);
  const r = runTunnel({ ...setup, tris, lo: [0, 0, 0], hi: [140, 40, 40], speed: 1, rho: 1, mu: 0.14 / 100, level: 2, iterations: 400, bodies: [{ name: "front", tris: a }, { name: "back", tris: b }] }, () => true);
  assert.equal(r.bodies?.length, 2);
  const [f, k] = r.bodies!;
  assert.ok(Math.abs(f.drag + k.drag - r.drag) < 1e-9 * Math.abs(r.drag), `sum ${f.drag + k.drag} of ${r.drag}`);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(f.force[i] + k.force[i] - r.force[i]) <= 1e-9 * Math.hypot(...r.force));
  assert.ok(f.drag > 0 && k.drag < 0.8 * f.drag, `front ${f.drag}, back ${k.drag}`);
  // each cube's walls found: the two shares of the wall area are alike (same cube, same grid)
  assert.ok(Math.abs(f.wall / k.wall - 1) < 0.1, `walls ${f.wall} ${k.wall}`);
  // one body: no list
  assert.equal(runTunnel({ ...setup, tris: a, lo: [0, 0, 0], hi: [40, 40, 40], speed: 0.01, rho: 1.2, mu: 1.8e-5 * 40, level: 1, iterations: 5, bodies: [{ name: "one", tris: a }] }, () => true).bodies, undefined);
});
