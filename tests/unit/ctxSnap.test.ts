// Sketch snaps on model edges (hole centre snaps in context): each snap point of a projected edge knows the model
// point behind it, and an edge without a polyline is drawn from its line, circle or arc.
import { test } from "node:test";
import assert from "node:assert/strict";
import { edgeLine, extPoints, followExt, projectEdge, type ModelEdge } from "../../src/sketch/external";
import type { Frame, PartDoc, SketchFeature, V3 } from "../../src/model/types";
import { Modeller } from "../../src/kernel/model";
import { occ } from "./occ";

const XY: Frame = { o: [0, 0, 3], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] };
const close = (a: ArrayLike<number> | undefined, b: number[]) => { assert.ok(a, "a point"); b.forEach((v, i) => assert.ok(Math.abs(a![i] - v) < 1e-9, `${Array.from(a!)} vs ${b}`)); };
const circle = (c: V3, r: number): ModelEdge => ({ type: "circle", closed: true, center: c, axis: [0, 0, 1], radius: r, start: [c[0] + r, c[1], c[2]], end: [c[0] + r, c[1], c[2]], mid: [c[0] - r, c[1], c[2]] });

test("a hole behind the sketch plane: the centre lands on the plane and keeps the model point 14 mm behind", () => {
  const ed = circle([35, -35, -11], 2), pts = extPoints(ed, projectEdge(ed, XY)!, XY);
  assert.deepEqual(pts.map(p => p.at), ["c"]);
  close(pts[0].p, [35, -35]);
  close(pts[0].w, [35, -35, -11]);
});

test("lines and arcs: ends, middle and centre each with their own model point, whichever way the arc runs", () => {
  const line: ModelEdge = { type: "line", closed: false, start: [0, 0, 0], end: [10, 0, 6], mid: [5, 0, 3] };
  const l = extPoints(line, projectEdge(line, XY)!, XY);
  assert.deepEqual(l.map(p => p.at), ["a", "b", "mid"]);
  close(l[1].w, [10, 0, 6]); close(l[2].p, [5, 0]); close(l[2].w, [5, 0, 3]);
  // half circle through (0, -5): clockwise from start to end seen from +Z
  const arc: ModelEdge = { type: "arc", closed: false, center: [0, 0, 1], axis: [0, 0, 1], radius: 5, start: [5, 0, 1], end: [-5, 0, 1], mid: [0, -5, 1] };
  const a = extPoints(arc, projectEdge(arc, XY)!, XY);
  for (const p of a) close(p.w, [...p.p, 1]);
  assert.deepEqual(a.map(p => p.at), ["a", "b", "mid", "c"]);
});

test("an edge drawn from its geometry stays on the curve and goes the way its middle lies", () => {
  const c = edgeLine(circle([1, 2, 3], 4));
  for (let k = 0; k < c.length; k += 3) assert.ok(Math.abs(Math.hypot(c[k] - 1, c[k + 1] - 2) - 4) < 1e-9 && c[k + 2] === 3);
  const arc: ModelEdge = { type: "arc", closed: false, center: [0, 0, 0], axis: [0, 0, 1], radius: 5, start: [5, 0, 0], end: [0, 5, 0], mid: [-5 * Math.SQRT1_2, -5 * Math.SQRT1_2, 0] };
  const p = edgeLine(arc), n = p.length / 3, m = 3 * Math.floor(n / 2);
  close(Array.from(p).slice(-3), [0, 5, 0]);
  close(Array.from(p).slice(m, m + 3), arc.mid);
});

test("a hole tilted to the sketch plane: its centre is a point of its own, and an arc's ends too", () => {
  const a = Math.PI / 6, ax: V3 = [0, Math.sin(a), Math.cos(a)], c: V3 = [20, 7, -4];
  const ring = (r: number): ModelEdge => { const v: V3 = [0, Math.cos(a), -Math.sin(a)], at = (t: number): V3 => [c[0] + r * Math.cos(t), c[1] + r * v[1] * Math.sin(t), c[2] + r * v[2] * Math.sin(t)]; const e: ModelEdge = { type: "circle", closed: true, center: c, axis: ax, radius: r, start: at(0), end: at(0), mid: at(Math.PI) }; return { ...e, pts: Array.from(edgeLine(e)) }; };
  const ed = ring(3), g = projectEdge(ed, XY);
  assert.equal(g?.t, "spline");
  const [p, ...rest] = extPoints(ed, g, XY);
  assert.equal(rest.length, 0);
  assert.deepEqual([p.at, p.pt], ["c", "c"]);
  close(p.p, [20, 7]); close(p.w, c);
  // The held point goes to the centre when the hole moves, and stays put (dangling) when the edge has no centre.
  const sk = { ents: [{ id: "p", t: "point", x: 0, y: 0 }], rels: [], dims: [] } as unknown as SketchFeature;
  assert.ok(followExt(sk, sk.ents[0], { pt: "c" }, ed, XY));
  close([(sk.ents[0] as { x: number }).x, (sk.ents[0] as { y: number }).y], [20, 7]);
  assert.equal(followExt(sk, sk.ents[0], { pt: "c" }, { type: "line", closed: false, start: [0, 0, 0], end: [1, 0, 0], mid: [0.5, 0, 0] }, XY), false);
  // A straight edge square to the plane gives its end.
  const post: ModelEdge = { type: "line", closed: false, start: [4, 5, 0], end: [4, 5, 9], mid: [4, 5, 4.5] };
  close(extPoints(post, projectEdge(post, XY), XY)[0].p, [4, 5]);
});

test("the point held on a tilted boss's rim centre follows a change of the tilt (kernel)", async () => {
  const doc = (deg: number): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features: [
    { id: "p1", type: "plane", name: "Plane1", base: { std: "XY" }, mode: "angle", about: { std: "Y" }, angle: { v: deg * Math.PI / 180 } },
    { id: "s1", type: "sketch", name: "Sketch1", plane: { plane: "p1" }, rels: [], dims: [], ents: [{ id: "q", t: "point", x: 20, y: 5 }, { id: "c", t: "circle", c: "q", r: 3 }] },
    { id: "e1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 10 } },
    { id: "s2", type: "sketch", name: "Sketch2", plane: { std: "XY" }, dims: [], ents: [{ id: "h", t: "point", x: 0, y: 0, cons: true, ref: true }, { id: "k", t: "point", x: 0, y: 0 }],
      rels: [{ id: "r1", t: "fix", e: ["h"], ext: { faces: ["e1:end", "e1:side:c"], pt: "c" } }, { id: "r2", t: "coincident", e: ["k", "h"] }] },
  ] } as unknown as PartDoc);
  const m = new Modeller(await occ());
  for (const deg of [30, 45]) {
    const r = m.evaluate(doc(deg)), f = r.frames.s1, sk = r.sketches?.s2 as SketchFeature;
    assert.ok(r.statuses.every(s => s.ok) && sk, JSON.stringify(r.statuses));
    const want = [0, 1].map(i => f.o[i] + f.x[i] * 20 + f.y[i] * 5 + f.n[i] * 10);
    const k = sk.ents.find(e => e.id === "k") as { x: number; y: number };
    assert.ok(Math.hypot(k.x - want[0], k.y - want[1]) < 1e-6, `${deg}°: ${k.x}, ${k.y} vs ${want}`);
    assert.ok(!sk.rels.some(x => x.dangling));
    assert.ok(!r.refs?.length || r.refs.every(x => !("faces" in x.to) || (x.to as { pt?: string }).pt === "c"), "the re-found reference keeps its point");
  }
});
