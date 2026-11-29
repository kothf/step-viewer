// Thin features from open sketches (FR-FT-015): a wall from a line chain, up to a face, a thin revolve.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
const rect = (id: string, x0: number, y0: number, x1: number, y1: number, plane: SketchFeature["plane"] = { std: "XY" }): SketchFeature => ({
  id, type: "sketch", name: id, plane, rels: [], dims: [],
  ents: [P(`${id}a`, x0, y0), P(`${id}b`, x1, y0), P(`${id}c`, x1, y1), P(`${id}d`, x0, y1),
    { id: `${id}1`, t: "line", a: `${id}a`, b: `${id}b` }, { id: `${id}2`, t: "line", a: `${id}b`, b: `${id}c` },
    { id: `${id}3`, t: "line", a: `${id}c`, b: `${id}d` }, { id: `${id}4`, t: "line", a: `${id}d`, b: `${id}a` }],
});
/** An open chain through the points. */
const chain = (id: string, pts: [number, number][], plane: SketchFeature["plane"] = { std: "XY" }, extra: SkEnt[] = []): SketchFeature => ({
  id, type: "sketch", name: id, plane, rels: [], dims: [],
  ents: [...pts.map(([x, y], i) => P(`${id}p${i}`, x, y)), ...pts.slice(1).map((_, i) => ({ id: `${id}l${i}`, t: "line", a: `${id}p${i}`, b: `${id}p${i + 1}` }) as SkEnt), ...extra],
});
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
function run(m: Modeller, d: PartDoc) {
  const r = m.evaluate(d);
  const bad = r.statuses.filter(s => !s.ok);
  assert.equal(bad.length, 0, JSON.stringify(bad));
  return m.props(r.body!);
}
const close = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≈ ${b}`);

test("thin extrude of an open line and of an L: walls, on either side or centred", async () => {
  const m = new Modeller(await occ());
  const line = chain("s1", [[0, 0], [30, 0]]);
  for (const mode of ["inside", "outside", "mid"] as const) {
    const ex: Feature = { id: "f1", type: "extrude", name: "E", sketch: "s1", op: "boss", end: "blind", depth: { v: 10 }, thin: { t: { v: 2 }, mode } };
    const p = run(m, doc([line, ex]));
    close(p.volume, 600);
    const ys = mode === "mid" ? [-1, 1] : mode === "inside" ? [0, 2] : [-2, 0];
    close(p.box![0][1], ys[0], 1e-4); close(p.box![1][1], ys[1], 1e-4);
  }
  const ell = chain("s2", [[0, 0], [30, 0], [30, 20]]);
  const ex2: Feature = { id: "f2", type: "extrude", name: "E", sketch: "s2", op: "boss", end: "blind", depth: { v: 10 }, thin: { t: { v: 2 }, mode: "mid" } };
  // Centre line 30 + 20, mitred corner: (30 + 20) × 2 × 10.
  close(run(m, doc([ell, ex2])).volume, 1000);
});

test("a thin wall next to a body, and up to a face", async () => {
  const m = new Modeller(await occ());
  const block = rect("b", -50, -30, 50, 30);
  const ex: Feature = { id: "f1", type: "extrude", name: "E1", sketch: "b", op: "boss", end: "blind", depth: { v: 20 } };
  const wall = chain("s1", [[60, 0], [90, 0]]);
  const w: Feature = { id: "f2", type: "extrude", name: "E2", sketch: "s1", op: "boss", end: "blind", depth: { v: 10 }, thin: { t: { v: 2 }, mode: "inside" } };
  close(run(m, doc([block, ex, wall, w])).volume, 120000 + 600);
  // A wall on a plane above the block, down to its top face.
  const pl: Feature = { id: "p", type: "plane", name: "Plane1", base: { std: "XY" }, mode: "offset", offset: { v: 40 } };
  const up = chain("s3", [[-20, 0], [20, 0]], { plane: "p" });
  const r = m.evaluate(doc([block, ex]));
  const top = r.faceNames ? undefined : undefined;
  void top;
  const ref = { face: { name: "f1:end", hint: [0, 0, 20] as [number, number, number] } };
  const w2: Feature = { id: "f3", type: "extrude", name: "E3", sketch: "s3", op: "boss", end: "upto", upTo: ref, depth: { v: 10 }, flip: true, thin: { t: { v: 2 }, mode: "mid" } } as Feature;
  close(run(m, doc([block, ex, pl, up, w2])).volume, 120000 + 40 * 2 * 20);
});

test("thin revolve of an open line about a centerline: a tube", async () => {
  const m = new Modeller(await occ());
  const sk = chain("s1", [[40, 0], [40, 30]], { std: "XZ" }, [P("c0", 0, -10), P("c1", 0, 50), { id: "ax", t: "line", a: "c0", b: "c1", cons: true }]);
  const rv: Feature = { id: "f1", type: "revolve", name: "R", sketch: "s1", op: "boss", axis: "ax", angle: { v: Math.PI * 2 }, thin: { t: { v: 2 }, mode: "mid" } } as Feature;
  close(run(m, doc([sk, rv])).volume, Math.PI * (41 * 41 - 39 * 39) * 30);
});
