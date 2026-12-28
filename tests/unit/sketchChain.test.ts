// Select chain (FR-SK-045): which curves count as joined end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chainThrough } from "../../src/sketch/chain";
import type { SkEnt } from "../../src/model/types";

const P = (id: string, x: number, y: number) => ({ id, t: "point", x, y }) as SkEnt;
const L = (id: string, a: string, b: string, more = {}) => ({ id, t: "line", a, b, ...more }) as SkEnt;
const sorted = (a: string[]) => [...a].sort();

test("a closed outline of shared points: every side, from any side", () => {
  const ents = [P("a", 0, 0), P("b", 10, 0), P("c", 10, 5), P("d", 0, 5), L("ab", "a", "b"), L("bc", "b", "c"), L("dc", "d", "c"), L("da", "d", "a")];
  for (const id of ["ab", "bc", "dc", "da"]) assert.deepEqual(sorted(chainThrough({ ents, rels: [] }, id)), ["ab", "bc", "da", "dc"]);
});

test("line, spline, elliptical arc and arc joined by relation, by place and by a shared point, in order", () => {
  const ents = [
    P("a", 0, 0), P("b", 10, 0), L("l", "a", "b"),
    // the spline starts on b's place through a Coincident relation (the solver leaves a hair between them)
    P("s0", 10.001, 0), P("s1", 15, 4), P("s2", 20, 0), { id: "s", t: "spline", pts: ["s0", "s1", "s2"] } as SkEnt,
    // the elliptical arc starts where the spline ends, with no relation at all
    P("ec", 25, 0), P("ea", 30, 0), P("eb", 25, 3), P("p0", 20, 0), P("p1", 30, 0),
    { id: "e", t: "ellipse", c: "ec", a: "ea", b: "eb", p0: "p0", p1: "p1" } as SkEnt,
    P("rc", 35, 0), P("r1", 40, 0), { id: "r", t: "arc", c: "rc", a: "p1", b: "r1" } as SkEnt,
    // apart from the rest
    P("x", 40.01, 0), P("y", 50, 0), L("far", "x", "y"),
  ];
  const rels = [{ t: "coincident", e: ["b", "s0"] }];
  assert.deepEqual(chainThrough({ ents, rels }, "s"), ["l", "s", "e", "r"]);
  assert.deepEqual(chainThrough({ ents, rels }, "r"), ["l", "s", "e", "r"]);
  assert.deepEqual(chainThrough({ ents, rels: [] }, "s"), ["s", "e", "r"]);
});

test("stops where three curves meet, and keeps construction apart", () => {
  const ents = [P("a", 0, 0), P("b", 10, 0), P("c", 20, 0), P("d", 10, 10), P("e", 30, 0),
    L("1", "a", "b"), L("2", "b", "c"), L("3", "b", "d"), L("4", "c", "e"),
    L("k1", "c", "d", { cons: true }), L("k2", "a", "d", { cons: true })];
  assert.deepEqual(chainThrough({ ents, rels: [] }, "1"), ["1"]);
  assert.deepEqual(chainThrough({ ents, rels: [] }, "4"), ["2", "4"]);
  assert.deepEqual(sorted(chainThrough({ ents, rels: [] }, "k1")), ["k1", "k2"]);
});

test("nothing to chain: circles, closed splines, points, hidden model copies, block curves", () => {
  const ents = [P("a", 0, 0), P("b", 10, 0), P("c", 5, 5), { id: "o", t: "circle", c: "a", r: 3 } as SkEnt,
    { id: "s", t: "spline", pts: ["a", "b", "c"], closed: true } as SkEnt, L("ref", "a", "b", { cons: true, ref: true }), L("bi1~l", "b", "c")];
  for (const id of ["o", "s", "a", "ref", "bi1~l", "gone"]) assert.deepEqual(chainThrough({ ents, rels: [] }, id), []);
});

test("two arcs making a circle: both, once", () => {
  const ents = [P("c", 0, 0), P("a", 5, 0), P("b", -5, 0), { id: "u", t: "arc", c: "c", a: "a", b: "b" } as SkEnt, { id: "d", t: "arc", c: "c", a: "b", b: "a" } as SkEnt];
  assert.deepEqual(sorted(chainThrough({ ents, rels: [] }, "u")), ["d", "u"]);
});
