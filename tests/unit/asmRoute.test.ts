/** Routes in an assembly (FRS-mechanisms RT1): the panel's draft, following components, BOM rows. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { draftFeature, draftPath, draftProblem, layPath, routeBom, runMass, syncRoute, type RouteDraft } from "../../src/route/asmRoute";
import { routeMetrics, routeOf, routePart } from "../../src/route/route";
import type { RouteEnd, V3 } from "../../src/model/types";

const close = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const end = (at: V3, dir: V3, comp = "", ref = ""): RouteEnd => ({ at, dir, ...(comp ? { comp, ref, local: { at, dir } } : {}) }) as RouteEnd;
const A = end([0, 0, 0], [0, 0, 1], "c1", "f1"), B = end([200, 0, 0], [0, 0, 1], "c2", "f2");
const draft = (over: Partial<RouteDraft> = {}): RouteDraft => ({ kind: "tube", dn: "15 × 1", od: 15, wall: 1, mode: "bent", r: null, ends: [A, B], focus: 1, ...over });
const tube = () => {
  const d = draft(), p = draftPath(d)!;
  return routePart("Tube1", { ...draftFeature(d), ends: [A, B] }, p.pts);
};

test("draft: a tube between two holes facing up goes up, across and down with two 90° bends", () => {
  const p = draftPath(draft())!;
  assert.equal(p.m.error, undefined);
  assert.deepEqual(p.pts, [[0, 0, 0], [0, 0, 45], [200, 0, 45], [200, 0, 0]]);          // stub = bend radius 30 + one diameter
  assert.equal(p.m.bends.length, 2);
  close(p.m.length, 2 * 15 + 140 + 2 * (Math.PI / 2) * 30);
  assert.equal(draftProblem(draft(), p), null);
  assert.equal(draftPath(draft({ ends: [A, null] })), null);
});

test("draft: a radius under the minimum and bends that do not fit are named", () => {
  const small = draft({ r: 5 });
  assert.match(draftProblem(small, draftPath(small))!.text, /below the minimum/);
  const near = draft({ ends: [A, end([40, 0, 0], [0, 0, 1])] });
  assert.equal(draftProblem(near, draftPath(near))!.code, "E-RTE-PATH");
});

test("draft: an edited route keeps its path, and lays it again when the new radius does not fit it", () => {
  const keep = routeOf(tube())!.sk;
  const same = draftPath(draft({ edit: "c", keep, r: 40 }))!;
  assert.equal(same.relaid, undefined);
  assert.deepEqual(same.pts[1], [0, 0, 45]);
  const wide = draftPath(draft({ edit: "c", keep, r: 50 }))!;
  assert.equal(wide.relaid, true);
  assert.equal(wide.m.error, undefined);
  assert.deepEqual(wide.pts[1], [0, 0, 65]);
});

test("a vertex end leaves along the axis that leads most towards the other end", () => {
  const p = layPath(draftFeature(draft()), end([0, 0, 0], [0, 0, 0]), end([300, 40, 0], [0, 0, 1]));
  assert.ok(p[1][0] > 0 && p[1][1] === 0 && p[1][2] === 0, JSON.stringify(p));
});

test("AT-RT1-4: a component moved 50 mm takes the route's end along; the bends stay", () => {
  const pd = tube();
  const moved = syncRoute(pd, e => (e.comp === "c2" ? { at: [250, 0, 0], dir: [0, 0, 1] } : { at: e.at, dir: e.dir }))!;
  assert.equal(moved.relaid, false);
  const r = routeOf(moved.doc)!, m = routeMetrics(r.sk);
  assert.deepEqual(r.f.ends[1].at, [250, 0, 0]);
  assert.equal(m.error, undefined);
  assert.equal(m.bends.length, 2);
  close(m.pts[2][0], 250, 1e-6);
  close(m.pts[2][2], 45, 1e-6);
  close(m.length, 2 * 15 + 190 + Math.PI * 30, 1e-6);
  // moved up past the corner, the path cannot follow and is laid again
  const up = syncRoute(pd, e => (e.comp === "c2" ? { at: [200, 0, 50], dir: [0, 0, 1] } : { at: e.at, dir: e.dir }))!;
  assert.equal(up.relaid, true);
  assert.equal(routeMetrics(routeOf(up.doc)!.sk).error, undefined);
  assert.equal(syncRoute(moved.doc, e => ({ at: e.at, dir: e.dir })), null);          // nothing moved: no change
});

test("FR-RTE-007: a turned end lays the path again; a lost reference keeps the end and marks it", () => {
  const pd = tube();
  const turned = syncRoute(pd, e => (e.comp === "c2" ? { at: [200, 0, 0], dir: [1, 0, 0] } : { at: e.at, dir: e.dir }))!;
  assert.equal(turned.relaid, true);
  assert.equal(routeMetrics(routeOf(turned.doc)!.sk).error, undefined);
  const lost = syncRoute(pd, e => (e.comp === "c2" ? "lost" : null))!;
  const f = routeOf(lost.doc)!.f;
  assert.equal(f.ends[1].lost, true);
  assert.deepEqual(f.ends[1].at, [200, 0, 0]);
  assert.equal(syncRoute(lost.doc, e => (e.comp === "c2" ? "lost" : null)), null);
});

test("AT-RT1-3: BOM rows: pipe by size with its total length, elbows by angle with their count", () => {
  const steel = { name: "Steel (carbon)", density: 7.85 };
  const pipe = (b: RouteEnd) => {
    const d = draft({ kind: "pipe", dn: "DN15", od: 21.3, wall: 2.6, mode: "elbow", ends: [A, b] }), p = draftPath(d)!;
    const pd = routePart("Pipe1", { ...draftFeature(d), ends: [A, b] }, p.pts);
    pd.material = steel as never;
    return pd;
  };
  const rows = routeBom([pipe(B), pipe(end([300, 0, 0], [0, 0, 1])), tube()]);
  assert.equal(rows.length, 3);
  const [p, e, t] = rows;
  assert.equal(p.kind, "pipe");
  assert.match(p.part, /^Pipe 21\.3 × 2\.6, \d+ mm$/);
  assert.equal(p.qty, 1);
  assert.equal(e.part, "Elbow 21.3 × 2.6, 90°");
  assert.equal(e.qty, 4);
  close(p.mass!, runMass(21.3, 2.6, p.length!, 7.85), 1e-9);
  assert.ok(e.mass! > 0);
  assert.match(t.part, /^Tube 15 × 1, \d+ mm$/);
  assert.equal(t.mass, null);                                                            // no material: no mass
});
