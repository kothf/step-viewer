import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { findCtxEdge } from "../../src/model/context";
import type { V3 } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import type { DimAnnot, DrawingDoc, GeoRef } from "../../src/drawing/types";
import { joinOlder, joinPart, mayJoin, refAfter, seamed, settleDrawing, settleJoins } from "../../src/model/joined";
import { fixRefsIn } from "../../src/model/refFix";
import type { Rebuild } from "../../src/model/kernelClient";
import { topology } from "../../src/kernel/drawing";
import { refEdge } from "../../src/drawing/annot";
import { fromMacro, kernel } from "./refLib";
// @ts-expect-error plain module
import { PARTS } from "../fixtures/refs/parts.mjs";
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

test("naming 4: a boss that runs into the body leaves no seam where it did; split lines stay", async () => {
  const m = new Modeller(await occ());
  // An L: a 100 × 60 × 20 base and a wall 10 thick on its right end, drawn from the same plane.
  const fs: Feature[] = [rect("s1", 50, 30, 100, 60), ext("f1", "s1"), rect("s2", 95, 30, 10, 60), ext("f2", "s2", 50)];
  const b = m.evaluate(doc(fs, 4)).body!;
  assert.equal(b.faces.length, 8, b.names.join(", "));
  // The base's front side split in two by a line first: the split is the user's and stays.
  const line: Feature = { id: "sk", type: "sketch", name: "sk", plane: { std: "XZ" }, rels: [], dims: [], ents: [{ id: "a", t: "point", x: 40, y: -10 }, { id: "b", t: "point", x: 40, y: 30 }, { id: "l", t: "line", a: "a", b: "b" }] } as Feature;
  const split = [fs[0], fs[1], line, { id: "sp", type: "split", name: "sp", sketch: "sk", faces: [{ name: "f1:side:s1l1" }] } as Feature, fs[2], fs[3]];
  const r = m.evaluate(doc(split, 4));
  assert.ok(r.statuses.every(x => x.ok), JSON.stringify(r.statuses));
  assert.equal(r.body!.faces.length, 9, r.body!.names.join(", "));
});

/** The rebuild as the app gets it from its kernel worker, as far as `mayJoin` reads it. */
function built(m: Modeller, d: PartDoc): Rebuild {
  const r = m.evaluate(d);
  return { statuses: r.statuses, frames: r.frames, sketches: r.sketches, refs: r.refs, joins: r.joins, props: r.body ? m.props(r.body) : null,
    bodies: r.body ? m.bodyInfo(r.body, d).map(b => ({ key: b.key, ref: b.ref, volume: b.volume, faces: 0 })) : [] } as unknown as Rebuild;
}
/** What opening the part does: the document with its flush faces joined, or null when it keeps its seams. */
function opened(m: Modeller, d: PartDoc): PartDoc | null {
  const a = built(m, d), out = joinOlder(d, x => built(m, x));
  if (!out) return null;
  const again = built(m, out);
  for (const f of structuredClone(out.features)) assert.equal(fixRefsIn(f, (again.refs?.[f.id] ?? []).filter(x => x.found)), 0, "nothing is left to find again");
  assert.ok(Math.abs(again.props!.volume - a.props!.volume) < 1e-6 * a.props!.volume);
  return out;
}
const fillet = (faces: string[], hint: number[]): Feature => ({ id: "r1", type: "fillet", name: "Fillet1", radius: { v: 2 }, edges: [{ faces, hint }] } as unknown as Feature);
const onFace = (face: string): Feature[] => [{ ...rect("s3", 110, 30, 6, 6), plane: { face: { name: face } } } as Feature, ext("f3", "s3", 5)];

test("opening an older part joins its flush faces when nothing else changes, and keeps the seams when something would", async () => {
  const m = new Modeller(await occ());
  const old = (extra: Feature[] = [], more: Partial<PartDoc> = {}) => ({ ...doc([...frameAndBar(), ...extra], 3), ...more }) as PartDoc;
  const yes: [string, PartDoc][] = [
    ["plain", old()],
    ["a fillet on an edge across the joined faces", old([fillet(["f2:end", "f2:side:s2l2"], [120, 30, 20])])],
    ["a fillet that runs on past the seam", old([fillet(["f2:end", "f2:side:s2l1"], [110, 0, 20])])],
    ["a boss sketched on the face that goes", old(onFace("f2:end"))],
    ["a mate reference on it", old([], { mateRefs: [{ name: "Top", faces: ["f2:end"] }] })],
  ];
  for (const [what, d] of yes) {
    const got = opened(m, d);
    assert.ok(got, what);
    assert.equal(built(m, got).joins!["f2:end"], "f1:end", what);
    assert.ok(!JSON.stringify([got.features, got.mateRefs]).includes('"f2:end"'), `${what}: the old name is gone`);
  }
  // Joining after each feature would change these: they keep their seams while they are built, and the finished body is joined.
  const late: [string, PartDoc][] = [
    ["a fillet that grows along the bar only", old([{ id: "r1", type: "fillet", name: "Fillet1", variable: true, radius: { v: 2 }, edges: [{ faces: ["f2:end", "f2:side:s2l1"], hint: [110, 0, 20], r: 2, r2: 5, at: [100, 0, 20] }] } as unknown as Feature])],
    ["a shell open at the bar only", old([{ id: "sh", type: "shell", name: "Shell1", faces: [{ name: "f2:end" }], thickness: { v: 2 } } as Feature])],
    ["a parting line on the seam", old([{ id: "dr", type: "draft", name: "Draft1", kind: "parting", plane: { std: "YZ" }, faces: [], parting: [{ faces: ["f1:side:s1l1", "f2:side:s2l1"], hint: [100, 0, 10] }], angle: { v: 0.05 } } as unknown as Feature])],
    ["a sketch line on the seam", old([{ id: "s4", type: "sketch", name: "s4", plane: { face: { name: "f1:end" } }, dims: [], ents: [{ id: "a", t: "point", x: 100, y: 0 }, { id: "b", t: "point", x: 100, y: 60 }, { id: "l", t: "line", a: "a", b: "b" }], rels: [{ id: "k", t: "fix", e: ["l"], ext: { faces: ["f1:end", "f2:end"], hint: [100, 30, 20] } }] } as unknown as Feature])],
  ];
  for (const [what, d] of late) {
    const got = opened(m, d);
    assert.deepEqual(got?.joinAfter, d.features.map(f => f.id), what);
    const names = (v: unknown) => JSON.stringify(v, (k, x) => (k === "g" || k === "hint" ? undefined : x));
    assert.equal(names(got!.features), names(d.features), `${what}: the features are as they were`);
  }
  const no: [string, PartDoc][] = [
    ["a face colour on the bar", old([], { faceColors: { "f2:end": "#ff0000" } } as Partial<PartDoc>)],
    ["a load on the frame's face", old([], { studies: [{ id: "st", loads: [{ id: "l1", type: "pressure", faces: [{ name: "f1:end" }] }] }] } as unknown as Partial<PartDoc>)],
  ];
  for (const [what, d] of no) assert.equal(opened(m, d), null, what);
});

test("opening the reference stress parts as older ones: joined or left, every feature holds", async () => {
  const m = await kernel();
  let joined = 0, flush = 0;
  for (const p of PARTS as { name: string; template: string; vals: Record<string, number> }[]) {
    const d = { ...(await fromMacro(p.template, p.name, p.vals)).doc, naming: 3 } as PartDoc;
    assert.ok(m.evaluate(d).statuses.every(s => s.ok), p.name);
    if (Object.keys(built(m, { ...d, joinFaces: {} }).joins ?? {}).length) flush++;
    if (opened(m, d)) joined++;
  }
  assert.ok(joined > 0 && joined <= flush, `${joined} of ${flush} parts with flush faces joined`);
  console.log(`${joined} joined of ${flush} with flush faces (${PARTS.length} parts)`);
});

const MAP = { "f2:end": "f1:end", "f2:start": "f1:start", "f2:side:s2l1": "f1:side:s1l1", "f2:side:s2l3": "f1:side:s1l3" };

test("references after a join: faces follow, seams and edges that run on do not", () => {
  assert.equal(refAfter("f2:end", MAP), "f1:end");
  assert.equal(refAfter("f2:side:s2l2", MAP), "f2:side:s2l2");
  assert.equal(refAfter("@e:f2:end|f2:side:s2l2", MAP), "@e:f1:end|f2:side:s2l2");
  assert.equal(refAfter("@e:f1:end|f2:end", MAP), null);
  assert.equal(refAfter("@e:f1:end|f1:side:s1l1", MAP), null);
  assert.equal(refAfter("@v:f2:end|f2:side:s2l1|f2:side:s2l2", MAP), "@v:f1:end|f1:side:s1l1|f2:side:s2l2");
  assert.equal(refAfter("@v:f1:end|f1:side:s1l1|f2:end|f2:side:s2l1", MAP), null);
  assert.equal(refAfter("@o:XY", MAP), "@o:XY");
});

test("an assembly takes a part that came back joined: mates and external references follow, a mate on the seam keeps it", async () => {
  const m = new Modeller(await occ());
  const part = { ...doc(frameAndBar(), 3), id: "frame" } as PartDoc, now = opened(m, part)!;
  assert.deepEqual(now.joinFaces, { ...MAP, ...now.joinFaces });
  const other = { ...doc([{ ...rect("s9", 0, 0, 5, 5), plane: { ctx: { comp: "c1", face: "f2:end", host: "c2", p: [0, 0, 0], n: [0, 0, 1] } } } as unknown as Feature], 4), id: "other" } as PartDoc;
  const asm = (faces: string[], p = part): AsmDoc => ({ components: [{ id: "c1", part: "p" }, { id: "c2", part: "q" }], parts: { p: { name: "F", file: "", doc: structuredClone(p) }, q: { name: "O", file: "", doc: structuredClone(other) } },
    mates: faces.map((face, i) => ({ id: `m${i}`, name: `M${i}`, type: "coincident", a: { comp: "c1", face }, b: { comp: "c2", face: "f2:end" } })) }) as unknown as AsmDoc;
  const before = asm(["f2:end", "f2:side:s2l3", "@e:f2:end|f2:side:s2l2"]), next = asm(["f2:end", "f2:side:s2l3", "@e:f2:end|f2:side:s2l2"], now);
  settleJoins(before, next);
  assert.deepEqual(next.mates!.map(x => x.a.face), ["f1:end", "f1:side:s1l3", "@e:f1:end|f2:side:s2l2"]);
  assert.ok(next.mates!.every(x => x.b.face === "f2:end"), "another part's face of that name is not touched");
  assert.equal((next.parts.q.doc.features[0] as any).plane.ctx.face, "f1:end");
  const kept = asm(["f2:end", "@e:f1:end|f2:end"], now);
  settleJoins(asm(["f2:end", "@e:f1:end|f2:end"]), kept);
  assert.equal(kept.parts.p.doc.joinFaces, false);
  assert.deepEqual(kept.mates!.map(x => x.a.face), ["f2:end", "@e:f1:end|f2:end"]);
  assert.ok(m.evaluate(kept.parts.p.doc).body!.names.includes("f2:end"));
});

test("a drawing takes a part that was joined: annotations keep their edges, on a seam or beside it", async () => {
  const oc = await occ(), m = new Modeller(oc);
  const part = doc(frameAndBar(), 3), now = opened(m, part)!;
  const topo = (d: PartDoc) => { const b = m.evaluate(d).body!; return topology(oc, b.shape, b.names); };
  const A = topo(part);
  for (const each of A.edges) {
    const sh = newSheet(1);
    sh.views.push({ id: "v1", name: "Front", orient: "front", x: 0, y: 0 } as never);
    sh.annots = [{ id: "d", t: "dim", view: "v1", k: "al", refs: [{ e: each.k, h: each.m, p: "e" }], pos: [0, 0] } as DimAnnot];
    const drw = { schema: 1, kind: "drawing", id: "w", name: "D", sheets: [sh], props: {}, source: { kind: "part", doc: structuredClone(now), name: "t" } } as unknown as DrawingDoc;
    settleDrawing({ kind: "part", doc: part, name: "t" }, drw);
    const src = drw.source as { doc: PartDoc; seams?: string[] };
    const e = refEdge((sh.annots[0] as DimAnnot).refs[0] as Extract<GeoRef, { e: string }>, topo(seamed(src.doc, src.seams)));
    assert.ok(e, `${each.k} found`);
    assert.ok(e.m.every((v, k) => Math.abs(v - each.m[k]) < 1e-6), `${each.k}: the same edge, ${e.k}`);
  }
});

test("a frame sketched on its own edges joins after its last feature, and features added later see one face", async () => {
  // The order of a real part: a plate, two posts beside it with a sketch on the posts' edges, then a bar between them.
  const P = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
  const edge = (id: string, e: string, faces: string[], hint: number[]) => ({ id, t: "fix", e: [e], ext: { faces, hint } });
  const L = (id: string, a: string, b: string, cons = false): SkEnt => ({ id, t: "line", a, b, ...(cons ? { cons: true } : {}) } as SkEnt);
  // On the left post's top edge (x 0..15): half of it is the lip's width, held by a midpoint.
  const lip = { id: "s3", type: "sketch", name: "s3", plane: { face: { name: "f2:end" } }, dims: [],
    ents: [P("a", 0, 60), P("b", 15, 60), L("e", "a", "b", true), P("m", 7.5, 60), P("n", 7.5, 0), P("o", 0, 0), L("l1", "a", "m"), L("l2", "m", "n"), L("l3", "n", "o"), L("l4", "o", "a")],
    rels: [edge("k", "e", ["f2:end", "f2:side:s2l3"], [7.5, 60, 10]), { id: "h", t: "midpoint", e: ["m", "e"] }, { id: "v", t: "vertical", e: ["l2"] }, { id: "w", t: "horizontal", e: ["l3"] }, { id: "x", t: "vertical", e: ["l4"] }, { id: "y", t: "fix", e: ["o"] }] } as unknown as Feature;
  const old = doc([rect("s1", 55, 30, 80, 60), ext("f1", "s1", 10), rect("s2", 7.5, 30, 15, 60), ext("f2", "s2", 10), lip, ext("f3", "s3", 10), rect("s4", 47.5, 5, 95, 10), { ...ext("f4", "s4", 5), } as Feature], 3);
  const m = new Modeller(await occ());
  const was = built(m, old), n = m.evaluate(old).body!.faces.length;
  assert.ok(was.statuses.every(x => x.ok), JSON.stringify(was.statuses));
  const early = built(m, { ...old, joinFaces: {} });
  assert.equal(mayJoin(old, was, early), false, "joining after each feature moves the lip's sketch");
  const got = opened(m, old)!;
  assert.ok(got.joinAfter, "joined after the last feature");
  const b = m.evaluate(got).body!;
  // L-shaped front and back, one bottom, top, left, right, and the lip's step.
  assert.equal(b.faces.length, 8, `${n} faces before, now ${b.names.join(", ")}`);
  // A fillet added now runs along the whole joined edge.
  const more: PartDoc = { ...got, features: [...got.features, { id: "r9", type: "fillet", name: "Fillet9", radius: { v: 1 }, edges: [{ faces: ["f1:side:s1l3", "f1:start"], hint: [47.5, 60, 0] }] } as unknown as Feature] };
  const v0 = m.volume(b.shape), r = m.evaluate(more);
  assert.ok(r.statuses.every(x => x.ok), JSON.stringify(r.statuses));
  assert.ok(Math.abs(v0 - m.volume(r.body!.shape) - (1 - Math.PI / 4) * 95) < 1e-3, `${v0 - m.volume(r.body!.shape)}`);
  // The last older feature gone: joined after the one before it.
  const less = m.evaluate({ ...got, features: got.features.slice(0, -2) }).body!;
  assert.equal(less.faces.length, 8, less.names.join(", "));
});

test("an assembly keeps following an edge converted from an older part's seam", async () => {
  const m = new Modeller(await occ());
  const bar = { ...doc(frameAndBar(), 3), id: "bar", name: "bar" };
  const late = joinOlder(bar, d => built(m, d), true)!;
  assert.ok(late.joinAfter);
  // The bar's top edge ends at the seam before joining and the seam itself is gone after it: both are still known.
  const old = m.evaluate(late).oldEdges;
  const edge = (faces: string[], hint: V3) => findCtxEdge(old, { faces: faces as [string, string], hint });
  const top = edge(["f2:end", "f2:side:s2l3"], [110, 60, 20])!, seam = edge(["f1:end", "f2:end"], [100, 30, 20])!;
  assert.deepEqual([top.geo.start[0], top.geo.end[0]].map(Math.round).sort((a, b) => a - b), [100, 120]);
  assert.deepEqual([seam.geo.start[1], seam.geo.end[1]].map(Math.round).sort((a, b) => a - b), [0, 60]);
  assert.equal(m.evaluate(late).oldEdges.length, old.length, "from the cache too");
  // Settling leaves such a reference as it is and takes the joined part; joined after each feature the seam would be lost.
  const cover: PartDoc = doc([{ id: "c1", type: "sketch", name: "c1", plane: { std: "XY" }, dims: [], ents: [], rels: [{ id: "k", t: "fix", e: ["l"], ext: { faces: ["f1:end", "f2:end"], hint: [100, 30, 20], ctx: { comp: "A", host: "B", label: "bar<1>", geo: seam.geo } } }] } as unknown as Feature], 4);
  const asm = (d: PartDoc) => ({ components: [{ id: "A", part: "pa" }, { id: "B", part: "pb" }], parts: { pa: { name: "bar", doc: d }, pb: { name: "cover", doc: cover } }, mates: [] }) as unknown as AsmDoc;
  const next = structuredClone(asm(late));
  settleJoins(asm(bar), next);
  assert.ok(next.parts.pa.doc.joinFaces);
  assert.deepEqual(next.parts.pb.doc, cover);
  const early = structuredClone(asm(joinOlder(bar, d => built(m, d))!));
  settleJoins(asm(bar), early);
  assert.equal(early.parts.pa.doc.joinFaces, false);
});
