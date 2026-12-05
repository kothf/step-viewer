// Sketch pattern copies (FR-SK-038): each instance of a linear or circular sketch pattern is tied to its seed by a
// Pattern copy relation, as other CAD apps keep their sketch patterns: the copies add no freedom and follow the seed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solve, ORIGIN } from "../../src/sketch/solver";
import { sk, pt, ln, dim, pts } from "./shapeLib";
import type { SkEnt, SkRel, V2 } from "../../src/model/types";

const circle = (id: string, c: string, r: number): SkEnt => ({ id, t: "circle", c, r });
const rot = (q: V2, a: number): V2 => [q[0] * Math.cos(a) - q[1] * Math.sin(a), q[0] * Math.sin(a) + q[1] * Math.cos(a)];
let n = 0;
const pat = (pairs: string[], extra: Partial<SkRel>, centre?: string): SkRel => ({ id: `pr${n++}`, t: "pattern", e: centre ? [...pairs, centre] : pairs, ...extra });
const eq = (a: string, b: string): SkRel => ({ id: `pe${n++}`, t: "equal", e: [a, b] });
const near = (a: V2, b: V2, tol = 1e-6) => assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < tol, `${a} ≈ ${b}`);

/** A bolt circle as applyPattern makes it: seed hole at (0, 24), copies turned 120° and 240° about the origin. */
function boltCircle() {
  const c1 = rot([0, 24], 2 * Math.PI / 3), c2 = rot([0, 24], 4 * Math.PI / 3);
  return sk(
    [pt("p0", 0, 24), circle("h0", "p0", 2.5), pt("p1", ...c1), circle("h1", "p1", 2.5), pt("p2", ...c2), circle("h2", "p2", 2.5)],
    [pat(["p1", "p0"], { ang: 2 * Math.PI / 3 }, ORIGIN), eq("h0", "h1"), pat(["p2", "p0"], { ang: 4 * Math.PI / 3 }, ORIGIN), eq("h0", "h2")],
  );
}

test("circular pattern copies add no freedom: only the seed's three remain", () => {
  const s = boltCircle();
  const r = solve(s);
  assert.equal(r.status, "ok");
  assert.equal(r.dof, 3);
  s.dims.push(dim("diameter", 5, "h0"), dim("distance", 24, ORIGIN, "p0"));
  s.rels.push({ id: "v", t: "vertical", e: [ORIGIN, "p0"] });
  const r2 = solve(s);
  assert.equal(r2.status, "ok");
  assert.equal(r2.dof, 0, "a diameter and the seed's place define the whole bolt circle");
});

test("changing the seed moves and resizes every copy", () => {
  const s = boltCircle();
  s.dims.push(dim("diameter", 5, "h0"), dim("distance", 24, ORIGIN, "p0"));
  s.rels.push({ id: "v", t: "vertical", e: [ORIGIN, "p0"] });
  solve(s);
  s.dims[0].val.v = 7; s.dims[1].val.v = 30;
  assert.equal(solve(s).status, "ok");
  const p = pts(s);
  near(p.get("p0")!, [0, 30]);
  near(p.get("p1")!, rot([0, 30], 2 * Math.PI / 3));
  near(p.get("p2")!, rot([0, 30], 4 * Math.PI / 3));
  for (const id of ["h0", "h1", "h2"]) assert.ok(Math.abs((s.ents.find(e => e.id === id) as { r: number }).r - 3.5) < 1e-6);
});

test("a circular pattern about a picked centre point follows that point", () => {
  const s = boltCircle();
  s.ents.push(pt("c", 0, 0));
  for (const r of s.rels) if (r.t === "pattern") r.e[r.e.length - 1] = "c";
  solve(s);
  s.dims.push(dim("hdistance", 10, ORIGIN, "c"));
  s.dims.push(dim("vdistance", 0, ORIGIN, "c"));
  assert.equal(solve(s).status, "ok");
  const p = pts(s), c = p.get("c")!, q0 = p.get("p0")!, q1 = p.get("p1")!;
  near(c, [10, 0]);
  near(q1, [c[0] + rot([q0[0] - c[0], q0[1] - c[1]], 2 * Math.PI / 3)[0], c[1] + rot([q0[0] - c[0], q0[1] - c[1]], 2 * Math.PI / 3)[1]]);
});

test("linear pattern copies of a line keep the spacing and follow the seed", () => {
  const s = sk(
    [pt("a", 0, 0), pt("b", 0, 10), ln("l", "a", "b"), pt("a1", 15, 0), pt("b1", 15, 10), ln("l1", "a1", "b1"), pt("a2", 30, 0), pt("b2", 30, 10), ln("l2", "a2", "b2")],
    [pat(["a1", "a", "b1", "b"], { move: [15, 0] }), pat(["a2", "a", "b2", "b"], { move: [30, 0] })],
  );
  assert.equal(solve(s).dof, 4, "only the seed line's four");
  s.rels.push({ id: "c", t: "coincident", e: ["a", ORIGIN] }, { id: "v", t: "vertical", e: ["l"] });
  s.dims.push(dim("distance", 10, "l"));
  solve(s);
  s.dims[0].val.v = 25;
  const r = solve(s);
  assert.equal(r.status, "ok");
  assert.equal(r.dof, 0);
  const p = pts(s);
  near(p.get("b2")!, [30, 25]);
  near(p.get("a1")!, [15, 0]);
});

test("a dragged copy moves the seed with it", () => {
  const s = boltCircle();
  solve(s);
  const to = rot([0, 40], 2 * Math.PI / 3);
  assert.equal(solve(s, { point: "p1", to }).status, "ok");
  near(pts(s).get("p0")!, [0, 40], 1e-4);
});
