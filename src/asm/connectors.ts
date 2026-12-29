// Toolbox round 6: panel connectors and Molex housings, one card per kind, sizes as in the makers' drawings (the table's
// source names the drawing). z = 0 is the face of the panel, the front is up; connectors put in from inside the case have
// their front down (-Z). Depths without a name in the tables are drawn, not tabled: they only give the part its look.
// Contacts whose number differs by size are one step per size, off in the others (`Step.off`). Pure.
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

type At = [number, number][];
type X = Record<string, number>;
const Z = n(0), half = (a: E) => mul(a, 0.5), IN = 25.4, inch = (v: number) => +(v * IN).toFixed(3);
const ring = (count: number, dia: number, a0 = 0, all = count): At => Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / all) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
/** `cols` × `rows` places on a grid about the middle. */
const grid = (cols: number, rows: number, px: number, py = px): At => Array.from({ length: cols * rows }, (_, i) => [+(((i % cols) - (cols - 1) / 2) * px).toFixed(4), +((Math.floor(i / cols) - (rows - 1) / 2) * py).toFixed(4)]);

// ---- D size (Neutrik): flange 26 × 31, two screws 19 × 24 apart ----
/** Flange and ring in front of the panel, the body, how far the terminals go behind it. */
const dsize = (src: string, D: number, HoleDia: number, FlangeT: number, RingDia: number, RingH: number, BodyDia: number, BodyD: number, TotalD: number, more: X = {}): PRow =>
  ({ d: D, D, src: `Neutrik ${src}`, x: { FlangeW: 26, FlangeH: 31, FlangeT, RingDia, RingH, BodyDia, BodyD, TotalD, HoleDia, HoleX: 19, HoleY: 24, ...more } });
const D_SIZE = {
  xlrm: { "NC3MD-LX": dsize("NC3MD-LX", 23.6, 3.1, 2, 23, 2.7, 22, 17, 20.3) },
  xlr5: { "NC5FD-LX": dsize("NC5FD-LX", 23.6, 3.1, 2, 23, 2.7, 20, 17, 23.4) },
  speakon: { NL4MP: dsize("ST-NL4MP", 24, 3.5, 4.5, 23.6, 2.5, 23.4, 21.2, 26.1) },
  powercon: { "NAC3MPA-1": dsize("ST-NAC3MPA-1", 23.8, 3.4, 4.5, 23.6, 2.5, 23, 18.9, 30.2) },
  true1: { NAC3MPX: dsize("ST-NAC3MPX", 23.8, 3.4, 4.5, 23.6, 2.5, 23, 17.5, 31.2) },
  rj45: { NE8FDP: dsize("ST-NE8FDP", 24, 3.2, 2, 23.6, 2.5, 23.4, 5, 34.55, { BlockW: 25.5, BlockH: 27.64, BlockD: 18.05, PlugW: 15.9, BelowAxis: 13.2 }) },
  usbd: { "NAUSB-W": dsize("NAUSB-W", 23.6, 3.1, 2, 23.6, 3, 22.5, 15, 35.55) },
  hdmi: { "NAHDMI-W": dsize("NAHDMI-W", 23.6, 3.1, 2, 23.6, 3, 22.5, 15, 35.65) },
  bncd: { NBB75DFIX: dsize("NBB75DFIX", 23.6, 3.4, 2, 23.5, 2.7, 22.5, 12, 29.3) },
  rcad: { NF2D: dsize("NF2D", 23.6, 3.1, 2, 23.5, 2.7, 22, 8.3, 23.6) },
  jackd: { NJ3FP6C: dsize("ST-NJ3FP6C", 24, 3.4, 2, 23.6, 6, 23.6, 14, 29, { Bore: 6.35 }) },
};

// ---- Mains, on two screws or snapped in ----
const MAINS = {
  c18: { "PX0690/28": { d: 3.4, src: "Bulgin PX0690", x: { FlangeW: 49.8, FlangeH: 22.5, FlangeT: 3.2, FrontW: 27.2, FrontH: 19.6, FrontT: 2, HolePitch: 40, HoleDia: 3.4, BodyW: 27.2, BodyH: 19.6, BodyD: 16.2, TermL: 25.7, CutW: 27.4, CutH: 19.8 } } },
  c20: { "PX0596/63": { d: 3.4, src: "Bulgin PX0596", x: { FlangeW: 53, FlangeH: 25.4, FlangeT: 3.2, FrontW: 32, FrontH: 24, FrontT: 2, HolePitch: 42, HoleDia: 3.4, BodyW: 32, BodyH: 24, BodyD: 18.2, TermL: 28.3, CutW: 32.3, CutH: 24.3 } } },
  inletsw: { DC11: { d: 3.2, src: "Schurter DC11", x: { FlangeW: 44, FlangeH: 34, FlangeT: 2, FrontW: 27.3, FrontH: 31.3, FrontT: 2.2, HolePitch: 36, HoleDia: 3.2, BodyW: 27, BodyH: 31.15, BodyD: 17.9, TermL: 32.3, CutW: 27.6, CutH: 31.6 } } },
  inletsf: { DD11: { d: 3.25, src: "Schurter DD11", x: { FlangeW: 65, FlangeH: 30.5, FlangeT: 2.5, FrontW: 46.7, FrontH: 27.7, FrontT: 2.5, HolePitch: 56, HoleDia: 3.25, BodyW: 46.6, BodyH: 27.1, BodyD: 22.9, TermL: 33.1, CutW: 47.1, CutH: 28.1 } } },
  c20s: { "PX0598/15/63": { d: 32.3, src: "Bulgin PX0598", x: { FlangeW: 35, FlangeH: 27, FlangeT: 3.2, BodyW: 32, BodyH: 24, BodyD: 20.2, TermL: 31.3, CutW: 32.3, CutH: 24.3 } } },
  // Terminals: solder, 6.3 mm tabs. PX0675 measures its depth from the back of the flange, like the others here.
  outletf: Object.fromEntries([["6600.3100", "Schurter 6600-3", 50, 28, 3, 3.5, 21, 24.1, 32.5, 24.8], ["6600.3300", "Schurter 6600-3", 50, 28, 3, 3.5, 21, 27.5, 32.5, 24.8], ["PX0675/28", "Bulgin PX0675", 49.6, 28.8, 2.6, 3.4, 23.8, 33.1, 32.26, 24.77], ["PX0675/63", "Bulgin PX0675", 49.6, 28.8, 2.6, 3.4, 23.8, 35.4, 32.26, 24.77]].map(([s, src, FlangeW, FlangeH, FlangeT, HoleDia, BodyD, TermL, CutW, CutH]) =>
    [s, { d: HoleDia, src, also: "IEC320", x: { FlangeW, FlangeH, FlangeT, HolePitch: 40, HoleDia, BodyW: 32.2, BodyH: 24.5, BodyD, TermL, CutW, CutH } } as PRow])),
  outlet: { "6600.4115": { d: 32.5, src: "Schurter 6600-4", x: { FlangeW: 35, FlangeH: 28, FlangeT: 3, BodyW: 32.2, BodyH: 24.5, BodyD: 21, TermL: 24.1, CutW: 32.5, CutH: 24.8 } } },
};

// Rewirable mains connectors for a cable. z = 0 is the face of the panel connector they are pushed into, the cable goes up.
// BodyL (without the cable's sleeve) and TotalL are the drawings'; how much of it goes in (NoseL) is drawn.
const CORDS = {
  cordc13: { "4782": { d: 1, src: "Schurter 4782", also: "IEC320", x: { BodyW: 28.7, BodyH: 21, BodyL: 62, TotalL: 87.5, NoseL: 18.3, NoseW: 22.9, NoseH: 15.6, SleeveDia: 12 } } },
  cordc14: { PX0686: { d: 1, src: "Bulgin PX0686", also: "IEC320", x: { BodyW: 29, BodyH: 22.6, BodyL: 51.2, TotalL: 78.6, NoseL: 14.5, SleeveDia: 11 } } },
};

// ---- Jacks, posts, DIN ----
const dc = (src: string, ThreadL: number, FlangeDia: number, FlangeT: number, BodyL: number, TotalL: number, PinDia: number): PRow => ({ d: 7.94, D: 7.94, src, x: { ThreadDia: 7.94, ThreadL, Bore: 5.7, PinDia, FlangeDia, FlangeT, BodyDia: 9.5, BodyL, TotalL } });
const DIN_AT: Record<string, At> = { "57GB3FX": ring(3, 7, 90, 4), "57GB5FX": ring(5, 7, 90, 8), "60GB4FX": ring(4, 7, 72, 5), "62GB7FX": ring(7, 7, 45, 8), "62GB8FX": [...ring(7, 7, 45, 8), [0, 0]] };
const SMALL = {
  jackth: { "111X": { d: inch(0.375), D: inch(0.375), src: "Switchcraft 110X", also: "112AX, 112BX, 113X, 114BX", x: { ThreadDia: inch(0.375), ThreadL: inch(0.276), Bore: 6.35, CollarDia: 12.7, CollarT: 1.3, BodyW: inch(0.62), BodyH: inch(0.62), BodyL: inch(0.831), TotalL: inch(1.104) } } },
  dcjack: { "722A": dc("Switchcraft 7_2A", 5.46, 11, 2.8, 8.24, 15.34, 2), "712A": dc("Switchcraft 7_2A", 5.46, 11, 2.8, 8.24, 15.34, 2.5), "732A": dc("Switchcraft 7_2A", 5.46, 11, 2.8, 8.24, 15.34, 1.3), "PJ-005A": dc("Same Sky PJ-005A", 5.7, 10.8, 2.5, 10, 15.5, 2) },
  banana: { "6095": { d: 6.35, D: 6.35, src: "Keystone 6095", x: { HexFlats: 9.52, HexH: 2.36, ThreadDia: 6.35, ThreadL: 10.31, Bore: 4.14 } } },
  bpost: { "3770": { d: 9.53, D: 9.53, src: "Pomona 3770", also: "3750, 3760", x: { CapDia: 11.18, CapH: 20.57, BaseH: 5, ShoulderDia: 9.4, ShoulderL: 0.89, StudDia: 4.17, StudL: 20.32, Bore: 4.22, PanelMax: 6.35, CutFlat: 8.89 } } },
  din: Object.fromEntries(Object.keys(DIN_AT).map((s): [string, PRow] => [s, { d: 15, D: 15, src: "Switchcraft 57GB_FX", also: `DIN ${DIN_AT[s].length}`, x: { FlangeL: 29, FlangeW: 19.05, FlangeR: 3.6, FlangeT: 1.5, HolePitch: 22.2, HoleDia: 3.2, FaceDia: 14, BodyDia: 15, BodyD: 10.8, TermL: 19.1 } }])),
};

// ---- Coaxial ----
const COAX = {
  bnc: { "31-10": { d: 9.7, D: 9.7, src: "Amphenol 31-10", x: { FlangeDia: 12.7, FlangeT: inch(0.046), BarrelDia: 9.6, BarrelL: inch(0.425), LugL: 11.1, ThreadDia: inch(0.375), ThreadL: inch(0.391), TotalD: 17.7, CutFlat: inch(0.348) } } },
  sma: { "132170": { d: 6.5, D: 6.5, src: "Amphenol 132170", x: { HexFlats: 9.5, HexH: 1.7, ThreadDia: 6.35, FrontL: 5.8, BehindL: 14.6, CutFlat: 6 } } },
  uhf: { "83-1R": { d: inch(0.656), D: inch(0.656), src: "Amphenol 83-1R", also: "SO-239", x: { Side: 25.4, FlangeT: 1.9, ThreadDia: inch(0.625), FrontL: inch(0.625), RearDia: inch(0.62), RearL: 3.1, TotalD: inch(0.437), HolePitch: inch(0.718), HoleDia: inch(0.125) } } },
  nconn: { "82-97-RFX": { d: 16.3, D: 16.3, src: "Amphenol 82-97-RFX", also: "UG-58A/U", x: { Side: 25.4, FlangeT: 2.4, ThreadDia: inch(0.625), FrontL: 16.7, RearDia: 11.7, RearL: 4.2, TotalD: 12, HolePitch: 18.24, HoleDia: 3.2 } } },
};

// ---- Round, D-sub, XT ----
// Bendix 10-168208 to -240 (MS3102 box receptacles), inches: size, thread, front of the shell to the flange's face and to its back, rear Ø, hole pitch, side, hole Ø, contacts behind.
const MS: [string, number, number, number, number, number, number, number, number][] = [["8S", .5, .562, .672, .375, .594, .875, .12, .422], ["10S", .625, .562, .672, .5, .719, 1, .12, .422], ["10SL", .625, .562, .672, .625, .719, 1, .12, .422], ["12S", .75, .562, .672, .625, .812, 1.094, .12, .422], ["12", .75, .75, .86, .625, .812, 1.094, .12, .672], ["14S", .875, .562, .672, .75, .906, 1.188, .12, .422], ["14", .875, .75, .86, .75, .906, 1.188, .12, .672],
  ["16S", 1, .562, .672, .875, .969, 1.281, .12, .422], ["16", 1, .75, .86, .875, .969, 1.281, .12, .672], ["18", 1.125, .75, .891, 1, 1.062, 1.375, .12, .641], ["20", 1.25, .75, .891, 1.125, 1.156, 1.5, .12, .641], ["22", 1.375, .75, .891, 1.25, 1.25, 1.625, .12, .641], ["24", 1.5, .812, .953, 1.375, 1.375, 1.75, .147, .578], ["28", 1.75, .812, .953, 1.625, 1.562, 2, .147, .578],
  ["32", 2, .875, 1.031, 1.875, 1.75, 2.25, .173, .5], ["36", 2.25, .875, 1.031, 2.062, 1.938, 2.5, .173, .5], ["40", 2.5, .875, 1.031, 2.312, 2.188, 2.75, .173, .5]];
const DSUB: [string, string, number, number, number, number, number, number, number, number[]][] = [["9", "DE-9", 30.81, 12.55, 24.99, 16.92, 8.36, 19.2, 10.72, [5, 4]], ["15", "DA-15", 39.2, 12.55, 33.3, 25.25, 8.36, 27.7, 10.72, [8, 7]], ["25", "DB-25", 53.04, 12.55, 47.04, 38.96, 8.36, 41.1, 10.72, [13, 12]], ["37", "DC-37", 69.4, 12.55, 63.5, 55.42, 8.36, 57.3, 10.72, [19, 18]], ["50", "DD-50", 67, 15.35, 61, 52.81, 11.36, 55.1, 13.42, [17, 16, 17]]];
const dsubAt = (rows: number[], cx: number): At => rows.flatMap((c, j) => Array.from({ length: c }, (_, i): [number, number] => [+(cx + (i - (c - 1) / 2) * 2.77).toFixed(4), +(((rows.length - 1) / 2 - j) * 2.84).toFixed(4)]));
const hr10 = (D: number, FlangeDia: number, FrontDia: number, ThreadDia: number, FrontL: number, total: number, KeyW: number, KeyR: number): PRow => ({ d: D, D, src: "Hirose HR10", x: { FlangeDia, FlangeT: 1, FrontDia, FrontL, ThreadDia, ThreadL: 5.7, TotalD: +(total - FrontL).toFixed(2), CutKeyW: KeyW, CutKeyR: KeyR } });
const ip = (FrontL: number): PRow => ({ d: 22.5, D: 22.5, src: "Bulgin 6000", x: { FlangeDia: 32, FlangeT: 4, FrontDia: 25, FrontL, ThreadDia: 22.3, NutDia: 30, NutH: 6, BehindL: 14, CutKeyW: 3.5, CutKeyR: 13.5 } });
const IP_ROWS = ["PXP6042/A", "PXP6042/B", "PXM6033TP"];
const HR_ROWS = ["HR10A-7R-6S", "HR10A-10R-12S", "HR10A-13R-20S"];
const ROUND = {
  ms3102: Object.fromEntries(MS.map(([s, B, Eh, F, H, J, Side, L, A]): [string, PRow] => [s, { d: inch(H), D: inch(H), src: "Bendix 10-168208, MS3102", also: `MS3102 ${s}`, x: { Side: inch(Side), FlangeT: inch(F - Eh), ThreadDia: inch(B), FrontL: inch(F), RearDia: inch(H), BehindL: inch(A), HolePitch: inch(J), HoleDia: inch(L) } }])),
  hr10: { [HR_ROWS[0]]: hr10(8.1, 11, 8.85, 8, 6.3, 14, 1.6, 5.1), [HR_ROWS[1]]: hr10(11.1, 14, 11.9, 11, 6.3, 16, 2.6, 6.6), [HR_ROWS[2]]: hr10(14.1, 18, 15.4, 14, 9.3, 19.2, 2.6, 8.6) },
  m12: { "1553462": { d: 15.3, D: 15.3, src: "Phoenix Contact 1553462", x: { HexFlats: 17, HexH: 2, ThreadDia: 15.2, ThreadL: 9.5, FrontDia: 13.4, FrontL: 16, TotalL: 8, CutFlat: 13.5 } } },
  ipdata: { [IP_ROWS[0]]: ip(26.6), [IP_ROWS[1]]: ip(26.6), [IP_ROWS[2]]: ip(23) },
  dsub: Object.fromEntries(DSUB.map(([s, also, A, H, B, C, Ch, F, Fh]): [string, PRow] => [s, { d: 3.05, src: "Amphenol L717SD", also, x: { FlangeW: A, FlangeH: H, FlangeT: 1, HolePitch: B, HoleDia: 3.05, FrontW: C, FrontH: Ch, FrontL: 6.1, BodyW: F, BodyH: Fh, BodyD: 4.1, TermL: 7.2 } }])),
  // The drawing does not write the distance of the holes: it is measured on it.
  xt60: { "XT60E-M": { d: 2.6, src: "Amass XT60E-M (hole distance measured on the drawing)", x: { FlangeW: 27.1, FlangeH: 8.4, MidW: 18, MidH: 12.1, FlangeT: 4, HolePitch: 20.5, HoleDia: 2.6, FrontW: 15.6, FrontH: 8.2, FrontL: 3.3, BodyL: 8.7, TotalL: 13.4, CutW: 15.8, CutH: 8.4 } } },
};

// ---- Molex ----
const size = (rows: number, cols: number) => `${rows}x${cols}`;
/** Contacts in a row, 1 to 12. */
const COLS = Array.from({ length: 12 }, (_, i) => i + 1);
const MFJR_C = [10.8, 15, 19.2, 23.4, 27.6, 31.8, 36, 40.2, 44.4, 48.6, 52.8, 57], MFJR_D = [5.8, 10, 14.2, 18.4, 22.6, 26.8, 31.1, 35.3, 39.5, 43.7, 47.9, 52.1];
const MF3 = [[3.86, 4.21, 7.9], [6.85, 7.21, 10.9], [9.85, 10.21, 13.89], [12.85, 13.21, 16.89], [15.85, 16.21, 19.89], [18.85, 19.21, 22.89], [21.85, 22.2, 25.88], [24.85, 25.2, 28.88], [27.85, 28.2, 31.88], [30.85, 31.22, 34.87], [33.85, 34.22, 37.87], [36.85, 37.22, 40.87]];
/** Housing, shoulder at the back of the panel, ears; the cut-out: body, slot for the ears, key. */
const plug = (src: string, BodyW: number, BodyH: number, FrontL: number, BackL: number, BackH: number, EarW: number, CutW: number, CutH: number, SlotW: number, SlotH: number, KeyW: number, KeyH: number): PRow =>
  ({ d: CutW, src: `Molex ${src}`, x: { BodyW, BodyH, FrontL, BackL, BackH, EarW, CutW, CutH, SlotW, SlotH, KeyW, KeyH } });
const MOLEX = {
  mfjr: Object.fromEntries(COLS.map((c, i): [string, PRow] => [`${size(2, c)} (5559)`, plug("SD-55590020", +(5.4 + 4.2 * i).toFixed(2), 9.6, 12, 11.9, 11.6, 5, MFJR_D[i], 10, MFJR_C[i], 5.6, 4, 11.6)])),
  mf3: Object.fromEntries(COLS.map((c, i): [string, PRow] => [`${size(2, c)} (43020-${String(2 * c).padStart(2, "0")}00)`, plug("SDA-43020", MF3[i][0], 6.85, 8.51, 8.38, 8.3, 3.56, MF3[i][1], 7.11, MF3[i][2], 4.06, 1.98, 8.71)])),
  mf3s: Object.fromEntries(COLS.slice(1).map((c, i): [string, PRow] => [`${size(1, c)} (43640)`, plug("SD-43640", MF3[i + 1][0], 3.86, 8.51, 8.38, 5.2, 2.6, MF3[i + 1][1], 4.21, MF3[i + 1][2], 3.05, 3.18, 5.51)])),
  mx093: Object.fromEntries(([[14.85, 20.32, 9.27, "19-09-2028"], [21.55, 25.91, 10.01, "19-09-2038"], [28.25, 32.26, 10.01, "19-09-2048"]] as const).map(([BodyW, CutW, CutH, no], i): [string, PRow] => [`${size(1, i + 2)} (${no})`,
    { d: CutW, src: "Molex 31910000-SD", x: { BodyW, BodyH: 8.18, FrontL: 15.65, BackL: 14.5, LipH: 13.26, LipL: 3, EarOut: 4.7, CutW, CutH } }])),
  mfjrr: Object.fromEntries(COLS.map((c, i): [string, PRow] => [`${size(2, c)} (5557)`, { d: 1, src: "Molex SD-5557-003", x: { BodyW: +(5.4 + 4.2 * i).toFixed(2), BodyH: 9.6, BodyL: 10.7, TotalL: 19.6, LatchW: 3.4, LatchH: 1 } }])),
  megafit: Object.fromEntries([8.35, 12.05, 17.75, 23.45, 29.15, 34.85].map((BodyW, i): [string, PRow] => [`${size(2, i + 1)} (171692)`, { d: 1, src: "Molex SD-171692", x: { BodyW, BodyH: 12.4, BodyL: 14, TotalL: 24.92, LatchW: 5, LatchH: 1.86 } }])),
};
const TABLES = { ...D_SIZE, ...MAINS, ...CORDS, ...SMALL, ...COAX, ...ROUND, ...MOLEX };
export type ConnectorKind = keyof typeof TABLES;
export const CONNECTOR_TABLES: Record<ConnectorKind, Record<string, PRow>> = TABLES;
const NYLON = "Nylon PA66-GF30", BRASS = "Brass CuZn39Pb3 (free cutting)", STEEL = "Steel S235JR";
/** Card title, short name, maker, material, the size it starts with. */
export const CONNECTOR_KINDS: [ConnectorKind, string, string, string, string, string?][] = [
  ["xlrm", "XLR plug, D size (IEC 61076-2-103)", "XLR plug", "Neutrik", NYLON], ["xlr5", "XLR socket, 5 contacts, D size", "XLR socket", "Neutrik", NYLON], ["speakon", "speakON socket, D size", "speakON socket", "Neutrik", NYLON],
  ["jackd", "Jack 6.35 mm, locking, D size", "Jack", "Neutrik", NYLON], ["jackth", "Jack 6.35 mm, 3/8 in bush", "Jack", "Switchcraft", NYLON], ["rcad", "Phono (RCA) socket, D size", "Phono (RCA) socket", "Neutrik", BRASS], ["din", "DIN socket, 3 to 8 contacts", "DIN socket", "Switchcraft", STEEL, "57GB5FX"],
  ["banana", "Banana socket, 4 mm", "Banana socket", "Keystone Electronics", BRASS], ["bpost", "Binding post, 4 mm", "Binding post", "Pomona", BRASS], ["dcjack", "DC power jack", "DC power jack", "Switchcraft", BRASS, "722A"],
  ["powercon", "powerCON mains inlet, D size", "powerCON inlet", "Neutrik", NYLON], ["true1", "powerCON TRUE1 mains inlet, D size", "powerCON TRUE1 inlet", "Neutrik", NYLON],
  ["inletsw", "Mains inlet C14 with switch", "Mains inlet", "Schurter", NYLON], ["inletsf", "Mains inlet C14 with switch and fuses", "Mains inlet", "Schurter", NYLON], ["c18", "Mains inlet C18, no earth", "Mains inlet", "Bulgin", NYLON], ["c20", "Mains inlet C20, 16 A", "Mains inlet", "Bulgin", NYLON], ["c20s", "Mains inlet C20, snap-in", "Mains inlet", "Bulgin", NYLON], ["outletf", "Mains outlet C13, two screws", "Mains outlet", "Schurter", NYLON], ["outlet", "Mains outlet C13, snap-in", "Mains outlet", "Schurter", NYLON], ["cordc13", "Mains cable socket C13", "Mains cable socket", "Schurter", NYLON], ["cordc14", "Mains cable plug C14", "Mains cable plug", "Bulgin", NYLON],
  ["bnc", "BNC socket", "BNC socket", "Amphenol", BRASS], ["bncd", "BNC coupler, D size", "BNC coupler", "Neutrik", NYLON], ["sma", "SMA coupler", "SMA coupler", "Amphenol", BRASS], ["nconn", "N socket, square flange", "N socket", "Amphenol", BRASS], ["uhf", "UHF socket SO-239", "UHF socket", "Amphenol", BRASS],
  ["rj45", "Ethernet RJ45 socket, D size", "RJ45 socket", "Neutrik", NYLON], ["usbd", "USB coupler, D size", "USB coupler", "Neutrik", NYLON], ["hdmi", "HDMI coupler, D size", "HDMI coupler", "Neutrik", NYLON], ["ipdata", "USB or Ethernet coupler, sealed", "Sealed coupler", "Bulgin", NYLON],
  ["dsub", "D-sub socket, 9 to 50 contacts", "D-sub socket", "Amphenol", STEEL], ["ms3102", "Round connector MS3102 (MIL-DTL-5015)", "MS3102", "Amphenol", "Aluminium 6061", "18"], ["m12", "M12 socket, 4 contacts (IEC 61076-2-101)", "M12 socket", "Phoenix Contact", BRASS], ["hr10", "Round push-pull connector HR10", "HR10", "Hirose", BRASS], ["xt60", "XT60 power plug for a panel", "XT60 plug", "Amass", NYLON],
  ["mfjr", "Molex Mini-Fit Jr. panel plug", "Mini-Fit Jr. plug", "Molex", NYLON, "2x2 (5559)"], ["mfjrr", "Molex Mini-Fit Jr. cable socket", "Mini-Fit Jr. socket", "Molex", NYLON, "2x2 (5557)"], ["mf3", "Molex Micro-Fit 3.0 panel plug, two rows", "Micro-Fit plug", "Molex", NYLON, "2x3 (43020-0600)"], ["mf3s", "Molex Micro-Fit 3.0 panel plug, one row", "Micro-Fit plug", "Molex", NYLON, "1x4 (43640)"], ["mx093", "Molex .093 in panel plug", "Molex .093 plug", "Molex", NYLON, "1x3 (19-09-2038)"], ["megafit", "Molex Mega-Fit cable socket", "Mega-Fit socket", "Molex", NYLON, "2x2 (171692)"],
];
export const isConnectorKind = (k: string): k is ConnectorKind => k in TABLES;
/** Connectors on the end of a cable. */
export const CONNECTORS_CABLE: string[] = ["mfjrr", "megafit", "cordc13", "cordc14"];
export const isDSize = (k: string) => k in D_SIZE;
/** Connectors whose body is inside the case, their front going out through the panel. */
export const CONNECTORS_INSIDE: string[] = ["jackth", "dcjack", "nconn", "m12", "xt60", "mfjr", "mf3", "mf3s", "mx093"];
/** Connectors placed by one of their screw holes (their cut-out is no circle). */
export const ON_SCREW_HOLE: string[] = ["inlet", "c18", "c20", "inletsw", "inletsf", "outletf", "dsub", "xt60"];

const box = (name: string, z: E, l: E, w: E, h: E, at?: [E, E], extra: Partial<Step> = {}): Step => ({ name, z, l, r: [w, h], ...(at ? { at } : {}), ...extra });
const cyl = (name: string, z: E, l: E, c: E, extra: Partial<Step> = {}): Step => ({ name, z, l, c, ...extra });
const pins = (name: string, z: E, l: E, at: At, d: number | E, extra: Partial<Step> = {}): Step => ({ name, z, l, pins: { at, d }, ...extra });
const CUT = { neg: true } as const;
const thread = (name: string, p: number) => ({ thread: { size: name, p } });
/** How many contacts a Molex housing of this width has in a row. */
const across = (w: number, first: number, pitch: number) => Math.round((w - first) / pitch) + 1;

export function connectorSteps(kind: ConnectorKind, x: X): Step[] {
  // Sizes of one kind may differ in their contacts only: the row is known by its own record of sizes.
  const k = (name: string) => K(x, name), row = Object.entries(CONNECTOR_TABLES[kind]).find(([, r]) => r.x === x)?.[0];
  if (isDSize(kind)) return dSteps(kind, k);
  if (kind in CORDS) return cordSteps(kind, k);
  if (kind in MAINS) return mainsSteps(kind, x, k);
  const square = (T: E): Step[] => { const p = half(k("HolePitch")); return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([i, j]) => cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: [mul(p, i), mul(p, j)] })); };
  switch (kind) {
    case "jackth": {
      const L = k("BodyL"), R = k("TotalL");
      return [cyl("Collar", Z, add(k("CollarT"), n(1)), k("CollarDia")), box("Body", k("CollarT"), sub(L, k("CollarT")), k("BodyW"), k("BodyH"), undefined, { bevel: n(1.5) }), cyl("Bush", neg(k("ThreadL")), k("ThreadL"), k("ThreadDia"), thread("3/8-32 UNEF", IN / 32)), cyl("Bore", neg(k("ThreadL")), add(k("ThreadL"), sub(L, n(3))), k("Bore"), CUT),
        ...([[0, 6.4, 5, 1], [0, -6.4, 5, 1], [6.4, 0, 1, 5]] as const).map(([a, b, w, h]) => box("Terminal", sub(L, n(1)), add(sub(R, L), n(1)), n(w), n(h), [n(a), n(b)]))];
    }
    case "dcjack": {
      const L = k("BodyL"), R = k("TotalL"), T = k("ThreadL");
      return [cyl("Flange", Z, k("FlangeT"), k("FlangeDia")), cyl("Body", Z, L, k("BodyDia")), cyl("Bush", neg(T), T, k("ThreadDia"), thread("5/16-32 UNEF", IN / 32)), cyl("Bore", neg(T), add(T, n(5)), k("Bore"), CUT), cyl("Pin", sub(n(1), T), add(T, n(5)), k("PinDia")),
        box("Terminal", sub(L, n(1)), add(sub(R, L), n(1)), n(3), n(0.8)), box("Terminal", sub(L, n(1)), add(sub(R, L), n(1)), n(3), n(0.8), [Z, n(4)])];
    }
    case "banana": return [{ name: "Head", z: Z, l: k("HexH"), h: k("HexFlats") }, cyl("Bush", neg(k("ThreadL")), k("ThreadL"), k("ThreadDia"), thread("1/4-32 UNEF", IN / 32)), cyl("Bore", neg(k("ThreadL")), add(k("ThreadL"), k("HexH")), k("Bore"), CUT)];
    case "bpost": {
      const P = k("PanelMax"), B = k("BaseH"), H = k("CapH");
      return [cyl("Base", Z, sub(B, n(0.6)), sub(k("CapDia"), n(0.2))), cyl("Cap", B, sub(H, B), k("CapDia"), { round: n(0.8) }), cyl("Shoulder", neg(k("ShoulderL")), k("ShoulderL"), k("ShoulderDia")), cyl("Stud", neg(k("StudL")), add(k("StudL"), add(B, n(1))), k("StudDia"), thread("8-32 UNC", IN / 32)), cyl("Bore", add(B, n(2)), sub(H, add(B, n(2))), k("Bore"), CUT),
        cyl("Insulator", neg(add(P, n(5))), n(5), sub(k("CapDia"), n(0.2))), { name: "Nut", z: neg(add(P, n(8.6))), l: n(3), h: n(6.35) }];
    }
    case "din": {
      const T = k("FlangeT"), B = k("BodyD"), R = k("TermL"), own = Object.entries(DIN_AT).map(([s, at]) => ({ at, off: row !== s }));
      return [{ name: "Flange", z: Z, l: T, oval: [k("FlangeL"), k("FlangeW"), k("FlangeR")] }, cyl("Body", neg(B), B, k("BodyDia")), cyl("Recess", sub(T, n(8)), n(8), sub(k("FaceDia"), n(0.4)), CUT), box("Key", sub(T, n(8.5)), n(8), n(2), n(3), [n(6), Z]), cyl("Insert", neg(add(B, n(1.6))), n(2), n(13)),
        ...own.map(o => pins("Contacts", sub(T, n(11.5)), n(4), o.at, 1.5, { ...CUT, off: o.off })), ...own.map(o => pins("Terminals", neg(R), sub(R, add(B, n(1))), o.at.map(([a, b]): [number, number] => [+(a * 1.3).toFixed(3), +(b * 1.3).toFixed(3)]), 1.4, { off: o.off })),
        ...[1, -1].map(i => cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: [mul(k("HolePitch"), i / 2), Z] }))];
    }
    case "bnc": {
      const T = k("FlangeT"), top = add(T, k("BarrelL")), L = k("ThreadL"), D = k("TotalD");
      return [cyl("Flange", Z, T, k("FlangeDia")), cyl("Barrel", Z, top, k("BarrelDia")), box("Lugs", sub(top, n(5.2)), n(2), n(2), k("LugL")), cyl("Bush", neg(L), L, k("ThreadDia"), thread("3/8-24 UNF", IN / 24)), cyl("Bore", sub(top, n(8.4)), n(8.4), n(8.1), CUT), cyl("Insulator", sub(top, n(9)), n(6), n(4.6)), cyl("Contact", sub(top, n(7)), n(4), n(1.4), CUT), cyl("Terminal", neg(D), sub(D, L), n(2.1))];
    }
    case "sma": {
      const top = add(k("HexH"), k("FrontL")), B = k("BehindL"), th = thread("1/4-36 UNS", IN / 36);
      return [{ name: "Hexagon", z: Z, l: k("HexH"), h: k("HexFlats") }, cyl("Front", k("HexH"), k("FrontL"), k("ThreadDia"), th), cyl("Bush", neg(B), B, k("ThreadDia"), th), cyl("Bore", sub(top, n(2)), n(2), n(4.6), CUT), cyl("Bore", neg(B), n(2), n(4.6), CUT), cyl("Contact", neg(B), add(B, top), n(1.3), CUT)];
    }
    case "uhf": {
      const T = k("FlangeT"), F = k("FrontL"), R = k("RearL"), D = k("TotalD");
      return [box("Flange", Z, T, k("Side"), k("Side"), undefined, { bevel: n(2.5) }), cyl("Front", Z, F, k("ThreadDia"), thread("5/8-24 UNEF", IN / 24)), cyl("Rear", neg(R), R, k("RearDia")), cyl("Recess", sub(F, n(10)), n(10), n(12), CUT), cyl("Insulator", sub(F, n(11)), n(10.4), n(6.4)), cyl("Contact", sub(F, n(12)), n(12), n(4), CUT), cyl("Boss", neg(add(R, n(1.4))), n(1.4), n(9.5)), cyl("Terminal", neg(D), sub(D, R), n(4)), cyl("Cup", neg(D), n(4), n(2.77), CUT), ...square(T)];
    }
    case "nconn": {
      const T = k("FlangeT"), F = k("FrontL"), R = k("RearL"), D = k("TotalD");
      return [box("Flange", Z, T, k("Side"), k("Side"), undefined, { bevel: n(2) }), cyl("Front", neg(F), F, k("ThreadDia"), thread("5/8-24 UNEF", IN / 24)), cyl("Rear", Z, R, k("RearDia")), cyl("Recess", neg(F), n(9), n(12.5), CUT), cyl("Sleeve", sub(n(0.5), F), n(9), n(8)), cyl("Bore", neg(F), n(7), n(6.6), CUT), cyl("Contact", sub(n(2), F), n(6), n(3)), cyl("Insulator", R, n(2.3), n(7.9)), cyl("Terminal", add(R, n(1)), sub(D, add(R, n(1))), n(3)), ...square(T)];
    }
    case "ms3102": {
      const T = k("FlangeT"), F = k("FrontL"), R = k("BehindL"), i = sub(k("ThreadDia"), n(4.5)), q = mul(i, 0.24);
      return [box("Flange", Z, T, k("Side"), k("Side"), undefined, { bevel: n(2) }), cyl("Shell", Z, F, k("ThreadDia"), { round: n(0.8) }), cyl("Rear", sub(n(2), R), sub(R, n(2)), k("RearDia")), cyl("Recess", sub(F, n(11)), n(11), i, CUT), box("Key way", sub(F, n(11)), n(11), n(1.6), n(1.4), [Z, half(i)], CUT),
        ...[90, 210, 330].map(a => cyl("Contact", neg(R), add(R, sub(F, n(3))), n(1.6), { at: [mul(q, +Math.cos((a * Math.PI) / 180).toFixed(4)), mul(q, +Math.sin((a * Math.PI) / 180).toFixed(4))] })), ...square(T)];
    }
    case "hr10": {
      const F = k("FrontL"), L = k("ThreadL"), D = k("TotalD"), AT = [ring(6, 4), [...ring(9, 7), ...ring(3, 3)], [...ring(13, 10.4), ...ring(7, 5.4)]];
      return [cyl("Flange", Z, k("FlangeT"), k("FlangeDia")), cyl("Shell", Z, F, k("FrontDia")), cyl("Recess", sub(F, n(4)), n(4), sub(k("FrontDia"), n(1.2)), CUT), cyl("Insert", Z, sub(F, n(0.8)), sub(k("FrontDia"), n(2.6))), ...AT.map((at, i) => pins("Contacts", sub(F, n(4.8)), n(4), at, 0.8, { ...CUT, off: row !== HR_ROWS[i] })), cyl("Bush", neg(L), L, k("ThreadDia")), ...AT.map((at, i) => pins("Terminals", neg(D), sub(D, sub(L, n(0.5))), at, 1.1, { off: row !== HR_ROWS[i] }))];
    }
    case "m12": {
      const F = k("FrontL"), H = k("HexH"), S = sub(F, n(1.3));
      return [{ name: "Hexagon", z: Z, l: H, h: k("HexFlats") }, cyl("Bush", neg(k("ThreadL")), k("ThreadL"), k("ThreadDia"), thread("PG9", IN / 18)), cyl("Front", neg(S), S, k("FrontDia")), cyl("Recess", neg(S), n(7), n(11), CUT), cyl("Insert", neg(F), F, n(8.2)), pins("Contacts", neg(F), n(6), ring(4, 5, 45), 1.2, CUT), pins("Terminals", H, sub(k("TotalL"), H), ring(4, 5, 45), 1.6)];
    }
    case "ipdata": {
      const T = k("FlangeT"), F = k("FrontL"), R = k("BehindL"), opening = [[13.2, 5.8], [8.6, 7.8], [12, 9]];
      return [cyl("Flange", Z, T, k("FlangeDia"), { round: n(1) }), cyl("Shell", Z, F, k("FrontDia")), cyl("Bush", neg(R), R, k("ThreadDia")), cyl("Nut", neg(R), k("NutH"), k("NutDia")), cyl("Recess", sub(F, n(16)), n(16), sub(k("FrontDia"), n(3)), CUT), box("Socket", sub(F, n(17)), n(14), n(16), n(12)), ...IP_ROWS.map((r, i) => box("Opening", sub(F, n(12)), n(9), n(opening[i][0]), n(opening[i][1]), undefined, { ...CUT, off: r !== row })),
        cyl("Rear recess", neg(R), n(9), n(18), CUT), box("Rear socket", neg(R), n(10), n(14), n(8)), box("Rear opening", neg(R), n(8), n(11), n(5.5), undefined, CUT)];
    }
    case "dsub": {
      const T = k("FlangeT"), at: [E, E] = [half(k("HolePitch")), Z], F = k("FrontL"), B = k("BodyD"), R = k("TermL"), sets = DSUB.map(d => ({ at: dsubAt(d[9], d[4] / 2), off: d[0] !== row }));
      return [box("Flange", Z, T, k("FlangeW"), k("FlangeH"), at, { bevel: n(1.5) }), box("Shell", Z, F, k("FrontW"), k("FrontH"), at, { bevel: n(1.6) }), box("Body", neg(B), B, k("BodyW"), k("BodyH"), at, { bevel: n(1.6) }), ...sets.map(s => pins("Contacts", sub(F, n(5)), n(5), s.at, 1.1, { ...CUT, off: s.off })), ...sets.map(s => pins("Solder cups", neg(R), sub(R, B), s.at, 2, { off: s.off })),
        cyl("Screw hole", Z, T, k("HoleDia"), CUT), cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: [k("HolePitch"), Z] })];
    }
    case "xt60": {
      const C = half(k("HolePitch")), at: [E, E] = [C, Z], T = k("FlangeT"), F = k("FrontL");
      return [box("Flange", Z, T, k("FlangeW"), k("FlangeH"), at, { bevel: n(1.5) }), box("Middle", Z, T, k("MidW"), k("MidH"), at, { bevel: n(1.5) }), box("Front", neg(F), F, k("FrontW"), k("FrontH"), at, { bevel: n(1.5) }), box("Body", T, sub(k("BodyL"), T), sub(k("FrontW"), n(0.4)), k("FrontH"), at), box("Recess", neg(F), add(F, n(6)), sub(k("FrontW"), n(2.4)), sub(k("FrontH"), n(2.4)), at, CUT),
        ...[-3.6, 3.6].map(d => cyl("Contact", sub(n(1), F), add(k("TotalL"), sub(F, n(1))), n(3.5), { at: [add(C, n(d)), Z] })), cyl("Screw hole", Z, T, k("HoleDia"), CUT), cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: [k("HolePitch"), Z] })];
    }
    case "mfjr": case "mf3": case "mf3s": {
      // From inside: the shoulder stops at the back of the panel, the ears' barbs hold in front of it.
      const F = k("FrontL"), B = k("BackL"), W = k("BodyW"), mini = kind === "mfjr", pitch = mini ? 4.2 : 3, rows = kind === "mf3s" ? 1 : 2;
      const has = across(x.BodyW, mini ? 5.4 : 3.86, pitch), ears = sub(k("SlotW"), n(0.4)), [low, up, barb] = mini ? [8, 1, 5] : [5.7, 1, 4.4];
      return [box("Housing", neg(F), add(F, B), W, k("BodyH")), box("Shoulder", Z, B, add(W, n(0.6)), k("BackH")), box("Ears", n(-low), n(low + up), ears, k("EarW")), box("Barbs", n(-barb), n(1.8), add(ears, n(2)), k("EarW")), box("Latch ramp", neg(sub(F, n(1.2))), n(2), n(mini ? 3 : 1.4), n(1.6), [Z, half(k("BodyH"))]),
        ...COLS.slice(rows === 1 ? 1 : 0).map(c => pins("Cavities", neg(F), add(F, B), grid(c, rows, pitch), mini ? 3.5 : 2.4, { ...CUT, off: c !== has }))];
    }
    case "mx093": {
      const F = k("FrontL"), B = k("BackL"), W = k("BodyW"), H = sub(k("BodyH"), n(0.4)), has = across(x.BodyW, 8.15, 6.7);
      return [box("Housing", neg(F), add(F, B), W, k("BodyH")), box("Lips", sub(B, k("LipL")), k("LipL"), sub(W, n(2.5)), k("LipH"), [Z, n(-0.51)]), box("Ears", n(-4.6), n(6.6), sub(k("CutW"), n(0.3)), H), box("Hooks", Z, n(2), add(W, mul(k("EarOut"), 2)), H), box("Latch ramp", neg(F), n(3), n(4.5), n(2.6), [Z, half(k("BodyH"))]),
        ...[2, 3, 4].map(c => pins("Cavities", neg(F), n(16), grid(c, 1, 6.7), 6, { ...CUT, off: c !== has })), ...[2, 3, 4].map(c => pins("Wire holes", sub(B, n(16)), n(16), grid(c, 1, 6.7), 3.6, { ...CUT, off: c !== has }))];
    }
    default: {
      // Cable sockets: a sleeve per contact in front (down), the housing and its latch behind.
      const mega = kind === "megafit", pitch = mega ? 5.7 : 4.2, has = across(x.BodyW, mega ? 6.35 : 5.4, pitch), L = k("BodyL"), S = sub(k("TotalL"), L), H = k("BodyH"), sets = COLS.slice(0, mega ? 6 : 12);
      return [box("Housing", Z, L, k("BodyW"), H), box("Latch", sub(n(2), S), sub(add(S, L), n(3)), k("LatchW"), k("LatchH"), [Z, half(add(H, k("LatchH")))]), ...sets.map(c => pins("Sleeves", neg(S), add(S, n(1)), grid(c, 2, pitch), mega ? 5 : 3.8, { off: c !== has })), ...sets.map(c => pins("Cavities", neg(S), add(S, L), grid(c, 2, pitch), mega ? 3.4 : 2.6, { ...CUT, off: c !== has }))];
    }
  }
}

/** D size: flange, ring and body, then what each connector shows in its opening and behind. */
function dSteps(kind: ConnectorKind, k: (name: string) => E): Step[] {
  const T = k("FlangeT"), top = add(T, k("RingH")), hx = half(k("HoleX")), hy = half(k("HoleY")), B = k("BodyD"), R = k("TotalD");
  const at: [E, E][] = [[neg(hx), hy], [hx, neg(hy)]], screws = at.map(a => cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: a }));
  const shell = [box("Flange", Z, T, k("FlangeW"), k("FlangeH"), undefined, { bevel: n(2) }), cyl("Ring", Z, top, k("RingDia")), cyl("Body", neg(B), B, k("BodyDia"))];
  const well = (dia: number, floor: number) => cyl("Recess", sub(n(floor), B), add(sub(B, n(floor)), top), n(dia), CUT);
  const tabs = (a: At, d: number) => pins("Terminals", neg(R), add(sub(R, B), n(1)), a, d);
  const xlr3: At = [[-4, 0], [4, 0], [0, -4]];
  switch (kind) {
    case "xlrm": return [...shell, well(18.8, 4), pins("Contacts", sub(n(3), B), n(12), xlr3, 2.4), tabs(xlr3, 2.6), ...screws];
    case "xlr5": return [...shell, well(18.8, 4), cyl("Insert", neg(B), add(B, T), n(15.7)), pins("Contacts", sub(T, n(10)), n(10), ring(5, 9.5, 162), 2, CUT), tabs(ring(5, 9.5, 162), 2.4), ...screws];
    case "speakon": return [...shell, well(20.5, 4), cyl("Insert", neg(B), add(B, T), n(13)), cyl("Bore", sub(T, n(12)), n(12), n(8), CUT), tabs(ring(4, 12), 3), ...screws];
    case "powercon": case "true1": { const one = kind === "true1"; return [...shell, well(19.5, 4), cyl("Insert", neg(B), add(B, T), n(one ? 11.5 : 13)), pins("Contacts", sub(T, n(10)), n(10), ring(3, one ? 6.4 : 7.4, 90), 2.8, CUT), cyl("Rear", neg(R), add(sub(R, B), n(1)), n(16)), box("Rear slot", neg(R), sub(R, B), n(3), n(12), undefined, CUT), ...screws]; }
    case "rcad": return [...shell, well(19, 1.6), cyl("Barrel", neg(B), add(B, top), n(8.4)), cyl("Bore", sub(top, n(9)), n(9), n(3.2), CUT), { name: "Nut", z: neg(add(B, n(5))), l: n(5.5), h: n(11) }, cyl("Terminal", neg(R), sub(R, B), n(3)), ...screws];
    case "jackd": return [...shell, cyl("Rear", neg(R), add(sub(R, B), n(1)), n(17)), cyl("Rear bore", neg(R), n(3), n(13), CUT), cyl("Bore", sub(n(1), R), add(sub(R, n(1)), top), k("Bore"), CUT), box("Latch", T, k("RingH"), n(8), n(4), [Z, n(13)]), ...screws];
    case "bncd": return [...shell, well(19, 3), cyl("Front socket", neg(B), add(B, top), n(9.6)), cyl("Rear socket", neg(R), sub(R, B), n(9.6)), box("Lugs", sub(top, n(5)), n(2), n(2), n(11.1)), box("Lugs", sub(n(3), R), n(2), n(2), n(11.1)), cyl("Bore", sub(top, n(8.4)), n(8.4), n(8), CUT), cyl("Bore", neg(R), n(8.4), n(8), CUT), cyl("Insulator", sub(top, n(9)), n(6), n(4.6)), cyl("Insulator", sub(n(3), R), n(6), n(4.6)), ...screws];
    case "usbd": case "hdmi": {
      const h = kind === "hdmi", [w, d] = h ? [15.2, 5.7] : [13.2, 5.8], [rw, rh] = h ? [20, 13] : [16, 15];
      return [...shell, well(19.5, 11), box("Front socket", sub(top, n(9)), n(8), n(w + 2), n(d + 2)), box("Opening", sub(top, n(13)), n(13), n(w), n(d), undefined, CUT), box("Tongue", sub(top, n(13.5)), n(10), n(w - 3), n(1.6)), cyl("Plate", neg(add(B, n(8))), n(1.5), n(22)), box("Rear socket", neg(R), add(sub(R, B), n(1)), n(rw), n(rh)), pins("Screws", neg(add(B, n(11))), n(12), [[0, 8.8], [0, -8.8]], 3), box("Rear opening", neg(R), n(8), n(rw - 4), n(h ? 5.7 : 10), undefined, CUT), ...screws];
    }
    default: {
      // RJ45: a round neck through the panel, the block and the plug's housing behind it, both down to `BelowAxis`.
      const low = k("BelowAxis"), D = k("BlockD"), mid = sub(half(k("BlockH")), low), plug = sub(half(k("PlugW")), low);
      return [...shell, box("Block", neg(D), add(sub(D, B), n(1)), k("BlockW"), k("BlockH"), [Z, mid]), box("Rear socket", neg(R), add(sub(R, D), n(1)), k("PlugW"), k("PlugW"), [Z, plug]), box("Rear opening", neg(R), n(12), n(12), n(9), [Z, plug], CUT),
        cyl("Recess", sub(top, n(5)), n(5), n(19.5), CUT), box("Opening", sub(top, n(17)), n(17), n(12), n(8.5), undefined, CUT), box("Key way", sub(top, n(17)), n(17), n(6), n(12), undefined, CUT), box("Latch", T, k("RingH"), n(9), n(4.5), [Z, n(13)]), ...screws];
    }
  }
}

/** Mains inlets and outlets: the first screw hole on the axis, or the middle when they snap in. */
/** Where the contacts of a C13 / C14 pair are, seen from the front of the panel. */
const C13 = [[-7, -2], [7, -2], [0, 2]];
function cordSteps(kind: ConnectorKind, k: (name: string) => E): Step[] {
  const N = k("NoseL"), B = sub(k("BodyL"), N), R = sub(k("TotalL"), N), W = k("BodyW"), H = k("BodyH"), D = k("SleeveDia"), sleeve = cyl("Cable sleeve", sub(B, n(1)), add(sub(R, B), n(1)), D), cable = cyl("Cable hole", sub(R, n(18)), n(18), sub(D, n(3)), CUT);
  const screw = box("Screw recess", n(18), n(5), n(5), n(1), [Z, half(H)], CUT);
  if (kind === "cordc13") return [box("Nose", neg(N), add(N, n(1)), k("NoseW"), k("NoseH"), undefined, { bevel: n(3) }), box("Body", Z, B, W, H, undefined, { bevel: n(3) }), sleeve, cable, screw, ...C13.map(([a, b]) => box("Slot", neg(N), n(15), n(2.6), n(4.8), [n(a), n(b)], CUT))];
  // C14: the shell goes round the insert of the outlet, the blades end a little inside it.
  return [box("Body", neg(N), add(N, B), W, H, undefined, { bevel: n(4) }), box("Recess", neg(N), add(N, n(1.5)), n(24), n(16.5), undefined, { ...CUT, bevel: n(3.5) }), ...C13.map(([a, b]) => box("Blade", neg(sub(N, n(2))), add(N, n(0.5)), n(2), n(4), [n(a), n(b)])), sleeve, cable, screw];
}
function mainsSteps(kind: ConnectorKind, x: X, k: (name: string) => E): Step[] {
  const C = x.HolePitch ? half(k("HolePitch")) : Z, at: [E, E] = [C, Z], T = k("FlangeT"), top = x.FrontT ? add(T, k("FrontT")) : T, B = k("BodyD"), R = k("TermL");
  const P = (dx: number, dy: number): [E, E] => [add(C, n(dx)), n(dy)];
  const term = (dx: number, dy: number, w = 2, h = 6.3): Step => box("Terminal", neg(R), add(R, n(1)), n(w), n(h), P(dx, dy));
  const pocket = (w: number, h: number, dx = 0, dy = 0, deep = 14) => box("Recess", sub(top, n(deep)), n(deep), n(w), n(h), P(dx, dy), { ...CUT, bevel: n(4) });
  const out: Step[] = [box("Flange", Z, T, k("FlangeW"), k("FlangeH"), at, { bevel: n(kind === "outletf" ? 10.5 : x.HolePitch ? +Math.min(9, x.FlangeH * 0.28).toFixed(1) : 1.5) })];
  if (x.FrontT) out.push(box("Front", T, k("FrontT"), k("FrontW"), k("FrontH"), at));
  out.push(box("Body", neg(B), B, k("BodyW"), k("BodyH"), at, kind === "outletf" ? { bevel: n(1.5) } : {}));
  if (kind === "c18") out.push(pocket(24, 16), term(-7, 0), term(7, 0));
  else if (kind === "c20" || kind === "c20s") out.push(pocket(29, 21), term(-8, -3.5, 8, 2), term(8, -3.5, 8, 2), term(0, 4.5, 8, 2));
  else if (kind === "inletsw") out.push(pocket(24, 16.5, 0, -6), term(-7, -6), term(7, -6), term(0, -9.5), box("Switch opening", sub(top, n(5)), n(5), n(23), n(11), P(0, 9.2), CUT), box("Switch", sub(top, n(6)), n(6), n(21), n(9.5), P(0, 9.2)));
  else if (kind === "inletsf") out.push(pocket(17, 24, 13, 0), term(12, -7, 6.3, 2), term(12, 7, 6.3, 2), term(16, 0, 6.3, 2), box("Switch opening", sub(top, n(5)), n(5), n(13), n(24), P(-15.6, 0), CUT), box("Switch", sub(top, n(6)), n(6), n(11.5), n(22), P(-15.6, 0)), box("Fuse drawer", sub(top, n(0.6)), n(0.6), n(10), n(24), P(-2.5, 0), CUT));
  else {
    // C13 outlet: a groove round the insert, three slots.
    const contacts = C13;
    out.push(pocket(29.6, 23.2, 0, 0, 15), box("Insert", neg(B), add(B, sub(T, n(0.5))), n(22.4), n(15), at, { bevel: n(3) }), ...contacts.map(([a, b]) => box("Slot", sub(T, n(12)), n(12), n(2.6), n(4.8), P(a, b), CUT)), ...contacts.map(([a, b]) => box("Terminal", neg(R), sub(R, B), n(1), n(4), P(a, b))));
  }
  if (!x.HolePitch) out.push(box("Snaps", n(-6), n(4), n(10), add(k("BodyH"), n(1.6))));
  if (kind === "c20s") out.push(box("Recess", n(-7), n(6), n(12), n(20), undefined, CUT), term(0, 4.5, 8, 2));
  if (kind === "outlet") out.splice(out.length - 1, 1, box("Snaps", n(-6), n(4), n(10), n(1.6), [Z, half(k("BodyH"))]), box("Snaps", n(-6), n(4), n(10), n(1.6), [Z, neg(half(k("BodyH")))]));
  if (x.HolePitch) out.push(cyl("Screw hole", Z, T, k("HoleDia"), CUT), cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: [k("HolePitch"), Z] }));
  return out;
}

/** What a connector needs in the panel, as texts to translate. */
export function connectorNeeds(kind: ConnectorKind, r: PRow): [string, Record<string, number>][] {
  const x = r.x, mm = (v: number) => +v.toFixed(2), out: [string, Record<string, number>][] = [];
  if (isDSize(kind)) out.push(["Panel hole Ø{d} mm, two Ø{s} mm holes {x} x {y} mm apart.", { d: r.D!, s: x.HoleDia, x: x.HoleX, y: x.HoleY }]);
  else if (kind === "mfjr" || kind === "mf3" || kind === "mf3s") out.push(["Cut-out {w} x {h} mm, with a {a} x {b} mm slot across it for the ears and a {k} mm wide key up to {m} mm.", { w: x.CutW, h: x.CutH, a: x.SlotW, b: x.SlotH, k: x.KeyW, m: x.KeyH }]);
  else if (x.CutW) out.push(x.HolePitch ? ["Cut-out {w} x {h} mm, two Ø{d} mm holes {p} mm apart.", { w: x.CutW, h: x.CutH, d: x.HoleDia, p: x.HolePitch }] : ["Cut-out {w} x {h} mm. It snaps in: no screws.", { w: x.CutW, h: x.CutH }]);
  else if (kind === "dsub") out.push(["Two Ø{d} mm holes {p} mm apart, a cut-out for the {w} x {h} mm body between them.", { d: x.HoleDia, p: x.HolePitch, w: x.BodyW, h: x.BodyH }]);
  else if (CONNECTORS_CABLE.includes(kind)) out.push(["On a cable: no hole needed.", {}]);
  else if (x.Side) out.push(["Panel hole Ø{d} mm, four Ø{s} mm holes in a {p} mm square.", { d: mm(r.D!), s: mm(x.HoleDia), p: mm(x.HolePitch) }]);
  else if (kind === "din") out.push(["Panel hole from Ø{d} mm, two Ø{s} mm holes {p} mm apart.", { d: r.D!, s: x.HoleDia, p: x.HolePitch }]);
  else if (kind === "m12") out.push(["Panel hole Ø{d} mm with two flats {f} mm apart.", { d: r.D!, f: x.CutFlat }]);
  else if (x.CutFlat) out.push(["Panel hole Ø{d} mm with a flat, {f} mm across.", { d: r.D!, f: mm(x.CutFlat) }]);
  else if (x.CutKeyW) out.push(["Panel hole Ø{d} mm with a {w} mm key way out to {r} mm from its middle.", { d: r.D!, w: x.CutKeyW, r: x.CutKeyR }]);
  else out.push(["Panel hole from Ø{d} mm.", { d: mm(r.D!) }]);
  if (r.D && CONNECTORS_INSIDE.includes(kind)) out.push(["Click the hole from the outside: the body goes behind the panel.", {}]);
  return out;
}
