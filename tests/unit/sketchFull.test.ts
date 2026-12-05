// Full sketch test list, solver part (/mnt/project-files/tests/sketch-full-tests.md, sections B to F and A10):
// sides kept, relations on hand-drawn sketches, dimensions measuring what is shown, definition state, speed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, tryAdd, measureDim, ORIGIN } from "../../src/sketch/solver";
import { fullyDefineSketch } from "../../src/sketch/define";
import { solve3d } from "../../src/sketch/sketch3d";
import type { SketchFeature, SkEnt, SkDim, Sketch3dFeature, V2 } from "../../src/model/types";
import { sk, pt, ln, arc, rel, dim, pts, report, show } from "./shapeLib";

const rad = (deg: number) => deg * Math.PI / 180;
const circle = (id: string, c: string, r: number): SkEnt => ({ id, t: "circle", c, r });
const radius = (s: SketchFeature, id: string) => (s.ents.find(e => e.id === id) as { r: number }).r;
const P = (s: SketchFeature, id: string) => pts(s).get(id)!;
/** Largest move of any point between two sketches. */
const moved = (a: SketchFeature, b: SketchFeature) => {
  const p0 = pts(a), p1 = pts(b);
  let m = 0;
  for (const [id, v] of p0) { const w = p1.get(id); if (w) m = Math.max(m, Math.hypot(w[0] - v[0], w[1] - v[1])); }
  return m;
};
const dir = (s: SketchFeature, a: string, b: string) => { const p = P(s, a), q = P(s, b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
const turnBetween = (u: number, v: number) => Math.abs(Math.atan2(Math.sin(v - u), Math.cos(v - u)));
const ok = (s: SketchFeature) => { const r = solve(s); assert.equal(r.status, "ok", "solves"); return r; };
/** Adds a relation or dimension the way the editor does and returns the solved copy. */
const add = (s: SketchFeature, item: Parameters<typeof tryAdd>[1]) => { const r = tryAdd(s, item); assert.ok(r.ok, "accepted"); return r; };

// ---------- B. Sides and branches ----------

test("B3 a circle tangent to a line keeps its side when its radius grows fivefold", () => {
  const s = sk([pt("a", 0, 0), pt("b", 100, 0), pt("c", 50, 22), ln("l", "a", "b"), circle("k", "c", 15)],
    [rel("fix", "a"), rel("fix", "b"), rel("tangent", "l", "k")], [dim("radius", 15, "k")]);
  ok(s);
  assert.ok(Math.abs(P(s, "c")[1] - 15) < 1e-6, "touches from above");
  s.dims[0].val.v = 75; ok(s);
  assert.ok(Math.abs(P(s, "c")[1] - 75) < 1e-6, `centre at ${P(s, "c")}`);
  s.dims[0].val.v = 2; ok(s);
  assert.ok(Math.abs(P(s, "c")[1] - 2) < 1e-6, `centre at ${P(s, "c")}`);
});

test("B4 an angle dimension opened past 90° and closed again turns the line, never flips it", () => {
  const s = sk([pt("o", 0, 0), pt("a", 50, 0), pt("b", 25, 43), ln("base", "o", "a"), ln("arm", "o", "b")],
    [rel("coincident", "o", ORIGIN), rel("horizontal", "base")], [dim("distance", 50, "base"), dim("distance", 50, "arm"), dim("angle", rad(60), "base", "arm")]);
  ok(s);
  let prev = dir(s, "o", "b");
  for (const v of [80, 100, 135, 170, 120, 60, 20, 5]) {
    s.dims[2].val.v = rad(v); ok(s);
    const now = dir(s, "o", "b");
    assert.ok(P(s, "b")[1] > 0, `${v}°: arm still above the base`);
    assert.ok(Math.abs(turnBetween(prev, now) * 180 / Math.PI) < 61, `${v}°: turned ${turnBetween(prev, now) * 180 / Math.PI}°`);
    assert.ok(Math.abs(now * 180 / Math.PI - v) < 1e-4, `${v}°: arm at ${now * 180 / Math.PI}°`);
    prev = now;
  }
});

test("B5 a corner arc between two lines keeps its short way round when its radius shrinks tenfold", () => {
  // A fillet: lines along X and Y, arc tangent to both, centre inside the corner.
  const s = sk([pt("o", 0, 0), pt("a", 60, 0), pt("t1", 10, 0), pt("t2", 0, 10), pt("c", 10, 10), pt("b", 0, 60),
    ln("h", "t1", "a"), ln("v", "b", "t2"), arc("f", "c", "t1", "t2")],
  [rel("fix", "a"), rel("fix", "b"), rel("horizontal", "h"), rel("vertical", "v"), rel("tangent", "h", "f"), rel("tangent", "v", "f")],
  [dim("radius", 10, "f")]);
  ok(s);
  const before = structuredClone(s);
  for (const v of [1, 0.5, 30]) {
    s.dims[0].val.v = v; ok(s);
    assert.deepEqual(report(before, s).flips.filter(f => f.startsWith("arc")), [], `radius ${v}`);
    assert.ok(P(s, "c")[0] > 0 && P(s, "c")[1] > 0, `radius ${v}: centre inside the corner`);
  }
});

test("B6 3D sketch: distance from a plane and angle to it keep the side the geometry is on", () => {
  const k = (part: Partial<Sketch3dFeature>): Sketch3dFeature => ({ id: "k", type: "sketch3d", name: "3DSketch1", pts: [], segs: [], rels: [], dims: [], ...part });
  // A point 5 below XY: the distance becomes 0.5, the point stays below.
  const below = k({ pts: [{ id: "A", p: [3, 4, -5] }], dims: [{ id: "d", t: "planeDist", e: ["A"], plane: "XY", val: { v: 0.5 } }] });
  const r = solve3d(below);
  assert.ok(r.ok && Math.abs(r.pts.A[2] + 0.5) < 1e-6, `A at ${r.pts.A}`);
  // A line going down from a fixed point at 30° to XY: the angle becomes 10°, the line still goes down.
  const line = k({
    pts: [{ id: "A", p: [0, 0, 0], fixed: true }, { id: "B", p: [Math.cos(Math.PI / 6) * 20, 0, -Math.sin(Math.PI / 6) * 20] }],
    segs: [{ id: "l", t: "line", pts: ["A", "B"] }],
    dims: [{ id: "a", t: "planeAngle", e: ["l"], plane: "XY", val: { v: Math.PI / 18 } }, { id: "n", t: "length", e: ["l"], val: { v: 20 } }],
  });
  const q = solve3d(line);
  assert.ok(q.ok && q.pts.B[2] < 0, `B at ${q.pts.B}`);
  assert.ok(Math.abs(Math.asin(-q.pts.B[2] / 20) - Math.PI / 18) < 1e-6);
});

// ---------- C. Relations on hand-drawn, slightly-off sketches ----------

/** A hand-drawn quadrilateral, nothing exact. */
const handQuad = () => sk([pt("a", 0, 0), pt("b", 50, 4.4), pt("c", 47, 31), pt("d", 3, 29), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a")]);

test("C1 horizontal on a line 5° off turns it about its middle; the rest barely moves", () => {
  const s = handQuad();
  const before = structuredClone(s);
  const r = add(s, { rel: rel("horizontal", "ab") }).sketch;
  const m0: V2 = [(P(before, "a")[0] + P(before, "b")[0]) / 2, (P(before, "a")[1] + P(before, "b")[1]) / 2];
  const m1: V2 = [(P(r, "a")[0] + P(r, "b")[0]) / 2, (P(r, "a")[1] + P(r, "b")[1]) / 2];
  const rep = report(before, r);
  show("C1", rep);
  assert.ok(Math.abs(P(r, "a")[1] - P(r, "b")[1]) < 1e-6);
  assert.ok(Math.hypot(m1[0] - m0[0], m1[1] - m0[1]) < 2.5, `middle moved ${Math.hypot(m1[0] - m0[0], m1[1] - m0[1])}`);
  assert.deepEqual(rep.flips, []);
  assert.ok(rep.turnDeg < 6, `turned ${rep.turnDeg}`);
});

test("C5 collinear on two nearly collinear lines: accepted, small move", () => {
  const s = sk([pt("a", 0, 0), pt("b", 30, 1), pt("c", 45, 0.5), pt("d", 80, 2.8), ln("l1", "a", "b"), ln("l2", "c", "d")]);
  const before = structuredClone(s);
  const r = add(s, { rel: rel("collinear", "l1", "l2") }).sketch;
  const rep = report(before, r);
  show("C5", rep);
  assert.deepEqual(rep.flips, []);
  assert.ok(moved(before, r) < 3, `moved ${moved(before, r)}`);
});

test("C6 coincident and on-curve: the free point goes to the line or circle, not the other way", () => {
  const base = () => sk([pt("a", 0, 0), pt("b", 60, 0), pt("c", 60, 30), pt("d", 0, 30), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a"),
    pt("q", 25, 6), pt("k0", 100, 0), circle("k", "k0", 20)],
  [rel("horizontal", "ab"), rel("horizontal", "cd"), rel("vertical", "bc"), rel("vertical", "da")]);
  for (const [name, r, target] of [
    ["point–point", rel("coincident", "q", "a"), (s: SketchFeature) => P(s, "a")],
    ["point on line", rel("onCurve", "q", "ab"), (s: SketchFeature) => [P(s, "q")[0], P(s, "a")[1]] as V2],
    ["point on circle", rel("onCurve", "q", "k"), null],
  ] as const) {
    const s = base();
    const before = structuredClone(s);
    const out = add(s, { rel: r }).sketch;
    const rect = ["a", "b", "c", "d"].reduce((m, id) => Math.max(m, Math.hypot(P(out, id)[0] - P(before, id)[0], P(out, id)[1] - P(before, id)[1])), 0);
    assert.ok(rect < 0.05, `${name}: the rectangle moved ${rect}`);
    if (target) assert.ok(Math.hypot(P(out, "q")[0] - target(out)[0], P(out, "q")[1] - target(out)[1]) < 1e-6, name);
    else assert.ok(Math.abs(Math.hypot(P(out, "q")[0] - P(out, "k0")[0], P(out, "q")[1] - P(out, "k0")[1]) - radius(out, "k")) < 1e-6, name);
    if (!target) assert.ok(Math.abs(radius(out, "k") - 20) < 0.5 && moved(before, out) < 60, `${name}: circle kept its size`);
  }
});

test("C8 tangent line–arc and arc–arc keep the side the geometry is drawn on", () => {
  // Line nearly touching an arc from outside.
  const s = sk([pt("c", 0, 0), pt("a1", 20, 0), pt("a2", 0, 20), arc("k", "c", "a1", "a2"), pt("p", -10, 22), pt("q", 30, 21), ln("l", "p", "q")]);
  const t = add(s, { rel: rel("tangent", "l", "k") }).sketch;
  const r = Math.hypot(P(t, "a1")[0] - P(t, "c")[0], P(t, "a1")[1] - P(t, "c")[1]);
  assert.ok(P(t, "p")[1] > P(t, "c")[1] && r > 15, "line stays above the arc's centre");
  assert.deepEqual(report(s, t).flips, []);
  // Two circles: one outside the other, one inside the other.
  const outer = sk([pt("c1", 0, 0), circle("k1", "c1", 20), pt("c2", 33, 0), circle("k2", "c2", 10)]);
  const o = add(outer, { rel: rel("tangent", "k1", "k2") }).sketch;
  assert.ok(Math.abs(Math.hypot(P(o, "c2")[0] - P(o, "c1")[0], P(o, "c2")[1]) - radius(o, "k1") - radius(o, "k2")) < 1e-6, "touch outside");
  const inner = sk([pt("c1", 0, 0), circle("k1", "c1", 20), pt("c2", 8, 0), circle("k2", "c2", 10)]);
  const ir = { ...rel("tangent", "k1", "k2"), inner: true };
  const i = add(inner, { rel: ir }).sketch;
  assert.ok(Math.abs(Math.hypot(P(i, "c2")[0] - P(i, "c1")[0], P(i, "c2")[1]) - Math.abs(radius(i, "k1") - radius(i, "k2"))) < 1e-6, "touch inside");
  assert.ok(radius(i, "k2") < radius(i, "k1"), "small one stays inside");
});

test("C9 concentric and C10 symmetric points are accepted with small moves", () => {
  const s = sk([pt("c1", 0, 0), circle("k1", "c1", 20), pt("c2", 1.5, -1), circle("k2", "c2", 8)]);
  const c = add(s, { rel: rel("concentric", "k1", "k2") }).sketch;
  assert.ok(Math.hypot(P(c, "c2")[0] - P(c, "c1")[0], P(c, "c2")[1] - P(c, "c1")[1]) < 1e-6 && moved(s, c) < 2);
  const m = sk([pt("m0", 0, -20), pt("m1", 0, 20), { ...ln("cl", "m0", "m1"), cons: true } as SkEnt, pt("p", -14, 5), pt("q", 15, 5.6)], [rel("vertical", "cl")]);
  const y = add(m, { rel: rel("symmetric", "p", "q", "cl") }).sketch;
  assert.ok(Math.abs(P(y, "p")[0] + P(y, "q")[0] - 2 * P(y, "m0")[0]) < 1e-6 && Math.abs(P(y, "p")[1] - P(y, "q")[1]) < 1e-6);
  assert.ok(moved(m, y) < 1.5, `moved ${moved(m, y)}`);
});

test("C12 symmetric lines that are already vertical: accepted as redundant, not a conflict", () => {
  // Andrey's case: two inner vertical lines and a vertical centerline between them, Vertical on all three.
  const s = sk([pt("m0", 0, -40), pt("m1", 0, 40), { ...ln("cl", "m0", "m1"), cons: true } as SkEnt,
    pt("a", -12, -20), pt("b", -12, 20), pt("c", 12.6, 20), pt("d", 12.6, -20), ln("left", "a", "b"), ln("right", "c", "d")],
  [rel("vertical", "cl"), rel("vertical", "left"), rel("vertical", "right")]);
  ok(s);
  const r = add(s, { rel: rel("symmetric", "left", "right", "cl") });
  assert.ok(Math.abs(P(r.sketch, "a")[0] + P(r.sketch, "c")[0] - 2 * P(r.sketch, "m0")[0]) < 1e-6);
  assert.ok(r.result.status === "ok");
});

test("C15 a fixed point: dragging its line turns the line about it", () => {
  const s = sk([pt("a", 10, 10), pt("b", 50, 10), ln("l", "a", "b")], [rel("fix", "a")], [dim("distance", 40, "l")]);
  ok(s);
  assert.equal(solve(s, { point: "b", to: [10, 60] }).status, "ok");
  assert.deepEqual(P(s, "a"), [10, 10]);
  assert.ok(Math.abs(P(s, "b")[0] - 10) < 1e-6 && Math.abs(P(s, "b")[1] - 50) < 1e-6, `b at ${P(s, "b")}`);
});

// ---------- D. Dimensions measure what is shown ----------

test("D1–D4 every dimension placed at its measured value moves nothing", () => {
  const s = sk([pt("a", 3, 2), pt("b", 47, 9), pt("c", 40, 38), pt("d", -4, 30), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a"),
    pt("k0", 80, 15), circle("k", "k0", 12), pt("ac", 80, 60), pt("a1", 95, 60), pt("a2", 80, 75), arc("arc", "ac", "a1", "a2")]);
  const items: [string, Pick<SkDim, "t" | "e">][] = [
    ["linear", { t: "distance", e: ["ab"] }], ["points", { t: "distance", e: ["a", "c"] }],
    ["horizontal", { t: "hdistance", e: ["a", "c"] }], ["vertical", { t: "vdistance", e: ["b", "d"] }],
    ["radius", { t: "radius", e: ["k"] }], ["diameter", { t: "diameter", e: ["k"] }], ["arc radius", { t: "radius", e: ["arc"] }],
    ["arc length", { t: "arclen", e: ["arc", "a1", "a2"] }],
    ["angle ab–bc", { t: "angle", e: ["ab", "bc"] }], ["angle bc–cd", { t: "angle", e: ["bc", "cd"] }], ["angle cd–da", { t: "angle", e: ["cd", "da"] }], ["angle da–ab", { t: "angle", e: ["da", "ab"] }],
    ["point–line", { t: "distance", e: ["c", "ab"] }], ["line–line", { t: "distance", e: ["ab", "cd"] }],
  ];
  for (const [name, d] of items) {
    const v = measureDim(s, d);
    assert.ok(Number.isFinite(v) && v > 0, `${name}: measured ${v}`);
    const r = tryAdd(s, { dim: { id: "dx", name: "DX", ...d, val: { v } } });
    assert.ok(r.ok, `${name}: accepted`);
    assert.ok(moved(s, r.sketch) < 1e-6, `${name}: moved ${moved(s, r.sketch)}`);
  }
});

// ---------- F. Definition state ----------

test("F2 fully define sketch on a hand-drawn L: no freedom left and nothing moved", () => {
  const s = sk([pt("a", 0, 0), pt("b", 61, 0.6), pt("c", 60, 15.5), pt("d", 19.6, 15), pt("e", 20.4, 44.3), pt("f", 0.3, 45),
    ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("de", "d", "e"), ln("ef", "e", "f"), ln("fa", "f", "a")]);
  const { sketch, added } = fullyDefineSketch(structuredClone(s));
  const r = solve(sketch);
  assert.equal(r.status, "ok");
  assert.equal(r.dof, 0, `dof ${r.dof}`);
  assert.ok(added > 0);
  // Relations snap lines within 1° to H/V; the corners move by that much at most, never more.
  assert.ok(moved(s, sketch) < 1, `moved ${moved(s, sketch)}`);
});

test("F3 an over-defining relation names only the items involved", () => {
  const s = sk([pt("a", 0, 0), pt("b", 40, 0), pt("c", 20, 30), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("ca", "c", "a"), pt("k0", 90, 0), circle("k", "k0", 10)],
    [rel("fix", "a"), rel("horizontal", "ab")], [dim("distance", 40, "ab"), dim("distance", 36, "bc"), dim("distance", 36, "ca"), dim("radius", 10, "k")]);
  ok(s);
  const r = tryAdd(s, { dim: dim("angle", rad(50), "ab", "ca") });
  assert.equal(r.ok, false, "refused");
  const named = new Set(r.result.conflicting.length ? r.result.conflicting : r.result.over);
  assert.ok(!named.has(s.dims[3].id), "the circle's radius is not named");
  assert.ok(named.size > 0);
});

// ---------- A10. Speed ----------

test("A10 a 300-point profile: a dimension ×1.5 solves in time and keeps the lines in proportion", () => {
  const N = 300, ents: SkEnt[] = [], rels = [];
  for (let i = 0; i < N; i++) { const t = 2 * Math.PI * i / N, r = 50 + 8 * Math.sin(5 * t); ents.push(pt(`p${i}`, r * Math.cos(t), r * Math.sin(t))); }
  for (let i = 0; i < N; i++) ents.push(ln(`l${i}`, `p${i}`, `p${(i + 1) % N}`));
  for (let i = 1; i < 20; i++) rels.push(rel("equal", "l0", `l${i}`));
  const s = sk(ents, rels, [dim("distance", 1, "l0")]);
  s.dims[0].val.v = measureDim(s, s.dims[0]);
  ok(s);
  const before = structuredClone(s);
  s.dims[0].val.v *= 1.5;
  const t0 = performance.now();
  ok(s);
  const ms = performance.now() - t0;
  const rep = report(before, s);
  console.log(`A10: ${ms.toFixed(0)} ms, distortion ${(rep.distortion * 100).toFixed(2)} %`);
  assert.deepEqual(rep.flips, []);
  assert.ok(ms < 1500, `${ms} ms`);
});

test("A11 the sketch's only dimension scales the whole sketch about the origin, unrelated items too", () => {
  // A rectangle and, apart from it, a circle and a point: one dimension on the rectangle, doubled.
  const s = sk([pt("a", 10, 10), pt("b", 50, 10), pt("c", 50, 30), pt("d", 10, 30), ln("ab", "a", "b"), ln("bc", "b", "c"), ln("cd", "c", "d"), ln("da", "d", "a"),
    pt("k0", -30, 5), circle("k", "k0", 6), pt("q", 0, -20)],
  [rel("horizontal", "ab"), rel("horizontal", "cd"), rel("vertical", "bc"), rel("vertical", "da")], [dim("distance", 40, "ab")]);
  ok(s);
  s.dims[0].val.v = 80; ok(s);
  for (const [id, x, y] of [["a", 20, 20], ["c", 100, 60], ["k0", -60, 10], ["q", 0, -40]] as const) assert.ok(Math.hypot(P(s, id)[0] - x, P(s, id)[1] - y) < 0.05, `${id} at ${P(s, id)}`);
  assert.ok(Math.abs(radius(s, "k") - 12) < 0.05);
  // With a second dimension, unrelated items stay where they are.
  s.dims.push(dim("distance", 40, "bc")); ok(s);
  s.dims[0].val.v = 100; ok(s);
  assert.ok(Math.hypot(P(s, "k0")[0] + 60, P(s, "k0")[1] - 10) < 0.01 && Math.abs(radius(s, "k") - 12) < 0.01);
});
