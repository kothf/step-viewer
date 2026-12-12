// Conic and curvature continuous fillets, face fillet hold line (FR-FT-030 P2, FR-FT-032 P2).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";

const rect = (id: string, cx: number, cy: number, w: number, h: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  const ents: SkEnt[] = [
    P("1", cx - w / 2, cy - h / 2), P("2", cx + w / 2, cy - h / 2), P("3", cx + w / 2, cy + h / 2), P("4", cx - w / 2, cy + h / 2),
    { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
    { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` },
  ];
  return { id, type: "sketch", name: id, plane: { std: "XY" }, ents, rels: [], dims: [] };
};
const doc = (features: Feature[]): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const close = (a: number, b: number, rel = 1e-6) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel + 1e-9, `${a} ≠ ${b}`);

// Box 40 × 20 × 10; the front top edge runs 40 mm along X.
const box: Feature[] = [rect("s", 0, 0, 40, 20), { id: "x", type: "extrude", name: "E", sketch: "s", op: "boss", end: "blind", depth: { v: 10 } }];
const front = { faces: ["x:end", "x:side:sl1"] as [string, string] };
const fillet = (extra: object): Feature => ({ id: "f", type: "fillet", name: "F", radius: { v: 5 }, edges: [front], ...extra } as Feature);

function vol(m: Modeller, fs: Feature[]) {
  const r = m.evaluate(doc(fs));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  return { v: m.props(r.body!).volume, names: r.body!.names };
}

test("conic fillet: rho 0.5 is a parabola, the circle's rho gives the circular fillet", async () => {
  const m = new Modeller(await occ());
  // Parabola through the 5 mm setbacks: it leaves 2/3 of the 5 × 5 / 2 triangle, so 25/6 mm² goes.
  const p = vol(m, [...box, fillet({ profile: "conic", rho: 0.5 })]);
  close(p.v, 8000 - 25 / 6 * 40, 1e-7);
  assert.equal(p.names.filter(n => n === "f:fillet:0").length, 1);
  // A circle is the conic with rho = sin 45° / (1 + sin 45°).
  const s = Math.SQRT1_2, c = vol(m, [...box, fillet({ profile: "conic", rho: s / (1 + s) })]);
  close(c.v, 8000 - 25 * (1 - Math.PI / 4) * 40, 1e-7);
  const round = vol(m, [...box, fillet({})]);
  close(c.v, round.v, 1e-6);
  // Fuller (rho 0.8) takes less.
  assert.ok(vol(m, [...box, fillet({ profile: "conic", rho: 0.8 })]).v > p.v);
});

test("curvature continuous fillet: degree-4 curve, d²/10 per mm of edge", async () => {
  const m = new Modeller(await occ());
  close(vol(m, [...box, fillet({ profile: "curvature" })]).v, 8000 - 2.5 * 40, 1e-7);
});

test("conic fillet on an inside edge fills the corner", async () => {
  const m = new Modeller(await occ());
  // A 40 × 10 × 20 boss at the back: the inside edge between the box top and the boss front.
  const fs: Feature[] = [...box, rect("b", 0, 5, 40, 10), { id: "y", type: "extrude", name: "B", sketch: "b", op: "boss", end: "blind", depth: { v: 20 } }];
  const v0 = vol(m, fs).v;
  close(v0, 8000 + 4000);
  const inner = { faces: ["x:end", "y:side:bl1"] as [string, string] };
  const v = vol(m, [...fs, { id: "f", type: "fillet", name: "F", radius: { v: 3 }, edges: [inner], profile: "conic", rho: 0.5 } as Feature]).v;
  close(v, v0 + 9 / 6 * 40, 1e-7);
});

test("profile fillets refuse curved edges, a bad rho and a size that does not fit", async () => {
  const m = new Modeller(await occ());
  const code = (fs: Feature[]) => m.evaluate(doc(fs)).statuses.at(-1)?.code;
  assert.equal(code([...box, fillet({ profile: "conic", rho: 0.99 })]), "E-FT-RHO");
  assert.equal(code([...box, fillet({ profile: "conic", rho: 0.5, radius: { v: 12 } })]), "E-FT-FILLET");
  const cyl: Feature[] = [{ id: "c", type: "sketch", name: "c", plane: { std: "XY" }, rels: [], dims: [], ents: [{ id: "cc", t: "point", x: 0, y: 0 }, { id: "ck", t: "circle", c: "cc", r: 10 }] },
    { id: "z", type: "extrude", name: "Z", sketch: "c", op: "boss", end: "blind", depth: { v: 10 } }];
  assert.equal(code([...cyl, { id: "f", type: "fillet", name: "F", radius: { v: 2 }, edges: [{ faces: ["z:end", "z:side:ck"] }], profile: "curvature" } as Feature]), "E-FT-PROFILE");
});

test("face fillet hold line: the radius follows the distance to a split line", async () => {
  const m = new Modeller(await occ());
  // A line on a plane above the top, split onto it: 4 mm from the front edge at x = −20, 8 mm at x = 20.
  const ln: SketchFeature = { id: "h", type: "sketch", name: "h", plane: { plane: "p" }, rels: [], dims: [], ents: [
    { id: "ha", t: "point", x: -25, y: -6.5 }, { id: "hb", t: "point", x: 25, y: -1.5 }, { id: "hl", t: "line", a: "ha", b: "hb" }] };
  const split: Feature[] = [...box, { id: "p", type: "plane", name: "P", base: { std: "XY" }, mode: "offset", offset: { v: 30 } } as Feature, ln,
    { id: "sp", type: "split", name: "S", sketch: "h", faces: [{ name: "x:end" }] } as Feature];
  const hold = [{ faces: ["x:end", "x:end"] as [string, string], hint: [0, -4, 10] as [number, number, number] }];
  const r = vol(m, [...split, { id: "f", type: "fillet", name: "F", radius: { v: 1 }, edges: [], kind: "face",
    faces1: [{ name: "x:end", hint: [0, -8, 10] }], faces2: [{ name: "x:side:sl1" }], hold } as Feature]);
  // r runs 4 → 8 along the 40 mm edge: mean r² = 36 + 16/12.
  close(r.v, 8000 - (1 - Math.PI / 4) * (36 + 16 / 12) * 40, 2e-3);
  assert.equal(r.names.filter(n => n === "f:fillet:0").length, 1);
});

test("face fillet hold line on a slot edge: stops a hair short of the edge", async () => {
  const m = new Modeller(await occ());
  // A slot 2 deep, y −6..−4, across the top: its front edge at y = −6 is the hold line, 4 mm from the front edge.
  const slot: Feature[] = [...box, rect("c", 0, -5, 50, 2), { id: "k", type: "extrude", name: "K", sketch: "c", op: "cut", end: "blind", depth: { v: 2 }, plane: undefined } as unknown as Feature];
  (slot[2] as SketchFeature).plane = { face: { name: "x:end" } } as never;
  const top = vol(m, slot);
  const hold = [{ faces: ["x:end", "k:side:cl1"] as [string, string], hint: [0, -6, 10] as [number, number, number] }];
  const r = vol(m, [...slot, { id: "f", type: "fillet", name: "F", radius: { v: 1 }, edges: [], kind: "face",
    faces1: [{ name: "x:end", hint: [0, -8, 10] }], faces2: [{ name: "x:side:sl1" }], hold } as Feature]);
  close(r.v, top.v - (1 - Math.PI / 4) * 16 * 40, 1e-3);
});
