import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanFatigue, snCurve, fatigueLife, fatigueFactor, equivalentAmplitude, strengthFraction, parseTable, tableText,
  stressRatio, lifeFigure, FATIGUE_DEFAULT, type SnCurve,
} from "../../src/sim/fatigue";

const near = (a: number, b: number, rel = 1e-3) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${a} against ${b}`);
const curve = (f: Parameters<typeof snCurve>[0], su: number) => { const c = snCurve(f, su); assert.equal(typeof c, "object"); return c as SnCurve; };

test("fatigue: steel estimate from the tensile strength (hand values)", () => {
  // S235: Sut 360 MPa = 52.2 kpsi → f 0.9; Se' = 180; S at 10³ = 324; a = 324²/180 = 583.2; b = −log10(1.8)/3
  const f = cleanFatigue({}), c = curve(f, 360);
  assert.equal(strengthFraction(360), 0.9);
  assert.equal(c.limit, 180);
  near(c.strength(1e3), 324);
  near(c.strength(1e6), 180);
  // 200 MPa fully reversed: N = (200/583.2)^(1/b), b = −0.085091
  near(fatigueLife(f, c, 360, 200), Math.pow(200 / 583.2, -1 / 0.085091), 2e-3);
  assert.ok(fatigueLife(f, c, 360, 200) > 2.8e5 && fatigueLife(f, c, 360, 200) < 3.0e5);
  assert.equal(fatigueLife(f, c, 360, 100), Infinity);
  near(fatigueFactor(f, c, 360, 25), 7.2);
});

test("fatigue: high strength steels: fraction falls, endurance limit capped at 700 MPa", () => {
  near(strengthFraction(70 * 6.894757), 0.9, 2e-2);
  near(strengthFraction(200 * 6.894757), 0.776, 1e-3);
  near(strengthFraction(2000), 0.776, 1e-3);
  assert.equal(curve(cleanFatigue({}), 1600).limit, 700);
  assert.equal(curve(cleanFatigue({}), 600).limit, 300);
});

test("fatigue: mean stress corrections", () => {
  // Sut 600: Se 300. Zero-based 400 MPa peak: amplitude 200, mean 200.
  const zero = cleanFatigue({ loading: "zero" }), c = curve(zero, 600);
  assert.equal(stressRatio(zero), 0);
  near(equivalentAmplitude(zero, c, 600, 400), 300);                          // Goodman: 200 / (1 − 200/600)
  assert.equal(fatigueLife(zero, c, 600, 400), Infinity);                     // exactly the limit
  near(fatigueFactor(zero, c, 600, 400), 1);
  const g = cleanFatigue({ loading: "zero", mean: "gerber" });
  near(equivalentAmplitude(g, c, 600, 400), 200 / (1 - 1 / 9));               // 225
  // Gerber factor n: n·200/300 + (n·200/600)² = 1 → n = 1.2426
  near(fatigueFactor(g, c, 600, 400), 1.24264, 1e-4);
  const none = cleanFatigue({ loading: "zero", mean: "none" });
  near(fatigueFactor(none, c, 600, 400), 1.5);
  // a ratio of 0.5: amplitude 100, mean 300 → Goodman 200
  const r = cleanFatigue({ loading: "ratio", r: 0.5 });
  near(equivalentAmplitude(r, c, 600, 400), 200);
  // the mean alone reaches the tensile strength
  const hi = cleanFatigue({ loading: "ratio", r: 0.9 });
  assert.equal(fatigueLife(hi, c, 600, 700), 0);
});

test("fatigue: the factor is the load growth that just gives the life asked for", () => {
  for (const mean of ["goodman", "gerber", "none"] as const) for (const cycles of [1e4, 1e5, 1e6]) {
    const f = cleanFatigue({ loading: "ratio", r: 0.2, mean, cycles, kf: 1.3 }), c = curve(f, 520);
    const n = fatigueFactor(f, c, 520, 150);
    const sa = equivalentAmplitude({ ...f }, c, 520, 150 * n);
    near(sa, c.strength(cycles), 1e-6);
  }
});

test("fatigue: strength reduction factor multiplies the amplitude", () => {
  const f = cleanFatigue({ kf: 2 }), c = curve(f, 600);
  near(equivalentAmplitude(f, c, 600, 100), 200);
  near(fatigueFactor(f, c, 600, 100), 1.5);
});

test("fatigue: EN 1993-1-9 detail category", () => {
  const f = cleanFatigue({ curve: "ec3", cat: 71 }), c = curve(f, 0);
  assert.equal(c.corrected, false);
  // fully reversed 35.5 MPa = a range of 71 → 2·10⁶ cycles; twice that → 2·10⁶ / 8
  near(fatigueLife(f, c, 0, 35.5), 2e6);
  near(fatigueLife(f, c, 0, 71), 2.5e5);
  // constant amplitude limit: 71 × (2/5)^(1/3) = 52.31 MPa range
  near(2 * c.limit, 52.313, 1e-4);
  assert.equal(fatigueLife(f, c, 0, 26), Infinity);
  assert.ok(isFinite(fatigueLife(f, c, 0, 26.5)));
  // zero-based: the range is the peak, and the mean is not corrected
  const z = cleanFatigue({ curve: "ec3", cat: 71, loading: "zero", mean: "goodman" });
  near(fatigueLife(z, c, 400, 71), 2e6);
  near(fatigueLife(z, c, 400, 142), 2.5e5);
  // factor at 2·10⁶ cycles for a range of 35.5
  const f2 = cleanFatigue({ curve: "ec3", cat: 71, cycles: 2e6 });
  near(fatigueFactor(f2, c, 0, 17.75), 2);
});

test("fatigue: own table", () => {
  const p = parseTable("1000 300; 1e6 150");
  assert.ok("rows" in p);
  const f = cleanFatigue({ curve: "table", table: (p as { rows: [number, number][] }).rows }), c = curve(f, 0);
  near(fatigueLife(f, c, 0, 300), 1000);
  // log-log middle: √(300·150) = 212.13 at √(10³·10⁶) = 31,623
  near(fatigueLife(f, c, 0, Math.sqrt(300 * 150)), Math.sqrt(1e9));
  near(c.strength(Math.sqrt(1e9)), Math.sqrt(300 * 150));
  assert.equal(fatigueLife(f, c, 0, 150), Infinity);
  assert.equal(tableText([[1000, 300], [1e6, 150]]), "1000 300\n1000000 150");
  assert.ok("problem" in parseTable("1000 300"));
  assert.ok("problem" in parseTable("1000 300\n500 200"));
  assert.ok("problem" in parseTable("1000 300\n2000 400"));
  assert.ok("problem" in parseTable("a b\n1 2"));
  const three = cleanFatigue({ curve: "table", table: [[1e3, 400], [1e5, 250], [1e7, 200]] }), c3 = curve(three, 0);
  near(c3.life(250), 1e5); near(c3.strength(1e5), 250);
  near(c3.life(Math.sqrt(250 * 200)), 1e6); near(c3.strength(1e4), Math.sqrt(400 * 250));
});

test("fatigue: set-up cleaning and missing data", () => {
  assert.deepEqual(cleanFatigue(null), FATIGUE_DEFAULT);
  assert.equal(cleanFatigue({ kf: 0.5 }).kf, 1);
  assert.equal(cleanFatigue({ loading: "ratio", r: 1 }).r, 0.1);
  assert.equal(cleanFatigue({ curve: "ec3" }).cat, 71);
  assert.equal(typeof snCurve(cleanFatigue({}), 0), "string");
  assert.equal(typeof snCurve(cleanFatigue({ curve: "table" }), 0), "string");
  assert.equal(fatigueFactor(cleanFatigue({}), curve(cleanFatigue({}), 360), 360, 0), Infinity);
  assert.equal(lifeFigure(289412), "289,000");
});
