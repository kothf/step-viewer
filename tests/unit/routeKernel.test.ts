/** Routes in the kernel (FRS-mechanisms RT1): volume, bodies, speed, round trip. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { routeMetrics, routeOf, routePart } from "../../src/route/route";
import { validate } from "../../src/model/file";
import type { PartDoc, RouteFeature, V3 } from "../../src/model/types";
import { occ } from "./occ";

const L: V3[] = [[0, 0, 0], [400, 0, 0], [400, 300, 0]];
const part = (bend: RouteFeature["bend"], pts = L, size: RouteFeature["size"] = { od: 33.7, wall: 3.2, dn: "DN25" }): PartDoc =>
  routePart("Route A", { kind: "pipe", size, bend, ends: [{ at: pts[0], dir: [1, 0, 0] }, { at: pts[pts.length - 1], dir: [0, 1, 0] }] }, pts);
const area = (od: number, wall: number) => (Math.PI / 4) * (od * od - (od - 2 * wall) ** 2);

test("AT-RT1-2: a bent route's volume is section area × centreline length", async () => {
  const m = new Modeller(await occ());
  const d = part({ mode: "bent", factor: 3 });
  const r = m.evaluate(d);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const len = routeMetrics(routeOf(d)!.sk).length;
  const v = m.props(r.body!).volume, want = area(33.7, 3.2) * len;
  assert.ok(Math.abs(v - want) <= want * 1e-4, `${v} ≠ ${want}`);
  assert.equal(m.props(r.body!).bodies, 1);
  const names = r.body!.names;
  assert.ok(names.includes("route:s1:start") && names.includes("route:s3:end"), names.join(" "));
  assert.ok(names.includes("route:s2:side:outer") && names.includes("route:s2:side:inner"));
});

test("AT-RT1-3 (kernel): with elbows each straight and each elbow is a body", async () => {
  const m = new Modeller(await occ());
  const d = part({ mode: "elbow" });
  const r = m.evaluate(d);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.equal(m.props(r.body!).bodies, 3);
  const want = area(33.7, 3.2) * (362 + 262 + (Math.PI / 2) * 38);
  assert.ok(Math.abs(m.props(r.body!).volume - want) <= want * 1e-4);
});

test("AT-RT1-5 (kernel): a radius below the minimum fails the feature with E-RTE-RADIUS", async () => {
  const m = new Modeller(await occ());
  const d = part({ mode: "bent", r: 20 });
  const st = m.evaluate(d).statuses.find(s => s.id === "route")!;
  assert.equal(st.ok, false);
  assert.match(JSON.stringify(st), /E-RTE-RADIUS/);
});

test("AT-RT1-6 and speed: 20 segments in 3D rebuild in under 2 s and survive a save", async () => {
  const m = new Modeller(await occ());
  const pts: V3[] = [[0, 0, 0]];
  const step: V3[] = [[300, 0, 0], [0, 250, 0], [0, 0, 220]];
  for (let i = 0; i < 20; i++) { const p = pts[pts.length - 1], s = step[i % 3]; pts.push([p[0] + s[0], p[1] + s[1], p[2] + s[2]]); }
  const d = part({ mode: "bent", factor: 3 }, pts);
  m.evaluate(part({ mode: "elbow" }));
  const t = performance.now();
  const r = m.evaluate(d);
  const ms = performance.now() - t;
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.ok(ms < 2000, `${ms} ms`);
  const len = routeMetrics(routeOf(d)!.sk).length, want = area(33.7, 3.2) * len;
  const v = m.props(r.body!).volume;
  assert.ok(Math.abs(v - want) <= want * 1e-4, `${v} ≠ ${want}`);
  const again = validate(JSON.parse(JSON.stringify(d))) as PartDoc;
  assert.deepEqual(routeOf(again), routeOf(d));
  const m2 = new Modeller(await occ());
  assert.ok(Math.abs(m2.props(m2.evaluate(again).body!).volume - v) <= v * 1e-9);
});
