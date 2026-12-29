// Toolbox round 4 (FR-ASM-028): electron tubes against the outline drawings of their handbooks and data sheets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, fastenerInfo, fastenerPart, fastenerSizes, searchFasteners, sizeInSearch, type FastenerKind } from "../../src/asm/fasteners";
import { TUBE_TABLES, type TubeKind } from "../../src/asm/tubes";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";

const KINDS = Object.keys(TUBE_TABLES) as TubeKind[];
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && !s.code), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok || s.code))}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax(), m = mod.props(r.body!);
  return { v: m.volume, bodies: m.bodies, size: [q.X() - p.X(), q.Y() - p.Y(), q.Z() - p.Z()], top: q.Z() };
}
/** Every size of a few-sized base; the longest, shortest and widest of the others (the rest differ in numbers only). */
const picked = (k: TubeKind) => {
  const all = Object.entries(TUBE_TABLES[k]);
  if (all.length < 5) return all.map(a => a[0]);
  const by = (f: (x: Record<string, number>) => number) => [...all].sort((a, b) => f(a[1].x) - f(b[1].x));
  return [...new Set([by(x => x.TotalH ?? x.BodyH)[0][0], by(x => x.TotalH ?? x.BodyH).at(-1)![0], by(x => x.Dia).at(-1)![0], by(x => x.Dia)[0][0], all[0][0]])];
};
for (const k of KINDS) test(`toolbox: ${k} has the outside sizes of its drawing, in one piece`, async () => {
  for (const s of picked(k)) {
    const b = await build(fastenerPart(k, s)), x = TUBE_TABLES[k][s].x;
    assert.equal(b.bodies ?? 1, 1, `${k} ${s} is one body`);
    if (k === "tubenu") { near(b.size[0], x.BodyW, 0.02, "X"); near(b.size[1], x.BodyH, 0.02, "Y"); near(b.size[2], x.BodyT + x.LeadL, 0.02, "Z"); continue; }
    const wide = Math.max(x.Dia, x.BaseDia ?? 0, k === "tubegu50" || k === "tube5k" ? x.CapDia : 0, k === "tubead1" ? 0 : 0);
    near(b.size[0], wide, 0.02, `${k} ${s} X`);
    near(b.size[1], wide, 0.02, `${k} ${s} Y`);
    near(b.top, x.SeatedH ?? x.BodyH, 0.02, `${k} ${s} seated`);
    near(b.size[2], x.TotalH ?? (x.SeatedH ?? x.BodyH + x.LeadL), 0.02, `${k} ${s} overall`);
  }
  const sizes = fastenerSizes(k);
  if (sizes.length > 1) {
    const pd = fastenerPart(k, sizes[0]), last = picked(k).at(-2) ?? sizes.at(-1)!;
    activate(pd, last);
    refreshExprs(pd);
    near((await build(pd)).v, (await build(fastenerPart(k, last))).v, 0.5, `${k} switched to ${last}`);
  }
});

test("toolbox: every tube has sensible sizes, a source or a word that it is the usual size, and a picture", () => {
  const seen = new Map<string, string>();
  for (const k of KINDS) for (const [s, r] of Object.entries(TUBE_TABLES[k])) {
    assert.ok(Object.values(r.x).every(v => v > 0), `${s}: ${JSON.stringify(r.x)}`);
    assert.ok(r.src || r.est, `${s} has a source`);
    if (r.x.TotalH) assert.ok(r.x.TotalH > r.x.SeatedH && r.x.SeatedH > (r.x.BodyH ?? 0), `${s} heights`);
    for (const nm of [s, ...(r.also?.split(", ") ?? [])]) { assert.ok(!seen.has(nm), `${nm} is in ${seen.get(nm)} and ${k}`); seen.set(nm, k); }
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"), s);
  }
  // Tube Amp CAD's list of 171 entries less the second halves of its triode-pentodes and other doubles.
  assert.ok(seen.size > 200, `${seen.size} names`);
});

test("toolbox: a tube is found by any of its names, and the search picks its size", () => {
  const find = (q: string): [FastenerKind, string | null][] => searchFasteners(q).map(f => [f.kind, sizeInSearch(f.kind, q)]);
  assert.deepEqual(find("12AX7"), [["tube9", "ECC83"]]);
  assert.deepEqual(find("6н2п"), [["tube9", "6N2P"]]);
  assert.deepEqual(find("6П45С"), [["tubem", "6P45S"]]);
  // The tube first, then the 300B's bayonet socket.
  assert.deepEqual(find("300b"), [["tube4", "300B"], ["trpx", "300BX"], ["sk4g", "300B-DG"]]);
  assert.deepEqual(find("EL509"), [["tubem", "6P45S"]]);
  assert.equal(sizeInSearch("iso4032", "m6 nut"), "M6");
  assert.equal(sizeInSearch("iso4032", "nut"), null);
  assert.equal(FASTENERS.filter(f => f.group === "Tubes").length, KINDS.length);
  assert.equal(fastenerInfo("sock9").group, "Tube sockets");
  assert.equal(fastenerPart("tube9", "6N2P").props?.custom?.["Size source"], "K&L fig. 10П");
});
