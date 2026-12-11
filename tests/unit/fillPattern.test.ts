// Fill pattern (src "fill"): grid places in a flat face, pure layout and through the kernel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fillPlaces, type P2 } from "../../src/model/fill";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

const square = (x0: number, y0: number, s: number): P2[] => [[x0, y0], [x0 + s, y0], [x0 + s, y0 + s], [x0, y0 + s], [x0, y0]];
const circ = (cx: number, cy: number, r: number, n = 48): P2[] => Array.from({ length: n + 1 }, (_, k) => [cx + r * Math.cos((2 * Math.PI * k) / n), cy + r * Math.sin((2 * Math.PI * k) / n)] as P2);
const grid = { layout: "square" as const, spacing: 10, row: 10, stagger: Math.PI / 3, angle: 0, margin: 0 };

test("fill places: the 100 × 60 block top of the hands-on test", () => {
  // Seed Ø5 at the middle: 9 columns × 5 rows less the seed; staggered at 60° 7 rows of 9 and 10 less the seed.
  const loops: P2[][] = [[[-50, -30], [50, -30], [50, 30], [-50, 30], [-50, -30]]], foot = circ(0, 0, 2.5);
  assert.equal(fillPlaces(loops, foot, grid).places.length, 44);
  assert.equal(fillPlaces(loops, foot, { ...grid, layout: "stagger" }).places.length, 66);
});

test("fill places: square, staggered, margin, a hole in the region, turned grid", () => {
  // A 100 square with the seed (Ø5) in its middle: 9 × 9 places, the seed's one left out.
  const loops = [square(-50, -50, 100)], foot = circ(0, 0, 2.5);
  assert.equal(fillPlaces(loops, foot, grid).places.length, 80);
  // Staggered at 60°: 11 rows 8.66 apart, 9 and 10 places by turns.
  assert.equal(fillPlaces(loops, foot, { ...grid, layout: "stagger" }).places.length, 104);
  // Row spacing 20: 5 rows of 9.
  assert.equal(fillPlaces(loops, foot, { ...grid, row: 20 }).places.length, 44);
  // A margin of 2 still fits 9 × 9; 8 drops the outer ring (7 × 7).
  assert.equal(fillPlaces(loops, foot, { ...grid, margin: 2 }).places.length, 80);
  assert.equal(fillPlaces(loops, foot, { ...grid, margin: 8 }).places.length, 48);
  // A Ø12 hole at (20, 20) in the region takes out the place on it and its 4 neighbours touch it.
  const holed = fillPlaces([...loops, circ(20, 20, 6)], foot, grid).places;
  assert.ok(!holed.some(p => p.key === "2,2"), "no copy in the hole");
  assert.equal(holed.length, 79); // only the copy at (20, 20) overlaps the Ø12 hole
  // A small hole inside a copy's outline also keeps the copy out.
  assert.ok(!fillPlaces([...loops, circ(30, 30, 1)], foot, grid).places.some(p => p.key === "3,3"));
  // Keys are column,row from the seed; turned 90° the column runs up.
  const turned = fillPlaces(loops, foot, { ...grid, angle: Math.PI / 2 }).places.find(p => p.key === "1,0")!;
  assert.ok(Math.abs(turned.p[0]) < 1e-9 && Math.abs(turned.p[1] - 10) < 1e-9);
  // Too many: refused.
  assert.equal(fillPlaces(loops, circ(0, 0, 0.1), { ...grid, spacing: 1, row: 1 }).many, true);
});

const rect = (id: string, cx: number, cy: number, w: number, h: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  return { id, type: "sketch", name: id, plane: { std: "XY" }, rels: [], dims: [], ents: [
    P("1", cx - w / 2, cy - h / 2), P("2", cx + w / 2, cy - h / 2), P("3", cx + w / 2, cy + h / 2), P("4", cx - w / 2, cy + h / 2),
    { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
    { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` }] };
};
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });

test("fill pattern through the kernel: a perforated plate (81 and 105 holes)", async () => {
  const m = new Modeller(await occ());
  const top = { face: { name: "eb:end" } };
  // A 100 × 100 × 2 plate from 0, 0; a Ø5 through hole in its middle.
  const base: Feature[] = [rect("b", 50, 50, 100, 100), { id: "eb", type: "extrude", name: "Plate", sketch: "b", op: "boss", end: "blind", depth: { v: 2 } } as Feature,
    { id: "c", type: "sketch", name: "c", plane: top, rels: [], dims: [], ents: [{ id: "cc", t: "point", x: 50, y: 50 }, { id: "ck", t: "circle", c: "cc", r: 2.5 }] } as SketchFeature,
    { id: "h", type: "extrude", name: "Hole", sketch: "c", op: "cut", end: "through", depth: { v: 2 } } as Feature];
  const hole = Math.PI * 6.25 * 2;
  const fp = (o: object): Feature => ({ id: "fp", type: "spattern", name: "FillPattern1", features: ["h"], src: "fill", region: { name: "eb:end" }, spacing: { v: 10 }, ...o } as Feature);
  const vol = (d: PartDoc) => { const r = m.evaluate(d); const bad = r.statuses.filter(s => !s.ok); assert.deepEqual(bad, [], JSON.stringify(bad)); return { v: m.props(r.body!).volume, r }; };
  let { v, r } = vol(doc([...base, fp({})]));
  assert.ok(Math.abs(v - (20000 - 81 * hole)) < 1e-3, `square ${v}`);
  assert.equal(r.spots!.fp.filter(s => !s.key.startsWith("@")).length, 80);
  ({ v } = vol(doc([...base, fp({ layout: "stagger", stagger: { v: Math.PI / 3 } })])));
  assert.ok(Math.abs(v - (20000 - 105 * hole)) < 1e-3, `staggered ${v}`);
  ({ v } = vol(doc([...base, fp({ margin: { v: 8 } })])));
  assert.ok(Math.abs(v - (20000 - 49 * hole)) < 1e-3, `margin ${v}`);
  ({ v } = vol(doc([...base, fp({ skip: ["1,0", "-1,0"] })])));
  assert.ok(Math.abs(v - (20000 - 79 * hole)) < 1e-3, `skipped ${v}`);
  // Errors: no region, a curved face, nothing fits.
  const st = (d: PartDoc) => m.evaluate(d).statuses.find(s => s.id === "fp")!;
  assert.equal(st(doc([...base, fp({ region: undefined })])).ok, false);
  assert.equal(st(doc([...base, fp({ spacing: { v: 200 } })])).ok, false);
});
