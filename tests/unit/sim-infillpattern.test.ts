// The infill drawn on a section cap (FR-PRT-010): every pattern covers about the share of a layer the infill
// density says, at its real spacing, and has its own shape (hexagon cells, crossing lines, waves).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PATTERNS } from "../../src/sim/print";
import { infillSpacing, infillCover, wallDistance, printAxes, LAYER } from "../../src/sim/infillPattern";

/** Share of a 40 × 40 mm patch of a few layers that is plastic. */
function share(pattern: (typeof PATTERNS)[number], infill: number, w = 0.45): number {
  const d = infillSpacing({ infill, pattern, width: w }), px = 0.05;
  let s = 0, n = 0;
  for (const h of [0.1, 0.3, 2.5, 7.1]) for (let u = 0; u < 40; u += px * 3.3) for (let v = 0; v < 40; v += px * 3.7) { s += infillCover(pattern, u, v, h, d, w, px); n++; }
  return s / n;
}

for (const p of PATTERNS) {
  test(`${p}: the drawn walls cover about the infill share`, () => {
    for (const infill of [10, 20, 40]) {
      const want = infill / 100, got = share(p, infill);
      assert.ok(Math.abs(got / want - 1) < 0.2, `${p} ${infill} %: ${(got * 100).toFixed(2)} % drawn`);
    }
  });
}

test("honeycomb: hexagon cells of the right width across flats", () => {
  const d = infillSpacing({ infill: 15, pattern: "honeycomb", width: 0.45 });
  assert.ok(Math.abs(d - 6) < 1e-9, `${d}`);
  // a cell's centre is far from the walls, its flat edges at d/2 along each neighbour direction
  assert.ok(Math.abs(wallDistance("honeycomb", 0, 0, 0, d) - d / 2) < 1e-9);
  for (const a of [0, 60, 120, 180, 240, 300]) {
    const r = a * Math.PI / 180;
    assert.ok(wallDistance("honeycomb", (d / 2) * Math.cos(r), (d / 2) * Math.sin(r), 0, d) < 1e-9, `edge at ${a}°`);
  }
  // corners at d/√3
  assert.ok(wallDistance("honeycomb", 0, d / Math.sqrt(3), 0, d) < 1e-9);
});

test("rectilinear turns 90° each layer; cubic's lines move as the layers rise", () => {
  const d = infillSpacing({ infill: 20, pattern: "rectilinear", width: 0.45 });
  assert.ok(wallDistance("rectilinear", 1, -1, LAYER / 2, d) < 1e-9);
  assert.ok(wallDistance("rectilinear", 1, 1, LAYER * 1.5, d) < 1e-9);
  const c = infillSpacing({ infill: 20, pattern: "cubic", width: 0.45 });
  assert.notEqual(wallDistance("cubic", 1, 1, 0, c).toFixed(6), wallDistance("cubic", 1, 1, 3, c).toFixed(6));
});

test("print axes: two in the layer, square to up", () => {
  for (const up of [[0, 0, 1], [1, 0, 0], [0, -1, 0], [0.3, 0.4, 0.866]]) {
    const { e1, e2, n } = printAxes(up);
    const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const [a, b] of [[e1, e2], [e1, n], [e2, n]]) assert.ok(Math.abs(dot(a, b)) < 1e-9);
    assert.ok(Math.abs(dot(e1, e1) - 1) < 1e-9 && Math.abs(dot(e2, e2) - 1) < 1e-9);
  }
});
