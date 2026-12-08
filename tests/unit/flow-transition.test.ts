// Transition in the wind tunnel (V5 of docs/FRS-verification.md): the laminar march on a wing section. The pieces
// against their published values here; the whole NACA set against XFOIL with Ncrit 9 is bench/flownaca.bench.ts.
import test from "node:test";
import assert from "node:assert/strict";
import { envelope, ncrit, onsetReTheta, thwaitesH } from "../../src/flow/transition";

test("Mack's Ncrit is 9 at 0.07 % turbulence", () => {
  assert.ok(Math.abs(ncrit(0.07) - 9) < 0.05, `${ncrit(0.07)}`);
  assert.ok(ncrit(1) < ncrit(0.1));
});

test("Thwaites shape factor: Blasius 2.61 at λ 0, about 3.5 near separation", () => {
  assert.ok(Math.abs(thwaitesH(0) - 2.61) < 1e-9);
  assert.ok(thwaitesH(-0.09) > 3.4 && thwaitesH(-0.09) < 3.8, `${thwaitesH(-0.09)}`);
  assert.ok(thwaitesH(0.05) < 2.61);
});

test("Abu-Ghannam & Shaw onset Reθ falls with turbulence and with a falling pressure", () => {
  assert.ok(onsetReTheta(0.1, 0) > onsetReTheta(1, 0));
  assert.ok(onsetReTheta(3, 0) > 163 && onsetReTheta(3, 0) < 300, `${onsetReTheta(3, 0)}`);
  assert.ok(onsetReTheta(1, 0.05) > onsetReTheta(1, -0.05));
});

test("envelope e^N on a flat plate: N reaches 9 near Re_x 3e6 (XFOIL's flat plate transition)", () => {
  // Blasius layer: θ = 0.664 √(νx/U), H 2.59; march x until N = 9
  const U = 1, nu = 1e-6;
  let N = 0, x = 1e-4, at = NaN;
  const dx = 1e-4;
  for (; x < 10; x += dx) {
    const th = 0.664 * Math.sqrt(nu * x / U);
    N += envelope(2.59, U * th / nu, th) * dx;
    if (N >= 9) { at = U * x / nu; break; }
  }
  console.log(`flat plate: N 9 at Re_x ${at.toExponential(2)}`);
  assert.ok(at > 2e6 && at < 4.5e6, `Re_x ${at}`);
});
