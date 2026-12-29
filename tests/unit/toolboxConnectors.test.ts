// Toolbox round 6 (FR-ASM-028): panel connectors and Molex housings against the makers' drawings: outside sizes, screw holes, sizes as configurations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { findMaterial } from "../../src/tools/materials";
import { FASTENERS, fastenerInfo, fastenerPart, fastenerSizes, searchFasteners, sizeForHole, sizeInSearch } from "../../src/asm/fasteners";
import { CONNECTORS_CABLE, CONNECTORS_INSIDE, CONNECTOR_KINDS, CONNECTOR_TABLES, connectorNeeds, isDSize, type ConnectorKind } from "../../src/asm/connectors";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";
import { RU } from "../../src/i18n.ru";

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
  return { v: m.volume, bodies: m.bodies, size: [q.X() - p.X(), q.Y() - p.Y()], lo: p.Z(), hi: q.Z(), solid };
}
/** The drawings' overall sizes: X, Y, in front of the panel and behind it. */
const DRAWN: Record<string, [number, number, number, number]> = {
  "NC3MD-LX": [26, 31, 4.7, 20.3], "NC5FD-LX": [26, 31, 4.7, 23.4], NL4MP: [26, 31, 7, 26.1], "NAC3MPA-1": [26, 31, 7, 30.2], NAC3MPX: [26, 31, 7, 31.2], NE8FDP: [26, 31, 4.5, 34.55], "NAUSB-W": [26, 31, 5, 35.55], "NAHDMI-W": [26, 31, 5, 35.65], NBB75DFIX: [26, 31, 4.7, 29.3], NF2D: [26, 31, 4.7, 23.6], NJ3FP6C: [26, 31, 8, 29],
  "PX0690/28": [49.8, 22.5, 5.2, 25.7], "PX0596/63": [53, 25.4, 5.2, 28.3], DC11: [44, 34, 4.2, 32.3], DD11: [65, 30.5, 5, 33.1], "PX0598/15/63": [35, 27, 3.2, 31.3], "6600.4115": [35, 28, 3, 24.1], "6600.3100": [50, 28, 3, 24.1], "6600.3300": [50, 28, 3, 27.5], "PX0675/28": [49.6, 28.8, 2.6, 33.1], "PX0675/63": [49.6, 28.8, 2.6, 35.4], "4782": [28.7, 21, 18.3, 69.2], PX0686: [29, 22.6, 14.5, 64.1],
  "111X": [15.748, 15.748, 7.01, 28.04], "722A": [11, 11, 5.46, 15.34], "PJ-005A": [10.8, 10.8, 5.7, 15.5], "6095": [9.52, 10.99, 2.36, 10.31], "3770": [11.18, 11.18, 20.57, 20.32], "57GB5FX": [29, 19.05, 1.5, 19.1],
  "31-10": [12.7, 12.7, 11.96, 17.7], "132170": [9.5, 10.97, 7.5, 14.6], "83-1R": [25.4, 25.4, 15.875, 11.1], "82-97-RFX": [25.4, 25.4, 16.7, 12], "8S": [22.225, 22.225, 17.07, 10.72], "18": [34.925, 34.925, 22.63, 16.28], "40": [69.85, 69.85, 26.19, 12.7],
  "HR10A-7R-6S": [11, 11, 6.3, 7.7], "HR10A-13R-20S": [18, 18, 9.3, 9.9], "1553462": [17, 19.63, 16, 8], "PXP6042/A": [32, 32, 26.6, 14], PXM6033TP: [32, 32, 23, 14], "9": [30.81, 12.55, 6.1, 7.2], "50": [67, 15.35, 6.1, 7.2], "XT60E-M": [27.1, 12.1, 3.3, 13.4],
  "2x12 (5559)": [51.6 + 6.7, 11.6 + 0.0, 12, 11.9], "2x12 (5557)": [51.6, 10.6, 8.9, 10.7], "2x6 (171692)": [34.85, 14.26, 10.92, 14], "1x4 (19-09-2048)": [28.25 + 9.4, 13.26, 15.65, 14.5],
};
for (const [k, label] of CONNECTOR_KINDS) test(`toolbox: ${label} as in its maker's drawing, in one piece`, async () => {
  const sizes = fastenerSizes(k), inside = CONNECTORS_INSIDE.includes(k), down = inside || CONNECTORS_CABLE.includes(k);
  for (const s of sizes) {
    const x = CONNECTOR_TABLES[k][s].x, b = await build(fastenerPart(k, s)), want = DRAWN[s];
    assert.equal(b.bodies ?? 1, 1, `${s} is one body`);
    if (want && k !== "mfjr") {
      near(b.size[0], want[0], 0.05, `${s} X`);
      near(b.size[1], want[1], 0.05, `${s} Y`);
      near(down ? -b.lo : b.hi, want[2], 0.05, `${s} in front`);
      near(down ? b.hi : -b.lo, want[3], 0.05, `${s} behind`);
    }
    // Every screw hole open and as wide as drawn, metal round it.
    const p = x.HolePitch, at = isDSize(k) ? [[-x.HoleX / 2, x.HoleY / 2], [x.HoleX / 2, -x.HoleY / 2]] : x.Side ? [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => [(i * p) / 2, (j * p) / 2]) : k === "din" ? [[p / 2, 0], [-p / 2, 0]] : p ? [[0, 0], [p, 0]] : [];
    assert.ok(!x.HoleDia || at.length, `${s} has its holes checked`);
    for (const [px, py] of at) {
      const z = x.FlangeT / 2, r = x.HoleDia / 2;
      assert.ok(!b.solid(px, py, z) && !b.solid(px, py + r - 0.05, z) && !b.solid(px + (px > 0 ? -1 : 1) * (r - 0.05), py, z), `${s}: hole Ø${x.HoleDia} open at ${px}, ${py}`);
      assert.ok(b.solid(px, py + (py > 0 ? -1 : 1) * (r + 0.05), z), `${s}: metal round the hole at ${px}, ${py}`);
    }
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

test("toolbox: a Mini-Fit Jr. housing has a cavity per contact on a 4.2 mm grid", async () => {
  for (const c of [1, 5, 12]) {
    const b = await build(fastenerPart("mfjr", `2x${c} (5559)`));
    for (let i = 0; i < c; i++) for (const y of [-2.1, 2.1]) assert.ok(!b.solid((i - (c - 1) / 2) * 4.2, y, 5), `2x${c}: cavity ${i}`);
    assert.ok(b.solid(0.05, 0, 5), "a wall between the rows");
    near(b.size[1], 11.6, 0.05, "height");
  }
});

test("toolbox: the C13 and C14 cable connectors fit into the panel ones", async () => {
  // The same places are open in the socket and solid in the plug, and the other way round.
  const plug = await build(fastenerPart("cordc14", "PX0686")), cord = await build(fastenerPart("cordc13", "4782")), out = await build(fastenerPart("outletf", "6600.3100")), inlet = await build(fastenerPart("inlet", "6100-3"));
  for (let x = -16.05; x < 17; x += 1.5) for (let y = -13.05; y < 14; y += 1.5) for (const z of [-1, -4, -8]) assert.ok(!(plug.solid(x, y, z) && out.solid(x + 20, y, z + 3)), `C14 plug meets the outlet at ${x}, ${y}, ${z}`);
  for (let x = -14.05; x < 15; x += 1.5) for (let y = -10.05; y < 11; y += 1.5) for (const z of [-1, -4, -8]) assert.ok(!(cord.solid(x, y, z) && inlet.solid(x + 20, y, z + 5)), `C13 socket meets the inlet at ${x}, ${y}, ${z}`);
  for (const [a, b] of [[-7, -2], [7, -2], [0, 2]]) assert.ok(plug.solid(a, b, -8) && !out.solid(a + 20, b, -5) && !cord.solid(a, b, -8), `contact at ${a}, ${b}`);
});

test("toolbox: connectors go through their hole or cut-out, are listed, found and explained", () => {
  assert.equal(CONNECTOR_KINDS.length, 41);
  assert.equal(new Set(CONNECTOR_KINDS.map(c => c[0])).size, Object.keys(CONNECTOR_TABLES).length);
  assert.equal(FASTENERS.filter(f => f.group === "Connectors").length, 45);
  for (const [k, , , , mat, first] of CONNECTOR_KINDS) {
    assert.ok(findMaterial(mat), mat);
    if (first) assert.ok(CONNECTOR_TABLES[k][first], `${k} starts with ${first}`);
    for (const [s, r] of Object.entries(CONNECTOR_TABLES[k])) {
      const x = r.x, through = CONNECTORS_INSIDE.includes(k) ? x.ThreadDia ?? x.FrontDia : x.RearDia ?? x.ThreadDia ?? x.ShoulderDia ?? x.BodyDia;
      assert.ok(r.src && Object.values(x).every(v => v > 0), `${k} ${s} ${JSON.stringify(x)}`);
      if (r.D && through) assert.ok(through <= r.D + 0.01, `${s}: Ø${through} through Ø${r.D}`);
      if (x.CutW) assert.ok((CONNECTORS_INSIDE.includes(k) ? x.FrontW ?? x.BodyW : x.BodyW) <= x.CutW && (CONNECTORS_INSIDE.includes(k) ? x.FrontH ?? x.BodyH : x.BodyH) <= x.CutH, `${s} goes through its cut-out`);
      for (const [text] of connectorNeeds(k, r)) assert.ok(RU[text as keyof typeof RU], `Russian for "${text}"`);
    }
  }
  assert.equal(sizeForHole("bnc", 9.7), "31-10");
  assert.equal(sizeForHole("ms3102", 25.4), "18");
  assert.equal(sizeForHole("hr10", 11.1), "HR10A-10R-12S");
  const found = (q: string) => searchFasteners(q).map(f => f.kind as ConnectorKind);
  assert.deepEqual(found("molex").sort(), ["megafit", "mf3", "mf3s", "mfjr", "mfjrr", "mx093"]);
  assert.ok(found("xlr").length === 3 && found("bnc").includes("bnc") && found("so-239").includes("uhf") && found("db-25").includes("dsub") && found("usb").includes("usbd"));
  assert.deepEqual(found("c13").filter(k => /outlet|cord/.test(k)), ["outletf", "outlet", "cordc13"]);
  assert.ok(found("iec320").includes("cordc14"));
  assert.equal(sizeInSearch("dsub", "db-25"), "25");
  assert.deepEqual([fastenerPart("mx093", "1x3 (19-09-2038)").props?.partNumber, fastenerPart("mx093", "1x3 (19-09-2038)").props?.custom?.Vendor], ["19-09-2038", "Molex"]);
  assert.equal(fastenerInfo("dsub").fit, undefined);
});
