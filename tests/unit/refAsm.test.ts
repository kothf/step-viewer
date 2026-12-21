// References stress test, assemblies (2026-12-21): four parts from the fixture macros mated face to face, edge and
// vertex across parts. Then every part's sketches are drawn again (all face names gone, the topological naming
// problem), a size changes, a mated feature is deleted: the mates must find their faces again by place and leave
// the assembly where it was, and a reference whose face is really gone must stay missing, not jump to a neighbour.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AsmDoc, Mate, MateType } from "../../src/asm/types";
import type { PartDoc } from "../../src/model/types";
import type { Geo } from "../../src/asm/solver";
import { partRefs } from "../../src/asm/refGeo";
import { analyzeMesh } from "../../src/topology";
import { followMateRefs, refDistance, seenOf } from "../../src/asm/mateRefind";
import { kernel, fromMacro, redrawn, setVar, appBuild } from "./refLib";
import { buildAsmNode } from "./asmHost";
// @ts-expect-error plain module
import { PARTS } from "../fixtures/refs/parts.mjs";

type V = [number, number, number];
const I: number[] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

async function part(name: string): Promise<PartDoc> {
  const p = (PARTS as { name: string; template: string; vals: Record<string, number> }[]).find(x => x.name === name)!;
  return (await appBuild((await fromMacro(p.template, p.name, p.vals)).doc)).doc;
}
async function refsOf(doc: PartDoc): Promise<Map<string, Geo>> {
  const m = await kernel();
  const r = m.evaluate(doc);
  assert.ok(r.body, `${doc.name} builds`);
  return partRefs(analyzeMesh(m.mesh(r.body!, doc.name, [0.7, 0.7, 0.7]) as never), r.body!.names, q => q, v => v);
}
/** The one reference that fits: refs are picked by where they are, since feature ids differ per run. */
function pick(g: Map<string, Geo>, what: string, fits: (k: string, h: any) => boolean): string {
  const all = [...g].filter(([k, h]) => fits(k, h)).map(([k]) => k);
  assert.equal(all.length, 1, `${what}: ${all.length} fit (${all.slice(0, 6).join(", ")})`);
  return all[0];
}
const near = (a: number, b: number, t = 1e-3) => Math.abs(a - b) <= t;
const plane = (n: V, at: (p: V) => boolean) => (k: string, h: any) =>
  !k.startsWith("@") && h.k === "plane" && near(h.n[0], n[0]) && near(h.n[1], n[1]) && near(h.n[2], n[2]) && at(h.p);
const axis = (d: V, r: number, at: (p: V) => boolean) => (k: string, h: any) =>
  !k.startsWith("@") && h.k === "axis" && near(Math.abs(h.d[0] * d[0] + h.d[1] * d[1] + h.d[2] * d[2]), 1) && near(h.r, r) && at(h.p);

const mate = (id: string, type: MateType, a: [string, string], b: [string, string], o: Partial<Mate> = {}): Mate =>
  ({ id, name: id, type, a: { comp: a[0], face: a[1] }, b: { comp: b[0], face: b[1] }, ...o } as Mate);

async function setUp() {
  const docs = { plate: await part("Plate A"), housing: await part("Housing A"), flange: await part("Flange A"), shaft: await part("Shaft A") };
  const P = await refsOf(docs.plate), H = await refsOf(docs.housing), F = await refsOf(docs.flange), S = await refsOf(docs.shaft);
  const zAt = (z: number) => (p: V) => near(p[2], z);
  const onZ = (p: V) => near(p[0], 0) && near(p[1], 0);
  const r = {
    plateTop: pick(P, "plate top", plane([0, 0, 1], zAt(12))),
    plateX: pick(P, "plate +X side", plane([1, 0, 0], p => near(p[0], 60))),
    plateY: pick(P, "plate +Y side", plane([0, 1, 0], p => near(p[1], 40))),
    plateBore: pick(P, "plate bore", axis([0, 0, 1], 5.5, onZ)),
    houseBottom: pick(H, "housing bottom", plane([0, 0, -1], zAt(0))),
    houseX: pick(H, "housing +X side", plane([1, 0, 0], p => near(p[0], 50))),
    houseFloor: pick(H, "housing inner floor", plane([0, 0, 1], zAt(4))),
    // The corner of the housing's +Y side and its +X side's fillet ends: a vertex on the top rim, +Y side.
    flangeBottom: pick(F, "flange bottom", plane([0, 0, -1], zAt(0))),
    flangeBore: pick(F, "flange bore", axis([0, 0, 1], 8, onZ)),
    hubTop: pick(F, "hub top", plane([0, 0, 1], zAt(30))),
    shaftBig: pick(S, "shaft Ø24", axis([0, 1, 0], 12, p => near(p[0], 0) && near(p[2], 0))),
    shaftEnd: pick(S, "shaft end", plane([0, -1, 0], p => near(p[1], 0))),
    keyFlat: pick(S, "keyway floor", plane([1, 0, 0], p => near(p[0], 9))),
  };
  // A vertex mate: the top corner of the housing's +X wall where its R8 corner fillet starts (3 faces meet there).
  const vy = [...H].filter(([k, h]) => k.startsWith("@v:") && k.includes(r.houseX) && h.k === "point" && h.p[2] > 49);
  assert.ok(vy.length >= 1, "a vertex on the housing's +X side at the top");
  const houseCorner = vy.sort((a, b) => (b[1] as any).p[1] - (a[1] as any).p[1])[0][0];
  // An edge mate: the hub top's round edge, where the Ø46 top meets the R2 fillet.
  const hubEdge = pick(F, "hub top rim", (k, h) => k.startsWith("@e:") && k.includes(r.hubTop) && h.k === "axis" && near(h.r, 23));
  const doc: AsmDoc = {
    schema: 1, kind: "assembly", id: "refasm", name: "Reference stack", units: "mm",
    components: [
      { id: "P", name: "Plate", part: "plate", tf: I, fixed: true },
      { id: "H", name: "Housing", part: "housing", tf: I },
      { id: "F", name: "Flange", part: "flange", tf: I },
      { id: "S", name: "Shaft", part: "shaft", tf: I },
    ],
    parts: Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, { name: d.name, file: `${d.name}.mcadprt`, doc: d }])),
    mates: [
      mate("Housing on plate", "coincident", ["P", r.plateTop], ["H", r.houseBottom], { align: "anti" }),
      mate("Housing flush +X", "coincident", ["P", r.plateX], ["H", r.houseX], { align: "aligned" }),
      mate("Housing corner on +Y", "coincident", ["P", r.plateY], ["H", houseCorner]),
      mate("Flange on floor", "coincident", ["H", r.houseFloor], ["F", r.flangeBottom], { align: "anti" }),
      mate("Flange over bore", "concentric", ["P", r.plateBore], ["F", r.flangeBore]),
      mate("Shaft in flange", "concentric", ["F", r.flangeBore], ["S", r.shaftBig]),
      mate("Shaft on hub", "coincident", ["F", r.hubTop], ["S", r.shaftEnd], { align: "anti" }),
      mate("Hub rim round shaft", "concentric", ["F", hubEdge], ["S", r.shaftBig]),
      mate("Key flat along +X", "parallel", ["H", r.houseX], ["S", r.keyFlat]),
    ],
  } as unknown as AsmDoc;
  return { doc, r };
}

const build = (d: AsmDoc) => buildAsmNode(d, { interference: false, touch: false });
const placeOff = (a: Record<string, number[]>, b: Record<string, number[]>) =>
  Math.max(...Object.keys(a).map(k => Math.max(...a[k].map((x, i) => Math.abs(x - b[k][i])))));

test("R-A1..A4 mates across four parts find their faces again after the parts are drawn again", async () => {
  const { doc } = await setUp();
  const first = await build(doc);
  assert.deepEqual(first.info.problems, [], "the stack mates hold");
  assert.deepEqual(first.info.refound, []);
  const tfs = first.tfs;
  // Where the parts sit: housing on the plate, flush at +X, its +X wall's top corner (where the R8 fillet starts, y 27) on the plate's +Y side; flange on the floor over the bore.
  const at = (id: string) => [tfs[id][3], tfs[id][7], tfs[id][11]];
  assert.ok(near(at("H")[2], 12, 1e-4) && near(at("H")[0], 10, 1e-4) && near(at("H")[1], 13, 1e-4), `housing at ${at("H")}`);
  assert.ok(near(at("F")[2], 16, 1e-4), `flange at ${at("F")}`);
  // Every reference keeps where it was seen.
  for (const m of first.mates!) for (const ref of [m.a, m.b]) assert.ok(ref.g, `${m.name}: ${ref.face} has no g`);

  // R-A2: every sketch of every part drawn again. All side faces get new names.
  const again: AsmDoc = JSON.parse(JSON.stringify(doc));
  again.mates = JSON.parse(JSON.stringify(first.mates));
  again.components = again.components.map(c => ({ ...c, tf: tfs[c.id] }));
  for (const k of Object.keys(again.parts)) again.parts[k].doc = (await appBuild(redrawn(again.parts[k].doc as PartDoc))).doc;
  const gone = again.mates!.flatMap(m => [m.a, m.b]).filter(x => x.face.includes(":side:")).length;
  assert.ok(gone >= 5, `${gone} references named after sketch curves`);
  const second = await build(again);
  assert.deepEqual(second.info.problems, [], "the mates hold after the redraw");
  assert.ok(second.info.refound.length >= 4, `found again: ${second.info.refound.join(", ")}`);
  // Round faces are read off the display mesh, which a redrawn part meshes a little differently: a few µm.
  assert.ok(placeOff(second.tfs, tfs) < 0.02, `parts moved by ${placeOff(second.tfs, tfs)} mm`);

  // R-A3: the housing grows 10 mm wider; the mates still hold and its +X side stays flush with the plate's.
  const wider: AsmDoc = JSON.parse(JSON.stringify(again));
  wider.mates = second.mates;
  wider.parts.housing.doc = (await appBuild(setVar(wider.parts.housing.doc as PartDoc, "W", 110))).doc;
  const third = await build(wider);
  assert.deepEqual(third.info.problems, [], "the mates hold after a size change");
  assert.ok(near(third.tfs.H[3], 5, 1e-4), `housing x ${third.tfs.H[3]} (flush at +X)`);
});

test("R-A5 a mated face that is really gone stays missing and is not put on a neighbour", async () => {
  const { doc } = await setUp();
  const first = await build(doc);
  const d: AsmDoc = JSON.parse(JSON.stringify(doc));
  d.mates = first.mates;
  d.components = d.components.map(c => ({ ...c, tf: first.tfs[c.id] }));
  const pd = d.parts.plate.doc as PartDoc;
  const bore = pd.features.find(f => f.name === "Bore")!;
  assert.ok(bore, "the plate has a Bore feature");
  pd.features = pd.features.filter(f => f.id !== bore.id && !JSON.stringify(f).includes(`"${bore.id}`));
  const r = await build(d);
  assert.deepEqual(r.info.problems.map(p => `${p.mate} ${p.why}`), ["Flange over bore missing"]);
  assert.ok(!r.info.refound.includes("Flange over bore"), "not found on a corner hole or a fillet");
});

test("R-A6 the follow rules: unique, two alike, too far, another radius, one face for two mates", () => {
  const P = (n: V, p: V): Geo => ({ k: "plane", p, n } as Geo);
  const A = (p: V, r: number): Geo => ({ k: "axis", p, d: [0, 0, 1], r } as Geo);
  const ref = (face: string, g: Geo) => ({ comp: "X", face, g: seenOf(g)! });
  const doc = (refs: { comp: string; face: string; g: any }[]) => ({ mates: refs.map((a, i) => ({ id: `m${i}`, name: `m${i}`, type: "coincident", a, b: { comp: "Y", face: "f" } })) }) as unknown as AsmDoc;
  // A plane moved 2 mm: found.
  let d = doc([ref("old", P([0, 0, 1], [0, 0, 10]))]);
  let r = followMateRefs(d, new Set(["X"]), new Map([["new", P([0, 0, 1], [0, 0, 12])], ["other", P([0, 0, 1], [0, 0, 40])]]), 100);
  assert.deepEqual(r.found, ["m0"]); assert.equal(d.mates![0].a.face, "new");
  // Two holes as near as each other: no guess.
  d = doc([ref("hole", A([0, 0, 0], 5))]);
  r = followMateRefs(d, new Set(["X"]), new Map([["h1", A([3, 0, 0], 5)], ["h2", A([-3, 0, 0], 5)]]), 100);
  assert.deepEqual(r.found, []); assert.equal(d.mates![0].a.face, "hole");
  // Too far (over a quarter of the part's size): left missing.
  d = doc([ref("hole", A([0, 0, 0], 5))]);
  r = followMateRefs(d, new Set(["X"]), new Map([["h1", A([30, 0, 0], 5)]]), 100);
  assert.deepEqual(r.found, []);
  // Another radius (a Ø11 bore is not a Ø6.6 hole): left missing.
  d = doc([ref("hole", A([0, 0, 0], 5.5))]);
  r = followMateRefs(d, new Set(["X"]), new Map([["h1", A([0, 0, 0], 3.3)]]), 100);
  assert.deepEqual(r.found, []);
  // A name another reference still holds is not taken.
  d = doc([ref("gone", P([0, 0, 1], [0, 0, 10])), { comp: "X", face: "kept", g: seenOf(P([0, 0, 1], [0, 0, 11]))! }]);
  r = followMateRefs(d, new Set(["X"]), new Map([["kept", P([0, 0, 1], [0, 0, 11])]]), 100);
  assert.deepEqual(r.found, []);
  // Two mates on one face both follow it (the second must not see the new name as taken).
  d = doc([ref("side", P([1, 0, 0], [50, 0, 0])), ref("side", P([1, 0, 0], [50, 0, 0]))]);
  r = followMateRefs(d, new Set(["X"]), new Map([["side2", P([1, 0, 0], [50, 0, 0])]]), 100);
  assert.deepEqual(r.found, ["m0", "m1"]); assert.deepEqual(d.mates!.map(m => m.a.face), ["side2", "side2"]);
  assert.equal(refDistance(seenOf(P([0, 0, 1], [0, 0, 0]))!, P([0, 0, -1], [0, 0, 0])), null, "a face turned round is another face");
});
