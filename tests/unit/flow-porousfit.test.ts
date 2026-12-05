import test from "node:test";
import assert from "node:assert/strict";
import { fitPorous, parseDrop, parseSpeed } from "../../src/flow/study";

test("porous fit: one point = Darcy, two points = Darcy-Forchheimer through both, refusals", () => {
  const one = fitPorous(10, [1, 1000]);
  assert.ok(!("error" in one));
  if (!("error" in one)) { assert.equal(one.b, 0); assert.ok(Math.abs(one.a - 1e5) < 1e-6); }
  // a = 2e4, b = 3e4 over 20 mm: drops at 0.5 and 2 m/s
  const L = 0.02, a = 2e4, b = 3e4, dp = (v: number) => (a * v + b * v * v) * L;
  const two = fitPorous(20, [0.5, dp(0.5)], [2, dp(2)]);
  assert.ok(!("error" in two));
  if (!("error" in two)) { assert.ok(Math.abs(two.a - a) / a < 1e-9); assert.ok(Math.abs(two.b - b) / b < 1e-9); }
  assert.equal((fitPorous(0, [1, 1]) as { field: string }).field, "thick");
  assert.equal((fitPorous(10, [1, 0]) as { field: string }).field, "p1");
  assert.equal((fitPorous(10, [1, 100], [1, 200]) as { field: string }).field, "p2");
  // grows slower than linear → b < 0
  assert.ok("error" in fitPorous(10, [1, 100], [2, 150]));
  // grows faster than squared → a < 0
  assert.ok("error" in fitPorous(10, [1, 100], [2, 500]));
  assert.equal(parseSpeed("1,8 km/h"), 0.5);
  assert.equal(parseSpeed("0.5 м/с"), 0.5);
  assert.equal(parseDrop("1.2 kPa"), 1200);
  assert.equal(parseDrop("5 mbar"), 500);
  assert.equal(parseDrop("abc"), null);
});
