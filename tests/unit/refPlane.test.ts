// Rows U1..U13 of /mnt/project-files/tests/planes-tests.md: where a reference plane lands, against hand values.
import { test } from "node:test";
import assert from "node:assert/strict";
import { guessHows, howsOf, placePlane, PlaneError, type RefGeo } from "../../src/refPlane";
import type { V3 } from "../../src/model/types";

const XY: RefGeo = { k: "plane", p: [0, 0, 0], n: [0, 0, 1] }, YZ: RefGeo = { k: "plane", p: [0, 0, 0], n: [1, 0, 0] };
const X: RefGeo = { k: "axis", p: [0, 0, 0], d: [1, 0, 0], r: 0 };
const cyl: RefGeo = { k: "axis", p: [0, 0, 3], d: [0, 0, 1], r: 5 };
const pt = (...p: V3): RefGeo => ({ k: "point", p });
const near = (a: readonly number[], b: readonly number[], tol = 1e-9) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < tol), `${a} is not ${b}`);
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const code = (c: string, f: () => void) => assert.throws(f, (e: unknown) => e instanceof PlaneError && e.code === c);

test("U1 offset, both sides", () => {
  const a = placePlane([{ g: XY, how: "offset", v: 10 }]);
  near(a.o, [0, 0, 10]); near(a.n, [0, 0, 1]); near(a.x, [1, 0, 0]);
  near(placePlane([{ g: XY, how: "offset", v: 10, flip: true }]).o, [0, 0, -10]);
});
test("U2 parallel through a point", () => near(placePlane([{ g: XY, how: "parallel" }, { g: pt(3, 4, 7), how: "coincident" }]).o, [0, 0, 7]));
test("U3 at an angle about a line, both ways", () => {
  const c = Math.cos(Math.PI / 6), s = 0.5;
  const a = placePlane([{ g: XY, how: "angle", v: Math.PI / 6 }, { g: X, how: "coincident" }]);
  near(a.n, [0, -s, c]); near(a.o, [0, 0, 0]);
  near(placePlane([{ g: XY, how: "angle", v: Math.PI / 6, flip: true }, { g: X, how: "coincident" }]).n, [0, s, c]);
  // more than a quarter turn keeps the angle asked
  near(placePlane([{ g: XY, how: "angle", v: (2 * Math.PI) / 3 }, { g: X, how: "coincident" }]).n, [0, -Math.sin((2 * Math.PI) / 3), -0.5]);
});
test("U4 three points", () => {
  const a = placePlane([pt(10, 0, 0), pt(0, 10, 0), pt(0, 0, 10)].map(g => ({ g, how: "coincident" as const })));
  assert.ok(Math.abs(Math.abs(dot(a.n, [1, 1, 1])) - Math.sqrt(3)) < 1e-9);
  assert.ok(Math.abs(Math.hypot(...a.o) - 10 / Math.sqrt(3)) < 1e-9);
});
test("U5 a line and a point", () => {
  const a = placePlane([{ g: X, how: "coincident" }, { g: pt(7, 3, 4), how: "coincident" }]);
  assert.ok(Math.abs(a.n[0]) < 1e-9 && Math.abs(dot(a.n, [7, 3, 4])) < 1e-9);
});
test("U6 square to a line at a point", () => near(placePlane([{ g: X, how: "perpendicular" }, { g: pt(5, 1, 2), how: "coincident" }]).o, [5, 0, 0]));
test("U7 mid plane of parallel planes", () => {
  near(placePlane([{ g: XY, how: "mid" }, { g: { k: "plane", p: [4, 5, 20], n: [0, 0, -1] }, how: "mid" }]).o, [0, 0, 10]);
});
test("U8 mid plane of crossing planes and the other bisector", () => {
  const a = placePlane([{ g: XY, how: "mid" }, { g: YZ, how: "mid" }]), b = placePlane([{ g: XY, how: "mid", flip: true }, { g: YZ, how: "mid" }]);
  for (const f of [a, b]) { near(f.o, [0, 0, 0]); assert.ok(Math.abs(Math.abs(f.n[2]) - Math.SQRT1_2) < 1e-9 && Math.abs(f.n[1]) < 1e-9); }
  assert.ok(Math.abs(dot(a.n, b.n)) < 1e-9);
});
test("U9 tangent to a cylinder, parallel to a plane", () => {
  near(placePlane([{ g: cyl, how: "tangent" }, { g: YZ, how: "parallel" }]).o, [5, 0, 0]);
  near(placePlane([{ g: cyl, how: "tangent", flip: true }, { g: YZ, how: "parallel" }]).o, [-5, 0, 0]);
});
test("U10 tangent to a cylinder through a point", () => {
  const a = placePlane([{ g: cyl, how: "tangent" }, { g: pt(10, 0, 0), how: "coincident" }]), b = placePlane([{ g: cyl, how: "tangent", flip: true }, { g: pt(10, 0, 0), how: "coincident" }]);
  for (const f of [a, b]) { assert.ok(Math.abs(f.n[0] - 0.5) < 1e-9 && Math.abs(f.n[2]) < 1e-9); assert.ok(Math.abs(Math.hypot(...f.o) - 5) < 1e-9); }
  assert.ok(a.n[1] * b.n[1] < 0);
  // at a point on the cylinder, and none from inside it
  near(placePlane([{ g: cyl, how: "tangent" }, { g: pt(0, 5, 9), how: "coincident" }]).n, [0, 1, 0], 1e-6);
  code("E-PLN-TANGENT", () => placePlane([{ g: cyl, how: "tangent" }, { g: pt(1, 0, 0), how: "coincident" }]));
});
test("U11 square to a plane through a line", () => {
  const a = placePlane([{ g: XY, how: "perpendicular" }, { g: X, how: "coincident" }]);
  assert.ok(Math.abs(Math.abs(a.n[1]) - 1) < 1e-9); near(a.o, [0, 0, 0]);
});
test("U12 too few references", () => {
  code("E-PLN-MORE", () => placePlane([]));
  code("E-PLN-MORE", () => placePlane([{ g: XY, how: "parallel" }]));
  code("E-PLN-MORE", () => placePlane([{ g: pt(1, 2, 3), how: "coincident" }]));
  code("E-PLN-MORE", () => placePlane([{ g: X, how: "coincident" }]));
  code("E-PLN-MORE", () => placePlane([{ g: cyl, how: "tangent" }]));
});
test("U13 references that do not meet", () => {
  code("E-PLN-MISS", () => placePlane([{ g: XY, how: "coincident" }, { g: pt(0, 0, 1), how: "coincident" }]));
  code("E-PLN-MISS", () => placePlane([{ g: XY, how: "parallel" }, { g: YZ, how: "parallel" }]));
  code("E-PLN-MID", () => placePlane([{ g: XY, how: "mid" }, { g: pt(0, 0, 1), how: "mid" }]));
});
test("the conditions picks start with", () => {
  assert.deepEqual(guessHows([XY]), ["offset"]);
  assert.deepEqual(guessHows([XY, YZ]), ["mid", "mid"]);
  assert.deepEqual(guessHows([XY, X]), ["angle", "coincident"]);
  assert.deepEqual(guessHows([XY, pt(1, 1, 1)]), ["parallel", "coincident"]);
  assert.deepEqual(guessHows([YZ, cyl]), ["parallel", "tangent"]);
  for (const g of [XY, X, cyl, pt(0, 0, 0)]) assert.ok(howsOf(g).includes(guessHows([g])[0]));
  // whatever is offered for two picks makes a plane
  for (const pair of [[XY, YZ], [XY, X], [XY, pt(1, 1, 1)], [YZ, cyl], [X, pt(0, 2, 0)], [cyl, pt(9, 0, 0)]]) placePlane(guessHows(pair).map((how, i) => ({ g: pair[i], how, v: 0.5 })));
});
