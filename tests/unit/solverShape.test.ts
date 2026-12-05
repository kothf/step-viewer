// Shape keeping (FR-SLV-005): a changed dimension or a new relation moves the sketch the way other CAD apps
// do: lines keep their direction, loops and arcs keep their winding, a lone dimension scales what hangs on it
// in proportion, and nothing jumps to the mirror solution.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, tryAdd, ORIGIN } from "../../src/sketch/solver";
import { sk, pt, ln, arc, rel, dim, pts, report, change, show } from "./shapeLib";
import type { SketchFeature } from "../../src/model/types";

// ---------- reference cases ----------

/** An irregular quadrilateral with no relations, one side dimensioned. */
function quad(len = 40) {
  const s = sk([pt("a", 0, 0), pt("b", 40, 3), pt("c", 34, 27), pt("d", 6, 22), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")]);
  s.dims.push(dim("distance", 40.112, "ab"));
  solve(s);
  if (len !== 40.112) { s.dims[0].val.v = len; }
  return s;
}

test("R1 free quadrilateral: a lone dimension doubled scales the whole shape", () => {
  const s = quad(40.112);
  const r = change(s, x => { x.dims[0].val.v = 80.224; });
  show("R1", r);
  assert.deepEqual(r.flips, []);
  assert.ok(r.distortion < 0.01, `distortion ${r.distortion}`);
  assert.ok(Math.abs(r.scale - 2) < 0.02, `scale ${r.scale}`);
});

test("R2 free quadrilateral: a lone dimension cut to a quarter scales the whole shape", () => {
  const s = quad(40.112);
  const r = change(s, x => { x.dims[0].val.v = 10.028; });
  show("R2", r);
  assert.deepEqual(r.flips, []);
  assert.ok(r.distortion < 0.01, `distortion ${r.distortion}`);
  assert.ok(Math.abs(r.scale - 0.25) < 0.01, `scale ${r.scale}`);
});

/** A closed L profile of horizontal and vertical lines, one dimension, corner on the origin. */
function lshape() {
  const s = sk([pt("a", 0, 0), pt("b", 60, 0), pt("c", 60, 15), pt("d", 20, 15), pt("e", 20, 45), pt("f", 0, 45),
    ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("de", "d", "e"), ln("ef", "e", "f"), ln("fa", "f", "a")],
  [rel("coincident", "a", ORIGIN), rel("horizontal", "ab"), rel("vertical", "bc"), rel("horizontal", "cd"), rel("vertical", "de"), rel("horizontal", "ef"), rel("vertical", "fa")],
  [dim("distance", 60, "ab")]);
  solve(s);
  return s;
}

test("R3 L profile with one dimension: tripled, the rest follows in proportion", () => {
  const s = lshape();
  const r = change(s, x => { x.dims[0].val.v = 180; });
  show("R3", r);
  assert.deepEqual(r.flips, []);
  assert.ok(r.distortion < 0.01, `distortion ${r.distortion}`);
});

test("R4 L profile with one dimension: down to 25, no step crosses another", () => {
  const s = lshape();
  const r = change(s, x => { x.dims[0].val.v = 25; });
  show("R4", r);
  assert.deepEqual(r.flips, []);
  assert.ok(r.distortion < 0.01, `distortion ${r.distortion}`);
});

/** Rectangle fully sized, corner on the origin. */
function rect() {
  const s = sk([pt("a", 0, 0), pt("b", 100, 0), pt("c", 100, 60), pt("d", 0, 60), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")],
    [rel("coincident", "a", ORIGIN), rel("horizontal", "ab"), rel("horizontal", "cd"), rel("vertical", "bc"), rel("vertical", "da")],
    [dim("distance", 100, "ab"), dim("distance", 60, "bc")]);
  solve(s);
  return s;
}

test("R5 sized rectangle: width far up and far down keeps its corners in order", () => {
  for (const v of [500, 5, 0.5]) {
    const s = rect();
    const r = change(s, x => { x.dims[0].val.v = v; });
    show(`R5 ${v}`, r);
    assert.deepEqual(r.flips, []);
  }
});

/** Triangle: two sides and the angle between them sized. */
function triangle() {
  const s = sk([pt("a", 0, 0), pt("b", 50, 0), pt("c", 15, 26), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("ca", "c", "a")],
    [rel("coincident", "a", ORIGIN), rel("horizontal", "ab")],
    [dim("distance", 50, "ab"), dim("distance", 30, "ca"), dim("angle", Math.PI / 3, "ab", "ca")]);
  solve(s);
  return s;
}

test("R6 triangle: the angle opened to 150° and closed to 10° keeps the apex on its side", () => {
  for (const deg of [150, 10]) {
    const s = triangle();
    const r = change(s, x => { x.dims[2].val.v = deg * Math.PI / 180; });
    show(`R6 ${deg}°`, r);
    assert.deepEqual(r.flips, []);
  }
});

test("R7 horizontal distance and point-to-line distance never jump to the other side", () => {
  // Point 30 right of the origin; the value goes to 2 and to 300.
  for (const v of [2, 300]) {
    const s = sk([pt("p", 30, 10), pt("q", 50, 10), ln("pq", "p", "q")], [rel("horizontal", "pq")], [dim("hdistance", 30, ORIGIN, "p"), dim("distance", 20, "pq")]);
    solve(s);
    change(s, x => { x.dims[0].val.v = v; });
    assert.ok(pts(s).get("p")![0] > 0, `p went to x = ${pts(s).get("p")![0]}`);
  }
  // A point 12 above a horizontal line; distance to 1 and to 200.
  for (const v of [1, 200]) {
    const s = sk([pt("a", 0, 0), pt("b", 50, 0), pt("p", 20, 12), ln("ab", "a", "b")], [rel("coincident", "a", ORIGIN), rel("horizontal", "ab")], [dim("distance", 50, "ab"), dim("distance", 12, "ab", "p")]);
    solve(s);
    change(s, x => { x.dims[1].val.v = v; });
    assert.ok(pts(s).get("p")![1] > 0, `p went to y = ${pts(s).get("p")![1]}`);
  }
});

/** Slot: two half circles joined by tangent lines. */
function slot() {
  const s = sk([
    pt("c1", 0, 0), pt("c2", 40, 0), pt("a1", 0, 5), pt("b1", 0, -5), pt("a2", 40, -5), pt("b2", 40, 5),
    arc("arc1", "c1", "a1", "b1"), arc("arc2", "c2", "a2", "b2"), ln("top", "b2", "a1"), ln("bot", "b1", "a2"),
  ], [rel("tangent", "top", "arc1"), rel("tangent", "top", "arc2"), rel("tangent", "bot", "arc1"), rel("tangent", "bot", "arc2"), rel("equal", "arc1", "arc2"), rel("horizontal", "c1", "c2"), rel("coincident", "c1", ORIGIN)],
  [dim("radius", 5, "arc1"), dim("distance", 40, "c1", "c2")]);
  solve(s);
  return s;
}

test("R8 slot: length and radius changed a lot, arcs keep their side", () => {
  for (const [L, rr] of [[150, 5], [40, 30], [12, 5], [40, 1]]) {
    const s = slot();
    const r = change(s, x => { x.dims[1].val.v = L; x.dims[0].val.v = rr; });
    show(`R8 ${L}/${rr}`, r);
    assert.deepEqual(r.flips, []);
  }
});

/** Free polygon whose corner is rounded by a sketch fillet arc (tangent to both lines at their ends). */
function filleted() {
  const s = sk([pt("a", 0, 0), pt("b", 40, 0), pt("t1", 60, 0), pt("t2", 70, 10), pt("cc", 60, 10), pt("c", 70, 40), pt("d", 0, 40),
    ln("ab", "a", "b"), ln("bt", "b", "t1"), arc("f", "cc", "t1", "t2"), ln("tc", "t2", "c"), ln("cd", "c", "d"), ln("da", "d", "a")],
  [rel("tangent", "bt", "f"), rel("tangent", "tc", "f"), rel("collinear", "ab", "bt")],
  [dim("distance", 40, "ab")]);
  solve(s);
  return s;
}

test("R9 polygon with a fillet: a side doubled keeps the arc's sweep and the shape", () => {
  const s = filleted();
  const r = change(s, x => { x.dims[0].val.v = 80; });
  show("R9", r);
  assert.deepEqual(r.flips, []);
  assert.ok(r.distortion < 0.02, `distortion ${r.distortion}`);
});

test("R10 new parallel between two sides of a free quadrilateral turns them least, the rest holds", () => {
  const s = sk([pt("a", 0, 0), pt("b", 40, 0), pt("c", 36, 25), pt("d", 2, 30), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")]);
  const before = structuredClone(s);
  const r = tryAdd(s, { rel: rel("parallel", "ab", "cd") });
  assert.ok(r.ok);
  const rep = report(before, r.sketch);
  show("R10", rep);
  assert.deepEqual(rep.flips, []);
  // ab and cd are 8.4° apart: no line turns more than that.
  assert.ok(rep.turnDeg < 8.6, `turned ${rep.turnDeg}`);
});

test("R11 new perpendicular on a near-square corner: a small turn, nothing reversed", () => {
  const s = sk([pt("a", 0, 0), pt("b", 50, 0), pt("c", 58, 35), pt("d", 4, 33), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")],
    [rel("coincident", "a", ORIGIN), rel("horizontal", "ab")]);
  const before = structuredClone(s);
  const r = tryAdd(s, { rel: rel("perpendicular", "ab", "bc") });
  assert.ok(r.ok);
  const rep = report(before, r.sketch);
  show("R11", rep);
  assert.deepEqual(rep.flips, []);
  assert.ok(rep.turnDeg < 13.5, `turned ${rep.turnDeg}`);
});

test("R12 equal on two very different sides: no reversal, the loop keeps its winding", () => {
  const s = sk([pt("a", 0, 0), pt("b", 60, 0), pt("c", 64, 12), pt("d", 3, 14), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")],
    [rel("coincident", "a", ORIGIN), rel("horizontal", "ab")], [dim("distance", 60, "ab")]);
  const before = structuredClone(s);
  const r = tryAdd(s, { rel: rel("equal", "ab", "bc") });
  assert.ok(r.ok);
  const rep = report(before, r.sketch);
  show("R12", rep);
  assert.deepEqual(rep.flips, []);
});

test("R13 fully defined sketch: solving again changes nothing", () => {
  const s = rect();
  const r = change(s, () => {});
  assert.ok(r.distortion < 1e-9 && r.turnDeg < 1e-9);
});

test("R14 tenfold and a fiftieth: the profiles scale and nothing turns over", () => {
  const cases: [string, () => SketchFeature, (s: SketchFeature) => void, number][] = [
    ["quad ×10", () => quad(40.112), x => { x.dims[0].val.v = 401.12; }, 0.01],
    ["quad ÷200", () => quad(40.112), x => { x.dims[0].val.v = 0.2; }, 0.01],
    ["L ×10", lshape, x => { x.dims[0].val.v = 600; }, 0.01],
    ["L ÷120", lshape, x => { x.dims[0].val.v = 0.5; }, 0.01],
    ["fillet ×7.5", filleted, x => { x.dims[0].val.v = 300; }, 0.01],
    ["fillet ÷20", filleted, x => { x.dims[0].val.v = 2; }, 0.01],
  ];
  for (const [name, make, f, most] of cases) {
    const r = change(make(), f);
    show(`R14 ${name}`, r);
    assert.deepEqual(r.flips, [], name);
    assert.ok(r.distortion < most, `${name}: distortion ${r.distortion}`);
  }
});

test("R15 symmetric about a centerline: two vertical lines drawn opposite ways round are accepted", () => {
  const s = sk([pt("a", -8, 20), pt("b", -8, 0), pt("c", 8, 0), pt("d", 8, 20), pt("m", 0, -10), pt("n", 0, 30),
    ln("left", "a", "b"), ln("right", "c", "d"), { id: "cl", t: "line", a: "m", b: "n", cons: true }],
  [rel("vertical", "left"), rel("vertical", "right"), rel("vertical", "cl")], [dim("hdistance", 16, "b", "c")]);
  // Off the middle a little, as drawn by hand.
  (s.ents[4] as any).x = 0.7; (s.ents[5] as any).x = 0.7;
  solve(s);
  const before = structuredClone(s);
  const r = tryAdd(s, { rel: rel("symmetric", "left", "right", "cl") });
  assert.ok(r.ok, "accepted");
  const p = pts(r.sketch);
  assert.ok(Math.abs((p.get("a")![0] + p.get("c")![0]) / 2 - p.get("m")![0]) < 1e-6);
  assert.deepEqual(report(before, r.sketch).flips, []);
});

test("R16 a profile tied to the origin still drags: a line or the whole profile goes as near the cursor as it can", () => {
  const s = sk([pt("a", 0, 0), pt("b", 57, 0), pt("c", 57, 13), pt("d", 0, 13), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")],
    [rel("coincident", "a", ORIGIN), rel("horizontal", "ab"), rel("horizontal", "cd"), rel("vertical", "bc"), rel("vertical", "da")]);
  solve(s);
  // The bottom line dragged 10 right and up: it cannot leave the origin, but its far end follows to the right.
  const line = structuredClone(s);
  assert.equal(solve(line, { points: [{ id: "a", to: [10, 10] }, { id: "b", to: [67, 10] }] }).status, "ok");
  assert.ok(Math.abs(pts(line).get("b")![0] - 67) < 1e-6, `b at ${pts(line).get("b")}`);
  assert.ok(Math.hypot(...pts(line).get("a")!) < 1e-6, "a stays on the origin");
  // The whole profile dragged: it stretches towards the cursor about the held corner instead of staying put.
  const all = structuredClone(s);
  solve(all, { points: [{ id: "a", to: [10, 10] }, { id: "b", to: [67, 10] }, { id: "c", to: [67, 23] }, { id: "d", to: [10, 23] }] });
  assert.ok(Math.abs(pts(all).get("c")![0] - 67) < 1e-6 && Math.abs(pts(all).get("c")![1] - 23) < 1e-6, `c at ${pts(all).get("c")}`);
});
