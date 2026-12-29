// Toolbox round 1 (FR-ASM-028): cross recess, Torx, tapping, MIL / NAS hardware, cap, wing and square nuts, rod, heat-set inserts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { FASTENERS, defaultLength, familyOf, fastenerInfo, fastenerLengths, fastenerName, fastenerOfId, fastenerPart, fastenerSizes, searchFasteners, sizeForHole, sizeForThread, type FastenerKind } from "../../src/asm/fasteners";
import { fastenerShape, shapeSvg, shapeVolume, torxArea } from "../../src/asm/toolboxShape";
import { milNumber } from "../../src/asm/toolboxTables";
import { insertSize } from "../../src/model/holes";

const PLAIN = { detail: false };
const NEW: FastenerKind[] = ["iso7045", "iso7046", "iso14583", "iso14581", "iso7049", "iso7050", "din976", "din1587", "din315", "din562", "insert", "ms51957", "ms24693", "nas1351", "ms21042", "nas1149"];
const close = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
const hex = (s: number) => (Math.sqrt(3) / 2) * s * s, cyl = (d: number, h: number) => (Math.PI * d * d / 4) * h;
const cone = (d1: number, d2: number, h: number) => (Math.PI * h / 12) * (d1 * d1 + d1 * d2 + d2 * d2);
const cross = (m: number) => (2 * m * 0.28 * m - (0.28 * m) ** 2) * 0.35 * m;
let mod: Modeller | null = null;
async function build(pd: ReturnType<typeof fastenerPart>) {
  mod ??= new Modeller(await occ());
  const r = mod.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok && !s.code), `${pd.name}: ${JSON.stringify(r.statuses.filter(s => !s.ok || s.code))}`);
  const p = mod.props(r.body!);
  return { v: p.volume, box: (p as { box?: number[] }).box, r };
}
const vol = async (k: FastenerKind, s: string, L?: number) => (await build(fastenerPart(k, s, L, PLAIN))).v;

test("toolbox: screw heads, recesses and points have the volume of their table sizes", async () => {
  // ISO 7045 M3 x 10: Ø3 × 10, head Ø5.6 × 2.4, recess m = 3
  close(await vol("iso7045", "M3", 10), cyl(3, 10) + cyl(5.6, 2.4) - cross(3));
  // ISO 7046 M4 x 12: head Ø8.4 × 2.7 = rim 0.5 + 90° cone 2.2
  close(await vol("iso7046", "M4", 12), cyl(8.4, 0.5) + cone(8.4, 4, 2.2) + cyl(4, 12 - 2.7) - cross(4.6));
  close(await vol("iso14583", "M5", 16), cyl(5, 16) + cyl(9.5, 3.7) - torxArea(4.5, 3.25) * 1.91);
  close(await vol("iso14581", "M6", 20), cyl(11.3, 0.65) + cone(11.3, 6, 2.65) + cyl(6, 20 - 3.3) - torxArea(5.6, 4.05) * 1.78);
  // tapping: the last 3.7 mm is the point, Ø4.2 down to 0.1 d
  close(await vol("iso7049", "ST4.2", 16), cyl(4.2, 16 - 3.7) + cone(4.2, 0.42, 3.7) + cyl(8, 3.1) - cross(4.4));
  close(await vol("iso7050", "ST3.5", 13), cyl(7.3, 0.45) + cone(7.3, 3.5, 1.9) + cyl(3.5, 13 - 2.35 - 3.2) + cone(3.5, 0.35, 3.2) - cross(4.4));
  // MS24693 1/4-28: Ø0.507 in to Ø0.25 in at 100°
  const d = 6.35, dk = 12.878, h = (dk - d) / 2 / Math.tan((50 * Math.PI) / 180);
  close(await vol("ms24693", "1/4-28", 25.4), cone(dk, d, h) + cyl(d, 25.4 - h) - cross(6.954));
  close(await vol("nas1351", "#10-32", 19.05), cyl(4.826, 19.05) + cyl(7.925, 4.826) - hex(3.967) * 2.286);
  close(await vol("ms51957", "#8-32", 12.7), cyl(4.166, 12.7) + cyl(8.179, 2.921) - cross(4.416));
  close(await vol("din976", "M8", 100), cyl(8, 100));
});

test("toolbox: nuts, washers and inserts have the volume of their table sizes", async () => {
  // DIN 1587 M8: hex 13 × 6.5, neck Ø12.5 up to 8.75, half ball r 6.25, bore Ø8 × 11.35
  close(await vol("din1587", "M8"), hex(13) * 6.5 + cyl(12.5, 15 - 6.5 - 6.25) + (2 / 3) * Math.PI * 6.25 ** 3 - cyl(8, 11.35));
  // DIN 315 M6: boss Ø13 × 8, wings 33 × 2.3 from 0.15 h to h = 17 with the gap over the boss
  const g = 2.3, R = 6.5, strip = g * Math.sqrt(R * R - g * g / 4) + 2 * R * R * Math.asin(g / 2 / R);
  close(await vol("din315", "M6"), cyl(13, 8) - cyl(6, 8) + (33 * g - strip) * (8 - 2.55) + (33 - 13) * g * (17 - 8));
  close(await vol("din562", "M5"), (64 - Math.PI * 6.25) * 2.7);
  close(await vol("insert", "M3"), cyl(3.9, 5.7) - cyl(3, 5.7) + (cyl(4.6, 5.7) - cyl(3.9, 5.7)) * 0.65);
  close(await vol("ms21042", "#10-32"), cyl(8.382, 0.381) + hex(6.401) * (4.775 - 0.381) - cyl(4.826, 4.775));
  close(await vol("nas1149", "#10"), cyl(11.316, 0.813) - cyl(5.156, 0.813));
});

for (const k of NEW) test(`toolbox: ${k} builds in every size with its detail, and as a configuration`, async () => {
  const sizes = fastenerSizes(k);
  for (const s of sizes) {
    const L = defaultLength(k, s), pd = fastenerPart(k, s), { v } = await build(pd), sh = fastenerShape(k, s, L);
    // the panel's mass estimate is within 8 % of the detailed part (it leaves out chamfers and rounding)
    close(shapeVolume(sh), v, 0.08);
    const th = pd.features.filter(f => f.type === "thread");
    assert.equal(th.length, fastenerInfo(k).group === "Washers" ? 0 : 1, `${k} ${s} thread`);
    assert.ok(!shapeSvg(sh, { w: 200, h: 120, dims: true }).includes("NaN"));
  }
  // shortest and longest length of the first and last size
  for (const s of [sizes[0], sizes.at(-1)!]) for (const L of [fastenerLengths(k, s)[0], fastenerLengths(k, s).at(-1)]) if (L) await build(fastenerPart(k, s, L));
  const pd = fastenerPart(k, sizes[0]), last = sizes.at(-1)!;
  activate(pd, last);
  refreshExprs(pd);
  close((await build(pd)).v, (await build(fastenerPart(k, last))).v);
});

test("toolbox: names, part numbers, families, search and sizes from holes", () => {
  assert.equal(fastenerName("iso7045", "M3", 10), "ISO 7045 M3 x 10");
  assert.equal(fastenerName("insert", "M3"), "Heat-set insert M3");
  assert.equal(milNumber("nas1351", "#10-32", 19.05), "NAS1351-3-12");
  assert.equal(milNumber("ms21042", "#4-40"), "MS21042-04");
  assert.equal(milNumber("nas1149", "#10"), "NAS1149F0332P");
  assert.equal(milNumber("nas1149", "#6"), "NAS1149FN632P");
  assert.equal(milNumber("nas1149", "1/4"), "NAS1149F0432P");
  assert.equal(fastenerPart("nas1351", "1/4-28", 25.4).props?.partNumber, "NAS1351-4-16");
  const fam = Object.fromEntries(FASTENERS.map(f => [f.kind, familyOf(f)]));
  assert.deepEqual([fam.iso7045, fam.ms51957, fam.nas1149, fam.b183, fam.din976, fam.insert, fam.fan40, fam.bearing], ["ISO", "MIL / NAS", "MIL / NAS", "ASME", "DIN", "Maker", "Maker", "ISO"]);
  assert.deepEqual(searchFasteners("torx").map(f => f.kind), ["iso14583", "iso14581"]);
  assert.deepEqual(searchFasteners("heat").map(f => f.kind), ["insert"]);
  // a Ø4 hole takes the M3 insert (the M2.5 one shares the hole), or the M2.5 when that is picked
  assert.equal(sizeForHole("insert", 4), "M3");
  assert.equal(sizeForHole("insert", 4, "M2.5"), "M2.5");
  assert.equal(sizeForHole("insert", 6.4), "M5");
  assert.equal(sizeForHole("insert", 5), null);
  assert.equal(sizeForHole("iso7045", 3.4), "M3");
  // a screw put into an insert's M3 bore is an M3
  assert.equal(sizeForThread("iso7045", 3), "M3");
  assert.equal(sizeForThread("iso7049", 3), null);
  assert.equal(sizeForThread("iso4032", 3), null);
  // the Hole command makes the hole each insert needs
  for (const s of fastenerSizes("insert")) { const r = fastenerInfo("insert").table[s], h = insertSize(s)!; assert.deepEqual([h.hole, h.length, h.wall], [r.D, r.B, r.wall], s); }
  assert.equal(fastenerOfId("fastener:iso7045:M4x12")?.role, "screw");
  assert.equal(fastenerOfId("fastener:din976:M4x100")?.role, null);
  assert.equal(fastenerOfId("fastener:iso7049:ST2.9x13")?.role, null);
  assert.equal(fastenerOfId("fastener:insert:M3")?.role, null);
  assert.deepEqual(fastenerLengths("iso7049", "ST2.9"), [6.5, 9.5, 13, 16, 19]);
});
