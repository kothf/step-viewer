// AI12 cost and process estimate (docs/FRS-ai.md AT-AI12-1..4): hand-worked values, no model and no key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { byQuantity, cncCost, costCsv, DEFAULT_RATES, estimate, fdmCost, laserSpeed, priceCat, rateProblem, sheetCost, slaCost, STOCK_PRICE, type CostPart, type Rates } from "../../src/ai/cost";

// 100 × 60 × 20 mm block with a 60 × 30 × 10 mm pocket, aluminium 6061.
const block: CostPart = {
  volume: 100 * 60 * 20 - 60 * 30 * 10,
  area: 2 * (100 * 60 + 100 * 20 + 60 * 20) + 2 * (60 + 30) * 10,
  box: [100, 60, 20], sheet: null,
  material: { name: "Aluminium 6061-T6", density: 2.7, cat: "aluminium" },
};
const rates: Rates = { ...DEFAULT_RATES, stock: STOCK_PRICE.aluminium };

test("AT-AI12-1 CNC by hand: stock, machining, set-up shared by 10", () => {
  assert.equal(block.volume, 102000);
  assert.equal(block.area, 20200);
  const r = cncCost(block, rates);
  // Stock 106 × 66 × 26 = 181,896 mm³ = 0.491 kg × 6 = 2.95.
  assert.equal(r.lines[0].cost, 2.95);
  // Rough 79.896 cm³ / 30 = 2.66 min, finish 202 cm² / 50 = 4.04, handling 4: 10.70 min × 80/h = 14.27.
  assert.equal(r.minutes, 10.7);
  assert.equal(r.lines[1].cost, 14.27);
  // Set-up 2 × 30 + 60 = 120 min × 80/h = 160 for the batch, 16 a part.
  assert.equal(r.lines[2].cost, 160);
  assert.equal(r.perPart, 33.22);
  assert.equal(r.batch, 332.18);
});

test("AT-AI12-2 printing by hand", () => {
  const f = fdmCost(block, rates);
  // Shell 18.18 cm³ + infill (102 − 18.18) × 0.2 = 34.94 cm³ = 43.33 g; 34.94 / 20 × 1.2 = 2.10 h.
  assert.equal(f.lines[0].cost, 1.08);
  assert.equal(f.lines[1].cost, 6.29);
  assert.equal(f.perPart, 11.37); // 1.083 + 6.290 + 3.333 + 0.667
  assert.deepEqual(f.warn.map(w => w.key), ["Printed in plastic, not {name}"]);
  const s = slaCost(block, rates);
  // Resin 122.4 ml = 7.34; laid flat 20 mm high = 400 layers × 8 s = 0.889 h, 2 a build, 5 builds × 5/h = 22.22.
  assert.equal(s.lines[0].cost, 7.34);
  assert.equal(s.lines[1].params!.n, 2);
  assert.equal(s.lines[1].cost, 22.22);
  assert.equal(s.lines[3].cost, 50);
  assert.equal(s.perPart, 16.57); // 7.344 + 2.222 + 2 + 5
  const big = fdmCost({ ...block, box: [300, 60, 20] }, rates);
  assert.ok(big.warn.some(w => w.key.startsWith("Larger than")));
});

test("AT-AI12-3 sheet metal by hand, and off without a sheet", () => {
  assert.equal(sheetCost(block, rates).off, "Not a sheet metal part");
  // Plate 100 × 50 × 2 mm steel with 2 bends: flat 5,000 mm², cut 300 mm.
  const plate: CostPart = { volume: 10000, area: 10600, box: [100, 50, 2], sheet: { T: 2, bends: 2 }, material: { name: "S235", density: 7.85, cat: "steel" } };
  const r = sheetCost(plate, { ...rates, stock: 2 });
  assert.equal(r.lines[1].params!.mm, 300);
  assert.equal(r.lines[0].cost, Math.round(10000 * 1.15 * 7.85e-6 * 2 * 100) / 100);
  assert.ok(Math.abs(r.lines[1].params!.min as number - 300 / laserSpeed(2)) < 0.01);
  assert.equal(r.lines[2].params!.n, 2);
  assert.equal(r.lines[3].cost, 15 / 60 * 90 + 20 / 60 * 60);
  const none = cncCost({ ...plate, material: null }, rates);
  assert.equal(none.off, "Pick a material for the part");
});

test("AT-AI12-4 cheapest, quantities, CSV, typed rates", () => {
  const e = estimate(block, rates);
  assert.equal(e.cheapest, "fdm");
  const q = byQuantity(block, rates);
  assert.deepEqual(q.map(x => x.qty), [1, 10, 100, 1000]);
  // The set-up share falls with the quantity.
  assert.ok(q[0].per.cnc! > q[1].per.cnc! && q[1].per.cnc! > q[3].per.cnc!);
  assert.equal(q[1].per.cnc, 33.22);
  assert.equal(q[0].per.sheet, null);
  const csv = costCsv(e.rows, { cnc: "CNC", fdm: "FDM", sla: "SLA", sheet: "Sheet" }, rates, l => l.key);
  assert.match(csv, /^Process,Item,Cost per part \(€\),Batch of 10 \(€\)\n/);
  assert.match(csv, /CNC,Total,33.22,332.18/);
  assert.equal(rateProblem("qty", "2.5"), "Type a whole number, 1 or more");
  assert.equal(rateProblem("cncH", "-1"), "Type a number, 0 or more");
  assert.equal(rateProblem("cncH", "75,5"), "");
  assert.equal(priceCat("elastomer"), "plastic");
  assert.equal(priceCat(undefined), "other");
});
