import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import type { DimAnnot, DrawingDoc, GeoRef } from "../../src/drawing/types";
import { partRefs } from "../../src/asm/refGeo";
import { followMateRefs } from "../../src/asm/mateRefind";
import { analyzeMesh } from "../../src/topology";
import { topology } from "../../src/kernel/drawing";
import { followRefs } from "../../src/drawing/refFollow";
import { refEdge } from "../../src/drawing/annot";
import { newSheet } from "../../src/drawing/doc";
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
const doc = (features: Feature[], naming?: number): PartDoc => ({ schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null, ...(naming ? { naming } : {}) } as PartDoc);

const ext = (id: string, sketch: string, depth = 20): Feature => ({ id, type: "extrude", name: id, sketch, op: "boss", end: "blind", depth: { v: depth } } as Feature);
const frameAndBar = (): Feature[] => [rect("s1", 50, 30, 100, 60), ext("f1", "s1"), rect("s2", 110, 30, 20, 60), ext("f2", "s2")];

test("naming 4: a merged boss flush with the body leaves one face per side, named as the body's", async () => {
  const m = new Modeller(await occ());
  const r = m.evaluate(doc(frameAndBar(), 4));
  const b = r.body!;
  assert.equal(b.faces.length, 6, b.names.join(", "));
  assert.ok(Math.abs(m.volume(b.shape) - 120 * 60 * 20) < 1e-6);
  for (const n of ["f1:start", "f1:end", "f1:side:s1l1", "f1:side:s1l3", "f1:side:s1l4", "f2:side:s2l2"]) assert.ok(b.names.includes(n), n);
});

test("older parts keep their faces and names (naming 3)", async () => {
  const m = new Modeller(await occ());
  const b = m.evaluate(doc(frameAndBar(), 3)).body!;
  assert.equal(b.faces.length, 10);
  assert.ok(b.names.includes("f2:end") && b.names.includes("f2:side:s2l1"));
});

test("naming 4: a fillet on a joined edge runs its whole length", async () => {
  const m = new Modeller(await occ());
  const fs = [...frameAndBar(), { id: "r1", type: "fillet", name: "Fillet1", radius: { v: 2 }, edges: [{ faces: ["f1:side:s1l1", "f1:end"] }] } as Feature];
  const r = m.evaluate(doc(fs, 4));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  const cut = 120 * 60 * 20 - m.volume(r.body!.shape);
  assert.ok(Math.abs(cut - (4 - Math.PI) * 120) < 1e-3, `${cut}`);
});

test("naming 4: a cut leaves its floor joined with a flush face", async () => {
  const m = new Modeller(await occ());
  // A step 10 deep across the right end, then a pocket 10 deep beside it: the pocket's floor is level with the step.
  const fs: Feature[] = [rect("s1", 50, 30, 100, 60), ext("f1", "s1"),
    { ...rect("s2", 90, 30, 20, 80), plane: { std: "XY" } } as Feature, { id: "c1", type: "extrude", name: "c1", sketch: "s2", op: "cut", end: "blind", depth: { v: 10 }, flip: true } as Feature,
    rect("s3", 70, 30, 20, 20), { id: "c2", type: "extrude", name: "c2", sketch: "s3", op: "cut", end: "blind", depth: { v: 10 }, flip: true } as Feature];
  const r = m.evaluate(doc(fs, 4));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  const old = new Modeller(await occ()).evaluate(doc(fs, 3)).body!;
  assert.ok(Math.abs(m.volume(r.body!.shape) - m.volume(old.shape)) < 1e-6);
  assert.equal(old.faces.length - r.body!.faces.length, 1, `${old.names} / ${r.body!.names}`);
});

test("naming 4: pattern copies that touch are joined", async () => {
  const m = new Modeller(await occ());
  const fs: Feature[] = [...frameAndBar(), { id: "p1", type: "lpattern", name: "LPattern1", features: ["f2"], dir: { edge: { faces: ["f1:side:s1l1", "f1:start"] } }, spacing: { v: 20 }, count: 2 } as Feature];
  const r = m.evaluate(doc(fs, 4));
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  assert.equal(r.body!.faces.length, 6, r.body!.names.join(", "));
});

test("an older part turned to Join flush faces finds its references again", async () => {
  const m = new Modeller(await occ());
  const fs = [...frameAndBar(), { id: "r1", type: "fillet", name: "Fillet1", radius: { v: 2 }, edges: [{ faces: ["f2:side:s2l1", "f2:end"], hint: [110, 0, 20] }] } as Feature];
  const d = { ...doc(fs, 3), joinFaces: true } as PartDoc;
  const r = m.evaluate(d);
  assert.ok(r.statuses.every(s => s.ok), JSON.stringify(r.statuses));
  assert.equal(r.body!.names.filter(n => n.startsWith("f2:end")).length, 0);
  assert.ok(r.refs?.r1?.length, "the fillet's edge is stored as found");
});

const joined = (): PartDoc => ({ ...doc(frameAndBar(), 3), joinFaces: true } as PartDoc);

test("Join flush faces: mates on the faces that went take the joined ones", async () => {
  const m = new Modeller(await occ());
  const refs = (d: PartDoc) => { const b = m.evaluate(d).body!; return partRefs(analyzeMesh(m.mesh(b, "p", [0.7, 0.7, 0.7]) as never), b.names, q => q, v => v); };
  const old = refs(doc(frameAndBar(), 3)), now = refs(joined());
  const want: Record<string, string> = { "f2:end": "f1:end", "f2:start": "f1:start", "f2:side:s2l1": "f1:side:s1l1", "f2:side:s2l3": "f1:side:s1l3" };
  const mates = Object.keys(want).map((face, i) => ({ id: `m${i}`, name: `M${i}`, type: "coincident", a: { comp: "c1", face }, b: { comp: "c2", face: "x" } }));
  const asm = { components: [], parts: {}, mates } as unknown as AsmDoc;
  for (const face of Object.keys(want)) assert.ok(old.has(face) && !now.has(face), face);
  followMateRefs(asm, new Set(["c1"]), old, 145);
  followMateRefs(asm, new Set(["c1"]), now, 145);
  assert.deepEqual(asm.mates!.map(x => x.a.face), Object.values(want));
});

test("Join flush faces: drawing dimensions keep to the outline", async () => {
  const oc = await occ(), m = new Modeller(oc);
  const topo = (d: PartDoc) => { const b = m.evaluate(d).body!; return topology(oc, b.shape, b.names); };
  const A = topo(doc(frameAndBar(), 3)), B = topo(joined());
  // Every edge but the seams between the two boxes (x = 100), which are gone for good.
  const edges = A.edges.filter(e => Math.abs(e.m[0] - 100) > 1e-6);
  const sh = newSheet(1);
  sh.views.push({ id: "v1", name: "Front", orient: "front", x: 0, y: 0 } as never);
  sh.annots = edges.map((e, i) => ({ id: "d" + i, t: "dim", view: "v1", k: "al", refs: [{ e: e.k, h: e.m, p: "e" }], pos: [0, 0] } as DimAnnot));
  const drw = { schema: 1, kind: "drawing", id: "w", name: "D", sheets: [sh], props: {} } as unknown as DrawingDoc;
  followRefs(drw, () => A, 145);
  followRefs(drw, () => B, 145);
  edges.forEach((a, i) => {
    const e = refEdge((sh.annots![i] as DimAnnot).refs[0] as Extract<GeoRef, { e: string }>, B);
    assert.ok(e, `${a.k} found`);
    // The same line: level with the old edge across X, or the same short edge.
    for (const k of [1, 2]) assert.ok(Math.abs(e.m[k] - a.m[k]) < 1e-5, `${a.k} -> ${e.k}`);
  });
});
