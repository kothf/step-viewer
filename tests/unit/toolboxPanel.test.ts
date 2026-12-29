// Toolbox round 3 (FR-ASM-028): panel parts and tube sockets against the makers' drawings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { TOOLBOX_GROUPS, FASTENERS, familyOf, fastenerInfo, fastenerPart, fastenerSizes, sizeForHole, type FastenerKind } from "../../src/asm/fasteners";
import { PANEL_TABLES, type PanelKind } from "../../src/asm/panelParts";
import { isSocketKind } from "../../src/asm/sockets";
import { isConnectorKind } from "../../src/asm/connectors";
import { isTubeKind } from "../../src/asm/tubes";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";

const KINDS = (Object.keys(PANEL_TABLES) as PanelKind[]).filter(k => !isTubeKind(k) && !isSocketKind(k) && !isConnectorKind(k));
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && !s.code), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok || s.code))}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax();
  return { v: mod.props(r.body!).volume, bodies: mod.props(r.body!).bodies, size: [q.X() - p.X(), q.Y() - p.Y(), q.Z() - p.Z()], lo: [p.X(), p.Y(), p.Z()] };
}
/** Outside sizes X, Y, Z and the lowest z, as the drawings give them. */
const BOX: Record<string, [number, number, number, number]> = {
  "inlet 6100-3": [48, 23, 25.5, -20.5], "fuse FEU": [14 / Math.sqrt(3) * 2, 15, 48, -41], "xlr NC3FD-L-1": [26, 31, 21, -16.3], "jack63 NMJ6HCD2": [18.2, 15.67, 26.53, -3],
  "phono 581": [9.5, 9.5 / Math.sqrt(3) * 2, 21.1, -12.2], "pot PDB181 20 mm": [17, 21.5, 29.5, -20], "toggle 7101": [12.7, 6.86, 32.39, -19.56], "toggle2 7201": [12.7, 11.43, 32.39, -19.56],

};
for (const k of KINDS) test(`toolbox: ${k} has the outside sizes of its drawing, in one piece, in every size`, async () => {
  const sizes = fastenerSizes(k);
  for (const s of sizes) {
    const b = await build(fastenerPart(k, s)), want = BOX[`${k} ${s}`];
    assert.equal(b.bodies ?? 1, 1, `${k} ${s} is one body`);
    const hexes = k === "fuse" ? [Math.max(15, 14), Math.max(15, 14 / Math.sqrt(3) * 2)] : null;
    if (hexes) { near(b.size[0], hexes[0], 0.02, `${s} X`); near(b.size[1], hexes[1], 0.02, `${s} Y`); }
    else for (const i of [0, 1]) near(b.size[i], want[i], 0.02, `${k} ${s} ${"XY"[i]}`);
    near(b.size[2], want[2], 0.02, `${k} ${s} Z`);
    near(b.lo[2], want[3], 0.02, `${k} ${s} below`);
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"));
  }
  if (sizes.length > 1) {
    const pd = fastenerPart(k, sizes[0]), last = sizes.at(-1)!;
    activate(pd, last);
    refreshExprs(pd);
    near((await build(pd)).v, (await build(fastenerPart(k, last))).v, 0.5, `${k} switched to ${last}`);
  }
});

test("toolbox: a one-pole toggle switch has the volume of its drawing", async () => {
  const cyl = (d: number, h: number) => (Math.PI * d * d * h) / 4, pd = fastenerPart("toggle", "7101", undefined, { detail: false });
  near((await build(pd)).v, 12.7 * 6.86 * 8.89 + cyl(6.35, 8.89) + cyl(2.92, 10.67) + 3 * 0.76 * 2.03 * 3.94, 0.05, "volume");
});

test("toolbox: panel parts take their hole, and are listed", () => {
  const hole: [FastenerKind, number, string | null][] = [["fuse", 13, "FEU"], ["xlr", 23.6, "NC3FD-L-1"], ["xlr", 24, "NC3FD-L-1"], ["jack63", 11.4, "NMJ6HCD2"], ["pot", 7.2, "PDB181 20 mm"], ["toggle", 6.35, "7101"]];
  for (const [k, d, s] of hole) assert.equal(sizeForHole(k, d), s, `${k} ${d}`);
  assert.equal(FASTENERS.filter(f => f.group === "Panel parts").length, 4);
  assert.equal(FASTENERS.filter(f => f.group === "Tube sockets").length, 32);
  assert.ok(FASTENERS.every(f => TOOLBOX_GROUPS.includes(f.group)));
  assert.equal(familyOf(fastenerInfo("inlet")), "IEC");
  assert.deepEqual([fastenerPart("xlr", "NC3FD-L-1").props?.partNumber, fastenerPart("xlr", "NC3FD-L-1").props?.custom?.Vendor], ["NC3FD-L-1", "Neutrik"]);
});
