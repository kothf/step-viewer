// Toolbox round 7 (FR-ASM-028): Hammond transformers and chokes against their drawings: outside sizes and mounting holes of every model.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, fastenerPart, fastenerSizes, searchFasteners, sizeInSearch } from "../../src/asm/fasteners";
import { TRANSFORMER_KINDS, TRANSFORMER_TABLES, transformerNeeds } from "../../src/asm/transformers";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";
import { RU } from "../../src/i18n.ru";

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && !s.code), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok || s.code))}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax(), m = mod.props(r.body!), cls = new oc.BRepClass3d_SolidClassifier_2(r.body!.shape);
  const solid = (x: number, y: number, z: number) => { cls.Perform(new oc.gp_Pnt_3(x, y, z), 1e-6); return cls.State() === oc.TopAbs_State.TopAbs_IN; };
  return { v: m.volume, bodies: m.bodies, size: [q.X() - p.X(), q.Y() - p.Y(), q.Z() - p.Z()], mid: (p.X() + q.X()) / 2, lo: p.Z(), solid };
}
// The output transformers and chokes are in toolboxTransformers2.test.ts: the two files run beside each other.
const part = import.meta.url.includes("Transformers2") ? 1 : 0;
for (const [k, label] of TRANSFORMER_KINDS.filter(([k]) => +/^(trop|chok)/.test(k) === part)) test(`toolbox: ${label}: every model as big as its drawing, its holes open`, async () => {
  const sizes = fastenerSizes(k), seen = new Set<string>();
  for (const s of sizes) {
    const x = TRANSFORMER_TABLES[k][s].x, key = JSON.stringify(x);
    if (seen.has(key)) continue;
    seen.add(key);
    const b = await build(fastenerPart(k, s)), z = 0.4;
    assert.equal(b.bodies ?? 1, 1, `${s} is one body`);
    near(b.size[0], x.FlangeW, 0.03, `${s} across`);
    near(b.mid, x.HolePitch / 2, 0.02, `${s} stands in the middle of its holes`);
    if (x.StackH) {
      near(b.size[1], x.FlangeL, 0.03, `${s} long`); near(b.size[2], x.Total, 0.03, `${s} over the coil`);
      for (const px of [0, x.HolePitch]) for (const py of [0, x.HolePitchY]) assert.ok(!b.solid(px, py, 1) && !b.solid(px, py, x.StackH - 1) && b.solid(px, py + x.HoleDia / 2 + 0.1, 1), `${s}: hole at ${px}, ${py}`);
    } else if (x.CoreH) { near(b.size[1], x.FlangeL, 0.03, `${s} long`); near(-b.lo, Math.max(x.StudL, (x.Total - x.CoreH) / 2), 0.03, `${s} below the chassis`); }
    else { near(b.size[1], Math.max(x.Depth, x.FeetY ?? 0), 0.03, `${s} deep`); near(b.size[2], x.Height, 0.03, `${s} high`); near(b.lo, 0, 1e-3, `${s} on the chassis`); }
    if (x.SlotW) for (const px of [0, x.HolePitch]) for (const py of [0, x.HolePitchY]) for (const e of [-1, 1]) {
      assert.ok(!b.solid(px, py + e * (x.SlotL / 2 - 0.1), z) && b.solid(px, py + e * (x.SlotL / 2 + 0.1), z), `${s}: slot ${x.SlotL} long at ${px}, ${py}`);
      assert.ok(!b.solid(px + e * (x.SlotW / 2 - 0.1), py, z) && b.solid(px + e * (x.SlotW / 2 + 0.1), py, z), `${s}: slot ${x.SlotW} wide at ${px}, ${py}`);
      assert.ok(!b.solid(px, py, 5), `${s}: a screw reaches the slot`);
    }
    if (x.TapDia) for (const px of [0, x.HolePitch]) for (const py of [0, x.HolePitchY]) assert.ok(!b.solid(px, py, x.TapL - 0.5) && b.solid(px, py, x.TapL + 0.5) && b.solid(px + 3, py, 1), `${s}: insert at ${px}, ${py}`);
    if (x.HoleDia && !x.StackH) for (const px of [0, x.HolePitch]) assert.ok(!b.solid(px, x.HoleDia / 2 - 0.1, z) && b.solid(px, x.HoleDia / 2 + 0.1, z) && !b.solid(px, 0, 5), `${s}: hole at ${px}`);
    if (x.CoreH) for (const px of [0, x.HolePitch]) for (const py of [0, x.HolePitchY]) assert.ok(b.solid(px, py, -x.StudL + 0.5) && !b.solid(px + 3, py, -x.StudL + 0.5), `${s}: stud at ${px}, ${py}`);
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"), s);
  }
  const pd = fastenerPart(k, sizes[0]), last = sizes.at(-1)!;
  activate(pd, last);
  refreshExprs(pd);
  near((await build(pd)).v, (await build(fastenerPart(k, last))).v, 1, `${k} switched to ${last}`);
});

test("toolbox: transformers are listed, found by model and explained", () => {
  assert.equal(FASTENERS.filter(f => f.group === "Transformers").length, 15);
  for (const [k, label, , first] of TRANSFORMER_KINDS) {
    assert.ok(RU[label] && RU[label.replace(" transformer,", ",")] && TRANSFORMER_TABLES[k][first], k);
    for (const [s, r] of Object.entries(TRANSFORMER_TABLES[k])) assert.ok(r.src!.endsWith(s) && Object.values(r.x).every(v => v > 0) && RU[transformerNeeds(r)[0]], s);
  }
  assert.deepEqual(searchFasteners("1650n").map(f => [f.kind, sizeInSearch(f.kind, "1650n")]), [["tropx", "1650N"]]);
  assert.deepEqual(["290kx", "125fse", "1750x", "260g"].map(q => searchFasteners(q).map(f => f.kind)), [["trpl"], ["tropf"], ["tropl"], ["trpf"]]);
  assert.equal(searchFasteners("hammond").length, 14);
  assert.deepEqual(searchFasteners("193j").map(f => f.kind), ["chokx"]);
});
