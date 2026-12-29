// Size tables of the Toolbox's cross recess, Torx, self-tapping and MIL / NAS hardware, cap, wing and square nuts,
// threaded rod and heat-set inserts (FR-ASM-028). Every row comes from a published table, named beside it; what is
// only drawn (recess depth and wing width, wing corners, an insert's knurl bands) is worked out in fasteners.ts.
import type { Row } from "./fasteners";

type Rows = Record<string, Row>;
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** Torx sockets (ISO 10664:2014, table 1): across the points A, across the hollows B. */
const TORX: Record<number, [number, number]> = { 6: [1.75, 1.27], 8: [2.4, 1.75], 10: [2.8, 2.05], 15: [3.35, 2.4], 20: [3.95, 2.85], 25: [4.5, 3.25], 30: [5.6, 4.05], 45: [7.93, 5.64], 50: [8.95, 6.45] };
const torx = (n: number) => ({ tx: TORX[n][0], tb: TORX[n][1] });

/** ISO 7045:2011, table 1: head Ø dk, height k, type H cross recess Ø m. */
export const T7045: Rows = Object.fromEntries(([["M1.6", 1.6, 3.2, 1.3, 1.7], ["M2", 2, 4, 1.6, 1.9], ["M2.5", 2.5, 5, 2.1, 2.7], ["M3", 3, 5.6, 2.4, 3], ["M4", 4, 8, 3.1, 4.4],
  ["M5", 5, 9.5, 3.7, 4.9], ["M6", 6, 12, 4.6, 6.9], ["M8", 8, 16, 6, 9], ["M10", 10, 20, 7.5, 10.1]] as const).map(([n, d, dk, k, cm]) => [n, { d, dk, k, cm }]));
/** ISO 14583:2011 (Westfield Fasteners' specification): the same heads with a Torx socket, depth t max. */
export const T14583: Rows = Object.fromEntries(([["M2", 2, 4, 1.6, 6, 0.77], ["M2.5", 2.5, 5, 2.1, 8, 1.04], ["M3", 3, 5.6, 2.4, 10, 1.27], ["M4", 4, 8, 3.1, 20, 1.66], ["M5", 5, 9.5, 3.7, 25, 1.91],
  ["M6", 6, 12, 4.6, 30, 2.42], ["M8", 8, 16, 6, 45, 3.18], ["M10", 10, 20, 7.5, 50, 4.02]] as const).map(([n, d, dk, k, s, t]) => [n, { d, dk, k, t, ...torx(s) }]));

/** A 90° countersunk head: the cone from Ø dk down to Ø d, and above it the rim that makes up the head height k. */
const csk = (d: number, dk: number, k: number): Row => ({ d, dk, k, ct: r4(k - (dk - d) / 2) });
/** ISO 7046-1:2011 / 7046-2:1990, table 1: actual head Ø dk max, k max, type H recess Ø m (series 1). */
export const T7046: Rows = Object.fromEntries(([["M1.6", 1.6, 3, 1, 1.6], ["M2", 2, 3.8, 1.2, 1.9], ["M2.5", 2.5, 4.7, 1.5, 2.9], ["M3", 3, 5.5, 1.65, 3.2], ["M4", 4, 8.4, 2.7, 4.6], ["M5", 5, 9.3, 2.7, 5.2],
  ["M6", 6, 11.3, 3.3, 6.8], ["M8", 8, 15.8, 4.65, 8.9], ["M10", 10, 18.3, 5, 10]] as const).map(([n, d, dk, k, cm]) => [n, { ...csk(d, dk, k), cm }]));
/** ISO 14581:2013, table 1: the same heads with a Torx socket, depth t max. */
export const T14581: Rows = Object.fromEntries(([["M2", 2, 3.8, 1.2, 6, 0.64], ["M2.5", 2.5, 4.7, 1.5, 8, 0.79], ["M3", 3, 5.5, 1.65, 10, 0.83], ["M4", 4, 8.4, 2.7, 20, 1.53], ["M5", 5, 9.3, 2.7, 25, 1.51],
  ["M6", 6, 11.3, 3.3, 30, 1.78], ["M8", 8, 15.8, 4.65, 45, 2.54], ["M10", 10, 18.3, 5, 50, 2.8]] as const).map(([n, d, dk, k, s, t]) => [n, { ...csk(d, dk, k), t, ...torx(s) }]));

/** Tapping screw threads (ISO 1478:1999): pitch, core Ø d2 max, point length y of type C; stocked lengths from ISO 7049 / 7050. */
const ST: Record<string, [number, number, number, number, number, number]> = {
  "ST2.2": [2.2, 0.8, 1.63, 2, 4.5, 16], "ST2.9": [2.9, 1.1, 2.18, 2.6, 6.5, 19], "ST3.5": [3.5, 1.3, 2.64, 3.2, 9.5, 25], "ST4.2": [4.2, 1.4, 3.1, 3.7, 9.5, 32],
  "ST4.8": [4.8, 1.6, 3.58, 4.3, 9.5, 38], "ST5.5": [5.5, 1.8, 4.17, 5, 13, 38], "ST6.3": [6.3, 1.8, 4.88, 6, 13, 38], "ST8": [8, 2.1, 6.2, 7.5, 16, 50], "ST9.5": [9.5, 2.1, 7.85, 8, 16, 50],
};
const tapping = (rows: readonly (readonly [string, number, number, number])[], flat: boolean): Rows => Object.fromEntries(rows.map(([n, dk, k, cm]) => {
  const [d, p, core, y, lmin, lmax] = ST[n];
  return [n, { ...(flat ? csk(d, dk, k) : { d, dk, k }), cm, p, core, y, lmin, lmax }];
}));
export const ST_LENGTHS = [4.5, 6.5, 9.5, 13, 16, 19, 22, 25, 32, 38, 45, 50];
/** ISO 7049:2011 pan heads: dk max, k max, type H recess Ø m. */
export const T7049 = tapping([["ST2.2", 4, 1.6, 1.9], ["ST2.9", 5.6, 2.4, 3], ["ST3.5", 7, 2.6, 3.9], ["ST4.2", 8, 3.1, 4.4], ["ST4.8", 9.5, 3.7, 4.9], ["ST5.5", 11, 4, 6.4], ["ST6.3", 12, 4.6, 6.9], ["ST8", 16, 6, 9], ["ST9.5", 20, 7.5, 10.1]], false);
/** ISO 7050:2011 countersunk heads. */
export const T7050 = tapping([["ST2.2", 3.8, 1.1, 1.9], ["ST2.9", 5.5, 1.7, 3.2], ["ST3.5", 7.3, 2.35, 4.4], ["ST4.2", 8.4, 2.6, 4.6], ["ST4.8", 9.3, 2.8, 5.2], ["ST5.5", 10.3, 3, 6.6], ["ST6.3", 11.3, 3.15, 6.8], ["ST8", 15.8, 4.65, 8.9], ["ST9.5", 18.3, 5.25, 10]], true);

// ---------- MIL and NAS (inches; limits from the DLA item data on military-fasteners.com) ----------
const mm = (v: number) => Math.round(v * 25.4 * 1000) / 1000;
const tpi = (n: string) => r4(25.4 / +n.split("-")[1]);
/** MS51957 pan head, UNC: head Ø max, height max. The recess is drawn as wide as ISO 7045's (0.54 of the head). */
export const TMS51957: Rows = Object.fromEntries(([["#2-56", 0.086, 0.167, 0.062], ["#4-40", 0.112, 0.219, 0.08], ["#6-32", 0.138, 0.27, 0.097], ["#8-32", 0.164, 0.322, 0.115], ["#10-24", 0.19, 0.373, 0.133],
  ["1/4-20", 0.25, 0.492, 0.175]] as const).map(([n, d, dk, k]) => [n, { d: mm(d), dk: mm(dk), k: mm(k), cm: mm(0.54 * dk), p: tpi(n) }]));
/** Half the 100° countersink angle: height of the cone per mm of radius. */
export const TAN50 = Math.tan((50 * Math.PI) / 180);
/** MS24693 100° countersunk head: Ø max to sharp corners, so the height is the cone's. */
export const TMS24693: Rows = Object.fromEntries(([["#4-40", 0.112, 0.225], ["#6-32", 0.138, 0.279], ["#8-32", 0.164, 0.332], ["#10-32", 0.19, 0.385], ["1/4-28", 0.25, 0.507]] as const)
  .map(([n, d, dk]) => [n, { d: mm(d), dk: mm(dk), k: r4((mm(dk) - mm(d)) / 2 / TAN50), cm: mm(0.54 * dk), p: tpi(n) }]));
/** NAS1351 socket head cap screw, UNF (UNC below #10): head Ø and height, hex key; key engagement as ASME B18.3. */
export const TNAS1351: Rows = Object.fromEntries(([["#8-32", 0.164, 0.27, 0.164, 0.1406, 0.077], ["#10-32", 0.19, 0.312, 0.19, 0.1562, 0.09], ["1/4-28", 0.25, 0.375, 0.25, 0.1875, 0.12], ["5/16-24", 0.3125, 0.469, 0.3125, 0.25, 0.151],
  ["3/8-24", 0.375, 0.562, 0.375, 0.3125, 0.182]] as const).map(([n, d, dk, k, s, t]) => [n, { d: mm(d), dk: mm(dk), k: mm(k), s: mm(s), t: mm(t), p: tpi(n) }]));
/** MS21042 reduced self-locking nut: height max, across flats max, washer face Ø and thickness. */
export const TMS21042: Rows = Object.fromEntries(([["#4-40", 0.112, 0.125, 0.158, 0.206, 0.01], ["#6-32", 0.138, 0.141, 0.19, 0.244, 0.01], ["#8-32", 0.164, 0.188, 0.221, 0.29, 0.015], ["#10-32", 0.19, 0.188, 0.252, 0.33, 0.015],
  ["1/4-28", 0.25, 0.219, 0.316, 0.42, 0.019], ["5/16-24", 0.3125, 0.266, 0.378, 0.52, 0.023], ["3/8-24", 0.375, 0.282, 0.44, 0.62, 0.03]] as const).map(([n, d, m, s, dc, c]) => [n, { d: mm(d), m: mm(m), s: mm(s), dc: mm(dc), c: mm(c), p: tpi(n) }]));
/** NAS1149 flat washer, 0.032 in thick: middle of the limits of the hole and the outside Ø. Sizes by the screw. */
export const TNAS1149: Rows = Object.fromEntries(([["#4", 0.112, 0.125, 0.3195], ["#6", 0.138, 0.149, 0.3825], ["#8", 0.164, 0.174, 0.3825], ["#10", 0.19, 0.203, 0.4455], ["1/4", 0.25, 0.265, 0.5075], ["5/16", 0.3125, 0.328, 0.5695],
  ["3/8", 0.375, 0.39, 0.6325], ["1/2", 0.5, 0.515, 0.8825]] as const).map(([n, d, d1, d2]) => [n, { d: mm(d), d1: mm(d1), d2: mm(d2), h: mm(0.032) }]));

/** The part's own number in its MIL / NAS standard ("NAS1351-3-12", "MS21042-3", "NAS1149F0332P"); null where the dash number is a list entry. */
export function milNumber(kind: string, size: string, length = 0): string | null {
  const n = size.split("-")[0], num = /^#(\d+)$/.exec(n)?.[1];
  // #4 to #8 are 04 to 08; from #10 (3/16) up sixteenths of an inch
  const f = /^(\d+)\/(\d+)$/.exec(n), dash = num === "10" ? "3" : num ? num.padStart(2, "0") : f ? String((16 * +f[1]) / +f[2]) : null;
  if (!dash) return null;
  if (kind === "nas1351") return `NAS1351-${dash}-${Math.round((length / 25.4) * 16)}`;
  if (kind === "ms21042") return `MS21042-${dash}`;
  if (kind === "nas1149") return num && num !== "10" ? `NAS1149FN${num}32P` : `NAS1149F${dash.padStart(2, "0")}32P`;
  return null;
}

// ---------- nuts, rod, inserts ----------
/** DIN 1587:2014 hexagon domed cap nut (Westfield Fasteners' specification): s, hex height m, dome Ø dk, total height h, thread depth t max. */
export const T1587: Rows = Object.fromEntries(([["M4", 4, 7, 3.2, 6.5, 8, 5.74], ["M5", 5, 8, 4, 7.5, 10, 7.79], ["M6", 6, 10, 5, 9.5, 12, 8.29], ["M8", 8, 13, 6.5, 12.5, 15, 11.35], ["M10", 10, 16, 8, 15, 18, 13.35], ["M12", 12, 18, 10, 17, 22, 16.35],
  ["M14", 14, 21, 11, 20, 25, 18.35], ["M16", 16, 24, 13, 23, 28, 21.42], ["M20", 20, 30, 16, 28, 34, 26.42], ["M24", 24, 36, 19, 34, 42, 31.5]] as const).map(([n, d, s, m, dc, ht, bd]) => [n, { d, s, m, dc, ht, bd }]));
/** DIN 315 wing nut, rounded wings: boss Ø, height m, wing span e, wing height h, wing thickness g (max values). */
export const T315: Rows = Object.fromEntries(([["M4", 4, 8, 4.6, 20, 10.5, 1.9], ["M5", 5, 11, 6.5, 26, 13, 2.3], ["M6", 6, 13, 8, 33, 17, 2.3], ["M8", 8, 16, 10, 39, 20, 2.8], ["M10", 10, 20, 12, 51, 25, 4.4], ["M12", 12, 23, 14, 65, 33.5, 4.9],
  ["M16", 16, 29, 17, 73, 37.5, 6.4], ["M20", 20, 35, 21, 90, 46.5, 6.9], ["M24", 24, 44, 25, 110, 56.5, 9.4]] as const).map(([n, d, dc, m, we, ht, wg]) => [n, { d, dc, m, we, ht, wg }]));
/** DIN 562:2013 thin square nut: s and m max. */
export const T562: Rows = Object.fromEntries(([["M1.6", 1.6, 3.2, 1], ["M2", 2, 4, 1.2], ["M2.5", 2.5, 5, 1.6], ["M3", 3, 5.5, 1.8], ["M4", 4, 7, 2.2], ["M5", 5, 8, 2.7], ["M6", 6, 10, 3.2], ["M8", 8, 13, 4], ["M10", 10, 16, 5]] as const)
  .map(([n, d, s, m]) => [n, { d, s, m }]));
/** DIN 976-1 threaded rod: the ISO 261 coarse threads. */
export const T976: Rows = Object.fromEntries([2, 2.5, 3, 4, 5, 6, 8, 10, 12, 14, 16, 20, 24, 30, 36].map(d => [`M${d}`, { d }]));
export const ROD_LENGTHS = [20, 25, 30, 40, 50, 60, 70, 80, 100, 120, 150, 200, 250, 300, 400, 500, 1000];
/**
 * Heat-set inserts for 3D prints (ruthex RX-M series, 3djake.ch product pages; no ISO or MIL standard covers them):
 * hole Ø D, knurl Ø dk, body Ø d2, length B, least wall round the hole.
 */
export const TINSERT: Rows = Object.fromEntries(([["M2", 2, 3.2, 3.6, 3.1, 4, 1.3], ["M2.5", 2.5, 4, 4.6, 3.9, 5.7, 1.6], ["M3", 3, 4, 4.6, 3.9, 5.7, 1.6], ["M4", 4, 5.6, 6.3, 5.5, 8.1, 2.1], ["M5", 5, 6.4, 7.1, 6.3, 9.5, 2.6],
  ["M6", 6, 8, 8.7, 7.9, 12.7, 3.3], ["M8", 8, 9.6, 10.1, 9.5, 12.7, 4.5]] as const).map(([n, d, D, dk, d2, B, wall]) => [n, { d, D, dk, d2, B, wall }]));
