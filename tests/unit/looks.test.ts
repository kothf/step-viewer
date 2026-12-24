/** Body, feature and face colours of a part, in the part view and in assemblies (src/model/looks.ts, Assembler.looks). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Assembler } from "../../src/kernel/assembly";
import { analyzeMesh } from "../../src/topology";
import { faceLooks, lookColors } from "../../src/model/looks";
import { encodeAsmPreview, placedPreview, readAsmPreview } from "../../src/asm/preview";
import { mirroredDoc } from "../../src/asm/patterns";
import { IDENTITY } from "../../src/asm/math";
import type { AsmDoc } from "../../src/asm/types";
import type { Feature, PartDoc, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const RED: V3 = [1, 0, 0], GREEN: V3 = [0, 1, 0], BLUE: V3 = [0, 0, 1];

/** A 10 mm cube at x0, sketch `s` + extrude `f`; a second one is a body of its own. */
const cube = (n: number, x0: number): Feature[] => {
  const pts = [[x0, 0], [x0 + 10, 0], [x0 + 10, 10], [x0, 10]];
  const ents = [...pts.map(([x, y], i) => ({ id: `p${i}`, t: "point", x, y })), ...pts.map((_p, i) => ({ id: `l${i}`, t: "line", a: `p${i}`, b: `p${(i + 1) % 4}` }))] as SkEnt[];
  return [{ id: `s${n}`, type: "sketch", name: `s${n}`, plane: { std: "XY" }, ents, rels: [], dims: [] } as Feature,
    { id: `f${n}`, type: "extrude", name: `f${n}`, sketch: `s${n}`, op: "boss", end: "blind", depth: { v: 10 }, merge: false } as unknown as Feature];
};
const part = (o: Partial<PartDoc>, features = [...cube(1, 0), ...cube(2, 30)]): PartDoc =>
  ({ schema: 1, kind: "part", id: "p", name: "P", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, features, ...o }) as PartDoc;
const asm = (doc: PartDoc, more: Partial<AsmDoc> = {}): AsmDoc =>
  ({ schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 }, parts: { k: { name: "P", file: "P.mcadprt", doc } }, components: [{ id: "c1", name: "P<1>", part: "k", tf: IDENTITY, fixed: true }], ...more }) as AsmDoc;

async function looksOf(doc: AsmDoc) {
  const a = new Assembler(await occ()), p = a.evaluate(doc).placed[0];
  return { p, looks: a.looks("k", doc, p.body.names), of: (n: string) => a.looks("k", doc, p.body.names)![p.body.names.indexOf(n)] };
}

test("a face's colour beats its feature's, which beats its body's; the other body keeps the part's", async () => {
  const { p, looks, of } = await looksOf(asm(part({ bodies: { f1: { color: RED } } })));
  p.body.names.forEach((n, i) => assert.deepEqual(looks![i], n.startsWith("f1:") ? RED : null, n));
  const all = await looksOf(asm(part({ bodies: { f1: { color: RED }, f2: { color: RED } }, featureColors: { f2: GREEN }, faceColors: { "f2:end": BLUE } })));
  assert.deepEqual([all.of("f1:end"), all.of("f2:start"), all.of("f2:end")], [RED, GREEN, BLUE]);
  assert.ok(of("f2:end") === null);
});

test("a part without such colours has no vertex colours", async () => {
  assert.equal((await looksOf(asm(part({ color: RED })))).looks, null);
  assert.deepEqual(faceLooks(part({}), ["f1:end"], () => undefined), [null]);
  // a colour a file holds in another form counts as none
  assert.deepEqual(faceLooks(part({ faceColors: { "f1:end": "#ff0000" as never }, featureColors: { f1: RED } }), ["f1:end"], () => undefined), [RED]);
});

test("a component cut by an assembly feature keeps its colours, the new face takes its only body's", async () => {
  const doc = asm(part({ bodies: { f1: { color: RED } }, faceColors: { "f1:end": BLUE } }, cube(1, 0)),
    { features: [{ id: "h1", type: "hole", name: "Hole1", ref: { comp: "c1", face: "f1:end" }, at: [5, 5, 10], n: [0, 0, 1], x: [1, 0, 0], dia: 4 }] as never });
  const { p, looks } = await looksOf(doc);
  assert.ok(p.body.names.some(n => n.startsWith("h1:")), "the hole's wall is there");
  p.body.names.forEach((n, i) => assert.deepEqual(looks![i], n === "f1:end" ? BLUE : RED, n));
});

test("the opposite hand of a part keeps its face and body colours", async () => {
  const { p, looks } = await looksOf(asm(mirroredDoc(part({ bodies: { f2: { color: RED } }, faceColors: { "f1:end": BLUE } }), 0)));
  p.body.names.forEach((n, i) => assert.deepEqual(looks![i], n === "f1:end" ? BLUE : n.startsWith("f2:") ? RED : null, n));
});

test("vertex colours: each face's points take its colour as linear light, the rest the part's", async () => {
  const { p, looks } = await looksOf(asm(part({ faceColors: { "f1:end": [0.5, 0.5, 0.5] } })));
  const d = analyzeMesh(p.mesh() as never), c = lookColors(d, looks!, [0.2, 0.2, 0.2])!;
  p.body.names.forEach((n, i) => {
    const v = d.index[3 * d.faces[i].triStart];
    assert.ok(Math.abs(c[3 * v] - (n === "f1:end" ? 0.21404 : 0.03310)) < 1e-4, `${n} ${c[3 * v]}`);
  });
});

test("assembly preview: a coloured component leaves the part's face colours in the file for when it is reset", async () => {
  const { p, looks } = await looksOf(asm(part({ faceColors: { "f1:end": BLUE } })));
  const d = analyzeMesh(p.mesh() as never), partColors = lookColors(d, looks!, RED)!;
  const comp = { id: "c1", part: "k", tf: IDENTITY, color: GREEN };
  const kept = readAsmPreview(encodeAsmPreview([comp], [{ id: "c1", data: { ...d, color: GREEN }, partColors }], () => RED)!);
  assert.equal(placedPreview([comp], kept)[0].data.colors, null);
  const back = placedPreview([{ id: "c1", part: "k", tf: IDENTITY }], kept)[0].data;
  assert.deepEqual([...back.colors!].slice(0, 30), [...partColors].slice(0, 30));
});
