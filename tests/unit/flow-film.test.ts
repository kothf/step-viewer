// Film from flow (docs/FRS-flow.md FR-FCPL-001, AT-FL3-7): a solved flow's wall heat as film coefficients and air
// temperatures a thermal study takes per point.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lidAt } from "../../src/flow/lids";
import { runFlow } from "../../src/flow/run";
import { fieldOf, filmValues, type FlowSolution } from "../../src/flow/plots";
import { solveThermal, forcedH } from "../../src/sim/thermal";

function tube(R: number, r: number, L: number, n = 48) {
  const t: number[] = [], f: number[] = [];
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...a, ...b, ...c); f.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 0); tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 0);
    tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 1); tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2); tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2);
    tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3);
  }
  return { tris: Float64Array.from(t), face: Int32Array.from(f), lo: [-R, -R, 0], hi: [R, R, L] };
}

const R = 10, r = 6, L = 80, rho = 998, mu = 1e-3, cp = 4180, k = 0.6;
const g = tube(R, r, L), size = Math.hypot(2 * R, 2 * R, L);
const top = lidAt(g.tris, g.face, 3, [8, 0, L], size)!, bottom = lidAt(g.tris, g.face, 2, [8, 0, 0], size)!;
const U = 50 * mu / (rho * 2 * r * 1e-3), Q = U * Math.PI * (r * 1e-3) ** 2;
const base = { tris: g.tris, lo: g.lo, hi: g.hi, lids: [top, bottom], rho, mu, level: 3, openings: [{ type: "flow" as const, value: Q }, { type: "pressure" as const, value: 0 }] };

/** Points on the bore (metres), normals out of the solid = towards the axis, 24 round × 12 along. */
function bore() {
  const pos: number[] = [], nrm: number[] = [];
  for (let j = 0; j < 12; j++) for (let i = 0; i < 24; i++) {
    const a = 2 * Math.PI * (i + 0.5) / 24, z = (j + 0.5) * L / 12;
    pos.push(r * Math.cos(a) * 1e-3, r * Math.sin(a) * 1e-3, z * 1e-3); nrm.push(-Math.cos(a), -Math.sin(a), 0);
  }
  return { pos: Float64Array.from(pos), nrm: Float64Array.from(nrm) };
}

test("film from flow: walls held warm give coefficients whose heat is the flow's wall heat", () => {
  let sol: FlowSolution | undefined;
  const res = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: { kind: "temp", T: 60 } } }, () => {}, s => { sol = s; });
  assert.ok(res.converged && res.heat && sol?.wq && sol.wt && sol.t0 === 20);
  const f = fieldOf(sol), { pos, nrm } = bore(), fv = filmValues(f, pos, nrm);
  assert.equal(fv.n, fv.h.length, "every bore point has a film");
  let sum = 0;
  for (let i = 0; i < fv.n; i++) {
    assert.ok(fv.h[i] > 0 && fv.t[i] >= 19.9 && fv.t[i] < 60, `point ${i}: h ${fv.h[i]}, air ${fv.t[i]}`);
    sum += fv.h[i] * (60 - fv.t[i]);
  }
  const wall = (sum / fv.n) * 2 * Math.PI * r * L * 1e-6;
  console.log(`film from flow: ${wall.toFixed(3)} W from the films, ${res.heat.walls.toFixed(3)} W in the flow; h ${Math.min(...fv.h).toFixed(0)} to ${Math.max(...fv.h).toFixed(0)} W/m²K`);
  assert.ok(Math.abs(wall / res.heat.walls - 1) < 0.15, `${wall} vs ${res.heat.walls}`);
  // the water comes in at the top (z = L) and warms on its way down, so the coefficient's air does too
  assert.ok(fv.t[0] > fv.t[fv.n - 1], `air ${fv.t[0]} at the bottom, ${fv.t[fv.n - 1]} at the top`);
});

test("film from flow: a flow without heat gives no film", () => {
  let sol: FlowSolution | undefined;
  runFlow(base, () => {}, s => { sol = s; });
  const { pos, nrm } = bore(), fv = filmValues(fieldOf(sol!), pos, nrm);
  assert.equal(fv.n, 0);
  assert.ok(Number.isNaN(fv.h[0]));
});

test("thermal sink with a per-point air temperature: the face sits at that air plus q / h", () => {
  const lo = [0, 0, 0], hi = [40, 10, 10], q = 0.01, h = forcedH(3, 10);
  const box = (x: number, y: number, z: number) => x >= 0 && x <= 40 && y >= 0 && y <= 10 && z >= 0 && z <= 10;
  const right = [40, 0, 0, 40, 10, 0, 40, 10, 10, 40, 0, 0, 40, 10, 10, 40, 0, 10];
  const left = [0, 0, 0, 0, 10, 10, 0, 10, 0, 0, 0, 0, 0, 0, 10, 0, 10, 10];
  const solve = (amb?: number[]) => solveThermal({ lo, hi, inside: box, h: 10, p: 2, k: 0.2, sinks: [{ tris: right, ambient: 25, forced: { h: [h, h], ...(amb ? { amb } : {}) } }], sources: [{ tris: left, flux: q }] });
  const a = solve(), b = solve([40, 40]);
  assert.ok(Math.abs(b.temp(40, 5, 5) - a.temp(40, 5, 5) - 15) < 1e-6, `${a.temp(40, 5, 5)} → ${b.temp(40, 5, 5)}`);
  assert.ok(Math.abs(b.temp(40, 5, 5) - (40 + q / h)) < 1e-6 * 40);
  assert.ok(Math.abs(b.flows[0].out - q * 100) < 1e-8, "the heat balance holds");
  assert.ok(Math.abs(b.flows[0].h! - h) < 1e-12);
  // air warmer on one triangle than the other: the face sits between, heat still balanced
  const c = solve([30, 50]);
  assert.ok(c.temp(40, 2, 8) > c.temp(40, 8, 2) && Math.abs(c.flows[0].out - q * 100) < 1e-8);
});

/** The bore as a thermal plot mesh would give it (mm), temperature `T(z mm)` per point. */
function boreField(T: (z: number) => number) {
  const pos: number[] = [], t: number[] = [];
  for (let j = 0; j <= 40; j++) for (let i = 0; i < 48; i++) {
    const a = 2 * Math.PI * i / 48, z = j * L / 40;
    pos.push(r * Math.cos(a), r * Math.sin(a), z); t.push(T(z));
  }
  return { kind: "field" as const, pos: Float32Array.from(pos), t: Float32Array.from(t) };
}

test("solve together (FR-FCPL-002): walls from a thermal field held at one temperature act as a set temperature", () => {
  const plain = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: { kind: "temp", T: 60 } } }, () => {});
  const field = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: boreField(() => 60) } }, () => {});
  assert.ok(plain.heat && field.heat);
  console.log(`field walls: ${field.heat.walls.toFixed(4)} W, set temperature ${plain.heat.walls.toFixed(4)} W`);
  assert.ok(Math.abs(field.heat.walls / plain.heat.walls - 1) < 1e-6, `${field.heat.walls} vs ${plain.heat.walls}`);
});

test("solve together (FR-FCPL-002): each wall takes the thermal temperature next to it", () => {
  const all = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: boreField(() => 60) } }, () => {});
  const half = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: boreField(z => (z > L / 2 ? 60 : 20)) } }, () => {});
  const low = runFlow({ ...base, heat: { cp, k, inlet: 20, walls: boreField(z => (z < L / 2 ? 60 : 20)) } }, () => {});
  assert.ok(all.heat && half.heat && low.heat);
  console.log(`walls warm everywhere ${all.heat.walls.toFixed(3)} W, at the inlet half ${half.heat.walls.toFixed(3)} W, at the outlet half ${low.heat.walls.toFixed(3)} W`);
  assert.ok(half.heat.walls > 0 && low.heat.walls > 0 && half.heat.walls < all.heat.walls && low.heat.walls < all.heat.walls);
  // heat is linear in the wall's rise over the inlet: the two halves add up to the whole (up to the walls at the join)
  assert.ok(Math.abs((half.heat.walls + low.heat.walls) / all.heat.walls - 1) < 0.05, `${half.heat.walls} + ${low.heat.walls} vs ${all.heat.walls}`);
});
