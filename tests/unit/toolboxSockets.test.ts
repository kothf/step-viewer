// Toolbox round 5 (FR-ASM-028): tube sockets against the makers' drawings: outside sizes, screw holes and slots where the drawing has them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, fastenerPart, fastenerSizes, searchFasteners, sizeForHole, sizeInSearch } from "../../src/asm/fasteners";
import { SOCKET_KINDS, SOCKET_TABLES, SOCKETS_BELOW } from "../../src/asm/sockets";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";

const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  const oc = await occ();
  mod ??= new Modeller(oc);
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && (!s.code || s.code === "suppressed")), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok || (s.code && s.code !== "suppressed")))}`);
  const b = new oc.Bnd_Box_1();
  oc.BRepBndLib.AddOptimal(r.body!.shape, b, false, false);
  const p = b.CornerMin(), q = b.CornerMax(), m = mod.props(r.body!), cls = new oc.BRepClass3d_SolidClassifier_2(r.body!.shape);
  const solid = (x: number, y: number, z: number) => { cls.Perform(new oc.gp_Pnt_3(x, y, z), 1e-6); return cls.State() === oc.TopAbs_State.TopAbs_IN; };
  return { v: m.volume, bodies: m.bodies, size: [q.X() - p.X(), q.Y() - p.Y(), q.Z() - p.Z()], lo: p.Z(), hi: q.Z(), solid };
}
/** The drawings' overall sizes: length, width, whole height with the lugs. */
const DRAWN: Record<string, [number, number, number]> = {
  "GZC9-F": [35, 27, 17], "GZC9-C": [34, 24, 17.5], "PCP9-F": [33.8, 24, 16], "PLK9-F": [35, 27, 18], "GZC9-D": [38.5, 24.6, 18], "GZC7-F": [30, 20, 18], "GZC9-2": [42, 29.5, 18], "GZC9-2-F": [48.5, 31, 18.5],
  "GZC8-1-A": [47.5, 30.3, 22.5], "GZC8-Y-3": [48.5, 31.5, 24], "8MPC1": [49, 36.5, 23], "GZS8-A": [40.5, 31.7, 21.5], "GZS8-B": [46, 32.5, 22.5], "GZS8-F-2": [50, 34, 23], "S8WPF": [50, 35.5, 19], "EZ-1308A": [43.5, 30, 25],
  "GZC8-1-B": [48.5, 31.5, 23.5], "GZC8-1": [42, 33.6, 23], "GZC8-NS": [58, 42, 14], S8WPI: [33, 33, 19], "PL8-3P": [31, 31, 22], "GZC4-2": [51.5, 36.5, 23], "GZS4-F": [48, 36, 22], "GZC4-2-1": [51.5, 36.5, 23], "GZC4-1": [58, 42, 15], "GZS4-2": [33, 33, 22],
  "GZC6-2": [51.5, 36.5, 21.5], "GZC6-1": [58, 44, 15], "GZC4-3B": [111, 111, 55.5], FU50R: [49, 49, 22.5], "GZC7-C": [65, 65, 13.5], "GZS9-F2-D": [34.8, 26.7, 27], "GZC9-F-A": [35, 26.6, 29], "PLK7-E55": [30, 21.5, 66], "PL10-P": [22, 22, 14], "PL31A-P": [21.7, 41.5, 15], "PL30-2P": [54, 40.4, 21.1], "PL27-1PD": [30.8, 20, 14.3],
};
for (const [k, , fam] of SOCKET_KINDS) test(`toolbox: ${k} (${fam}) as in the makers' drawings, in one piece, its screw holes open`, async () => {
  const sizes = fastenerSizes(k);
  for (const s of sizes) {
    const x = SOCKET_TABLES[k][s].x, b = await build(fastenerPart(k, s));
    assert.equal(b.bodies ?? 1, 1, `${s} is one body`);
    if (DRAWN[s]) DRAWN[s].forEach((v, i) => near(b.size[i], v, 0.1, `${s} ${"XYZ"[i]}`));
    if (x.HolePitch && (fam === "flange" || fam === "below" || fam === "shield" || fam === "plate")) {
      const z = fam === "below" ? x.CoverH - x.FlangeT / 2 : x.FlangeT / 2, p = x.HolePitch / 2;
      for (const sx of [-1, 1]) {
        assert.ok(!b.solid(sx * p, 0, z), `${s}: open in the middle of the hole`);
        assert.ok(!b.solid(sx * (p + x.HoleL / 2 - 0.1), 0, z) && b.solid(sx * (p + x.HoleL / 2 + 0.1), 0, z), `${s}: the hole ends ${x.HoleL / 2} mm from its middle`);
        assert.ok(!b.solid(sx * p, x.HoleDia / 2 - 0.1, z) && b.solid(sx * p, x.HoleDia / 2 + 0.1, z), `${s}: the hole is ${x.HoleDia} wide`);
      }
    }
    if (fam === "clamp") for (const g of [-1, 1]) {
      for (const p of [x.PitchMin, x.PitchMax]) assert.ok(!b.solid((g * p) / 2, 0, 0.4) && !b.solid((g * p) / 2, 1.5, 0.4) && b.solid((g * p) / 2, x.SlotW / 2 + 0.3, 0.4), `${s}: an M3 screw ${p} mm from the other goes through the clamp`);
      assert.ok(b.solid((g * (x.PitchMin - x.SlotW - 1)) / 2, 0, 0.4), `${s}: the ear goes on inside its slot`);
      assert.ok(!b.solid(g * (x.RimDia / 2 - 0.3), 0, x.RimH / 2) && b.solid(0, x.RimDia / 2 - 0.3, x.RimH / 2) === (s !== "PL30-2P"), `${s}: the rim is cut back for the ears`);
      const q = (x.RimDia / 2 - 0.2) * Math.SQRT1_2;
      assert.ok(b.solid(g * q, q, x.RimH / 2) && !b.solid(g * (q + 0.3), q + 0.3, x.RimH / 2), `${s}: its rim is Ø${x.RimDia}`);
    }
    if (fam === "insert") for (const [a, c] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) assert.ok(!b.solid(a * (x.RimDia / 2 - 0.3), c * (x.RimDia / 2 - 0.3), x.RimH / 2), `${s}: four notches in its rim`);
    assert.ok(!shapeSvg(fastenerShape(k, s), { w: 200, h: 120, dims: true }).includes("NaN"), s);
  }
  if (sizes.length > 1) {
    const pd = fastenerPart(k, sizes[0]);
    for (const s of [sizes.at(-1)!, sizes[0]]) {
      activate(pd, s);
      refreshExprs(pd);
      near((await build(pd)).v, (await build(fastenerPart(k, s))).v, 0.5, `${k} switched to ${s}`);
    }
  }
});

test("toolbox: sockets fit their cut-out, are found by either name, and say what the maker does not give", () => {
  let nr = 0;
  for (const [k] of SOCKET_KINDS) for (const [s, r] of Object.entries(SOCKET_TABLES[k])) {
    nr++;
    assert.ok(r.src, s);
    assert.ok(Object.entries(r.x).every(([n, v]) => v > 0 || (v === 0 && ["EarX", "HoleX"].includes(n))), `${s} ${JSON.stringify(r.x)}`);
    const through = SOCKETS_BELOW.includes(k) ? r.x.FaceDia : r.x.BodyDia;
    if (r.D && through) assert.ok(through <= r.D, `${s}: Ø${through} goes through Ø${r.D}`);
    if (r.D && r.x.HolePitch && r.x.FlangeL) assert.ok(r.x.HolePitch - (r.x.HoleL ?? r.x.HoleDia) > r.D - 5, `${s}: screws beside the cut-out`);
  }
  // Tube Amp CAD's 93 sockets that are not for a board; two of them are the same body with other plating.
  // and 20 for indicator tubes.
  assert.equal(nr, 91 + 21);
  assert.deepEqual(searchFasteners("плк9-ф").map(f => [f.kind, sizeInSearch(f.kind, "плк9-ф")]), [["sock9", "PLK9-F"]]);
  assert.equal(sizeInSearch("sock8", "GZC8-Y-3"), "GZC8-Y-3");
  assert.equal(sizeForHole("sock9", 22, "GZC9-F"), "GZC9-F");
  assert.equal(FASTENERS.filter(f => f.group === "Tube sockets").length, SOCKET_KINDS.length);
});
