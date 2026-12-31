// Toolbox: indicator tubes: Nixies, bargraphs, VFDs, filament digits, dekatrons, tuning eyes and neon lamps. One card per
// shape, the tubes as its sizes, each from its maker's drawing (largest sizes where the drawing gives a range). z = 0 = the end
// of the glass (or base) the pins come out of; the front is -Y, a tube read from the end has its figure's top towards +Y.
// The figure is a shallow coloured mark on the glass that shows where the tube lights up: its height and place are the
// drawing's, its width where the drawing gives none, the glass's shoulders and the bases' heights are drawn. Pure.
// Sources: "Handbook 1985" = the Soviet handbooks of gas-discharge and vacuum fluorescent indicators (outline drawings and the
// bases РШ5-1 … РШ31а); "footprints" = circuit board libraries of clock builders, where two or more agree on a tube's leads;
// "K&L" as in tubes.ts; the makers' data sheets and catalogues by name.
import { add, down, k as K, mul, n, sub, type E, type PRow, type Step, type Tone } from "./panelSteps";

export type IndicatorKind = "nixs" | "nixt" | "nixr" | "nixbt" | "nixbs" | "nixbar" | "nixbox" | "numit" | "minitron" | "vfd" | "vfdm" | "vfdr" | "dekb" | "dekg" | "e1t" | "eyeb" | "eye9" | "eyes" | "neon";
type Pt = [number, number];

// ---- Pins ----

const ring = (count: number, dia: number, a0: number, step: number): Pt[] =>
  Array.from({ length: count }, (_, i) => { const a = ((a0 + step * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
const mirror = (list: Pt[]): Pt[] => [...new Map(list.flatMap(([x, y]) => [[x, y], [-x, y], [x, -y], [-x, -y]] as Pt[]).map(p => [p.map(v => v + 0).join(), p])).values()].map(([x, y]) => [x + 0, y + 0]);
interface Pins { at: Pt[]; d: number }
/** Bases by name, seen from above, the key or the gap towards -Y. */
export const BASES: Record<string, Pins> = {
  octal: { at: ring(8, 17.45, -67.5, 45), d: 2.36 }, loctal: { at: ring(8, 17.45, -67.5, 45), d: 1.3 },
  // РШ19 (magnal), РШ30: 11 pins on Ø27, 13 on Ø25; duodecal: 12 on Ø27.
  rsh19: { at: ring(11, 27, -90 + 360 / 22, 360 / 11), d: 2.4 }, rsh30: { at: ring(13, 25, -90 + 360 / 26, 360 / 13), d: 2.4 }, duodecal: { at: ring(12, 27, -75, 30), d: 2.4 },
  // РШ27 and the miniature Nixie base (.370 in): 11 of 12 places; РШ27 of the dekatrons has its twelfth pin in the middle.
  rsh27: { at: ring(11, 9.5, -60, 30), d: 1 }, rsh27c: { at: [...ring(11, 9.5, -60, 30), [0, 0]], d: 1 }, b11: { at: ring(11, 9.4, -90, 30), d: 0.45 },
  // РШ31: 14 pins, 24.5° apart from the first; РШ31а from its drawing.
  rsh31: { at: ring(14, 18, -90, 24.5), d: 1 }, rsh31a: { at: [...mirror([[5.75, 4.5], [5.75, 0], [4, 8], [0, 9]]), [-1.5, 5.5], [-1.5, -5.5]], d: 1 }, iv22: { at: mirror([[5.75, 4.5], [5.75, 0], [4, 8], [0, 9]]), d: 1 },
  // B13B: pins 1 and 8 on the figure's upright line, 14 places; the 17-pin base of the large Nixies: pins 1 and 10, 18 places.
  b13b: { at: ring(13, 16.65, -90, 360 / 14), d: 1 }, b17: { at: ring(17, 34.93, -90, 20), d: 1.02 }, b17a: { at: ring(17, 18.2, -90, 20), d: 1.02 },
  // Rodan CD11: 14 pins on Ø20 in 16 places, seven either side of the key's cross line.
  cd14: { at: [...ring(7, 20, -157.5, 22.5), ...ring(7, 20, 22.5, 22.5)], d: 1.02 },
  noval: { at: ring(9, 11.89, -54, 36), d: 1.02 }, iv12: { at: ring(10, 11.9, -63, 34), d: 1 },
  // Small 6-pin base: the two heater pins are thicker (.156 in) than the others (.125 in).
  ux6: { at: ring(6, 19.05, -60, 60), d: 3.18 },
  // Turned the way their data sheets show the front: DR2000 with pin 3 there, EM80 with pin 1, EM84 with pin 7, ZM1030 and ZM1040 with pin 8.
  novdr: { at: ring(9, 11.89, -162, 36), d: 1.02 }, dr21: { at: ring(9, 5.84, -162, 36), d: 0.5 }, nov1: { at: ring(9, 11.89, -90, 36), d: 1.02 }, nov7: { at: ring(9, 11.89, 54, 36), d: 1.02 }, nov8: { at: ring(9, 11.89, 18, 36), d: 1.02 },
  b13b8: { at: ring(13, 16.65, 90, 360 / 14), d: 1 }, octal7: { at: ring(8, 17.45, -67.5, 45).filter((_, i) => i !== 5), d: 2.36 },
  // 13 leads on Ø9.53, 14 places: the gap at the back (ZM1080: 8° off it), or 128.6° round from the front (ZM1170; ZM1230 hangs).
  p13: { at: ring(13, 9.53, 90 + 360 / 14, 360 / 14), d: 0.45 }, p1080: { at: ring(13, 9.53, 82 + 360 / 14, 360 / 14), d: 0.45 }, p1170: { at: ring(13, 9.53, 38.6 + 360 / 14, 360 / 14), d: 0.45 }, p1230: { at: ring(13, 9.53, 141.4 + 360 / 14, 360 / 14), d: 0.45 },
  // Philips ZM1000: a 2.54 mm grid 0.4 mm off the middle towards the front; Philips ZM1162, places measured on the drawing.
  zm10: { at: [...mirror([[1.27, 5.08], [1.27, 2.54], [1.27, 0], [3.81, 2.54], [3.81, 0]])].map(([x, y]): Pt => [x, +(y - 0.4).toFixed(2)]), d: 0.6 },
  zm1162: { at: [...mirror([[6.9, 5.1], [6.9, 0], [4.4, 9.1], [0, 10]]), [-1.7, 5.7], [-1.7, -5.7]], d: 1 },
  // Burroughs bulletins 1132C and 1144: two rows 2.29 mm apart, six and five or six leads, and one on either side.
  b5750: { at: [...[-1.143, 1.143].flatMap(x => [0, 1, 2, 3, 4, 5].map((i): Pt => [x, +(5.715 - 2.286 * i).toFixed(3)])), [-3.607, -1.6], [3.607, -1.6]], d: 0.39 },
  b5855: { at: [...[-1.143, 1.143].flatMap(x => [0, 1, 2, 3, 4, 5].filter(i => x > 0 || i !== 2).map((i): Pt => [x, +(5.715 - 2.286 * i).toFixed(3)])), [-3.607, -1.6], [3.607, -1.6]], d: 0.39 },
  // B-5440: 14 pins 21.5° apart on Ø.450 in; Raytheon CK8754: ten on Ø.500 in round four on Ø.212 in.
  b5440: { at: ring(14, 11.43, -90 + 40.25, 21.5), d: 0.76 }, ck8754: { at: [...ring(10, 12.7, -72, 36), ...ring(4, 5.38, 45, 90)], d: 1.02 },
  // ИН-17: twelve places 2.5 mm apart, one lead cut off.
  in17: { at: mirror([[2.75, 1.25], [2.75, 3.75], [1.25, 5.5]]).slice(1), d: 0.45 },
  // ИН-9 (cathode in the middle) and ИН-13: leads in line along the pinched foot; МТХ-90: across its pinched end.
  in9: { at: [[0, 0], [2.4, 0]], d: 0.5 }, in13: { at: [[-2.4, 0], [0, 0], [2.4, 0]], d: 0.5 }, mtx90: { at: [[-3, 0], [0, 0], [3, 0]], d: 0.5 },
  // 1Е4А-В: eight places on Ø4.75 with the gap in front; leads 1, 3 and 4 are cut off at the glass.
  e4a: { at: [0, 135, 180, 225].map(a => ring(1, 4.75, a, 0)[0]), d: 0.4 },
  iv21: { at: ring(19, 8.8, -90 + 9.6, 340.8 / 18), d: 0.4 },
  in20: { at: [[-2.5, 6], [2.5, 6], [-2.5, 0], [2.5, 1.5], [-2.5, -3], [2.5, -3], [0, -6]], d: 0.5 }, in26: { at: [[-5.4, 0], [-2.5, 0], [0.8, 0], [0.8, 2.2], [3.4, 0]], d: 0.5 },
  dip16: { at: [-3.81, 3.81].flatMap(x => Array.from({ length: 8 }, (_, i): Pt => [x, +(8.89 - 2.54 * i).toFixed(2)])), d: 0.5 },
};
const PINS = new Map<string, Pins>(Object.entries(BASES));
/** A base's name, or "count/places@circle*wire" ("13/14@5.2*0.4"; "1,7,8/14@5.2*0.4" = only those places). */
function pinsOf(text: string): Pins {
  let p = PINS.get(text);
  if (!p) {
    const m = /^([\d,]+)\/(\d+)@([\d.]+)\*([\d.]+)$/.exec(text)!, all = +m[2], full = ring(all, +m[3], m[1] === m[2] ? -90 + 180 / all : -90 + 360 / all, 360 / all);
    p = { at: m[1].includes(",") ? m[1].split(",").map(i => full[+i - 1]) : full.slice(0, +m[1]), d: +m[4] };
    PINS.set(text, p);
  }
  return p;
}
export const pinCount = (kind: IndicatorKind, size: string) => PIN_ROWS.get(INDICATOR_TABLES[kind][size].x) ? pinsOf(PIN_ROWS.get(INDICATOR_TABLES[kind][size].x)!).at.length : 0;

// ---- Tables ----

const PIN_ROWS = new Map<Record<string, number>, string>();
/**
 * Rows "name | other names | source | sizes… | pins". A source ending in "~" gives no pin places (they are drawn). Sizes in
 * inches end in a double quote. 0 = the tube has no such part. `ShowD` (worked out) = how far the bottom of the figure lies from the axis or the seat.
 */
const rows = (cols: string[], show: "front" | "top" | "round" | "none", text: string): Record<string, PRow> => Object.fromEntries(text.trim().split("\n").map(line => {
  const c = line.split("|").map(s => s.trim()), [name, also, src] = c, num = (s: string) => (s.endsWith('"') ? Math.round(parseFloat(s) * 2540) / 100 : +s);
  const x = Object.fromEntries(cols.map((q, i) => [q, num(c[3 + i])]));
  // A part a tube lacks keeps a size of its own, so its suppressed sketch is whole when another size is chosen.
  for (const [has, size, v] of [["StubL", "StubDia", 4], ["SideTip", "TipZ", 10], ["KeyL", "KeyDia", 8]] as const) if (x[has] === 0) x[size] = v;
  if (show === "front") x.ShowD = +(Math.sqrt((x.Dia / 2) ** 2 - (x.ShowW / 2) ** 2) - Math.min(0.3, 0.03 * x.Dia)).toFixed(3);
  if (show === "top" || show === "round") {
    // The dome falls away towards the figure's corners, or the rim of a round screen or ring of spots.
    const q = DOME * x.Dia, r = (show === "top" ? Math.hypot(x.ShowW, x.ShowH) / 2 : x.ShowH / 2 + 0.7) - (x.Dia / 2 - q);
    x.ShowD = +(x.SeatedH - (r > 0 ? q - Math.sqrt(q * q - r * r) : 0) - 0.3).toFixed(3);
  }
  if (c[3 + cols.length]) PIN_ROWS.set(x, c[3 + cols.length]);
  return [name, { d: x.Dia ?? x.BodyW, x, ...(also ? { also } : {}), src: src.replace(/~$/, ""), ...(src.endsWith("~") ? { loose: true as const } : {}) }];
}));
/** Rounding of the end of a tube read from the end, and of a side-read tube's shoulder, as shares of its diameter. */
const DOME = 0.3, SHOULDER = 0.25;
const SIDE = ["Dia", "BodyH", "SeatedH", "PinL", "ShowW", "ShowH", "ShowZ"];

export const INDICATOR_TABLES: Record<IndicatorKind, Record<string, PRow>> = {
  // Tubes read from the side: glass up to its shoulder, tip; the figure's width, height and lower edge.
  nixs: rows([...SIDE, "StubDia", "StubL"], "front", `
    IN-8 | ИН-8 | Handbook 1985 | 19 | 45 | 55 | 7 | 10 | 18 | 14 | 0 | 0 | rsh27
    IN-8-2 | ИН-8-2 | Handbook 1985, footprints | 19 | 45 | 55 | 35 | 10 | 18 | 14 | 0 | 0 | 12/13@9.5*0.5
    IN-14 | ИН-14 | Handbook 1985, footprints | 19 | 45 | 54.5 | 35 | 10 | 18 | 14.5 | 0 | 0 | 13/13@11.5*0.5
    IN-16 | ИН-16 | Handbook 1985, footprints | 13 | 37 | 45 | 35 | 7.5 | 13 | 11 | 0 | 0 | 13/13@7.5*0.5
    IN-18 | ИН-18 | Handbook 1985 | 32 | 75 | 75 | 7 | 20 | 40 | 13 | 7.5 | 11 | rsh31
    IN-19A | ИН-19А | Handbook 1985~ | 19 | 45 | 55 | 35 | 10 | 18 | 14.5 | 0 | 0 | 1,3,4,5,7,9,10,11,13/14@11.5*0.5
    IN-19B | ИН-19Б | Handbook 1985~ | 19 | 45 | 55 | 35 | 10 | 18 | 14.5 | 0 | 0 | 1,3,4,5,7,9,10,11,13/14@11.5*0.5
    IN-19V | ИН-19В | Handbook 1985~ | 19 | 45 | 55 | 35 | 10 | 18 | 14.5 | 0 | 0 | 1,3,4,5,7,9,10,11,13/14@11.5*0.5
    IN-23 | ИН-23 | Handbook 1985~ | 19 | 44.5 | 54.5 | 35 | 12 | 18 | 17 | 0 | 0 | 14/14@11.5*0.5
    ZM1000 | | Philips ZM1000 | 19 | 35.5 | 42.5 | 7 | 8.5 | 14 | 12.8 | 0 | 0 | zm10
    ZM1010 | | Philips ZM1010 | 19 | 32 | 38.1 | 7 | 8.5 | 14 | 12.8 | 0 | 0 | zm10
    ZM1030 | ZM1032 | Philips ZM1030 | 22.2 | 42 | 49.2 | 6.4 | 8 | 15.5 | 13.5 | 0 | 0 | nov8
    ZM1040 | ZM1042 | Philips ZM1040 | 30 | 62 | 62 | 6.25 | 19 | 31 | 14.5 | 4.5 | 3 | b13b8
    ZM1080 | ZM1082 | Philips ZM1080 | 19 | 40 | 47.5 | 38 | 8 | 13 | 14.5 | 0 | 0 | p1080
    ZM1170 | ZM1172 | Philips ZM1170 | 19 | 40 | 47.5 | 38 | 8.5 | 15.5 | 13.75 | 0 | 0 | p1170
    ZM1174 | ZM1175, ZM1176, ZM1177 | Philips ZM1174 | 19 | 40 | 47.5 | 38 | 8.5 | 15.5 | 13.75 | 0 | 0 | p1170
    ZM1210 | ZM1212 | Telefunken ZM1210 | 19 | 40 | 47.5 | 38 | 8.5 | 15.5 | 11.7 | 0 | 0 | p13
    ZM1230 | ZM1232 | Philips ZM1230 | 19 | 40 | 47.5 | 38 | 8.5 | 15.5 | 13.75 | 0 | 0 | p1230
    XN1 | XN3 | Lorenz XN1 | 19 | 40 | 47.6 | 38 | 8 | 13.5 | 13 | 0 | 0 | b11
    Z566M | Z5660M | RFT catalogue 1971 | 29.2 | 54 | 62 | 7 | 18 | 30 | 14.5 | 0 | 0 | b13b8
    Z568M | Z5680M | RFT catalogue 1971 | 50 | 91 | 100 | 7 | 30 | 50 | 20 | 0 | 0 | b17
    Z570M | Z5700M | RFT catalogue 1971 | 19 | 40 | 47.6 | 38 | 8 | 13 | 14.5 | 0 | 0 | p13
    Z573M | Z5730M, Z574M, Z5740M | RFT catalogue 1971 | 19 | 40 | 47.6 | 38 | 8 | 13 | 14.5 | 0 | 0 | p13
    Z580M | Z5800M, Z581M, Z5810M | RFT catalogue 1971 | 19 | 40 | 47.6 | 38 | 8 | 13 | 14.5 | 0 | 0 | p13
    Z870M | Z8700M | RFT catalogue 1971 | 22.2 | 42 | 49.2 | 7 | 8 | 13 | 14.5 | 0 | 0 | nov8
    B-5440 | B-5441 | Burroughs bulletin 1104D | .75" | 1.5" | 1.5" | .25" | 8.5 | .61" | .465" | 0 | 0 | b5440
    B-5440A | B-5441A | Burroughs bulletin 1104D | .75" | 1.6" | 1.8" | .25" | 8.5 | .61" | .465" | 0 | 0 | b5440
    B-5750 | | Burroughs bulletin 1132C | .53" | 1.1" | 1.37" | 1.4" | 7 | .515" | .362" | 0 | 0 | b5750
    B-5750S | | Burroughs bulletin 1132C | .53" | 1.1" | 1.37" | .175" | 7 | .515" | .362" | 0 | 0 | b5750
    B-5855 | | Burroughs bulletin 1144 | .51" | 1" | 1.22" | 2" | 7 | .51" | .29" | 0 | 0 | b5855
    B-5855S | | Burroughs bulletin 1144 | .51" | 1" | 1.22" | .175" | 7 | .51" | .29" | 0 | 0 | b5855
    B-8971 | | Burroughs bulletin 1141A | 1.15" | 2.75" | 3.1" | .245" | 21 | 1.44" | 1.01" | 0 | 0 | b17a
    B-7971 | | Burroughs bulletin 1141A | 2.065" | 4.55" | 4.55" | .3" | 38 | 2.5" | 1.18" | 8 | .4" | b17
    CK8754 | CK1916, CK1917, CK1918 | Raytheon CK8754 | .75" | 1.6" | 1.8" | .25" | 8.5 | .61" | .465" | 0 | 0 | ck8754
    CD66 | | Rodan catalogue | 19 | 40 | 47.6 | 33 | 9 | 16 | 14.5 | 0 | 0 | 12/12@9.4*0.5
    CD78 | GR-115 | Rodan catalogue | 13 | 30.5 | 37 | 45 | 5.5 | 9.5 | 10.15 | 0 | 0 | 12/12@7*0.4
    CD82 | GR-113 | Rodan catalogue | 13 | 30.5 | 37 | 45 | 5.5 | 9.5 | 10.15 | 0 | 0 | 12/12@7*0.4
    GR-111a | | Rodan catalogue | 16 | 33.5 | 39 | 33 | 7 | 12 | 12 | 0 | 0 | 13/14@9.4*0.5`),
  // Tubes read from the end: round glass.
  nixt: rows(["Dia", "SeatedH", "PinL", "ShowW", "ShowH", "StubDia", "StubL", "SideTip", "TipZ"], "top", `
    IN-2 | ИН-2 | Handbook 1985 | 19 | 33 | 7 | 5.5 | 9 | 0 | 0 | 3 | 16 | rsh27
    IN-4 | ИН-4 | Handbook 1985 | 31 | 35 | 7 | 10 | 17 | 7.5 | 11 | 0 | 0 | rsh31
    IN-5A | ИН-5А | Handbook 1985 | 19 | 35 | 7 | 5.5 | 9 | 0 | 0 | 3 | 19 | rsh27
    IN-5B | ИН-5Б | Handbook 1985 | 19 | 35 | 7 | 5.5 | 9 | 0 | 0 | 3 | 19 | rsh27
    IN-7 | ИН-7, ИН-7А, ИН-7Б, IN-7A, IN-7B | Handbook 1985 | 31 | 35 | 7 | 10 | 16 | 7.5 | 10 | 0 | 0 | rsh31
    ZM1020 | ZM1022, Z520M | Philips ZM1020 | 30 | 26.5 | 6.25 | 10 | 15.5 | 4.5 | 3 | 0 | 0 | b13b
    ZM1021 | ZM1023 | Philips ZM1021 | 30 | 26.5 | 6.25 | 10 | 15.5 | 4.5 | 3 | 0 | 0 | b13b
    Z510M | | Philips Z510M | 30 | 26.5 | 6.25 | 10 | 15.5 | 4.5 | 3 | 0 | 0 | b13b
    Z560M | Z5600M | RFT catalogue 1971 | 30.1 | 26.5 | 7 | 10 | 15.5 | 0 | 0 | 0 | 0 | b13b
    Z561M | Z5610M | RFT catalogue 1971 | 30.1 | 26.5 | 7 | 10 | 15.5 | 0 | 0 | 0 | 0 | b13b
    GR10M | | Ericsson GR10M | 30 | 26.5 | 7 | 10 | 15.5 | 0 | 0 | 0 | 0 | b13b
    GN4 | | ITT GN4 | 27.5 | 28.6 | 6.4 | 10.16 | 15.49 | 0 | 0 | 0 | 0 | b13b
    QS30-1 | | SJ 1123-76 | 30 | 27.5 | 7 | 10 | 15.5 | 0 | 0 | 0 | 0 | b13b
    6844A | B5031, 8037 | Burroughs catalogue 616 | 1.08" | 1.125" | .25" | 9.5 | .61" | 0 | 0 | 0 | 0 | b13b
    B5092 | | Burroughs catalogue 616 | 1.08" | 1.125" | .25" | 9.5 | .61" | 0 | 0 | 0 | 0 | b13b
    B5093 | | Burroughs B5093 | 1.08" | 1.124" | .256" | 9.5 | .61" | 0 | 0 | 0 | 0 | b13b
    7153 | B6033, B6091 | Burroughs catalogue 616 | 1.35" | 1.212" | .3" | 12.5 | .808" | 0 | 0 | 0 | 0 | b13b
    7009 | B4021, B4032, B4081 | Burroughs catalogue 616 | .65" | .925" | .25" | 5 | .31" | 0 | 0 | 0 | 0 | b11
    7977 | | Burroughs catalogue 616 | .68" | .94" | .25" | 5 | .31" | 0 | 0 | 0 | 0 | b11
    B8091 | | Burroughs catalogue 616 | 2.06" | 1.98" | .3" | 21 | 1.375" | 0 | 0 | 0 | 0 | b17
    B7094 | | Burroughs catalogue 616 | 3.1" | 2.35" | .3" | 31 | 2" | 0 | 0 | 0 | 0 | b17
    CD13 | CD-101, CD13a | Rodan catalogue | 16.5 | 23 | 6.35 | 5 | 8 | 0 | 0 | 0 | 0 | b11
    CD24 | CD-102 | Rodan catalogue | 27.5 | 27.5 | 7.5 | 10 | 16 | 0 | 0 | 0 | 0 | b13b`),
  // Read from the end, the glass flattened on two sides so that figures stand close together.
  nixr: rows(["Dia", "FlatW", "SeatedH", "PinL", "ShowW", "ShowH", "StubDia", "StubL"], "top", `
    IN-12A | ИН-12А | Handbook 1985 | 31 | 21 | 28 | 7 | 10.5 | 18 | 4.5 | 6.5 | rsh31a
    IN-12B | ИН-12Б | Handbook 1985 | 31 | 21 | 28 | 7 | 10.5 | 18 | 4.5 | 6.5 | rsh31a
    IN-15A | ИН-15А | Handbook 1985 | 31 | 21 | 28 | 7 | 10.5 | 18 | 4.5 | 6.5 | rsh31a
    IN-15B | ИН-15Б | Handbook 1985 | 31 | 21 | 28 | 7 | 10.5 | 18 | 4.5 | 6.5 | rsh31a
    IN-17 | ИН-17 | Handbook 1985, footprints | 20 | 14 | 22 | 35 | 5.5 | 9 | 4 | 5 | in17
    ZM1162 | | Philips ZM1162~ | 25.9 | 20 | 22.9 | 6.1 | 9.5 | 15.5 | 0 | 0 | zm1162
    CD25 | | Rodan catalogue~ | 30 | 22 | 31 | 7 | 11.5 | 19 | 0 | 0 | zm1162
    CD43 | | Rodan catalogue~ | 27.5 | 20.5 | 24.5 | 7.5 | 10 | 16 | 0 | 0 | zm1162`),
  // With a plastic base, read from the end or from the side.
  nixbt: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "PinL", "KeyDia", "KeyL", "ShowW", "ShowH"], "top", `
    IN-1 | ИН-1 | Handbook 1985 | 30 | 35 | 17 | 50 | 12 | 8 | 15 | 10 | 17 | rsh19
    CD11 | CD14 | Rodan catalogue | 30 | 32 | 15 | 32 | 11 | 10 | 13.5 | 12 | 19 | cd14
    CD12 | | Rodan catalogue | 51 | 55 | 24 | 63 | 12 | 14 | 14 | 21 | 35 | duodecal
    CD27 | | Rodan catalogue | 72 | 76 | 24 | 73 | 12 | 14 | 13 | 32 | 54 | duodecal`),
  nixbs: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "PinL", "KeyDia", "KeyL", "ShowW", "ShowH", "ShowZ"], "front", `
    CD47 | GR-414 | Rodan catalogue | 72 | 76 | 32 | 206 | 12 | 14 | 14 | 45 | 135 | 43.5 | duodecal
    CD94 | GR-211 | Rodan catalogue | 30 | 32 | 15 | 66 | 11 | 10 | 13 | 20 | 35 | 24 | cd14
    CD95 | GR-311 | Rodan catalogue | 51 | 55 | 28 | 130 | 12 | 14 | 15 | 32 | 70 | 41 | duodecal`),
  // A glowing column along the tube: its length and lower end.
  nixbar: rows(["Dia", "FootDia", "FootT", "FootH", "BodyH", "SeatedH", "PinL", "ShowW", "ShowH", "ShowZ"], "front", `
    IN-9 | ИН-9 | TEC, IN-9 drawing | 9 | 11 | 3.5 | 7 | 128 | 135 | 55 | 1.5 | 100 | 14 | in9
    IN-13 | ИН-13 | Handbook 1985 | 9.5 | 11 | 3.5 | 7 | 155 | 160 | 65 | 1.5 | 100 | 28 | in13`),
  nixbox: { ...rows(["BodyW", "BodyT", "BodyH", "SeatedH", "PinL", "TopPins", "SideTip", "TipZ", "ShowW", "ShowH", "ShowZ"], "none", `
    IN-20 | ИН-20 | Handbook 1985~ | 16 | 25 | 188 | 200 | 35 | 0 | 0 | 0 | 2 | 140 | 24 | in20
    IN-26 | ИН-26 | Handbook 1985~ | 16 | 11 | 145 | 145 | 32 | 32 | 9 | 72.5 | 2 | 100 | 22.5 | in26`) },
  numit: rows(SIDE, "front", `
    IV-9 | ИВ-9 | Handbook 1985 | 10.8 | 28 | 35 | 30 | 6 | 16 | 7.3 | 14/14@5.2*0.4
    IV-13 | ИВ-13 | Handbook 1985 | 22 | 48 | 56 | 7 | 12 | 23 | 4.7 | noval
    IV-14 | ИВ-14 | Handbook 1985 | 22 | 48 | 56 | 7 | 12.2 | 22 | 5 | noval
    DR2000 | DR2010, DR2020, DR2030 | RCA NUM-421 | .8" | 1.4" | 1.625" | .25" | .35" | .6" | .415" | novdr
    DR2100 | DR2110, DR2120, DR2130, DR2200, DR2210, DR2220, DR2230 | RCA NUM-421 | .485" | 1.2" | 1.45" | .25" | .23" | .4" | .44" | dr21
    DA-1300 | | Nadler DA-1300 | 13 | 31 | 38 | 50 | 6.5 | 12 | 10 | 9/10@7.1*0.4`),
  minitron: rows(["BodyW", "BodyL", "BodyT", "PinL", "ShowW", "ShowH"], "none", `
    3015F | 3015G | Minitron 3015F | .45" | .87" | .24" | .12" | .2" | .36" | dip16`),
  vfd: rows(SIDE, "front", `
    IV-1 | ИВ-1 | Handbook 1985 | 10.8 | 29 | 36 | 35 | 4 | 1 | 14 | 1,7,8,10,13/14@5.2*0.4
    IV-2 | ИВ-2 | Handbook 1985 | 10.8 | 29 | 36 | 35 | 5.9 | 8.6 | 10 | 13/14@5.2*0.4
    IV-3 | ИВ-3 | Handbook 1985 | 10.8 | 29 | 36 | 35 | 5.9 | 8.6 | 10 | 13/14@5.2*0.4
    IV-3A | ИВ-3А | Handbook 1985 | 10.8 | 29 | 36 | 35 | 5.9 | 8.6 | 10 | 11/12@5.2*0.4
    IV-4 | ИВ-4 | Handbook 1985 | 19 | 42 | 50 | 35 | 12 | 18 | 13 | 21/22@11.8*0.5
    IV-6 | ИВ-6 | Handbook 1985 | 13 | 34.5 | 42.5 | 35 | 6.9 | 11.2 | 12 | 12/12@7.7*0.5
    IV-11 | ИВ-11 | Handbook 1985 | 22.5 | 50 | 60 | 35 | 14.6 | 21 | 14.2 | 11/12@12*0.5
    IV-12 | ИВ-12 | Handbook 1985 | 22.5 | 50 | 60 | 7 | 14.6 | 21 | 17.2 | iv12
    IV-17 | ИВ-17 | Handbook 1985 | 19 | 42 | 50 | 35 | 12 | 18 | 13 | 21/22@11.8*0.5
    LD8035 | D-8035-E | NEC LD8035 | 8 | 23.5 | 32 | 28 | 2.7 | 5 | 9.7 | 12/12@4*0.35`),
  vfdm: rows(SIDE, "front", `
    IV-18 | ИВ-18 | Handbook 1985~ | 19 | 106 | 115 | 42 | 11 | 84 | 12 | 21/22@13*0.5
    IV-21 | ИВ-21 | Handbook 1985 | 15 | 62 | 68 | 42 | 5.65 | 41.2 | 10.6 | iv21`),
  vfdr: rows(["Dia", "FlatW", "SeatedH", "PinL", "ShowW", "ShowH", "StubDia", "StubL"], "top", `
    IV-22 | ИВ-22, ИВ-22А, IV-22A | Handbook 1985 | 32 | 22 | 27 | 7 | 9.84 | 18 | 4.5 | 11 | iv22`),
  // Counting tubes read from the end: ShowH = the circle the glowing spot goes round on (drawn).
  dekb: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "PinL", "KeyDia", "KeyL", "ShowH"], "round", `
    A-101 | А-101 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 14 | 14 | 18 | rsh30
    A-102 | А-102 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 14 | 14 | 18 | rsh30
    A-103 | А-103 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 14 | 14 | 18 | rsh30
    A-106 | А-106 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 14 | 14 | 18 | rsh30
    OG-3 | ОГ-3 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 8 | 14 | 18 | octal
    OG-4 | ОГ-4 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 8 | 14 | 18 | octal
    OG-7 | ОГ-7 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 8 | 14 | 18 | octal
    OG-8 | ОГ-8 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 8 | 14 | 18 | octal
    OG-9 | ОГ-9 | Handbook 1985 | 31 | 34 | 25 | 62 | 12 | 8 | 14 | 18 | octal
    GC10B | GC10B/S, CV2271 | Ericsson GC10B | 29.5 | 29.85 | 26 | 88.5 | 11 | 7.9 | 14.75 | 17 | octal
    GC10D | CV5143 | Ericsson GC10D | 29.5 | 29.85 | 26 | 88.5 | 11 | 7.9 | 14.75 | 17 | octal
    GS10C | GS10C/S, CV2325 | Ericsson GS10C | 33.1 | 36 | 18 | 70.5 | 12 | 9 | 21.5 | 19 | duodecal
    Z303C | | Philips Z303C | 29.5 | 30 | 18 | 87.5 | 11 | 7.9 | 14 | 17 | octal
    Z502S | | Philips Z502S | 33 | 36 | 18 | 70.5 | 12 | 9 | 20 | 19 | duodecal
    6476 | | Sylvania 6476 | 1.41" | 1.466" | 26 | 3" | 12 | .25" | .785" | 21 | duodecal
    6482 | | Sylvania 6482 | 1.16" | 1.28" | 22 | 2.562" | 11 | 7.9 | .563" | 17 | octal`),
  dekg: rows(["Dia", "SeatedH", "PinL", "StubDia", "StubL", "SideTip", "TipZ", "ShowH"], "round", `
    A-107 | А-107 | Handbook 1985 | 19 | 31 | 7 | 0 | 0 | 6 | 13.75 | 11 | rsh27c
    A-108 | А-108 | Handbook 1985 | 19 | 31 | 7 | 0 | 0 | 6 | 13.75 | 11 | rsh27c
    A-109 | А-109 | Handbook 1985 | 19 | 31 | 7 | 0 | 0 | 6 | 13.75 | 11 | rsh27c
    A-110 | А-110 | Handbook 1985~ | 22.5 | 41 | 50 | 0 | 0 | 6.5 | 14 | 13 | 13/13@12*0.5
    A-201 | А-201 | Handbook 1985 | 30 | 37 | 7 | 7.5 | 10 | 0 | 0 | 18 | rsh31
    Z562S | | RFT data sheet 1965 | 30.1 | 53.1 | 7 | 0 | 0 | 0 | 0 | 18 | b13b
    ZM1050 | Z550M | Philips ZM1050 | 30 | 26.5 | 6.25 | 4.5 | 3 | 0 | 0 | 22.5 | b13b`),
  e1t: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "PinL", "KeyDia", "KeyL", "ShowW", "ShowH", "ShowZ"], "front", `
    E1T | | Philips E1T | 37 | 37 | 20 | 70 | 11 | 14 | 13 | 25 | 23 | 28.5 | duodecal`),
  // Tuning eyes read from the end, on a base: ShowH = the round screen (drawn).
  eyeb: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "PinL", "KeyDia", "KeyL", "ShowH"], "round", `
    6E5C | 6Е5С, 6E5S | K&L fig. 5Ц | 30 | 33 | 22 | 87 | 11 | 8 | 14 | 20 | octal
    EM34 | 6CD7 | Philips EM34 | 28 | 28 | 16 | 76 | 11 | 8 | 14 | 20 | octal
    EM71 | | Lorenz EM71 | 29.4 | 31.3 | 12 | 55 | 10 | 6.7 | 14 | 20 | loctal
    6E5 | | RCA 6E5 | 1.1875" | 1.165" | 20.5 | 3.5625" | .625" | 0 | 0 | 20 | ux6
    6U5 | 6G5 | Tung-Sol 6U5 | 1.1875" | 1.165" | 20.5 | 3.5625" | .625" | 0 | 0 | 20 | ux6
    6AF6-G | 6AF6G | RCA 6AF6-G | 1.1875" | 1.3125" | 14 | 1.75" | 11 | 7.9 | .5625" | 20 | octal7
    6AL7-GT | 6AL7GT | GE 6AL7-GT | 1.1875" | 1.28125" | 21 | 2.5" | 11 | 7.9 | .5625" | 20 | octal`),
  eye9: rows(SIDE, "front", `
    EM80 | 6BR5 | Tesla EM80 | 22.2 | 52.3 | 60.3 | 7 | 15 | 21 | 21.7 | nov1
    EM81 | 6DA5 | Tesla EM81 | 22.2 | 52 | 60.4 | 7 | 17.5 | 19 | 25 | nov1
    EM84 | 6FG6 | Tesla EM84 | 22.2 | 56 | 63 | 7 | 8 | 32 | 10 | nov7
    EM87 | 6HU6 | Mazda EM87 | 22.2 | 56 | 65.8 | 7.14 | 8 | 32.6 | 12 | nov7
    EMM801 | | AEG EMM801 | 22.2 | 52 | 60.3 | 7 | 10 | 32 | 11 | nov7
    6E1P | 6Е1П | K&L fig. 16П | 22.5 | 57 | 65 | 7 | 15 | 21 | 21.7 | nov1
    6E2P | 6Е2П | K&L fig. 16П | 22.5 | 57 | 65 | 7 | 8 | 32 | 10 | nov7
    6E3P | 6Е3П | K&L fig. 16П | 22.5 | 57 | 65 | 7 | 8 | 32 | 10 | nov7`),
  eyes: rows(SIDE, "front", `
    DM71 | | Philips DM71 | 10.15 | 36.8 | 44.5 | 5 | 1.5 | 17 | 8.5 | 8/9@6*0.45
    DM160 | | Philips DM160~ | 5.5 | 23 | 28 | 38 | 2.5 | 10 | 6.5 | 4/4@2.8*0.4
    6977 | | Tung-Sol 6977~ | .22" | 23.5 | 1.1" | 1.5" | 2.5 | .4" | .25" | 4/4@2.8*0.41
    1E4A | 1Е4А, 1Е4А-В, 1E4A-V | 1E4A-V passport | 7.2 | 33.5 | 36 | 95 | 3 | 12 | 7 | e4a`),
  neon: rows(SIDE, "front", `
    IN-3 | ИН-3 | IN-3 passport 1972~ | 6.8 | 24 | 27 | 35 | 2 | 6 | 9 | 2/2@3*0.5
    MTX-90 | МТХ-90, MTH-90 | TEC, MTX-90 drawing | 12 | 37 | 37 | 5 | 4 | 8 | 12 | mtx90
    NE-2 | A1A | CML catalogue~ | .244" | 23 | 1" | 1" | 2 | 6 | 6 | 2/2@2.5*0.5
    NE-2E | A9A, NE-2V, A2B | CML catalogue~ | .244" | 17 | .75" | 1" | 2 | 6 | 5 | 2/2@2.5*0.5
    NE-2H | C2A, NE-2U, A3C | CML catalogue~ | .244" | 17 | .75" | 1" | 2 | 6 | 5 | 2/2@2.5*0.5
    A1C | A1B, A1D | CML catalogue~ | .244" | 11 | .5" | 1" | 2 | 5 | 3.5 | 2/2@2.5*0.5
    NE-38 | 1MH, 2ML | CML catalogue~ | .156" | 8.5 | .395" | 1" | 1.2 | 3.5 | 3 | 2/2@1.8*0.4`),
};

// ---- Cards ----

/** Kind, card label, name in the designation, the size it starts with. */
export const INDICATOR_KINDS: [IndicatorKind, string, string, string][] = [
  ["nixs", "Nixie, read from the side", "Nixie tube", "IN-14"], ["nixt", "Nixie, read from the end", "Nixie tube", "ZM1020"], ["nixr", "Nixie, read from the end, flat sides", "Nixie tube", "IN-12A"],
  ["nixbt", "Nixie on a base, read from the end", "Nixie tube", "IN-1"], ["nixbs", "Nixie on a base, read from the side", "Nixie tube", "CD47"],
  ["nixbar", "Neon bargraph tube", "Bargraph tube", "IN-13"], ["nixbox", "Neon dot scale, flat tube", "Bargraph tube", "IN-26"],
  ["vfd", "VFD tube, one digit", "VFD tube", "IV-11"], ["vfdm", "VFD tube, many digits", "VFD tube", "IV-18"], ["vfdr", "VFD tube, read from the end", "VFD tube", "IV-22"],
  ["numit", "Filament digit tube", "Filament digit tube", "IV-9"], ["minitron", "Filament digit, DIP case", "Filament digit", "3015F"],
  ["dekb", "Dekatron on a base", "Dekatron", "OG-4"], ["dekg", "Dekatron, glass base", "Dekatron", "A-107"], ["e1t", "Counter tube E1T", "Counter tube", "E1T"],
  ["eye9", "Tuning eye, noval, read from the side", "Tuning eye", "EM84"], ["eyeb", "Tuning eye on a base, read from the end", "Tuning eye", "6E5C"], ["eyes", "Tuning eye, subminiature", "Tuning eye", "DM160"],
  ["neon", "Neon lamp with leads", "Neon lamp", "NE-2"],
];
export const isIndicatorKind = (k: string): k is IndicatorKind => k in INDICATOR_TABLES;
const TOP: IndicatorKind[] = ["nixt", "nixr", "nixbt", "vfdr", "dekb", "dekg", "eyeb", "minitron"];
const GLOW: Partial<Record<IndicatorKind, Tone>> = { vfd: "green", vfdm: "green", vfdr: "green", eye9: "green", eyeb: "green", eyes: "green", e1t: "green", numit: "lamp", minitron: "lamp" };
/** Kinds whose ShowH is the drawing's and one figure high. */
const FIGURE: IndicatorKind[] = ["nixs", "nixt", "nixr", "nixbt", "nixbs", "numit", "minitron", "vfd", "vfdr"];

/** What the panel says a tube needs and where it is read, as texts with values: [key, values]. */
export function indicatorNeeds(kind: IndicatorKind, r: PRow): [string, Record<string, string | number>][] {
  const x = r.x, out: [string, Record<string, string | number>][] = [], mm = (v: number) => +v.toFixed(1), pins = pinsOf(PIN_ROWS.get(x)!);
  if (kind === "minitron") return [["Read from above: figure {h} mm high.", { h: mm(x.ShowH) }], ["Fits a 16-pin DIP socket or solders in.", {}]];
  if (TOP.includes(kind)) out.push(FIGURE.includes(kind) ? ["Read from the end: figure {h} mm high.", { h: mm(x.ShowH) }] : ["Read from the end.", {}]);
  else if (FIGURE.includes(kind)) out.push(["Read from the side: figure {h} mm high, its middle {z} mm above the base.", { h: mm(x.ShowH), z: mm(x.ShowZ + x.ShowH / 2) }]);
  else out.push(["Read from the side: lit area {h} mm long, from {z} mm above the base.", { h: mm(x.ShowH), z: mm(x.ShowZ) }]);
  if ((x.PinL >= 14 || kind === "neon") && !x.BaseDia) out.push(["Leads: {n}, soldered in, no socket.", { n: pins.at.length + (x.TopPins ? pins.at.length : 0) }]);
  return out;
}

// ---- Solids ----

/** The solids of an indicator tube: the glass and its base, pins below, the coloured mark where it lights up. */
export function indicatorSteps(kind: IndicatorKind, x: Record<string, number>): Step[] {
  const k = (name: string) => K(x, name), Z = n(0), half = (a: E) => mul(a, 0.5), table = INDICATOR_TABLES[kind], glow = GLOW[kind] ?? "neon", D = x.Dia ? k("Dia") : Z;
  // One step for every pattern the kind's tubes have; the others' are off.
  const patterns = [...new Set(Object.values(table).map(r => PIN_ROWS.get(r.x)!))], own = PIN_ROWS.get(x) ?? PIN_ROWS.get(Object.values(table).find(r => Object.keys(x).every(q => r.x[q] === x[q]))?.x ?? {});
  const pins = (z: Step = { name: "Pins", ...down(k("PinL")) }): Step[] => patterns.map(p => ({ ...z, pins: pinsOf(p), tone: "metal", ...(p === own ? {} : { off: true }) }));
  const cyl = (name: string, z: E, l: E, c: E, tone: Tone, extra: Partial<Step> = {}): Step => ({ name, z, l, c, tone, ...extra });
  const has = (name: string): Partial<Step> => (x[name] > 0 ? {} : { off: true });
  const top = k(x.SeatedH ? "SeatedH" : "BodyH");
  /** Glass up to its shoulder with the tip where it was drawn off, left out where the tube has none. */
  const drawnOff = (from = Z): Step[] => [cyl("Glass", from, sub(k("BodyH"), from), D, "glass", { round: mul(D, SHOULDER) }), cyl("Tip", half(k("BodyH")), sub(k("SeatedH"), half(k("BodyH"))), mul(D, 0.24), "glass", { round: mul(D, 0.07), ...(x.SeatedH > x.BodyH ? {} : { off: true }) })];
  const domed = (from = Z): Step => cyl("Glass", from, sub(k("SeatedH"), from), D, "glass", { round: mul(D, DOME) });
  const base = (): Step => cyl("Base", Z, k("BaseH"), k("BaseDia"), "base");
  const key = (): Step => cyl("Key", neg0(k("KeyL")), k("KeyL"), k("KeyDia"), "base", has("KeyL"));
  const stub = (): Step[] => ("StubDia" in x ? [cyl("Stem tip", neg0(k("StubL")), k("StubL"), k("StubDia"), "glass", has("StubL"))] : []);
  // The tip on the side points to the front, away from the figure's top.
  const sideTip = (d = 3.5): Step[] => ("SideTip" in x ? [cyl("Side tip", Z, add(half(x.Dia ? D : k("BodyT")), k("SideTip")), n(d), "glass", { front: true, at: [Z, k("TipZ")], ...has("SideTip") })] : []);
  /** The figure "5", its corners from (0, z0) the middle of its lower edge. */
  const five = (z0: E): [E, E][] => {
    const W = half(k("ShowW")), L = neg0(W), H = k("ShowH"), t = mul(H, 0.11), a = (e: E) => add(z0, e), m0 = sub(half(H), half(t)), m1 = add(half(H), half(t)), Wi = sub(W, t), Li = add(L, t);
    return [[W, a(H)], [L, a(H)], [L, a(m0)], [Wi, a(m0)], [Wi, a(t)], [L, a(t)], [L, z0], [W, z0], [W, a(m1)], [Li, a(m1)], [Li, a(sub(H, t))], [W, a(sub(H, t))]];
  };
  const mark = (to: E): Partial<Step> => ({ name: "Display", neg: true, z: k("ShowD"), l: sub(to, k("ShowD")), tone: glow });
  /** On the side: cut from in front of the glass; on the end: from above it. */
  const frontFive = (): Step => ({ ...mark(D), front: true, poly: five(k("ShowZ")) } as Step);
  const frontBar = (): Step => ({ ...mark(D), front: true, r: [k("ShowW"), k("ShowH")], at: [Z, add(k("ShowZ"), half(k("ShowH")))] } as Step);
  const topFive = (): Step => ({ ...mark(add(k("SeatedH"), n(1))), poly: five(mul(k("ShowH"), -0.5)) } as Step);
  /** Ten places round the end, each a small dimple; one step for every ring the kind's tubes have. */
  const spots = (): Step[] => [...new Set(Object.values(table).map(r => r.x.ShowH))].map(d => ({ ...mark(add(k("SeatedH"), n(1))), pins: { at: ring(10, d, 90, 36), d: 1.4 }, ...(d === x.ShowH ? {} : { off: true }) } as Step));
  switch (kind) {
    case "nixs": return [...drawnOff(), ...stub(), ...pins(), frontFive()];
    case "numit": return [...drawnOff(), ...pins(), frontFive()];
    case "vfd": return [...drawnOff(), ...pins(), frontFive()];
    case "vfdm": case "eye9": case "eyes": case "neon": return [...drawnOff(), ...pins(), frontBar()];
    case "nixt": return [domed(), ...stub(), ...sideTip(), ...pins(), topFive()];
    case "nixr": case "vfdr": {
      const w = half(sub(D, k("FlatW"))), at = mul(add(D, k("FlatW")), 0.25), side = (s: 1 | -1): Step => ({ name: "Flat side", neg: true, z: Z, l: add(k("SeatedH"), n(1)), r: [w, add(D, n(2))], at: [s > 0 ? at : neg0(at), Z], tone: "glass" });
      return [domed(), side(1), side(-1), ...stub(), ...pins(), topFive()];
    }
    case "nixbt": return [base(), domed(sub(k("BaseH"), n(1))), key(), ...pins(), topFive()];
    case "nixbs": case "e1t": return [base(), domed(sub(k("BaseH"), n(1))), key(), ...pins(), kind === "e1t" ? frontBar() : frontFive()];
    // The foot is pinched flat round the leads.
    case "nixbar": return [...drawnOff(half(k("FootH"))), { name: "Foot", z: Z, l: k("FootH"), oval: [k("FootDia"), k("FootT"), mul(k("FootT"), 0.4)], tone: "glass" }, ...pins(), frontBar()];
    case "nixbox": return [{ name: "Glass", z: Z, l: k("BodyH"), r: [k("BodyW"), k("BodyT")], bevel: mul(k("BodyW"), 0.12), tone: "glass" }, { name: "Tips", z: sub(k("BodyH"), n(5)), l: add(sub(top, k("BodyH")), n(5)), pins: { at: [[0, -6], [0, 6]], d: 5 }, tone: "glass", ...(x.SeatedH > x.BodyH ? {} : { off: true }) }, ...sideTip(6), ...pins(),
      { name: "Upper leads", z: k("BodyH"), l: k("TopPins"), pins: BASES.in26, tone: "metal", ...has("TopPins") }, { name: "Display", neg: true, front: true, z: sub(half(k("BodyT")), n(0.3)), l: n(1), r: [k("ShowW"), k("ShowH")], at: [Z, add(k("ShowZ"), half(k("ShowH")))], tone: glow }];
    case "minitron": return [{ name: "Case", z: Z, l: k("BodyT"), r: [k("BodyW"), k("BodyL")], tone: "dark" }, ...pins(), { name: "Display", neg: true, z: sub(k("BodyT"), n(0.3)), l: n(1.3), poly: five(mul(k("ShowH"), -0.5)), tone: glow }];
    case "dekb": return [base(), domed(sub(k("BaseH"), n(1))), key(), ...pins(), ...spots()];
    case "dekg": return [domed(), ...stub(), ...sideTip(), ...pins(), ...spots()];
    // A round screen with the dark cap over the cathode in its middle.
    case "eyeb": return [base(), domed(sub(k("BaseH"), n(1))), key(), ...pins(), { ...mark(add(k("SeatedH"), n(1))), c: k("ShowH") } as Step, cyl("Cathode cap", sub(k("ShowD"), n(1)), add(sub(k("SeatedH"), k("ShowD")), n(1)), mul(k("ShowH"), 0.35), "dark")];
  }
}
const neg0 = (a: E): E => ({ v: -a.v, e: `-(${a.e})` });
