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
import { DOME_BASE } from "../../src/asm/fasteners";

const PLAIN = { detail: false };
const NEW: FastenerKind[] = ["iso7045", "iso7046", "iso14583", "iso14581", "iso7049", "iso7050", "din976", "din1587", "din315", "din562", "insert", "ms51957", "ms24693", "nas1351", "ms21042", "nas1149",
  "jis1111", "gland", "glandnut", "ms35489", "foot", "footw", "bumper", "bumperd", "handle", "bracket"];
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
const by = (k: FastenerKind, n: string) => fastenerSizes(k).find(s => s.endsWith(`(${n})`))!;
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

test("toolbox: glands, grommets, feet, handles and brackets have the volume of their table sizes", async () => {
  close(await vol("jis1111", "M3", 10), cyl(3, 10) + cyl(5.5, 2) - cross(3.5));
  // M20 gland: 9 mm of thread, 28 mm above the panel, Ø13 all the way through
  const tan = Math.tan((25 * Math.PI) / 180), H = 28;
  close(await vol("gland", "M20"), cyl(20, 9) + hex(25) * 0.75 * H + cyl(22.5, 0.05 * H) + cone(22.5, 22.5 - 0.4 * H * tan, 0.2 * H) - cyl(13, 37));
  close(await vol("glandnut", "M20"), (hex(24) - cyl(20, 1)) * 3.7);
  // MS35489-13: groove Ø0.688 in × 0.062, flanges Ø0.938 × 0.125 each, bore Ø0.437
  close(await vol("ms35489", "MS35489-13"), (cyl(0.688, 0.062) + cyl(0.938, 0.25) - cyl(0.437, 0.312)) * 25.4 ** 3);
  close(await vol("foot", by("foot", "722")), (cyl(0.718, 0.437) - cyl(0.25, 0.218) - cyl(0.125, 0.219)) * 25.4 ** 3);
  // 728: Ø0.75 leaning 10°, recess down to 0.25 above the base
  close(await vol("footw", by("footw", "728")), (cone(0.75, 0.75 - 2 * 0.437 * Math.tan(Math.PI / 18), 0.437) - cyl(0.265, 0.187) - cyl(0.148, 0.25)) * 25.4 ** 3);
  close(await vol("bumper", by("bumper", "782")), cyl(12.7, 3.556));
  const a = 0.22 * 25.4, h = (1 - DOME_BASE) * 5.08;
  close(await vol("bumperd", by("bumperd", "785")), cyl(2 * a, DOME_BASE * 5.08) + (Math.PI * h / 6) * (3 * a * a + h * h));
  // 7174: centreline 2 legs + 2 quarter bends of 2 D + the straight top; two blind threads 2 d deep
  const D = 6.35, R = 2 * D, len = 2 * (38.1 - D / 2 - R) + Math.PI * R + 101.6 - 2 * R;
  close(await vol("handle", by("handle", "7174")), cyl(D, len) - 2 * cyl(4.166, 8.33));
  close(await vol("bracket", by("bracket", "612")), ((0.375 + 0.343 - 0.062) * 0.062 * 0.25 - cyl(0.112, 0.062) - cyl(0.13, 0.062)) * 25.4 ** 3);
  close(await vol("bracket", by("bracket", "616")), ((0.312 + 0.453 - 0.047) * 0.047 * 0.25 - cyl(0.112, 0.047) - cyl(0.136, 0.047)) * 25.4 ** 3);
});

for (const k of NEW) test(`toolbox: ${k} builds in every size with its detail, and as a configuration`, async () => {
  const sizes = fastenerSizes(k);
  for (const s of sizes) {
    const L = defaultLength(k, s), pd = fastenerPart(k, s), { v } = await build(pd), sh = fastenerShape(k, s, L);
    // the panel's mass estimate is within 8 % of the detailed part (it leaves out chamfers and rounding)
    close(shapeVolume(sh), v, 0.08);
    const th = pd.features.filter(f => f.type === "thread");
    assert.equal(th.length, k === "handle" ? 2 : fastenerInfo(k).group === "Washers" || /^(ms35489|foot|bumper)/.test(k) ? 0 : 1, `${k} ${s} thread`);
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
  assert.equal(fastenerName("handle", by("handle", "7171")), "Handle 50.8 x 25.4 (7171)");
  assert.deepEqual([fastenerPart("handle", by("handle", "7171")).props?.partNumber, fastenerPart("handle", by("handle", "7171")).props?.custom?.Vendor], ["7171", "Keystone Electronics"]);
  assert.equal(fastenerPart("ms35489", "MS35489-13").props?.partNumber, "MS35489-13");
  assert.deepEqual(["gland", "ms35489", "jis1111", "foot"].map(k => familyOf(fastenerInfo(k as FastenerKind))), ["EN", "MIL / NAS", "JIS", "Maker"]);
  assert.equal(sizeForHole("gland", 20.5), "M20");
  assert.equal(sizeForHole("ms35489", 17.5), "MS35489-13");
  assert.equal(sizeForHole("gland", 23), null);
  const fam = Object.fromEntries(FASTENERS.map(f => [f.kind, familyOf(f)]));
  assert.deepEqual([fam.iso7045, fam.ms51957, fam.nas1149, fam.b183, fam.din976, fam.insert, fam.fan40, fam.bearing], ["ISO", "MIL / NAS", "MIL / NAS", "ASME", "DIN", "Maker", "Maker", "ISO"]);
  assert.deepEqual(searchFasteners("torx").map(f => f.kind), ["iso14583", "iso14581"]);
  assert.deepEqual(searchFasteners("heat-set").map(f => f.kind), ["insert"]);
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
