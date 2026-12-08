/** Routes (FRS-mechanisms RT1): sizes, path lengths, cut list, following ends. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PIPE_SIZES, TUBE_SIZES, sizeRow, sizeForHole } from "../../src/route/sizes";
import { autoPath, bendRadius, followEnds, pathSketch, pipeLength, routeCsv, routeDesc, routeItems, routeMetrics, routeOf, routePart, routeProblem, withRadius } from "../../src/route/route";
import type { RouteFeature, V3 } from "../../src/model/types";

const close = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const L: V3[] = [[0, 0, 0], [400, 0, 0], [400, 300, 0]];
const end = (at: V3, dir: V3) => ({ at, dir });
const feat = (over: Partial<RouteFeature> = {}): RouteFeature => ({
  id: "route", type: "route", name: "Route1", kind: "pipe", path: "path",
  size: { od: 33.7, wall: 3.2, dn: "DN25" }, bend: { mode: "bent", factor: 3 },
  ends: [end(L[0], [1, 0, 0]), end(L[2], [0, -1, 0])], ...over,
});

test("sizes: every row has a wall thinner than its radius and a source (D-M6)", () => {
  for (const s of [...PIPE_SIZES, ...TUBE_SIZES]) assert.ok(s.od > 0 && s.wall > 0 && s.wall < s.od / 2, s.dn);
  for (const s of PIPE_SIZES) assert.ok(s.elbow! > s.od, s.dn);
  assert.equal(sizeRow("pipe", "DN25")!.od, 33.7);
  assert.equal(sizeRow("pipe", "DN25")!.elbow, 38);
  assert.equal(sizeForHole("pipe", 34)!.dn, "DN25");
  assert.equal(sizeForHole("tube", 15.2)!.od, 15);
});

test("AT-RT1-1: L path 400 + 300 with a 3 × OD bend is 656.61 mm long", () => {
  const f = feat();
  close(bendRadius(f), 101.1, 1e-9);
  const m = routeMetrics(pathSketch("path", "Path1", L, bendRadius(f)));
  assert.equal(m.error, undefined);
  close(m.length, 400 - 101.1 + 300 - 101.1 + (Math.PI / 2) * 101.1, 1e-6);
  close(m.length, 656.61, 0.01);
  assert.equal(m.bends.length, 1);
  close(m.bends[0].angle, Math.PI / 2, 1e-9);
  const items = routeItems(f, m);
  assert.equal(items.length, 1);
  close(items[0].length!, m.length, 1e-9);
  close(pipeLength(f, m), m.length, 1e-9);
  assert.equal(routeDesc(f), "Pipe 33.7 × 3.2");
});

test("AT-RT1-3: with elbows the cut list has two straights and one 90° elbow", () => {
  const f = feat({ bend: { mode: "elbow" } });
  close(bendRadius(f), 38, 1e-12);
  const m = routeMetrics(pathSketch("path", "Path1", L, bendRadius(f)));
  close(m.straights[0], 362, 1e-6);
  close(m.straights[1], 262, 1e-6);
  const items = routeItems(f, m);
  assert.deepEqual(items.map(i => [i.kind, i.qty]), [["pipe", 1], ["pipe", 1], ["elbow", 1]]);
  close(items[2].angle!, 90, 1e-6);
  close(pipeLength(f, m), 624, 1e-6);
  const csv = routeCsv("Route A", f, m);
  assert.match(csv, /1,Pipe 33\.7 × 3\.2,362\.0,,1/);
  assert.match(csv, /3,Elbow 33\.7 × 3\.2,,90\.0,1/);
  // Equal pieces are one row.
  const u = routeMetrics(pathSketch("p", "P", [[0, 0, 0], [300, 0, 0], [300, 300, 0], [600, 300, 0]], 38));
  const it = routeItems(f, u);
  assert.deepEqual(it.map(i => [i.kind, i.qty]), [["pipe", 2], ["pipe", 1], ["elbow", 2]]);
});

test("AT-RT1-4: an end moved 50 mm along the first leg changes only that leg", () => {
  const sk = pathSketch("path", "Path1", L, 38);
  const r = followEnds(sk, [[50, 0, 0], null])!;
  assert.ok(r.ok);
  const m0 = routeMetrics(sk), m1 = routeMetrics(r.sk);
  close(m1.straights[0], m0.straights[0] - 50, 1e-5);
  close(m1.straights[1], m0.straights[1], 1e-5);
  close(m1.length, m0.length - 50, 1e-5);
  assert.equal(followEnds(sk, [[0, 0, 0], null]), null);
  // Sideways in the path's plane: the corner follows, the lines stay along their axes.
  const s = followEnds(sk, [[0, 20, 0], null])!;
  assert.ok(s.ok);
  const p = routeMetrics(s.sk).pts;
  close(p[1][1], 20, 1e-6);
  close(p[1][0], 400, 1e-6);
  // Out of the plane a two-leg path cannot follow: the caller lays a new path.
  assert.equal(followEnds(sk, [[0, 0, 20], null])!.ok, false);
});

test("AT-RT1-5: a radius below the minimum is refused with the minimum named", () => {
  const p = routeProblem(feat({ bend: { mode: "bent", r: 20 } }))!;
  assert.equal(p.code, "E-RTE-RADIUS");
  assert.equal(p.params!.min, 38);
  assert.equal(routeProblem(feat()), null);
  assert.equal(routeProblem(feat({ kind: "tube", size: { od: 15, wall: 1 }, bend: { mode: "bent", r: 14 } }))!.params!.min, 15);
  assert.equal(routeProblem(feat({ size: { od: 20, wall: 10 } }))!.code, "E-RTE-WALL");
  assert.equal(routeProblem(feat({ size: { od: 0, wall: 1 } }))!.code, "E-RTE-SIZE");
  // A leg too short for the bend is the path's error.
  const m = routeMetrics(pathSketch("p", "P", [[0, 0, 0], [30, 0, 0], [30, 300, 0]], 38));
  assert.ok(m.error);
});

test("autoPath: stubs at both ends, axis legs, fewest corners", () => {
  const p = autoPath([0, 0, 0], [0, 0, 1], [300, 200, 0], [0, 0, 1], 60);
  assert.deepEqual(p[0], [0, 0, 0]);
  assert.deepEqual(p[p.length - 1], [300, 200, 0]);
  assert.deepEqual(p[1], [0, 0, 60]);
  assert.deepEqual(p[p.length - 2], [300, 200, 60]);
  assert.equal(p.length, 5);
  for (let i = 0; i + 1 < p.length; i++) assert.equal(p[i].filter((v, k) => Math.abs(v - p[i + 1][k]) > 1e-9).length, 1);
  // Facing each other on one line: a straight pipe.
  assert.equal(autoPath([0, 0, 0], [1, 0, 0], [500, 0, 0], [-1, 0, 0], 60).length, 2);
});

test("route part: path + feature, radius change, JSON round trip (AT-RT1-6, pure part)", () => {
  const f = feat();
  const d = routePart("Route A", { kind: f.kind, size: f.size, bend: f.bend, ends: f.ends }, L);
  const r = routeOf(d)!;
  assert.equal(r.f.path, r.sk.id);
  close(routeMetrics(r.sk).length, 656.61, 0.01);
  const again = routeOf(JSON.parse(JSON.stringify(d)))!;
  assert.deepEqual(again, r);
  close(routeMetrics(withRadius(r.sk, 50)).bends[0].r, 50, 1e-12);
});
