// A wing section in the wind tunnel against XFOIL (fully turbulent, Re 1e6): the standing check of streamlined
// shapes. The whole set of 24 profiles is `bench/flownaca.bench.ts`; its table is in docs/flow-naca.md.
import test from "node:test";
import assert from "node:assert/strict";
import { nacaWing } from "../../src/flow/cases";
import { runTunnel } from "../../src/flow/tunnel";

test("NACA 2412 at 4°, Re 1e6: lift within 10 % and drag within 15 % of fully turbulent XFOIL", () => {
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
  assert.ok(Math.abs(r.cl / 0.661 - 1) < 0.1, `Cl ${r.cl}`);
  assert.ok(Math.abs(r.cd / 0.0124 - 1) < 0.15, `Cd ${r.cd}`);
  // most of a streamlined section's drag is friction
  assert.ok(r.cdFriction > r.cdPressure);
});
