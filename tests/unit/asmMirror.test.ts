// Mirror components (FR-ASM-022): instance placements, the opposite hand part and the kernel's mirror.
import { test } from "node:test";
import assert from "node:assert/strict";
import { expandPatterns, mirrorAxis, mirroredDoc, mirroredKey } from "../../src/asm/patterns";
import { applyPoint, compose, fromPose, reflection } from "../../src/asm/math";
import type { AsmDoc, Tf } from "../../src/asm/types";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt, V3 } from "../../src/model/types";
import { occ } from "./occ";

const close = (a: number, b: number, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const closeV = (a: V3, b: V3, tol = 1e-9) => a.forEach((v, i) => close(v, b[i], tol));
const det = (t: Tf) => t[0] * (t[5] * t[10] - t[6] * t[9]) - t[1] * (t[4] * t[10] - t[6] * t[8]) + t[2] * (t[4] * t[9] - t[5] * t[8]);

// An L outline: no mirror symmetry in XY, so a turned copy and an opposite hand differ.
const lSketch = (): SketchFeature => {
  const pts: [number, number][] = [[10, 0], [50, 0], [50, 10], [20, 10], [20, 30], [10, 30]];
  const ents: SkEnt[] = pts.map(([x, y], i) => ({ id: `p${i}`, t: "point", x, y }) as SkEnt);
  pts.forEach((_p, i) => ents.push({ id: `l${i}`, t: "line", a: `p${i}`, b: `p${(i + 1) % pts.length}` } as SkEnt));
  return { id: "s", type: "sketch", name: "s", plane: { std: "XY" }, ents, rels: [], dims: [] };
};
const part = (): PartDoc => ({ schema: 1, kind: "part", id: "pL", name: "Bracket", units: { length: "mm", decimals: 2 }, props: {}, rollback: null,
  features: [lSketch(), { id: "x", type: "extrude", name: "Extrude1", sketch: "s", op: "boss", end: "blind", depth: { v: 5 } } as Feature] });

const asm = (tf: Tf, hand: "copy" | "opposite"): AsmDoc => ({
  schema: 1, kind: "assembly", id: "a", name: "A", units: { length: "mm", decimals: 2 },
  parts: { k: { name: "Bracket", file: "Bracket.mcadprt", doc: part() } },
  components: [{ id: "c1", name: "Bracket<1>", part: "k", tf, fixed: true }],
  patterns: [{ id: "m", name: "MirrorComponents1", kind: "mirror", seeds: ["c1"], dir: { comp: "c1", face: "@o:YZ" }, count: 2, spacing: 0, hands: { c1: { hand, axis: 0, at: [30, 15, 2.5] } } }],
} as AsmDoc);
// The plane x = 100, normal +X, whatever the reference says.
const plane = () => ({ k: "plane" as const, p: [100, 0, 0] as V3, n: [1, 0, 0] as V3 });

test("mirror copy: same part, a turn (det +1), the part's middle lands on its mirror image", () => {
  const tf = fromPose([0, 0, 0], [0, 0, 0]);
  const e = expandPatterns(asm(tf, "copy"), plane);
  const inst = e.doc.components.find(c => c.id === "m~c1~1")!;
  assert.equal(inst.part, "k");
  close(det(inst.tf), 1, 1e-12);
  // at (30, 15, 2.5) → mirror about x = 100 → (170, 15, 2.5); the copy turns about the part's own YZ plane through at.
  closeV(applyPoint(inst.tf, [30, 15, 2.5]), [170, 15, 2.5]);
  closeV(applyPoint(inst.tf, [50, 0, 0]), [190, 0, 0]);
  assert.ok(inst.fixed);
});

test("mirror opposite hand: a mirrored part, placed as the true mirror image", () => {
  const tf = fromPose([5, -3, 7], [0, 0, 30]);
  const e = expandPatterns(asm(tf, "opposite"), plane);
  const inst = e.doc.components.find(c => c.id === "m~c1~1")!;
  assert.equal(inst.part, mirroredKey("k", 0));
  assert.equal(e.doc.parts[inst.part].name, "Bracket (mirrored)");
  assert.ok(!("k~m0" in asm(tf, "opposite").parts), "the saved document keeps no mirrored part");
  close(det(inst.tf), 1, 1e-12);
  // The mirrored part's point S0·x placed by the instance = M·T·x for any x.
  const M = reflection([100, 0, 0], [1, 0, 0]);
  for (const x of [[10, 0, 0], [50, 10, 5], [20, 30, 0]] as V3[]) closeV(applyPoint(inst.tf, [-x[0], x[1], x[2]]), applyPoint(compose(M, tf), x), 1e-9);
  const d = e.doc.parts[inst.part].doc;
  assert.equal(d.features.at(-1)!.type, "scale");
  assert.equal(d.id, "pL~m0");
});

test("mirror axis: the part axis nearest the plane normal", () => {
  assert.equal(mirrorAxis(fromPose([0, 0, 0], [0, 0, 90]), [1, 0, 0]), 1);
  assert.equal(mirrorAxis(fromPose([0, 0, 0], [0, 0, 0]), [0, 0, 1]), 2);
});

test("kernel: a per-axis scale of −1 mirrors the bodies and keeps face names", async () => {
  const m = new Modeller(await occ());
  const src = part(), r0 = m.evaluate(src);
  const md = mirroredDoc(src, 0), r = m.evaluate(md);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const p0 = m.props(r0.body!), p = m.props(r.body!);
  // L area = 40·10 + 10·20 = 600, depth 5 → 3000 mm³; centroid x mirrored.
  close(p.volume, 3000, 1e-6);
  close(p0.volume, 3000, 1e-6);
  close(p.com[0], -p0.com[0], 1e-6);
  close(p.com[1], p0.com[1], 1e-6);
  assert.deepEqual([...r.body!.names].sort(), [...r0.body!.names].sort());
  const bad = m.evaluate({ ...src, features: [...src.features, { id: "k", type: "scale", name: "S", bodies: [], about: "origin", axes: true, factor: { v: 1 }, fx: { v: -1 }, fy: { v: -1 }, fz: { v: 1 } } as Feature] });
  assert.equal(bad.statuses.at(-1)!.code, "E-BDY-SCALE");
});
