// Toolbox round 8: large electromechanics and what stands on a chassis: switches, selectors, an encoder, knobs, lamps, panel
// meters, can capacitors and their clamps, heatsinks, toroids, a reverb tank. Sizes are the makers' own (each row names its
// drawing); lengths written as numbers in the steps are drawn. z = 0 is the face of the panel or chassis, the front is up;
// parts put in from inside the case have their front down (-Z). Pure.
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

type X = Record<string, number>;
type At = [number, number][];
const Z = n(0), half = (a: E) => mul(a, 0.5), IN = 25.4, inch = (v: number) => +(v * IN).toFixed(2);
const ring = (count: number, dia: number, a0 = 0): At => Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / count) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
type Row = Record<string, PRow>;
/** Rows from tuples: the size, its sizes in the order of `names`, what differs. */
const rows = (names: string, list: [string, number[], Partial<PRow>?][], all: Partial<PRow>): Row => Object.fromEntries(list.map(([s, v, more]) => [s, { d: more?.D ?? all.D ?? 1, ...all, ...more, x: Object.fromEntries(names.split(" ").map((name, i) => [name, v[i]])) }]));

// ---- Switches ----
const ROCK = "FlangeW FlangeH FlangeT RockerL RockerW RockerH BodyW BodyH BodyD TermL CutW CutH", TOG = "BodyW BodyH BodyD TermL BushDia BushL LeverDia LeverL";
const SEL = "BodyDia BodyD TermL BushDia BushL ShaftDia ShaftL KeyDia KeyL KeyR", LORLIN: [string, string, string][] = [["1 x 12", "CK1029", "CK1024"], ["2 x 6", "CK1030", "CK1025"], ["3 x 4", "CK1031", "CK1026"], ["4 x 3", "CK1032", "CK1027"]];
const SWITCHES = {
  rocker: rows(ROCK, [
    ["RA11131121", [21, 15, 2, 16, 9.7, 6, 18.9, 12, 11.6, 18.5, 19.4, 13], { src: "E-Switch 38-RA11131121 (cut-out for a 1.25 to 2 mm panel)" }],
    ["C1500A", [30.2, 14, 2, 23, 8.4, 7.6, 26.4, 11.4, 16.2, 25.3, 27.2, 12.2], {}], ["C1500L", [32, 14, 2, 23, 8.4, 7.6, 26.4, 10.4, 16.2, 25.3, 30, 11], {}],
    ["C1550A", [30.2, 25, 2, 23, 17.5, 7.6, 26.4, 21.4, 16.2, 25.3, 27.2, 22.3], {}], ["C1550L", [32, 25, 2, 23, 17.5, 7.6, 26.4, 21.4, 16.2, 25.3, 30, 22.1], {}],
  ], { src: "Bulgin 1500 and 1550 series" }),
  rockr: rows("FlangeDia FlangeT RockerDia RockerH BodyDia BodyD TermL CutKeyW CutKeyR", [["R13112A", [23, 2, 17, 5.5, 19.8, 14.5, 22.6, 2.2, 11]]], { D: 20.2, src: "Bulgin R13" }),
  rockrn: rows("FlangeDia FlangeT RockerDia RockerH ThreadDia ThreadL BodyDia BodyD TermL NutDia CutKeyW CutKeyR", [["RR3130", [23, 4, 14.5, 6.6, 18, 9.5, 16, 15, 19.4, 25.4, 2.2, 9.9]]], { D: 18.2, src: "E-Switch RR 3130" }),
  toggle12: rows(`${TOG} CutToothW CutTooth`, [
    ["S1A", [30, 18, 18, 23.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "SPST" }], ["S2A", [30, 18, 18, 23.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "SPDT" }], ["S3A", [30, 18, 18, 23.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "SPDT, ON-OFF-ON" }],
    ["S21A", [31.2, 18.6, 20, 25.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "DPST" }], ["S6A", [31.2, 18.6, 20, 25.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "DPDT" }], ["S7A", [31.2, 18.6, 20, 25.7, 12, 10, 6, 17.5, 1.5, 11.5], { also: "DPDT, ON-OFF-ON" }],
  ], { D: 12.5, src: "NKK series S, p. A98" }),
  // The sheet gives the 15/32 in bush but no hole: Ø 0.5 in is what Carling's drawing gives for the same bush.
  togmil: rows(TOG, [["1TL1", [28.4, 15.7, 23.1, 29.5, inch(15 / 32), 11.9, 6.09, 17]], ["2TL1", [33.53, 22.6, 27.94, 34.29, inch(15 / 32), 11.9, 6.09, 17]]], { D: 12.7, src: "Honeywell TL 005430, MIL-DTL-3950 (hole from the same bush of Carling)" }),
  footsw: rows("BodyW BodyH BodyD TotalW BushDia BushL ButtonDia ButtonL", [["110-P", [22.6, 13.31, 13.76, 30.04, inch(15 / 32), 14.27, 10.31, 11.09]]], { D: 12.7, src: "Carling 110/316-P" }),
  pbv: rows("FlangeDia FlangeT ButtonDia ButtonH ThreadDia ThreadL RearDia RearD TermL CutFlat", [
    ["PV5S64012", [17.5, 5.1, 12.1, 7.2, 12, 7.6, 10.2, 9.2, 12.6, 10.8], { D: 12, src: "E-Switch 52-PV5S64012" }],
    ["PV6F240NN", [18, 1.5, 11.8, 1.5, 16, 12.5, 14.5, 16.5, 20, 16], { D: 16 }], ["PV8F2Y0SS", [28, 2, 19.8, 2, 24.9, 19.3, 17, 28, 38.4, 25], { D: 25, src: "E-Switch 52-PV8F2Y0SS" }],
  ], { src: "E-Switch PV6 series" }),
  pb22: rows("HeadDia HeadH ButtonDia NeckDia BodyW BodyH BehindL PanelMax", [["XB4BA21", [29, 9, 23, 22, 30, 46.5, 43, 6]]], { D: 22.5, src: "Schneider Electric XB4BA21" }),
  selector: rows(SEL, LORLIN.flatMap(([s, m, i]): [string, number[], Partial<PRow>][] => [
    [`${s} (${m})`, [27.5, 14.1, 21.1, 10, 8, 6, 50, 3.05, 2, 9.5], { D: 10 }], [`${s} (${i})`, [27.5, 14.1, 21.1, 9.52, 8, 6.35, 38, 3.05, 2, 9.5], { D: 9.5 }]]), { src: "Lorlin CK" }),
  encoder: rows("BodyW BodyH BodyD TermY BushDia BushL ShaftDia ShaftL FlatL FlatH", [["PEC11R-4015F", [12.5, 13.4, 6.5, 7.5, 7, 5, 6, 15, 7, 4.5]], ["PEC11R-4020F", [12.5, 13.4, 6.5, 7.5, 7, 7, 6, 20, 10, 4.5]], ["PEC11R-4025F", [12.5, 13.4, 6.5, 7.5, 7, 7, 6, 25, 12, 4.5]], ["PEC11R-4030F", [12.5, 13.4, 6.5, 7.5, 7, 7, 6, 30, 12, 4.5]]], { D: 7, src: "Bourns PEC11R" }),
};

// ---- Knobs (Alcoswitch, Tyco catalogue 1308390), for a 1/4 in shaft ----
const KNOBS = {
  knobkn: rows("Dia EndDia RecessDia RecessH Height BoreDia BoreH GripH", [["KN500B1/4", [12.7, 11.3, 9.5, 3.99, 15.9, 6.38, 13, 11.6]], ["KN700B1/4", [19.1, 17.7, 15, 3.99, 15.9, 6.38, 13, 11.6]], ["KN900B1/4", [24.1, 22.7, 17.7, 3.99, 15.9, 6.38, 13, 11.6]], ["KN1250B1/4", [31.8, 30.5, 25, 3.99, 15.9, 6.38, 13, 11.6]], ["KN1751B1/4", [44.5, 39.4, 35.1, 3.99, 15.8, 6.38, 12.9, 12.2]]], { src: "Alcoswitch KN, catalogue 1308390 p. K8, K9" }),
  knobkl: rows("Dia GripDia RecessDia SkirtH Height BoreDia BoreH", [["KLNS500B1/4", [19, 12.7, 9.65, 4.07, 16, 6.37, 13]], ["KLNS700B1/4", [28.7, 19, 14.9, 4.07, 16, 6.37, 13]], ["KLNS900B1/4", [35.5, 23.9, 18, 4.07, 16, 6.37, 13]]], { src: "Alcoswitch KLNS, catalogue 1308390 p. K8" }),
  knobpka: rows("Dia GripDia RecessDia RecessH Height BoreDia BoreH", [["PKA50B1/4", [20.2, 14.7, 13.7, 2.03, 15, 6.38, 11.4]], ["PKA70B1/4", [24.9, 18.8, 17.3, 3, 19.1, 6.38, 16.5]], ["PKA90B1/4", [34.9, 24.6, 17, 4.95, 21.3, 6.38, 19.1]]], { src: "Alcoswitch PKA, catalogue 1308390 p. K13" }),
  knobpkj: rows("Dia PointerL RecessDia RecessH Height BoreDia BoreH", [["PKJT50B1/4", [13.1, 15.1, 8.89, 3.3, 14.9, 6.38, 10.5]], ["PKJT60B1/4", [16.3, 19.3, 11.9, 3, 15.4, 6.38, 11.3]], ["PKJT70B1/4", [19.3, 23.2, 14, 3, 15.9, 6.38, 11.3]]], { src: "Alcoswitch PKJT, catalogue 1308390 p. K18" }),
  knobpkn: rows("Dia RecessDia RecessH Height BoreDia BoreH", [["PKN60B1/4", [15, 10, 2.01, 11.5, 6.38, 10]], ["PKN70B1/4", [20, 14.5, 2.49, 15, 6.38, 12.5]], ["PKN90B1/4", [25, 19, 2.49, 17.5, 6.38, 15]]], { src: "Alcoswitch PKN, catalogue 1308390 p. K18" }),
  dial: rows("Dia Height RecessDia RecessH NeckH KnobH ShaftDia", [["H-22-6A", [22.2, 21.3, 16.5, 3.3, 14.5, 11, 6.35]], ["H-22-6M", [22.2, 21.3, 16.5, 3.3, 14.5, 11, 6]]], { src: "Bourns H-22" }),
};

// ---- Lamps and meters ----
const LAMP = "FlangeDia FlangeT LensDia LensH LensR BodyDia BodyL", vcc = { D: 12.7, src: "VCC 1092" };
const M4 = "FlangeW FlangeH FlangeT FrontH BarrelDia BarrelL StudX StudY StudDia StudL CentreY TermY", M2 = "FlangeW FlangeH FrontH BarrelDia BarrelL StudX StudY StudDia StudL CentreY";
const METERS = {
  lamp: rows(LAMP, [["LXH600", [7.3, 2, 4.85, 5.5, 2.4, 6.1, 12.3], { D: 6.35, src: "Lumex SSI-LXH600" }], ["1092 Hi-Dome", [16, 2.95, 12, 13.21, 5.9, 12.4, 29], vcc], ["1092 Hi-Hat", [16, 2.95, 12.2, 8.13, 0.8, 12.4, 29], vcc], ["1092 Semi Dome", [16, 2.95, 14, 5.03, 2, 12.4, 28.4], vcc], ["1092 Small Dome", [16, 2.95, 9.7, 9.58, 4.8, 12.4, 28.9], vcc]], {}),
  // The middle of the case above the middle of the barrel (0 for the 3135: a hundredth, so every size has the same sketch).
  meter4: rows(M4, [
    ["3115VU", [56.9, 45.21, 3.56, 8.64, 38.1, 30.99, 33.27, 33.27, 2.84, 12.7, 0.76, 5.56], { D: 40, src: "Hoyt 3115VU (it gives no hole for the barrel: Ø40 is its Ø38.1 and 2 mm)" }],
    ["3135VU", [inch(3.7), inch(2.89), inch(0.18), inch(0.42), inch(2.6), inch(1.16), inch(2.25), inch(2.25), 2.84, 12.7, 0.01, inch(0.12)], { src: "Hoyt 3135VU" }],
    ["3145VU", [inch(5.1), inch(3.98), inch(0.21), inch(0.52), inch(2.6), inch(1.13), inch(4), inch(3.56), 3.5, 12.7, inch(0.24), inch(0.12)], { src: "Hoyt 3145VU" }],
  ], { D: inch(2.72) }),
  meter2: rows(M2, [["2135VU", [inch(4.01), inch(2.73), inch(0.55), inch(2.16), inch(1.08), inch(2.94), 0.01, 3.5, inch(0.66), inch(0.12)]], ["2145VU", [inch(4.56), inch(2.96), inch(0.55), inch(2.16), inch(1.08), inch(3.5), inch(0.2), 3.5, inch(0.66), inch(0.24)]]], { D: 57, src: "Hoyt 2100 series (it gives no hole for the barrel: Ø57 is its Ø54.9 and 2 mm)" }),
};

// ---- Capacitors (JJ Electronic TC and TE sheet, 2016) ----
const jj = (list: string, drawing: string) => rows("Dia Height TagL", list.split(";").map(l => l.trim().split(" ")).map(([a, b, uf, v, d, h]): [string, number[]] => [`${a} ${b} ${uf} µF ${v} V${uf === "250" ? ` ${d}x${h}` : ""}`, [+d, +h, a === "TE" ? 6.3 : 9]]), { src: `JJ Electronic TC, TE series, ${drawing}` });
const CANS = {
  can: jj("TC 309 350 385 35 50; TC 309 550 385 35 68; TC 309 800 385 35 88; TC 509 250 500 35 68; TC 509 250 500 35 88; TC 509 250 500 35 114; TC 509 500 500 35 88; TC 509 800 500 40 90; TC 529 16+16 500 35 50; TC 529 32+32 500 35 50; TC 529 50+50 500 35 50; TC 529 100+100 500 35 68; TC 549 40+20+20+20 500 40 50", "drawings 2 to 4"),
  cansnap: jj("TE 030 47 385 22 42; TE 030 100 385 22 42; TE 030 150 385 25 42; TE 030 220 385 30 50; TE 030 330 385 30 50; TE 050 47 500 22 42; TE 050 68 500 22 42; TE 050 100 500 25 42; TE 050 200 500 30 50", "drawing 1"),
  // Inches: diameter, bolt circle, across the ears.
  clamp2: rows("Dia RingT RingH HolePitch FlangeW EarW HoleDia", ([["VR1", 1, 1 + 7 / 16, 1.875], ["VR3", 1.375, 1 + 25 / 32, 2 + 7 / 32], ["VR4", 1.5, 1.9375, 2 + 11 / 32]] as const).map(([s, a, b, c]): [string, number[]] => [s, [inch(a), 0.89, 19.05, inch(b), inch(c), 9.53, 3.96]]), { d: 3.96, src: "Cornell Dubilier type VR" }),
  clamp3: rows("Dia RingT RingH HolePitch FlangeW HoleDia SlotL", ([["VR6", 1.75, 2.25, 2.5625], ["VR8", 2, 2.5, 2.8125], ["VR10", 2.5, 3, 3.3125], ["VR12", 3, 3.4375, 3.8125]] as const).map(([s, a, b, c]): [string, number[]] => [s, [inch(a), 0.89, 28.58, inch(b), inch(c), 4.47, 7.14]]), { d: 4.47, src: "Cornell Dubilier type VR" }),
};

// ---- Toroids, heatsinks, reverb ----
const BOARD = "FlangeW Depth Length WebT ChannelW PinDia PinL HoleDia HoleZ NotchW NotchH";
const LARGE = {
  toroid: rows("Dia Height", ([["05T120 05T160 05T200 05T240 05T280 05T320", 3.95, 1.6], ["05TC200 05TC250 05TC300", 3.7, 1.6], ["1T150 1T175 1T200 1T230 1T250 1T275 1T300 1T350", 4.6, 1.9], ["2T300 2T350", 4.9, 2.2], ["4T360", 5.3, 2.8]] as const).flatMap(([l, d, h]) => l.split(" ").map((s): [string, number[], Partial<PRow>] => [`AS-${s}`, [inch(d), inch(h)], { src: `Antek AS-${s}` }])), {}),
  hsaavid: rows(BOARD, ([["529702B02500G", 25.4], ["529802B02500G", 38.1], ["529902B02500G", 50.8], ["530002B02500G", 63.5]] as const).map(([s, l]): [string, number[]] => [s, [41.91, 25.4, l, 1.57, 17.02, 2.36, 3.96, 3.17, 18.29, 13.72, 3.18]]), { src: "Aavid catalogue p. 56 (fins drawn straight)" }),
  hsfischer: rows(`${BOARD} HoleZ2`, ([["25,4", 25.4], ["38,1", 38.1], ["50,8", 50.8], ["63,5", 63.5]] as const).map(([s, l]): [string, number[]] => [`SK 104 ${s} STS`, [34.9, 12.7, l, 1.5, 16, 2.3, 4.5, 3.2, 13.5, 10.8, 6.5, 18.3]]), { src: "Fischer Elektronik SK 104 (fins drawn straight)" }),
  // Outlines as Fischer lists them; its drawings of these four profiles were not to be had, so base and fins are drawn.
  hsprofile: rows("FlangeW Height Length BaseT FinT", ([["SK 31 50", 50, 12, 50, 3, 1.5], ["SK 08 50", 88, 35, 50, 5, 2], ["SK 92 50", 100, 40, 50, 10, 2.5], ["SK 92 75", 100, 40, 75, 10, 2.5], ["SK 92 100", 100, 40, 100, 10, 2.5], ["SK 85 37,5", 160, 40, 37.5, 10, 3], ["SK 85 50", 160, 40, 50, 10, 3], ["SK 85 75", 160, 40, 75, 10, 3], ["SK 85 100", 160, 40, 100, 10, 3]] as const).map(([s, ...v]): [string, number[]] => [s, [...v]]), { src: "Fischer Elektronik list (outside size only)" }),
  reverb: rows("FlangeW FlangeH Height", [["Type 1, 2 springs", [235, 111, 33]], ["Type 8, 3 springs", [235, 111, 33]], ["Type 4, 2 springs", [425, 111, 33]], ["Type 9, 3 springs", [425, 111, 33]]], { src: "Accutronics part number guide (outside size only)" }),
};

const TABLES = { ...SWITCHES, ...KNOBS, ...METERS, ...CANS, ...LARGE };
export type ChassisKind = keyof typeof TABLES;
export const CHASSIS_TABLES: Record<ChassisKind, Row> = TABLES;
export const isChassisKind = (k: string): k is ChassisKind => k in TABLES;
const NYLON = "Nylon PA66-GF30", ALU = "Aluminium 6061", STEEL = "Steel S235JR";
/** Group, card title, short name, maker, material, the size it starts with. */
export const CHASSIS_KINDS: [ChassisKind, "Switches" | "Knobs" | "Lamps and meters" | "Capacitors" | "Heatsinks" | "Transformers" | "Hardware" | "Panel parts", string, string, string, string, string?][] = [
  ["rocker", "Switches", "Rocker switch, snap-in", "Rocker switch", "Bulgin", NYLON, "C1550A"], ["rockr", "Switches", "Round rocker switch, snap-in", "Rocker switch", "Bulgin", NYLON], ["rockrn", "Switches", "Round rocker switch with nut", "Rocker switch", "E-Switch", NYLON],
  ["toggle12", "Switches", "Toggle switch, M12 bush", "Toggle switch", "NKK Switches", NYLON, "S6A"], ["togmil", "Switches", "Toggle switch, sealed (MIL-DTL-3950)", "Toggle switch", "Honeywell", NYLON],
  ["footsw", "Switches", "Foot switch", "Foot switch", "Carling Technologies", NYLON], ["pbv", "Switches", "Push button, metal, 12 to 25 mm", "Push button", "E-Switch", "Stainless steel 304 (A2)", "PV6F240NN"], ["pb22", "Switches", "Push button, 22 mm (IEC 60947-5-1)", "Push button", "Schneider Electric", NYLON],
  ["selector", "Switches", "Rotary switch, 12 positions", "Rotary switch", "Lorlin", NYLON, "2 x 6 (CK1030)"], ["encoder", "Panel parts", "Rotary encoder, 12 mm", "Rotary encoder", "Bourns", NYLON, "PEC11R-4020F"],
  ["knobkn", "Knobs", "Knob, aluminium", "Knob", "TE Connectivity", ALU, "KN700B1/4"], ["knobkl", "Knobs", "Knob, aluminium, with skirt", "Knob", "TE Connectivity", ALU, "KLNS700B1/4"], ["knobpka", "Knobs", "Knob, fluted, with skirt", "Knob", "TE Connectivity", NYLON, "PKA70B1/4"], ["knobpkj", "Knobs", "Knob with pointer", "Knob", "TE Connectivity", NYLON, "PKJT70B1/4"], ["knobpkn", "Knobs", "Knob, fluted", "Knob", "TE Connectivity", NYLON, "PKN70B1/4"], ["dial", "Knobs", "Turns-counting dial", "Dial", "Bourns", ALU],
  ["lamp", "Lamps and meters", "LED lamp for a panel", "LED lamp", "VCC", NYLON, "1092 Hi-Dome"], ["meter4", "Lamps and meters", "Panel meter, four studs", "Panel meter", "Hoyt", NYLON, "3135VU"], ["meter2", "Lamps and meters", "Panel meter, two studs", "Panel meter", "Hoyt", NYLON],
  ["can", "Capacitors", "Can capacitor with solder tags", "Capacitor", "JJ Electronic", ALU, "TC 529 50+50 µF 500 V"], ["cansnap", "Capacitors", "Can capacitor for a board", "Capacitor", "JJ Electronic", ALU], ["clamp2", "Capacitors", "Capacitor clamp, two ears", "Capacitor clamp", "Cornell Dubilier", STEEL, "VR3"], ["clamp3", "Capacitors", "Capacitor clamp, three ears", "Capacitor clamp", "Cornell Dubilier", STEEL],
  ["hsprofile", "Heatsinks", "Heatsink profile for a chassis", "Heatsink", "Fischer Elektronik", ALU, "SK 92 100"], ["hsfischer", "Heatsinks", "Heatsink for a board, 35 x 12.7 mm", "Heatsink", "Fischer Elektronik", ALU, "SK 104 38,1 STS"], ["hsaavid", "Heatsinks", "Heatsink for a board, 42 x 25.4 mm", "Heatsink", "Aavid", ALU, "529802B02500G"],
  ["toroid", "Transformers", "Toroidal power transformer", "Toroidal transformer", "Antek", STEEL, "AS-2T350"], ["reverb", "Hardware", "Reverb tank", "Reverb tank", "Accutronics", STEEL, "Type 4, 2 springs"],
];
/** The makers of the sizes that are not from the kind's own maker. */
export const CHASSIS_MAKERS: Record<string, string> = { RA11131121: "E-Switch", LXH600: "Lumex" };
/** Body inside the case, front out through the hole. */
export const CHASSIS_INSIDE: string[] = ["toggle12", "togmil", "footsw", "selector", "encoder"];
/** Placed by their first screw hole. */
export const CHASSIS_ON_HOLE: string[] = ["clamp2", "clamp3"];

const box = (name: string, z: E, l: E, w: E, h: E, at?: [E, E], extra: Partial<Step> = {}): Step => ({ name, z, l, r: [w, h], ...(at ? { at } : {}), ...extra });
const cyl = (name: string, z: E, l: E, c: E, extra: Partial<Step> = {}): Step => ({ name, z, l, c, ...extra });
/** A profile in the XZ plane, `w` wide, its middle on Y = 0. */
const side = (name: string, pts: [E, E][], w: E, extra: Partial<Step> = {}): Step => ({ name, z: Z, l: w, side: pts, ...extra });
const CUT = { neg: true } as const;
const th = (size: string, p: number) => ({ thread: { size, p } });
const BUSH15 = th("15/32-32 UNS", IN / 32);

export function chassisSteps(kind: ChassisKind, x: X): Step[] {
  const k = (name: string) => K(x, name), size = Object.entries(CHASSIS_TABLES[kind]).find(([, r]) => r.x === x)?.[0] ?? "";
  const tags = (at: [number, number][], z: E, l: E, w: number, h: number, off = false) => at.map(([a, b]) => box("Terminal", z, l, n(w), n(h), [n(a), n(b)], { off }));
  switch (kind) {
    case "rocker": {
      const T = k("FlangeT"), L = half(k("RockerL")), H = k("RockerH"), B = k("BodyD"), R = sub(k("TermL"), B), small = x.BodyW < 20, two = x.BodyH > 20;
      return [box("Bezel", Z, T, k("FlangeW"), k("FlangeH"), undefined, { bevel: n(1) }), box("Body", neg(B), B, k("BodyW"), k("BodyH")), box("Snaps", n(-6), n(4), add(k("CutW"), n(1.4)), mul(k("BodyH"), 0.5)), box("Window", sub(T, n(1)), n(1), add(k("RockerL"), n(1)), add(k("RockerW"), n(1)), undefined, CUT),
        side("Rocker", [[neg(L), sub(T, n(1.2))], [L, sub(T, n(1.2))], [L, T], [mul(L, 0.72), H], [neg(L), add(T, n(0.5))]], k("RockerW")),
        ...tags([[-7, 0], [0, 0]], neg(k("TermL")), add(R, n(1)), 0.8, 4.8, !small), ...tags([[2, 0], [11.2, 0]], neg(k("TermL")), add(R, n(1)), 0.8, 6.3, small || two), ...tags([[2, 5.5], [2, -5.5], [11.2, 5.5], [11.2, -5.5]], neg(k("TermL")), add(R, n(1)), 0.8, 6.3, !two)];
    }
    case "rockr": case "rockrn": {
      const T = k("FlangeT"), H = k("RockerH"), B = k("BodyD"), R = half(k("RockerDia")), w = k("CutKeyW"), nut = kind === "rockrn", key = sub(k("CutKeyR"), n(0.2)), pitch = nut ? 4.7 : 7.1;
      return [cyl("Bezel", Z, T, k("FlangeDia"), { round: n(0.8) }), cyl("Body", neg(B), B, k("BodyDia")), box("Key", neg(n(3)), n(3), sub(w, n(0.2)), key, [Z, half(key)]), cyl("Window", sub(T, n(1)), n(1), add(k("RockerDia"), n(1)), CUT), cyl("Rocker", sub(T, n(1.2)), sub(H, sub(T, n(1.2))), k("RockerDia")),
        side("Slope", [[neg(add(R, n(1))), add(T, n(0.4))], [mul(R, 0.55), H], [mul(R, 0.55), add(H, n(1))], [neg(add(R, n(1))), add(H, n(1))]], add(k("RockerDia"), n(2)), CUT),
        ...(nut ? [cyl("Bush", neg(k("ThreadL")), k("ThreadL"), k("ThreadDia"), th("M18x1", 1)), cyl("Nut", n(-6.5), n(3.5), k("NutDia"))] : [box("Snaps", n(-6), n(4), add(k("BodyDia"), n(1.6)), n(6))]), ...tags([[-pitch, 0], [0, 0], [pitch, 0]], neg(k("TermL")), add(sub(k("TermL"), B), n(1)), nut ? 0.75 : 0.8, nut ? 2 : 4.8)];
    }
    case "toggle12": {
      const B = k("BodyD"), R = k("TermL"), F = k("BushL"), P = k("BushDia"), two = x.BodyH > 18.3, mid = size !== "S1A" && size !== "S21A", tooth = sub(P, k("CutTooth"));
      const outer: At = [[-11.3, 0], [11.3, 0]], pair = (a: number): At => [[a, 4.8], [a, -4.8]];
      return [box("Cover", Z, n(1), k("BodyW"), k("BodyH"), undefined, { bevel: n(2) }), box("Case", n(1), sub(B, n(1)), k("BodyW"), k("BodyH")), cyl("Bush", neg(F), F, P, th("M12x1", 1)), box("Key way", neg(F), F, add(k("CutToothW"), n(0.3)), add(tooth, n(0.4)), [Z, sub(half(P), half(add(tooth, n(0.4))))], CUT), cyl("Lever", neg(add(F, k("LeverL"))), add(F, k("LeverL")), k("LeverDia")), cyl("Lever neck", neg(add(F, n(3))), n(3), n(8)),
        ...tags(outer, sub(B, n(1)), add(sub(R, B), n(1)), 0.8, 4.8, two), ...tags([[0, 0]], sub(B, n(1)), add(sub(R, B), n(1)), 4.8, 0.8, two || !mid), ...tags([...pair(-11.3), ...pair(11.3)], sub(B, n(1)), add(sub(R, B), n(1)), 0.8, 4.8, !two), ...tags(pair(0), sub(B, n(1)), add(sub(R, B), n(1)), 4.8, 0.8, !two || !mid)];
    }
    case "togmil": {
      const B = k("BodyD"), R = k("TermL"), F = k("BushL"), two = x.BodyH > 20, screw = (a: number, b: number, z: E, off: boolean) => cyl("Terminal screw", z, n(2.6), n(6.6), { at: [n(a), n(b)], off });
      return [box("Cover", Z, n(3), k("BodyW"), k("BodyH"), undefined, { bevel: n(1.5) }), box("Case", n(3), sub(B, n(3)), sub(k("BodyW"), n(1.6)), sub(k("BodyH"), n(1))), box("Step", sub(B, n(1)), sub(sub(R, B), n(1.5)), n(9.4), sub(k("BodyH"), n(1))), cyl("Bush", neg(F), F, k("BushDia"), BUSH15), box("Key way", neg(F), F, n(1.93), n(1.1), [Z, sub(half(k("BushDia")), n(0.5))], CUT), cyl("Lever", neg(add(F, k("LeverL"))), add(F, k("LeverL")), k("LeverDia")),
        ...[[0], [4.85, -4.85]].flatMap((set, i) => set.flatMap(b => [screw(-9.52, b, sub(B, n(0.1)), (i === 1) !== two), screw(9.52, b, sub(B, n(0.1)), (i === 1) !== two), screw(0, b, sub(R, n(2.6)), (i === 1) !== two)]))];
    }
    case "footsw": {
      const B = k("BodyD"), F = k("BushL"), W = k("BodyW");
      return [box("Cover", Z, n(1), W, k("BodyH"), undefined, { bevel: n(3) }), box("Case", n(1), sub(B, n(1)), W, k("BodyH"), undefined, { bevel: n(3) }), cyl("Bush", neg(F), F, k("BushDia"), BUSH15), box("Key way", neg(F), F, n(1.82), n(1.1), [Z, sub(half(k("BushDia")), n(0.42))], CUT), cyl("Plunger", neg(add(F, k("ButtonL"))), add(F, k("ButtonL")), n(8)), cyl("Button", neg(add(F, k("ButtonL"))), sub(k("ButtonL"), n(4.5)), k("ButtonDia")),
        box("Lug", n(3), n(0.8), add(sub(k("TotalW"), W), n(2)), n(6), [neg(sub(half(k("TotalW")), n(1))), Z]), { name: "Nut", z: n(-8), l: n(2.4), h: n(14.3) }];
    }
    case "pbv": {
      const T = k("FlangeT"), H = k("ButtonH"), D = k("ButtonDia"), L = k("ThreadL"), B = k("RearD"), flat = x.CutFlat < x.ThreadDia, out = sub(half(k("CutFlat")), n(0.1)), hx = mul(k("RearDia"), 0.26);
      return [cyl("Flange", Z, T, k("FlangeDia"), { round: n(1) }), cyl("Groove", sub(T, n(0.6)), n(0.6), add(D, n(0.9)), CUT), cyl("Button", sub(T, n(0.8)), sub(H, sub(T, n(0.8))), D, { round: n(0.3) }), cyl("Bush", neg(L), L, k("ThreadDia"), th(size.startsWith("PV5") ? "M12x1" : size.startsWith("PV6") ? "M16x1" : "M25x1", 1)), ...[1, -1].map(i => box("Flat", neg(L), L, n(20), n(6), [Z, mul(add(out, n(3)), i)], { ...CUT, off: !flat })), cyl("Rear", neg(B), B, k("RearDia")),
        ...[1, -1].map(i => box("Terminal", neg(k("TermL")), add(sub(k("TermL"), B), n(1)), n(0.8), n(2.8), [mul(hx, i), Z]))];
    }
    case "pb22": {
      const H = k("HeadH"), G = k("PanelMax"), B = k("BehindL");
      return [cyl("Head", Z, H, k("HeadDia"), { round: n(1.5) }), cyl("Groove", sub(H, n(1.5)), n(1.5), add(k("ButtonDia"), n(1)), CUT), cyl("Button", sub(H, n(1.7)), n(1.7), k("ButtonDia")), cyl("Neck", neg(add(G, n(4))), add(G, n(4)), k("NeckDia")), box("Mounting base", neg(add(G, n(9))), n(9), k("BodyW"), k("BodyH"), undefined, { bevel: n(3) }), box("Contact block", neg(B), sub(B, add(G, n(8))), n(20), sub(k("BodyH"), n(8))),
        ...[1, -1].map(i => cyl("Terminal screw", neg(B), n(3), n(6), { ...CUT, at: [Z, n(14 * i)] }))];
    }
    case "selector": {
      const B = k("BodyD"), R = k("TermL"), F = k("BushL"), S = k("ShaftL"), three = size.startsWith("3");
      return [cyl("Case", Z, B, k("BodyDia")), cyl("Collar", Z, n(2), n(20)), cyl("Shaft", neg(S), S, k("ShaftDia")), cyl("Bush", neg(F), F, k("BushDia"), x.BushDia === 10 ? th("M10x0.75", 0.75) : th("3/8-32 UNEF", IN / 32)), cyl("Key", neg(k("KeyL")), k("KeyL"), k("KeyDia"), { at: [Z, neg(k("KeyR"))] }), { name: "Terminals", z: sub(B, n(1)), l: add(sub(R, B), n(1)), pins: { at: ring(12, 22.2, 15), d: 1.5 } },
        { name: "Commons", z: sub(B, n(1)), l: add(sub(R, B), n(1)), pins: { at: ring(4, 7.7, 45), d: 1.5 }, off: three }, { name: "Commons", z: sub(B, n(1)), l: add(sub(R, B), n(1)), pins: { at: ring(3, 7.7, 90), d: 1.5 }, off: !three }];
    }
    case "encoder": {
      const S = k("ShaftL"), F = k("BushL"), r = half(k("ShaftDia")), cut = sub(k("ShaftDia"), k("FlatH"));
      return [box("Case", Z, k("BodyD"), k("BodyW"), k("BodyH"), undefined, { bevel: n(1) }), cyl("Shaft", neg(S), S, k("ShaftDia")), cyl("Bush", neg(F), F, k("BushDia"), th("M7x0.75", 0.75)), box("Flat", neg(S), k("FlatL"), n(8), add(cut, n(1)), [Z, neg(sub(add(r, n(0.5)), half(cut)))], CUT), ...[-2.5, 0, 2.5].map(a => box("Terminal", n(3), n(0.8), n(0.8), sub(k("TermY"), n(4)), [n(a), neg(half(add(k("TermY"), n(4))))]))];
    }
    case "knobkn": {
      const H = k("Height"), G = k("GripH");
      return [cyl("Knob", Z, H, k("EndDia")), cyl("Grip", half(sub(H, G)), G, k("Dia")), box("Mark", sub(H, n(0.4)), n(0.4), half(k("EndDia")), n(0.6), [mul(k("EndDia"), 0.25), Z], CUT), cyl("Recess", Z, k("RecessH"), k("RecessDia"), CUT), cyl("Bore", Z, k("BoreH"), k("BoreDia"), CUT)];
    }
    case "knobkl": case "knobpka": {
      const H = k("Height"), D = half(k("Dia")), g = half(k("GripDia")), al = kind === "knobkl", S = al ? k("SkirtH") : mul(H, 0.24), R = al ? n(3) : k("RecessH");
      return [{ name: "Knob", z: Z, l: H, rev: [[Z, Z], [D, Z], [D, n(1)], [g, S], [g, H], [Z, H]] }, ...(al ? [] : Array.from({ length: 12 }, (_, i) => cyl("Flute", add(S, n(1)), sub(H, add(S, n(1))), mul(k("GripDia"), 0.12), { ...CUT, at: [mul(g, +Math.cos((i * Math.PI) / 6 + 0.26).toFixed(4)), mul(g, +Math.sin((i * Math.PI) / 6 + 0.26).toFixed(4))] }))),
        box("Mark", sub(H, n(0.4)), n(0.4), g, n(0.7), [half(g), Z], CUT), cyl("Recess", Z, R, k("RecessDia"), CUT), cyl("Bore", Z, k("BoreH"), k("BoreDia"), CUT)];
    }
    case "knobpkj": {
      const H = k("Height"), r = half(k("Dia")), P = sub(k("PointerL"), r);
      return [cyl("Knob", Z, sub(H, n(1.5)), k("Dia")), box("Pointer", Z, sub(H, n(1.5)), n(3), P, [Z, half(P)]), cyl("Cap", sub(H, n(1.7)), n(1.7), mul(k("Dia"), 0.86), { round: n(0.6) }), box("Mark", sub(H, n(1.9)), n(0.4), n(0.8), mul(P, 0.4), [Z, mul(P, 0.9)], CUT), cyl("Recess", Z, k("RecessH"), k("RecessDia"), CUT), cyl("Bore", Z, k("BoreH"), k("BoreDia"), CUT)];
    }
    case "knobpkn": {
      const H = k("Height"), g = half(k("Dia")), F = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
      return [cyl("Knob", Z, sub(H, n(1.5)), k("Dia")), cyl("Cap", sub(H, n(1.7)), n(1.7), mul(k("Dia"), 0.84), { round: n(0.6) }), ...F.map(a => cyl("Flute", n(1), sub(H, n(2.5)), mul(k("Dia"), 0.09), { ...CUT, at: [mul(g, +Math.cos(a).toFixed(4)), mul(g, +Math.sin(a).toFixed(4))] })), box("Mark", sub(H, n(0.4)), n(0.4), half(g), n(0.8), [half(g), Z], CUT), cyl("Recess", Z, k("RecessH"), k("RecessDia"), CUT), cyl("Bore", Z, k("BoreH"), k("BoreDia"), CUT)];
    }
    case "dial": {
      const H = k("Height"), D = half(k("Dia")), N = sub(H, k("KnobH"));
      return [{ name: "Dial", z: Z, l: N, rev: [[Z, Z], [D, Z], [D, mul(N, 0.8)], [mul(D, 0.62), add(N, n(1.5))], [Z, add(N, n(1.5))]] }, { name: "Knob", z: N, l: k("KnobH"), h: mul(k("Dia"), 0.54) }, box("Brake", n(3), n(3.5), n(5), n(4), [Z, neg(add(D, n(1.5)))]), cyl("Key", n(-2), n(3), n(1.95), { at: [Z, neg(n(9.5))] }), cyl("Recess", Z, k("RecessH"), k("RecessDia"), CUT), cyl("Bore", Z, sub(H, n(2)), k("ShaftDia"), CUT)];
    }
    case "lamp": {
      const T = k("FlangeT"), B = k("BodyL");
      return [cyl("Flange", Z, T, k("FlangeDia")), cyl("Lens", Z, k("LensH"), k("LensDia"), { round: k("LensR") }), cyl("Body", neg(B), B, k("BodyDia")), ...[1, -1].map(i => cyl("Lead", neg(add(B, n(12))), n(13), mul(k("BodyDia"), 0.16), { at: [mul(k("BodyDia"), 0.18 * i), Z] })), box("Snaps", n(-4), n(2.5), add(k("BodyDia"), n(0.9)), mul(k("BodyDia"), 0.35))];
    }
    case "meter4": case "meter2": {
      const four = kind === "meter4", W = k("FlangeW"), H = k("FlangeH"), F = k("FrontH"), C = k("CentreY"), B = k("BarrelL"), T = four ? k("FlangeT") : mul(F, 0.9), px = half(k("StudX")), at: [E, E] = [Z, C];
      const window = mul(H, 0.56), top = add(C, sub(half(H), mul(H, 0.3))), stud = (a: E, b: E): Step => cyl("Stud", neg(k("StudL")), add(k("StudL"), n(1)), k("StudDia"), { at: [a, b] });
      return [box("Base", Z, T, W, H, at, { bevel: n(1) }), box("Front", Z, F, sub(W, n(2)), window, [Z, top]), box("Lower cover", Z, mul(F, 0.86), sub(W, n(2)), mul(H, 0.92), at), box("Dial", sub(F, n(0.8)), n(0.8), mul(W, 0.86), mul(window, 0.8), [Z, top], CUT), box("Pointer", sub(F, n(0.9)), n(0.5), n(0.8), mul(window, 0.62), [Z, sub(top, mul(window, 0.05))]), cyl("Adjuster", sub(mul(F, 0.86), n(0.5)), n(1), n(5), { at: [Z, sub(C, mul(H, 0.2))] }), cyl("Barrel", neg(B), B, k("BarrelDia")),
        ...(four ? [stud(px, add(C, half(k("StudY")))), stud(neg(px), add(C, half(k("StudY")))), stud(neg(px), sub(C, half(k("StudY")))), stud(px, sub(C, half(k("StudY"))))] : [stud(px, k("StudY")), stud(neg(px), k("StudY"))]),
        ...[1, -1].flatMap((i): Step[] => { const a: [E, E] = [n(12.32 * i), neg(four ? k("TermY") : n(0.5))]; return [cyl("Terminal stud", neg(add(B, n(12.7))), n(13.7), n(4.8), { at: a }), cyl("Terminal nut", neg(add(B, n(4))), n(5), n(9.5), { at: a })]; })];
    }
    case "can": {
      const H = k("Height"), D = k("Dia"), L = k("TagL"), kindOf = size.startsWith("TC 549") ? 5 : size.startsWith("TC 529") ? 3 : 2;
      const sets: [number, At][] = [[2, [[-7, 0], [7, 0]]], [3, [[-7, 0], [7, 0], [0, 10]]], [5, [[0, 11.5], [-11, 3.5], [11, 3.5], [-7, -9], [7, -9]]]];
      return [cyl("Neck", Z, H, sub(D, n(2.5))), cyl("Rim", Z, n(3), D), cyl("Can", n(5.5), sub(H, n(5.5)), D, { round: n(1.5) }), cyl("Recess", Z, n(1), sub(D, n(5)), CUT), ...sets.flatMap(([c, at]) => tags(at, neg(L), add(L, n(2)), 3, 0.8, c !== kindOf))];
    }
    case "cansnap": {
      const H = k("Height"), D = k("Dia"), L = k("TagL");
      return [cyl("Neck", Z, H, sub(D, n(2))), cyl("Rim", Z, n(2.5), D), cyl("Can", n(4.5), sub(H, n(4.5)), D, { round: n(1) }), cyl("Recess", Z, n(0.8), sub(D, n(4)), CUT), { name: "Terminals", z: neg(L), l: add(L, n(2)), pins: { at: [[-5, 0], [5, 0]], d: 1.5 } }];
    }
    case "clamp2": {
      const P = k("HolePitch"), C = half(P), O = add(k("Dia"), mul(k("RingT"), 2)), H = k("RingH"), at: [E, E] = [C, Z], tab = add(half(O), n(3));
      return [box("Ears", Z, k("RingT"), k("FlangeW"), k("EarW"), at, { bevel: n(3) }), cyl("Ring", Z, H, O, { at }), box("Clamp tabs", n(4.5), n(9.5), n(5), n(8), [C, tab]), cyl("Opening", Z, H, k("Dia"), { ...CUT, at }), box("Gap", Z, H, n(3), n(12), [C, tab], CUT), ...[Z, P].map((a): Step => cyl("Screw hole", Z, k("RingT"), k("HoleDia"), { ...CUT, at: [a, Z] }))];
    }
    case "clamp3": {
      const P = k("HolePitch"), C = half(P), O = add(k("Dia"), mul(k("RingT"), 2)), H = k("RingH"), at: [E, E] = [C, Z], T = k("RingT"), ear = sub(k("FlangeW"), P), tab = add(half(O), n(3)), c60 = 0.866;
      const spot = (r: E, i: number): [E, E] => (i ? [add(C, half(r)), mul(r, c60 * i)] : [sub(C, r), Z]);
      return [...[0, 1, -1].flatMap(i => [cyl("Ear", Z, T, n(11), { at: spot(add(half(O), n(1)), i) }), cyl("Ear", Z, T, ear, { at: spot(C, i) })]), cyl("Ring", Z, H, O, { at }), box("Clamp tabs", n(18), n(9), n(5), n(8), [C, tab]), cyl("Opening", Z, H, k("Dia"), { ...CUT, at }), box("Gap", Z, H, n(3), n(12), [C, tab], CUT), ...[0, 1, -1].map(i => cyl("Screw hole", Z, T, k("HoleDia"), { ...CUT, at: spot(C, i) }))];
    }
    case "toroid": {
      const H = k("Height"), D = k("Dia"), r = half(D), q = mul(H, 0.16);
      return [{ name: "Winding", z: Z, l: H, rev: [[Z, Z], [r, Z], [r, H], [Z, H]], radii: [null, q, q, null] }, cyl("Opening", sub(H, n(6)), n(6), mul(D, 0.34), CUT), cyl("Disc", sub(H, n(2)), n(4), mul(D, 0.68), { round: n(1.5) }), cyl("Dish", sub(H, n(1)), n(3), mul(D, 0.3), CUT), { name: "Bolt head", z: sub(H, n(1.2)), l: n(6), h: n(13) }];
    }
    case "hsaavid": case "hsfischer": {
      const L = k("Length"), W = k("FlangeW"), D = k("Depth"), ch = half(k("ChannelW")), t = 1.4, F = kind === "hsaavid" ? [-0.5, -0.27, 0, 0.27, 0.5] : [-0.5, -0.2, 0.2, 0.5], reach = sub(half(W), ch);
      return [box("Web", Z, L, k("ChannelW"), k("WebT")), { name: "Pin seats", z: Z, l: L, pins: { at: [[-12.7, 0], [12.7, 0]], d: 4 } }, ...[1, -1].flatMap(i => [box("Wall", Z, L, n(2.4), D, [mul(add(ch, n(1.2)), i), Z]), ...F.map(f => box("Fin", Z, L, reach, n(t), [mul(add(ch, half(reach)), i), mul(sub(D, n(t)), f)]))]), box("Notch", Z, k("NotchH"), k("NotchW"), n(8), undefined, CUT),
        { name: "Solder pins", z: neg(k("PinL")), l: add(k("PinL"), n(5)), pins: { at: [[-12.7, 0], [12.7, 0]], d: k("PinDia") } }, cyl("Device hole", k("HoleZ"), n(8), k("HoleDia"), { ...CUT, cross: true }), ...(kind === "hsfischer" ? [cyl("Device hole", k("HoleZ2"), n(8), k("HoleDia"), { ...CUT, cross: true })] : [])];
    }
    case "hsprofile": {
      const W = k("FlangeW"), t = k("FinT"), N = 12;
      return [box("Base", Z, k("BaseT"), W, k("Length")), ...Array.from({ length: N }, (_, i) => box("Fin", sub(k("BaseT"), n(0.5)), sub(k("Height"), sub(k("BaseT"), n(0.5))), t, k("Length"), [mul(sub(W, t), +(i / (N - 1) - 0.5).toFixed(5)), Z]))];
    }
    case "reverb": {
      const W = k("FlangeW"), D = k("FlangeH"), H = k("Height"), three = /3 springs/.test(size), L = sub(W, n(70));
      const spring = (y: number, off: boolean) => box("Spring", n(14), n(5), L, n(5), [Z, n(y)], { off });
      return [box("Tray", Z, H, W, D), box("Inside", n(1), sub(H, n(1)), sub(W, n(2)), sub(D, n(20)), undefined, CUT), ...[1, -1].map(i => box("Transducer", n(0.5), n(24), n(28), n(60), [mul(half(sub(L, n(-28))), i), Z])), spring(15, false), spring(-15, false), spring(0, !three), ...[1, -1].map(i => cyl("Connector", sub(H, n(1)), n(6), n(8), { at: [mul(half(sub(W, n(30))), i), sub(half(D), n(5))] }))];
    }
  }
}

/** What the part needs in the panel or chassis, as texts to translate. */
export function chassisNeeds(kind: ChassisKind, r: PRow, size: string): [string, Record<string, number | string>][] {
  const x = r.x, mm = (v: number) => +v.toFixed(2), D = mm(r.D ?? 0), out: [string, Record<string, number | string>][] = [];
  if (kind === "rocker") out.push(["Cut-out {w} x {h} mm. It snaps in: no screws.", { w: x.CutW, h: x.CutH }]);
  else if (kind === "rockr" || kind === "rockrn") out.push(["Panel hole Ø{d} mm with a {w} mm key way out to {r} mm from its middle.", { d: D, w: x.CutKeyW, r: x.CutKeyR }]);
  else if (kind === "toggle12") out.push(["Panel hole Ø{d} mm, with a {w} mm wide tooth for the bush's key way it is {f} mm across.", { d: D, w: x.CutToothW, f: x.CutTooth }]);
  else if (kind === "pbv" && x.CutFlat < D) out.push(["Panel hole Ø{d} mm with two flats {f} mm apart.", { d: D, f: x.CutFlat }]);
  else if (kind === "selector") out.push(["Panel hole Ø{d} mm and a Ø{s} mm hole for its pin, {p} mm from it.", { d: D, s: 3.2, p: x.KeyR }]);
  else if (kind === "meter4") out.push(["Panel hole Ø{d} mm for the barrel, four holes for Ø{s} mm studs, {x} x {y} mm apart.", { d: D, s: x.StudDia, x: mm(x.StudX), y: mm(x.StudY) }]);
  else if (kind === "meter2") out.push(["Panel hole Ø{d} mm for the barrel, two holes for Ø{s} mm studs, {x} mm apart.", { d: D, s: x.StudDia, x: mm(x.StudX) }]);
  else if (/^knob|^dial/.test(kind)) out.push(["For a Ø{d} mm shaft. Insert it, then mate its bore to the shaft.", { d: mm(x.BoreDia ? 6.35 : x.ShaftDia) }]);
  else if (kind === "can") out.push(["Stands in a clamp: {c}. The can is up to Ø{d} mm.", { c: x.Dia > 36 ? "VR4" : "VR3", d: x.Dia }]);
  else if (kind === "cansnap") out.push(["Solders into a board: two holes {p} mm apart.", { p: 10 }]);
  else if (kind === "clamp2") out.push(["Two Ø{d} mm holes {p} mm apart.", { d: x.HoleDia, p: mm(x.HolePitch) }], ["For a can Ø{a} to Ø{b} mm.", { a: mm(x.Dia), b: mm(x.Dia + IN / 16) }]);
  else if (kind === "clamp3") out.push(["Three {s} x {l} mm slots on a Ø{p} mm circle.", { s: x.HoleDia, l: x.SlotL, p: mm(x.HolePitch) }], ["For a can Ø{a} to Ø{b} mm.", { a: mm(x.Dia), b: mm(x.Dia + IN / (size === "VR12" ? 8 : 16)) }]);
  else if (kind === "toroid") out.push(["One hole for the bolt through its middle. The sheet gives no bolt size: measure it.", {}]);
  else if (kind === "hsaavid" || kind === "hsfischer") out.push(["Stands on a board: two pins {p} mm apart. The device screws on through a Ø{d} mm hole.", { p: 25.4, d: x.HoleDia }]);
  else if (kind === "hsprofile") out.push(["Drill it where your devices sit. Only its outside size is the maker's: base and fins are drawn.", {}]);
  else if (kind === "reverb") out.push(["Only its outside size is known: measure the mounting holes on your tank.", {}]);
  else out.push(["Panel hole Ø{d} mm.", { d: D }]);
  if (CHASSIS_INSIDE.includes(kind)) out.push(["Click the hole from the outside: the body goes behind the panel.", {}]);
  return out;
}
