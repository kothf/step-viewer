// Toolbox round 5: tube sockets for a chassis, one card per base and way of mounting, the models as its sizes. Sizes are read
// from the makers' drawings (EIZZ / GD-Parts product pages, Soviet passports on tec.org.ru): cut-out, screw distance, holes
// and slots, flange, heights. `half` = the maker gives only the cut-out and the screws, the rest is drawn; `est` = no drawing
// found, a like model's sizes. Seat = z 0 on the panel; the tube side is up, on sockets put in from below it is down (-Z). Pure.
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

export type SocketKind = "sock9" | "sk9u" | "sk9c" | "sk9e" | "sk9p" | "sk7" | "sk7u" | "sk7c" | "sk7e" | "sk7p" | "skm" | "skmf" | "skmu" | "sock8" | "sk8u" | "sk8c" | "sk8n" | "sk8r"
  | "sk4" | "sk4u" | "sk4c" | "sk4n" | "sk4r" | "sk4g" | "sk6" | "sk6u" | "sk6n" | "skj" | "skjg" | "skgu50" | "sk33" | "skgm70";
type Base = "noval" | "b7g" | "magnoval" | "octal" | "ux4" | "ux6" | "jumbo" | "gu50" | "b7a" | "gm70";
/** How it is held: a flange with two holes on top, the same from below, a clamp ring with ears, a shield, a spring over the tube, a ceramic plate, a retaining ring, a round flange, a square plate. */
type Family = "flange" | "below" | "clip" | "shield" | "spring" | "plate" | "ring" | "round" | "shell" | "gu50" | "square";

const ring = (count: number, dia: number, a0 = 0, all = count): [number, number][] =>
  Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / all) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
/** Contact places seen from the tube, their Ø, the lugs' Ø and the middle hole's Ø. */
const BASES: Record<Base, { at: [number, number][]; d: number; lug: number; mid: number }> = {
  noval: { at: ring(9, 11.89, -54, 10), d: 1.4, lug: 1.6, mid: 3 }, b7g: { at: ring(7, 9.53, -45, 8), d: 1.4, lug: 1.6, mid: 2.5 },
  magnoval: { at: ring(9, 17.45, -54, 10), d: 1.7, lug: 2.2, mid: 9 }, octal: { at: ring(8, 17.45, 22.5), d: 2.8, lug: 2.6, mid: 8.5 },
  ux4: { at: ring(4, 16.3, 45), d: 4.2, lug: 2.6, mid: 6 }, ux6: { at: ring(6, 19, 0), d: 3.4, lug: 2.6, mid: 8 }, jumbo: { at: ring(4, 32, 45), d: 5, lug: 3, mid: 8 },
  gu50: { at: ring(8, 25, 0), d: 1.7, lug: 2.4, mid: 12 }, b7a: { at: ring(7, 25.4, 90), d: 2.7, lug: 2.6, mid: 12 }, gm70: { at: ring(7, 24.5, 90), d: 5.2, lug: 2.6, mid: 3 },
};

/** Rows "model | other names | source | sizes…"; a source ending in "~" gives only cut-out and screws, in "*" nothing (a like model's sizes). `D` = the panel's round hole. */
const rows = (cols: string[], text: string): Record<string, PRow> => Object.fromEntries(text.trim().split("\n").map(line => {
  const [name, also, src, ...v] = line.split("|").map(s => s.trim()), all = Object.fromEntries(cols.map((c, i) => [c, +v[i]])), { D, ...x } = all;
  return [name, { d: D || x.FlangeL || 1, ...(D ? { D } : {}), x, ...(also ? { also } : {}), src: src.replace(/[*~]$/, ""), ...(src.endsWith("*") ? { est: true } : {}), ...(src.endsWith("~") ? { half: true } : {}) }];
}));
// Flange: length, width across, end radius (drawn), thickness; screw distance, hole width and length (a slot when longer); cover on the flange; the face above it; body and lugs below.
const FLANGE = ["D", "FlangeL", "FlangeW", "FlangeR", "FlangeT", "HolePitch", "HoleDia", "HoleL", "CoverDia", "CoverH", "FaceDia", "FaceH", "BodyDia", "BodyH", "LugL"];
// From below: the face goes through the panel, the cover lies against it, the flange under that.
const BELOW = ["D", "FlangeL", "FlangeW", "FlangeR", "FlangeT", "HolePitch", "HoleDia", "HoleL", "CoverDia", "CoverH", "FaceDia", "FaceH", "BodyDia", "BodyH", "LugL"];
const CLIP = ["D", "EarL", "EarW", "EarT", "HolePitch", "HoleDia", "CollarDia", "CollarH", "FaceDia", "FaceH", "BodyDia", "BodyH", "LugL"];
const SHIELD = [...FLANGE, "ShieldDia", "ShieldH", "OpenDia"], SPRING = [...FLANGE, "SpringH", "SpringW"];
const PLATE = ["FlangeL", "FlangeW", "FlangeR", "FlangeT", "HolePitch", "HoleDia", "HoleL", "LugRing", "LugL"];
const RING = ["D", "RimDia", "RimH", "BodyDia", "BodyH", "LugL"];

const GD = "EIZZ / GD-Parts";
export const SOCKET_TABLES: Record<SocketKind, Record<string, PRow>> = {
  sock9: rows(FLANGE, `
    GZC9-F | | ${GD} GZC9-F | 22 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 23.5 | 4 | 21.5 | 7 | 6
    GZC9-C | | ${GD} GZC9-C | 18.5 | 34 | 24 | 3 | 0.8 | 28 | 3.5 | 3.5 | 24 | 4.5 | 18 | 6 | 18 | 4.5 | 7
    GZC9-F-6 | | ${GD} GZC9-F6~ | 22 | 35 | 27 | 3.5 | 0.8 | 29 | 3.5 | 3.5 | 25 | 3 | 23 | 4 | 21.5 | 7.2 | 5.3
    PCP9-F | | ${GD} PCP9-F | 19.5 | 33.8 | 24 | 3 | 0.8 | 28 | 3.5 | 3.5 | 24 | 4 | 19 | 5.5 | 19 | 3.5 | 7
    EZ-1309A | EZ-1309B | EIZZ EZ-1309A | 21.5 | 38.5 | 25 | 4.5 | 3 | 28.5 | 3.5 | 6 | 21.4 | 6.6 | 21 | 7 | 21 | 5.5 | 6.7
    PLK9-F | ПЛК9-Ф | ПЛК9-Ф | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 23 | 4 | 22 | 7 | 7`),
  sk9u: rows(BELOW, `
    GZC9-D | | ${GD} GZC9-D | 19.5 | 38.5 | 24.6 | 4.5 | 0.8 | 29 | 2.8 | 4 | 24 | 0.9 | 19 | 3.5 | 19 | 6.6 | 7
    GZC9-C-1 | | ${GD} GZC9-C | 18.5 | 34 | 24 | 3 | 0.8 | 28 | 3.5 | 3.5 | 23.8 | 4.5 | 18 | 1.5 | 18 | 4.5 | 7`),
  sk9c: rows(CLIP, `
    EZ-9B | | ${GD} EZ-9B | 21.5 | 38 | 10 | 1.2 | 30 | 3.5 | 25 | 5 | 21 | 6 | 21 | 4 | 8
    CMCB-9 | | CMC CMCB-9~ | 21.5 | 38 | 10 | 1.2 | 30 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    CMCT-9 | | CMC CMCT-9~ | 21.5 | 38 | 10 | 1.2 | 30 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    GZC9-T-G | | ${GD} GZC9-T-G~ | 21.5 | 37 | 10 | 1.2 | 29 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    GZC9-T1-G | | ${GD} GZC9-T1-G~ | 21.5 | 37 | 10 | 1.2 | 29 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    GZC9-T2-G | | ${GD} GZC9-T2-G~ | 21.5 | 37 | 10 | 1.2 | 29 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    GZC9-T3-G | | ${GD} GZC9-T3-G~ | 21.5 | 37 | 10 | 1.2 | 29 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9
    GZC9-D1-G | | ${GD} GZC9-D1-G~ | 21.5 | 37 | 10 | 1.2 | 29 | 3.5 | 25 | 5 | 21 | 6 | 20.8 | 4 | 9`),
  sk9e: rows(SHIELD, `
    GZS9-F2-D | | ${GD} GZS9-F2-D | 20 | 34.8 | 26.7 | 3.4 | 0.8 | 28 | 3.5 | 3.5 | 26.6 | 4.5 | 18.3 | 5.5 | 18.3 | 2.5 | 7 | 23.6 | 17.5 | 22.6
    GZC9-F-A | | ${GD} GZC9-F-A | 21.5 | 35 | 26.6 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 26.5 | 4.5 | 18 | 5.5 | 18 | 6 | 6 | 24 | 17 | 23
    PLK9-E46 | ПЛК9-Э46 | ПЛК9-Ф, экран 46 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 22 | 4 | 22 | 7 | 7 | 24.5 | 46 | 15
    PL9-3PE-55 | ПЛ9-3ПЭ-55 | ПЛК9-Ф, экран 55 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 22 | 4 | 22 | 7 | 7 | 24.5 | 55 | 15
    PLK9-E75 | ПЛК9-Э75 | ПЛК9-Ф, экран 75 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 22 | 4 | 22 | 7 | 7 | 24.5 | 75 | 15`),
  sk9p: rows(SPRING, `
    PLK9-D40 | ПЛК9-Д40 | ПЛК9-Ф, прижим 40 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 23 | 4 | 22 | 7 | 7 | 40 | 24
    PLK9-D55 | ПЛК9-Д55 | ПЛК9-Ф, прижим 55 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 23 | 4 | 22 | 7 | 7 | 55 | 24
    PLK9-D60 | ПЛК9-Д60 | ПЛК9-Ф, прижим 60 мм~ | 22.5 | 35 | 27 | 3.5 | 0.8 | 28 | 3.5 | 3.5 | 25 | 3 | 23 | 4 | 22 | 7 | 7 | 60 | 24`),
  sk7: rows(FLANGE, `
    GZC7-F | | ${GD} GZC7-F | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 18.8 | 3 | 18 | 4 | 16 | 7.5 | 6.5
    PLK7-F | ПЛК7-Ф | ПЛК7-Ф* | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 18.8 | 3 | 18 | 4 | 16 | 4.5 | 6.5
    PL7-1K | ПЛ7-1К | ПЛ7-1К* | 16.5 | 32 | 20 | 4 | 0.8 | 22.2 | 3.5 | 3.5 | 18.6 | 3 | 18 | 4 | 16 | 7 | 6.5`),
  sk7u: rows(BELOW, `
    PP-7 | ПП-7 | ПП-7 | 16 | 31.7 | 20.4 | 4.3 | 7 | 23 | 3.5 | 3.5 | 19 | 7.2 | 15 | 2 | 12 | 3 | 4`),
  sk7c: rows(CLIP, `
    GZC7-D1-G | | ${GD} GZC7-D1-G | 22 | 37.7 | 10 | 1.2 | 30.2 | 3.5 | 25 | 5 | 21.5 | 6 | 21.5 | 4 | 9`),
  sk7e: rows(SHIELD, `
    PLK7-E46 | ПЛК7-Э46 | ПЛК7-Э55, экран 46 мм~ | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 19 | 4 | 15 | 5 | 16 | 4 | 7 | 21.5 | 46 | 14
    PLK7-E55 | ПЛК7-Э55 | ПЛК7-Э55 | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 19 | 4 | 15 | 5 | 16 | 4 | 7 | 21.5 | 55 | 14
    PLK7-E60 | ПЛК7-Э60 | ПЛК7-Э60 | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 19 | 4 | 15 | 5 | 16 | 4 | 7 | 21.5 | 60 | 14
    PL7-2KE-46 | ПЛ7-2КЭ-46 | ПЛ7-2КЭ-46 | 16.5 | 32 | 23 | 4 | 1 | 22.2 | 3.5 | 3.5 | 18.6 | 4 | 15 | 6.4 | 15.8 | 9 | 7 | 22.5 | 46 | 14
    PL7-2KE-55 | ПЛ7-2КЭ-55 | ПЛ7-2КЭ-55 | 16.5 | 32 | 23 | 4 | 1 | 22.2 | 3.5 | 3.5 | 18.6 | 4 | 15 | 6.4 | 15.8 | 9 | 7 | 22.5 | 55 | 14`),
  sk7p: rows(SPRING, `
    PLK7-D55 | ПЛК7-Д55 | ПЛК7-Д55* | 16.5 | 30 | 20 | 3.7 | 0.8 | 22.5 | 3.5 | 3.5 | 18.8 | 3 | 18 | 4 | 16 | 4.5 | 6.5 | 55 | 17`),
  skm: rows(CLIP, `
    GZC9-2 | | ${GD} GZC9-2 | 26.5 | 42 | 10 | 1.2 | 35 | 3.6 | 29.5 | 4.6 | 26 | 8.1 | 25 | 3.4 | 6.5
    PLKM-2 | ПЛКМ-2 | ПЛКМ-2 | 26.5 | 42 | 10 | 1.2 | 35 | 3.6 | 29.5 | 4.6 | 26 | 8.1 | 25 | 3.4 | 6.5`),
  skmf: rows(FLANGE, `
    PLKM-4-1 | ПЛКМ-4/1 | ПЛКМ-4/1* | 26.5 | 48.5 | 31 | 4.8 | 0.8 | 39 | 3.3 | 5 | 31 | 5.3 | 26 | 7.5 | 25.5 | 3.8 | 7.2
    PL24Sh-2K | ПЛ24Ш-2К | ПЛ24Ш-2К* | 26.5 | 48.5 | 31 | 4.8 | 3 | 39 | 3.3 | 5 | 27 | 5 | 26 | 6 | 25.5 | 5 | 7`),
  skmu: rows(BELOW, `
    GZC9-2-F | | ${GD} GZC9-2-F | 26.5 | 48.5 | 31 | 4.8 | 0.8 | 39 | 3.3 | 5 | 30.8 | 5.3 | 26 | 2.2 | 25.5 | 3.8 | 7.2`),
  sock8: rows(FLANGE, `
    GZC8-1-A | | ${GD} GZC8-1-A | 25.5 | 47.5 | 30.3 | 4.5 | 0.8 | 38.5 | 3.5 | 5.5 | 30 | 6 | 27.5 | 7 | 25 | 7.5 | 8
    GZC8-Y-3 | | ${GD} GZC8-Y-3 | 26.5 | 48.5 | 31.5 | 4.8 | 1 | 38.7 | 3.2 | 5 | 31.4 | 4.2 | 26 | 6.6 | 24 | 7.9 | 9.5
    GZC8-Y-6 | | ${GD} GZC8-Y-6~ | 26.5 | 48.5 | 31.5 | 4.8 | 1 | 38.5 | 3.2 | 5 | 31.4 | 4.2 | 26 | 6.6 | 24 | 7.9 | 9.5
    8MPC1 | | ${GD} 8MPC1 | 36.5 | 49 | 36.5 | 5 | 0.8 | 39 | 3.5 | 5.3 | 29 | 1.4 | 26.5 | 4.9 | 36 | 6.1 | 12
    GZS8-A | | ${GD} GZS8-A | 25.5 | 40.5 | 31.7 | 3.6 | 0.8 | 33.3 | 3.5 | 3.5 | 26.5 | 2 | 25 | 3.8 | 25 | 9.2 | 8.5
    GZS8-B | | ${GD} GZS8-B | 27 | 46 | 32.5 | 4 | 0.6 | 38 | 3.4 | 3.4 | 32.4 | 3.9 | 28 | 7 | 26.5 | 6.5 | 9
    GZS8-F-2 | | ${GD} GZS8-F2 | 30.5 | 50 | 34 | 6 | 0.8 | 38 | 3.5 | 5.5 | 30.2 | 3 | 30 | 4 | 30 | 3.5 | 15.5
    S8WPF | | ${GD} S8WPF | 29.5 | 50 | 35.5 | 5.3 | 0.8 | 39.5 | 3.4 | 6 | 33 | 3.8 | 32 | 4.8 | 29 | 7.7 | 6.5
    EZ-1308A | EZ-1308B | EIZZ EZ-1308 | 27 | 43.5 | 30 | 3.75 | 3.5 | 33.8 | 3.5 | 6.3 | 26.8 | 7.5 | 26.5 | 8 | 26.5 | 8 | 9`),
  sk8u: rows(BELOW, `
    GZC8-1-B | | ${GD} GZC8-1-B | 27 | 48.5 | 31.5 | 4.8 | 0.8 | 39 | 3.3 | 5 | 31.4 | 5.1 | 26.5 | 3.9 | 25 | 5.3 | 9.2
    GZS8-B-1 | | ${GD} GZS8-B | 28.5 | 46 | 32.5 | 4 | 0.6 | 38 | 3.4 | 3.4 | 32.4 | 3.9 | 28 | 3.1 | 26.5 | 6.5 | 9
    EZ-8B | | ${GD} EZ-8B | 27.5 | 44 | 30 | 4 | 3.5 | 36 | 3.5 | 6.3 | 27.2 | 4 | 27 | 4 | 27 | 8 | 8`),
  sk8c: rows(CLIP, `
    GZC8-1 | | ${GD} GZC8-1 | 27 | 42 | 8.7 | 1.2 | 35 | 3.6 | 33.6 | 6.4 | 26.5 | 10.4 | 26.5 | 4.1 | 8.5
    GZC8-Y-1 | | ${GD} GZC8-Y-1 | 27 | 42 | 8.7 | 1.2 | 35 | 3.6 | 33.6 | 6.4 | 26.5 | 10.4 | 26.5 | 4.1 | 8.5
    PLK8-2V | ПЛК8-2в | ПЛК8-2в* | 27 | 42 | 8.7 | 1.2 | 35 | 3.6 | 33.6 | 6.4 | 26.5 | 10.4 | 26.5 | 4.1 | 8.5
    CMCB-8 | | CMC CMCB-8~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    CMCT-8 | | CMC CMCT-8~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    GZC8-T-G | | ${GD} GZC8-T-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    GZC8-T1-G | | ${GD} GZC8-T1-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    GZC8-T2-G | | ${GD} GZC8-T2-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    GZC8-T3-G | | ${GD} GZC8-T3-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9
    GZC8-D1-G | | ${GD} GZC8-D1-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 9`),
  sk8n: rows(PLATE, `
    GZC8-NS | | ${GD} GZC8-NS | 58 | 42 | 8 | 6.7 | 45 | 4.3 | 6.7 | 30 | 7.3`),
  sk8r: rows(RING, `
    S8WPI | | ${GD} S8WPI | 29.5 | 33 | 4 | 29 | 8.5 | 6.5
    PL8-3P | ПЛ8-3П | ПЛ8-3П | 27.5 | 31 | 4 | 27.4 | 11 | 7
    PL8-1P | ПЛ8-1П | ПЛ8-1П* | 27.5 | 31 | 4 | 27.4 | 11 | 7
    PL8-1K | ПЛ8-1К | ПЛ8-1К* | 27.5 | 31 | 4 | 27.4 | 11 | 7`),
  sk4: rows(FLANGE, `
    GZC4-2 | | ${GD} GZC4-2 | 31 | 51.5 | 36.5 | 5.5 | 0.8 | 39.5 | 3.5 | 6 | 31 | 3 | 30.5 | 4 | 30.5 | 8 | 11
    GZS4-F | | ${GD} GZS4-F | 29.5 | 48 | 36 | 5 | 0.8 | 38 | 4 | 5 | 33 | 3.5 | 32.6 | 4 | 29 | 6.5 | 11.5`),
  sk4u: rows(BELOW, `
    GZC4-2-1 | | ${GD} GZC4-2 | 31 | 51.5 | 36.5 | 5.5 | 0.8 | 39.5 | 3.5 | 6 | 31 | 2 | 30.5 | 4 | 30.5 | 6 | 11`),
  sk4c: rows(CLIP, `
    CMCB-4 | | CMC CMCB-4~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11
    CMCT-4 | | CMC CMCT-4~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11
    GZC4-T1-G | | ${GD} GZC4-T1-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11
    GZC4-T2-G | | ${GD} GZC4-T2-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11
    GZC4-D-G | | ${GD} GZC4-D-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11
    GZC4-D1-G | | ${GD} GZC4-D1-G~ | 27 | 42 | 10 | 1.2 | 35 | 3.5 | 31 | 5 | 27 | 7 | 26.5 | 6 | 11`),
  sk4n: rows(PLATE, `
    GZC4-1 | | ${GD} GZC4-1 | 58 | 42 | 8 | 7.2 | 45 | 4.5 | 6.7 | 30 | 7.8
    PLK-300B | ПЛК-300B | ПЛК-300B | 58 | 42 | 8 | 7.2 | 45 | 4.5 | 6.7 | 30 | 7.8`),
  sk4r: rows(RING, `
    GZS4-2 | | ${GD} GZS4-2 | 29.5 | 33 | 4 | 29 | 6.5 | 11.5`),
  sk4g: rows(["D", "FlangeDia", "FlangeT", "HolePitch", "HoleDia", "ShellDia", "ShellH", "BodyDia", "LugL"], `
    300B-DG | | ${GD} 300B-DG~ | 36 | 65 | 12 | 52 | 4 | 38 | 34 | 34 | 14`),
  sk6: rows(FLANGE, `
    GZC6-2 | | ${GD} GZC6-2 | 31.5 | 51.5 | 36.5 | 5.5 | 0.8 | 39 | 3.5 | 6 | 33 | 4.5 | 31 | 8.5 | 31 | 1.5 | 11.5`),
  sk6u: rows(BELOW, `
    GZC6-2-1 | | ${GD} GZC6-2 | 31.5 | 51.5 | 36.5 | 5.5 | 0.8 | 39 | 3.5 | 6 | 33 | 4.5 | 31 | 4 | 31 | 1.5 | 11.5`),
  sk6n: rows(PLATE, `
    GZC6-1 | | ${GD} GZC6-1 | 58 | 44 | 8 | 7.5 | 44.5 | 4.4 | 7 | 32 | 7.5`),
  skj: rows(["FlangeDia", "FlangeT", "HolePitch", "HoleDia", "ShellDia", "TotalH", "TabL"], `
    GZC4-3B | | ${GD} GZC4-3B | 86 | 24.4 | 72 | 6 | 48 | 55.5 | 111`),
  skjg: rows(["D", "FlangeDia", "FlangeT", "HolePitch", "HoleDia", "ShellDia", "ShellH", "BodyDia", "LugL"], `
    GZC4-D2-G | | ${GD} GZC4-D2-G~ | 50 | 85 | 12 | 69.3 | 4.5 | 53 | 34 | 48 | 14
    EZ-845-D | | ${GD} EZ-845-D~ | 50 | 85 | 12 | 69.3 | 4.5 | 53 | 34 | 48 | 14`),
  skgu50: rows(["D", "FlangeDia", "FlangeT", "FaceDia", "FaceH", "SlotDia", "LugL"], `
    FU50R | | ${GD} FU50R | 33.5 | 49 | 4 | 33 | 7 | 3.2 | 11.5
    PLK-GU50 | ПЛК-ГУ50 | ПЛК-ГУ50 | 33.5 | 49 | 4 | 33 | 7 | 3.2 | 11.5`),
  sk33: rows(["Side", "PlateT", "HoleDiag", "HoleDia", "LugRing", "LugL"], `
    GZC7-C | | ${GD} GZC7-C | 65 | 7.3 | 68 | 4.8 | 41 | 6.2
    PLK-6S33S | ПЛК-6С33С | ПЛК-6С33С* | 65 | 7.3 | 68 | 4.8 | 41 | 6.2`),
  skgm70: rows(["Side", "PlateT", "HoleDiag", "HoleDia", "LugRing", "LugL"], `
    GZC7-4 | | ${GD} GZC7-4 | 65 | 7.5 | 70.5 | 5 | 41 | 6.5`),
};
/** Base, way of mounting, the card's title, the model it starts with. */
export const SOCKET_KINDS: [SocketKind, Base, Family, string, string?][] = [
  ["sock9", "noval", "flange", "Noval socket", "GZC9-F"], ["sk9u", "noval", "below", "Noval socket, from below", "GZC9-D"], ["sk9c", "noval", "clip", "Noval socket, clamp ring", "EZ-9B"], ["sk9e", "noval", "shield", "Noval socket, shield"], ["sk9p", "noval", "spring", "Noval socket, spring"],
  ["sock8", "octal", "flange", "Octal socket", "GZC8-1-A"], ["sk8u", "octal", "below", "Octal socket, from below", "GZC8-1-B"], ["sk8c", "octal", "clip", "Octal socket, clamp ring", "GZC8-1"], ["sk8n", "octal", "plate", "Octal socket, ceramic plate"], ["sk8r", "octal", "ring", "Octal socket, retaining ring", "S8WPI"],
  ["sk7", "b7g", "flange", "B7G socket", "GZC7-F"], ["sk7u", "b7g", "below", "B7G socket, from below"], ["sk7c", "b7g", "clip", "B7G socket, clamp ring"], ["sk7e", "b7g", "shield", "B7G socket, shield", "PLK7-E55"], ["sk7p", "b7g", "spring", "B7G socket, spring"],
  ["skm", "magnoval", "clip", "Magnoval socket, clamp ring"], ["skmf", "magnoval", "flange", "Magnoval socket"], ["skmu", "magnoval", "below", "Magnoval socket, from below"],
  ["sk4", "ux4", "flange", "UX4 socket"], ["sk4u", "ux4", "below", "UX4 socket, from below"], ["sk4c", "ux4", "clip", "UX4 socket, clamp ring"], ["sk4n", "ux4", "plate", "UX4 socket, ceramic plate"], ["sk4r", "ux4", "ring", "UX4 socket, retaining ring"], ["sk4g", "ux4", "shell", "UX4 socket, bayonet shell"],
  ["sk6", "ux6", "flange", "UX6 socket"], ["sk6u", "ux6", "below", "UX6 socket, from below"], ["sk6n", "ux6", "plate", "UX6 socket, ceramic plate"],
  ["skj", "jumbo", "round", "Jumbo socket, ceramic"], ["skjg", "jumbo", "shell", "Jumbo socket, bayonet shell"], ["skgu50", "gu50", "gu50", "GU-50 socket"], ["sk33", "b7a", "square", "6S33S socket"], ["skgm70", "gm70", "square", "GM-70 socket"],
];
const BY = new Map(SOCKET_KINDS.map(k => [k[0], k]));
export const isSocketKind = (k: string): k is SocketKind => k in SOCKET_TABLES;
export const socketFamily = (k: SocketKind) => BY.get(k)![2];
/** Sockets put in from under the panel, their face going up through its hole. */
export const SOCKETS_BELOW: string[] = SOCKET_KINDS.filter(k => k[2] === "below" || k[2] === "gu50").map(k => k[0]);

const cyl = (name: string, z: E, l: E, c: E, extra: Partial<Step> = {}): Step => ({ name, z, l, c, ...extra });

export function socketSteps(kind: SocketKind, x: Record<string, number>): Step[] {
  const [, base, fam] = BY.get(kind)!, B = BASES[base], k = (name: string) => K(x, name), Z = n(0), half = (a: E) => mul(a, 0.5);
  const pins = (name: string, z: E, l: E, at: [number, number][], d: number | E, no = false): Step => ({ name, z, l, pins: { at, d }, ...(no ? { neg: true } : {}) });
  /** Two holes on X, `HoleDia` wide and `HoleL` long (slots when longer), cut up from `z` by `l`. */
  const holes = (z: E, l: E): Step[] => {
    const slot = x.HoleL - x.HoleDia > 1e-6, p = half(k("HolePitch")), e = half(sub(k("HoleL"), k("HoleDia"))), d = k("HoleDia");
    const at = (a: E): [E, E] => [a, Z], c = (a: E, off: boolean): Step => ({ name: "Screw hole", neg: true, z, l, c: d, at: at(a), off });
    const r = (a: E): Step => ({ name: "Slot", neg: true, z, l, r: [add(sub(k("HoleL"), k("HoleDia")), n(0.01)), d], at: at(a), off: !slot });
    return [c(add(p, e), false), c(neg(add(p, e)), false), c(sub(p, e), !slot), c(neg(sub(p, e)), !slot), r(p), r(neg(p))];
  };
  const oval = (z: E): Step => ({ name: "Flange", z, l: k("FlangeT"), oval: [k("FlangeL"), k("FlangeW"), k("FlangeR")] });
  /** Contacts and the middle hole from the face `top` down to `-bottom`. */
  const middle = (top: E, bottom: E): Step[] => [pins("Contacts", sub(top, n(5)), n(5), B.at, B.d, true), cyl("Centre", neg(bottom), add(bottom, top), n(B.mid), { neg: true })];
  switch (fam) {
    case "flange": case "shield": case "spring": {
      const F = k("FaceH"), G = k("BodyH"), can = fam === "shield";
      return [oval(Z), cyl("Cover", Z, k("CoverH"), k("CoverDia")),
        ...(can ? [cyl("Shield", n(0.4), sub(k("ShieldH"), n(0.4)), k("ShieldDia"), { round: n(0.4) }), cyl("Bore", k("CoverH"), sub(sub(k("ShieldH"), n(1)), k("CoverH")), sub(k("ShieldDia"), n(0.9)), { neg: true }), cyl("Opening", sub(k("ShieldH"), n(2)), n(2), k("OpenDia"), { neg: true })] : []),
        cyl("Face", Z, F, k("FaceDia")), cyl("Body", neg(G), add(G, k("FlangeT")), k("BodyDia")), pins("Lugs", neg(add(G, k("LugL"))), add(k("LugL"), n(1)), B.at, B.lug), ...middle(F, G),
        ...(fam === "spring" ? [{ name: "Spring", z: sub(k("SpringH"), n(1.2)), l: n(1.2), r: [k("SpringW"), n(1.2)], at: [Z, n(-5)] } as Step, cyl("Wire", n(0.4), sub(k("SpringH"), n(0.4)), n(1.2), { at: [half(k("SpringW")), n(-5)] }), cyl("Wire", n(0.4), sub(k("SpringH"), n(0.4)), n(1.2), { at: [neg(half(k("SpringW"))), n(-5)] })] : []),
        ...holes(Z, k("CoverH"))];
    }
    case "below": {
      // The panel lies on z = 0 with the socket above it in this frame: the face goes down through the hole, the lugs point up.
      const C = k("CoverH"), F = k("FaceH"), top = add(C, k("BodyH"));
      return [oval(sub(C, k("FlangeT"))), cyl("Cover", Z, C, k("CoverDia")), cyl("Face", neg(F), add(F, C), k("FaceDia")), cyl("Body", half(C), sub(top, half(C)), k("BodyDia")), pins("Lugs", sub(top, n(1)), add(k("LugL"), n(1)), B.at.map(([a, b]) => [a, b]), B.lug),
        pins("Contacts", neg(F), n(5), B.at, B.d, true), cyl("Centre", neg(F), add(F, top), n(B.mid), { neg: true }), ...holes(Z, C)];
    }
    case "clip": {
      const F = k("FaceH"), G = k("BodyH"), C = k("CollarH");
      return [{ name: "Ears", z: Z, l: k("EarT"), r: [k("EarL"), k("EarW")] }, cyl("Collar", Z, C, k("CollarDia")), cyl("Face", Z, F, k("FaceDia")), cyl("Body", neg(G), add(G, k("EarT")), k("BodyDia")), pins("Lugs", neg(add(G, k("LugL"))), add(k("LugL"), n(1)), B.at, B.lug), ...middle(F, G),
        cyl("Screw hole", Z, C, k("HoleDia"), { neg: true, at: [half(k("HolePitch")), Z] }), cyl("Screw hole", Z, C, k("HoleDia"), { neg: true, at: [neg(half(k("HolePitch"))), Z] }),
        // the ears of the plain ceramic ones are forks, open at the end (Ø3.6)
        ...[1, -1].map((g): Step => ({ name: "Open end", neg: true, z: Z, l: k("EarT"), r: [sub(k("EarL"), k("HolePitch")), k("HoleDia")], at: [mul(k("EarL"), g / 2), Z], off: x.HoleDia !== 3.6 }))];
    }
    case "plate": return [oval(Z), { ...pins("Lugs", neg(k("LugL")), add(k("LugL"), n(1)), ring(B.at.length, x.LugRing, (Math.atan2(B.at[0][1], B.at[0][0]) * 180) / Math.PI), 4) }, ...middle(k("FlangeT"), n(0.1)).map(s => (s.name === "Contacts" ? { ...s, z: Z, l: k("FlangeT") } : s)), ...holes(Z, k("FlangeT"))];
    case "ring": return [cyl("Rim", Z, k("RimH"), k("RimDia"), { round: n(1) }), cyl("Body", neg(k("BodyH")), add(k("BodyH"), n(1)), k("BodyDia")), pins("Lugs", neg(add(k("BodyH"), k("LugL"))), add(k("LugL"), n(1)), B.at, B.lug), ...middle(k("RimH"), k("BodyH"))];
    case "shell": {
      const T = k("FlangeT"), top = add(T, k("ShellH")), a = 0.5 * Math.SQRT1_2;
      return [cyl("Flange", Z, T, k("FlangeDia")), cyl("Shell", n(1), sub(top, n(1)), k("ShellDia")), cyl("Bore", sub(T, n(2)), add(k("ShellH"), n(2)), sub(k("ShellDia"), n(2)), { neg: true }), { name: "Bayonet slot", neg: true, z: sub(top, n(12)), l: n(12), r: [n(3), k("ShellDia")], at: [Z, half(k("ShellDia"))] },
        pins("Lugs", neg(k("LugL")), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", n(3), T, B.at, B.d, true),
        ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => cyl("Screw hole", Z, T, k("HoleDia"), { neg: true, at: [mul(k("HolePitch"), a * i), mul(k("HolePitch"), a * j)] }))];
    }
    case "round": {
      const T = k("FlangeT"), H = k("TotalH"), a = 0.5 * Math.SQRT1_2;
      return [cyl("Body", Z, T, k("FlangeDia"), { round: n(2) }), { name: "Terminals", z: T, l: n(1.5), r: [k("TabL"), n(9)] }, { name: "Terminals", z: T, l: n(1.5), r: [n(9), k("TabL")] }, cyl("Shell", n(6), sub(H, n(6)), k("ShellDia")), cyl("Bore", n(8), sub(H, n(8)), sub(k("ShellDia"), n(2)), { neg: true }),
        { name: "Bayonet slot", neg: true, z: sub(H, n(14)), l: n(14), r: [n(3), k("ShellDia")], at: [Z, half(k("ShellDia"))] }, ...[[1, -1], [-1, 1]].map(([i, j]) => cyl("Screw hole", Z, T, k("HoleDia"), { neg: true, at: [mul(k("HolePitch"), a * i), mul(k("HolePitch"), a * j)] }))];
    }
    case "gu50": {
      // From below: the face goes down through the hole in this frame, three open slots in the flange's edge.
      const T = k("FlangeT"), F = k("FaceH"), R = x.FlangeDia / 2;
      return [cyl("Flange", Z, T, k("FlangeDia")), cyl("Face", neg(F), add(F, n(1)), k("FaceDia")), pins("Lugs", sub(T, n(1)), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", neg(F), n(6), B.at, B.d, true), cyl("Centre", neg(F), add(F, T), n(B.mid), { neg: true }),
        ...[3.4, 1.7, 0].map(q => pins("Open slots", Z, T, [10, 107, 251].map(g => ring(1, 2 * (R - q), g)[0]), k("SlotDia"), true))];
    }
    case "square": {
      const T = k("PlateT"), q = mul(k("HoleDiag"), 0.5 * Math.SQRT1_2);
      return [{ name: "Plate", z: Z, l: T, r: [k("Side"), k("Side")], bevel: n(4) }, pins("Lugs", neg(k("LugL")), add(k("LugL"), n(1)), ring(base === "gm70" ? 4 : 7, x.LugRing, 90), 5), pins("Contacts", Z, T, B.at, B.d, true), cyl("Centre", Z, T, n(B.mid), { neg: true }),
        ...[[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => cyl("Screw hole", Z, T, k("HoleDia"), { neg: true, at: [mul(q, i), mul(q, j)] })),
        // 4.8 × 8 slots along the diagonals
        ...(base === "b7a" ? [-1.6, -0.8, 0.8, 1.6].map(e => pins("Slots", Z, T, ring(4, x.HoleDiag + 2 * e, 45), k("HoleDia"), true)) : [])];
    }
  }
}
