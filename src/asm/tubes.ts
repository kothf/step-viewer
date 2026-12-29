// Toolbox round 4: electron tubes, one card per base, the tubes as its sizes. Sizes are the largest ones the books and
// data sheets allow: "K&L" = Katsnelson, Larionov, "Electron tubes" handbook (1974), outline drawings, ch. 7;
// "RC-30" = RCA Receiving Tube Manual (1975), outlines; else the maker's sheet. `est` = no drawing found, the usual size for
// that base. Pins, bases and the bulb's curves are drawn to look right. Pure.
import { n, add, down, k as K, mul, sub, type E, type PRow, type Step } from "./panelSteps";

export type TubeKind = "tube7" | "tube9" | "tube9c" | "tube8" | "tube8g" | "tube8m" | "tuben" | "tubem" | "tube12" | "tube12c" | "tube4" | "tube4c" | "tubeb4" | "tubej" | "tubegm70" | "tube813"
  | "tubegu29" | "tubegu50" | "tubegu81" | "tube7s" | "tube33" | "tube5s" | "tube5k" | "tubenuv" | "tubew5" | "tubew8" | "tubelok" | "tubead1" | "tubest10" | "tubenu";

const inch = (v: number) => Math.round(v * 2540) / 100;
/** Rows "name | other names | source | sizes…"; a source ending in "*" is a usual size for the base, not this tube's drawing. */
const rows = (cols: string[], text: string): Record<string, PRow> => Object.fromEntries(text.trim().split("\n").map(line => {
  const [name, also, src, ...v] = line.split("|").map(s => s.trim()), x = Object.fromEntries(cols.map((c, i) => [c, +v[i]]));
  return [name, { d: x.Dia, x, ...(also ? { also } : {}), src: src.replace(/\*$/, ""), ...(src.endsWith("*") ? { est: true } : {}) }];
}));
/** Outlines shared by many tubes: seated and overall height. */
const NOVAL_H: Record<string, [number, number]> = {
  // K&L fig. n (Ø22.5): seated, overall.
  "9": [41, 48], "10": [50, 57], "11": [53, 60], "13": [60, 67], "16": [65, 72], "18": [70, 77], "19": [70, 95], "20": [73, 80], "21": [71.5, 78.5],
  // RC-30 outline 6 (Ø7/8 in).
  "6B": [inch(1.9375), inch(2.1875)], "6E": [inch(2.375), inch(2.625)], "6G": [inch(2.8125), inch(3.0625)],
};
const noval = (text: string) => rows(["Dia", "SeatedH", "TotalH"], text.trim().split("\n").map(l => {
  const p = l.split("|").map(s => s.trim()), m = /^(?:K&L fig\. (\d+)П|RC-30 outline (6\w))$/.exec(p[2]);
  return m ? [...p.slice(0, 3), m[1] ? 22.5 : 22.2, ...NOVAL_H[m[1] ?? m[2]]].join("|") : l;
}).join("\n"));

export const TUBE_TABLES: Record<TubeKind, Record<string, PRow>> = {
  tube9: noval(`
    ECC83 | 12AX7, 7025 | RC-30 outline 6B
    ECC82 | 12AU7, 5814A | RC-30 outline 6B
    ECC81 | 12AT7, 6201 | RC-30 outline 6B
    12AY7 | 6072 | RC-30 outline 6B
    12BH7A | | RC-30 outline 6E
    6CG7 | 6FQ7 | RC-30 outline 6E
    5751 | | RC-30 outline 6B
    12AV7 | 5965 | RC-30 outline 6B
    12DW7 | ECC832, 7247 | RC-30 outline 6B
    12BZ7 | | RC-30 outline 6E
    6922 | E88CC, ECC88, 6DJ8 | RC-30 outline 6B
    5687 | | RCA 5687 | 22.2 | 49.2 | 55.6
    7044 | | RCA 7044 | 22.2 | 60.3 | 66.7
    E182CC | 7119 | Philips E182CC | 22 | 60.3 | 66.7
    ECC99 | | * | 22.2 | 60.3 | 66.7
    417A | 5842 | RCA 5842/417A | 22.2 | 38.1 | 44.5
    EL84 | 6BQ5, 7189 | Philips EL84 | 22 | 71.4 | 77.8
    EL86 | 6CW5 | Mullard EL86 | 22.2 | 71 | 78
    6973 | | RC-30 outline 6G
    ECL82 | 6BM8 | RC-30 outline 6G
    ECL86 | 6GW8 | Philips ECL86 | 22 | 71.4 | 77.8
    EF184 | 6EJ7 | Mullard EF184 | 22.2 | 54.7 | 61.1
    EZ80 | 6V4 | Brimar EZ80 | 22.2 | 60.3 | 66.7
    EZ81 | 6CA4 | Brimar EZ81 | 22.2 | 71.4 | 77.8
    6N1P | 6Н1П, 6Н1П-ВИ | K&L fig. 10П
    6N2P | 6Н2П, 6Н2П-ЕВ | K&L fig. 10П
    6N3P | 6Н3П | K&L fig. 11П
    6N6P | 6Н6П | K&L fig. 16П
    6N23P | 6Н23П, 6Н23П-ЕВ | K&L fig. 11П
    6N30P | 6Н30П, 6Н30П-ДР | * | 22.5 | 65 | 72
    6S3P | 6С3П | K&L fig. 10П
    6S4P | 6С4П | K&L fig. 10П
    6S15P | 6С15П | K&L fig. 11П
    6S19P | 6С19П | K&L fig. 16П
    6S45P | 6С45П | K&L fig. 11П
    6S56P | 6С56П | K&L fig. 19П
    6S66P | 6С66П | * | 22.5 | 70 | 77
    6E5P | 6Э5П | K&L fig. 16П
    6E6P | 6Э6П, 6Э6П-Е | K&L fig. 13П
    6Zh9P | 6Ж9П, E180F | K&L fig. 9П
    6Zh32P | 6Ж32П, EF86 | K&L fig. 10П
    6P1P | 6П1П | K&L fig. 16П
    6P14P | 6П14П, 6П14П-ЕВ | K&L fig. 21П
    6P15P | 6П15П | K&L fig. 21П
    6P18P | 6П18П, EL82 | K&L fig. 21П
    6P33P | 6П33П | K&L fig. 20П
    6P43P | 6П43П, 6П43П-Е | K&L fig. 21П
    6R5P | 6Р5П | * | 22.5 | 71.5 | 78.5
    6F1P | 6Ф1П, ECF80 | K&L fig. 10П
    6F3P | 6Ф3П | K&L fig. 18П
    6F4P | 6Ф4П, ECL84 | K&L fig. 16П
    6F5P | 6Ф5П, ECL85 | K&L fig. 21П`),
  tube9c: rows(["Dia", "BodyH", "CapDia", "SeatedH", "TotalH"], `
    6Ts13P | 6Ц13П | K&L fig. 24П | 22.5 | 55 | 6.5 | 68 | 75
    6D14P | 6Д14П | K&L fig. 24П | 22.5 | 55 | 6.5 | 68 | 75`),
  tube7: rows(["Dia", "SeatedH", "TotalH"], `
    6AU6 | EF94 | RC-30 outline 5C | 19.05 | 47.63 | 53.98
    6AL5 | EAA91 | RC-30 outline 5B | 19.05 | 38.1 | 44.45
    6AQ5A | EL90 | RC-30 outline 5D | 19.05 | 60.33 | 66.68
    6X4 | EZ90 | RC-30 outline 5D | 19.05 | 60.33 | 66.68
    6S1P | 6С1П | K&L fig. 1П | 19 | 41 | 48
    6N15P | 6Н15П, ECC91, 6J6 | K&L fig. 2П | 19 | 50 | 57
    6Zh1P | 6Ж1П, EF95 | K&L fig. 1П | 19 | 41 | 48
    6Zh3P | 6Ж3П, EF96 | K&L fig. 3П | 19 | 53 | 60
    6Zh4P | 6Ж4П | K&L fig. 4П | 19 | 55 | 62
    6Zh5P | 6Ж5П | K&L fig. 3П | 19 | 53 | 60
    6Kh2P | 6Х2П | K&L fig. 1П | 19 | 41 | 48
    6Ts4P | 6Ц4П | K&L fig. 4П | 19 | 55 | 62`),
  tube8: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    6SN7GTB | 6SN7GT, 5692 | GE 6SN7-GTB | 30.16 | 32.54 | 69.85 | 84.14
    6SL7GT | | RC-30 outline 13D | 30.16 | 33.3 | 69.85 | 84.14
    6V6GT | | RC-30 outline 13D | 30.16 | 33.3 | 69.85 | 84.14
    6AX4GT | | RC-30 outline 13D | 30.16 | 33.3 | 69.85 | 84.14
    7591 | 7591A | RC-30 outline 13D | 30.16 | 33.3 | 69.85 | 84.14
    5Y3GT | | RC-30 outline 13E | 30.16 | 33.3 | 71.44 | 85.73
    GZ34 | 5AR4 | RC-30 outline 13F | 30.16 | 33.3 | 73.03 | 87.31
    EL34 | 6CA7 | Philips EL34 | 33.3 | 32 | 98 | 112
    6L6GC | 5881 | GE 6L6-GC | 39.69 | 34.93 | 93.66 | 107.95
    KT77 | | M-O Valve KT77 | 33 | 35 | 99 | 113
    KT88 | 6550 | M-O Valve KT88 | 52 | 44 | 110 | 125
    KT90 | | * | 52 | 44 | 110 | 125
    KT100 | | * | 52 | 44 | 110 | 125
    KT120 | | Tung-Sol KT120 | 52 | 44 | 114 | 130
    KT150 | | Tung-Sol KT150 | 59 | 44 | 127 | 141.5
    KT170 | | * | 68 | 44 | 136 | 150
    6N7S | 6Н7С | K&L fig. 2Ц | 30 | 33 | 71 | 85
    6N8S | 6Н8С | K&L fig. 3Ц | 30 | 33 | 71 | 85
    6N9S | 6Н9С | K&L fig. 3Ц | 30 | 33 | 71 | 85
    6S2S | 6С2С | K&L fig. 3Ц | 30 | 33 | 71 | 85
    6P3S | 6П3С, 6П3С-Е | K&L fig. 6Ц | 38.3 | 35 | 96 | 110
    6P6S | 6П6С | K&L fig. 2Ц | 30 | 33 | 71 | 85
    6P27S | 6П27С | K&L fig. 6Ц | 38.3 | 35 | 96 | 110
    6Ts5S | 6Ц5С, EZ35 | K&L fig. 1Ц | 30 | 33 | 61 | 75`),
  tube8g: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    5U4G | | Tung-Sol 5U4G | 52.4 | 34.9 | 120.65 | 134.94
    5R4GY | | RCA 5R4-GY | 52.4 | 34.9 | 120.65 | 134.94
    5V4G | GZ32 | Philips GZ32 | 46 | 34.9 | 107 | 122
    GZ37 | | Mullard GZ37 | 57.5 | 34.9 | 128 | 142
    6AS7G | 6080 | RCA 6AS7-G | 52.4 | 34.9 | 120.7 | 134.94
    6B4G | | Tung-Sol 6B4G | 52.4 | 34.9 | 120.65 | 134.94
    KT66 | | M-O Valve KT66 | 53 | 34.9 | 121 | 135
    6S4S | 6С4С | K&L fig. 14Ц | 52 | 34.9 | 126 | 140
    6N13S | 6Н13С | K&L fig. 14Ц | 52 | 34.9 | 126 | 140
    5Ts3S | 5Ц3С | K&L fig. 14Ц | 52 | 34.9 | 126 | 140
    5Ts4S | 5Ц4С | K&L fig. 13Ц | 42 | 33 | 101 | 115`),
  tube8m: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    6SJ7 | | RC-30 outline 2A | 26.2 | 33.3 | 52.39 | 66.68
    5Z4 | | RCA 5Z4 | 26.2 | 33.3 | 68.26 | 82.55
    6Zh4 | 6Ж4 | K&L fig. 1М | 26.2 | 33 | 53 | 67
    6P9 | 6П9 | K&L fig. 4М | 26.2 | 33 | 69 | 83`),
  tuben: rows(["Dia", "BodyH", "PinDia", "SeatedH", "TotalH"], `
    7868 | | RC-30 outline 11C | 30.18 | 62 | 1.02 | 69.34 | 79
    6P41S | 6П41С | K&L fig. 15С | 30 | 74 | 1.25 | 86.5 | 95`),
  tubem: rows(["Dia", "BodyH", "CapDia", "SeatedH", "TotalH"], `
    6D22S | 6Д22С | K&L fig. 16С | 30 | 78 | 6.5 | 91 | 100
    6P36S | 6П36С, EL500 | K&L fig. 6С | 40 | 87 | 6.5 | 105 | 113.5
    6P42S | 6П42С | K&L fig. 19С | 46 | 105 | 6.5 | 125 | 135
    6P44S | 6П44С | * | 30.2 | 74 | 6.5 | 87.5 | 96
    6P45S | 6П45С, EL509 | * | 45.6 | 96.6 | 6.5 | 113 | 121.5`),
  tube12: rows(["Dia", "SeatedH", "TotalH"], `
    6HJ5 | | * | 39.7 | 76.2 | 85.73`),
  tube12c: rows(["Dia", "BodyH", "CapDia", "SeatedH", "TotalH"], `
    6KD6 | | RC-30 outline 16C | 39.7 | 101 | 9.1 | 114.3 | 123.83
    6LF6 | | RC-30 outline 16F | 39.7 | 103 | 9.1 | 116.08 | 125.73`),
  tube4: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    300B | | Western Electric 300B | 61.9 | 34.9 | 134.9 | 150.8
    2A3 | | RCA 2A3 | 52.4 | 34.9 | 120.65 | 136.53
    6A3 | | Tung-Sol 6A3 | 52.4 | 34.9 | 120.65 | 136.53
    45 | | RC-30 outline 26 | 46 | 34.9 | 103.19 | 119.06
    26 | | RCA 26 | 46 | 34.9 | 103.19 | 119.06
    71A | | RCA 71-A | 46 | 34.9 | 103.19 | 119.06
    10Y | VT-25 | RCA 10-Y | 52.4 | 34.9 | 120.65 | 136.53
    801A | VT-62 | RCA 801-A | 52.4 | 34.9 | 120.65 | 136.53
    101D | | Western Electric 101D | 46 | 34.85 | 100 | 114.3
    5Z3 | | Tung-Sol 5Z3 | 52.4 | 34.9 | 120.65 | 136.53`),
  tube4c: rows(["Dia", "BaseDia", "BodyH", "CapDia", "SeatedH", "TotalH"], `
    811A | | RCA 811-A | 61.9 | 34.9 | 135 | 14.4 | 148.43 | 164.31`),
  tubeb4: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    PX4 | | Marconi PX4 | 52 | 41 | 130 | 144
    PX25 | | Marconi PX25 | 66 | 41 | 146 | 160`),
  tubej: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    211 | VT-4-C | RCA 211 | 58.74 | 52 | 184 | 200.03
    845 | | RCA 845 | 58.74 | 52 | 184 | 200.03`),
  tubegm70: rows(["Dia", "BaseDia", "BaseH", "SeatedH", "TotalH"], `
    GM-70 | ГМ-70 | GM-70 data sheet | 65 | 61 | 33.5 | 170 | 185`),
  tube813: rows(["Dia", "BaseDia", "BodyH", "CapDia", "SeatedH", "TotalH"], `
    813 | | RCA 813 | 65.1 | 57 | 155 | 14.4 | 168.3 | 190.5`),
  tubegu29: rows(["Dia", "BodyH", "SeatedH", "TotalH"], `
    GU-29 | ГУ-29, 829B | RCA 829B | 60.3 | 82 | 98.4 | 109.5`),
  tubegu50: rows(["Dia", "CapDia", "BodyH", "KnobDia", "SeatedH", "TotalH"], `
    GU-50 | ГУ-50, LS50 | Telefunken LS50 | 40 | 45 | 82 | 20 | 100 | 111`),
  tube5k: rows(["Dia", "CapDia", "BodyH", "KnobDia", "SeatedH", "TotalH"], `
    5Ts9S | 5Ц9С | K&L fig. 8С | 40 | 45.3 | 85 | 20 | 95 | 103.5`),
  tubegu81: rows(["Dia", "NeckDia", "BaseDia", "BaseH", "SeatedH", "TotalH"], `
    GU-81M | ГУ-81М | GU-81M data sheet | 120 | 60 | 107 | 50 | 247 | 260`),
  tube7s: rows(["Dia", "BaseDia", "BodyH", "SeatedH", "TotalH"], `
    6S41S | 6С41С | K&L fig. 7С | 40.5 | 47.5 | 85 | 98 | 110`),
  tube33: rows(["Dia", "EndDia", "BodyH", "SeatedH", "TotalH"], `
    6S33S | 6С33С, 6С33С-В | K&L fig. 11С | 65 | 52 | 106 | 116 | 130`),
  tube5s: rows(["Dia", "EndDia", "BodyH", "SeatedH", "TotalH"], `
    5Ts8S | 5Ц8С | K&L fig. 9С | 52 | 43 | 121 | 125.5 | 134`),
  tubenuv: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    6CW4 | | RC-30 outline 1 | 10.16 | 11.18 | 15.88 | 20.32
    7586 | | RC-30 outline 1 | 10.16 | 11.18 | 15.88 | 20.32
    6S51N | 6С51Н | K&L fig. 1Н | 9.5 | 11 | 15 | 20.3
    6S52N | 6С52Н | K&L fig. 1Н | 9.5 | 11 | 15 | 20.3`),
  tubew5: rows(["Dia", "BodyH", "LeadL"], `
    6S3B | 6С3Б | K&L fig. 5Б | 10.2 | 40 | 40
    6S6B | 6С6Б | K&L fig. 3Б | 10.2 | 36 | 40
    6S7B | 6С7Б | K&L fig. 3Б | 10.2 | 36 | 40`),
  tubew8: rows(["Dia", "BodyH", "LeadL"], `
    6N16B | 6Н16Б | K&L fig. 9Б | 10.2 | 36 | 30
    6N17B | 6Н17Б | K&L fig. 9Б | 10.2 | 36 | 30
    6N18B | 6Н18Б | K&L fig. 9Б | 10.2 | 36 | 30
    6N21B | 6Н21Б | K&L fig. 20Б | 10.2 | 40 | 40
    6N28B | 6Н28Б, 6Н28Б-В | K&L fig. 19Б | 10.2 | 35 | 35
    6N33B | 6Н33Б | * | 10.2 | 40 | 40
    6S31B | 6С31Б | K&L fig. 20Б | 10.2 | 40 | 40
    6S32B | 6С32Б | K&L fig. 18Б | 10.2 | 30 | 40
    6S34A | 6С34А | K&L fig. 7Б | 7.2 | 30 | 30
    6S35A | 6С35А | K&L fig. 7Б | 7.2 | 30 | 30
    6S46G | 6С46Г, 6С46Г-В | K&L fig. 17Б | 13 | 51 | 30
    6Zh32B | 6Ж32Б | K&L fig. 18Б | 10.2 | 30 | 40
    6P25B | 6П25Б | K&L fig. 12Б | 10.2 | 43 | 30
    6P30B | 6П30Б | K&L fig. 21Б | 10.8 | 48 | 40`),
  tubelok: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    4P1L | 4П1Л | * | 32 | 33 | 75 | 86`),
  tubead1: rows(["Dia", "BaseDia", "SeatedH"], `
    AD1 | | Philips AD1 | 58 | 35 | 135`),
  tubest10: rows(["Dia", "BaseDia", "SeatedH", "TotalH"], `
    EL156 | | * | 46 | 45 | 118 | 130`),
  tubenu: rows(["BodyW", "BodyH", "BodyT", "LeadL"], `
    Nutube 6P1 | | * | 45 | 16 | 5 | 6`),
};
TUBE_TABLES.tubenu["Nutube 6P1"].d = 45;

const ring = (count: number, dia: number, a0 = 0, all = count): [number, number][] =>
  Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / all) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
/** Pin places seen from above, the gap or key towards -Y. */
const PINS = {
  b7g: ring(7, 9.53, -45, 8), noval: ring(9, 11.89, -54, 10), magnoval: ring(9, 17.45, -54, 10), octal: ring(8, 17.45, 22.5), duodecar: ring(12, 19.05, -90 + 360 / 13, 13),
  loctal: ring(8, 17.45, 22.5), seven: ring(7, 25.4, 90), fig9: [90, 0, -90, 180, 140].map(a => ring(1, 25, a)[0]), ls50: ring(8, 25, 0), stahl: ring(10, 26, 18),
};

const cyl = (name: string, z: E, l: E, c: E, extra: Partial<Step> = {}): Step => ({ name, z, l, c, ...extra });

/** The solids of a tube: bulb and base above z = 0 (the seat on the socket), pins below. */
export function tubeSteps(kind: TubeKind, x: Record<string, number>): Step[] {
  const k = (name: string) => K(x, name), Z = n(0), half = (a: E) => mul(a, 0.5);
  const D = k("Dia"), H = x.SeatedH !== undefined ? k("SeatedH") : k("BodyH"), below = x.TotalH !== undefined ? sub(k("TotalH"), H) : n(0);
  const pins = (at: [number, number][], d: number | E, l = below): Step => ({ name: "Pins", ...down(l), pins: { at, d } });
  /** Straight glass up to `top` with a domed end, its evacuation tip up to the full height. */
  const glass = (top: E, z = Z, round = 0.3): Step => cyl("Bulb", z, sub(top, z), D, { round: mul(D, round) });
  const tip = (d = 5): Step => cyl("Tip", Z, H, n(d), { round: n(0.3 * d) });
  const cap = (d: E = k("CapDia")): Step => cyl("Top cap", half(k("BodyH")), sub(H, half(k("BodyH"))), d, { round: n(1) });
  const key = (d = 7.9, l = below): Step => cyl("Key", neg0(l), l, n(d));
  const base = (h: number, d: E = k("BaseDia")): Step => cyl("Base", Z, n(h), d);
  /** Shouldered bulb (ST shape): a cone up from the base to a narrow band at the widest place, a neck above it. */
  const st = (h: number, top = H): Step => {
    const zb = n(h - 2), r0 = sub(half(k("BaseDia")), n(1.5)), rn = mul(D, 0.385);
    return { name: "Bulb", z: zb, l: sub(top, zb), rev: [[Z, zb], [r0, zb], [half(D), sub(top, mul(D, 0.8))], [half(D), sub(top, mul(D, 0.72))], [rn, sub(top, mul(D, 0.47))], [rn, top], [Z, top]], radii: [null, null, mul(D, 0.18), mul(D, 0.15), mul(D, 0.12), mul(D, 0.24), null] };
  };
  /** Bulb with a wide band in the middle for the micas' springs. */
  const waist = (): Step => {
    const r = half(k("EndDia")), R = half(D), B = k("BodyH"), z = (f: number) => mul(B, f);
    return { name: "Bulb", z: Z, l: B, rev: [[Z, Z], [r, Z], [r, z(0.2)], [R, z(0.28)], [R, z(0.64)], [r, z(0.74)], [r, B], [Z, B]], radii: [null, n(3), n(3), n(3), n(3), n(3), mul(k("EndDia"), 0.2), null] };
  };
  switch (kind) {
    case "tube7": return [glass(sub(H, n(10))), tip(4), pins(PINS.b7g, 1.02)];
    case "tube9": return [glass(sub(H, n(9.5))), tip(), pins(PINS.noval, 1.02)];
    case "tube9c": return [glass(k("BodyH")), cap(), pins(PINS.noval, 1.02)];
    case "tuben": return [glass(k("BodyH")), tip(6), pins(PINS.magnoval, k("PinDia"))];
    case "tubem": return [glass(k("BodyH")), cap(), pins(PINS.magnoval, 1.27)];
    case "tube12": return [glass(H), pins(PINS.duodecar, 1.02)];
    case "tube12c": return [glass(k("BodyH")), cap(), pins(PINS.duodecar, 1.02)];
    case "tube8": return [base(14), glass(H, n(13), 0.35), key(), pins(PINS.octal, 2.36, n(11))];
    case "tube8g": return [base(22), st(22), key(), pins(PINS.octal, 2.36, n(11))];
    case "tube8m": return [base(8), cyl("Shell", n(7), sub(H, n(7)), D, { round: mul(D, 0.25) }), key(), pins(PINS.octal, 2.36, n(11))];
    // EIA medium 4-pin: four places on Ø16.3, pins 1 and 4 thicker than 2 and 3.
    case "tube4": return [base(28), st(28), pins([[-5.76, -5.76], [5.76, -5.76]], 3.96), pins([[-5.76, 5.76], [5.76, 5.76]], 3.18)];
    case "tube4c": return [base(28), st(28, k("BodyH")), cap(), pins([[-5.76, -5.76], [5.76, -5.76]], 3.96), pins([[-5.76, 5.76], [5.76, 5.76]], 3.18)];
    case "tubeb4": return [base(26), glass(H, n(25), 0.35), pins([[-8.1, 0], [8.1, 0], [0, -7.9], [0, 10.3]], 3.2)];
    case "tubej": return [base(38), glass(H, n(37), 0.4), pins(ring(4, 32, 45), 4.8)];
    case "tubegm70": return [cyl("Base", Z, k("BaseH"), k("BaseDia")), glass(H, sub(k("BaseH"), n(1)), 0.35), pins([0, 90, 180, 270].map(a => ring(1, 25, a)[0]), 5)];
    case "tube813": return [base(38), glass(k("BodyH"), n(37), 0.35), cap(), pins(ring(7, 32, 90), 4.8)];
    case "tubegu29": return [glass(k("BodyH"), Z, 0.25), { name: "Anode leads", z: sub(k("BodyH"), n(4)), l: add(sub(H, k("BodyH")), n(4)), pins: { at: [[-11, 0], [11, 0]], d: 1.5 } }, pins(ring(7, 25.4, 90), 1.5)];
    case "tubegu50": case "tube5k": return [glass(k("BodyH"), Z, 0.1), cyl("Cap ring", sub(k("BodyH"), n(10)), n(10), k("CapDia"), { round: n(2) }), cyl("Stem", n(20), sub(H, n(20)), n(11)), cyl("Knob", sub(H, n(4)), n(4), k("KnobDia"), { round: n(1) }),
      pins(kind === "tubegu50" ? PINS.ls50 : PINS.fig9, 1.4), ...(kind === "tubegu50" ? [key(4)] : [])];
    case "tubegu81": return [cyl("Base", Z, k("BaseH"), k("BaseDia")), glass(sub(H, n(37)), sub(k("BaseH"), n(1)), 0.25), cyl("Neck", mul(H, 0.5), sub(sub(H, n(12)), mul(H, 0.5)), k("NeckDia"), { round: n(8) }),
      { name: "Top caps", z: sub(H, n(30)), l: n(30), pins: { at: [[-17, 0], [17, 0]], d: 12 } }, pins(ring(5, 60, 90), 9)];
    case "tube7s": return [cyl("Base ring", Z, n(3), k("BaseDia")), glass(k("BodyH")), tip(8), pins(PINS.seven, 1.5), key(3.2)];
    case "tube33": return [waist(), { name: "Tips", z: sub(k("BodyH"), n(12)), l: add(sub(H, k("BodyH")), n(12)), pins: { at: [[-14, 0], [14, 0]], d: 7 } }, pins(PINS.seven, 1.5), key(3.2)];
    case "tube5s": return [waist(), tip(8), pins(PINS.fig9, 1.4)];
    case "tubenuv": return [cyl("Base", Z, n(4.6), k("BaseDia")), cyl("Shell", n(4), sub(H, n(4)), D, { round: n(1) }), { name: "Lug", ...down(below), r: [n(3.4), n(0.8)], at: [Z, n(4.6)] }, { name: "Lug", ...down(below), r: [n(5.4), n(0.8)], at: [Z, n(-4.6)] },
      pins([[-2.4, 0], [2.4, 0], [0, 2.4], [0, -2.4], [0, 0]], 0.4, n(4))];
    case "tubew5": return [cyl("Bulb", Z, sub(H, n(3)), D, { round: mul(D, 0.25) }), tip(2.5), pins([-3.2, -1.6, 0, 1.6, 3.2].map(q => [q, 0] as [number, number]), 0.4, k("LeadL"))];
    case "tubew8": return [cyl("Bulb", Z, sub(H, n(3)), D, { round: mul(D, 0.25) }), tip(2.5), pins(ring(8, 5, 90), 0.4, k("LeadL"))];
    case "tubelok": return [base(10), glass(H, n(9), 0.35), key(6.7), pins(PINS.loctal, 1.3, sub(below, n(2)))];
    case "tubead1": return [base(28), st(28), { name: "Contacts", z: n(2), l: n(8), pins: { at: ring(8, 34, 22.5), d: 2.6 } }];
    case "tubest10": return [base(20), glass(H, n(19), 0.35), pins(PINS.stahl, 2.4), key(10)];
    case "tubenu": return [{ name: "Glass", z: Z, l: k("BodyT"), r: [k("BodyW"), k("BodyH")] }, { name: "Leads", ...down(k("LeadL")), pins: { at: Array.from({ length: 17 }, (_, i) => [2 * (i - 8), -6] as [number, number]), d: 0.5 } }];
  }
}
const neg0 = (a: E): E => ({ v: -a.v, e: `-(${a.e})` });
export const isTubeKind = (k: string): k is TubeKind => k in TUBE_TABLES;
