// Cam profiles and outline centres read from real parts (FR-MMT-005/006): the shown mesh's faces and edges.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import { camRefOf, camGeoOf, camDistance, camLocal } from "../../src/asm/camProfile";
import { partRefs } from "../../src/asm/refGeo";
import type { Feature, PartDoc } from "../../src/model/types";
import { occ } from "./occ";

const part = (name: string, ents: unknown[], depth: number): PartDoc => ({
  schema: 1, kind: "part", id: `d_${name}`, name, units: { length: "mm", decimals: 2 }, props: {}, rollback: null, naming: 2,
  features: [
    { id: "s", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], dims: [], ents },
    { id: "x", type: "extrude", name: "Extrude1", sketch: "s", op: "boss", end: "blind", depth: { v: depth } },
  ] as Feature[],
} as unknown as PartDoc);
const P = (id: string, x: number, y: number) => ({ id, t: "point", x, y });
let m: Modeller | null = null;
async function build(d: PartDoc): Promise<{ data: PartData; names: string[] }> {
  m ??= new Modeller(await occ());
  const r = m.evaluate(d);
  assert.ok(r.body);
  return { data: analyzeMesh(m.mesh(r.body, d.name, [0.7, 0.7, 0.7]) as never), names: r.body.names };
}
const same = <T>(x: T) => x;

test("an extruded circle reads as an exact circle cam with its height", async () => {
  const { data, names } = await build(part("disc", [P("c", 10, 0), { id: "k", t: "circle", c: "c", r: 30 }], 10));
  const j = data.faces.findIndex(f => f.type === "cylinder");
  const key = camRefOf(data, names, j)!;
  assert.ok(key?.startsWith("@c:"));
  const cam = camGeoOf(data, names, key, same)!;
  assert.ok(cam.circle, "exact circle");
  assert.ok(Math.abs(cam.circle!.r - 30) < 1e-6);
  const c = camLocal(cam, [10, 0, 5]);
  assert.ok(Math.hypot(c.x - cam.circle!.x, c.y - cam.circle!.y) < 1e-6);
  assert.ok(Math.abs(cam.h1 - cam.h0 - 10) < 1e-6);
  assert.ok(c.h > cam.h0 - 1e-9 && c.h < cam.h1 + 1e-9);
});

test("an extruded closed spline reads as a profile within 0.02 mm of the curve's points", async () => {
  const rad = (p: number) => 30 + 4 * Math.cos(p) + 2 * Math.sin(2 * p);
  const pts = Array.from({ length: 12 }, (_, i) => { const p = (2 * Math.PI * i) / 12; return P(`p${i}`, rad(p) * Math.cos(p), rad(p) * Math.sin(p)); });
  const { data, names } = await build(part("spl", [...pts, { id: "sp", t: "spline", pts: pts.map(p => p.id), closed: true }], 8));
  const j = data.faces.findIndex(f => f.type !== "plane");
  const key = camRefOf(data, names, j)!;
  const cam = camGeoOf(data, names, key, same)!;
  assert.ok(cam?.poly, "profile");
  // The spline passes through its points: the profile does too.
  for (const p of pts) { const l = camLocal(cam, [p.x, p.y, 4]); const sd = camDistance(cam, l.x, l.y).sd; assert.ok(Math.abs(sd) < 0.02, `${p.id}: ${sd}`); }
  assert.ok(Math.abs(cam.h1 - cam.h0 - 8) < 1e-6);
});

test("outline centres of a rectangle and a hexagon top face", async () => {
  const rect = await build(part("rect", [P("a", 0, 0), P("b", 40, 0), P("c", 40, 20), P("d", 0, 20),
    { id: "l1", t: "line", a: "a", b: "b" }, { id: "l2", t: "line", a: "b", b: "c" }, { id: "l3", t: "line", a: "c", b: "d" }, { id: "l4", t: "line", a: "d", b: "a" }], 5));
  const top = [...partRefs(rect.data, rect.names, same, same)].map(([, g]) => g).find(g => g.k === "plane" && g.n[2] > 0.99 && Math.abs(g.p[2] - 5) < 1e-6);
  assert.ok(top?.k === "plane" && top.pc, "centre");
  assert.ok(Math.hypot(top.pc![0] - 20, top.pc![1] - 10, top.pc![2] - 5) < 1e-6, String(top.pc));
  const hx = Array.from({ length: 6 }, (_, i) => P(`h${i}`, 5 + 12 * Math.cos((i * Math.PI) / 3), -3 + 12 * Math.sin((i * Math.PI) / 3)));
  const hex = await build(part("hex", [...hx, ...hx.map((p, i) => ({ id: `e${i}`, t: "line", a: p.id, b: hx[(i + 1) % 6].id }))], 4));
  const htop = [...partRefs(hex.data, hex.names, same, same)].map(([, g]) => g).find(g => g.k === "plane" && g.n[2] > 0.99 && Math.abs(g.p[2] - 4) < 1e-6);
  assert.ok(htop?.k === "plane" && htop.pc && htop.pp, "hexagon");
  assert.ok(Math.hypot(htop.pc![0] - 5, htop.pc![1] + 3) < 1e-6 && Math.abs(htop.pp! - Math.PI / 3) < 1e-9, JSON.stringify(htop));
});
