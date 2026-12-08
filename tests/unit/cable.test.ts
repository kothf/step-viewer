/** Cable routes (FRS-mechanisms RT2): bundle diameter, path through clips, bend warning, lengths, clip part, kernel. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { bundleDiameter, cableCsv, cableItems, cableMetrics, cableMinBend, cablePart, cablePoints, cableProblem, cableSketch, clipCentre, clipOf, clipPart, clipSize, clipTf, cutLength, hexRatio, routePoints, seatDir, tightBend } from "../../src/route/cable";
import { routeBom, syncRoute } from "../../src/route/asmRoute";
import { routeOf } from "../../src/route/route";
import { validate } from "../../src/model/file";
import type { RouteEnd, RouteFeature, V3 } from "../../src/model/types";
import { occ } from "./occ";

const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const A: RouteEnd = { at: [0, 0, 0], dir: [0, 0, 1] }, B: RouteEnd = { at: [300, 120, 0], dir: [0, 0, 1] };
const V1 = { at: [100, 0, 60] as V3, dir: [1, 0, 0] as V3 }, V2 = { at: [200, 120, 60] as V3, dir: [1, 0, 0] as V3 };
const feature = (od = 4, extra: Partial<RouteFeature> = {}) => ({ size: { od, wall: 0 }, ends: [A, B] as [RouteEnd, RouteEnd], via: [V1, V2], cables: [{ name: "Signal", od }], ...extra });

test("AT-RT2-2: seven cables of 4 mm make a bundle of 12 mm; known packings of equal circles", () => {
  assert.ok(Math.abs(bundleDiameter([{ name: "W", od: 4, qty: 7 }]) - 12) < 1e-6);
  assert.equal(bundleDiameter([{ name: "W", od: 4 }]), 4);
  assert.ok(Math.abs(hexRatio(2) - 2) < 1e-9);
  assert.ok(Math.abs(hexRatio(3) - (1 + 2 / Math.sqrt(3))) < 1e-9);
  assert.ok(Math.abs(hexRatio(19) - 5) < 1e-9);
  assert.ok(Math.abs(hexRatio(37) - 7) < 1e-9);
  // the hexagonal lattice is never below the proven best packings (4: 2.4142, 5: 2.7013, 6: 3)
  assert.ok(hexRatio(4) >= 2.4142 && hexRatio(4) < 2.74);
  assert.ok(hexRatio(5) >= 2.7013 && hexRatio(5) <= 3 + 1e-9);
  for (let n = 2; n < 80; n++) assert.ok(hexRatio(n) >= hexRatio(n - 1) - 1e-9, `n = ${n}`);
  // every bundle holds its cables' sections
  for (const n of [2, 5, 12, 30, 61]) assert.ok(hexRatio(n) ** 2 >= n);
});

test("cables of several diameters give an estimate no smaller than the two thickest side by side", () => {
  const d = bundleDiameter([{ name: "Power", od: 6, qty: 2 }, { name: "Signal", od: 2, qty: 3 }]);
  assert.ok(d >= 12 && d < 16, String(d));
  assert.equal(bundleDiameter([]), 0);
});

test("AT-RT2-1: a cable through two clips passes their centres along their axes", () => {
  const pts = cablePoints(A, B, [V1, V2]), m = cableMetrics(cableSketch("path", "Path1", pts));
  assert.equal(m.error, undefined);
  for (const v of [V1, V2]) {
    const k = m.knots.findIndex(p => dist(p, v.at) < 1e-9);
    assert.ok(k > 0, "the clip centre is a point of the spline");
    // the cable passes it along the clip's axis, going on towards the end
    const along = [0, 1, 2].map(j => m.knots[k + 1][j] - m.knots[k - 1][j]), l = Math.hypot(...along), ax = Math.hypot(...v.dir);
    assert.ok(Math.abs(along[0] * v.dir[0] + along[1] * v.dir[1] + along[2] * v.dir[2]) / (l * ax) > 0.9);
    assert.ok(m.knots[k + 1][0] > m.knots[k - 1][0]);
    assert.ok(Math.min(...m.pts.map(p => dist(p, v.at))) < 1e-3);
  }
  assert.ok(dist(m.pts[0], A.at) < 1e-9 && dist(m.pts[m.pts.length - 1], B.at) < 1e-9);
  assert.ok(m.length > dist(A.at, V1.at) + dist(V1.at, V2.at) + dist(V2.at, B.at));
  // a clip met from the other side is passed the other way round
  const back = cablePoints(B, A, [V2, V1]), kb = back.findIndex(p => dist(p, V1.at) < 1e-9);
  assert.ok(back[kb + 1][0] < back[kb - 1][0]);
});

test("the length of a quarter circle sampled as a spline is its arc within 0.1 mm; two points are a line", () => {
  const R = 100, pts: V3[] = [];
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * (Math.PI / 2); pts.push([R * Math.cos(a), R * Math.sin(a), 0]); }
  const m = cableMetrics(cableSketch("path", "Path1", pts));
  assert.ok(Math.abs(m.length - (Math.PI / 2) * R) < 0.1, String(m.length));
  // a natural spline straightens at its ends, so it bends a little more than the circle beside them
  assert.ok(m.minR > 70 && m.minR < R + 2, String(m.minR));
  const line = cableMetrics(cableSketch("path", "Path1", [[0, 0, 0], [30, 40, 0]]));
  assert.equal(line.length, 50);
  assert.equal(line.minR, Infinity);
});

test("AT-RT2-3: a bend tighter than the minimum is warned with its place; tighter than the cable itself is refused", () => {
  const f = feature(4), m = cableMetrics(cableSketch("path", "Path1", routePoints(f as RouteFeature)));
  assert.equal(cableMinBend(f), 24);
  assert.equal(tightBend(f, m), null, `min radius ${m.minR}`);
  const strict = { ...f, minBend: m.minR + 10 }, w = tightBend(strict, m)!;
  assert.ok(w && Math.abs(w.r - m.minR) < 1e-9 && w.min === m.minR + 10);
  assert.ok(Math.min(...m.pts.map(p => dist(p, w.at))) < 5, "the place is on the path");
  assert.equal(cableProblem(f, m), null);
  // two clips 6 mm apart facing opposite ways: the path folds on itself
  const fold = cableMetrics(cableSketch("path", "Path1", [[0, 0, 0], [20, 0, 0], [20, 3, 0], [0, 3, 0]]));
  assert.equal(cableProblem(feature(8), fold)?.code, "E-RTE-SELF");
  assert.equal(cableProblem({ size: { od: 0, wall: 0 } }, null)?.code, "E-RTE-SIZE");
});

test("cut lengths: a share of the path or a length at each end; cut list and CSV", () => {
  assert.equal(cutLength(1000), 1000);
  assert.equal(cutLength(1000, { mode: "pct", v: 5 }), 1050);
  assert.equal(cutLength(1000, { mode: "mm", v: 30 }), 1060);
  const f = { size: { od: 12, wall: 0 }, cables: [{ name: "Power", od: 4, qty: 3 }, { name: "Earth", od: 4 }], allow: { mode: "pct" as const, v: 10 } };
  const items = cableItems(f, 200);
  assert.deepEqual(items.map(i => [i.name, i.od, Math.round(i.length * 1e6) / 1e6, i.qty]), [["Power", 4, 220, 3], ["Earth", 4, 220, 1]]);
  const csv = cableCsv("Cable1", f, { length: 200, minR: 50, at: [0, 0, 0], pts: [], knots: [] });
  assert.match(csv, /^# Cable1\nItem,Cable,"Diameter, mm","Cut length, mm",Qty\n1,Power,4,220\.0,3\n2,Earth,4,220\.0,1\n/);
  assert.match(csv, /Allowance,,10 %/);
});

test("a cable part round-trips through the file check and lists in the BOM", () => {
  const f = feature(4, { allow: { mode: "mm", v: 25 } });
  const d = cablePart("Cable1", f, routePoints(f as RouteFeature));
  assert.doesNotThrow(() => validate(JSON.parse(JSON.stringify(d))));
  const r = routeOf(d)!;
  assert.equal(r.f.kind, "cable");
  const len = cableMetrics(r.sk).length, rows = routeBom([d, d]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, "cable");
  assert.ok(Math.abs(rows[0].length! - 2 * (len + 50)) < 1e-9);
  assert.match(rows[0].part, /^Signal, Ø 4, \d+ mm$/);
});

test("FR-RTE-021: a cable follows a clip that moved and marks one that is gone", () => {
  const f = feature(4, { via: [{ ...V1, comp: "c1", ref: "@o:Z" }, { ...V2, comp: "c2", ref: "@o:Z" }] });
  const d = cablePart("Cable1", f, routePoints(f as RouteFeature));
  assert.equal(syncRoute(d, e => ({ at: e.at, dir: e.dir })), null);
  const to: V3 = [100, 40, 80];
  const moved = syncRoute(d, e => (e.comp === "c1" ? { at: to, dir: [1, 0, 0] } : e.comp === "c2" ? "lost" : null))!;
  const r = routeOf(moved.doc)!;
  assert.deepEqual(r.f.via![0].at, to);
  assert.equal(r.f.via![1].lost, true);
  assert.ok(cableMetrics(r.sk).knots.some(p => dist(p, to) < 1e-9));
  assert.ok(cableMetrics(r.sk).knots.some(p => dist(p, V2.at) < 1e-9), "a lost clip keeps its place");
});

test("clips: the opening clears the bundle, the seat is one face, the placement puts the opening over the seat", () => {
  const s = clipSize(12);
  assert.deepEqual(s, { d: 12.6, r: 6.3 + 3.2, w: 12.6 });
  assert.deepEqual(clipOf(clipPart(s)), s);
  assert.equal(clipSize(2).w, 6);
  const seat = { seat: [10, 20, 5] as V3, n: [0, 0, 1] as V3, dir: seatDir([0, 0, 1], [3, 1, 7]) };
  assert.ok(Math.abs(seat.dir[2]) < 1e-12 && Math.abs(Math.hypot(...seat.dir) - 1) < 1e-12);
  const c = clipCentre(seat, s), tf = clipTf(seat, s);
  assert.deepEqual(c, [10, 20, 5 + s.r]);
  // the part's seat point (0, −r, 0) lands on the picked point, its Z along the cable
  const at = (p: V3): V3 => [0, 1, 2].map(i => tf[i * 4] * p[0] + tf[i * 4 + 1] * p[1] + tf[i * 4 + 2] * p[2] + tf[i * 4 + 3]) as V3;
  assert.ok(dist(at([0, -s.r, 0]), seat.seat) < 1e-12);
  assert.ok(dist(at([0, 0, 1]), [c[0] + seat.dir[0], c[1] + seat.dir[1], c[2]]) < 1e-12);
  const q = seatDir([0, 0, 1], [1, 0, 0], true);
  assert.ok(Math.abs(q[0]) < 1e-12 && Math.abs(Math.abs(q[1]) - 1) < 1e-12);
});

test("AT-RT2-1 (kernel): the swept cable is one body along a path whose kernel length is the reported one within 0.1 mm", async () => {
  const oc = await occ(), m = new Modeller(oc);
  const f = feature(4), d = cablePart("Cable1", f, routePoints(f as RouteFeature));
  const r = m.evaluate(d);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const p = m.props(r.body!), len = cableMetrics(routeOf(d)!.sk).length;
  assert.equal(p.bodies, 1);
  const g = new oc.GProp_GProps_1();
  oc.BRepGProp.LinearProperties((m as any).curves.get("path").wire, g, false, false);
  assert.ok(Math.abs(g.Mass() - len) < 0.1, `${g.Mass()} ≠ ${len}`);
  // the body is the section along that path (the sweep's surfaces are approximated: within 2 %)
  assert.ok(Math.abs(p.volume / (Math.PI * 4) - len) < len * 0.02, String(p.volume));
  const names = r.body!.names;
  assert.deepEqual([...names].sort(), ["route:s1:end", "route:s1:side:outer", "route:s1:start"]);
});

test("kernel: the clip part is a block with its opening; a folded cable path fails with E-RTE-SELF", async () => {
  const m = new Modeller(await occ());
  const s = clipSize(12), c = m.evaluate(clipPart(s));
  assert.deepEqual(c.statuses.filter(x => !x.ok), []);
  const want = ((2 * s.r) ** 2 - (Math.PI / 4) * s.d ** 2) * s.w;
  assert.ok(Math.abs(m.props(c.body!).volume - want) < want * 1e-6);
  const f = { size: { od: 8, wall: 0 }, ends: [{ at: [0, 0, 0] as V3, dir: [0, 0, 0] as V3 }, { at: [0, 3, 0] as V3, dir: [0, 0, 0] as V3 }] as [RouteEnd, RouteEnd] };
  const bad = m.evaluate(cablePart("Cable2", f, [[0, 0, 0], [20, 0, 0], [20, 3, 0], [0, 3, 0]]));
  assert.match(JSON.stringify(bad.statuses.find(x => x.id === "route")), /E-RTE-SELF/);
});
