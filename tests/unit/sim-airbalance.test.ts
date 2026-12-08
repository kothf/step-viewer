import { test } from "node:test";
import assert from "node:assert/strict";
import { airBalance } from "../../src/sim/airBalance";

test("air balance: a closed case that adds up gives no warning", () => {
  const b = airBalance(0.0675, [2.116, 0, 0, 0.051, 0, 0, 1.534, 0, 0, -4.8, 0, 0, 1.166], 5.5e-6);
  assert.ok(Math.abs(b.given - 4.867) < 1e-9 && Math.abs(b.back - 4.8) < 1e-9);
  assert.ok(b.off! < 0.02 && !b.warn);
});
test("air balance: the case wall taking back 0.33 W of 4.8 W is named", () => {
  const b = airBalance(4.47, [4.8, 0, 0, -0.33], 0.1);
  assert.ok(b.warn && b.off! > 0.8);
});
test("air balance: a fan carries the heat away, both studies agree", () => {
  const b = airBalance(9.8, [6, 3.8], 9.6);
  assert.ok(!b.warn && Math.abs(b.back) < 1e-12);
});
test("air balance: no flow number, no verdict", () => {
  const b = airBalance(3, undefined, null);
  assert.equal(b.off, null); assert.equal(b.warn, false); assert.equal(b.given, 3);
});
