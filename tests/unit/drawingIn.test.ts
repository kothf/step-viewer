// Part from a drawing (docs/FRS-ai.md AI5, AT-AI5-1..4): the model's table is read with its marks, inch drawings are
// scaled, missing values keep Build off, and the fixed script builds the reference parts to their hand-worked volumes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { compare, dxfTexts, newRow, parsePts, parseTable, rowFeatures, tableBox, tableProblems, tableScript, tableVolume, type DrawingTable } from "../../src/ai/drawingIn";
import { occ } from "./occ";

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const near = (a: number, b: number, tol: number, what = "") => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} vs ${b}`);

/** Plate R1 as the stand-in model answers it: the pocket depth is missing. */
export const R1 = "```json\n" + JSON.stringify({
  units: "mm", projection: "third",
  rows: [
    { kind: "hole", d: [8, "verified"], thru: true, at: [[[10, 10], [90, 10], [10, 50], [90, 50]], "verified"] },
    { kind: "block", L: [100, "verified"], W: [60, "verified"], H: [10, "inferred"] },
    { kind: "pocket", x: [30, "verified"], y: [20, "verified"], w: [40, "verified"], l: [20, "verified"], depth: [null, "missing"] },
  ],
}) + "\n```";
const R1_VOL = 60000 - 4 * Math.PI * 16 * 10 - 40 * 20 * 4;

async function build(t: DrawingTable) {
  const r = await runMacro(tableScript(t) + "const b = await p.build(); return { ok: b.ok, errors: b.errors, volume: b.volume, box: b.box, names: p.features().map(f => f.name) };", null, host, () => {});
  assert.ok(r.ok, r.error);
  return JSON.parse(r.value!) as { ok: boolean; errors: { feature: string }[]; volume: number; box: { min: number[]; max: number[] }; names: string[] };
}
const size = (b: { min: number[]; max: number[] }) => b.max.map((v, i) => v - b.min[i]);

test("AT-AI5-1 table read with marks; missing pocket depth blocks Build; typed 4 builds R1", async () => {
  const t = parseTable("Here it is:\n" + R1);
  assert.equal(t.rows[0].kind, "block", "stock first");
  assert.equal(t.rows[0].cells.L.mark, "verified");
  assert.equal(t.rows[0].cells.H.mark, "inferred");
  assert.equal(t.rows[1].thru, true);
  assert.equal(t.rows[1].cells.at.v, "10, 10; 90, 10; 10, 50; 90, 50");
  assert.equal(t.rows[2].cells.depth.mark, "missing");
  const p = tableProblems(t);
  assert.equal(p.length, 1);
  assert.equal(p[0].msg, "{field} is missing");
  assert.equal(p[0].params.what, "Pocket {n}");
  assert.equal(tableVolume(t), null);
  t.rows[2].cells.depth = { v: "4", mark: "typed" };
  assert.deepEqual(tableProblems(t), []);
  near(tableVolume(t)!, R1_VOL, 1e-6);
  const b = await build(t);
  assert.ok(b.ok, JSON.stringify(b.errors));
  near(b.volume, R1_VOL, 0.05, "volume");
  size(b.box).forEach((v, i) => near(v, [100, 60, 10][i], 1e-3, "box"));
  const c = compare(t, { box: size(b.box), volume: b.volume, failed: [], features: b.names });
  assert.ok(c.box.ok && c.volume.ok && c.rows.every(r => r.made), JSON.stringify(c));
});

test("AT-AI5-2 cylinder R3 with a centre hole", async () => {
  const t = parseTable(JSON.stringify({ units: "mm", rows: [{ kind: "cylinder", D: [50, "verified"], H: [20, "verified"] }, { kind: "hole", d: [10, "verified"], thru: true, at: [[[0, 0]], "verified"] }] }));
  const want = Math.PI * 625 * 20 - Math.PI * 25 * 20;
  near(tableVolume(t)!, want, 1e-6);
  const b = await build(t);
  near(b.volume, want, 0.2, "volume");
  size(b.box).forEach((v, i) => near(v, [50, 50, 20][i], 1e-3, "box"));
});

test("AT-AI5-3 inch drawing scaled by 25.4", () => {
  const t = parseTable(JSON.stringify({ units: "in", rows: [{ kind: "block", L: [4, "verified"], W: [2.4, "verified"], H: [0.4, "verified"] }, { kind: "hole", d: [0.315, "verified"], thru: true, at: [[[0.4, 0.4]], "verified"] }] }));
  assert.ok(t.scaled);
  assert.deepEqual(tableBox(t), [101.6, 60.96, 10.16]);
  assert.equal(t.rows[1].cells.d.v, "8.001");
  assert.equal(t.rows[1].cells.at.v, "10.16, 10.16");
});

test("AT-AI5-4 R1 with fillets filled by hand", async () => {
  const t: DrawingTable = { units: "mm", scaled: false, projection: "", rows: [newRow("block"), newRow("fillet")] };
  assert.equal(tableProblems(t).length, 4);
  Object.assign(t.rows[0].cells, { L: { v: "100", mark: "typed" }, W: { v: "60", mark: "typed" }, H: { v: "10", mark: "typed" } });
  t.rows[1].cells.r = { v: "5", mark: "typed" };
  const hole = newRow("hole"); hole.thru = true; hole.cells.d = { v: "8", mark: "typed" }; hole.cells.at = { v: "10, 10; 90, 10; 10, 50; 90, 50", mark: "typed" };
  const pocket = newRow("pocket");
  Object.assign(pocket.cells, { x: { v: "30", mark: "typed" }, y: { v: "20", mark: "typed" }, w: { v: "40", mark: "typed" }, l: { v: "20", mark: "typed" }, depth: { v: "4", mark: "typed" } });
  t.rows.push(hole, pocket);
  const want = R1_VOL - (4 - Math.PI) * 25 * 10;
  near(tableVolume(t)!, want, 1e-6);
  const b = await build(t);
  assert.ok(b.ok, JSON.stringify(b.errors));
  near(b.volume, want, 0.05, "volume");
  assert.deepEqual(rowFeatures(t), ["Block", "Fillet", "Hole 1", "Pocket 1"]);
});

test("chamfer volume and checks", async () => {
  const t = parseTable(JSON.stringify({ rows: [{ kind: "block", L: [100, "v"], W: [60, "v"], H: [10, "v"] }, { kind: "chamfer", c: [2, "v"] }] }));
  const want = 60000 - (4 * 160 - 4 * 8 / 3);
  near(tableVolume(t)!, want, 1e-6);
  const b = await build(t);
  near(b.volume, want, 0.05, "volume");
  t.rows[1].cells.c.v = "12";
  assert.equal(tableProblems(t)[0].key, "c");
  assert.equal(tableProblems({ ...t, rows: [] })[0].msg, "Add a block or a cylinder first");
});

test("tolerant reading and helpers", () => {
  assert.deepEqual(parsePts("1,2; 3 4"), [[1, 2], [3, 4]]);
  assert.equal(parsePts("1,2,3"), null);
  assert.throws(() => parseTable("no table"), /no feature table/);
  const t = parseTable(`{"rows":[{"kind":"block","L":100,"W":{"v":60,"m":"verified"},"H":null},{"kind":"thread"}]}`);
  assert.equal(t.rows.length, 1);
  assert.equal(t.rows[0].cells.L.mark, "inferred");
  assert.equal(t.rows[0].cells.W.mark, "verified");
  assert.equal(t.rows[0].cells.H.mark, "missing");
  const d = dxfTexts("0\nSECTION\n9\n$INSUNITS\n70\n1\n0\nTEXT\n1\n%%c8 THRU\n0\nEOF\n");
  assert.equal(d.units, "in");
  assert.deepEqual(d.texts, ["Ø8 THRU"]);
});

test("fillet or chamfer with no size is left out, not a Build problem", () => {
  const t = parseTable(JSON.stringify({ units: "mm", rows: [{ kind: "block", L: [8.75, "verified"], W: [4, "verified"], H: [1.75, "verified"] }, { kind: "fillet", r: [null, "missing"] }, { kind: "chamfer", c: [0.3, "verified"] }] }));
  assert.deepEqual(t.rows.map(r => r.kind), ["block", "chamfer"]);
  assert.deepEqual(t.left, ["fillet"]);
  assert.deepEqual(tableProblems(t), []);
  const u = parseTable(JSON.stringify({ units: "mm", rows: [{ kind: "block", L: [8, "verified"], W: [4, "verified"], H: [1, "verified"] }] }));
  assert.equal(u.left, undefined);
});
