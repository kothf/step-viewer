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
  if (kind === "ms35489") return size;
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

// ---------- cable entries ----------
/**
 * Polyamide cable glands with a metric thread (EN 60423 × 1.5, EN 62444): LAPP SKINTOP ST-M, LAPP main catalogue 2018-19 p. 684.
 * Wrench size s, height above the panel ht (overall length less the thread), thread length B, thinnest and thickest cable cl and d1.
 */
export const TGLAND: Rows = Object.fromEntries(([[12, 15, 30, 8, 3.5, 7], [16, 19, 34, 8, 4.5, 10], [20, 25, 37, 9, 7, 13], [25, 30, 40, 10, 8, 17], [32, 36, 47, 10, 11, 21], [40, 46, 52, 10, 16, 28], [50, 55, 62, 12, 27, 35], [63, 66, 71, 12, 34, 45]] as const)
  .map(([d, s, l, B, cl, d1]) => [`M${d}`, { d, p: 1.5, s, ht: l - B, B, cl, d1 }]));
/** Lock nuts for them, nickel-plated brass: LAPP SKINDICHT SM-PE-M data sheet (wrenching flats and thickness, given in inches). */
export const TGLANDNUT: Rows = Object.fromEntries(([[12, 15, 3.5], [16, 19, 3.5], [20, 24, 3.7], [25, 30, 4.2], [32, 36, 4.7], [40, 46, 5.5], [50, 60, 5.5], [63, 70, 7]] as const)
  .map(([d, s, m]) => [`M${d}`, { d, p: 1.5, s, m }]));
const inch = (v: number) => Math.round(v * 25400) / 1000;
/** MS35489 rubber grommets (DLA dimensions, military-fasteners.com): bore d, groove Ø = panel hole D, flange Ø dc, groove width g, overall height h. */
export const TMS35489: Rows = Object.fromEntries(([[4, 0.188, 0.312, 0.438, 0.062, 0.188], [6, 0.25, 0.438, 0.625, 0.062, 0.188], [11, 0.375, 0.625, 0.875, 0.062, 0.312], [12, 0.375, 1, 1.25, 0.062, 0.25], [13, 0.437, 0.688, 0.938, 0.062, 0.312],
  [19, 0.688, 1, 1.312, 0.062, 0.375], [21, 0.75, 1.438, 1.812, 0.062, 0.375], [23, 1, 1.375, 1.75, 0.125, 0.5], [27, 1.5, 1.75, 2.125, 0.062, 0.438]] as const)
  .map(([n, d, D, dc, g, h]) => [`MS35489-${n}`, { d: inch(d), D: inch(D), dc: inch(dc), B: inch(g), c: Math.round(((h - g) / 2) * 25400) / 1000 }]));

// ---------- case hardware (Keystone Electronics catalogue M75; no ISO or MIL standard covers these) ----------
/** Unified threads by number: major Ø and pitch, mm. */
const UTS = { 4: [2.845, 25.4 / 40], 6: [3.505, 25.4 / 32], 8: [4.166, 25.4 / 32], 10: [4.826, 25.4 / 32] } as const;
/** The thread or screw a case part takes, by its major Ø ("#8-32"). */
export const utsName = (d: number) => ({ 2845: "#4-40", 3505: "#6-32", 4166: "#8-32", 4826: "#10-32" } as Record<number, string>)[Math.round(d * 1000)] ?? "";
/** A case part's size as listed: two dimensions in mm and the maker's number, "50.8 x 25.4 (7171)" (a bare number would also sort by itself). */
const sized = (a: number, b: number, n: number | string) => `${Math.round(inch(a) * 10 + 1e-6) / 10} x ${Math.round(inch(b) * 10 + 1e-6) / 10} (${n})`;
/** Rubber feet with a screw recess, p. 138 fig. 1: Ø A, height B, recess Ø C and depth D, hole E, screw. */
export const TFOOT: Rows = Object.fromEntries(([[720, 0.5, 0.25, 0.25, 0.187, 0.125, 4], [721, 0.625, 0.312, 0.25, 0.187, 0.125, 4], [722, 0.718, 0.437, 0.25, 0.218, 0.125, 4]] as const)
  .map(([n, A, B, C, D, E, u]) => [sized(A, B, n), { d: UTS[u][0], D: inch(A), B: inch(B), dk: inch(C), t: inch(D), d1: inch(E) }]));
/** Tapered feet with a moulded-in washer, p. 138 fig. 3: there D is the thickness left under the screw head. */
export const TFOOTW: Rows = Object.fromEntries(([[724, 0.687, 0.25, 0.343, 0.125, 0.155, 6], [725, 0.875, 0.312, 0.406, 0.187, 0.187, 8], [726, 1.062, 0.437, 0.468, 0.234, 0.2, 10], [727, 0.562, 0.375, 0.218, 0.187, 0.115, 4],
  [728, 0.75, 0.437, 0.265, 0.25, 0.148, 6], [729, 0.937, 0.625, 0.359, 0.328, 0.174, 8]] as const)
  .map(([n, A, B, C, D, E, u]) => [sized(A, B, n), { d: UTS[u][0], D: inch(A), B: inch(B), dk: inch(C), t: inch(B - D), d1: inch(E) }]));
/** Self-adhesive bumpers, p. 138: Ø and height; the 780 series is flat, the 783 series domed. */
export const TBUMPER: Rows = Object.fromEntries(([["780", 0.375, 0.125], ["781", 0.5, 0.06], ["782", 0.5, 0.14]] as const).map(([n, D, B]) => [sized(D, B, n), { d: inch(D), D: inch(D), B: inch(B) }]));
export const TBUMPERD: Rows = Object.fromEntries(([["783", 0.25, 0.062], ["784", 0.335, 0.085], ["785", 0.44, 0.2]] as const).map(([n, D, B]) => [sized(D, B, n), { d: inch(D), D: inch(D), B: inch(B) }]));
/** Round instrument handles, aluminium, p. 101: centres w, height ht, rod Ø D, thread in the legs (its depth, 2 d, is drawn, not given). */
export const THANDLE: Rows = Object.fromEntries(([[7170, 1.25, 1, 0.156, 4], [9117, 1.5, 1, 0.187, 6], [7171, 2, 1, 0.156, 4], [9118, 2, 1, 0.187, 6], [7172, 3, 1, 0.156, 4], [9119, 3, 1, 0.187, 6], [7173, 3, 1.5, 0.25, 8], [510, 3.5, 1.5, 0.25, 8], [7174, 4, 1.5, 0.25, 8],
  [7176, 4, 1.5, 0.312, 10], [511, 4.5, 1.5, 0.25, 8], [512, 5, 1.5, 0.25, 8], [521, 5, 1.5, 0.312, 10], [514, 6, 1.5, 0.25, 8], [7178, 6, 1.5, 0.312, 10]] as const)
  .map(([n, w, ht, D, u]) => [sized(w, ht, n), { d: UTS[u][0], p: UTS[u][1], w: inch(w), ht: inch(ht), D: inch(D), bd: Math.round(2 * UTS[u][0] * 100) / 100 }]));
/** Threaded angle brackets, p. 128: thickness h, width w, foot length la with its threaded hole xa from the back, upright lb with a plain hole d1 xb up. */
export const TBRACKET: Rows = Object.fromEntries(([[612, 0.062, 0.25, 0.375, 0.25, 0.343, 0.203, 0.13, 4], [616, 0.047, 0.25, 0.312, 0.187, 0.453, 0.265, 0.136, 4], [634, 0.032, 0.281, 0.375, 0.218, 0.375, 0.218, 0.14, 6]] as const)
  .map(([n, h, w, la, xa, lb, xb, d1, u]) => [sized(la, lb, n), { d: UTS[u][0], p: UTS[u][1], h: inch(h), w: inch(w), la: inch(la), xa: inch(xa), lb: inch(lb), xb: inch(xb), d1: inch(d1) }]));

/** JIS B 1111 cross recessed pan head screws (globalfastener.com standards page): dk and k max, recess m. */
export const TJIS1111: Rows = Object.fromEntries(([["M2", 2, 3.5, 1.3, 2.1], ["M2.5", 2.5, 4.5, 1.7, 2.5], ["M3", 3, 5.5, 2, 3.5], ["M4", 4, 7, 2.6, 4.1], ["M5", 5, 9, 3.4, 4.8], ["M6", 6, 10.5, 4, 6.2], ["M8", 8, 14, 5.4, 7.7]] as const)
  .map(([n, d, dk, k, cm]) => [n, { d, dk, k, cm }]));
