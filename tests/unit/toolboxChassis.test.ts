// Toolbox round 8 (FR-ASM-028): switches, knobs, lamps, meters, can capacitors, heatsinks and toroids against their
// drawings: outside sizes, mounting holes, bushes and shafts of every size.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, fastenerPart, fastenerSizes, searchFasteners, sizeInSearch } from "../../src/asm/fasteners";
import { CHASSIS_INSIDE, CHASSIS_KINDS, CHASSIS_TABLES, chassisNeeds, type ChassisKind } from "../../src/asm/chassisParts";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";
import { RU } from "../../src/i18n.ru";

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && (!s.code || s.code === "suppressed")), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok))}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax(), m = mod.props(r.body!), cls = new oc.BRepClass3d_SolidClassifier_2(r.body!.shape);
  const solid = (x: number, y: number, z: number) => { cls.Perform(new oc.gp_Pnt_3(x, y, z), 1e-6); return cls.State() === oc.TopAbs_State.TopAbs_IN; };
  return { v: m.volume, bodies: m.bodies ?? 1, lo: [p.X(), p.Y(), p.Z()], hi: [q.X(), q.Y(), q.Z()], solid };
}
type B = Awaited<ReturnType<typeof build>>;
const span = (b: B, i: number) => b.hi[i] - b.lo[i];
/** A round hole Ø d along Z at (x, y), open from z to z + h; `out` = material just outside it on +Y. */
const hole = (b: B, x: number, y: number, d: number, z: number, what: string) => { for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(!b.solid(x + i * (d / 2 - 0.08), y + j * (d / 2 - 0.08), z), `${what}: open ${i}, ${j}`); };
const shaft = (b: B, x: number, y: number, d: number, z: number, what: string) => assert.ok(b.solid(x - d / 2 + 0.08, y, z) && !b.solid(x - d / 2 - 0.08, y, z), `${what}: Ø${d}`);

/** What each kind must be like, from its table (which is the maker's drawing). */
const LIKE: Record<ChassisKind, (b: B, x: Record<string, number>, s: string, D: number) => void> = {
  rocker: (b, x, s) => { near(b.hi[2], x.RockerH, 0.02, `${s} rocker`); near(-b.lo[2], x.TermL, 0.02, `${s} behind`); near(span(b, 0), Math.max(x.FlangeW, x.CutW + 1.4), 0.02, s); near(span(b, 1), x.FlangeH, 0.02, s); assert.ok(x.BodyW < x.CutW && x.BodyH < x.CutH && x.FlangeW > x.CutW && x.FlangeH > x.CutH, `${s}: body through the cut-out, bezel over it`); },
  rockr: (b, x, s, D) => { near(b.hi[2], x.RockerH, 0.02, s); near(-b.lo[2], x.TermL, 0.02, s); near(span(b, 1), x.FlangeDia, 0.02, s); assert.ok(x.BodyDia < D && x.CutKeyR > D / 2); },
  rockrn: (b, x, s, D) => { near(b.hi[2], x.RockerH, 0.02, s); near(-b.lo[2], x.TermL, 0.02, s); near(span(b, 0), x.NutDia, 0.02, s); assert.ok(x.ThreadDia < D); shaft(b, 0, 0, x.ThreadDia, -1.5, s); },
  toggle12: (b, x, s, D) => { near(b.hi[2], x.TermL, 0.02, s); near(-b.lo[2], x.BushL + x.LeverL, 0.02, s); near(span(b, 0), x.BodyW, 0.02, s); near(span(b, 1), x.BodyH, 0.02, s); shaft(b, 0, 0, x.BushDia, -5, s); assert.ok(x.BushDia < D && !b.solid(0, x.BushDia / 2 - 0.4, -5) && !b.solid(0, D / 2 - (D - x.CutTooth) + 0.05, -5), `${s}: the panel's tooth goes in the key way`); },
  togmil: (b, x, s, D) => { near(b.hi[2], x.TermL, 0.02, s); near(-b.lo[2], x.BushL + x.LeverL, 0.02, s); near(span(b, 0), x.BodyW, 0.02, s); near(span(b, 1), x.BodyH, 0.02, s); shaft(b, 0, 0, x.BushDia, -5, s); assert.ok(x.BushDia < D); },
  footsw: (b, x, s, D) => { near(b.hi[2], x.BodyD, 0.02, s); near(-b.lo[2], x.BushL + x.ButtonL, 0.02, s); near(span(b, 0), x.TotalW, 0.02, s); assert.ok(x.BushDia < D); shaft(b, 0, 0, x.BushDia, -3, s); shaft(b, 0, 0, x.ButtonDia, -x.BushL - x.ButtonL + 1, s); },
  pbv: (b, x, s, D) => { near(b.hi[2], x.ButtonH, 0.02, s); near(-b.lo[2], x.TermL, 0.02, s); near(span(b, 0), x.FlangeDia, 0.02, s); shaft(b, 0, 0, x.ThreadDia, -3, s); assert.ok(x.ThreadDia <= D); if (x.CutFlat < D) assert.ok(!b.solid(0, x.CutFlat / 2, -3) && b.solid(0, x.CutFlat / 2 - 0.3, -3), `${s}: flats`); },
  pb22: (b, x, s, D) => { near(b.hi[2], x.HeadH, 0.02, s); near(-b.lo[2], x.BehindL, 0.02, s); near(span(b, 0), x.BodyW, 0.02, s); near(span(b, 1), x.BodyH, 0.02, s); assert.ok(x.NeckDia < D); },
  selector: (b, x, s, D) => { near(b.hi[2], x.TermL, 0.02, s); near(-b.lo[2], x.ShaftL, 0.02, s); near(span(b, 0), x.BodyDia, 0.02, s); shaft(b, 0, 0, x.BushDia, -5, s); shaft(b, 0, 0, x.ShaftDia, -20, s); shaft(b, 0, -9.5, x.KeyDia, -1, `${s} pin`); assert.ok(x.BushDia <= D + 0.05); },
  encoder: (b, x, s) => { near(-b.lo[2], x.ShaftL, 0.02, s); near(b.hi[2], x.BodyD, 0.02, s); near(span(b, 0), x.BodyW, 0.02, s); near(-b.lo[1], x.TermY, 0.02, s); shaft(b, 0, 0, x.ShaftDia, -x.ShaftL + 1, s); assert.ok(!b.solid(0, x.ShaftDia / 2 - x.FlatH - 0.1, -x.ShaftL + 1) && b.solid(0, x.ShaftDia / 2 - x.FlatH + 0.1, -x.ShaftL + 1), `${s}: flat`); },
  knobkn: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.hi[2], x.Height, 0.02, s); near(b.lo[2], 0, 0.01, s); hole(b, 0, 0, x.BoreDia, x.BoreH - 0.2, s); shaft(b, 0, 0, x.EndDia, 0.5, s); assert.ok(b.solid(0, 0, x.BoreH + 0.2), `${s}: blind bore`); },
  knobkl: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.hi[2], x.Height, 0.02, s); hole(b, 0, 0, x.BoreDia, x.BoreH - 0.2, s); shaft(b, 0, 0, x.GripDia, 8, s); },
  knobpka: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.hi[2], x.Height, 0.02, s); hole(b, 0, 0, x.BoreDia, x.BoreH - 0.2, s); },
  knobpkj: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(span(b, 1), x.PointerL, 0.02, s); near(b.hi[2], x.Height, 0.02, s); hole(b, 0, 0, x.BoreDia, x.BoreH - 0.2, s); },
  knobpkn: (b, x, s) => { near(span(b, 0), x.Dia, 0.4, s); near(b.hi[2], x.Height, 0.02, s); hole(b, 0, 0, x.BoreDia, x.BoreH - 0.2, s); },
  dial: (b, x, s) => { near(b.hi[2], x.Height, 0.02, s); near(span(b, 0), x.Dia, 0.02, s); hole(b, 0, 0, x.ShaftDia, 12, s); },
  lamp: (b, x, s, D) => { near(b.hi[2], x.LensH, 0.02, s); near(-b.lo[2], x.BodyL + 12, 0.02, s); near(span(b, 1), x.FlangeDia, 0.02, s); assert.ok(x.BodyDia < D && x.FlangeDia > D); },
  meter4: (b, x, s, D) => { near(b.hi[2], x.FrontH, 0.02, s); near(span(b, 0), x.FlangeW, 0.02, s); near(span(b, 1), x.FlangeH, 0.02, s); near((b.hi[1] + b.lo[1]) / 2, x.CentreY, 0.02, s); near(-b.lo[2], x.BarrelL + 12.7, 0.02, s); assert.ok(x.BarrelDia < D); for (const i of [1, -1]) for (const j of [1, -1]) shaft(b, (i * x.StudX) / 2, x.CentreY + (j * x.StudY) / 2, x.StudDia, -x.StudL + 0.5, `${s} stud`); shaft(b, 0, 0, x.BarrelDia, -20, s); },
  meter2: (b, x, s, D) => { near(b.hi[2], x.FrontH, 0.02, s); near(span(b, 0), x.FlangeW, 0.02, s); near(span(b, 1), x.FlangeH, 0.02, s); assert.ok(x.BarrelDia < D); for (const i of [1, -1]) shaft(b, (i * x.StudX) / 2, x.StudY, x.StudDia, -x.StudL + 0.5, `${s} stud`); },
  can: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.hi[2], x.Height, 0.02, s); near(-b.lo[2], x.TagL, 0.02, s); assert.equal(b.solid(0, 10, -5), s.startsWith("TC 529"), s); assert.equal(b.solid(-11, 3.5, -5), s.startsWith("TC 549"), s); },
  cansnap: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.hi[2], x.Height, 0.02, s); near(-b.lo[2], x.TagL, 0.02, s); for (const i of [5, -5]) shaft(b, i, 0, 1.5, -3, s); },
  clamp2: (b, x, s) => { near(span(b, 0), x.FlangeW, 0.02, s); near(b.hi[2], x.RingH, 0.02, s); for (const a of [0, x.HolePitch]) { hole(b, a, 0, x.HoleDia, 0.4, s); assert.ok(b.solid(a, x.HoleDia / 2 + 0.3, 0.4), s); } hole(b, x.HolePitch / 2, 0, x.Dia, 10, s); assert.ok(b.solid(x.HolePitch / 2 - x.Dia / 2 - 0.4, 0, 10), s); },
  clamp3: (b, x, s) => { near(b.hi[2], x.RingH, 0.02, s); const R = x.HolePitch / 2; for (const [a, c] of [[0, 0], [R * 1.5, R * 0.866], [R * 1.5, -R * 0.866]]) { hole(b, a, c, x.HoleDia, 0.4, s); assert.ok(b.solid(a + 0.0, c + Math.sign(c || 1) * (x.HoleDia / 2 + 0.3), 0.4), `${s}: ear`); } near(b.lo[0], -(x.FlangeW - x.HolePitch) / 2, 0.02, s); hole(b, R, 0, x.Dia, 15, s); },
  toroid: (b, x, s) => { near(span(b, 0), x.Dia, 0.02, s); near(b.lo[2], 0, 0.01, s); assert.ok(b.solid(x.Dia / 2 - 3, 0, x.Height / 2) && !b.solid(x.Dia / 2 - 3, 0, x.Height + 0.2), s); },
  hsaavid: heatsink, hsfischer: heatsink,
  hsprofile: (b, x, s) => { near(span(b, 0), x.FlangeW, 0.02, s); near(span(b, 1), x.Length, 0.02, s); near(b.hi[2], x.Height, 0.02, s); near(b.lo[2], 0, 0.01, s); assert.ok(b.solid(5, 3, x.BaseT - 0.6), s); },
  reverb: (b, x, s) => { near(span(b, 0), x.FlangeW, 0.02, s); near(span(b, 1), x.FlangeH, 0.6, s); },
};
function heatsink(b: B, x: Record<string, number>, s: string) {
  near(span(b, 0), x.FlangeW, 0.03, s); near(span(b, 1), x.Depth, 0.03, s); near(b.hi[2], x.Length, 0.02, s); near(-b.lo[2], x.PinL, 0.02, s);
  for (const i of [1, -1]) shaft(b, i * 12.7, 0, x.PinDia, -2, `${s} pin`);
  for (const z of [x.HoleZ, x.HoleZ2].filter(Boolean)) { for (const d of [-1, 1]) assert.ok(!b.solid(d * (x.HoleDia / 2 - 0.1), 0, z) && b.solid(d * (x.HoleDia / 2 + 0.1), 0, z), `${s}: device hole at ${z}`); }
  assert.ok(!b.solid(0, 0, x.NotchH - 0.1) && b.solid(0, 0, x.NotchH + 0.3), `${s}: notch`);
}
for (const [k, , label] of CHASSIS_KINDS) test(`toolbox: ${label}: every size as in its drawing`, async () => {
  const sizes = fastenerSizes(k), seen = new Set<string>();
  for (const s of sizes) {
    const r = CHASSIS_TABLES[k][s], key = JSON.stringify(r.x) + (/^(sel|tog|reverb|can)/.test(k) ? s : "");
    if (seen.has(key)) continue;
    seen.add(key);
    assert.ok(Object.values(r.x).every(v => v > 0) && r.src, s);
    const b = await build(fastenerPart(k, s));
    assert.equal(b.bodies, 1, `${s} is one body`);
    LIKE[k](b, r.x, s, r.D ?? 0);
    for (const [text] of chassisNeeds(k, r, s)) assert.ok(RU[text], text);
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"), s);
  }
  if (sizes.length < 2) return;
  const pd = fastenerPart(k, sizes[0]), last = sizes.at(-1)!;
  activate(pd, last);
  refreshExprs(pd);
  near((await build(pd)).v, (await build(fastenerPart(k, last))).v, 1, `${k} switched to ${last}`);
});

test("toolbox: chassis parts are listed, found and named", () => {
  for (const [k, group, label, , , , first] of CHASSIS_KINDS) assert.ok(RU[label] && RU[group] && (!first || CHASSIS_TABLES[k][first]), k);
  assert.deepEqual(["Switches", "Knobs", "Lamps and meters", "Capacitors", "Heatsinks"].map(g => FASTENERS.filter(f => f.group === g).length), [11, 6, 3, 4, 3]);
  assert.deepEqual(searchFasteners("as-2t350").map(f => [f.kind, sizeInSearch(f.kind, "as-2t350")]), [["toroid", "AS-2T350"]]);
  assert.deepEqual(searchFasteners("ck1030").map(f => f.kind), ["selector"]);
  assert.equal(fastenerPart("selector", "2 x 6 (CK1030)").props?.partNumber, "CK1030");
  assert.equal(fastenerPart("rocker", "RA11131121").props?.custom?.Vendor, "E-Switch");
  for (const k of CHASSIS_INSIDE) assert.ok(FASTENERS.find(f => f.kind === k)!.fit === "hole", k);
});
