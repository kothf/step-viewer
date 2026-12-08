// A wing section in the wind tunnel against XFOIL (fully turbulent, Re 1e6): the standing check of streamlined
// shapes. The whole set of 24 profiles is `bench/flownaca.bench.ts`; its table is in docs/flow-naca.md.
import test from "node:test";
import assert from "node:assert/strict";
import { nacaWing } from "../../src/flow/cases";
import { runTunnel } from "../../src/flow/tunnel";

test("NACA 2412 at 4°, Re 1e6: lift within 6 % and drag 10 to 35 % high of fully turbulent XFOIL", () => {
  const chord = 1000, speed = 10, rho = 1.204, mu = rho * speed * chord * 1e-3 / 1e6, side = 24;
  const tris = nacaWing("2412", chord, 4000);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
  const r = runTunnel({
    tris, lo, hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", span: 1, size: { ahead: side, behind: 1.5 * side, side, above: side },
    angle: { attack: 4, slip: 0 }, speed, rho, mu, level: 7, length: 1, iterations: 3000, maxCells: 2e6, about: [250, 0, 0],
    grid: { cells: 96, wall: 2, splits: 6 },
  });
  console.log(`NACA 2412 at 4°: ${r.cells} cells, ${r.iterations} iterations, Cl ${r.cl.toFixed(4)} (XFOIL 0.661), Cd ${r.cd.toFixed(5)} (0.0124; pressure ${r.cdPressure.toFixed(5)}, friction ${r.cdFriction.toFixed(5)})`);
  assert.ok(r.turbulent);
  assert.ok(Math.abs(r.cl / 0.661 - 1) < 0.06, `Cl ${r.cl}`);
  // drag reads evenly high over the whole set (pressure drag of the grid around the nose): see docs/flow-naca.md
  assert.ok(r.cd / 0.0124 - 1 > 0.1 && r.cd / 0.0124 - 1 < 0.35, `Cd ${r.cd}`);
  // most of a streamlined section's drag is friction
  assert.ok(r.cdFriction > r.cdPressure);
});

// Free transition (docs/FRS-verification.md V5): XFOIL with Ncrit 9 gives Cd 0.0071 with the upper side turning
// turbulent at 0.37 chord and the lower side laminar to the trailing edge.
test("NACA 2412 at 4°, Re 1e6, free transition: the upper side turns near 0.34 chord and drag drops by a third", () => {
  const chord = 1000, speed = 10, rho = 1.204, mu = rho * speed * chord * 1e-3 / 1e6, side = 24;
  const tris = nacaWing("2412", chord, 4000);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < tris.length; i++) { lo[i % 3] = Math.min(lo[i % 3], tris[i]); hi[i % 3] = Math.max(hi[i % 3], tris[i]); }
  const r = runTunnel({
    tris, lo, hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", span: 1, size: { ahead: side, behind: 1.5 * side, side, above: side },
    angle: { attack: 4, slip: 0 }, speed, rho, mu, level: 7, length: 1, iterations: 3000, maxCells: 2e6, about: [250, 0, 0],
    grid: { cells: 96, wall: 2, splits: 6 }, transition: { tu: 0.07 },
  });
  const tr = r.transition!;
  const top = Math.min(...tr.sides.filter(x => x.normal[2] > 0 && x.at).map(x => x.at![0]));
  console.log(`NACA 2412 at 4°, free transition: Cl ${r.cl.toFixed(4)} (XFOIL 0.715), Cd ${r.cd.toFixed(5)} (0.0071; fully turbulent run 0.0152), laminar ${tr.laminar.toFixed(3)}, upper side turns at ${top.toFixed(3)} (0.37)`);
  assert.ok(Math.abs(top - 0.37) < 0.1, `transition at ${top}`);
  assert.ok(tr.laminar > 0.5 && tr.laminar < 0.8, `laminar share ${tr.laminar}`);
  // a third below the fully turbulent run, still 30 % above XFOIL: the grid's pressure drag
  assert.ok(r.cd < 0.011 && r.cd > 0.0071, `Cd ${r.cd}`);
  assert.ok(Math.abs(r.cl / 0.715 - 1) < 0.15, `Cl ${r.cl}`);
});
