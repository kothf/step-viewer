// In-context references through sub-assemblies (FR-ASM-030): rows R-C1..R-C14 of
// /mnt/project-files/tests/references-tests.md. A sketch in one part stands on a face of a part that sits one or
// more sub-assemblies down; moving, removing or breaking that part must move the sketch or leave it where it was,
// never bring the assembly down.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ctxEdgeParts, holdsAssembly, syncAsmContext, usablePlane, type CtxGeoSource } from "../../src/asm/ctxSync";
import { flattenSubs, expandPatterns } from "../../src/asm/patterns";
import { IDENTITY, translation, rotation } from "../../src/asm/math";
import type { AsmDoc, Component } from "../../src/asm/types";
import type { Geo } from "../../src/asm/solver";
import type { CtxEdgeSeen } from "../../src/model/context";
import { Modeller } from "../../src/kernel/model";
import type { CtxEdge, CtxRef, EdgeRef, Feature, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const near = (a: readonly number[], b: readonly number[], tol = 1e-9) =>
  assert.ok(a.every((v, i) => Math.abs(v - b[i]) < tol), `${a} ≠ ${b}`);

const square = (plane: SketchFeature["plane"], id = "s", name = "Sketch1"): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `p${k}`, t: "point", x, y });
  return { id, type: "sketch", name, plane, rels: [], dims: [], ents: [P("1", 0, 0), P("2", 10, 0), P("3", 10, 10), P("4", 0, 10),
    { id: "l1", t: "line", a: "p1", b: "p2" }, { id: "l2", t: "line", a: "p2", b: "p3" }, { id: "l3", t: "line", a: "p3", b: "p4" }, { id: "l4", t: "line", a: "p4", b: "p1" }] };
};
const part = (id: string, features: Feature[] = []): PartDoc =>
  ({ schema: 1, kind: "part", id, name: id, units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null });
const comp = (id: string, p: string, tf = IDENTITY, more: Partial<Component> = {}): Component => ({ id, name: id, part: p, tf, ...more });
const asm = (id: string, components: Component[], parts: AsmDoc["parts"]): AsmDoc =>
  ({ schema: 1, kind: "assembly", id, name: id, units: { length: "mm", decimals: 2 }, components, parts });
const P = (doc: PartDoc) => ({ name: doc.name, file: `${doc.name}.mcadprt`, doc });
const S = (a: AsmDoc) => ({ name: a.name, file: `${a.name}.mcadasm`, doc: part(`${a.id}-ph`), asm: a });

/** Every part's faces: "top" is the plane z = 5 of the part, "side" the plane x = 0. */
const faces = (extra: Record<string, Record<string, Geo>> = {}): CtxGeoSource => ({
  face: (k, f) => {
    if (extra[k]?.[f]) return extra[k][f];
    if (f === "top") return { k: "plane", p: [0, 0, 5], n: [0, 0, 1] };
    if (f === "side") return { k: "plane", p: [0, 0, 0], n: [1, 0, 0] };
    return undefined;
  },
  edges: () => undefined,
});
/** A host part whose first sketch stands on `face` of `compId`, seen from host `h1`. */
const hostOn = (compId: string, face = "top", host = "h1") => {
  const ref: CtxRef = { comp: compId, face, host, p: [0, 0, 0], n: [0, 0, 1] };
  return { doc: part("H", [square({ ctx: ref })]), ref };
};
const flat = (d: AsmDoc) => flattenSubs(d);

test("R-C1 a face of a part one sub-assembly down: followed when the sub-assembly moves", () => {
  const x = part("X"), { doc: h, ref } = hostOn("s1/x1");
  const sub = asm("SUB", [comp("x1", "X", translation([0, 0, 10]))], { X: P(x) });
  const top = asm("TOP", [comp("h1", "H"), comp("s1", "SUB", translation([100, 0, 0]))], { H: P(h), SUB: S(sub) });
  let r = syncAsmContext(top, flat(top), faces());
  assert.deepEqual(r, { changed: 1, missing: 0 });
  near(ref.p, [100, 0, 15]); near(ref.n, [0, 0, 1]);
  // Nothing moved: nothing to do.
  assert.equal(syncAsmContext(top, flat(top), faces()).changed, 0);
  top.components[1].tf = translation([100, 0, 30]);
  r = syncAsmContext(top, flat(top), faces());
  assert.equal(r.changed, 1);
  near(ref.p, [100, 0, 45]);
  // The host itself moved: the plane is seen from it.
  top.components[0].tf = translation([0, 0, 5]);
  syncAsmContext(top, flat(top), faces());
  near(ref.p, [100, 0, 40]);
  // The sub-assembly turned a quarter about X: the face now looks along −Y.
  top.components[1].tf = rotation([0, 0, 0], [1, 0, 0], Math.PI / 2);
  syncAsmContext(top, flat(top), faces());
  near(ref.n, [0, -1, 0], 1e-12);
});

test("R-C2 three sub-assemblies down: the reference names the whole id path", () => {
  const x = part("X"), { doc: h, ref } = hostOn("a/b/c/x");
  const s3 = asm("S3", [comp("x", "X", translation([0, 0, 1]))], { X: P(x) });
  const s2 = asm("S2", [comp("c", "S3", translation([0, 0, 2]))], { S3: S(s3) });
  const s1 = asm("S1", [comp("b", "S2", translation([0, 0, 3]))], { S2: S(s2) });
  const top = asm("TOP", [comp("h1", "H"), comp("a", "S1", translation([0, 0, 4]))], { H: P(h), S1: S(s1) });
  const keys: string[] = [];
  const geo = faces();
  const spy: CtxGeoSource = { face: (k, f) => { keys.push(k); return geo.face(k, f); }, edges: geo.edges };
  syncAsmContext(top, flat(top), spy);
  assert.deepEqual(keys, ["S1/S2/S3/X"]);
  near(ref.p, [0, 0, 15]);
  // Moving the middle sub-assembly inside its parent moves the face.
  s2.components[0].tf = translation([0, 0, 12]);
  top.parts.S1.asm = s1;
  syncAsmContext(top, flat(top), faces());
  near(ref.p, [0, 0, 25]);
});

test("R-C3..C5 the part, the sub-assembly or the host gone: missing, the sketch stays, nothing throws", () => {
  const x = part("X"), { doc: h, ref } = hostOn("s1/x1");
  const sub = asm("SUB", [comp("x1", "X")], { X: P(x) });
  const top = asm("TOP", [comp("h1", "H"), comp("s1", "SUB", translation([0, 0, 10]))], { H: P(h), SUB: S(sub) });
  syncAsmContext(top, flat(top), faces());
  const was = [...ref.p];
  // C3: the child removed from the sub-assembly.
  sub.components = [];
  assert.deepEqual(syncAsmContext(top, flat(top), faces()), { changed: 0, missing: 1 });
  near(ref.p, was);
  // The child suppressed, or the whole sub-assembly suppressed: missing too.
  sub.components = [comp("x1", "X", IDENTITY, { suppressed: true })];
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  sub.components = [comp("x1", "X")];
  top.components[1].suppressed = true;
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  delete top.components[1].suppressed;
  // C4: the sub-assembly deleted, or replaced by one whose child has another id.
  const s1 = top.components.pop()!;
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  top.components.push(s1);
  top.parts.SUB = S(asm("SUB2", [comp("other", "X")], { X: P(x) }));
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  top.parts.SUB = S(sub);
  // C5: the host deleted (the part stays in the parts list).
  top.components.shift();
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  near(ref.p, was);
  // The face itself gone from the part.
  top.components.unshift(comp("h1", "H"));
  ref.face = "gone";
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  // A reference to the host itself (a part cannot stand on its own face through the assembly).
  ref.face = "top"; ref.comp = "h1";
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  near(ref.p, was);
});

test("R-C6 a face of a pattern instance inside a flattened document", () => {
  const x = part("X"), { doc: h, ref } = hostOn("p1~x1~1");
  const top = asm("TOP", [comp("h1", "H"), comp("x1", "X")], { H: P(h), X: P(x) });
  top.patterns = [{ id: "p1", name: "LocalLPattern1", kind: "linear", seeds: ["x1"], dir: { comp: "x1", face: "side" }, count: 3, spacing: 20 }];
  const ex = expandPatterns(top, () => ({ k: "plane", p: [0, 0, 0], n: [1, 0, 0] }));
  const inst = ex.doc.components.find(c => c.id === "p1~x1~1");
  assert.ok(inst);
  syncAsmContext(top, flattenSubs(ex.doc), faces());
  near(ref.p, [inst.tf[3], 0, 5]);
  assert.ok(Math.abs(inst.tf[3]) > 1);
  // The pattern made shorter: that instance is gone, the reference is missing and stays put.
  top.patterns[0].count = 1;
  const was = [...ref.p];
  assert.equal(syncAsmContext(top, expandPatterns(top, () => ({ k: "plane", p: [0, 0, 0], n: [1, 0, 0] })).doc, faces()).missing, 1);
  near(ref.p, was);
});

test("R-C7 two parts referencing each other settle in one pass", () => {
  const a = part("A", [square({ ctx: { comp: "b1", face: "top", host: "a1", p: [0, 0, 0], n: [0, 0, 1] } })]);
  const b = part("B", [square({ ctx: { comp: "a1", face: "top", host: "b1", p: [0, 0, 0], n: [0, 0, 1] } })]);
  const top = asm("TOP", [comp("a1", "A"), comp("b1", "B", translation([0, 0, 50]))], { A: P(a), B: P(b) });
  assert.equal(syncAsmContext(top, flat(top), faces()).changed, 2);
  assert.equal(syncAsmContext(top, flat(top), faces()).changed, 0);
});

test("R-C8 a face that gives no usable plane: missing in the assembly, E-FT-CTXPLANE on that feature only", async () => {
  const x = part("X"), { doc: h, ref } = hostOn("x1");
  const top = asm("TOP", [comp("h1", "H"), comp("x1", "X")], { H: P(h), X: P(x) });
  syncAsmContext(top, flat(top), faces());
  const was = [...ref.p];
  for (const bad of [{ k: "plane", p: [0, 0, NaN], n: [0, 0, 1] }, { k: "plane", p: [0, 0, 0], n: [0, 0, 0] }, { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 2 }] as Geo[]) {
    assert.equal(syncAsmContext(top, flat(top), faces({ X: { top: bad } })).missing, 1);
    near(ref.p, was);
  }
  // A transform with non-numbers on the component: missing too.
  top.components[1].tf = translation([NaN, 0, 0]);
  assert.equal(syncAsmContext(top, flat(top), faces()).missing, 1);
  assert.ok(!usablePlane({ p: [0, 0, 0], n: [1e-12, 0, 0] }));
  // A file holding a broken plane: that sketch and what stands on it fail, the rest of the part builds.
  const m = new Modeller(await occ());
  const broken: CtxRef = { comp: "x1", face: "top", host: "h1", p: [0, 0, 5], n: [0, 0, 0] };
  const d = part("H", [square({ std: "XY" }, "s0", "Sketch0"), { id: "e0", type: "extrude", name: "Base", sketch: "s0", op: "boss", end: "blind", depth: { v: 5 } },
    square({ ctx: broken }, "s1", "Sketch1"), { id: "e1", type: "extrude", name: "Boss", sketch: "s1", op: "boss", end: "blind", depth: { v: 5 } }]);
  let r = m.evaluate(d);
  assert.equal(r.statuses.find(s => s.id === "s1")?.code, "E-FT-CTXPLANE");
  assert.ok(r.statuses.find(s => s.id === "e0")?.ok);
  assert.ok(Math.abs(m.props(r.body!).volume - 500) < 1e-6);
  broken.p = [0, NaN, 5]; broken.n = [0, 0, 1];
  r = m.evaluate(d);
  assert.equal(r.statuses.find(s => s.id === "s1")?.code, "E-FT-CTXPLANE");
  // R-C9 opened alone, the stored plane builds as it was last seen.
  broken.p = [0, 0, 5];
  r = m.evaluate(d);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  assert.ok(Math.abs(m.props(r.body!).volume - 1000) < 1e-6);
});

test("R-C10 an assembly that holds itself through other files is refused", () => {
  const top = asm("TOP", [], {});
  const mid = asm("MID", [comp("t", "TOP")], { TOP: S(top) });
  const outer = asm("OUT", [comp("m", "MID")], { MID: S(mid) });
  assert.ok(holdsAssembly(outer, "TOP"));
  assert.ok(holdsAssembly(top, "TOP"));
  assert.ok(!holdsAssembly(outer, "OTHER"));
  // A chain too deep to follow counts as holding it (better refuse than loop).
  let deep = asm("D0", [], {});
  for (let i = 1; i < 40; i++) deep = asm(`D${i}`, [comp("c", "C")], { C: S(deep) });
  assert.ok(holdsAssembly(deep, "NOPE"));
});

test("R-C12 a converted edge of a part in a sub-assembly: its part's edges are kept and followed", () => {
  const line = (x: number) => ({ type: "line", start: [x, 0, 0] as V3, end: [x, 10, 0] as V3, mid: [x, 5, 0] as V3, closed: false });
  const ext: EdgeRef & { ctx: CtxEdge } = { faces: ["top", "side"], hint: [10, 5, 0], ctx: { comp: "s1/x1", host: "h1", label: "X", geo: line(10) } };
  const sk = square({ std: "XY" });
  sk.rels.push({ id: "r1", t: "fix", e: ["l2"], ext });
  const h = part("H", [sk]), x = part("X");
  const sub = asm("SUB", [comp("x1", "X", translation([10, 0, 0]))], { X: P(x) });
  const top = asm("TOP", [comp("h1", "H"), comp("s1", "SUB", translation([5, 0, 0]))], { H: P(h), SUB: S(sub) });
  assert.deepEqual([...ctxEdgeParts(top, flat(top))], ["SUB/X"]);
  const seen: CtxEdgeSeen[] = [{ faces: ["side", "top"], geo: line(0) }];
  const geo: CtxGeoSource = { face: () => undefined, edges: k => (k === "SUB/X" ? seen : undefined) };
  assert.equal(syncAsmContext(top, flat(top), geo).changed, 1);
  near(ext.ctx.geo.start, [15, 0, 0]);
  // The edge gone from the part: missing, the sketch keeps the last place.
  seen.length = 0;
  assert.equal(syncAsmContext(top, flat(top), geo).missing, 1);
  near(ext.ctx.geo.start, [15, 0, 0]);
});

test("R-C13 an in-context part inside a sub-assembly follows its neighbour in that sub-assembly", () => {
  const x = part("X"), { doc: h, ref } = hostOn("x1");
  const sub = asm("SUB", [comp("h1", "H"), comp("x1", "X", translation([0, 0, 20]))], { H: P(h), X: P(x) });
  const top = asm("TOP", [comp("s1", "SUB", translation([0, 0, 1000])), comp("s2", "SUB", translation([500, 0, 0]))], { SUB: S(sub) });
  const keys: string[] = [];
  syncAsmContext(top, flat(top), { face: (k, f) => { keys.push(k); return faces().face(k, f); }, edges: () => undefined });
  // Read once (both instances share the part), in the sub-assembly's own frame.
  assert.deepEqual(keys, ["SUB/X"]);
  near(ref.p, [0, 0, 25]);
  sub.components[1].tf = translation([0, 0, 40]);
  syncAsmContext(top, flat(top), faces());
  near(ref.p, [0, 0, 45]);
});

test("R-C14 sub-assemblies nested deeper than flattening goes: no crash, deep references left alone", () => {
  const x = part("X");
  let inner = asm("L0", [comp("x", "X")], { X: P(x) });
  for (let i = 1; i <= 12; i++) inner = asm(`L${i}`, [comp(`c${i}`, `L${i - 1}`, translation([0, 0, 1]))], { [`L${i - 1}`]: S(inner) });
  const path = Array.from({ length: 12 }, (_, i) => `c${12 - i}`).join("/") + "/x";
  const { doc: h, ref } = hostOn(`top/${path}`);
  const top = asm("TOP", [comp("h1", "H"), comp("top", "L12")], { H: P(h), L12: S(inner) });
  const r = syncAsmContext(top, flat(top), faces());
  assert.equal(r.changed, 0);
  assert.equal(r.missing, 1);
  near(ref.p, [0, 0, 0]);
});
