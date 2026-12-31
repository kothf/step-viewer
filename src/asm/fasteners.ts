// Toolbox (FR-ASM-028): standard parts generated as parametric parts: ISO screws, set screws, nuts,
// washers, dowel and spring pins, DIN 6885 keys and deep groove ball bearings. Global variables drive
// the sketch dimensions and feature depths, and each size is a configuration (its variables), so a part
// can be switched to another size like any configured part. Every part has its axis on Z. Parts that sit
// on the hole (screw heads, nuts, washers, keys) have that face on z = 0 facing -Z; parts that go in
// flush (countersunk and set screws, pins, bearings) have their top face on z = 0 facing +Z. Placing one
// on a hole is a concentric mate on the axis plus a coincident one on that face.
import { newPart } from "../model/doc";
import { activate, captureState } from "../model/configs";
import { refreshExprs } from "../model/params";
import type { ExtrudeFeature, Feature, GlobalVar, Num, PartDoc, SketchFeature, SkDim, SkEnt, SkRel, V3 } from "../model/types";
import { BLOWER_SIZES, FANS, FAN_SIZES, blowerFrame, fanById, fanFrame } from "../flow/fans";
import { findMaterial, toRef } from "../tools/materials";
import { ROD_LENGTHS, ST_LENGTHS, T1587, T315, T562, T7045, T7046, T7049, T7050, T976, T14581, T14583, TINSERT, TMS21042, TMS24693, TMS51957, TNAS1149, TNAS1351, TBRACKET, TBUMPER, TBUMPERD, TFOOT, TFOOTW, TGLAND, TGLANDNUT, THANDLE, TJIS1111, TMS35489, milNumber, utsName } from "./toolboxTables";
import { PANEL_TABLES, isPanelKind, panelSteps, type E, type PanelKind } from "./panelParts";
import { pinDia } from "./panelSteps";
import type { TubeKind } from "./tubes";
import { INDICATOR_KINDS } from "./indicators";
import type { Tone } from "./panelSteps";
import { SOCKET_KINDS } from "./sockets";
import { TRANSFORMER_KINDS } from "./transformers";
import { CHASSIS_KINDS, CHASSIS_MAKERS, CHASSIS_TABLES } from "./chassisParts";
import { CONNECTOR_KINDS, CONNECTOR_TABLES } from "./connectors";

export type FastenerKind = "iso4762" | "iso4017" | "iso4014" | "iso7380" | "iso10642" | "iso4026"
  | "iso4032" | "iso4035" | "iso7040" | "iso4161" | "iso7089" | "iso7092" | "iso7093"
  | "iso2338" | "iso8752" | "din6885" | "bearing" | "bearingf" | "thrust" | "linear" | "needle" | "standoff" | "standoffm" | "spacer" | "din127" | "din471" | "din472"
  | "b183" | "b1821" | "b1822" | "b1822m" | "b1822w"
  | "iso7045" | "iso7046" | "iso14583" | "iso14581" | "iso7049" | "iso7050" | "din976" | "din1587" | "din315" | "din562" | "insert"
  | "ms51957" | "ms24693" | "nas1351" | "ms21042" | "nas1149"
  | "jis1111" | "gland" | "glandnut" | "ms35489" | "foot" | "footw" | "bumper" | "bumperd" | "handle" | "bracket"
  | PanelKind
  /** Axial fans by frame side (mm): `fan40`, `fan120`, … (rows = models, see flow/fans.ts). */
  | `fan${number}`
  /** Radial blowers by body side (mm): `blower51`. */
  | `blower${number}`;

/**
 * Per size: d nominal (pin Ø, key width, bearing bore), dk head Ø, k head height, s key (hex socket or
 * across flats), t socket depth, m nut height, d1/d2/h washer (d1 also a spring pin's bore), dc/c collar or
 * flange Ø and height, b/hk key width and height, D/B bearing outside Ø and width, lmin/lmax length range.
 */
export interface Row {
  d: number; dk?: number; k?: number; s?: number; t?: number; m?: number; d1?: number; d2?: number; h?: number; dc?: number; c?: number; hk?: number; b?: number; D?: number; B?: number; lmin?: number; lmax?: number;
  /** Detail values `detailRow` works out per size and length: tip/edge chamfer, head chamfer, thread length and Ø, bearing shield radii and depth. */
  ch?: number; hc?: number; tl?: number; td?: number; si?: number; so?: number; sd?: number;
  /** Male standoff: stud length; its internal thread depth. Split rings and spring washers: the opening's width. */
  ls?: number; bd?: number; g?: number;
  /** Inch sizes: thread pitch (mm), from the threads per inch. */
  p?: number;
  /** Fans (d = frame side, D = bore, dc = hub Ø): frame thickness, mounting hole pitch and Ø. */
  ft?: number; fp?: number; fh?: number;
  /** Radial blowers (d = body side, D = inlet Ø, ft = thickness): outlet width and height, wall. */
  bw?: number; bh?: number; bt?: number;
  /** Cross recess: Ø m and wing width (`detail`: drawn). Torx: across the points and across the hollows. */
  cm?: number; cb?: number; tx?: number; tb?: number;
  /** Countersunk heads: the rim above the cone. Pan heads: rounding of the head's top edge. */
  ct?: number; hr?: number;
  /** Tapping screws: thread core Ø and point length. */
  core?: number; y?: number;
  /** Cap and wing nuts: total height; wing nuts: span, wing thickness and corner radius. */
  ht?: number; we?: number; wg?: number; wr?: number;
  /** Heat-set inserts: least wall round the hole (not drawn). */
  wall?: number;
  /** Handles: hole centres; brackets: width, leg lengths (foot, upright) and hole distances from the outside corner. */
  w?: number; la?: number; lb?: number; xa?: number; xb?: number;
  /** Cable glands: the thinnest cable they hold (not drawn). */
  cl?: number;
  /** Panel parts and tubes: their own named variables (panelParts.ts), other names of the size, where its sizes come from, and whether they are only the usual ones. */
  x?: Record<string, number>; also?: string; src?: string; est?: true; half?: true; loose?: true;
}

/** The table columns (all but a panel part's own variables). */
type RK = Exclude<keyof Row, "x" | "also" | "src" | "est" | "half" | "loose">;

/** ISO 261 coarse pitches by nominal Ø (the thread drawn on screws and nuts). */
export const COARSE_PITCH: Record<number, number> = { 1.6: 0.35, 2: 0.4, 2.5: 0.45, 3: 0.5, 3.5: 0.6, 4: 0.7, 5: 0.8, 6: 1, 8: 1.25, 10: 1.5, 12: 1.75, 14: 2, 16: 2, 20: 2.5, 24: 3, 30: 3.5, 36: 4, 42: 4.5, 48: 5, 56: 5.5, 64: 6 };
const r2 = (v: number) => Math.round(v * 100) / 100;

const T4762: Record<string, Row> = {
  "M1.6": { d: 1.6, dk: 3, k: 1.6, s: 1.5, t: 0.7 },
  M2: { d: 2, dk: 3.8, k: 2, s: 1.5, t: 1 }, "M2.5": { d: 2.5, dk: 4.5, k: 2.5, s: 2, t: 1.1 }, M3: { d: 3, dk: 5.5, k: 3, s: 2.5, t: 1.3 },
  M4: { d: 4, dk: 7, k: 4, s: 3, t: 2 }, M5: { d: 5, dk: 8.5, k: 5, s: 4, t: 2.5 }, M6: { d: 6, dk: 10, k: 6, s: 5, t: 3 },
  M8: { d: 8, dk: 13, k: 8, s: 6, t: 4 }, M10: { d: 10, dk: 16, k: 10, s: 8, t: 5 }, M12: { d: 12, dk: 18, k: 12, s: 10, t: 6 },
  M14: { d: 14, dk: 21, k: 14, s: 12, t: 7 }, M16: { d: 16, dk: 24, k: 16, s: 14, t: 8 }, M20: { d: 20, dk: 30, k: 20, s: 17, t: 10 },
  M24: { d: 24, dk: 36, k: 24, s: 19, t: 12 }, M30: { d: 30, dk: 45, k: 30, s: 22, t: 15.5 },
  M36: { d: 36, dk: 54, k: 36, s: 27, t: 19 }, M42: { d: 42, dk: 63, k: 42, s: 32, t: 24 }, M48: { d: 48, dk: 72, k: 48, s: 36, t: 28 },
  M56: { d: 56, dk: 84, k: 56, s: 41, t: 34 }, M64: { d: 64, dk: 96, k: 64, s: 46, t: 38 },
};
const T4017: Record<string, Row> = {
  "M1.6": { d: 1.6, s: 3.2, k: 1.1 },
  M2: { d: 2, s: 4, k: 1.4 }, "M2.5": { d: 2.5, s: 5, k: 1.7 }, M3: { d: 3, s: 5.5, k: 2 }, M4: { d: 4, s: 7, k: 2.8 },
  M5: { d: 5, s: 8, k: 3.5 }, M6: { d: 6, s: 10, k: 4 }, M8: { d: 8, s: 13, k: 5.3 }, M10: { d: 10, s: 16, k: 6.4 },
  M12: { d: 12, s: 18, k: 7.5 }, M14: { d: 14, s: 21, k: 8.8 }, M16: { d: 16, s: 24, k: 10 }, M20: { d: 20, s: 30, k: 12.5 },
  M24: { d: 24, s: 36, k: 15 }, M30: { d: 30, s: 46, k: 18.7 }, M36: { d: 36, s: 55, k: 22.5 },
  M42: { d: 42, s: 65, k: 26 }, M48: { d: 48, s: 75, k: 30 }, M56: { d: 56, s: 85, k: 35 }, M64: { d: 64, s: 95, k: 40 },
};
const T7380: Record<string, Row> = {
  M3: { d: 3, dk: 5.7, k: 1.65, s: 2, t: 1.04 }, M4: { d: 4, dk: 7.6, k: 2.2, s: 2.5, t: 1.3 }, M5: { d: 5, dk: 9.5, k: 2.75, s: 3, t: 1.56 },
  M6: { d: 6, dk: 10.5, k: 3.3, s: 4, t: 2.08 }, M8: { d: 8, dk: 14, k: 4.4, s: 5, t: 2.6 }, M10: { d: 10, dk: 17.5, k: 5.5, s: 6, t: 3.12 },
  M12: { d: 12, dk: 21, k: 6.6, s: 8, t: 4.16 }, M16: { d: 16, dk: 28, k: 8.8, s: 10, t: 5.2 },
};
const T4032: Record<string, Row> = {
  "M1.6": { d: 1.6, s: 3.2, m: 1.3 },
  M2: { d: 2, s: 4, m: 1.6 }, "M2.5": { d: 2.5, s: 5, m: 2 }, M3: { d: 3, s: 5.5, m: 2.4 }, M4: { d: 4, s: 7, m: 3.2 },
  M5: { d: 5, s: 8, m: 4.7 }, M6: { d: 6, s: 10, m: 5.2 }, M8: { d: 8, s: 13, m: 6.8 }, M10: { d: 10, s: 16, m: 8.4 },
  M12: { d: 12, s: 18, m: 10.8 }, M14: { d: 14, s: 21, m: 12.8 }, M16: { d: 16, s: 24, m: 14.8 }, M20: { d: 20, s: 30, m: 18 },
  M24: { d: 24, s: 36, m: 21.5 }, M30: { d: 30, s: 46, m: 25.6 }, M36: { d: 36, s: 55, m: 31 },
  M42: { d: 42, s: 65, m: 34 }, M48: { d: 48, s: 75, m: 38 }, M56: { d: 56, s: 85, m: 45 }, M64: { d: 64, s: 95, m: 51 },
};
const T7089: Record<string, Row> = {
  "M1.6": { d: 1.6, d1: 1.7, d2: 4, h: 0.3 },
  M2: { d: 2, d1: 2.2, d2: 5, h: 0.3 }, "M2.5": { d: 2.5, d1: 2.7, d2: 6, h: 0.5 }, M3: { d: 3, d1: 3.2, d2: 7, h: 0.5 },
  M4: { d: 4, d1: 4.3, d2: 9, h: 0.8 }, M5: { d: 5, d1: 5.3, d2: 10, h: 1 }, M6: { d: 6, d1: 6.4, d2: 12, h: 1.6 },
  M8: { d: 8, d1: 8.4, d2: 16, h: 1.6 }, M10: { d: 10, d1: 10.5, d2: 20, h: 2 }, M12: { d: 12, d1: 13, d2: 24, h: 2.5 },
  M14: { d: 14, d1: 15, d2: 28, h: 2.5 }, M16: { d: 16, d1: 17, d2: 30, h: 3 }, M20: { d: 20, d1: 21, d2: 37, h: 3 },
  M24: { d: 24, d1: 25, d2: 44, h: 4 }, M30: { d: 30, d1: 31, d2: 56, h: 4 }, M36: { d: 36, d1: 37, d2: 66, h: 5 },
  M42: { d: 42, d1: 45, d2: 78, h: 8 }, M48: { d: 48, d1: 52, d2: 92, h: 8 }, M56: { d: 56, d1: 62, d2: 105, h: 10 }, M64: { d: 64, d1: 70, d2: 115, h: 10 },
};

// ISO 10642: theoretical head Ø with a 90° countersink, so k = (dk - d) / 2.
const T10642: Record<string, Row> = {
  M3: { d: 3, dk: 6.72, k: 1.86, s: 2, t: 1.1 }, M4: { d: 4, dk: 8.96, k: 2.48, s: 2.5, t: 1.5 }, M5: { d: 5, dk: 11.2, k: 3.1, s: 3, t: 1.9 },
  M6: { d: 6, dk: 13.44, k: 3.72, s: 4, t: 2.2 }, M8: { d: 8, dk: 17.92, k: 4.96, s: 5, t: 3 }, M10: { d: 10, dk: 22.4, k: 6.2, s: 6, t: 3.6 },
  M12: { d: 12, dk: 26.88, k: 7.44, s: 8, t: 4.3 }, M16: { d: 16, dk: 33.6, k: 8.8, s: 10, t: 4.5 }, M20: { d: 20, dk: 40.32, k: 10.16, s: 12, t: 4.8 },
};
const T4026: Record<string, Row> = {
  M2: { d: 2, s: 0.9, t: 0.8 }, "M2.5": { d: 2.5, s: 1.3, t: 1.2 }, M3: { d: 3, s: 1.5, t: 1.2 }, M4: { d: 4, s: 2, t: 1.5 },
  M5: { d: 5, s: 2.5, t: 2 }, M6: { d: 6, s: 3, t: 2 }, M8: { d: 8, s: 4, t: 3 }, M10: { d: 10, s: 5, t: 4 },
  M12: { d: 12, s: 6, t: 4.8 }, M16: { d: 16, s: 8, t: 6.4 }, M20: { d: 20, s: 10, t: 8 },
};
const T4035: Record<string, Row> = {
  M3: { d: 3, s: 5.5, m: 1.8 }, M4: { d: 4, s: 7, m: 2.2 }, M5: { d: 5, s: 8, m: 2.7 }, M6: { d: 6, s: 10, m: 3.2 },
  M8: { d: 8, s: 13, m: 4 }, M10: { d: 10, s: 16, m: 5 }, M12: { d: 12, s: 18, m: 6 }, M16: { d: 16, s: 24, m: 8 }, M20: { d: 20, s: 30, m: 10 },
};
// ISO 7040: hex part m, then the nylon insert collar (Ø dc, height c) up to the total height.
const T7040: Record<string, Row> = {
  M3: { d: 3, s: 5.5, m: 2.4, dc: 5, c: 1.6 }, M4: { d: 4, s: 7, m: 2.9, dc: 6.4, c: 2.1 }, M5: { d: 5, s: 8, m: 3.2, dc: 7.4, c: 1.8 },
  M6: { d: 6, s: 10, m: 4, dc: 9.2, c: 2 }, M8: { d: 8, s: 13, m: 5.5, dc: 12, c: 2.5 }, M10: { d: 10, s: 16, m: 6.5, dc: 14.8, c: 3.5 },
  M12: { d: 12, s: 18, m: 8, dc: 16.6, c: 4 }, M16: { d: 16, s: 24, m: 10.4, dc: 22.2, c: 5.6 }, M20: { d: 20, s: 30, m: 14.1, dc: 27.8, c: 5.9 },
};
// ISO 4161: flange Ø dc, flange height c, total height m.
const T4161: Record<string, Row> = {
  M5: { d: 5, s: 8, m: 5, dc: 11.8, c: 1 }, M6: { d: 6, s: 10, m: 6, dc: 14.2, c: 1.1 }, M8: { d: 8, s: 13, m: 8, dc: 17.9, c: 1.2 },
  M10: { d: 10, s: 15, m: 10, dc: 21.8, c: 1.5 }, M12: { d: 12, s: 18, m: 12, dc: 26, c: 1.8 }, M16: { d: 16, s: 24, m: 16, dc: 34.5, c: 2.4 },
  M20: { d: 20, s: 30, m: 20, dc: 42.8, c: 3 },
};
const T7092: Record<string, Row> = {
  M2: { d: 2, d1: 2.2, d2: 4.5, h: 0.3 }, "M2.5": { d: 2.5, d1: 2.7, d2: 5, h: 0.5 }, M3: { d: 3, d1: 3.2, d2: 6, h: 0.5 },
  M4: { d: 4, d1: 4.3, d2: 8, h: 0.5 }, M5: { d: 5, d1: 5.3, d2: 9, h: 1 }, M6: { d: 6, d1: 6.4, d2: 11, h: 1.6 },
  M8: { d: 8, d1: 8.4, d2: 15, h: 1.6 }, M10: { d: 10, d1: 10.5, d2: 18, h: 1.6 }, M12: { d: 12, d1: 13, d2: 20, h: 2 },
  M16: { d: 16, d1: 17, d2: 28, h: 2.5 }, M20: { d: 20, d1: 21, d2: 34, h: 3 },
};
const T7093: Record<string, Row> = {
  M3: { d: 3, d1: 3.2, d2: 9, h: 0.8 }, M4: { d: 4, d1: 4.3, d2: 12, h: 1 }, M5: { d: 5, d1: 5.3, d2: 15, h: 1.2 },
  M6: { d: 6, d1: 6.4, d2: 18, h: 1.6 }, M8: { d: 8, d1: 8.4, d2: 24, h: 2 }, M10: { d: 10, d1: 10.5, d2: 30, h: 2.5 },
  M12: { d: 12, d1: 13, d2: 37, h: 3 }, M16: { d: 16, d1: 17, d2: 50, h: 3 }, M20: { d: 20, d1: 22, d2: 60, h: 4 },
};
const PIN_D = [2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20];
const T2338: Record<string, Row> = Object.fromEntries(PIN_D.map(d => [String(d), { d }]));
// ISO 8752 heavy spring pins: wall s = d1 = d - 2 s.
const T8752: Record<string, Row> = Object.fromEntries(([[2, 0.4], [2.5, 0.5], [3, 0.6], [4, 0.8], [5, 1], [6, 1.2], [8, 1.5], [10, 2], [12, 2.5], [16, 3], [20, 4]] as const)
  .map(([d, s]) => [String(d), { d, d1: +(d - 2 * s).toFixed(2) }]));
// DIN 6885 form B (square ends): b × h, length range.
const T6885: Record<string, Row> = Object.fromEntries(([[2, 2, 6, 20], [3, 3, 6, 36], [4, 4, 8, 45], [5, 5, 10, 56], [6, 6, 14, 70], [8, 7, 18, 90], [10, 8, 22, 110],
  [12, 8, 28, 140], [14, 9, 36, 160], [16, 10, 45, 180], [18, 11, 50, 200], [20, 12, 56, 200]] as const)
  .map(([b, h, lmin, lmax]) => [`${b}x${h}`, { d: b, b, hk: h, lmin, lmax }]));
// Deep groove ball bearings (ISO 15), shown as one ring: bore d, outside D, width B.
const TBRG: Record<string, Row> = Object.fromEntries(([
  ["623", 3, 10, 4], ["624", 4, 13, 5], ["625", 5, 16, 5], ["626", 6, 19, 6], ["608", 8, 22, 7], ["627", 7, 22, 7], ["628", 8, 24, 8], ["609", 9, 24, 7], ["629", 9, 26, 8],
  ["6000", 10, 26, 8], ["6001", 12, 28, 8], ["6002", 15, 32, 9], ["6003", 17, 35, 10], ["6004", 20, 42, 12], ["6005", 25, 47, 12], ["6006", 30, 55, 13],
  ["6007", 35, 62, 14], ["6008", 40, 68, 15], ["6009", 45, 75, 16], ["6010", 50, 80, 16],
  ["6200", 10, 30, 9], ["6201", 12, 32, 10], ["6202", 15, 35, 11], ["6203", 17, 40, 12], ["6204", 20, 47, 14], ["6205", 25, 52, 15], ["6206", 30, 62, 16],
  ["6207", 35, 72, 17], ["6208", 40, 80, 18], ["6209", 45, 85, 19], ["6210", 50, 90, 20],
  ["6300", 10, 35, 11], ["6301", 12, 37, 12], ["6302", 15, 42, 13], ["6303", 17, 47, 14], ["6304", 20, 52, 15], ["6305", 25, 62, 17], ["6306", 30, 72, 19],
  ["6307", 35, 80, 21], ["6308", 40, 90, 23], ["6309", 45, 100, 25], ["6310", 50, 110, 27],
  ["6800", 10, 19, 5], ["6801", 12, 21, 5], ["6802", 15, 24, 5], ["6803", 17, 26, 5], ["6804", 20, 32, 7], ["6805", 25, 37, 7], ["6806", 30, 42, 7],
  ["6900", 10, 22, 6], ["6901", 12, 24, 6], ["6902", 15, 28, 7], ["6903", 17, 30, 7], ["6904", 20, 37, 9], ["6905", 25, 42, 9], ["6906", 30, 47, 9],
] as const).map(([n, d, D, B]) => [n, { d, D, B }]));
// Flanged miniature ball bearings: d, D, B and the flange Ø dc × width c (NSK / Koyo catalogue values).
const TBRGF: Record<string, Row> = Object.fromEntries(([
  ["F623", 3, 10, 4, 11.5, 1], ["F624", 4, 13, 5, 15, 1], ["F625", 5, 16, 5, 18, 1], ["F626", 6, 19, 6, 22, 1.5], ["F608", 8, 22, 7, 25, 1.5],
] as const).map(([n, d, D, B, dc, c]) => [n, { d, D, B, dc, c }]));
// Single direction thrust ball bearings (ISO 104, 511 series): bore d, outside D, height B.
const TTHRUST: Record<string, Row> = Object.fromEntries(([
  ["51100", 10, 24, 9], ["51101", 12, 26, 9], ["51102", 15, 28, 9], ["51103", 17, 30, 9], ["51104", 20, 35, 10], ["51105", 25, 42, 11],
  ["51106", 30, 47, 11], ["51107", 35, 52, 12], ["51108", 40, 60, 13], ["51110", 50, 70, 14],
] as const).map(([n, d, D, B]) => [n, { d, D, B }]));
// Linear ball bearings LM..UU (both ends sealed): shaft d, outside D, length B.
const TLINEAR: Record<string, Row> = Object.fromEntries(([
  ["LM6UU", 6, 12, 19], ["LM8UU", 8, 15, 24], ["LM10UU", 10, 19, 29], ["LM12UU", 12, 21, 30], ["LM13UU", 13, 23, 32], ["LM16UU", 16, 28, 37],
  ["LM20UU", 20, 32, 42], ["LM25UU", 25, 40, 59], ["LM30UU", 30, 45, 64],
] as const).map(([n, d, D, B]) => [n, { d, D, B }]));
// Drawn cup needle roller bearings HK (ISO 3245): roller set bore d (Fw), outside D, width B (C).
const TNEEDLE: Record<string, Row> = Object.fromEntries(([
  ["HK0408", 4, 8, 8], ["HK0509", 5, 9, 9], ["HK0609", 6, 10, 9], ["HK0808", 8, 12, 8], ["HK1010", 10, 14, 10], ["HK1210", 12, 16, 10],
  ["HK1512", 15, 21, 12], ["HK2010", 20, 26, 10], ["HK2512", 25, 32, 12],
] as const).map(([n, d, D, B]) => [n, { d, D, B }]));

// Hex standoffs (common catalogue sizes): across flats s, male stud length ls, internal thread depth bd of the male-female one.
const TSTANDOFF: Record<string, Row> = Object.fromEntries(([["M2", 2, 4, 4], ["M2.5", 2.5, 5, 5], ["M3", 3, 5.5, 6], ["M4", 4, 7, 8], ["M5", 5, 8, 8], ["M6", 6, 10, 10], ["M8", 8, 13, 12]] as const)
  .map(([n, d, s, ls]) => [n, { d, s, ls, bd: Math.min(2 * d, ls + 1) }]));
// Round spacers for a screw: bore = ISO 273 medium clearance, outside Ø.
const TSPACER: Record<string, Row> = Object.fromEntries(([["M2", 2, 2.4, 4], ["M2.5", 2.5, 2.9, 5], ["M3", 3, 3.4, 6], ["M4", 4, 4.5, 8], ["M5", 5, 5.5, 10], ["M6", 6, 6.6, 11], ["M8", 8, 9, 14], ["M10", 10, 11, 18]] as const)
  .map(([n, d, d1, d2]) => [n, { d, d1, d2 }]));
// DIN 127 B spring lock washers: d1, d2, thickness s (h), drawn flat with the split.
const T127: Record<string, Row> = Object.fromEntries(([["M3", 3, 3.1, 6.2, 0.8], ["M4", 4, 4.1, 7.6, 0.9], ["M5", 5, 5.1, 9.2, 1.2], ["M6", 6, 6.1, 11.8, 1.6], ["M8", 8, 8.2, 14.8, 2],
  ["M10", 10, 10.2, 18.1, 2.2], ["M12", 12, 12.2, 21.1, 2.5], ["M16", 16, 16.2, 27.4, 3.5], ["M20", 20, 20.2, 33.6, 4]] as const)
  .map(([n, d, d1, d2, h]) => [n, { d, d1, d2, h, g: +(0.6 * h).toFixed(2) }]));
// DIN 471 rings for shafts (normal type): shaft d1, thickness s, free Ø d3, lug width a, ring width b, groove d2 / m
// (Westfield Fasteners' DIN 471 specification). Drawn as a split ring d3 … d3 + 2b, the opening 0.6 a wide.
const T471: Record<string, Row> = Object.fromEntries(([[8, 0.8, 7.4, 3.2, 1.5, 7.6, 0.9], [10, 1, 9.3, 3.3, 1.8, 9.6, 1.1], [12, 1, 11, 3.3, 1.8, 11.5, 1.1], [14, 1, 12.9, 3.5, 2.1, 13.4, 1.1],
  [15, 1, 13.8, 3.6, 2.2, 14.3, 1.1], [16, 1, 14.7, 3.7, 2.2, 15.2, 1.1], [17, 1, 15.7, 3.8, 2.3, 16.2, 1.1], [18, 1.2, 16.5, 3.9, 2.4, 17, 1.3], [20, 1.2, 18.5, 4, 2.6, 19, 1.3],
  [22, 1.2, 20.5, 4.2, 2.8, 21, 1.3], [25, 1.2, 23.2, 4.4, 3, 23.9, 1.3], [28, 1.5, 25.9, 4.7, 3.2, 26.6, 1.6], [30, 1.5, 27.9, 5, 3.5, 28.6, 1.6], [32, 1.5, 29.6, 5.2, 3.6, 30.3, 1.6],
  [35, 1.5, 32.2, 5.6, 3.9, 33, 1.6], [40, 1.75, 36.5, 6, 4.4, 37.5, 1.85], [45, 1.75, 41.5, 6.7, 4.7, 42.5, 1.85], [50, 2, 45.8, 6.9, 5.1, 47, 2.15], [55, 2, 50.8, 7.2, 5.4, 52, 2.15],
  [60, 2, 55.8, 7.4, 5.8, 57, 2.15]] as const)
  .map(([d, s, d3, a, b, gd, m]) => [String(d), { d, h: s, d1: d3, d2: +(d3 + 2 * b).toFixed(2), b, g: +(0.6 * a).toFixed(2), D: gd, m }]));
// DIN 472 rings for bores (normal type): bore d1, s, free Ø d3, a, b, groove d2 / m (Aspen Fasteners' DIN 472 specification).
// Drawn as a split ring d3 - 2b … d3. Sizes include the outside Ø of the 6xxx bearings.
const T472: Record<string, Row> = Object.fromEntries(([[10, 1, 10.8, 3.2, 1.4, 10.4, 1.1], [12, 1, 13, 3.4, 1.7, 12.5, 1.1], [14, 1, 15.1, 3.7, 1.9, 14.6, 1.1], [15, 1, 16.2, 3.7, 2, 15.7, 1.1],
  [16, 1, 17.3, 3.8, 2, 16.8, 1.1], [17, 1, 18.3, 3.9, 2.1, 17.8, 1.1], [18, 1, 19.5, 4.1, 2.2, 19, 1.1], [19, 1, 20.5, 4.1, 2.2, 20, 1.1], [20, 1, 21.5, 4.2, 2.3, 21, 1.1],
  [22, 1, 23.5, 4.2, 2.5, 23, 1.1], [24, 1.2, 25.9, 4.4, 2.6, 25.2, 1.3], [25, 1.2, 26.9, 4.5, 2.7, 26.2, 1.3], [26, 1.2, 27.9, 4.7, 2.8, 27.2, 1.3], [28, 1.2, 30.1, 4.8, 2.9, 29.4, 1.3],
  [30, 1.2, 32.1, 4.8, 3, 31.4, 1.3], [32, 1.2, 34.4, 5.4, 3.2, 33.7, 1.3], [35, 1.5, 37.8, 5.4, 3.4, 37, 1.6], [37, 1.5, 39.8, 5.5, 3.6, 39, 1.6], [40, 1.8, 43.5, 5.8, 3.9, 42.5, 1.9],
  [42, 1.8, 45.5, 5.9, 4.1, 44.5, 1.9], [47, 1.8, 50.5, 6.4, 4.4, 49.5, 1.9], [52, 2, 56.2, 6.7, 4.7, 55, 2.2], [55, 2, 59.2, 6.8, 5, 58, 2.2], [62, 2, 66.2, 7.3, 5.5, 65, 2.2],
  [72, 2.5, 76.6, 7.8, 6.4, 75, 2.7], [80, 2.5, 85.5, 8.5, 7, 83.5, 2.7]] as const)
  .map(([d, s, d3, a, b, gd, m]) => [String(d), { d, h: s, d1: +(d3 - 2 * b).toFixed(2), d2: d3, b, g: +(0.6 * a).toFixed(2), D: gd, m }]));

// ---------- ANSI inch (UNC) ----------
const IN = 25.4, inMm = (v: number) => Math.round(v * IN * 1000) / 1000;
/** Inch rows: size ("1/4-20"), major Ø and the other values in inches; stored in mm with the pitch from the tpi. */
const inchRows = (rows: (readonly [string, number, ...number[]])[], keys: (RK)[]): Record<string, Row> =>
  Object.fromEntries(rows.map(([n, d, ...vs]) => {
    const r: Row = { d: inMm(d), p: +(IN / +n.split("-")[1]).toFixed(4) };
    keys.forEach((k, i) => { (r as unknown as Record<string, number>)[k] = inMm(vs[i]); });
    return [n, r];
  }));
// ASME B18.3 socket head cap screws: head Ø A, height H = D, hex key J, key engagement T.
const TB183 = inchRows([["#2-56", 0.086, 0.14, 0.086, 0.0781, 0.038], ["#4-40", 0.112, 0.183, 0.112, 0.0938, 0.051], ["#6-32", 0.138, 0.226, 0.138, 0.1094, 0.064],
  ["#8-32", 0.164, 0.27, 0.164, 0.1406, 0.077], ["#10-24", 0.19, 0.312, 0.19, 0.1562, 0.09], ["1/4-20", 0.25, 0.375, 0.25, 0.1875, 0.12],
  ["5/16-18", 0.3125, 0.469, 0.3125, 0.25, 0.151], ["3/8-16", 0.375, 0.562, 0.375, 0.3125, 0.182], ["7/16-14", 0.4375, 0.656, 0.4375, 0.375, 0.213],
  ["1/2-13", 0.5, 0.75, 0.5, 0.375, 0.245], ["5/8-11", 0.625, 0.938, 0.625, 0.5, 0.307], ["3/4-10", 0.75, 1.125, 0.75, 0.625, 0.37], ["1-8", 1, 1.5, 1, 0.75, 0.495]], ["dk", "k", "s", "t"]);
// ASME B18.2.1 hex cap screws: across flats F, head height H.
const TB1821 = inchRows([["1/4-20", 0.25, 0.4375, 0.1562], ["5/16-18", 0.3125, 0.5, 0.2031], ["3/8-16", 0.375, 0.5625, 0.2344], ["7/16-14", 0.4375, 0.625, 0.2812],
  ["1/2-13", 0.5, 0.75, 0.3125], ["5/8-11", 0.625, 0.9375, 0.3906], ["3/4-10", 0.75, 1.125, 0.4688], ["1-8", 1, 1.5, 0.6094]], ["s", "k"]);
// ASME B18.2.2 hex nuts: across flats F, height H.
const TB1822 = inchRows([["1/4-20", 0.25, 0.4375, 0.2188], ["5/16-18", 0.3125, 0.5, 0.2656], ["3/8-16", 0.375, 0.5625, 0.3281], ["7/16-14", 0.4375, 0.6875, 0.375],
  ["1/2-13", 0.5, 0.75, 0.4375], ["5/8-11", 0.625, 0.9375, 0.5469], ["3/4-10", 0.75, 1.125, 0.6406], ["1-8", 1, 1.5, 0.8594]], ["s", "m"]);
// ASME B18.6.3 hex machine screw nuts: across flats F, height H.
const TB1822M = inchRows([["#2-56", 0.086, 0.1875, 0.0625], ["#4-40", 0.112, 0.25, 0.0938], ["#6-32", 0.138, 0.3125, 0.1094], ["#8-32", 0.164, 0.3438, 0.125],
  ["#10-24", 0.19, 0.375, 0.125]], ["s", "m"]);
// ASME B18.22.1 plain washers, type A narrow (SAE): inside Ø, outside Ø, thickness.
const TB1822W = inchRows([["#6-32", 0.138, 0.156, 0.375, 0.049], ["#8-32", 0.164, 0.188, 0.438, 0.049], ["#10-24", 0.19, 0.219, 0.5, 0.049],
  ["1/4-20", 0.25, 0.281, 0.625, 0.065], ["5/16-18", 0.3125, 0.344, 0.688, 0.065], ["3/8-16", 0.375, 0.406, 0.812, 0.065], ["7/16-14", 0.4375, 0.469, 0.922, 0.065],
  ["1/2-13", 0.5, 0.531, 1.062, 0.095], ["5/8-11", 0.625, 0.656, 1.312, 0.095], ["3/4-10", 0.75, 0.812, 1.469, 0.134], ["1-8", 1, 1.062, 2, 0.134]], ["d1", "d2", "h"]);

export type ToolboxGroup = "Screws" | "Nuts" | "Inserts" | "Washers" | "Spacers" | "Pins" | "Keys" | "Retaining rings" | "Bearings" | "Cables" | "Hardware" | "Panel parts" | "Switches" | "Knobs" | "Lamps and meters" | "Connectors" | "Tubes" | "Indicators" | "Tube sockets" | "Transformers" | "Capacitors" | "Heatsinks" | "Fans";
/** How a part sits on a hole: on its z = 0 face facing -Z ("under" the head, a nut or washer), or flush with its top (+Z on z = 0). */
export type SeatKind = "under" | "flush";
export interface FastenerInfo {
  kind: FastenerKind; label: string; name: string; group: ToolboxGroup; seat: SeatKind;
  /** Takes a length (screws, pins, keys). */
  screw: boolean;
  table: Record<string, Row>;
  /** Preferred length range as multiples of d (default 1.5 d to 10 d), unless the row has lmin/lmax. */
  len?: [number, number];
  /** Fixed preferred lengths (standoffs, spacers, tapping screws, rod), instead of `len`; a row's lmin/lmax narrows them. */
  lengths?: number[];
  /** The size a part starts with. */
  first?: string;
  /** The length a part starts with (default about 3 d). */
  usual?: number;
  /** How the size follows a clicked hole: "clear" = largest d that fits, "d" = d matches, "D" = outside Ø (else bore) matches, "hole" = the insert's hole Ø matches, absent = never. */
  fit?: "clear" | "d" | "D" | "hole";
  /** Not a screw of a bolted joint (set screws, tapping screws, threaded rod). */
  loose?: boolean;
  /** Built like this metric standard (the inch ones). */
  like?: FastenerKind;
  /** Library material (default steel) and maker, for parts sold by one maker's number. */
  mat?: string; maker?: string;
  /** Made of several materials: no mass is given. */
  mixed?: boolean;
  /** Inch sizes: lengths in inches, names "1/4-20 x 1-1/2". */
  inch?: boolean;
}

/** The tubes by base, the usual ones first, each with the size it starts with. */
const TUBE_KINDS: [TubeKind, string, string?][] = [
  ["tube9", "Noval tube", "ECC83"], ["tube8", "Octal tube", "EL34"], ["tube7", "Miniature tube, 7 pins (B7G)", "6X4"], ["tube8g", "Octal tube, shouldered bulb", "5U4G"],
  ["tube8m", "Octal tube, metal"], ["tube4", "4-pin tube (UX4)", "300B"], ["tube4c", "4-pin tube (UX4), top cap"], ["tubeb4", "4-pin tube, British (B4)"],
  ["tube9c", "Noval tube, top cap"], ["tubem", "Magnoval tube, top cap", "6P45S"], ["tuben", "Novar or magnoval tube"], ["tube12", "Compactron"],
  ["tube12c", "Compactron, top cap"], ["tubelok", "Loctal tube"], ["tube33", "7 large pins, banded bulb"], ["tube7s", "7 large pins, straight bulb"],
  ["tube5s", "5-pin rectifier"], ["tube5k", "5-pin rectifier, knob"], ["tubegu50", "GU-50 / LS50, knob"], ["tubej", "Jumbo 4-pin triode", "211"],
  ["tube813", "813, giant 7-pin base"], ["tubegm70", "GM-70 triode"], ["tubegu29", "GU-29 / 829B, twin tetrode"], ["tubegu81", "GU-81M pentode"],
  ["tubead1", "Side-contact tube (P base)"], ["tubest10", "Steel tube base, 10 pins"], ["tubenuv", "Nuvistor", "6CW4"], ["tubew8", "Subminiature, round leads"],
  ["tubew5", "Subminiature, leads in a row"], ["tubenu", "Nutube"],
];

/** The standards, in the order the panel lists them; `screw` ones take a length. */
export const FASTENERS: FastenerInfo[] = [
  { kind: "iso4762", label: "Socket head cap screw (ISO 4762)", name: "ISO 4762", group: "Screws", seat: "under", screw: true, table: T4762, fit: "clear" },
  { kind: "iso4017", label: "Hex head screw (ISO 4017)", name: "ISO 4017", group: "Screws", seat: "under", screw: true, table: T4017, fit: "clear" },
  { kind: "iso4014", label: "Hex head bolt (ISO 4014)", name: "ISO 4014", group: "Screws", seat: "under", screw: true, table: T4017, len: [5, 10], fit: "clear" },
  { kind: "iso7380", label: "Button head screw (ISO 7380)", name: "ISO 7380", group: "Screws", seat: "under", screw: true, table: T7380, len: [1.5, 6], fit: "clear" },
  { kind: "iso10642", label: "Countersunk socket screw (ISO 10642)", name: "ISO 10642", group: "Screws", seat: "flush", screw: true, table: T10642, fit: "clear" },
  { kind: "iso4026", label: "Set screw, flat point (ISO 4026)", name: "ISO 4026", group: "Screws", seat: "flush", screw: true, table: T4026, len: [1, 5], fit: "clear", loose: true },
  { kind: "iso7045", label: "Pan head screw, Phillips (ISO 7045)", name: "ISO 7045", group: "Screws", seat: "under", screw: true, table: T7045, fit: "clear" },
  { kind: "iso7046", label: "Countersunk screw, Phillips (ISO 7046)", name: "ISO 7046", group: "Screws", seat: "flush", screw: true, table: T7046, len: [2, 10], fit: "clear" },
  { kind: "iso14583", label: "Pan head screw, Torx (ISO 14583)", name: "ISO 14583", group: "Screws", seat: "under", screw: true, table: T14583, fit: "clear", like: "iso7045" },
  { kind: "iso14581", label: "Countersunk screw, Torx (ISO 14581)", name: "ISO 14581", group: "Screws", seat: "flush", screw: true, table: T14581, len: [2, 10], fit: "clear", like: "iso7046" },
  { kind: "iso7049", label: "Self-tapping screw, pan head (ISO 7049)", name: "ISO 7049", group: "Screws", seat: "under", screw: true, table: T7049, lengths: ST_LENGTHS, fit: "clear", like: "iso7045", loose: true },
  { kind: "iso7050", label: "Self-tapping screw, countersunk (ISO 7050)", name: "ISO 7050", group: "Screws", seat: "flush", screw: true, table: T7050, lengths: ST_LENGTHS, fit: "clear", like: "iso7046", loose: true },
  { kind: "jis1111", label: "Pan head screw, Phillips (JIS B 1111)", name: "JIS B 1111", group: "Screws", seat: "under", screw: true, table: TJIS1111, fit: "clear", like: "iso7045" },
  { kind: "din976", label: "Threaded rod (DIN 976)", name: "DIN 976", group: "Screws", seat: "flush", screw: true, table: T976, lengths: ROD_LENGTHS, usual: 100, fit: "clear", loose: true },
  { kind: "b183", label: "Socket head cap screw, inch (ASME B18.3)", name: "ASME B18.3", group: "Screws", seat: "under", screw: true, table: TB183, fit: "clear", like: "iso4762", inch: true },
  { kind: "b1821", label: "Hex cap screw, inch (ASME B18.2.1)", name: "ASME B18.2.1", group: "Screws", seat: "under", screw: true, table: TB1821, len: [2, 12], fit: "clear", like: "iso4014", inch: true },
  { kind: "nas1351", label: "Socket head cap screw, fine thread (NAS1351)", name: "NAS1351", group: "Screws", seat: "under", screw: true, table: TNAS1351, fit: "clear", like: "iso4762", inch: true },
  { kind: "ms51957", label: "Pan head screw, Phillips, inch (MS51957)", name: "MS51957", group: "Screws", seat: "under", screw: true, table: TMS51957, fit: "clear", like: "iso7045", inch: true },
  { kind: "ms24693", label: "Countersunk screw 100°, Phillips, inch (MS24693)", name: "MS24693", group: "Screws", seat: "flush", screw: true, table: TMS24693, len: [2, 10], fit: "clear", like: "iso7046", inch: true },
  { kind: "iso4032", label: "Hex nut (ISO 4032)", name: "ISO 4032", group: "Nuts", seat: "under", screw: false, table: T4032, fit: "clear" },
  { kind: "iso4035", label: "Thin hex nut (ISO 4035)", name: "ISO 4035", group: "Nuts", seat: "under", screw: false, table: T4035, fit: "clear" },
  { kind: "iso7040", label: "Nylon insert lock nut (ISO 7040)", name: "ISO 7040", group: "Nuts", seat: "under", screw: false, table: T7040, fit: "clear" },
  { kind: "b1822", label: "Hex nut, inch (ASME B18.2.2)", name: "ASME B18.2.2", group: "Nuts", seat: "under", screw: false, table: TB1822, fit: "clear", like: "iso4032", inch: true },
  { kind: "b1822m", label: "Machine screw nut, inch (ASME B18.6.3)", name: "ASME B18.6.3", group: "Nuts", seat: "under", screw: false, table: TB1822M, fit: "clear", like: "iso4032", inch: true },
  { kind: "iso4161", label: "Flange nut (ISO 4161)", name: "ISO 4161", group: "Nuts", seat: "under", screw: false, table: T4161, fit: "clear" },
  { kind: "din1587", label: "Domed cap nut (DIN 1587)", name: "DIN 1587", group: "Nuts", seat: "under", screw: false, table: T1587, fit: "clear" },
  { kind: "din315", label: "Wing nut (DIN 315)", name: "DIN 315", group: "Nuts", seat: "under", screw: false, table: T315, fit: "clear" },
  { kind: "din562", label: "Thin square nut (DIN 562)", name: "DIN 562", group: "Nuts", seat: "under", screw: false, table: T562, fit: "clear" },
  { kind: "ms21042", label: "Self-locking nut, reduced, inch (MS21042)", name: "MS21042", group: "Nuts", seat: "under", screw: false, table: TMS21042, fit: "clear", like: "iso4161", inch: true },
  { kind: "insert", label: "Heat-set insert", name: "Heat-set insert", group: "Inserts", seat: "flush", screw: false, table: TINSERT, fit: "hole", mat: "Brass CuZn39Pb3 (free cutting)" },
  { kind: "iso7089", label: "Plain washer (ISO 7089)", name: "ISO 7089", group: "Washers", seat: "under", screw: false, table: T7089, fit: "clear" },
  { kind: "iso7092", label: "Small washer (ISO 7092)", name: "ISO 7092", group: "Washers", seat: "under", screw: false, table: T7092, fit: "clear" },
  { kind: "iso7093", label: "Large washer (ISO 7093)", name: "ISO 7093", group: "Washers", seat: "under", screw: false, table: T7093, fit: "clear" },
  { kind: "b1822w", label: "Plain washer, inch (ASME B18.22.1 A)", name: "ASME B18.22.1", group: "Washers", seat: "under", screw: false, table: TB1822W, fit: "clear", like: "iso7089", inch: true },
  { kind: "nas1149", label: "Flat washer, inch (NAS1149)", name: "NAS1149", group: "Washers", seat: "under", screw: false, table: TNAS1149, fit: "clear", like: "iso7089", inch: true },
  { kind: "din127", label: "Spring lock washer (DIN 127 B)", name: "DIN 127 B", group: "Washers", seat: "under", screw: false, table: T127, fit: "clear" },
  { kind: "standoff", label: "Hex standoff, female-female", name: "Standoff F-F", group: "Spacers", seat: "under", screw: true, table: TSTANDOFF, lengths: [5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 60], fit: "clear" },
  { kind: "standoffm", label: "Hex standoff, male-female", name: "Standoff M-F", group: "Spacers", seat: "under", screw: true, table: TSTANDOFF, lengths: [5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40, 45, 50, 60], fit: "clear" },
  { kind: "spacer", label: "Round spacer", name: "Spacer", group: "Spacers", seat: "under", screw: true, table: TSPACER, lengths: [2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50], fit: "clear" },
  { kind: "iso2338", label: "Dowel pin (ISO 2338)", name: "ISO 2338", group: "Pins", seat: "flush", screw: true, table: T2338, len: [2, 10], fit: "d" },
  { kind: "iso8752", label: "Spring pin (ISO 8752)", name: "ISO 8752", group: "Pins", seat: "flush", screw: true, table: T8752, len: [2, 10], fit: "d" },
  { kind: "din6885", label: "Parallel key, square ends (DIN 6885 B)", name: "DIN 6885 B", group: "Keys", seat: "under", screw: true, table: T6885 },
  { kind: "din471", label: "Retaining ring for shafts (DIN 471)", name: "DIN 471", group: "Retaining rings", seat: "flush", screw: false, table: T471, fit: "d" },
  { kind: "din472", label: "Retaining ring for bores (DIN 472)", name: "DIN 472", group: "Retaining rings", seat: "flush", screw: false, table: T472, fit: "d" },
  { kind: "bearing", label: "Deep groove ball bearing (ISO 15)", name: "Ball bearing", group: "Bearings", seat: "flush", screw: false, table: TBRG, fit: "D" },
  { kind: "bearingf", label: "Flanged ball bearing", name: "Flanged ball bearing", group: "Bearings", seat: "under", screw: false, table: TBRGF, fit: "D" },
  { kind: "needle", label: "Drawn cup needle roller bearing (HK)", name: "Needle roller bearing", group: "Bearings", seat: "flush", screw: false, table: TNEEDLE, fit: "D" },
  { kind: "linear", label: "Linear ball bearing (LM..UU)", name: "Linear bearing", group: "Bearings", seat: "flush", screw: false, table: TLINEAR, fit: "D" },
  { kind: "thrust", label: "Thrust ball bearing (ISO 104)", name: "Thrust ball bearing", group: "Bearings", seat: "flush", screw: false, table: TTHRUST, fit: "D" },
  // Axial fans: frame on z = 0 to its thickness, axis on Z; the air blows towards +Z.
  ...FAN_SIZES.map((sz): FastenerInfo => ({ kind: `fan${sz}`, label: `Axial fan, ${sz} mm frame`, name: `Fan ${sz} mm`, group: "Fans", seat: "under", screw: false, table: fanTable(sz) })),
  // Radial blowers: body on z = 0 to its thickness, inlet on top (+Z), outlet on the +X side.
  ...BLOWER_SIZES.map((sz): FastenerInfo => ({ kind: `blower${sz}`, label: `Radial blower, ${sz} mm`, name: `Blower ${sz} mm`, group: "Fans", seat: "under", screw: false, table: blowerTable(sz) })),
  { kind: "gland", label: "Cable gland, metric (EN 62444)", name: "Cable gland", group: "Cables", seat: "under", screw: false, table: TGLAND, fit: "d", mat: "Nylon PA6" },
  { kind: "glandnut", label: "Cable gland lock nut (EN 60423)", name: "Cable gland lock nut", group: "Cables", seat: "under", screw: false, table: TGLANDNUT, fit: "d", mat: "Brass CuZn39Pb3 (free cutting)" },
  { kind: "ms35489", label: "Rubber grommet (MS35489)", name: "Rubber grommet", group: "Cables", seat: "under", screw: false, table: TMS35489, fit: "hole", mat: "Rubber NBR 70 Shore A" },
  { kind: "foot", label: "Rubber foot, screwed", name: "Rubber foot", group: "Hardware", seat: "under", screw: false, table: TFOOT, mat: "Rubber EPDM 70 Shore A", maker: "Keystone Electronics" },
  { kind: "footw", label: "Rubber foot, tapered", name: "Rubber foot", group: "Hardware", seat: "under", screw: false, table: TFOOTW, mat: "Rubber EPDM 70 Shore A", maker: "Keystone Electronics", like: "foot" },
  { kind: "bumper", label: "Adhesive bumper, flat", name: "Adhesive bumper", group: "Hardware", seat: "under", screw: false, table: TBUMPER, mat: "TPU 95A", maker: "Keystone Electronics" },
  { kind: "bumperd", label: "Adhesive bumper, domed", name: "Adhesive bumper", group: "Hardware", seat: "under", screw: false, table: TBUMPERD, mat: "TPU 95A", maker: "Keystone Electronics" },
  { kind: "handle", label: "Handle, round rod", name: "Handle", group: "Hardware", seat: "under", screw: false, table: THANDLE, mat: "Aluminium 6061", maker: "Keystone Electronics" },
  { kind: "bracket", label: "Angle bracket, threaded", name: "Angle bracket", group: "Hardware", seat: "under", screw: false, table: TBRACKET, maker: "Keystone Electronics" },
  { kind: "inlet", label: "Mains inlet C14 (IEC 60320)", name: "Mains inlet", group: "Connectors", seat: "under", screw: false, table: PANEL_TABLES.inlet, mixed: true, mat: "Nylon PA66-GF30", maker: "Schurter" },
  { kind: "fuse", label: "Fuse holder 5 x 20 (IEC 60127)", name: "Fuse holder", group: "Panel parts", seat: "under", screw: false, table: PANEL_TABLES.fuse, mixed: true, fit: "hole", mat: "Nylon PA66-GF30", maker: "Schurter" },
  { kind: "xlr", label: "XLR socket, D size (IEC 61076-2-103)", name: "XLR socket", group: "Connectors", seat: "under", screw: false, table: PANEL_TABLES.xlr, mixed: true, fit: "hole", maker: "Neutrik" },
  { kind: "jack63", label: "Jack 6.35 mm", name: "Jack", group: "Connectors", seat: "under", screw: false, table: PANEL_TABLES.jack63, mixed: true, fit: "hole", mat: "Nylon PA66-GF30", maker: "Neutrik" },
  { kind: "phono", label: "Phono (RCA) socket", name: "Phono (RCA) socket", group: "Connectors", seat: "under", screw: false, table: PANEL_TABLES.phono, mixed: true, fit: "hole", mat: "Brass CuZn39Pb3 (free cutting)", maker: "Keystone Electronics" },
  { kind: "pot", label: "Potentiometer, 17 mm", name: "Potentiometer", group: "Panel parts", seat: "under", screw: false, table: PANEL_TABLES.pot, mixed: true, fit: "hole", maker: "Bourns" },
  { kind: "toggle", label: "Toggle switch, one pole", name: "Toggle switch", group: "Switches", seat: "under", screw: false, table: PANEL_TABLES.toggle, mixed: true, fit: "hole", mat: "Nylon PA66-GF30", maker: "C&K" },
  { kind: "toggle2", label: "Toggle switch, two poles", name: "Toggle switch", group: "Switches", seat: "under", screw: false, table: PANEL_TABLES.toggle2, mixed: true, fit: "hole", mat: "Nylon PA66-GF30", maker: "C&K" },
  ...CONNECTOR_KINDS.map(([kind, label, name, maker, mat, first]): FastenerInfo => ({ kind, label, first, name, maker, mat, group: "Connectors", seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true, ...(Object.values(CONNECTOR_TABLES[kind])[0].D ? { fit: "hole" as const } : {}) })),
  ...CHASSIS_KINDS.map(([kind, group, label, name, maker, mat, first]): FastenerInfo => ({ kind, label, first, name, maker, mat, group, seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true, ...(Object.values(CHASSIS_TABLES[kind])[0].D ? { fit: "hole" as const } : {}) })),
  ...TRANSFORMER_KINDS.map(([kind, label, name, first]): FastenerInfo => ({ kind, label, first, name, maker: "Hammond", group: "Transformers", seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true })),
  ...TUBE_KINDS.map(([kind, label, first]): FastenerInfo => ({ kind, label, first, name: "Tube", group: "Tubes", seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true, ...(kind === "tube8m" ? {} : { mat: "Glass (borosilicate 3.3)" }) })),
  ...INDICATOR_KINDS.map(([kind, label, name, first]): FastenerInfo => ({ kind, label, first, name, group: "Indicators", seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true, mat: "Glass (borosilicate 3.3)" })),
  ...SOCKET_KINDS.map(([kind, , , label, first]): FastenerInfo => ({ kind, label, first, name: "Tube socket", group: "Tube sockets", seat: "under", screw: false, table: PANEL_TABLES[kind], mixed: true, fit: "hole", mat: "Alumina 99.5 %" })),
];

/** The fans of one frame side as toolbox rows, keyed by maker and model. */
function fanTable(size: number): Record<string, Row> {
  const g = fanFrame(size);
  return Object.fromEntries(FANS.filter(f => f.size === size && !f.kind).map(f => [f.id, { d: size, D: g.bore, dc: g.hub, ft: f.thick, fp: g.pitch, fh: g.hole }]));
}
/** The radial blowers of one body side as toolbox rows. */
function blowerTable(size: number): Record<string, Row> {
  const g = blowerFrame(size);
  return Object.fromEntries(FANS.filter(f => f.size === size && f.kind === "blower").map(f => [f.id, { d: size, D: g.inlet, ft: f.thick, bw: g.outW, bh: g.outH, bt: g.wall }]));
}
/** Proof stress (0.2 % proof for the stainless classes), MPa, by property class (ISO 898-1, ISO 3506-1). */
export const PROPERTY_CLASSES: Record<string, number> = { "4.6": 225, "5.8": 380, "8.8": 580, "10.9": 830, "12.9": 970, "A2-70": 450, "A4-80": 600 };
export const DEFAULT_CLASS = "8.8";
export const proofStress = (cls: string | undefined, d: number) => (cls === "8.8" || !cls || !(cls in PROPERTY_CLASSES) ? (d > 16 ? 600 : 580) : PROPERTY_CLASSES[cls]);

/**
 * What a toolbox part is, from its document id (`fastener:<kind>:<size>[x<length>]`): its part in a bolted
 * joint (null for pins, keys and the like, and for set screws), thread diameter and pitch in mm.
 */
export function fastenerOfId(id: string | undefined): { kind: FastenerKind; size: string; role: "screw" | "nut" | "washer" | null; d: number; pitch: number } | null {
  const m = /^fastener:([^:]+):(.+)$/.exec(id ?? "");
  const info = m && FASTENERS.find(f => f.kind === m[1]);
  if (!m || !info) return null;
  const size = info.screw ? m[2].replace(/x[\d.]+$/, "") : m[2], row = info.table[size];
  if (!row) return null;
  const tpi = /-(\d+)$/.exec(size), d = row.d;
  const pitch = info.inch && tpi ? 25.4 / Number(tpi[1]) : row.p ?? COARSE_PITCH[d] ?? 0.15 * d;
  const role = info.group === "Screws" ? (info.loose ? null : "screw") : info.group === "Nuts" ? "nut" : info.group === "Washers" ? "washer" : null;
  return { kind: info.kind, size, role, d, pitch };
}

/** The families of standards the library can be sorted by; "Maker" = parts no standard covers. */
export type StandardFamily = "ISO" | "MIL / NAS" | "ASME" | "DIN" | "EN" | "IEC" | "JIS" | "Maker";
export const STANDARD_FAMILIES: StandardFamily[] = ["ISO", "MIL / NAS", "ASME", "DIN", "EN", "IEC", "JIS", "Maker"];
export function familyOf(f: FastenerInfo): StandardFamily {
  const s = /\b(ISO|DIN|ASME|EN|IEC|JIS)\b/.exec(f.label)?.[1];
  return s ? (s as StandardFamily) : /\((MS|NAS)\d/.test(f.label) ? "MIL / NAS" : "Maker";
}

/**
 * The size of screw `kind` for the threaded bore of a toolbox part (nut, insert, standoff) of thread Ø `d`:
 * the same thread, where a plain hole of that diameter would take a smaller screw. Null for anything but a screw.
 */
export function sizeForThread(kind: FastenerKind, d: number): string | null {
  const info = fastenerInfo(kind);
  if (info.group !== "Screws" || (info.loose && kind !== "din976" && kind !== "iso4026")) return null;
  return Object.entries(info.table).find(([, r]) => Math.abs(r.d - d) < 1e-3)?.[0] ?? null;
}

export const TOOLBOX_GROUPS: ToolboxGroup[] = ["Screws", "Nuts", "Inserts", "Washers", "Spacers", "Pins", "Keys", "Retaining rings", "Bearings", "Cables", "Hardware", "Panel parts", "Switches", "Knobs", "Lamps and meters", "Connectors", "Tubes", "Indicators", "Tube sockets", "Transformers", "Capacitors", "Heatsinks", "Fans"];

const LENGTHS = [3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200, 220, 240, 260, 280, 300];
/** Inch screw lengths, in inches. */
const INCH_LENGTHS = [0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.5, 4, 4.5, 5, 5.5, 6, 7, 8];
const KEY_LENGTHS = [6, 8, 10, 12, 14, 16, 18, 20, 22, 25, 28, 32, 36, 40, 45, 50, 56, 63, 70, 80, 90, 100, 110, 125, 140, 160, 180, 200];

export const fastenerInfo = (kind: FastenerKind) => FASTENERS.find(f => f.kind === kind)!;
export function fastenerSizes(kind: FastenerKind): string[] {
  const f = fastenerInfo(kind), sizes = Object.keys(f.table);
  return ["Tubes", "Indicators", "Tube sockets", "Transformers"].includes(f.group) ? sizes.sort((a, b) => a.localeCompare(b, "en", { numeric: true })) : sizes;
}
/** The metric standard whose geometry `kind` uses (itself, or the one an inch standard is built like). */
export const shapeKind = (kind: FastenerKind): FastenerKind => fastenerInfo(kind).like ?? kind;

const FRAC: [number, string][] = [[0.125, "1/8"], [0.25, "1/4"], [0.375, "3/8"], [0.5, "1/2"], [0.625, "5/8"], [0.75, "3/4"], [0.875, "7/8"]];
/** A length as shown: "20" (mm) or "1-1/2" (inches) for inch standards. */
export function lengthText(kind: FastenerKind, L: number): string {
  if (!fastenerInfo(kind).inch) return `${+L.toFixed(2)}`;
  const v = L / IN, w = Math.floor(v + 1e-6), f = FRAC.find(([x]) => Math.abs(v - w - x) < 1e-4)?.[1];
  return f ? (w ? `${w}-${f}` : f) : Math.abs(v - w) < 1e-4 ? `${w}` : `${+v.toFixed(3)}`;
}
/** A length with its unit, for the panel: "20 mm", "1-1/2 in". */
export const lengthLabel = (kind: FastenerKind, L: number) => `${lengthText(kind, L)} ${fastenerInfo(kind).inch ? "in" : "mm"}`;

/** Preferred lengths for a size: from about 1.5 d to 10 d by default (ISO 4014 bolts start at 5 d, as their shank is partly plain). */
export function fastenerLengths(kind: FastenerKind, size: string): number[] {
  const info = fastenerInfo(kind), row = info.table[size];
  if (!info.screw) return [];
  if (info.lengths) return info.lengths.filter(l => l >= (row?.lmin ?? 0) && l <= (row?.lmax ?? Infinity));
  if (row?.lmin !== undefined) return KEY_LENGTHS.filter(l => l >= row.lmin! && l <= row.lmax!);
  const d = row?.d ?? 6, [a, b] = info.len ?? [1.5, 10];
  const lo = Math.max(3, a * d), hi = b * d;
  if (info.inch) return INCH_LENGTHS.map(inMm).filter(l => l >= lo - 1e-9 && l <= hi + 1e-9);
  return LENGTHS.filter(l => l >= lo - 1e-9 && l <= hi + 1e-9);
}
export function defaultLength(kind: FastenerKind, size: string): number {
  const ls = fastenerLengths(kind, size), info = fastenerInfo(kind), want = info.usual ?? 3 * (info.table[size]?.d ?? 6);
  return ls.reduce((b, l) => (Math.abs(l - want) < Math.abs(b - want) ? l : b), ls[0] ?? want);
}

/** The preferred length of `kind` in `size` nearest `want` (none for parts without a length). */
export function lengthFor(kind: FastenerKind, size: string, want: number): number {
  const ls = fastenerLengths(kind, size);
  return ls.length ? ls.reduce((b, l) => (Math.abs(l - want) < Math.abs(b - want) ? l : b), ls[0]) : defaultLength(kind, size);
}

/**
 * Library search (FR-ASM-028): every word must be found in the standard's name or label (English or
 * shown), its group, or be one of its sizes ("m6 nut", "4762", "6201", "washer").
 */
export function searchFasteners(q: string, shown: (label: string) => string = x => x): FastenerInfo[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return FASTENERS;
  // A kind with a size of just that name comes before kinds whose sizes only start with it ("300b": the tube, then the 300BX).
  const whole = (f: FastenerInfo) => Object.entries(f.table).some(([x, r]) => [x, ...(r.also ? r.also.split(", ") : [])].some(a => words.includes(a.toLowerCase()))) ? 0 : 1;
  return FASTENERS.filter(f => {
    const text = `${f.name} ${f.maker ?? ""} ${f.label} ${shown(f.label)} ${f.group} ${shown(f.group)} ${f.kind}${f.inch ? " inch unc ansi" : " metric"}${f.group === "Fans" ? ` ${Object.keys(f.table).join(" ")} fan cooler` : ""}`.toLowerCase();
    const sizes = Object.entries(f.table).flatMap(([x, r]) => [x, ...(/\(([\w-]+)\)$/.exec(x)?.slice(1) ?? []), ...(r.also ? r.also.split(", ") : [])]).map(x => x.toLowerCase());
    // A size matches whole, or by its start from three characters with a digit ("lm8" → LM8UU, "hk10" → HK1010).
    const sizeHit = (w: string) => sizes.includes(w) || (w.length >= 3 && /\d/.test(w) && sizes.some(x => x.startsWith(w)));
    return words.every(w => text.includes(w) || sizeHit(w) || (w.length > 3 && text.includes(w.replace(/s$/, ""))));
  }).sort((a, b) => whole(a) - whole(b));
}

/** The size a search names ("6н2п", "12ax7", "m6"), or null: whole first, else the first that starts with a word of it. */
export function sizeInSearch(kind: FastenerKind, q: string): string | null {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const names = Object.entries(fastenerInfo(kind).table).map(([x, r]) => ({ x, all: [x, ...(/\(([\w-]+)\)$/.exec(x)?.slice(1) ?? []), ...(r.also ? r.also.split(", ") : [])].map(a => a.toLowerCase()) }));
  return (names.find(s => s.all.some(a => words.includes(a))) ?? names.find(s => s.all.some(a => words.some(w => w.length >= 3 && /\d/.test(w) && a.startsWith(w)))))?.x ?? null;
}

/** The part name, as in other CAD apps Toolbox: "ISO 4762 M6 x 20", "ISO 4032 M6", "Ball bearing 6201". */
export function fastenerName(kind: FastenerKind, size: string, length?: number) {
  const f = fastenerInfo(kind);
  if (f.group === "Fans") return size;
  return f.screw ? `${f.name} ${size} x ${lengthText(kind, length ?? defaultLength(kind, size))}` : `${f.name} ${size}`;
}

/**
 * The size of `kind` for a hole (or shaft) of diameter `dia`, or null when none fits: the largest nominal
 * size that passes through it for screws, nuts and washers (from 70 % of the hole up), the pin Ø within 5 %,
 * a bearing's outside Ø (else its bore) within 2 %. Among equal fits the `current` size, then its series
 * (the same first two characters, as 62xx bearings), wins.
 */
/** ISO 273 fine series clearance hole of a screw of nominal diameter d (mm); between rows (and for inch sizes) about d + 6 %. */
const FINE_CLEARANCE: [number, number][] = [[1.6, 1.7], [2, 2.2], [2.5, 2.7], [3, 3.2], [3.5, 3.7], [4, 4.3], [5, 5.3], [6, 6.4], [8, 8.4], [10, 10.5], [12, 13], [14, 15], [16, 17], [18, 19], [20, 21], [22, 23], [24, 25], [27, 28], [30, 31], [33, 34], [36, 37], [39, 40], [42, 43], [45, 46], [48, 50], [52, 54], [56, 58], [60, 62], [64, 66]];
export function clearance(d: number): number {
  for (const [n, c] of FINE_CLEARANCE) if (Math.abs(n - d) < 1e-6) return c;
  return d + Math.max(0.1, 0.06 * d);
}

export function sizeForHole(kind: FastenerKind, dia: number, current?: string): string | null {
  const info = fastenerInfo(kind), rows = Object.entries(info.table);
  if (info.fit === "clear") {
    // The largest screw the hole clears: its ISO 273 fine clearance hole fits in the hole (a Ø10 hole takes an M8, not an M10,
    // since an M10 needs Ø10.5). A hole drawn at a screw's own size still takes that screw when no smaller one fits.
    let best: [string, number] | null = null, own: string | null = null;
    for (const [n, r] of rows) {
      if (r.d < 0.7 * dia) continue;
      if (clearance(r.d) <= dia + 0.01 && (!best || r.d > best[1])) best = [n, r.d];
      if (Math.abs(r.d - dia) <= 0.01) own = n;
    }
    return best?.[0] ?? own;
  }
  const rank = (n: string) => (n === current ? 0 : current && n.slice(0, 2) === current.slice(0, 2) ? 1 : 2);
  const near = (val: (r: Row) => number | undefined, tol: number) => {
    let best: [string, number] | null = null;
    for (const [n, r] of rows) {
      const v = val(r);
      if (v === undefined) continue;
      const e = Math.abs(v - dia);
      if (e <= tol * dia && (!best || e < best[1] - 1e-9 || (Math.abs(e - best[1]) <= 1e-9 && rank(n) < rank(best[0])))) best = [n, e];
    }
    return best?.[0] ?? null;
  };
  if (info.fit === "d") return near(r => r.d, 0.05);
  // Two inserts can take one hole (M2.5 and M3): the larger thread, unless the other is the one picked.
  if (info.fit === "hole") { rows.reverse(); return near(r => r.D, 0.03); }
  if (info.fit === "D") return near(r => r.D, 0.02) ?? near(r => r.d, 0.02);
  return null;
}

// ---------- geometry ----------

/** Thread length b of partly threaded screws (ISO 4762 / ISO 4014, L ≤ 125 mm; longer ones a little more); absent = threaded to the head. */
function threadRun(kind: FastenerKind, d: number, L: number): number | undefined {
  // ASME B18.3: 2 D + 1/2 in; ASME B18.2.1 up to 6 in: 2 D + 1/4 in, longer 2 D + 1/2 in.
  if (kind === "b183") return 2 * d + 12.7;
  if (kind === "b1821") return L <= 152.4 ? 2 * d + 6.35 : 2 * d + 12.7;
  if (kind === "iso4762") return 2 * d + 12;
  if (kind === "iso4014") return L <= 125 ? 2 * d + 6 : 2 * d + 12;
  return undefined;
}

/**
 * A size's row with the detail values for length `L`: screws get a tip chamfer about the thread depth and a
 * cosmetic thread (minor Ø, run b or up to the head); socket head cap screws a head chamfer; nuts a 90°
 * countersink each side and a thread between them; pins chamfered ends; bearings chamfered rings and a
 * shield recess each side.
 */
export function detailRow(std: FastenerKind, row: Row, L: number): Row {
  const kind = shapeKind(std), r: Row = { ...row }, info = fastenerInfo(kind), P = row.p ?? COARSE_PITCH[row.d] ?? 0.15 * row.d;
  if (info.group === "Screws") {
    const shank = L - (kind === "iso10642" || kind === "iso7046" ? row.k! : 0) - (row.y ?? 0);
    if (kind === "iso7045") r.hr = r2(0.4 * row.k!);
    if (row.core) { r.tl = r2(shank); r.td = row.core; return r; }
    r.ch = r2(Math.max(0.2, 0.7 * P));
    if (kind === "din976") { r.tl = r2(L - 2 * r.ch); r.td = r2(row.d - 1.2269 * P); return r; }
    r.tl = r2(Math.min(threadRun(std, row.d, L) ?? shank, shank) - r.ch);
    r.td = r2(row.d - 1.2269 * P);
    if (kind === "iso4762") r.hc = r2(0.06 * row.dk!);
  } else if (info.group === "Nuts") {
    const h = kind === "iso7040" ? row.m! + row.c! : row.m!;
    // (thin-walled lock nuts have less room for the countersink)
    r.ch = r2(Math.min(0.1 * row.d, row.s ? 0.3 * (row.s - row.d) : Infinity));
    // A cap nut's blind thread starts from its one countersink.
    r.tl = r2(kind === "din1587" ? row.bd! - r.ch : h - 2 * r.ch);
    r.td = row.d;
    if (kind === "din315") r.wr = r2(0.42 * Math.min((row.we! - row.dc!) / 2, row.ht! - row.m!));
  } else if (kind === "gland") {
    r.ch = r2(0.7 * P);
    r.tl = r2(row.B! - r.ch);
    r.td = r2(row.d - 1.2269 * P);
  } else if (kind === "glandnut") {
    r.ch = r2(0.35 * P);
    r.tl = r2(row.m! - 2 * r.ch);
    r.td = row.d;
  } else if (kind === "ms35489") r.hr = r2(0.45 * row.c!);
  else if (kind === "foot") r.hr = r2(Math.min(0.2 * row.B!, 0.25 * (row.D! - row.dk!)) * (std === "footw" ? 0.5 : 1));
  else if (kind === "bumper") r.hr = r2(0.2 * row.B!);
  else if (kind === "bracket") r.hr = r2(2 * row.h!);
  else if (kind === "insert") {
    r.ch = r2(Math.max(0.1, 0.08 * row.d));
    r.tl = r2(row.B! - 2 * r.ch);
    r.td = row.d;
  } else if (kind === "standoff" || kind === "standoffm") {
    const P0 = P;
    r.ch = r2(Math.max(0.2, 0.1 * row.d));
    r.tl = r2(kind === "standoff" ? L - 2 * r.ch : row.bd! - r.ch);
    r.td = row.d;
    // The male stud: its tip chamfer and external thread (`hc` and `si` reused for them).
    if (kind === "standoffm") { r.hc = r2(Math.max(0.2, 0.7 * P0)); r.si = r2(row.ls! - r.hc); r.so = r2(row.d - 1.2269 * P0); }
  } else if (info.group === "Pins") {
    r.ch = r2(Math.min(0.1 * row.d, row.d1 ? 0.4 * (row.d - row.d1) / 2 : Infinity));
  } else if (info.group === "Bearings") {
    const w = (row.D! - row.d) / 2;
    r.ch = r2(Math.min(row.D! < 30 ? 0.3 : row.D! < 55 ? 0.6 : 1, 0.15 * w, kind === "bearingf" ? 0.4 * row.c! : Infinity));
    if (kind === "bearing") {
      r.si = r2(row.d + 0.7 * w);
      r.so = r2(row.D! - 0.5 * w);
      r.sd = r2(Math.max(0.2, 0.03 * row.B!));
    } else if (kind === "thrust") {
      // The gap between the shaft and housing washers, cut in from the bore and from the outside, leaving the cage.
      const m = (row.d + row.D!) / 2;
      r.si = r2(m - 0.3 * w);
      r.so = r2(m + 0.3 * w);
      r.sd = r2(0.3 * row.B!);
    }
  }
  return r;
}

const VAR_NAMES: Record<RK | "L", string> = {
  ch: "Chamfer", hc: "HeadChamfer", tl: "ThreadL", td: "ThreadDia", si: "ShieldIn", so: "ShieldOut", sd: "ShieldDepth",
  cm: "RecessDia", cb: "RecessW", tx: "TorxA", tb: "TorxB", ct: "HeadRim", hr: "HeadRound", core: "CoreDia", y: "PointL", ht: "TotalH", we: "WingSpan", wg: "WingT", wr: "WingR", wall: "Wall",
  ls: "StudL", bd: "ThreadDepth", g: "Gap", p: "Pitch", ft: "FrameT", fp: "HolePitch", fh: "MountHole", bw: "OutletW", bh: "OutletH", bt: "Wall",
  d: "Dia", dk: "HeadDia", k: "HeadH", s: "Key", t: "KeyDepth", m: "NutH", d1: "HoleDia", d2: "OuterDia", h: "WasherH", L: "Length",
  dc: "CollarDia", c: "CollarH", b: "KeyW", hk: "KeyH", w: "PartWidth", la: "FootL", lb: "UprightL", xa: "FootHole", xb: "UprightHole", cl: "MinCable", D: "OutsideDia", B: "Width", lmin: "MinLength", lmax: "MaxLength",
};

/** A sketch on Top (XY) with the origin fixed. */
function sketch(id: string, name: string): SketchFeature {
  return { id, type: "sketch", name, plane: { std: "XY" }, ents: [{ id: "o", t: "point", x: 0, y: 0 }], rels: [{ id: "fo", t: "fix", e: ["o"] }], dims: [] };
}
/** A circle on the origin, its diameter driven by `v`. */
function circle(sk: SketchFeature, v: string, val: number) {
  sk.ents.push({ id: "c", t: "circle", c: "o", r: val / 2 });
  sk.dims.push({ id: "dc", name: `D1@${sk.name}`, t: "diameter", e: ["c"], val: { v: val, expr: v } });
}
/** A regular hexagon on the origin, `v` across flats (a construction circle through the corners is s / cos 30°). */
function hexagon(sk: SketchFeature, v: string, s: number) {
  const r = s / Math.sqrt(3);
  const ents: SkEnt[] = [{ id: "hc", t: "circle", c: "o", r, cons: true }], rels: SkRel[] = [], ids: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3, id = `p${i}`;
    ents.push({ id, t: "point", x: r * Math.cos(a), y: r * Math.sin(a) });
    rels.push({ id: `on${i}`, t: "onCurve", e: [id, "hc"] });
    ids.push(id);
  }
  ids.forEach((a, i) => ents.push({ id: `l${i}`, t: "line", a, b: ids[(i + 1) % 6] }));
  for (let i = 1; i < 6; i++) rels.push({ id: `eq${i}`, t: "equal", e: ["l0", `l${i}`] });
  // l5 joins the corners at 330° and 30°: vertical keeps two flats square to X.
  rels.push({ id: "vt", t: "vertical", e: ["l5"] });
  sk.ents.push(...ents);
  sk.rels.push(...rels);
  const dim: SkDim = { id: "dh", name: `D1@${sk.name}`, t: "diameter", e: ["hc"], val: { v: 2 * r, expr: `${v} / cos(30)` } };
  sk.dims.push(dim);
}
/** A rectangle centred on the origin: `x` along X driven by `vx`, `y` along Y by `vy`. */
function rectangle(sk: SketchFeature, vx: string, x: number, vy: string, y: number) {
  const c = [[-x / 2, -y / 2], [x / 2, -y / 2], [x / 2, y / 2], [-x / 2, y / 2]];
  c.forEach(([px, py], i) => sk.ents.push({ id: `r${i}`, t: "point", x: px, y: py }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.ents.push({ id: "rd", t: "line", a: "r0", b: "r2", cons: true });
  sk.rels.push({ id: "h0", t: "horizontal", e: ["rl0"] }, { id: "v1", t: "vertical", e: ["rl1"] }, { id: "h2", t: "horizontal", e: ["rl2"] }, { id: "v3", t: "vertical", e: ["rl3"] },
    { id: "mid", t: "midpoint", e: ["o", "rd"] });
  sk.dims.push({ id: "dx", name: `D1@${sk.name}`, t: "hdistance", e: ["r0", "r1"], val: { v: x, expr: vx } },
    { id: "dy", name: `D2@${sk.name}`, t: "vdistance", e: ["r1", "r2"], val: { v: y, expr: vy } });
}
const num = (v: number, expr: string) => ({ v, expr });

/**
 * The six points of a Torx socket: circles of Ø 0.26 A round the corners of a hexagon, out to Ø A. With the
 * round of Ø B between them they make the socket's outline (its real flanks are blended between the two).
 */
function torxPoints(sk: SketchFeature, v: string, a: number) {
  hexagon(sk, v, (0.74 * a * Math.sqrt(3)) / 2);
  for (const e of sk.ents) if (e.t === "line") e.cons = true;
  for (let i = 0; i < 6; i++) {
    sk.ents.push({ id: `tc${i}`, t: "circle", c: `p${i}`, r: 0.13 * a });
    if (i) sk.rels.push({ id: `te${i}`, t: "equal", e: ["tc0", `tc${i}`] });
  }
  const dim = sk.dims.find(d => d.id === "dh")!;
  dim.val = num(0.74 * a, `${v} * 0.74`);
  sk.dims.push({ id: "dt", name: `D2@${sk.name}`, t: "diameter", e: ["tc0"], val: num(0.26 * a, `${v} * 0.26`) });
}
/** Drawn cross recess: wings 0.28 m wide, 0.35 m deep (the real one tapers to a point, about twice as deep). */
export const crossRecess = (cm: number) => ({ w: 0.28 * cm, t: 0.35 * cm });
/** An insert's two knurled bands as shares of its length: from the top, and lower down. */
export const INSERT_BANDS: [number, number][] = [[0, 0.35], [0.5, 0.8]];

/** A domed bumper's straight base as a share of its height. */
export const DOME_BASE = 0.2;
/** A rectangle from x = `x0` to `x1` (given as distances from the origin), `w` wide and centred on the X axis. */
function sideRect(sk: SketchFeature, v0: string, x0: number, v1: string, x1: number, vw: string, w: number) {
  [[x0, -w / 2], [x1, -w / 2], [x1, w / 2], [x0, w / 2]].forEach(([x, y], i) => sk.ents.push({ id: `r${i}`, t: "point", x, y }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.ents.push({ id: "m", t: "point", x: x0, y: 0 }, { id: "om", t: "line", a: "o", b: "m", cons: true });
  sk.rels.push({ id: "h0", t: "horizontal", e: ["rl0"] }, { id: "v1", t: "vertical", e: ["rl1"] }, { id: "h2", t: "horizontal", e: ["rl2"] }, { id: "v3", t: "vertical", e: ["rl3"] },
    { id: "mm", t: "midpoint", e: ["m", "rl3"] }, { id: "hm", t: "horizontal", e: ["om"] });
  sk.dims.push({ id: "d0", name: `D1@${sk.name}`, t: "hdistance", e: ["o", "r0"], val: num(Math.abs(x0), v0) }, { id: "d1", name: `D2@${sk.name}`, t: "hdistance", e: ["o", "r1"], val: num(Math.abs(x1), v1) },
    { id: "dw", name: `D3@${sk.name}`, t: "vdistance", e: ["r1", "r2"], val: num(w, vw) });
}

/** A blower's outlet seen from above: from the body's middle out past its +X side (`side` / 2 + 1), `w` wide, centred on Y. */
function outletRect(sk: SketchFeature, side: number, w: number) {
  const c = [[0, -w / 2], [side / 2 + 1, -w / 2], [side / 2 + 1, w / 2], [0, w / 2]];
  c.forEach(([px, py], i) => sk.ents.push({ id: `r${i}`, t: "point", x: px, y: py }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.rels.push({ id: "h0", t: "horizontal", e: ["rl0"] }, { id: "v1", t: "vertical", e: ["rl1"] }, { id: "h2", t: "horizontal", e: ["rl2"] }, { id: "v3", t: "vertical", e: ["rl3"] });
}

/** Four circles of Ø `hole` on the corners of a square of side `pitch` centred on the origin (fan mounting holes). */
function holes4(sk: SketchFeature, vp: string, pitch: number, vh: string, hole: number) {
  const h = pitch / 2;
  [[-h, -h], [h, -h], [h, h], [-h, h]].forEach(([x, y], i) => {
    sk.ents.push({ id: `hp${i}`, t: "point", x, y }, { id: `hc${i}`, t: "circle", c: `hp${i}`, r: hole / 2 });
    if (i) sk.rels.push({ id: `he${i}`, t: "equal", e: ["hc0", `hc${i}`] });
  });
  sk.ents.push({ id: "hd", t: "line", a: "hp0", b: "hp2", cons: true }, { id: "hs", t: "line", a: "hp0", b: "hp1", cons: true }, { id: "ht", t: "line", a: "hp1", b: "hp2", cons: true }, { id: "hu", t: "line", a: "hp2", b: "hp3", cons: true }, { id: "hv", t: "line", a: "hp3", b: "hp0", cons: true });
  sk.rels.push({ id: "hm", t: "midpoint", e: ["o", "hd"] }, { id: "hh", t: "horizontal", e: ["hs"] }, { id: "hw", t: "vertical", e: ["ht"] }, { id: "hh2", t: "horizontal", e: ["hu"] }, { id: "hw2", t: "vertical", e: ["hv"] });
  sk.dims.push({ id: "dp", name: `D1@${sk.name}`, t: "hdistance", e: ["hp0", "hp1"], val: num(pitch, vp) },
    { id: "dq", name: `D2@${sk.name}`, t: "vdistance", e: ["hp1", "hp2"], val: num(pitch, vp) },
    { id: "dh", name: `D3@${sk.name}`, t: "diameter", e: ["hc0"], val: num(hole, vh) });
}

/** A fan's ratings as custom properties (BOM, Properties): English keys, numbers with their units. */
export function fanProps(f: { maker: string; model: string; volt: number; rpm: number | null; flow: number; pressure: number; noise: number | null; power: number; size: number; thick: number }): Record<string, string> {
  const p: Record<string, string> = { Vendor: f.maker, Model: f.model, Frame: `${f.size} x ${f.size} x ${f.thick} mm`, Voltage: `${f.volt} V`,
    Airflow: `${+f.flow.toFixed(1)} m³/h`, "Static pressure": `${+f.pressure.toFixed(1)} Pa`, Power: `${f.power} W` };
  if (f.rpm) p.Speed = `${f.rpm} rpm`;
  if (f.noise !== null) p.Noise = `${f.noise} dB(A)`;
  return p;
}

/**
 * The opening of a split ring between Ø `d1` and Ø `d2`: a rectangle `g` wide across the ring on +X, running
 * 1 mm past both edges, centred on a point on the X axis halfway across the ring.
 */
function split(sk: SketchFeature, v1: string, d1: number, v2: string, d2: number, vg: string, g: number) {
  const w = (d2 - d1) / 2 + 2, mx = (d1 + d2) / 4;
  sk.ents.push({ id: "m", t: "point", x: mx, y: 0 }, { id: "om", t: "line", a: "o", b: "m", cons: true });
  sk.rels.push({ id: "hm", t: "horizontal", e: ["om"] });
  sk.dims.push({ id: "dm", name: `D3@${sk.name}`, t: "hdistance", e: ["o", "m"], val: num(mx, `(${v1} + ${v2}) / 4`) });
  const c = [[mx - w / 2, -g / 2], [mx + w / 2, -g / 2], [mx + w / 2, g / 2], [mx - w / 2, g / 2]];
  c.forEach(([px, py], i) => sk.ents.push({ id: `r${i}`, t: "point", x: px, y: py }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.ents.push({ id: "rd", t: "line", a: "r0", b: "r2", cons: true });
  sk.rels.push({ id: "h0", t: "horizontal", e: ["rl0"] }, { id: "v1", t: "vertical", e: ["rl1"] }, { id: "h2", t: "horizontal", e: ["rl2"] }, { id: "v3", t: "vertical", e: ["rl3"] },
    { id: "mid", t: "midpoint", e: ["m", "rd"] });
  sk.dims.push({ id: "dx", name: `D1@${sk.name}`, t: "hdistance", e: ["r0", "r1"], val: num(w, `(${v2} - ${v1}) / 2 + 2`) },
    { id: "dy", name: `D2@${sk.name}`, t: "vdistance", e: ["r1", "r2"], val: num(g, vg) });
}

/** The colours of a part's materials and lit areas (sRGB). */
const TONES: Record<Tone, V3> = { glass: [0.72, 0.8, 0.84], base: [0.2, 0.18, 0.17], metal: [0.72, 0.72, 0.74], neon: [1, 0.42, 0.08], green: [0.2, 0.85, 0.55], lamp: [1, 0.86, 0.5], dark: [0.13, 0.14, 0.16] };

/** A sketch for one solid of a panel part or tube. */
function stepSketch(sk: SketchFeature, st: ReturnType<typeof panelSteps>[number]) {
  const D = (id: string, i: number, t: "hdistance" | "vdistance" | "diameter", e: string[], v: E, abs = false) => sk.dims.push({ id, name: `D${i}@${sk.name}`, t, e, val: abs && v.v < 0 ? num(-v.v, `-(${v.e})`) : num(v.v, v.e) });
  if (st.pins) {
    st.pins.at.forEach(([x, y], i) => {
      sk.ents.push({ id: `p${i}`, t: "point", x, y }, { id: `c${i || ""}`, t: "circle", c: `p${i}`, r: pinDia(st.pins!.d).v / 2 });
      sk.rels.push({ id: `f${i}`, t: "fix", e: [`p${i}`] });
      if (i) sk.rels.push({ id: `e${i}`, t: "equal", e: ["c", `c${i}`] });
    });
    D("dc", 1, "diameter", ["c"], pinDia(st.pins.d));
    return;
  }
  if (st.front) sk.plane = { std: "XZ" };
  if (st.side || st.cross || st.poly) {
    // Seen from the front: a profile with every corner placed from the origin, or a hole on the middle line.
    if (!st.poly) sk.plane = { std: "XZ" };
    const zero = (e: E) => Math.abs(e.v) < 1e-9, pts: [E, E][] = st.side ?? st.poly ?? [[st.at?.[0] ?? { v: 0, e: "0" }, st.z]];
    pts.forEach(([a, z], i) => {
      sk.ents.push({ id: `r${i}`, t: "point", x: a.v, y: z.v });
      if (zero(a) || zero(z)) sk.ents.push({ id: `g${i}`, t: "line", a: "o", b: `r${i}`, cons: true });
      if (zero(a)) sk.rels.push({ id: `v${i}`, t: "vertical", e: [`g${i}`] }); else D(`x${i}`, 2 * i + 2, "hdistance", ["o", `r${i}`], a, true);
      if (zero(z)) sk.rels.push({ id: `h${i}`, t: "horizontal", e: [`g${i}`] }); else D(`z${i}`, 2 * i + 3, "vdistance", ["o", `r${i}`], z, true);
    });
    if (st.side || st.poly) pts.forEach((_, i) => sk.ents.push({ id: `l${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % pts.length}` }));
    else { sk.ents.push({ id: "c", t: "circle", c: "r0", r: st.c!.v / 2 }); D("dc", 1, "diameter", ["c"], st.c!); }
    return;
  }
  if (st.rev) {
    // The profile stands in the XZ plane, its first line on or from the axis, its last one on the axis: every corner placed from the origin.
    sk.plane = { std: "XZ" };
    const N = st.rev.length, zero = (e: E) => Math.abs(e.v) < 1e-9;
    st.rev.forEach(([r, z], i) => {
      const id = zero(r) && zero(z) ? "o" : `r${i}`;
      if (id === "o") return;
      sk.ents.push({ id, t: "point", x: r.v, y: z.v }, { id: `g${i}`, t: "line", a: "o", b: id, cons: true });
      if (zero(r)) sk.rels.push({ id: `v${i}`, t: "vertical", e: [`g${i}`] }); else D(`x${i}`, 2 * i + 1, "hdistance", ["o", id], r);
      if (zero(z)) sk.rels.push({ id: `h${i}`, t: "horizontal", e: [`g${i}`] }); else D(`z${i}`, 2 * i + 2, "vdistance", ["o", id], z);
    });
    const at = (i: number) => (zero(st.rev![i][0]) && zero(st.rev![i][1]) ? "o" : `r${i}`);
    for (let i = 0; i < N; i++) sk.ents.push({ id: `l${i}`, t: "line", a: at(i), b: at((i + 1) % N) });
    return;
  }
  const [cx, cy] = st.at ?? [{ v: 0, e: "0" }, { v: 0, e: "0" }], off = Math.abs(cx.v) + Math.abs(cy.v) > 1e-9;
  if (off) {
    sk.ents.push({ id: "q", t: "point", x: cx.v, y: cy.v });
    if (Math.abs(cx.v) > 1e-9) D("qx", 8, "hdistance", ["o", "q"], cx, true); else sk.rels.push({ id: "qv", t: "vertical", e: ["oq"] });
    if (Math.abs(cy.v) > 1e-9) D("qy", 9, "vdistance", ["o", "q"], cy, true); else sk.rels.push({ id: "qh", t: "horizontal", e: ["oq"] });
    sk.ents.push({ id: "oq", t: "line", a: "o", b: "q", cons: true });
  }
  if (st.h) { hexagon(sk, st.h.e, st.h.v); return; }
  if (st.oval) {
    // A middle arc above and below, an arc round each end, joined by tangent lines.
    const [l, w, r] = st.oval, W = w.v / 2, R = r.v, c = l.v / 2 - R, sn = (W - R) / c, cs = Math.sqrt(1 - sn * sn), P = (id: string, x: number, y: number) => sk.ents.push({ id, t: "point", x, y });
    P("qa", c, 0); P("qb", -c, 0);
    P("p0", c + R * sn, -R * cs); P("p1", c + R * sn, R * cs); P("p2", W * sn, W * cs); P("p3", -W * sn, W * cs); P("p4", -c - R * sn, R * cs); P("p5", -c - R * sn, -R * cs); P("p6", -W * sn, -W * cs); P("p7", W * sn, -W * cs);
    sk.ents.push({ id: "a0", t: "arc", c: "qa", a: "p0", b: "p1" }, { id: "l1", t: "line", a: "p1", b: "p2" }, { id: "a2", t: "arc", c: "o", a: "p2", b: "p3" }, { id: "l3", t: "line", a: "p3", b: "p4" }, { id: "a4", t: "arc", c: "qb", a: "p4", b: "p5" }, { id: "l5", t: "line", a: "p5", b: "p6" },
      { id: "a6", t: "arc", c: "o", a: "p6", b: "p7" }, { id: "l7", t: "line", a: "p7", b: "p0" }, { id: "oa", t: "line", a: "o", b: "qa", cons: true }, { id: "ob", t: "line", a: "o", b: "qb", cons: true });
    sk.rels.push({ id: "ha", t: "horizontal", e: ["oa"] }, { id: "hb", t: "horizontal", e: ["ob"] }, { id: "ec", t: "equal", e: ["oa", "ob"] }, { id: "er", t: "equal", e: ["a0", "a4"] }, { id: "ew", t: "equal", e: ["a2", "a6"] },
      ...["a0 l1", "l1 a2", "a2 l3", "l3 a4", "a4 l5", "l5 a6", "a6 l7", "l7 a0"].map((t, i) => ({ id: `t${i}`, t: "tangent" as const, e: t.split(" ") })));
    sk.dims.push({ id: "dl", name: `D1@${sk.name}`, t: "hdistance", e: ["o", "qa"], val: num(c, `(${l.e}) / 2 - (${r.e})`) }, { id: "dw", name: `D2@${sk.name}`, t: "radius", e: ["a2"], val: num(W, `(${w.e}) / 2`) }, { id: "dr", name: `D3@${sk.name}`, t: "radius", e: ["a0"], val: num(R, r.e) });
    return;
  }
  const m = off ? "q" : "o";
  if (st.c) { sk.ents.push({ id: "c", t: "circle", c: m, r: st.c.v / 2 }); D("dc", 1, "diameter", ["c"], st.c); return; }
  const [w, h] = st.r!, X = w.v / 2, Y = h.v / 2;
  [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].forEach(([x, y], i) => sk.ents.push({ id: `r${i}`, t: "point", x: cx.v + x, y: cy.v + y }));
  for (let i = 0; i < 4; i++) sk.ents.push({ id: `rl${i}`, t: "line", a: `r${i}`, b: `r${(i + 1) % 4}` });
  sk.ents.push({ id: "rd", t: "line", a: "r0", b: "r2", cons: true });
  sk.rels.push({ id: "h0", t: "horizontal", e: ["rl0"] }, { id: "v1", t: "vertical", e: ["rl1"] }, { id: "h2", t: "horizontal", e: ["rl2"] }, { id: "v3", t: "vertical", e: ["rl3"] }, { id: "mid", t: "midpoint", e: [m, "rd"] });
  D("dx", 1, "hdistance", ["r0", "r1"], w);
  D("dy", 2, "vdistance", ["r1", "r2"], h);
}

type Key = RK | "L";
/**
 * Chamfers and cosmetic threads (see `detailRow`) added after the body features; returns the variables they use.
 * Face names are the extrudes' (`<id>:side:c`, `<id>:start|end`); a one-edge chamfer's face is `<id>:chamfer:0`.
 */
function detailFeatures(std: FastenerKind, row: Row, feats: Feature[], v: (k: Key) => string, val: (k: Key) => number): Key[] {
  const kind = shapeKind(std), info = fastenerInfo(kind), P = row.p ?? COARSE_PITCH[row.d] ?? 0.15 * row.d;
  // The thread's size as the Hole command writes it: "M6", "1/4-20 UNC".
  const own = fastenerInfo(std), oname = Object.keys(own.table).find(k => Math.abs(own.table[k].d - row.d) < 1e-6) ?? "";
  const tsize = info.maker ? `${utsName(row.d)} UNC` : row.p && kind === "gland" || kind === "glandnut" ? `M${row.d}x1.5` : row.core ? `ST${row.d}` : own.inch ? `${oname} ${/^(#10-32|1\/4-28|5\/16-24|3\/8-24)$/.test(oname) ? "UNF" : "UNC"}` : `M${row.d}`;
  const chamfer = (id: string, name: string, edges: [string, string][], k: Key): Feature =>
    ({ id, type: "chamfer", name, distance: num(val(k), v(k)), edges: edges.map(faces => ({ faces })) });
  const thread = (faces: [string, string], internal: boolean): Feature =>
    ({ id: "t1", type: "thread", name: "Cosmetic Thread1", edge: { faces }, size: tsize, diameter: num(val("td"), v("td")), length: num(val("tl"), v("tl")), pitch: P, ...(internal ? { internal: true } : {}) });
  if (info.group === "Screws") {
    if (kind === "din976") {
      feats.push(chamfer("c1", "Chamfer1", [["e1:side:c", "e1:start"], ["e1:side:c", "e1:end"]], "ch"), thread(["e1:side:c", "c1:chamfer:0"], false));
      return ["ch", "tl", "td"];
    }
    const sh = kind === "iso10642" || kind === "iso7046" ? "e2" : "e1", rim: (RK)[] = [];
    if (kind === "iso7045") {
      feats.push({ id: "r1", type: "fillet", name: "Fillet1", radius: num(val("hr"), v("hr")), edges: [{ faces: ["eh:side:c", "eh:end"] }] });
      rim.push("hr");
    }
    // A tapping screw's thread runs from its point up to the head.
    if (row.core) { feats.push(thread([`${sh}:side:c`, "ep:chamfer:0"], false)); return [...rim, "tl", "td"]; }
    feats.push(chamfer("c1", "Chamfer1", [[`${sh}:side:c`, `${sh}:end`]], "ch"));
    if (kind === "iso4762") feats.push(chamfer("c2", "Chamfer2", [["e2:side:c", "e2:end"]], "hc"));
    feats.push(thread([`${sh}:side:c`, "c1:chamfer:0"], false));
    return kind === "iso4762" ? ["ch", "hc", "tl", "td"] : [...rim, "ch", "tl", "td"];
  }
  if (kind === "din1587") {
    feats.push(chamfer("c1", "Chamfer1", [["e3:side:c", "e1:start"]], "ch"), thread(["e3:side:c", "c1:chamfer:0"], true));
    return ["ch", "tl", "td"];
  }
  if (kind === "gland") {
    feats.push(chamfer("c1", "Chamfer1", [["e1:side:c", "e1:end"]], "ch"), thread(["e1:side:c", "c1:chamfer:0"], false));
    return ["ch", "tl", "td"];
  }
  if (kind === "glandnut") {
    feats.push(chamfer("c1", "Chamfer1", [["e2:side:c", "e1:start"], ["e2:side:c", "e1:end"]], "ch"), thread(["e2:side:c", "c1:chamfer:0"], true));
    return ["ch", "tl", "td"];
  }
  const round = (...edges: [string, string][]): Feature => ({ id: "r1", type: "fillet", name: "Fillet1", radius: num(val("hr"), v("hr")), edges: edges.map(faces => ({ faces })) });
  if (kind === "ms35489") { feats.push(round(["e2:side:c", "e2:start"], ["e2:side:c", "e2:end"], ["e3:side:c", "e3:start"], ["e3:side:c", "e3:end"])); return ["hr"]; }
  if (kind === "foot" || kind === "bumper") { feats.push(round(["e1:side:c", "e1:end"])); return ["hr"]; }
  if (kind === "handle") {
    const leg = (id: string, c: string, end: string): Feature => ({ id, type: "thread", name: "Cosmetic Thread", edge: { faces: [`e2:side:${c}`, `e1:${end}`] }, size: tsize, diameter: num(row.d, v("d")), length: num(row.bd!, v("bd")), pitch: P, internal: true });
    feats.push(leg("t1", "c", "start"), leg("t2", "c2", "end"));
    return [];
  }
  if (kind === "bracket") {
    // The bend: 2 h outside, h inside.
    feats.push(round(["e1:start", "e1:side:rl3"]),
      { id: "r2", type: "fillet", name: "Fillet2", radius: num(row.h!, v("h")), edges: [{ faces: ["e1:end", "e2:side:rl1"] }] },
      { id: "t1", type: "thread", name: "Cosmetic Thread", edge: { faces: ["e3:side:c", "e1:start"] }, size: tsize, diameter: num(row.d, v("d")), length: num(row.h!, v("h")), pitch: P, internal: true });
    return ["hr"];
  }
  if (kind === "insert") {
    feats.push(chamfer("c1", "Chamfer1", [["e4:side:c", "e1:start"], ["e4:side:c", "e1:end"]], "ch"), thread(["e4:side:c", "c1:chamfer:0"], true));
    return ["ch", "tl", "td"];
  }
  if (kind === "din315") {
    // Wing corners: outer ones top and bottom, inner ones at the gap over the boss.
    feats.push({ id: "r1", type: "fillet", name: "Fillet1", radius: num(val("wr"), v("wr")), edges: [["e2:side:rl1", "e2:end"], ["e2:side:rl3", "e2:end"], ["e2:side:rl1", "e2:start"], ["e2:side:rl3", "e2:start"], ["e3:side:rl1", "e2:end"], ["e3:side:rl3", "e2:end"]].map(f => ({ faces: f as [string, string] })) });
    feats.push(chamfer("c1", "Chamfer1", [["e4:side:c", "e1:start"], ["e4:side:c", "e1:end"]], "ch"), thread(["e4:side:c", "c1:chamfer:0"], true));
    return ["wr", "ch", "tl", "td"];
  }
  if (info.group === "Nuts") {
    const bore = kind === "iso7040" || kind === "iso4161" ? "e3" : "e2", top = kind === "iso7040" || kind === "iso4161" ? "e2:end" : "e1:end";
    feats.push(chamfer("c1", "Chamfer1", [[`${bore}:side:c`, "e1:start"], [`${bore}:side:c`, top]], "ch"), thread([`${bore}:side:c`, "c1:chamfer:0"], true));
    return ["ch", "tl", "td"];
  }
  if (kind === "standoff") {
    feats.push(chamfer("c1", "Chamfer1", [["e2:side:c", "e1:start"], ["e2:side:c", "e1:end"]], "ch"), thread(["e2:side:c", "c1:chamfer:0"], true));
    return ["ch", "tl", "td"];
  }
  if (kind === "standoffm") {
    feats.push(chamfer("c1", "Chamfer1", [["e2:side:c", "e1:end"]], "ch"), chamfer("c2", "Chamfer2", [["e3:side:c", "e3:end"]], "hc"));
    // Internal thread from the bore's mouth down; external thread on the stud from its tip.
    feats.push({ ...thread(["e2:side:c", "c1:chamfer:0"], true) },
      { id: "t2", type: "thread", name: "Cosmetic Thread2", edge: { faces: ["e3:side:c", "c2:chamfer:0"] }, size: `M${row.d}`, diameter: num(row.so!, v("so")), length: num(row.si!, v("si")), pitch: P });
    return ["ch", "tl", "td", "hc", "si", "so"];
  }
  if (info.group === "Pins") { feats.push(chamfer("c1", "Chamfer1", [["e1:side:c", "e1:start"], ["e1:side:c", "e1:end"]], "ch")); return ["ch"]; }
  if (kind === "bearingf") {
    feats.push(chamfer("c1", "Chamfer1", [["e1:side:c", "e1:end"], ["e2:side:c", "e2:end"], ["e3:side:c", "e2:end"], ["e3:side:c", "e1:end"]], "ch"));
    return ["ch"];
  }
  if (info.group === "Bearings") {
    feats.push(chamfer("c1", "Chamfer1", [["e1:side:c", "e1:start"], ["e1:side:c", "e1:end"], ["e2:side:c", "e1:start"], ["e2:side:c", "e1:end"]], "ch"));
    return ["ch"];
  }
  return [];
}

/**
 * A fastener part of one standard with every size as a configuration; `size` is active, screws get
 * `length` (default: the preferred length nearest 3 d) in each configuration.
 */
export function fastenerPart(std: FastenerKind, size: string, length?: number, opts: { detail?: boolean } = {}): PartDoc {
  const info = fastenerInfo(std), detail = opts.detail !== false, kind = shapeKind(std);
  if (!info.table[size]) throw new Error(`No ${info.name} size ${size}`);
  const L = length ?? defaultLength(std, size);
  const row = detail ? detailRow(std, info.table[size], L) : info.table[size];
  const pd = newPart(fastenerName(std, size, L));
  const feats: Feature[] = [];
  const v = (k: Key) => VAR_NAMES[k];
  const val = (k: Key) => (k === "L" ? L : row[k] ?? 0);
  const ext = (id: string, name: string, sk: string, k: RK | "L", extra: Partial<ExtrudeFeature> = {}): ExtrudeFeature =>
    ({ id, type: "extrude", name, sketch: sk, op: "boss", end: "blind", depth: num(val(k), v(k)), ...extra });
  const used: Key[] = [];
  const cut = (id: string, name: string, sk: string, depth: Num, startOffset?: Num): ExtrudeFeature =>
    ({ id, type: "extrude", name, sketch: sk, op: "cut", end: "blind", depth, ...(startOffset ? { start: "offset" as const, startOffset } : {}) });
  const sum = (a: RK, b: RK) => num(val(a) + val(b), `${v(a)} + ${v(b)}`);
  if (isPanelKind(kind)) {
    // One sketch and extrude per solid, up from its z (a cut down from its top), then its rounding, bevel or thread.
    panelSteps(kind, row.x!).forEach((st, i) => {
      const id = `e${i + 1}`, sk = sketch(`s${i + 1}`, `Sketch${i + 1}`), e = (x: E) => num(x.v, x.e);
      stepSketch(sk, st);
      if (st.rev) {
        feats.push(sk, { id, type: "revolve", name: st.name, sketch: sk.id, op: "boss", axis: `l${st.rev.length - 1}`, angle: { v: 2 * Math.PI } });
        if (detail) st.radii?.forEach((r, j) => { if (r) feats.push({ id: `r${i + 1}_${j}`, type: "fillet", name: "Fillet", radius: e(r), edges: [{ faces: [`${id}:side:l${j - 1}`, `${id}:side:l${j}`] }] }); });
        return;
      }
      if (st.side || st.cross) {
        feats.push(sk, { id, type: "extrude", name: st.name, sketch: sk.id, op: st.neg ? "cut" : "boss", end: st.side ? "mid" : "through2", depth: e(st.l) });
        return;
      }
      feats.push(sk, st.neg ? cut(id, st.name, sk.id, e(st.l), num(st.z.v + st.l.v, `${st.z.e} + ${st.l.e}`))
        : { id, type: "extrude", name: st.name, sketch: sk.id, op: "boss", end: "blind", depth: e(st.l), ...(Math.abs(st.z.v) > 1e-9 || !/^-?\(?0\)?$/.test(st.z.e) ? { start: "offset" as const, startOffset: e(st.z) } : {}) });
      if (!detail) return;
      if (st.round) feats.push({ id: `r${i + 1}`, type: "fillet", name: "Fillet", radius: e(st.round), edges: [{ faces: [`${id}:side:c`, `${id}:end`] }] });
      if (st.bevel) feats.push({ id: `b${i + 1}`, type: "chamfer", name: "Bevel", distance: e(st.bevel), edges: [0, 1, 2, 3].map(j => ({ faces: [`${id}:side:rl${j}`, `${id}:side:rl${(j + 1) % 4}`] as [string, string] })) });
      if (st.thread) feats.push({ id: `t${i + 1}`, type: "thread", name: "Cosmetic Thread", edge: { faces: [`${id}:side:c`, st.z.v >= 0 ? `${id}:end` : `${id}:start`] }, size: st.thread.size, diameter: num(st.c!.v - 1.2269 * st.thread.p, `${st.c!.e} - ${+(1.2269 * st.thread.p).toFixed(3)}`), length: e(st.l), pitch: st.thread.p });
    });
  } else if (kind === "iso4762" || kind === "iso4017" || kind === "iso4014" || kind === "iso7380") {
    // Shank below z = 0, head above it.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    feats.push(s1, ext("e1", "Shank", "s1", "L", { flip: true }));
    const s2 = sketch("s2", "Sketch2");
    if (kind === "iso4017" || kind === "iso4014") hexagon(s2, v("s"), row.s!); else circle(s2, v("dk"), row.dk!);
    feats.push(s2, ext("e2", "Head", "s2", "k", kind === "iso7380" ? { draft: { angle: { v: (25 * Math.PI) / 180 } } } : {}));
    used.push("d", "L", "k", kind === "iso4017" || kind === "iso4014" ? "s" : "dk");
    if (kind === "iso4762" || kind === "iso7380") {
      // Hex socket, cut down from the top of the head.
      const s3 = sketch("s3", "Sketch3"); hexagon(s3, v("s"), row.s!);
      feats.push(s3, cut("e3", "Socket", "s3", num(row.t!, v("t")), num(row.k!, v("k"))));
      used.push("s", "t");
    }
  } else if (kind === "iso7045" || kind === "iso7046") {
    // Pan head: shank below z = 0, head on it. Countersunk: the head's rim and cone down from z = 0, the shank through them.
    // Tapping screws end in a point (its tip 0.1 d wide). The recess or Torx socket is cut from the top of the head.
    const flat = kind === "iso7046", top = flat ? 0 : row.k!, topX = flat ? "0" : v("k");
    const at = (z: number, x: string) => (flat && !z ? undefined : num(z, x));
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    const shank = ext(flat ? "e2" : "e1", "Shank", "s1", "L", { flip: true });
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dk"), row.dk!);
    if (flat) {
      const cone = { flip: true, draft: { angle: num(((std === "ms24693" ? 50 : 45) * Math.PI) / 180, std === "ms24693" ? "50" : "45") } };
      if (row.ct) {
        feats.push(s2, ext("eh", "Head rim", "s2", "ct", { flip: true }),
          ext("e1", "Head", "s2", "k", { ...cone, depth: num(row.k! - row.ct, `${v("k")} - ${v("ct")}`), start: "offset", startOffset: num(-row.ct, `-${v("ct")}`) }), s1, shank);
        used.push("ct");
      } else feats.push(s2, ext("e1", "Head", "s2", "k", cone), s1, shank);
    } else feats.push(s1, shank, s2, ext("eh", "Head", "s2", "k"));
    used.push("d", "L", "dk", "k");
    if (row.y) {
      // The cone as a chamfer of two distances: y along the shank, 0.45 d across its end.
      const sh = flat ? "e2" : "e1";
      feats.push({ id: "ep", type: "chamfer", name: "Point", mode: "two", distance: num(row.y, v("y")), distance2: num(0.45 * row.d, `${v("d")} * 0.45`), edges: [{ faces: [`${sh}:side:c`, `${sh}:end`] }] });
      used.push("y");
    }
    if (row.tx) {
      const s3 = sketch("s3", "Sketch3"); circle(s3, v("tb"), row.tb!);
      const s4 = sketch("s4", "Sketch4"); torxPoints(s4, v("tx"), row.tx);
      feats.push(s3, cut("e3", "Socket", "s3", num(row.t!, v("t")), at(top, topX)), s4, cut("e4", "Socket", "s4", num(row.t!, v("t")), at(top, topX)));
      used.push("tx", "tb", "t");
    } else {
      const m = row.cm!, { w, t } = crossRecess(m), W = `${v("cm")} * 0.28`, T = num(t, `${v("cm")} * 0.35`);
      const s3 = sketch("s3", "Sketch3"); rectangle(s3, v("cm"), m, W, w);
      const s4 = sketch("s4", "Sketch4"); rectangle(s4, W, w, v("cm"), m);
      feats.push(s3, cut("e3", "Recess", "s3", T, at(top, topX)), s4, cut("e4", "Recess", "s4", T, at(top, topX)));
      used.push("cm");
    }
  } else if (kind === "din976") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    feats.push(s1, ext("e1", "Rod", "s1", "L", { flip: true }));
    used.push("d", "L");
  } else if (kind === "din1587") {
    // Hexagon, then a round neck up to the dome (a half ball), the blind bore from below.
    const neck = num(row.ht! - row.m! - row.dc! / 2, `${v("ht")} - ${v("m")} - ${v("dc")} / 2`);
    const s1 = sketch("s1", "Sketch1"); hexagon(s1, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dc"), row.dc!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    feats.push(s1, ext("e1", "Nut", "s1", "m"), s2, { ...ext("e2", "Neck", "s2", "m", { start: "offset", startOffset: num(row.m!, v("m")) }), depth: neck },
      { id: "dm", type: "dome", name: "Dome", faces: [{ name: "e2:end" }], distance: num(row.dc! / 2, `${v("dc")} / 2`) },
      s3, { ...cut("e3", "Bore", "s3", num(row.bd!, v("bd"))), flip: true });
    used.push("s", "m", "dc", "ht", "d", "bd");
  } else if (kind === "din315") {
    // Boss, one plate for both wings, the gap over the boss, the bore.
    const low = 0.15, H = num((1 - low) * row.ht!, `${v("ht")} * ${1 - low}`), gap = num(row.ht! - row.m!, `${v("ht")} - ${v("m")}`), T = num(row.ht!, v("ht"));
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("dc"), row.dc!);
    const s2 = sketch("s2", "Sketch2"); rectangle(s2, v("we"), row.we!, v("wg"), row.wg!);
    const s3 = sketch("s3", "Sketch3"); rectangle(s3, v("dc"), row.dc!, `${v("wg")} + 2`, row.wg! + 2);
    const s4 = sketch("s4", "Sketch4"); circle(s4, v("d"), row.d);
    feats.push(s1, ext("e1", "Boss", "s1", "m"), s2, ext("e2", "Wings", "s2", "ht", { depth: H, start: "offset", startOffset: num(low * row.ht!, `${v("ht")} * ${low}`) }),
      s3, cut("e3", "Gap", "s3", gap, T), s4, cut("e4", "Bore", "s4", num(row.m!, v("m")), num(row.m!, v("m"))));
    used.push("dc", "m", "we", "wg", "ht", "d");
  } else if (kind === "din562") {
    const s1 = sketch("s1", "Sketch1"); rectangle(s1, v("s"), row.s!, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Nut", "s1", "m"), s2, cut("e2", "Bore", "s2", num(row.m!, v("m")), num(row.m!, v("m"))));
    used.push("s", "m", "d");
  } else if (kind === "gland") {
    // Thread below the panel (z = 0), above it the body's hexagon, a neck, the clamping nut and its tapered top; the
    // cable's way through is as wide as the thickest cable. Shares of the height above the panel are drawn, not tabled.
    const H = (x: number) => num(x * row.ht!, `${v("ht")} * ${x}`);
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    const s2 = sketch("s2", "Sketch2"); hexagon(s2, v("s"), row.s!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, `${v("s")} * 0.9`, 0.9 * row.s!);
    const s4 = sketch("s4", "Sketch4"); circle(s4, v("d1"), row.d1!);
    const up = (id: string, name: string, sk: string, a: number, b: number, extra: Partial<ExtrudeFeature> = {}) => ext(id, name, sk, "ht", { depth: H(b), ...(a ? { start: "offset" as const, startOffset: H(a) } : {}), ...extra });
    feats.push(s1, ext("e1", "Thread", "s1", "B", { flip: true }), s2, up("e2", "Body", "s2", 0, 0.35), s3, up("e3", "Neck", "s3", 0.35, 0.05), up("e4", "Nut", "s2", 0.4, 0.4),
      up("e5", "Top", "s3", 0.8, 0.2, { draft: { angle: { v: (25 * Math.PI) / 180 } } }), s4, cut("e6", "Cable", "s4", sum("ht", "B"), num(row.ht!, v("ht"))));
    used.push("d", "B", "s", "ht", "d1");
  } else if (kind === "glandnut") {
    const s1 = sketch("s1", "Sketch1"); hexagon(s1, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Nut", "s1", "m"), s2, cut("e2", "Bore", "s2", num(row.m!, v("m")), num(row.m!, v("m"))));
    used.push("s", "m", "d");
  } else if (kind === "ms35489") {
    // The panel lies in the groove just below z = 0: one flange on top of it, the other under it.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dc"), row.dc!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    feats.push(s1, ext("e1", "Groove", "s1", "B", { flip: true }), s2, ext("e2", "Flange", "s2", "c"), ext("e3", "Flange", "s2", "c", { flip: true, start: "offset", startOffset: num(-row.B!, `-${v("B")}`) }),
      s3, cut("e4", "Bore", "s3", num(row.B! + 2 * row.c!, `${v("B")} + 2 * ${v("c")}`), num(row.c!, v("c"))));
    used.push("D", "B", "dc", "c", "d");
  } else if (kind === "foot") {
    // Base on z = 0 against the case, the recess for the screw head from the far side. Tapered ones lean 10°.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dk"), row.dk!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d1"), row.d1!);
    feats.push(s1, ext("e1", "Foot", "s1", "B", std === "footw" ? { draft: { angle: { v: (10 * Math.PI) / 180 } } } : {}),
      s2, cut("e2", "Recess", "s2", num(row.t!, v("t")), num(row.B!, v("B"))), s3, cut("e3", "Hole", "s3", num(row.B!, v("B")), num(row.B!, v("B"))));
    used.push("D", "B", "dk", "t", "d1");
  } else if (kind === "bumper" || kind === "bumperd") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    if (kind === "bumper") feats.push(s1, ext("e1", "Bumper", "s1", "B"));
    else feats.push(s1, ext("e1", "Base", "s1", "B", { depth: num(DOME_BASE * row.B!, `${v("B")} * ${DOME_BASE}`) }),
      { id: "dm", type: "dome", name: "Dome", faces: [{ name: "e1:end" }], distance: num((1 - DOME_BASE) * row.B!, `${v("B")} * ${1 - DOME_BASE}`) });
    used.push("D", "B");
  } else if (kind === "handle") {
    // One leg on the axis, the other `w` along +X; the rod's centreline bends at 2 D (drawn, not given), its outside at ht.
    const s1 = sketch("s1", "Sketch1"), W = row.w!, R = 2 * row.D!, top = row.ht! - row.D! / 2, z = top - R;
    s1.plane = { std: "XZ" };
    const P = (id: string, x: number, y: number) => s1.ents.push({ id, t: "point", x, y });
    P("p1", 0, z); P("k1", R, z); P("p2", R, top); P("p3", W - R, top); P("k2", W - R, z); P("p4", W, z); P("p5", W, 0);
    s1.ents.push({ id: "l1", t: "line", a: "o", b: "p1" }, { id: "a1", t: "arc", c: "k1", a: "p2", b: "p1" }, { id: "l2", t: "line", a: "p2", b: "p3" }, { id: "a2", t: "arc", c: "k2", a: "p4", b: "p3" }, { id: "l3", t: "line", a: "p4", b: "p5" },
      { id: "l0", t: "line", a: "o", b: "p5", cons: true });
    s1.rels.push({ id: "v1", t: "vertical", e: ["l1"] }, { id: "h2", t: "horizontal", e: ["l2"] }, { id: "v3", t: "vertical", e: ["l3"] }, { id: "h0", t: "horizontal", e: ["l0"] },
      { id: "t1", t: "tangent", e: ["l1", "a1"] }, { id: "t2", t: "tangent", e: ["a1", "l2"] }, { id: "t3", t: "tangent", e: ["l2", "a2"] }, { id: "t4", t: "tangent", e: ["a2", "l3"] }, { id: "e1", t: "equal", e: ["a1", "a2"] });
    s1.dims.push({ id: "dw", name: "D1@Sketch1", t: "hdistance", e: ["o", "p5"], val: num(W, v("w")) }, { id: "dv", name: "D2@Sketch1", t: "vdistance", e: ["o", "p2"], val: num(top, `${v("ht")} - ${v("D")} / 2`) },
      { id: "dr", name: "D3@Sketch1", t: "radius", e: ["a1"], val: num(R, `${v("D")} * 2`) });
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    s2.ents.push({ id: "q", t: "point", x: W, y: 0 }, { id: "c2", t: "circle", c: "q", r: row.d / 2 }, { id: "oq", t: "line", a: "o", b: "q", cons: true });
    s2.rels.push({ id: "hq", t: "horizontal", e: ["oq"] }, { id: "eq", t: "equal", e: ["c", "c2"] });
    s2.dims.push({ id: "dw", name: "D2@Sketch2", t: "hdistance", e: ["o", "q"], val: num(W, v("w")) });
    feats.push(s1, { id: "e1", type: "sweep", name: "Rod", op: "boss", circular: num(row.D!, v("D")), path: { sketch: "s1" } }, s2, { ...cut("e2", "Threads", "s2", num(row.bd!, v("bd"))), flip: true });
    used.push("w", "ht", "D", "d", "bd");
  } else if (kind === "bracket") {
    // The threaded hole of the foot on the axis, the foot's underside on z = 0, the upright at its back (-X).
    const back = row.xa!, t0 = row.h!;
    const s1 = sketch("s1", "Sketch1"); sideRect(s1, v("xa"), -back, `${v("la")} - ${v("xa")}`, row.la! - back, v("w"), row.w!);
    const s2 = sketch("s2", "Sketch2"); sideRect(s2, v("xa"), -back, `${v("xa")} - ${v("h")}`, t0 - back, v("w"), row.w!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    const s4 = sketch("s4", "Sketch4");
    s4.plane = { std: "YZ" };
    s4.ents.push({ id: "q", t: "point", x: 0, y: row.xb! }, { id: "c", t: "circle", c: "q", r: row.d1! / 2 }, { id: "oq", t: "line", a: "o", b: "q", cons: true });
    s4.rels.push({ id: "vq", t: "vertical", e: ["oq"] });
    s4.dims.push({ id: "dc", name: "D1@Sketch4", t: "diameter", e: ["c"], val: num(row.d1!, v("d1")) }, { id: "dz", name: "D2@Sketch4", t: "vdistance", e: ["o", "q"], val: num(row.xb!, v("xb")) });
    feats.push(s1, ext("e1", "Foot", "s1", "h"), s2, ext("e2", "Upright", "s2", "lb"), s3, cut("e3", "Thread", "s3", num(t0, v("h")), num(t0, v("h"))), s4, cut("e4", "Hole", "s4", num(back, v("xa"))));
    used.push("xa", "la", "w", "h", "lb", "d", "d1", "xb");
  } else if (kind === "insert") {
    // Body down from z = 0 (flush with the print), two knurled bands on it, the threaded bore through.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d2"), row.d2!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dk"), row.dk!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    const band = (id: string, [a, b]: [number, number]) => ext(id, "Knurl", "s2", "B", { flip: true, depth: num((b - a) * row.B!, `${v("B")} * ${+(b - a).toFixed(3)}`), ...(a ? { start: "offset" as const, startOffset: num(-a * row.B!, `-${v("B")} * ${a}`) } : {}) });
    feats.push(s1, ext("e1", "Body", "s1", "B", { flip: true }), s2, band("e2", INSERT_BANDS[0]), band("e3", INSERT_BANDS[1]), s3, cut("e4", "Bore", "s3", num(row.B!, v("B"))));
    used.push("d2", "B", "dk", "d");
  } else if (kind === "iso10642") {
    // Head top on z = 0: a 90° cone down to the shank, the shank on below it, the socket cut into the head.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("dk"), row.dk!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    const s3 = sketch("s3", "Sketch3"); hexagon(s3, v("s"), row.s!);
    feats.push(s1, ext("e1", "Head", "s1", "k", { flip: true, draft: { angle: { v: Math.PI / 4 } } }), s2, ext("e2", "Shank", "s2", "L", { flip: true }),
      s3, cut("e3", "Socket", "s3", num(row.t!, v("t"))));
    used.push("dk", "k", "d", "L", "s", "t");
  } else if (kind === "iso4026") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    const s2 = sketch("s2", "Sketch2"); hexagon(s2, v("s"), row.s!);
    feats.push(s1, ext("e1", "Body", "s1", "L", { flip: true }), s2, cut("e2", "Socket", "s2", num(row.t!, v("t"))));
    used.push("d", "L", "s", "t");
  } else if (kind === "iso4032" || kind === "iso4035") {
    const s1 = sketch("s1", "Sketch1"); hexagon(s1, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Nut", "s1", "m"), s2, cut("e2", "Bore", "s2", num(row.m!, v("m")), num(row.m!, v("m"))));
    used.push("s", "m", "d");
  } else if (kind === "iso7040") {
    // Hex up to m, then the insert collar on top of it.
    const s1 = sketch("s1", "Sketch1"); hexagon(s1, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dc"), row.dc!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    feats.push(s1, ext("e1", "Nut", "s1", "m"), s2, ext("e2", "Collar", "s2", "c", { start: "offset", startOffset: num(row.m!, v("m")) }),
      s3, cut("e3", "Bore", "s3", sum("m", "c"), sum("m", "c")));
    used.push("s", "m", "dc", "c", "d");
  } else if (kind === "iso4161") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("dc"), row.dc!);
    const s2 = sketch("s2", "Sketch2"); hexagon(s2, v("s"), row.s!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    feats.push(s1, ext("e1", "Flange", "s1", "c"), s2, ext("e2", "Nut", "s2", "m"), s3, cut("e3", "Bore", "s3", num(row.m!, v("m")), num(row.m!, v("m"))));
    used.push("dc", "c", "s", "m", "d");
  } else if (kind === "iso2338" || kind === "iso8752") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d"), row.d);
    feats.push(s1, ext("e1", "Pin", "s1", "L", { flip: true }));
    used.push("d", "L");
    if (kind === "iso8752") {
      const s2 = sketch("s2", "Sketch2"); circle(s2, v("d1"), row.d1!);
      feats.push(s2, cut("e2", "Bore", "s2", num(L, v("L"))));
      used.push("d1");
    }
  } else if (kind === "din6885") {
    // Length along X, width along Y, height up from z = 0.
    const s1 = sketch("s1", "Sketch1"); rectangle(s1, v("L"), L, v("b"), row.b!);
    feats.push(s1, ext("e1", "Key", "s1", "hk"));
    used.push("L", "b", "hk");
  } else if (kind === "bearingf") {
    // Flange on top of z = 0 (its underside is the seat), the ring below it, the bore through both.
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("dc"), row.dc!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
    feats.push(s1, ext("e1", "Ring", "s1", "B", { flip: true, depth: num(row.B! - row.c!, `${v("B")} - ${v("c")}`) }), s2, ext("e2", "Flange", "s2", "c"),
      s3, cut("e3", "Bore", "s3", num(row.B!, v("B")), num(row.c!, v("c"))));
    used.push("D", "dc", "c", "B", "d");
  } else if (kind === "needle" || kind === "linear" || kind === "thrust") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Ring", "s1", "B", { flip: true }), s2, cut("e2", "Bore", "s2", num(row.B!, v("B"))));
    used.push("D", "B", "d");
    if (detail && kind === "thrust") {
      // Two ring grooves halfway down, one in from the bore and one in from the outside: the gap between the washers.
      const s3 = sketch("s3", "Sketch3");
      s3.ents.push({ id: "c1", t: "circle", c: "o", r: row.d / 2 - 1 }, { id: "c2", t: "circle", c: "o", r: row.si! / 2 },
        { id: "c3", t: "circle", c: "o", r: row.so! / 2 }, { id: "c4", t: "circle", c: "o", r: row.D! / 2 + 1 });
      s3.dims.push({ id: "d1", name: "D1@Sketch3", t: "diameter", e: ["c1"], val: num(row.d - 2, `${v("d")} - 2`) },
        { id: "d2", name: "D2@Sketch3", t: "diameter", e: ["c2"], val: num(row.si!, v("si")) },
        { id: "d3", name: "D3@Sketch3", t: "diameter", e: ["c3"], val: num(row.so!, v("so")) },
        { id: "d4", name: "D4@Sketch3", t: "diameter", e: ["c4"], val: num(row.D! + 2, `${v("D")} + 2`) });
      feats.push(s3, cut("e3", "Gap", "s3", num(row.sd!, v("sd")), num(-(row.B! - row.sd!) / 2, `-(${v("B")} - ${v("sd")}) / 2`)));
      used.push("si", "so", "sd");
    }
  } else if (kind === "bearing") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("D"), row.D!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Ring", "s1", "B", { flip: true }), s2, cut("e2", "Bore", "s2", num(row.B!, v("B"))));
    used.push("D", "B", "d");
    if (detail) {
      // Shields: a shallow ring recess on both faces between the inner and the outer ring.
      const s3 = sketch("s3", "Sketch3");
      s3.ents.push({ id: "c", t: "circle", c: "o", r: row.so! / 2 }, { id: "ci", t: "circle", c: "o", r: row.si! / 2 });
      s3.dims.push({ id: "dc", name: "D1@Sketch3", t: "diameter", e: ["c"], val: num(row.so!, v("so")) }, { id: "di", name: "D2@Sketch3", t: "diameter", e: ["ci"], val: num(row.si!, v("si")) });
      feats.push(s3, cut("e3", "Shield", "s3", num(row.sd!, v("sd"))),
        { ...cut("e4", "Shield", "s3", num(row.sd!, v("sd")), num(-row.B!, `-${v("B")}`)), flip: true });
      used.push("so", "si", "sd");
    }
  } else if (kind === "standoff" || kind === "standoffm") {
    // Hex body up from z = 0; F-F: a bore right through; M-F: a blind bore from the top and a stud below z = 0.
    const s1 = sketch("s1", "Sketch1"); hexagon(s1, v("s"), row.s!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d"), row.d);
    feats.push(s1, ext("e1", "Body", "s1", "L"), s2, kind === "standoff" ? cut("e2", "Bore", "s2", num(L, v("L")), num(L, v("L"))) : cut("e2", "Bore", "s2", num(row.bd!, v("bd")), num(L, v("L"))));
    used.push("s", "L", "d");
    if (kind === "standoffm") {
      const s3 = sketch("s3", "Sketch3"); circle(s3, v("d"), row.d);
      feats.push(s3, ext("e3", "Stud", "s3", "ls", { flip: true }));
      used.push("bd", "ls");
    }
  } else if (info.group === "Fans" && row.bw) {
    // Radial blower: the body, the scroll hollowed out of it (a wall left all round), the inlet through the
    // top and the outlet through the +X side.
    const t = row.ft!, w = row.bt!, cav = row.d - 2 * w;
    const s1 = sketch("s1", "Sketch1"); rectangle(s1, v("d"), row.d, v("d"), row.d);
    const s2 = sketch("s2", "Sketch2"); circle(s2, `${v("d")} - 2 * ${v("bt")}`, cav);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("D"), row.D!);
    const s4 = sketch("s4", "Sketch4"); outletRect(s4, row.d, row.bw!);
    feats.push(s1, ext("e1", "Body", "s1", "ft"),
      s2, cut("e2", "Scroll", "s2", num(t - 2 * w, `${v("ft")} - 2 * ${v("bt")}`), num(t - w, `${v("ft")} - ${v("bt")}`)),
      s3, cut("e3", "Inlet", "s3", num(w, v("bt")), num(t, v("ft"))),
      s4, cut("e4", "Outlet", "s4", num(row.bh!, v("bh")), num(w + row.bh!, `${v("bt")} + ${v("bh")}`)));
    used.push("d", "D", "ft", "bw", "bh", "bt");
  } else if (info.group === "Fans") {
    // Frame, the bore the blades turn in, the hub on four spokes at the outlet side, four mounting holes.
    const s1 = sketch("s1", "Sketch1"); rectangle(s1, v("d"), row.d, v("d"), row.d);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("D"), row.D!);
    const s3 = sketch("s3", "Sketch3"); circle(s3, v("dc"), row.dc!);
    const w = +(Math.max(1, 0.05 * row.d)).toFixed(2), sp = +(Math.max(1, 0.15 * row.ft!)).toFixed(2);
    const s4 = sketch("s4", "Sketch4"); rectangle(s4, v("d"), row.d, `${w}`, w);
    const s5 = sketch("s5", "Sketch5"); rectangle(s5, `${w}`, w, v("d"), row.d);
    const s6 = sketch("s6", "Sketch6"); holes4(s6, v("fp"), row.fp!, v("fh"), row.fh!);
    const T = num(row.ft!, v("ft"));
    feats.push(s1, ext("e1", "Frame", "s1", "ft"), s2, cut("e2", "Bore", "s2", T, T), s3, ext("e3", "Hub", "s3", "ft"),
      s4, { ...ext("e4", "Spoke", "s4", "ft"), depth: num(sp, `${sp}`) }, s5, { ...ext("e5", "Spoke", "s5", "ft"), depth: num(sp, `${sp}`) },
      s6, cut("e6", "Mounting holes", "s6", T, T));
    used.push("d", "D", "dc", "ft", "fp", "fh");
  } else if (kind === "spacer") {
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d2"), row.d2!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d1"), row.d1!);
    feats.push(s1, ext("e1", "Spacer", "s1", "L"), s2, cut("e2", "Bore", "s2", num(L, v("L")), num(L, v("L"))));
    used.push("d2", "L", "d1");
  } else {
    // Washers; DIN 127 and retaining rings are split (the opening on +X). Rings sit flush: z from -s to 0.
    const ring = kind === "din471" || kind === "din472";
    const s1 = sketch("s1", "Sketch1"); circle(s1, v("d2"), row.d2!);
    const s2 = sketch("s2", "Sketch2"); circle(s2, v("d1"), row.d1!);
    feats.push(s1, ext("e1", ring ? "Ring" : "Washer", "s1", "h", ring ? { flip: true } : {}), s2,
      ring ? cut("e2", "Bore", "s2", num(row.h!, v("h"))) : cut("e2", "Bore", "s2", num(row.h!, v("h")), num(row.h!, v("h"))));
    used.push("d2", "h", "d1");
    if (row.g) {
      const s3 = sketch("s3", "Sketch3"); split(s3, v("d1"), row.d1!, v("d2"), row.d2!, v("g"), row.g);
      feats.push(s3, ring ? cut("e3", "Opening", "s3", num(row.h!, v("h"))) : cut("e3", "Split", "s3", num(row.h!, v("h")), num(row.h!, v("h"))));
      used.push("g");
    }
  }
  if (detail) used.push(...detailFeatures(std, row, feats, v, val));
  pd.features = feats;
  if (isPanelKind(kind)) panelSteps(kind, row.x!).forEach((st, i) => {
    if (st.tone) for (const f of feats) if (f.type !== "sketch" && new RegExp(`^[erbt]${i + 1}(_|$)`).test(f.id)) (pd.featureColors ??= {})[f.id] = TONES[st.tone];
  });
  const other = info.group === "Fans" ? findMaterial("Nylon PA66-GF30") : info.mat ? findMaterial(info.mat) : undefined;
  pd.material = other ? toRef(other) : { name: "Steel", density: 7.85, E: 210, nu: 0.3, k: 54, cp: 461, alpha: 12 };
  const vars = (r0: Row, len: number): GlobalVar[] => {
    const r = detail ? detailRow(std, r0, len) : r0;
    if (r0.x) return Object.entries(r0.x).map(([name, v]) => ({ name, expr: `${v}`, kind: "length" }));
    return used.map(k => ({ name: VAR_NAMES[k], expr: `${+(k === "L" ? len : r[k] ?? 0).toFixed(4)}`, kind: "length" }));
  };
  // Every size as a configuration (its variables), then the asked one made active.
  pd.configs = [];
  /** Features of the steps a size does not have are suppressed in its configuration. */
  const steps = (r: Row) => { if (isPanelKind(kind)) panelSteps(kind, r.x!).forEach((st, i) => { for (const f of feats) if (new RegExp(`^[serbt]${i + 1}(_|$)`).test(f.id)) { if (st.off) f.suppressed = true; else delete f.suppressed; } }); };
  for (const [name, r] of Object.entries(info.table)) {
    steps(r);
    pd.vars = vars(r, name === size ? L : defaultLength(std, name));
    refreshExprs(pd);
    pd.configs.push({ name, state: captureState(pd) });
  }
  pd.config = Object.keys(info.table).at(-1);
  activate(pd, size);
  refreshExprs(pd);
  pd.props = { ...pd.props, partNumber: info.maker ? /\(([\w-]+)\)$/.exec(size)?.[1] ?? size : milNumber(std, size, L) ?? fastenerName(std, size, L), description: info.label, ...(info.maker ? { custom: { Vendor: CHASSIS_MAKERS[size] ?? info.maker } } : {}) };
  const own = info.table[size];
  if (own.half) pd.props.custom = { ...pd.props.custom, "Size note": "Cut-out and screw holes from the maker, the body is drawn" };
  if (own.loose) pd.props.custom = { ...pd.props.custom, "Size note": "The drawing does not place the pins or leads: measure them" };
  if (own.src || own.est) pd.props.custom = { ...pd.props.custom, "Size source": own.est ? info.group === "Tubes" ? "Usual size for this base, no drawing found" : "No drawing found, sizes of a like model" : own.src!, ...(own.also ? { "Other names": own.also } : {}) };
  const fan = info.group === "Fans" ? fanById(size) : undefined;
  if (fan) pd.props = { ...pd.props, description: `${info.label}, ${fan.volt} V`, custom: { ...pd.props?.custom, ...fanProps(fan) } };
  return pd;
}
