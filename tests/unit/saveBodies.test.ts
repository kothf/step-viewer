// Save bodies: each solid body of a multibody part becomes a part file, with an assembly that refers to them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import { occ } from "./occ";
import { memDir } from "../../src/asm/refs";
import { packPart, unpackPart } from "../../src/model/file";
import { unpackAsm } from "../../src/asm/file";
import { newPart } from "../../src/model/doc";
import { bodyPart, freeNames, nameProblem, safeName, saveBodiesInto, type BodyOut } from "../../src/model/saveBodies";

const rect = (id: string, w: number, h: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  return {
    id, type: "sketch", name: id, plane: { std: "XY" }, rels: [], dims: [],
    ents: [P("1", -w / 2, -h / 2), P("2", w / 2, -h / 2), P("3", w / 2, h / 2), P("4", -w / 2, h / 2),
      { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
      { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` }],
  };
};
const buf = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const steel = { name: "Steel", density: 7.85 } as never, alu = { name: "Aluminium", density: 2.7 } as never;

/** A 100 × 60 × 20 block split at x = 0 into two 50 × 60 × 20 bodies; the second has its own material. */
async function splitBlock() {
  const m = new Modeller(await occ());
  const src: PartDoc = {
    schema: 1, kind: "part", id: "src", name: "Block", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, material: steel,
    features: [rect("s", 100, 60), { id: "x", type: "extrude", name: "Extrude1", sketch: "s", op: "boss", end: "blind", depth: { v: 20 } },
      { id: "b", type: "bsplit", name: "Split1", plane: { std: "YZ" }, bodies: [] }] as Feature[],
  };
  const r = m.evaluate(src);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const list = (m as unknown as { bodyList(b: unknown): unknown[] }).bodyList(r.body);
  assert.equal(list.length, 2);
  const bodies: BodyOut[] = list.map((b, i) => ({ key: `k${i}`, name: i ? "Right half" : "Left half", brep: m.brepText(b as never).brep, ...(i ? { material: alu } : {}) }));
  return { m, src, bodies };
}

test("two halves of a block become two part files of 60,000 mm³ each and an assembly that holds both in place", async () => {
  const { m, src, bodies } = await splitBlock();
  const dir = memDir();
  const out = await saveBodiesInto(dir, src, bodies, "Block", "test");
  assert.deepEqual([...dir.files.keys()].sort(), ["Block.mcadasm", "Left half.mcadprt", "Right half.mcadprt"]);
  assert.deepEqual(out.parts, ["Left half.mcadprt", "Right half.mcadprt"]);
  assert.equal(out.asm, "Block.mcadasm");
  assert.deepEqual(out.renamed, []);
  let total = 0;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const f of out.parts) {
    const pd = await unpackPart(buf(dir.files.get(f)!));
    const r = m.evaluate(pd);
    assert.deepEqual(r.statuses.filter(s => !s.ok), []);
    const p = m.props(r.body!);
    assert.ok(Math.abs(p.volume - 60000) < 1e-3, `${f}: ${p.volume}`);
    assert.equal(p.bodies, 1);
    total += p.volume;
    for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p.box![0][a]); hi[a] = Math.max(hi[a], p.box![1][a]); }
    assert.equal(pd.material?.name, f.startsWith("Right") ? "Aluminium" : "Steel");
    assert.equal(pd.units.length, "mm");
  }
  assert.ok(Math.abs(total - 120000) < 1e-3);
  // The bodies stay where they were: together they fill the block's box.
  assert.deepEqual(lo.map(v => Math.round(v * 1e6) / 1e6), [-50, -30, 0]);
  assert.deepEqual(hi.map(v => Math.round(v * 1e6) / 1e6), [50, 30, 20]);
  const asm = await unpackAsm(buf(dir.files.get("Block.mcadasm")!));
  assert.equal(asm.components.length, 2);
  assert.ok(asm.components.every(c => c.fixed && c.tf.join() === [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0].join()));
  assert.deepEqual(Object.values(asm.parts).map(e => e.link?.path).sort(), ["Left half.mcadprt", "Right half.mcadprt"]);
});

test("another document's file in the folder is kept, and no assembly is written unless asked for", async () => {
  const { src, bodies } = await splitBlock();
  const dir = memDir();
  const other = await packPart(newPart("Left half"), "test");
  dir.files.set("Left half.mcadprt", other);
  dir.files.set("Block.mcadasm", new Uint8Array([1, 2, 3]));
  const out = await saveBodiesInto(dir, src, bodies, "Block", "test");
  assert.equal(dir.files.get("Left half.mcadprt"), other);
  assert.deepEqual(dir.files.get("Block.mcadasm"), new Uint8Array([1, 2, 3]));
  assert.deepEqual(out.parts, ["Left half (2).mcadprt", "Right half.mcadprt"]);
  assert.equal(out.asm, "Block (2).mcadasm");
  assert.deepEqual(out.renamed.map(r => r.to).sort(), ["Block (2).mcadasm", "Left half (2).mcadprt"]);
  const dir2 = memDir();
  const only = await saveBodiesInto(dir2, src, [bodies[1]], null, "test");
  assert.deepEqual([...dir2.files.keys()], ["Right half.mcadprt"]);
  assert.equal(only.asm, "");
  assert.equal(only.doc, null);
});

test("names: unsafe characters, empty and repeated names are refused or made distinct", () => {
  assert.equal(safeName(" a/b:c. "), "a_b_c");
  assert.equal(nameProblem("  ", []), "Type a name.");
  assert.ok(nameProblem("a/b", []).startsWith("Leave out"));
  assert.equal(nameProblem("Plate", ["plate "]), "Another body has this name.");
  assert.equal(nameProblem("Plate", ["Pin"]), "");
  assert.deepEqual(freeNames(["Body", "body", "", "a?b"]), ["Body", "body (2)", "Body3", "a_b"]);
  const pd = bodyPart({ ...newPart("Src"), color: [1, 0, 0] }, { key: "k", name: "P", brep: "x", color: [0, 1, 0] });
  assert.deepEqual(pd.color, [0, 1, 0]);
  assert.equal(pd.features.length, 1);
});
