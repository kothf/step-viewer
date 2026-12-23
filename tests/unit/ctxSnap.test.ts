// Sketch snaps on model edges (hole centre snaps in context): each snap point of a projected edge knows the model
// point behind it, and an edge without a polyline is drawn from its line, circle or arc.
import { test } from "node:test";
import assert from "node:assert/strict";
import { edgeLine, extPoints, projectEdge, type ModelEdge } from "../../src/sketch/external";
import type { Frame, V3 } from "../../src/model/types";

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
