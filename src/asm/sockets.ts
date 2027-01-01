// Toolbox round 5: tube sockets for a chassis, one card per base and way of mounting, the models as its sizes. Sizes are read
// from the makers' drawings (EIZZ / GD-Parts product pages, Soviet passports on tec.org.ru): cut-out, screw distance, holes
// and slots, flange, heights. `half` = the maker gives only the cut-out and the screws, the rest is drawn; `est` = no drawing
// found, a like model's sizes. Seat = z 0 on the panel; the tube side is up, on sockets put in from below it is down (-Z). Pure.
import { BASES as PINS } from "./indicators";
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

export type SocketKind = "sock9" | "sk9u" | "sk9c" | "sk9e" | "sk9p" | "sk7" | "sk7u" | "sk7c" | "sk7e" | "sk7p" | "skm" | "skmf" | "skmu" | "sock8" | "sk8u" | "sk8c" | "sk8n" | "sk8r"
  | "sk4" | "sk4u" | "sk4c" | "sk4n" | "sk4r" | "sk4g" | "sk6" | "sk6u" | "sk6n" | "skj" | "skjg" | "skgu50" | "sk33" | "skgm70"
  | "sk13" | "sk12" | "sk14" | "sk11" | "sk11m" | "sk30" | "sk10" | "sk17" | "sk17a" | "sk27" | "sk31" | "sk31a" | "sk136" | "sk185" | "sk207" | "sk10p";
type Base = "noval" | "b7g" | "magnoval" | "octal" | "ux4" | "ux6" | "jumbo" | "gu50" | "b7a" | "gm70"
  | "b13b" | "duodecal" | "cd14" | "b11" | "rsh19" | "rsh30" | "ck8754" | "b17" | "b17a" | "rsh27c" | "rsh31" | "rsh31a" | "zm1162" | "b5440" | "b5750" | "iv12";
/** How it is held: a flange with two holes on top, the same from below, a clamp ring with ears, a shield, a spring over the tube, a ceramic plate, a retaining ring, a round flange, a square plate;
 * for indicator tubes: a rim under the panel in a steel clamp with two ears, a saddle against the panel from below, a disc on it, a body held by a clamp ring, an oval body with ears, a block on a board, a round one on a board. */
type Family = "board" | "clamp" | "saddle" | "disc" | "insert" | "oval" | "block" | "flange" | "below" | "clip" | "shield" | "spring" | "plate" | "ring" | "round" | "shell" | "gu50" | "square";

const ring = (count: number, dia: number, a0 = 0, all = count): [number, number][] =>
  Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / all) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
/** An indicator tube's base: contacts where its pins are. */
const of = (name: string, lug: number, mid: number) => ({ at: PINS[name].at, d: +(PINS[name].d * 1.2 + 0.2).toFixed(2), lug, mid, pin: PINS[name].d });
/** Contact places seen from the tube, their Ø, the lugs' Ø, the middle hole's Ø (0 = none) and the pins' Ø. */
const BASES: Record<Base, { at: [number, number][]; d: number; lug: number; mid: number; pin: number }> = {
  b13b: of("b13b", 1.8, 9.5), duodecal: of("duodecal", 2.6, 18), cd14: of("cd14", 1.8, 10.8), b11: of("b11", 0.8, 4.75), rsh19: of("rsh19", 2.6, 8.7), rsh30: of("rsh30", 2.6, 15.5), ck8754: of("ck8754", 1.4, 0), b17: of("b17", 1.8, 15.9), b17a: of("b17a", 1.6, 11),
  rsh27c: of("rsh27c", 1.6, 0), iv12: of("iv12", 1, 3), rsh31: of("rsh31", 1.8, 8.3), rsh31a: of("rsh31a", 1.2, 5), zm1162: of("zm1162", 1.6, 6), b5440: of("b5440", 0.8, 3), b5750: of("b5750", 0.6, 0),
  noval: { at: ring(9, 11.89, -54, 10), d: 1.4, lug: 1.6, mid: 3, pin: 1.02 }, b7g: { at: ring(7, 9.53, -45, 8), d: 1.4, lug: 1.6, mid: 2.5, pin: 1.02 },
  magnoval: { at: ring(9, 17.45, -54, 10), d: 1.7, lug: 2.2, mid: 9, pin: 1.27 }, octal: { at: ring(8, 17.45, 22.5), d: 2.8, lug: 2.6, mid: 8.5, pin: 2.36 },
  ux4: { at: ring(4, 16.3, 45), d: 4.2, lug: 2.6, mid: 6, pin: 3.96 }, ux6: { at: ring(6, 19, 0), d: 3.4, lug: 2.6, mid: 8, pin: 3.18 }, jumbo: { at: ring(4, 32, 45), d: 5, lug: 3, mid: 8, pin: 4.8 },
  gu50: { at: ring(8, 25, 0), d: 1.7, lug: 2.4, mid: 12, pin: 1.4 }, b7a: { at: ring(7, 25.4, 90), d: 2.7, lug: 2.6, mid: 12, pin: 1.5 }, gm70: { at: ring(7, 24.5, 90), d: 5.2, lug: 2.6, mid: 3, pin: 5 },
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
// Against the panel from below, its face up through the hole: flange, collar (the saddle's bulge) and body measured down from the panel.
const SADDLE = ["D", "FlangeL", "FlangeW", "FlangeR", "FlangeT", "HolePitch", "HoleDia", "FaceDia", "FaceH", "CollarDia", "CollarH", "BodyDia", "BodyH", "LugL"];
// Its ears may stand off the middle line, one to either side: `EarX`, and `HoleX` for their holes.
const OVAL = ["D", "FaceDia", "FaceW", "FaceH", "EarL", "EarW", "EarT", "EarX", "HolePitch", "HoleX", "HoleDia", "BodyH", "LugL"];
// Four notches `NotchW` wide go through its rim, for the clamp.
const INSERT = ["D", "FaceDia", "FaceH", "RimDia", "RimH", "BodyDia", "BodyH", "LugL", "NotchW"];
// The same with its own clamp: a plate under the rim, its two ears stepped up to the panel where the rim is cut back to `RimW`; screws anywhere from `PitchMin` to `PitchMax`.
const CLAMP = ["D", "FaceDia", "FaceH", "RimDia", "RimW", "RimH", "BodyDia", "BodyH", "LugL", "ClampDia", "ClampL", "EarW", "EarR", "PitchMin", "PitchMax", "SlotW"];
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
  // Sockets for indicator tubes. PL27 and PL31 have no drawing anywhere: sizes taken off photos by their pin circles.
  sk13: rows(SADDLE, `
    HSK-106 | HSK-112 | Burroughs catalogue 918A | 25.5 | 40.5 | 30.2 | 4 | 0.8 | 33.3 | 3.7 | 25 | 2.4 | 30 | 2.4 | 25 | 6.3 | 8.7
    TSB-13P | | Rodan catalogue | 25.5 | 41 | 29.4 | 3.8 | 0.4 | 33.4 | 3.2 | 24.9 | 2.7 | 29.2 | 2.6 | 24.9 | 6.05 | 8`),
  sk12: rows(SADDLE, `
    TSB-12P | | Rodan catalogue | 37.5 | 55 | 39.5 | 5 | 5.5 | 45 | 4.2 | 37 | 7 | 38 | 5.5 | 37 | 9.5 | 7.5`),
  sk14: rows(SADDLE, `
    TSB-14P | | Rodan catalogue | 29.5 | 52 | 33 | 5 | 1 | 42 | 3.2 | 29 | 2.2 | 31 | 1 | 29 | 6.8 | 9`),
  sk11: rows(SADDLE, `
    SK-116A | SK-116 | Burroughs catalogue 918A | 15.9 | 27.8 | 18.3 | 2.8 | 0.8 | 22.2 | 2.5 | 15.6 | 1.6 | 18 | 2 | 15.6 | 5.5 | 4
    TSM-11P | | Rodan catalogue | 15.9 | 28.3 | 18.5 | 2.95 | 0.75 | 22.4 | 3.2 | 15.6 | 1.6 | 18 | 2 | 15.6 | 5.6 | 6.8`),
  sk11m: rows(SADDLE, `
    U11 | | U11* | 33 | 46 | 33.5 | 3.5 | 5 | 40 | 3.8 | 32.6 | 5 | 33 | 5 | 32 | 7 | 7`),
  sk30: rows(CLAMP, `
    PL30-2P | ПЛ30-2п | threeneurons, PL30-2p | 36 | 35.7 | 4.3 | 42 | 35.7 | 3.4 | 35.7 | 6.8 | 10 | 40 | 54 | 8 | 1 | 44 | 49 | 3.2`),
  sk10: rows(SADDLE, `
    RTS-11 | | National RTS-11 | 18.8 | 34.9 | 23.6 | 3.2 | 0.8 | 28.6 | 3.2 | 18.6 | 4 | 19.5 | 1.5 | 18.6 | 8.3 | 5.2`),
  sk17: rows(["D", "FlangeDia", "FlangeT", "HolePitch", "HoleDia", "BodyDia", "BodyH", "LugL"], `
    SK-137 | RTS-5 | Cinch SK-137 | 41 | 52.32 | 5.54 | 47 | 3.2 | 40.64 | 3.48 | 7.92`),
  sk17a: rows(SADDLE, `
    B17A | | AEI B17A* | 24.5 | 36.7 | 26 | 3.5 | 0.8 | 30.9 | 3.6 | 24 | 2.5 | 26 | 2 | 24 | 6 | 6`),
  sk27: rows(CLAMP, `
    PL27-1PD | ПЛ27-1пд | ПЛ27-1пд* | 15 | 14.6 | 2.9 | 18.5 | 15.2 | 3 | 14.6 | 6.9 | 4.5 | 20 | 30.8 | 7.8 | 3.9 | 21.7 | 24.3 | 3.2`),
  sk31: rows(INSERT, `
    PL31 | ПЛ31, ПЛ31-2в, PL31-2V | ПЛ31* | 28.5 | 27.8 | 3.3 | 29.8 | 2.8 | 26.4 | 12.8 | 1 | 5.7
    PL31P | ПЛ31п | ПЛ31п* | 28.5 | 27.9 | 3.3 | 29.8 | 2.8 | 26.4 | 12.8 | 1 | 4.2`),
  sk31a: rows(OVAL, `
    PL31A-P | ПЛ31а-п, ПЛ31а-псв, PL31A-PSV | АГО.481.005 ТУ | 28.5 | 28.2 | 21.7 | 3 | 41.5 | 11.8 | 3.9 | 4.9 | 33 | 6.35 | 3.2 | 7 | 5`),
  sk136: rows(OVAL, `
    RoFsg 1014 | RöFsg1014, SK-136 | Siemens Q81-X114 | 25.5 | 25 | 17 | 3 | 40 | 19 | 4 | 0 | 31.5 | 0 | 3.7 | 7 | 7.5
    RoFsg 1017 | RöFsg1017 | Siemens Q81-X117 | 25.5 | 25 | 17 | 3 | 40 | 19 | 4 | 0 | 31.5 | 0 | 3.7 | 7 | 6
    TSR-11P | | Rodan catalogue | 25.5 | 25 | 19 | 2.4 | 39.6 | 19 | 3.5 | 0 | 31.8 | 0 | 3.2 | 6.3 | 7.8`),
  sk185: rows(["BodyW", "BodyL", "BodyH", "HoleX", "HoleY", "HoleDia", "LugL"], `
    SK-185 | | Burroughs SK-185 | 25.4 | 19.05 | 9.73 | 19.05 | 12.7 | 3.56 | 4.75`),
  sk207: rows(["BodyW", "BodyL", "BodyH", "LugL"], `
    SK-207 | | Burroughs bulletin 1138 | 11.53 | 14.99 | 3.18 | 3.18`),
  sk10p: rows(["RimDia", "RimH", "BodyDia", "BodyH", "PinRing", "LugL"], `
    PL10-P | ПЛ10-П | ПЛ10-П, чертёж ТЭК | 22 | 4 | 18 | 10 | 19 | 4`),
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
  ["sk13", "b13b", "saddle", "B13B socket", "HSK-106"], ["sk27", "rsh27c", "clamp", "PL27 socket"], ["sk31", "rsh31", "insert", "PL31 socket", "PL31P"], ["sk31a", "rsh31a", "oval", "PL31a socket"], ["sk136", "zm1162", "oval", "SK-136 socket"],
  ["sk12", "duodecal", "saddle", "Duodecal socket"], ["sk11m", "rsh19", "saddle", "Magnal socket"], ["sk30", "rsh30", "clamp", "PL30 socket"], ["sk14", "cd14", "saddle", "TSB-14P socket"], ["sk11", "b11", "saddle", "SK-116 socket", "SK-116A"], ["sk10", "ck8754", "saddle", "RTS-11 socket"],
  ["sk17", "b17", "disc", "SK-137 socket"], ["sk17a", "b17a", "saddle", "B17A socket"], ["sk185", "b5440", "block", "SK-185 socket"], ["sk207", "b5750", "block", "SK-207 socket"], ["sk10p", "iv12", "board", "PL10 socket"],
];
const BY = new Map(SOCKET_KINDS.map(k => [k[0], k]));
export const isSocketKind = (k: string): k is SocketKind => k in SOCKET_TABLES;
export const socketFamily = (k: SocketKind) => BY.get(k)![2];
/** Sockets put in from under the panel, their face going up through its hole. */
export const SOCKETS_BELOW: string[] = SOCKET_KINDS.filter(k => ["below", "gu50", "saddle", "insert", "clamp", "oval"].includes(k[2])).map(k => k[0]);

const cyl = (name: string, z: E, l: E, c: E, extra: Partial<Step> = {}): Step => ({ name, z, l, c, ...extra });

/** Where a tube sits: the height of the socket's face over its panel, out of the side the tube goes in. */
export function socketFace(kind: SocketKind, x: Record<string, number>): number {
  const fam = socketFamily(kind);
  return fam === "plate" || fam === "disc" || fam === "shell" ? x.FlangeT : fam === "ring" ? x.RimH : fam === "round" ? 8 : fam === "square" ? x.PlateT : fam === "block" || fam === "board" ? x.BodyH : x.FaceH;
}
/** The contacts a socket takes a tube's pins with: places (as the tube sees them), the pins' Ø and the Ø left for its key. */
export const socketBase = (kind: SocketKind) => BASES[BY.get(kind)![1]];

export function socketSteps(kind: SocketKind, x: Record<string, number>): Step[] {
  // Seen from the tube the contacts go one way round; in a socket put in from below, whose tube side is down here, the other.
  const [, base, fam] = BY.get(kind)!, own = BASES[base], B = SOCKETS_BELOW.includes(kind) ? { ...own, at: own.at.map(([a, b]): [number, number] => [-a, b]) } : own, k = (name: string) => K(x, name), Z = n(0), half = (a: E) => mul(a, 0.5);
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
    case "saddle": {
      const F = k("FaceH"), G = k("BodyH");
      return [{ name: "Flange", z: Z, l: k("FlangeT"), oval: [k("FlangeL"), k("FlangeW"), k("FlangeR")] }, cyl("Collar", Z, k("CollarH"), k("CollarDia")), cyl("Body", neg(F), add(F, G), k("FaceDia")), pins("Lugs", sub(G, n(1)), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", neg(F), n(5), B.at, B.d, true),
        ...(B.mid ? [cyl("Centre", neg(F), add(F, G), n(B.mid), { neg: true })] : []), ...[half(k("HolePitch")), neg(half(k("HolePitch")))].map(p => cyl("Screw hole", Z, k("CollarH"), k("HoleDia"), { neg: true, at: [p, Z] }))];
    }
    case "disc": {
      const T = k("FlangeT"), G = k("BodyH");
      return [cyl("Flange", Z, T, k("FlangeDia")), cyl("Body", neg(G), add(G, T), k("BodyDia")), pins("Lugs", neg(add(G, k("LugL"))), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", sub(T, n(5)), n(5), B.at, B.d, true), cyl("Centre", neg(G), add(G, T), n(B.mid), { neg: true }),
        ...[half(k("HolePitch")), neg(half(k("HolePitch")))].map(p => cyl("Screw hole", Z, T, k("HoleDia"), { neg: true, at: [Z, p] }))];
    }
    case "insert": {
      const F = k("FaceH"), G = k("BodyH"), deep = sub(k("RimDia"), k("FaceDia"));
      return [cyl("Rim", Z, k("RimH"), k("RimDia")), ...[1, -1].flatMap((g): Step[] => [[mul(k("RimDia"), g / 2), Z, deep, k("NotchW")], [Z, mul(k("RimDia"), g / 2), k("NotchW"), deep]].map(([a, b, w, h]) => ({ name: "Notch", neg: true, z: Z, l: k("RimH"), r: [w, h], at: [a, b] }))),
        cyl("Face", neg(F), add(F, n(1)), k("FaceDia")), cyl("Body", Z, G, k("BodyDia")), pins("Lugs", sub(G, n(1)), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", neg(F), n(5), B.at, B.d, true), ...(B.mid ? [cyl("Centre", neg(F), add(F, G), n(B.mid), { neg: true })] : [])];
    }
    case "clamp": {
      const F = k("FaceH"), G = k("BodyH"), H = k("RimH"), T = n(0.8), W = k("RimW"), big = kind === "sk30", pitch = half(add(k("PitchMin"), k("PitchMax"))), end = half(k("ClampL"));
      // The rim's sides cut back: four round bays on the big one (the clamp goes either way round), two flats on the small one.
      const bay = (x.RimDia - x.RimW) / 2, c = 6.45, R = (c * c + bay * bay) / (2 * bay), off = n(x.RimW / 2 + R);
      const cut: Step[] = big ? [[off, Z], [neg(off), Z], [Z, off], [Z, neg(off)]].map(at => cyl("Bay", Z, H, n(2 * R), { neg: true, at: at as [E, E] }))
        : [1, -1].map((g): Step => ({ name: "Flat", neg: true, z: Z, l: H, r: [sub(k("RimDia"), W), k("RimDia")], at: [mul(k("RimDia"), g / 2), Z] }));
      // One strip for both ears, its corners cut off.
      const e = half(k("EarW")), q = mul(k("EarR"), 0.55), ears = ([[end, sub(e, q)], [sub(end, q), e], [neg(sub(end, q)), e], [neg(end), sub(e, q)], [neg(end), neg(sub(e, q))], [neg(sub(end, q)), neg(e)], [sub(end, q), neg(e)], [end, neg(sub(e, q))]] as [E, E][]);
      // A screw slot each: open to the end on the big one, closed on the small one.
      const slot = (g: 1 | -1): Step[] => {
        const a = half(k("PitchMin")), b = big ? end : half(k("PitchMax")), l = big ? sub(end, a) : sub(b, a);
        return [cyl("Screw slot", Z, T, k("SlotW"), { neg: true, at: [mul(a, g), Z] }), ...(big ? [] : [cyl("Screw slot", Z, T, k("SlotW"), { neg: true, at: [mul(b, g), Z] })]), { name: "Screw slot", neg: true, z: Z, l: T, r: [big ? mul(l, 2) : l, k("SlotW")], at: [mul(big ? end : half(pitch), g), Z] }];
      };
      return [cyl("Rim", Z, H, k("RimDia")), ...cut, cyl("Face", neg(F), add(F, n(0.5)), k("FaceDia")), cyl("Body", Z, G, k("BodyDia")), pins("Lugs", sub(G, n(1)), add(k("LugL"), n(1)), B.at, B.lug),
        { name: "Ears", z: Z, l: T, poly: ears, tone: "metal" }, ...[1, -1].map((g): Step => ({ name: "Step", z: Z, l: add(H, T), r: [n(1), k("EarW")], at: [mul(add(W, n(1)), g / 2), Z], tone: "metal" })),
        cyl("Clamp", H, T, k("ClampDia"), { tone: "metal" }), ...[1, -1].flatMap(g => slot(g as 1 | -1)),
        pins("Contacts", neg(F), n(5), B.at, B.d, true), ...(B.mid ? [cyl("Centre", neg(F), add(F, G), n(B.mid), { neg: true })] : [])];
    }
    case "oval": {
      // Its ears stand at the figure's top and foot, so that sockets go close together.
      const F = k("FaceH"), G = k("BodyH"), w = half(sub(k("FaceDia"), k("FaceW"))), at = mul(add(k("FaceDia"), k("FaceW")), 0.25);
      // One outline for both ears, their corners cut off, crossing over inside the body.
      const X = k("EarX"), W = half(k("EarW")), L = half(k("EarL")), c = half(W), q = mul(k("EarL"), 0.15);
      const one: [E, E][] = [[neg(add(X, W)), q], [neg(add(X, W)), sub(L, c)], [neg(add(X, c)), L], [sub(c, X), L], [sub(W, X), sub(L, c)], [sub(W, X), q]], ears = [...one, ...one.map(([a, b]): [E, E] => [neg(a), neg(b)])];
      return [cyl("Body", neg(F), add(F, G), k("FaceDia")), ...[at, neg(at)].map((p): Step => ({ name: "Flat side", neg: true, z: neg(F), l: add(F, G), r: [w, add(k("FaceDia"), n(2))], at: [p, Z] })), { name: "Ears", z: Z, l: k("EarT"), poly: ears },
        pins("Lugs", sub(G, n(1)), add(k("LugL"), n(1)), B.at, B.lug), pins("Contacts", neg(F), n(5), B.at, B.d, true), cyl("Centre", neg(F), add(F, G), n(B.mid), { neg: true }), ...[1, -1].map(g => cyl("Screw hole", Z, k("EarT"), k("HoleDia"), { neg: true, at: [mul(k("HoleX"), -g), mul(k("HolePitch"), g / 2)] }))];
    }
    case "block": {
      const H = k("BodyH"), deep = Math.min(5, x.BodyH - 0.6);
      return [{ name: "Body", z: Z, l: H, r: [k("BodyW"), k("BodyL")], bevel: mul(k("BodyW"), 0.1) }, pins("Lugs", neg(k("LugL")), add(k("LugL"), n(0.5)), B.at, B.lug), pins("Contacts", sub(H, n(deep)), n(deep), B.at, B.d, true), ...(B.mid ? [cyl("Centre", Z, H, n(B.mid), { neg: true })] : []),
        ...(x.HoleDia ? [1, -1].map(q => cyl("Screw hole", Z, H, k("HoleDia"), { neg: true, at: [mul(k("HoleX"), q / 2), mul(k("HoleY"), q / 2)] })) : [])];
    }
    case "board": {
      const H = k("BodyH");
      return [cyl("Rim", Z, k("RimH"), k("RimDia")), cyl("Body", Z, H, k("BodyDia")), pins("Lugs", neg(k("LugL")), add(k("LugL"), n(1)), ring(B.at.length, x.PinRing, -63, 360 / 34), B.lug), pins("Contacts", sub(H, n(6)), n(6), B.at, B.d, true), cyl("Centre", Z, H, n(B.mid), { neg: true })];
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
