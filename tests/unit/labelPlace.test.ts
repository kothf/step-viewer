// Fully define and automatic dimensions put their labels close to the sketch and off its curves, as other CAD apps do.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solve } from "../../src/sketch/solver";
import { fullyDefineSketch } from "../../src/sketch/define";
import { clearSpot, labelHits, segMeetsBox, sketchPolys } from "../../src/sketch/labelSpot";
import { sk, pt, ln } from "./shapeLib";
import type { SkEnt, V2 } from "../../src/model/types";

const circle = (id: string, c: string, r: number): SkEnt => ({ id, t: "circle", c, r });

/** A plate 140 × 60 off the origin with a notch, a bore and four holes: many points to dimension. */
function plate() {
  const P: [string, number, number][] = [["a", 20, 10], ["b", 160, 10], ["c", 160, 70], ["d", 105, 70], ["e", 105, 58], ["f", 75, 58], ["g", 75, 70], ["h", 20, 70]];
  const ents: SkEnt[] = P.map(([id, x, y]) => pt(id, x, y));
  P.forEach(([id], i) => ents.push(ln(`l${i}`, id, P[(i + 1) % P.length][0])));
  ents.push(pt("o", 90, 34), circle("bore", "o", 12));
  [[35, 25], [145, 25], [35, 55], [145, 55]].forEach(([x, y], i) => { ents.push(pt(`k${i}`, x, y), circle(`hole${i}`, `k${i}`, 3)); });
  return sk(ents);
}

test("segMeetsBox and clearSpot", () => {
  assert.ok(segMeetsBox([-1, 0], [1, 0], [0, 0], [0.5, 0.5]));
  assert.ok(!segMeetsBox([-1, 2], [1, 2], [0, 0], [0.5, 0.5]));
  assert.ok(segMeetsBox([0, -5], [0, 5], [0, 0], [0.1, 0.1]), "a segment through the box with both ends outside");
  const polys: V2[][] = [[[-10, 0], [10, 0]]];
  const at = clearSpot(polys, [], [0, 0], [0, 1], [2, 1], 0.5);
  assert.ok(at[1] > 1 && !labelHits(polys, [], at, [2, 1]));
});

test("Fully define puts every label near the sketch and none on a curve or another label", () => {
  const s = plate();
  const half: V2 = [4, 1.5];
  const { sketch, added } = fullyDefineSketch(s, { label: half });
  assert.equal(solve(sketch).dof, 0);
  assert.ok(added > 10, `${added} items`);
  const polys = sketchPolys(sketch);
  const xs = s.ents.flatMap(e => (e.t === "point" ? [e.x] : [])), ys = s.ents.flatMap(e => (e.t === "point" ? [e.y] : []));
  const x0 = Math.min(0, ...xs), x1 = Math.max(...xs), y0 = Math.min(0, ...ys), y1 = Math.max(...ys);
  const size = Math.max(x1 - x0, y1 - y0);
  const placed: { c: V2; h: V2 }[] = [];
  let far = 0;
  for (const d of sketch.dims) {
    const c = d.pos as V2;
    assert.ok(!labelHits(polys, placed, c, half), `${d.name} (${d.t}) at ${c.map(v => v.toFixed(1))} lies on geometry or a label`);
    placed.push({ c, h: half });
    far = Math.max(far, x0 - c[0], c[0] - x1, y0 - c[1], c[1] - y1);
  }
  // Stacked under and left of the box at 8 % of the size per row, the farthest row used to be about 0.8 × size out.
  assert.ok(far < 0.3 * size, `farthest label ${far.toFixed(1)} mm outside the box (size ${size})`);
});
