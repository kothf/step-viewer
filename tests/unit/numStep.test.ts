// The arrows of number fields: which texts step, by how much, and how the result is written (Settings ▸ Units).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readStep, stepped, valueStep, writeStep } from "../../src/stepText";
import { DEFAULT_PREFS, parsePref, stepFor } from "../../src/prefs";

test("numbers step, with their unit or a decimal comma kept; expressions do not", () => {
  const go = (text: string, step: number, n = 1) => { const r = readStep(text)!; return writeStep(stepped(r.num, step, n), r); };
  assert.equal(go("12.5", 1), "13.5");
  assert.equal(go("-3,2 mm", 0.1, -1), "-3,3 mm");
  assert.equal(go("30°", 5), "35°");
  assert.equal(go("0.3", 0.1, -1), "0.2");
  assert.equal(go("0.1", 0.1, -1), "0");
  for (const t of ["", "D1*2", "2*45", "10+5", "1; 2", "sin(30)", "3 4"]) assert.equal(readStep(t), null, t);
});

test("limits hold, a tenth of the size for values with no step of their own", () => {
  assert.equal(stepped(1, 1, -1, 1), 1);
  assert.equal(stepped(98, 5, 1, 0, 100), 100);
  assert.deepEqual([1200, 120, 12, 7, 0.35, 0.02, 0, -450].map(valueStep), [100, 10, 1, 1, 0.1, 0.01, 1, 10]);
});

test("length steps suit the unit; counts and the wheel setting are checked when read", () => {
  assert.deepEqual(["mm", "cm", "m", "in", "ft"].map(u => stepFor("length", u)), [1, 0.1, 0.01, 0.1, 0.1]);
  assert.equal(parsePref("countStep", "2.5"), DEFAULT_PREFS.countStep);
  assert.equal(parsePref("countStep", "5"), 5);
  assert.equal(parsePref("wheelStep", "sideways"), "active");
  assert.equal(parsePref("livePreview", "quick"), "quick");
});
