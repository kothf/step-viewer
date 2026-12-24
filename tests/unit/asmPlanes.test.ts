// The assembly's own planes (FR-ASM-044), rows A7 to A15 of /mnt/project-files/tests/planes-tests.md without the UI:
// where they stand, what they move with, and mates, mirrors and in-context sketches on them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ASM_HOME, placePlanes, planeHomes, planeRef, usersOf, worldRef } from "../../src/asm/planes";
import { solveAsm } from "../../src/asm/solveAsm";
import { expandPatterns, solveView } from "../../src/asm/patterns";
import { syncAsmContext } from "../../src/asm/ctxSync";
import { stepName } from "../../src/asm/steps";
import { IDENTITY, translation, rotation, compose, applyPoint } from "../../src/asm/math";
import { newPart } from "../../src/model/doc";
import type { AsmDoc, AsmPlane, AsmPlaneRef, Component, Mate, Tf } from "../../src/asm/types";
import type { Geo } from "../../src/asm/solver";
import type { PlaneHow } from "../../src/refPlane";

/** Every part is a 20 mm cube on the origin plane: top z = 20 up, bot z = 0 down, side x = 10. */
const G: Record<string, Geo> = {
  top: { k: "plane", p: [0, 0, 20], n: [0, 0, 1] }, bot: { k: "plane", p: [0, 0, 0], n: [0, 0, -1] }, side: { k: "plane", p: [10, 0, 10], n: [1, 0, 0] },
  bore: { k: "axis", p: [0, 0, 0], d: [0, 0, 1], r: 3 }, "@pl:f1": { k: "plane", p: [0, 0, 5], n: [0, 0, 1] },
  "@o:ZX": { k: "plane", p: [0, 0, 0], n: [0, 1, 0] },
};
const geo = (part: string, face: string): Geo | null => (part === ASM_HOME ? null : G[face] ?? null);
const comp = (id: string, tf: Tf = IDENTITY, fixed = false): Component => ({ id, name: id, part: "p", tf, ...(fixed ? { fixed } : {}) });
const asm = (components: Component[], planes: AsmPlane[] = [], mates: Mate[] = []): AsmDoc =>
  ({ schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 }, components, parts: { p: { name: "P", file: "P.mcadprt", doc: newPart("P") } }, planes, mates });
const ref = (c: string, face: string, how: PlaneHow, v?: number): AsmPlaneRef => ({ comp: c, face, how, ...(v !== undefined ? { v } : {}) });
const plane = (id: string, ...refs: AsmPlaneRef[]): AsmPlane => ({ id, name: id, refs });
const near = (a: readonly number[] | undefined, b: readonly number[], tol = 1e-6) => assert.ok(a && a.every((v, i) => Math.abs(v - b[i]) < tol), `${a} is not ${b}`);
const run = (doc: AsmDoc) => solveAsm({ doc, geo, size: 100 });

test("A5/A7 a plane on one component is that component's and moves with it", () => {
  const d = asm([comp("c1", translation([0, 0, 30]))], [plane("pl1", ref("c1", "top", "offset", 10))]);
  assert.equal(planeHomes(d).get("pl1"), "c1");
  near(placePlanes(d, geo).get("pl1")!.world!.o, [0, 0, 60]);
  d.components[0].tf = compose(rotation([0, 0, 0], [0, 1, 0], Math.PI / 2), translation([0, 0, 0]));
  const w = placePlanes(d, geo).get("pl1")!.world!;
  near(w.n, [1, 0, 0]); near(w.o, [30, 0, 0]);
});
test("Front goes along -Y, as in a part", () => {
  const d = asm([comp("c1")], [plane("a", ref(ASM_HOME, "@o:ZX", "offset", 10)), plane("b", ref("c1", "@o:ZX", "offset", 10))]);
  for (const id of ["a", "b"]) near(placePlanes(d, geo).get(id)!.world!.o, [0, -10, 0]);
});
test("A8 a face mated to a plane on another component follows it", () => {
  const m: Mate = { id: "m1", name: "Coincident1", type: "coincident", a: planeRef("pl1"), b: { comp: "c2", face: "bot" }, align: "anti" };
  const d = asm([comp("c1", IDENTITY, true), comp("c2", translation([3, 4, 90]))], [plane("pl1", ref("c1", "top", "offset", 10))], [m]);
  assert.equal(solveView(d).mates![0].a.comp, "c1");
  let r = run(d);
  assert.ok(r.ok && !r.missing.length);
  near(applyPoint(r.tfs.c2, [0, 0, 0]), [3, 4, 30]);
  assert.equal(r.dof.c2, 3);
  d.planes![0].refs[0].v = 25;
  r = run(d);
  near(applyPoint(r.tfs.c2, [0, 0, 0]), [3, 4, 45]);
});
test("A9 a face on the assembly's own Top plane", () => {
  const d = asm([comp("c1", translation([1, 2, 7]))], [], [{ id: "m", name: "m", type: "coincident", a: { comp: ASM_HOME, face: "@o:XY" }, b: { comp: "c1", face: "bot" }, align: "anti" }]);
  const r = run(d);
  assert.ok(r.ok);
  near(applyPoint(r.tfs.c1, [0, 0, 0]), [1, 2, 0]);
});
test("a mate on a mid plane between two components settles", () => {
  // c1 fixed, c2 free; the plane is midway between c1's top (z 20) and c3's bottom, and c3 is held 60 above by a distance.
  const d = asm([comp("c1", IDENTITY, true), comp("c2", translation([0, 0, 500])), comp("c3", translation([0, 0, 200]))],
    [plane("pl", ref("c1", "top", "mid"), ref("c3", "bot", "mid"))],
    [{ id: "h", name: "h", type: "distance", a: { comp: "c1", face: "top" }, b: { comp: "c3", face: "bot" }, value: 60, align: "anti" },
      { id: "m", name: "m", type: "coincident", a: planeRef("pl"), b: { comp: "c2", face: "bot" }, align: "aligned" }]);
  const r = run(d);
  assert.ok(r.ok);
  near(applyPoint(r.tfs.c3, [0, 0, 0]), [0, 0, 80], 1e-5);
  assert.ok(Math.abs(applyPoint(r.tfs.c2, [0, 0, 0])[2] - 50) < 1e-5, `${applyPoint(r.tfs.c2, [0, 0, 0])}`);
});
test("A10 mirror about the Right plane and about a plane of the assembly", () => {
  const d = asm([comp("c1", translation([30, 0, 0]))], [plane("pl", ref(ASM_HOME, "@o:YZ", "offset", 100))]);
  for (const [dir, x] of [[{ comp: ASM_HOME, face: "@o:YZ" }, -30], [planeRef("pl"), 170]] as const) {
    d.patterns = [{ id: "mi", name: "mi", kind: "mirror", seeds: ["c1"], dir, count: 2, spacing: 0, hands: { c1: { hand: "copy", axis: 0, at: [0, 0, 0] } } }];
    const e = expandPatterns(d, r => worldRef(d, geo, r, placePlanes(d, geo)));
    assert.deepEqual(e.bad, []);
    near(applyPoint(e.doc.components[1].tf, [0, 0, 0]), [x, 0, 0]);
  }
});
test("A11 a sketch in context on a plane of the assembly follows it", () => {
  const d = asm([comp("c1", IDENTITY, true)], [plane("pl1", ref("c1", "top", "offset", 10))]);
  const pd = newPart("Q");
  pd.features.push({ id: "s", type: "sketch", name: "Sketch1", plane: { ctx: { comp: ASM_HOME, face: "@pl:pl1", host: "q", p: [0, 0, 0], n: [0, 0, 1] } }, ents: [], rels: [], dims: [] });
  d.parts.q = { name: "Q", file: "Q.mcadprt", doc: pd };
  d.components.push({ id: "q", name: "Q<1>", part: "q", tf: IDENTITY, fixed: true });
  const r = syncAsmContext(d, d, { face: (p, f) => geo(p, f) ?? undefined, edges: () => undefined });
  assert.deepEqual([r.changed, r.missing], [1, 0]);
  near((pd.features[0] as unknown as { plane: { ctx: { p: number[] } } }).plane.ctx.p, [0, 0, 30]);
});
test("A13 a component's own planes, and those of a sub-assembly", () => {
  const sub = asm([comp("s1", translation([0, 0, 8]), true)], [plane("in", ref("s1", "top", "offset", 2))]);
  const d = asm([comp("c1", translation([0, 0, 40]))], [plane("a", ref("c1", "@pl:f1", "coincident")), plane("b", ref("S", "@pl:in", "offset", 1)), plane("c", ref("S", "@o:XY", "offset", 1))]);
  d.parts.sub = { name: "Sub", file: "", doc: newPart("x"), asm: sub };
  d.components.push({ id: "S", name: "Sub<1>", part: "sub", tf: translation([0, 0, 100]) });
  const at = placePlanes(d, geo);
  near(at.get("a")!.world!.o, [0, 0, 45]); near(at.get("b")!.world!.o, [0, 0, 131]); near(at.get("c")!.world!.o, [0, 0, 101]);
});
test("A15 a plane on something gone says so, and what stands on it is known", () => {
  const d = asm([comp("c1")], [plane("a", ref("gone", "top", "offset", 1)), plane("b", ref(ASM_HOME, "@pl:a", "offset", 1)), plane("c", ref(ASM_HOME, "@o:XY", "offset", 1))],
    [{ id: "m", name: "m", type: "coincident", a: planeRef("b"), b: { comp: "c1", face: "bot" } }]);
  const at = placePlanes(d, geo);
  assert.equal(at.get("a")!.error!.code, "E-PLN-GONE"); assert.equal(at.get("b")!.error!.code, "E-PLN-GONE"); assert.ok(at.get("c")!.world);
  assert.deepEqual(run(d).missing, ["m"]);
  const u = usersOf(d, r => r.comp === ASM_HOME && r.face === "@pl:a");
  assert.deepEqual([u.planes.map(p => p.id), u.mates, u.patterns], [["b"], ["m"], []]);
});
test("undo names what was done to a plane", () => {
  const a = asm([comp("c1")]), b: AsmDoc = { ...a, planes: [plane("Plane1", ref(ASM_HOME, "@o:XY", "offset", 1))] };
  delete a.planes;
  assert.deepEqual(stepName(a, b), { key: "Add {name}", params: { name: "Plane1" } });
  assert.deepEqual(stepName(b, { ...b, planes: [{ ...b.planes![0], hidden: true }] }), { key: "Hide {name}", params: { name: "Plane1" } });
  assert.deepEqual(stepName(b, { ...b, stdShown: ["XY"] }), { key: "Show {name}", params: { name: "Top (XY)" } });
});
