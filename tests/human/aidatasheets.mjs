// Part from a drawing on 50 real manufacturer drawings (docs/ai-tests.md, DS-01..DS-50): TI and onsemi package outlines,
// Hammond enclosures, Same Sky fans, jacks and a buzzer, an Omron relay. Each one-page sheet is read by the model, hole
// centres come from the drawing's own lines (Find holes) or the model, never typed unless the part cannot be built
// without them; the part is built and its box, hole sizes and hole spacing are compared with the sheet's own limits.
// Needs OPENROUTER_API_KEY (typed into Settings, never written anywhere) and DS = folder of the sheets
// (default /mnt/project-files/ai-tests/datasheets2; the vendors' files are never committed). ONLY = ids. MODEL overrides.
import { readFileSync } from "node:fs";
import { open, snap, check, finish, idle } from "./lib.mjs";

const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) { console.log("OPENROUTER_API_KEY is not set: nothing to run"); process.exit(2); }
const MODEL = process.env.MODEL || "deepseek/deepseek-v4.1-flash-1214";
// ROUND=3 = the second set, DS-051..DS-150: 100 sheets of other part groups (Bourns, Kingbright, crystals, Same Sky, Vishay,
// Recom, Mean Well, Hammond, Pololu, Raspberry Pi, Arduino), each with the page its drawing is on.
const ROUND = process.env.ROUND || "2";
// ROUND=4 = motors and connectors, MC-01..MC-55: steppers, DC and gear motors (shaft = a boss), jacks, terminal blocks,
// D-subs and pin headers (pins = a pin grid with the sheet's pitch).
const DS = process.env.DS || `/mnt/project-files/ai-tests/datasheets${ROUND === "4" ? 4 : ROUND === "3" ? 3 : 2}`;
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const hide = s => String(s).split(KEY).join("<key>");

// Criteria are set from each sheet before any run. box = the part's extents (any order) as [min, max] from the drawing
// (body only, no leads; height from the package's A range); two ranges = only those two must be met. holes = through-hole
// diameters that must be read ([] = none may be made, null = not checked). pitch = the span of the hole centres along each
// axis ([min, max] mm, read from Find holes / the model, never typed); mid = a lone hole must sit on the body's middle line.
const T = (id, file, what, box, more = {}) => ({ id, file, what, box, holes: [], ...more });
const SHEETS = [
  T("DS-01", "ti-rgt0016c.pdf", "TI VQFN-16 RGT 3 × 3 × 1", [[2.9, 3.1], [2.9, 3.1], [0.8, 1.0]]),
  T("DS-02", "ti-ns0016a.pdf", "TI SOP-16 NS 10.2 × 5.3 × 2", [[9.9, 10.5], [5.0, 5.6], [1.4, 2.0]]),
  T("DS-03", "ti-pw0016a.pdf", "TI TSSOP-16 PW 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-04", "ti-pwp0028c.pdf", "TI HTSSOP-28 PWP 9.7 × 4.4 × 1.2", [[9.6, 9.8], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-05", "ti-ktt0003b.pdf", "TI TO-263 KTT 10.2 wide, 4.83 high", [[9.91, 10.41], [4.45, 4.83]]),
  T("DS-06", "ti-ngn0008a.pdf", "TI WSON-8 NGN 4 × 4 × 0.8", [[3.9, 4.1], [3.9, 4.1], [0.7, 0.8]]),
  T("DS-07", "ti-ndp0003b.pdf", "TI TO-252 NDP 6.5 × 6.1 × 2.4", [[6.35, 6.73], [5.97, 6.22], [2.0, 2.55]]),
  T("DS-08", "ti-dcy0004a.pdf", "TI SOT-223 DCY 6.5 × 3.5 × 1.8", [[6.3, 6.7], [3.3, 3.7], [1.5, 1.8]]),
  T("DS-09", "ti-kc0005a.pdf", "TI TO-220-5 KC 10.2 wide, 4.4 thick, tab hole Ø3.71..3.96", [[9.65, 10.67], [4.06, 4.83]], { holes: [[3.71, 3.96]], mid: true }),
  T("DS-10", "ti-kcs0003b.pdf", "TI TO-220 KCS 10.2 wide, 4.6 thick, tab hole Ø3.84", [[9.96, 10.36], [4.4, 4.7]], { holes: [[3.6, 4.0]], mid: true }),
  T("DS-11", "ti-rte0016c.pdf", "TI WQFN-16 RTE 3 × 3 × 0.8", [[2.9, 3.1], [2.9, 3.1], [0.7, 0.8]]),
  T("DS-12", "ti-d0014a.pdf", "TI SOIC-14 D 8.65 × 3.9 × 1.75", [[8.55, 8.75], [3.8, 4.0], [1.0, 1.75]]),
  T("DS-13", "ti-db0014a.pdf", "TI SSOP-14 DB 6.2 × 5.3 × 2", [[5.9, 6.5], [5.0, 5.6], [1.4, 2.0]]),
  T("DS-14", "ti-j0014a.pdf", "TI CDIP-14 J 19.5 × 7 × 5", [[18.5, 20.0], [6.0, 7.9], [3.0, 5.08]]),
  T("DS-15", "ti-pw0014a.pdf", "TI TSSOP-14 PW 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-16", "ti-kvu0003a.pdf", "TI TO-252 KVU 6.5 × 6.1 × 2.4", [[6.35, 6.73], [5.97, 6.22], [2.0, 2.52]]),
  T("DS-17", "ti-ddf0008a.pdf", "TI SOT-23-8 DDF 2.9 × 1.6 × 1.1", [[2.75, 3.05], [1.45, 1.75], [0.7, 1.1]]),
  T("DS-18", "ti-pw0008a.pdf", "TI TSSOP-8 PW 3 × 4.4 × 1.2", [[2.9, 3.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-19", "ti-dgk0008a.pdf", "TI VSSOP-8 DGK 3 × 3 × 1.1", [[2.9, 3.1], [2.9, 3.1], [0.8, 1.1]]),
  T("DS-20", "ti-dsg0008a.pdf", "TI WSON-8 DSG 2 × 2 × 0.8", [[1.9, 2.1], [1.9, 2.1], [0.7, 0.8]]),
  T("DS-21", "ti-dda0008b.pdf", "TI SO PowerPAD-8 DDA 4.9 × 3.9 × 1.7", [[4.8, 5.0], [3.8, 4.0], [1.3, 1.7]]),
  T("DS-22", "ti-dbv0005a.pdf", "TI SOT-23-5 DBV 2.9 × 1.6 × 1.45", [[2.75, 3.05], [1.45, 1.75], [0.9, 1.45]]),
  T("DS-23", "ti-dw0016a.pdf", "TI SOIC-16 wide DW 10.3 × 7.5 × 2.65", [[10.1, 10.5], [7.4, 7.6], [2.0, 2.65]]),
  T("DS-24", "ti-dck0005a.pdf", "TI SC70-5 DCK 2 × 1.25 × 1.1", [[1.85, 2.15], [1.1, 1.4], [0.8, 1.1]]),
  T("DS-25", "ti-dbz0003a.pdf", "TI SOT-23-3 DBZ 2.9 × 1.3 × 1.12", [[2.8, 3.04], [1.2, 1.4], [0.89, 1.12]]),
  T("DS-26", "ti-lp0003a.pdf", "TI TO-92 LP 4.8 wide, 5.34 high", [[4.4, 5.21], [4.3, 5.34]]),
  T("DS-27", "ti-drl0006a.pdf", "TI SOT-563 DRL 1.6 × 1.2 × 0.6", [[1.5, 1.7], [1.1, 1.3], [0.5, 0.6]]),
  T("DS-28", "ti-ddc0006a.pdf", "TI SOT-23-6 DDC 2.9 × 1.6 × 1.1", [[2.75, 3.05], [1.45, 1.75], [0.7, 1.1]]),
  T("DS-29", "on-29-11.pdf", "onsemi TO-92 case 29-11 4.8 wide, 5.3 high", [[4.45, 5.2], [4.32, 5.33]]),
  T("DS-30", "on-318-08.pdf", "onsemi SOT-23 case 318-08 2.9 × 1.3 × 1.1", [[2.8, 3.04], [1.2, 1.4], [0.89, 1.11]]),
  T("DS-31", "on-340l-02.pdf", "onsemi TO-247 case 340L 15.9 wide, 5 thick, hole Ø3.6", [[15.4, 16.3], [4.7, 5.3]], { holes: [[3.5, 3.7]], mid: true }),
  T("DS-32", "on-369c.pdf", "onsemi DPAK case 369C 6.5 × 6.1 × 2.3", [[6.35, 6.73], [5.97, 6.22], [2.18, 2.38]]),
  T("DS-33", "on-418b-04.pdf", "onsemi D2PAK case 418B 10 wide, 4.5 high", [[9.65, 10.29], [4.06, 4.83]]),
  T("DS-34", "on-751-07.pdf", "onsemi SOIC-8 case 751-07 4.9 × 3.9 × 1.75", [[4.8, 5.0], [3.8, 4.0], [1.35, 1.75]]),
  T("DS-35", "on-626-05.pdf", "onsemi PDIP-8 case 626-05 9.8 × 6.35 × 4.2", [[9.02, 10.16], [6.1, 7.11], [2.92, 5.33]]),
  T("DS-36", "on-646-06.pdf", "onsemi PDIP-14 case 646-06 19.2 × 6.35 × 4", [[18.67, 19.69], [6.1, 7.11], [2.92, 5.33]]),
  T("DS-37", "on-948f-01.pdf", "onsemi TSSOP-16 case 948F 5 × 4.4 × 1.2", [[4.9, 5.1], [4.3, 4.5], [0.8, 1.2]]),
  T("DS-38", "ham-1590A.pdf", "Hammond 1590A box 92.6 × 38.5 × 31", [[92.1, 93.1], [38.0, 39.0], [26.5, 31.5]], { holes: null }),
  T("DS-39", "ham-1590B.pdf", "Hammond 1590B box 112.4 × 60.5 × 31", [[111.9, 112.9], [60.0, 61.0], [26.5, 31.5]], { holes: null }),
  T("DS-40", "ham-1590BB.pdf", "Hammond 1590BB box 119.5 × 94 × 34", [[119.0, 120.0], [93.5, 94.5], [29.0, 34.5]], { holes: null }),
  T("DS-41", "ham-1590N1.pdf", "Hammond 1590N1 box 121.2 × 65.5 × 39.8", [[120.7, 121.7], [65.0, 66.0], [35.0, 40.3]], { holes: null }),
  T("DS-42", "ham-1550A.pdf", "Hammond 1550A box 89 × 35 × 30.1", [[88.5, 89.5], [34.5, 35.5], [25.0, 30.6]], { holes: null }),
  T("DS-43", "ham-1591XXBSBK.pdf", "Hammond 1591XXB box 113.8 × 63.3 × 31", [[113.3, 114.3], [62.8, 63.8], [27.0, 31.5]], { holes: null }),
  T("DS-44", "ham-1455C801.pdf", "Hammond 1455C801 extrusion 80 × 54.1 × 23", [[78.0, 84.0], [53.5, 58.0], [22.5, 27.0]], { holes: null }),
  T("DS-45", "ss-cfm-50.pdf", "Same Sky CFM-50 fan 50 × 50 × 10.6, 4 × Ø4.3 on 40", [[49.5, 50.5], [49.5, 50.5], [10.1, 11.1]], { holes: [[4.1, 4.5]], pitch: [39.7, 40.3] }),
  T("DS-46", "ss-cfm-120.pdf", "Same Sky CFM-120 fan 120 × 120 × 25.4/38, 4 × Ø4.5 on 105", [[119.5, 120.5], [119.5, 120.5], [24.9, 38.5]], { holes: [[4.3, 4.7]], pitch: [104.7, 105.3] }),
  T("DS-47", "ss-pj-002a.pdf", "Same Sky PJ-002A jack 9 × 14.4 × 11, bore Ø6.5", [[8.5, 9.5], [13.9, 14.9], [10.5, 11.5]], { holes: [[6.2, 6.7]] }),
  T("DS-48", "ss-pj-102a.pdf", "Same Sky PJ-102A jack 9 × 14.4 × 11, bore Ø6.4", [[8.5, 9.5], [13.9, 14.9], [10.5, 11.5]], { holes: [[6.1, 6.6]] }),
  T("DS-49", "ss-cmi-9605.pdf", "Same Sky CMI-9605 buzzer Ø9.6 × 5.5, sound hole Ø1.4", [[9.4, 9.8], [9.4, 9.8], [5.0, 6.0]], { holes: null }),
  T("DS-50", "omron-g5le.pdf", "Omron G5LE relay 22.5 × 16.5 × 19 max", [[22.0, 22.6], [16.0, 16.6], [18.5, 19.1]]),
];

// page = the 1-based page holding the drawing (picked before Read, as a person would); holes are not checked here.
const SHEETS3 = [
  T("DS-051", "bourns-3296.pdf", "Bourns 3296 (3/8 square multiturn trimmer)", [[9.3, 9.8], [4.6, 5.1]], { page: 1, group: "Bourns", holes: null }),
  T("DS-052", "bourns-3299.pdf", "Bourns 3299 (3/8 square trimmer)", [[9.3, 9.8], [5.8, 6.45], [9.8, 10.3]], { page: 1, group: "Bourns", holes: null }),
  T("DS-053", "bourns-3266.pdf", "Bourns 3266 (1/4 square trimmer)", [[6.33, 7.09], [4.12, 4.88], [6.73, 7.75]], { page: 1, group: "Bourns", holes: null }),
  T("DS-054", "bourns-3362.pdf", "Bourns 3362 (1/4 single turn trimmer)", [[6.4, 7.2], [6.4, 7.2], [4.6, 5.2]], { page: 1, group: "Bourns", holes: null }),
  T("DS-055", "bourns-3386.pdf", "Bourns 3386 (3/8 square trimmer)", [[9.2, 9.9], [4.5, 5.2]], { page: 2, group: "Bourns", holes: null }),
  T("DS-056", "bourns-pec11r.pdf", "Bourns pec11r (12 mm encoder (12.5 x 13.4))", [[12.0, 13.0], [13.0, 14.2]], { page: 1, group: "Bourns", holes: null }),
  T("DS-057", "bourns-3310.pdf", "Bourns 3310 (9 mm square panel control (9.53 square))", [[9.2, 9.9]], { page: 4, group: "Bourns", holes: null }),
  T("DS-058", "bourns-ptv09.pdf", "Bourns ptv09 (9 mm pot 10.0 x 11.4)", [[9.6, 10.4], [10.9, 11.9]], { page: 1, group: "Bourns", holes: null }),
  T("DS-059", "bourns-pec12r.pdf", "Bourns pec12r (12 mm encoder 12.5 x 13.4)", [[12.0, 13.0], [13.0, 14.2]], { page: 2, group: "Bourns", holes: null }),
  T("DS-060", "bourns-srr1260.pdf", "Bourns srr1260 (shielded inductor 12.5 x 12.5 x 6)", [[12.2, 12.8], [12.2, 12.8], [5.5, 6.5]], { page: 1, group: "Bourns", holes: null }),
  T("DS-061", "bourns-sru1038.pdf", "Bourns sru1038 (shielded inductor 10 x 10 x 3.8)", [[9.7, 10.3], [9.7, 10.3], [3.5, 4.1]], { page: 1, group: "Bourns", holes: null }),
  T("DS-062", "bourns-srn6045.pdf", "Bourns srn6045 (inductor 6 x 6 x 4.5 max)", [[5.8, 6.2], [5.8, 6.2]], { page: 1, group: "Bourns", holes: null }),
  T("DS-063", "bourns-srr1210.pdf", "Bourns srr1210 (inductor 12 x 12 x 10)", [[11.6, 12.4], [9.5, 10.5]], { page: 1, group: "Bourns", holes: null }),
  T("DS-064", "bourns-2036.pdf", "Bourns 2036 (gas discharge tube dia 5 x 7.5)", [[4.6, 5.4], [7.1, 7.9]], { page: 2, group: "Bourns", holes: null }),
  T("DS-065", "bourns-3306.pdf", "Bourns 3306 (6 mm trimmer 6.81 x 8.10)", [[6.2, 7.4], [7.5, 8.7]], { page: 1, group: "Bourns", holes: null }),
  T("DS-066", "kb-sa52.pdf", "Kingbright LED sa52 (0.52in digit 12.4 x 17.5 x 7)", [[12.0, 12.8], [17.1, 17.9], [6.6, 7.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-067", "kb-sc56.pdf", "Kingbright LED sc56 (0.56in digit 12.7 x 19.05 x 8)", [[12.3, 13.1], [18.6, 19.5], [7.6, 8.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-068", "kb-sa10.pdf", "Kingbright LED sa10 (1in digit 24 x 34 x 10.5)", [[23.6, 24.4], [33.6, 34.4], [10.1, 10.9]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-069", "kb-sc08.pdf", "Kingbright LED sc08 (0.8in digit 20 x 27.7 x 8.4)", [[19.6, 20.4], [27.3, 28.1], [8.0, 8.8]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-070", "kb-da56.pdf", "Kingbright LED da56 (dual 0.56 digit 25 x 19.05 x 8)", [[24.6, 25.4], [18.6, 19.5], [7.6, 8.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-071", "kb-dc56.pdf", "Kingbright LED dc56 (dual 0.56 digit 25 x 19.05 x 8)", [[24.6, 25.4], [18.6, 19.5], [7.6, 8.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-072", "kb-sa23.pdf", "Kingbright LED sa23 (2.3in digit 48 x 70 x 12)", [[47.6, 48.4], [69.6, 70.4], [11.6, 12.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-073", "kb-sc39.pdf", "Kingbright LED sc39 (0.39in digit 10 x 13 x 7)", [[9.6, 10.4], [12.6, 13.4], [6.6, 7.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-074", "kb-ta07.pdf", "Kingbright LED ta07 (dot matrix)", [[12.3, 13.1], [17.4, 18.2], [6.0, 6.8]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-075", "kb-ta12.pdf", "Kingbright LED ta12 (dot matrix)", [[22.5, 23.3], [38.6, 39.4], [7.6, 8.4]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-076", "kb-ta20.pdf", "Kingbright LED ta20 (dot matrix)", [[37.2, 38.1], [52.6, 53.4], [8.0, 8.9]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-077", "kb-l7104.pdf", "Kingbright LED l7104 (3mm LED)", [[2.7, 3.4], [4.2, 5.0]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-078", "kb-l934.pdf", "Kingbright LED l934 (3mm LED)", [[2.7, 3.4], [4.2, 5.8]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-079", "kb-wp7113.pdf", "Kingbright LED wp7113 (5mm LED)", [[4.8, 6.1], [8.2, 9.0]], { page: 1, group: "Kingbright LED", holes: null }),
  T("DS-080", "ecs-2520mv.pdf", "ECS crystal 2520mv (SMD oscillator)", [[2.3, 2.7], [1.8, 2.2], [0.6, 1.0]], { page: 1, group: "ECS crystal", holes: null }),
  T("DS-081", "ecs-ecx53b.pdf", "ECS crystal ecx53b (SMD crystal)", [[4.8, 5.2], [3.0, 3.4], [0.6, 1.0]], { page: 1, group: "ECS crystal", holes: null }),
  T("DS-082", "ab-abm8.pdf", "Abracon crystal/oscillator abm8 (SMD crystal)", [[3.0, 3.4], [2.3, 2.7], [0.6, 1.0]], { page: 2, group: "Abracon crystal/oscillator", holes: null }),
  T("DS-083", "ab-ab26t.pdf", "Abracon crystal/oscillator ab26t (watch crystal)", [[1.9, 2.4], [5.9, 6.6]], { page: 1, group: "Abracon crystal/oscillator", holes: null }),
  T("DS-084", "ab-abls.pdf", "Abracon crystal/oscillator abls (HC49 SMD crystal)", [[3.9, 4.5], [4.4, 5.0], [11.0, 13.1]], { page: 3, group: "Abracon crystal/oscillator", holes: null }),
  T("DS-085", "ab-acho.pdf", "Abracon crystal/oscillator acho (DIP oscillator)", [[12.8, 13.4], [12.8, 13.4], [5.0, 12.2]], { page: 2, group: "Abracon crystal/oscillator", holes: null }),
  T("DS-086", "ss-cem1203.pdf", "Same Sky cem1203 (magnetic buzzer)", [[11.6, 12.4], [7.5, 14.5]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-087", "ss-cmc6027.pdf", "Same Sky cmc6027 (microphone)", [[5.8, 6.2], [5.8, 6.2], [2.5, 2.9]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-088", "ss-cpe.pdf", "Same Sky cpe (piezo indicator flanged)", [[38.5, 39.5], [15.5, 16.5]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-089", "ss-cpe-c.pdf", "Same Sky cpe-c (piezo disc)", [[12.6, 13.4], [12.6, 13.4], [2.3, 2.7]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-090", "ss-pj037a.pdf", "Same Sky pj037a (DC jack)", [[13.2, 14.2], [8.6, 9.2]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-091", "ss-pj063.pdf", "Same Sky pj063 (DC jack)", [[12.6, 13.4], [9.7, 10.4]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-092", "ss-sj1-3533.pdf", "Same Sky sj1-3533 (audio jack)", [[5.9, 6.5], [13.5, 18.4]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-093", "ss-tb001.pdf", "Same Sky tb001 (terminal block)", [[8.7, 9.3], [12.2, 12.8]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-094", "ss-tb007.pdf", "Same Sky tb007 (terminal block)", [[9.9, 10.6], [13.6, 14.4]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-095", "ss-cvs1508.pdf", "Same Sky cvs1508 (speaker)", [[14.6, 15.4], [7.0, 11.5]], { page: 1, group: "Same Sky", holes: null }),
  T("DS-096", "ss-ts02.pdf", "Same Sky ts02 (tactile switch)", [[5.8, 7.4], [5.8, 7.4]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-097", "ss-ts04.pdf", "Same Sky ts04 (tactile switch)", [[5.8, 6.4], [6.9, 7.6]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-098", "ss-cds25148.pdf", "Same Sky cds25148 (micro speaker)", [[24.6, 25.4], [13.6, 14.4], [4.2, 4.8]], { page: 2, group: "Same Sky", holes: null }),
  T("DS-099", "vi-1n4001.pdf", "Vishay 1n4001 (DO-41 diode)", [[1.9, 2.9], [4.0, 58]], { page: 4, group: "Vishay", holes: null }),
  T("DS-100", "vi-1n4148.pdf", "Vishay 1n4148 (DO-35 diode)", [[1.4, 1.9], [3.0, 58]], { page: 3, group: "Vishay", holes: null }),
  T("DS-101", "vi-4n35.pdf", "Vishay 4n35 (DIP-6 optocoupler)", [[6.8, 7.5], [6.2, 9.6]], { page: 6, group: "Vishay", holes: null }),
  T("DS-102", "vi-bpw34.pdf", "Vishay bpw34 (photodiode)", [[5.1, 5.8], [4.0, 4.8]], { page: 4, group: "Vishay", holes: null }),
  T("DS-103", "vi-bzx55.pdf", "Vishay bzx55 (DO-35 zener)", [[1.2, 1.9], [3.0, 62]], { page: 5, group: "Vishay", holes: null }),
  T("DS-104", "vi-cny17.pdf", "Vishay cny17 (DIP-6 optocoupler)", [[6.8, 7.8], [6.0, 10.2]], { page: 7, group: "Vishay", holes: null }),
  T("DS-105", "vi-tcrt5000.pdf", "Vishay tcrt5000 (reflective sensor)", [[9.9, 10.5], [5.5, 6.1]], { page: 5, group: "Vishay", holes: null }),
  T("DS-106", "vi-tcst2103.pdf", "Vishay tcst2103 (slotted sensor)", [[24.1, 24.9], [6.0, 6.6], [10.5, 19.5]], { page: 5, group: "Vishay", holes: null }),
  T("DS-107", "vi-tsal6200.pdf", "Vishay tsal6200 (5mm IR LED)", [[4.8, 6.1], [8.3, 36]], { page: 4, group: "Vishay", holes: null }),
  T("DS-108", "vi-tsal6400.pdf", "Vishay tsal6400 (5mm IR LED)", [[4.8, 6.1], [8.3, 36]], { page: 4, group: "Vishay", holes: null }),
  T("DS-109", "vi-tsop382.pdf", "Vishay tsop382 (IR receiver)", [[4.5, 5.1], [4.7, 5.3], [7.9, 31]], { page: 7, group: "Vishay", holes: null }),
  T("DS-110", "vi-tsop4838.pdf", "Vishay tsop4838 (IR receiver)", [[4.0, 5.9], [5.7, 6.3], [7.9, 31]], { page: 7, group: "Vishay", holes: null }),
  T("DS-111", "rec-r1se.pdf", "Recom DC/DC r1se", [[12.4, 13.1], [10.4, 11.2], [6.7, 7.3]], { page: 5, group: "Recom DC/DC", holes: null }),
  T("DS-112", "rec-r1sx.pdf", "Recom DC/DC r1sx", [[12.4, 13.1], [10.8, 12.3], [5.3, 7.1]], { page: 5, group: "Recom DC/DC", holes: null }),
  T("DS-113", "rec-r78b.pdf", "Recom DC/DC r78b", [[11.2, 11.8], [8.2, 8.8]], { page: 5, group: "Recom DC/DC", holes: null }),
  T("DS-114", "rec-r78e.pdf", "Recom DC/DC r78e", [[11.3, 11.9], [8.2, 8.8]], { page: 3, group: "Recom DC/DC", holes: null }),
  T("DS-115", "rec-rac03.pdf", "Recom DC/DC rac03", [[27.6, 28.9], [22.6, 23.9]], { page: 6, group: "Recom DC/DC", holes: null }),
  T("DS-116", "rec-rac05.pdf", "Recom DC/DC rac05", [[25.0, 25.9], [25.0, 25.9]], { page: 5, group: "Recom DC/DC", holes: null }),
  T("DS-117", "rec-rs3.pdf", "Recom DC/DC rs3", [[21.5, 22.1], [8.9, 9.5]], { page: 5, group: "Recom DC/DC", holes: null }),
  T("DS-118", "rec-rpm.pdf", "Recom DC/DC rpm", [[11.9, 12.5], [11.9, 12.5], [3.5, 4.0]], { page: 8, group: "Recom DC/DC", holes: null }),
  T("DS-119", "mw-gst25.pdf", "Mean Well supply gst25", [[92, 94], [53, 55], [35, 37]], { page: 3, group: "Mean Well supply", holes: null }),
  T("DS-120", "mw-hdr15.pdf", "Mean Well supply hdr15", [[16.8, 18.3], [89, 91], [53, 59]], { page: 4, group: "Mean Well supply", holes: null }),
  T("DS-121", "mw-irm05.pdf", "Mean Well supply irm05", [[45.0, 46.4], [24.8, 26.0], [20.8, 22.2]], { page: 3, group: "Mean Well supply", holes: null }),
  T("DS-122", "mw-irm20.pdf", "Mean Well supply irm20", [[51.7, 53.1], [26.6, 27.8], [23.3, 24.7]], { page: 3, group: "Mean Well supply", holes: null }),
  T("DS-123", "mw-lrs100.pdf", "Mean Well supply lrs100", [[128, 130], [96, 98], [29, 31]], { page: 4, group: "Mean Well supply", holes: null }),
  T("DS-124", "mw-lrs50.pdf", "Mean Well supply lrs50", [[98, 100], [81, 83], [29, 31]], { page: 4, group: "Mean Well supply", holes: null }),
  T("DS-125", "mw-rs15.pdf", "Mean Well supply rs15", [[61.5, 63.5], [50, 52], [27, 29]], { page: 2, group: "Mean Well supply", holes: null }),
  T("DS-126", "ham-1457c.pdf", "Hammond 1457c", [[88.9, 89.9], [62.4, 63.6], [34.4, 35.6]], { page: 1, group: "Hammond", holes: null }),
  T("DS-127", "ham-1590g.pdf", "Hammond 1590g", [[99.4, 100.6], [49.4, 50.6], [24.4, 26.1]], { page: 1, group: "Hammond", holes: null }),
  T("DS-128", "ham-1590p1.pdf", "Hammond 1590p1", [[152.3, 153.7], [82.3, 83.8], [49.6, 51.2]], { page: 1, group: "Hammond", holes: null }),
  T("DS-129", "ham-1590wb.pdf", "Hammond 1590wb", [[111.7, 113.1], [59.8, 61.2], [30.3, 31.7]], { page: 1, group: "Hammond", holes: null }),
  T("DS-130", "ham-1591b.pdf", "Hammond 1591b", [[111.3, 112.7], [61.3, 62.7], [30.2, 31.6]], { page: 1, group: "Hammond", holes: null }),
  T("DS-131", "ham-159za.pdf", "Hammond 159za", [[101.5, 103.3], [56.4, 58.0], [66.0, 67.6]], { page: 1, group: "Hammond", holes: null }),
  T("DS-132", "ham-166l12.pdf", "Hammond 166l12", [[81.5, 83.7], [49.8, 51.8], [49.8, 51.8]], { page: 1, group: "Hammond", holes: null }),
  T("DS-133", "ham-270x.pdf", "Hammond 270x", [[54.0, 57.2], [61.9, 65.1], [65.1, 68.3]], { page: 1, group: "Hammond", holes: null }),
  T("DS-134", "ham-125c.pdf", "Hammond 125c", [[69.8, 73.0], [41.0, 46.2]], { page: 1, group: "Hammond", holes: null }),
  T("DS-135", "pololu-25d.pdf", "Pololu 25d", [[17.5, 18.1], [20.0, 20.6], [1.4, 2.0]], { page: 1, group: "Pololu", holes: null }),
  T("DS-136", "pololu-nema17.pdf", "Pololu nema17", [[41.5, 43.2], [41.5, 43.2]], { page: 1, group: "Pololu", holes: null }),
  T("DS-137", "pololu-hub.pdf", "Pololu hub", [[6.3, 6.9], [9.3, 10.6], [2.1, 2.5]], { page: 8, group: "Pololu", holes: null }),
  T("DS-138", "pololu-servo.pdf", "Pololu servo", [[54.0, 55.0], [20.0, 21.0]], { page: 3, group: "Pololu", holes: null }),
  T("DS-139", "rpi-3b.pdf", "Raspberry Pi 3b", [[84.5, 88.5], [55.5, 57.0]], { page: 1, group: "Raspberry Pi", holes: null }),
  T("DS-140", "rpi-4.pdf", "Raspberry Pi 4", [[84.5, 88.5], [55.5, 57.0]], { page: 1, group: "Raspberry Pi", holes: null }),
  T("DS-141", "rpi-5.pdf", "Raspberry Pi 5", [[84.5, 88.5], [55.5, 57.0]], { page: 1, group: "Raspberry Pi", holes: null }),
  T("DS-142", "rpi-zero.pdf", "Raspberry Pi zero", [[64.5, 66.0], [29.5, 30.6]], { page: 1, group: "Raspberry Pi", holes: null }),
  T("DS-143", "ard-nano.pdf", "Arduino nano", [[42.5, 44.0], [17.5, 18.6]], { page: 11, group: "Arduino", holes: null }),
  T("DS-144", "ard-uno.pdf", "Arduino uno", [[65.5, 69.0], [50.3, 53.8]], { page: 11, group: "Arduino", holes: null }),
  T("DS-145", "rpi-pico.pdf", "Raspberry Pi pico", [[50.5, 52.8], [20.5, 21.5]], { page: 7, group: "Raspberry Pi", holes: null }),
  T("DS-146", "rpi-pico2.pdf", "Raspberry Pi pico2", [[50.5, 52.8], [20.5, 21.5]], { page: 8, group: "Raspberry Pi", holes: null }),
  T("DS-147", "mw-lrs35.pdf", "Mean Well supply lrs35", [[98, 100], [81, 83], [29, 31]], { page: 4, group: "Mean Well supply", holes: null }),
  T("DS-148", "mw-irm10.pdf", "Mean Well supply irm10", [[45.0, 46.4], [24.8, 26.0], [20.8, 22.2]], { page: 3, group: "Mean Well supply", holes: null }),
  T("DS-149", "mw-hdr30.pdf", "Mean Well supply hdr30", [[34.3, 35.7], [89, 91], [54, 59]], { page: 4, group: "Mean Well supply", holes: null }),
  T("DS-150", "mw-rs25.pdf", "Mean Well supply rs25", [[77, 79], [50, 52], [27, 29]], { page: 2, group: "Mean Well supply", holes: null }),
];
// boss = a shaft/bushing diameter some Boss row must read; pins = a Pin grid row (true) whose pitch is in range ({ pitch }).
const SHEETS4 = [
  T("MC-01", "omc-8HS11-0204S.pdf", "Stepper motor 8HS11-0204S: flange 20.3, body 27.3, shaft Ø4 × 10", [[18.8, 20.8], [18.8, 20.8], [35.3, 40.3]], {page: 1, group: "Stepper motor", holes: null, boss: [3.8, 4.2]}),
  T("MC-02", "omc-11HS12-0674S.pdf", "Stepper motor 11HS12-0674S: flange 28.2, body 33, shaft Ø5 × 20", [[26.7, 28.7], [26.7, 28.7], [51, 56]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-03", "omc-11HS18-0674S.pdf", "Stepper motor 11HS18-0674S: flange 28.2, body 45, shaft Ø5 × 20", [[26.7, 28.7], [26.7, 28.7], [63, 68]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-04", "omc-14HS11-1004S.pdf", "Stepper motor 14HS11-1004S: flange 35.2, body 28, shaft Ø5 × 24", [[33.7, 35.7], [33.7, 35.7], [50, 55]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-05", "omc-14HS13-0804S.pdf", "Stepper motor 14HS13-0804S: flange 35.2, body 34.8, shaft Ø5 × 24", [[33.7, 35.7], [33.7, 35.7], [56.8, 61.8]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-06", "omc-17HS08-1004S.pdf", "Stepper motor 17HS08-1004S: flange 42.3, body 20.5, shaft Ø5 × 20", [[40.8, 42.8], [40.8, 42.8], [38.5, 43.5]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-07", "omc-17HS10-0704S.pdf", "Stepper motor 17HS10-0704S: flange 42.3, body 25, shaft Ø5 × 20", [[40.8, 42.8], [40.8, 42.8], [43, 48]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-08", "omc-17HS13-0404S.pdf", "Stepper motor 17HS13-0404S: flange 42.3, body 34, shaft Ø5 × 20", [[40.8, 42.8], [40.8, 42.8], [52, 57]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-09", "omc-17HS16-2004S1.pdf", "Stepper motor 17HS16-2004S1: flange 42.3, body 39, shaft Ø5 × 23", [[40.8, 42.8], [40.8, 42.8], [60, 65]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-10", "omc-17HS24-2104S.pdf", "Stepper motor 17HS24-2104S: flange 42.3, body 60, shaft Ø5 × 24", [[40.8, 42.8], [40.8, 42.8], [82, 87]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 8.1]}),
  T("MC-11", "omc-17LS19-1684E-300G.pdf", "Stepper motor 17LS19-1684E-300G: flange 42.3, body 48, shaft Ø8 × 300", [[40.8, 42.8], [40.8, 42.8], [330, 360]], {page: 1, group: "Stepper motor", holes: null, boss: [7.5, 8.2]}),
  T("MC-12", "omc-23HS22-2804S.pdf", "Stepper motor 23HS22-2804S: flange 57.3, body 56, shaft Ø6.35 × 21", [[55.8, 57.8], [55.8, 57.8], [75, 80]], {page: 1, group: "Stepper motor", holes: null, boss: [6.15, 6.55]}),
  T("MC-13", "omc-23HS30-2804S.pdf", "Stepper motor 23HS30-2804S: flange 57.3, body 76.5, shaft Ø6.35 × 21", [[55.8, 57.8], [55.8, 57.8], [95.5, 100.5]], {page: 1, group: "Stepper motor", holes: null, boss: [6.15, 6.55]}),
  T("MC-14", "omc-23HS45-4204S.pdf", "Stepper motor 23HS45-4204S: flange 57.3, body 113, shaft Ø10 × 24", [[55.8, 57.8], [55.8, 57.8], [135, 140]], {page: 1, group: "Stepper motor", holes: null, boss: [9.7, 10.3]}),
  T("MC-15", "omc-24HS39-4204D.pdf", "Stepper motor 24HS39-4204D: flange 60, body 100, shaft Ø8 × 21", [[58.5, 60.5], [58.5, 60.5], [119, 137]], {page: 1, group: "Stepper motor", holes: null, boss: [7.8, 8.2]}),
  T("MC-16", "omc-34HS59-6004S.pdf", "Stepper motor 34HS59-6004S: flange 86, body 151.5, shaft Ø14 × 37", [[84.5, 86.5], [84.5, 86.5], [186.5, 191.5]], {page: 1, group: "Stepper motor", holes: null, boss: [13.8, 14.2]}),
  T("MC-17", "17HS19-2004S1.pdf", "Stepper motor 17HS19-2004S1: flange 42.3, body 48, shaft Ø5 × 24", [[40.8, 42.8], [40.8, 42.8], [70, 75]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-18", "SY42STH38-1684A.pdf", "Stepper motor SY42STH38-1684A: flange 42.3, body 38, shaft Ø5 × 24", [[40.8, 42.8], [40.8, 42.8], [60, 65]], {page: 1, group: "Stepper motor", holes: null, boss: [4.8, 5.2]}),
  T("MC-19", "0900766b815062e6.pdf", "DC motor 250 W Ø90 × 155, shaft Ø7.93", [[88, 92], [88, 92], [155, 200]], {page: 1, group: "DC motor", holes: null, boss: [7.6, 8.2]}),
  T("MC-20", "gm1.pdf", "Gear motor gm1, shaft Ø8", [[42, 46.5], [128, 145]], {page: 2, group: "Gear motor", holes: null, boss: [7.7, 8.3]}),
  T("MC-21", "gm2.pdf", "Gear motor gm2, shaft Ø6", [[35, 48], [75, 110]], {page: 2, group: "Gear motor", holes: null, boss: [5.7, 6.3]}),
  T("MC-22", "gm3.pdf", "Gear motor gm3, shaft Ø4", [[25, 33], [48, 62]], {page: 2, group: "Gear motor", holes: null, boss: [3.7, 4.3]}),
  T("MC-23", "gm4.pdf", "Gear motor gm4, shaft Ø8", [[42, 46.5], [110, 145]], {page: 2, group: "Gear motor", holes: null, boss: [7.7, 8.3]}),
  T("MC-24", "gm5.pdf", "Gear motor gm5, shaft Ø3", [[11, 13], [22, 35]], {page: 2, group: "Gear motor", holes: null, boss: [2.7, 3.3]}),
  T("MC-25", "gm6.pdf", "Gear motor gm6, shaft Ø6", [[36, 40], [36, 40], [63, 100]], {page: 2, group: "Gear motor", holes: null, boss: [5.7, 6.3]}),
  T("MC-26", "gm7.pdf", "Gear motor gm7, shaft Ø6", [[35, 40], [95, 106]], {page: 2, group: "Gear motor", holes: null, boss: [5.7, 6.3]}),
  T("MC-27", "gm8.pdf", "Gear motor gm8, shaft Ø6", [[33, 37], [85, 95]], {page: 2, group: "Gear motor", holes: null, boss: [5.7, 6.3]}),
  T("MC-28", "gm9.pdf", "Gear motor gm9, shaft Ø3", [[15.5, 16.5], [15.5, 16.5], [46, 62]], {page: 3, group: "Gear motor", holes: null, boss: [2.7, 3.3]}),
  T("MC-29", "cui-mj-3536.pdf", "DC jack 10 × 16, M6 bushing", [[9.5, 10.5], [15.5, 19.5]], {page: 2, holes: null, pins: true, group: "Jack", boss: [5.8, 6.2]}),
  T("MC-30", "cui-pj-031d.pdf", "DC jack 5 × 11 × 7.4", [[4.7, 5.3], [10.8, 11.4]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-31", "cui-pj-037a.pdf", "DC jack 8.9 × 13.8", [[8.6, 9.2], [13.5, 14.1]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-32", "cui-pj-047ah.pdf", "DC jack 7.6 × 11.5", [[7.3, 7.9], [11.2, 11.8]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-33", "cui-pj-063ah.pdf", "DC jack 10 × 13 × 9", [[9.7, 10.3], [12.7, 13.3]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-34", "cui-pj-102a.pdf", "DC jack 9 × 14.4 × 11", [[8.7, 9.3], [14.1, 14.7]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-35", "cui-pj-202a.pdf", "DC jack 9 × 14.4 × 11", [[8.7, 9.3], [14.1, 14.7]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-36", "cui-pj002a.pdf", "DC jack 9 × 14.4 × 11", [[8.7, 9.3], [14.1, 14.7]], {page: 2, holes: null, pins: true, group: "Jack"}),
  T("MC-37", "cui-sj-3524.pdf", "Audio jack SMT 6 × 14.5 × 5 (SMT pads, locating pegs, no through pins)", [[5.7, 6.3], [14.2, 14.8]], {page: 2, holes: null, group: "Jack"}),
  T("MC-38", "cui-sp-3541.pdf", "Audio plug 3.5 mm, 26.6 long", [[26, 27.2]], {page: 2, holes: null, group: "Jack"}),
  T("MC-39", "cui-tb001-500.pdf", "Terminal block 5.00 pitch, 9 deep, 12.5 high", [[8.7, 9.3], [12.2, 12.8]], {page: 2, holes: null, pins: {pitch: [4.9, 5.1]}, group: "Terminal block"}),
  T("MC-40", "cui-tb002-500.pdf", "Terminal block 5.00 pitch, 7.6 deep, 10 high", [[7.3, 7.9], [9.7, 10.3]], {page: 2, holes: null, pins: {pitch: [4.9, 5.1]}, group: "Terminal block"}),
  T("MC-41", "cui-tb006-508.pdf", "Terminal block 5.08 pitch, 8.2 deep, 10 high", [[7.9, 8.5], [9.7, 10.3]], {page: 2, holes: null, pins: {pitch: [5.0, 5.15]}, group: "Terminal block"}),
  T("MC-42", "cui-tb007-508.pdf", "Terminal block 5.08 pitch, 10.25 deep, 14 high", [[9.95, 10.55], [13.7, 14.3]], {page: 2, holes: null, pins: {pitch: [5.0, 5.15]}, group: "Terminal block"}),
  T("MC-43", "cui-tb009-508.pdf", "Terminal block 5.08 pitch, 10.5 deep, 18 high", [[10.2, 10.8], [17.7, 18.3]], {page: 2, holes: null, pins: {pitch: [5.0, 5.15]}, group: "Terminal block"}),
  T("MC-44", "cui-uj31-ch-g1-smt-tr.pdf", "USB-C receptacle 8.94 × 10 × 3.4", [[8.6, 9.3], [9.5, 10.3]], {page: 2, holes: null, pins: true, group: "USB"}),
  T("MC-45", "ds1.pdf", "D-sub DE-9 shell 30.81 × 14.85 × 12.55", [[30.5, 31.1], [14.5, 15.2], [12.2, 12.9]], {page: 2, holes: null, group: "D-sub"}),
  T("MC-46", "ds2.pdf", "D-sub DE-9 shell 30.81 × 10.85 × 12.55", [[30.5, 31.1], [10.5, 11.2], [12.2, 12.9]], {page: 2, holes: null, group: "D-sub"}),
  T("MC-47", "ds4.pdf", "D-sub DE-9 shell 30.81 × 10.85 × 12.55", [[30.5, 31.1], [10.5, 11.2], [12.2, 12.9]], {page: 2, holes: null, group: "D-sub"}),
  T("MC-48", "hdr2.pdf", "Female header 7 way 2.54, 18.28 × 2.5 × 8.5", [[17.7, 18.5], [2.3, 2.7]], {page: 1, holes: null, pins: {pitch: [2.5, 2.6]}, group: "Pin header"}),
  T("MC-49", "hdr3.pdf", "Phoenix MCV 12 way 3.81, 47.11 × 7.25", [[46.6, 47.6], [6.9, 7.6]], {page: 3, holes: null, pins: {pitch: [3.76, 3.86]}, group: "Pin header"}),
  T("MC-50", "hdr4.pdf", "Phoenix MSTBA 10 way 5.08, 50.62 × 12", [[50.1, 51.1], [11.5, 12.3]], {page: 3, holes: null, pins: {pitch: [5.0, 5.15]}, group: "Pin header"}),
  T("MC-51", "hdr5.pdf", "WAGO 714-142 12 way 3.5, 43.4 long", [[43, 43.8]], {page: 1, holes: null, pins: {pitch: [3.45, 3.55]}, group: "Pin header"}),
  T("MC-52", "hdr6.pdf", "Phoenix MC 2 way 3.81, 9.01 × 10.85", [[8.7, 9.3], [10.5, 11.2]], {page: 3, holes: null, pins: {pitch: [3.76, 3.86]}, group: "Pin header"}),
  T("MC-53", "hdr7.pdf", "Phoenix PC 4 6 way 7.62, 45.7 × 29", [[45.2, 46.2], [28.5, 29.5]], {page: 3, holes: null, pins: {pitch: [7.55, 7.7]}, group: "Pin header"}),
  T("MC-54", "A700000015729843.pdf", "RS PRO pin header 2.54", [], {page: 3, holes: null, pins: {pitch: [2.5, 2.6]}, group: "Pin header"}),
  T("MC-55", "62651_2246.pdf", "PLS pin header 2.54, 2.5 wide", [[2.3, 2.7]], {page: 1, holes: null, pins: {pitch: [2.5, 2.6]}, group: "Pin header"}),
];
const LIST = ROUND === "4" ? SHEETS4 : ROUND === "3" ? SHEETS3 : SHEETS;

const { browser, pg } = await open("aidatasheets");
const calls = [];
await pg.route("https://openrouter.ai/**", async route => {
  const r = route.request(), t0 = Date.now();
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET, POST" };
  if (r.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
  const headers = { ...r.headers() };
  for (const h of ["host", "origin", "referer", "content-length", "accept-encoding"]) delete headers[h];
  const rec = { url: r.url(), size: (r.postData() ?? "").length };
  try {
    const res = await fetch(r.url(), { method: r.method(), headers, body: r.method() === "GET" ? undefined : r.postDataBuffer() });
    const body = Buffer.from(await res.arrayBuffer());
    rec.status = res.status; rec.ms = Date.now() - t0; rec.reply = body.toString("utf8");
    calls.push(rec);
    return route.fulfill({ status: res.status, headers: { ...cors, "content-type": res.headers.get("content-type") ?? "application/json" }, body }).catch(() => {});
  } catch (e) {
    rec.status = 0; rec.ms = Date.now() - t0; rec.reply = String(e); calls.push(rec);
    return route.abort().catch(() => {});
  }
});

// Set-up by hand, as RM-0.
await pg.keyboard.press("Control+i");
await pg.waitForSelector("#rp-ai.on");
await pg.keyboard.press("Control+,");
await pg.click("#pt-assistant");
await pg.selectOption("#pp-assistant [data-ai=provider]", "openrouter");
await pg.click("#pp-assistant [data-ai=key]");
await pg.keyboard.type(KEY, { delay: 2 });
await pg.fill("#pp-assistant [data-ai=fast]", MODEL);
await pg.fill("#pp-assistant [data-ai=reasoning]", MODEL);
await pg.click("#prefs-dlg [data-a=ok]");
await pg.waitForFunction(() => document.querySelector("#ai-btn").dataset.state === "ready", null, { timeout: 10000 });
await pg.click(".ai-fromdrw > summary");
await pg.waitForSelector('.ai-fromdrw[open] [data-fd="file"]');

const inside = (v, [a, b]) => v >= a - 1e-6 && v <= b + 1e-6;
/** Sorted extents matched against the ranges, best pairing (ranges sorted by their middle). */
function boxFits(ext, ranges) {
  const e = [...ext].sort((a, b) => a - b), want = [...ranges].sort((a, b) => (a[0] + a[1]) - (b[0] + b[1]));
  if (want.length === 3) return want.every((r, i) => inside(e[i], r));
  // two ranges: each must be met by some extent
  return want.every(r => e.some(v => inside(v, r)));
}

for (const sh of LIST) {
  if (ONLY.length && !ONLY.includes(sh.id)) continue;
  const n = calls.length, t0 = Date.now();
  await pg.setInputFiles('[data-fd="input"]', { name: sh.file, mimeType: "application/pdf", buffer: readFileSync(`${DS}/${sh.file}`) });
  // The new file must be loaded (no table left from the sheet before) before Read.
  await pg.waitForFunction(() => !document.querySelector("[data-fd-row]") && document.querySelector('[data-fd="read"]:not([disabled])'), null, { timeout: 60000 });
  if (sh.page && sh.page > 1) {
    await pg.waitForSelector(`[data-fd-page="${sh.page - 1}"]`, { timeout: 60000 });
    await pg.click(`[data-fd-page="${sh.page - 1}"]`); await idle(pg);
  }
  await pg.click('[data-fd="read"]');
  await pg.waitForSelector("[data-v=fdreading]", { timeout: 10000 }).catch(() => {});
  while (calls.length === n && Date.now() - t0 < 300000) await pg.waitForTimeout(500);
  // A reading with no answer in 5 minutes is stopped with Stop, as a person would, and counts as a failure.
  const hung = await pg.waitForFunction(() => !document.querySelector("[data-v=fdreading]"), null, { timeout: 300000 }).then(() => false, () => true);
  if (hung) { await pg.click('[data-fd="stop"]').catch(() => {}); await pg.waitForTimeout(1000); }
  await idle(pg);
  const table = await pg.evaluate(() => ({
    err: document.querySelector("[data-v=fderr]")?.textContent ?? "",
    rows: [...document.querySelectorAll("[data-fd-row]")].map(li => ({
      name: li.querySelector(".ai-fdrh strong")?.textContent ?? "",
      cells: Object.fromEntries([...li.querySelectorAll("[data-fd-v]")].map(i => [i.dataset.fdV.split(":")[1], `${i.value}${i.closest(".ai-fdin")?.querySelector(".ai-cellmark")?.dataset.mark?.[0] ?? ""}`])),
    })),
    why: document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "",
    canBuild: !document.querySelector('[data-fd="build"]')?.disabled,
  }));
  const imgT = await snap(pg, `${sh.id}-table`);
  // A hole the sheet places by a note only: type its centre by hand (middle of the width, 2.8 mm from the far edge), as a person would.
  let typed = null;
  for (let k = 0; k < 3 && !table.canBuild && /Depth is missing/.test(table.why2 ?? table.why); k++) {
    // A tab hole goes through: tick Through, as a person would.
    const thru = await pg.$("[data-fd-thru]");
    if (!thru) break;
    await thru.click().catch(() => pg.click("[data-fd-thru]").catch(() => {})); await idle(pg);
    table.canBuild = await pg.evaluate(() => !document.querySelector('[data-fd="build"]')?.disabled);
    table.why2 = await pg.evaluate(() => document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "");
    typed = (typed ?? "") + "thru ";
  }
  // A shaft length, pin size or place count the sheet does not print (a family table): type a plain one (10 mm shaft, Ø0.6 pin, 2 places, 3 mm leads, 2.54 pitch), as a person would.
  for (const [key, v] of [["h", "10"], ["d", "0.6"], ["nx", "2"], ["len", "3"], ["px", "2.54"]]) {
    for (let k = 0; k < 6 && !table.canBuild; k++) {
      const f = (await pg.$$(`[data-fd-v$=":${key}"]`))[k];
      if (!f) break;
      if ((await f.inputValue()).trim()) continue;
      typed = (typed ?? "") + `${key}=${v} `;
      await f.click(); await f.fill(v); await pg.keyboard.press("Tab"); await idle(pg);
      table.canBuild = await pg.evaluate(() => !document.querySelector('[data-fd="build"]')?.disabled);
      table.why2 = await pg.evaluate(() => document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "");
    }
  }
  if (!table.canBuild && /Centres/.test(table.why2 ?? table.why)) {
    const blk = table.rows.find(r => /block/i.test(r.name));
    const L = parseFloat(blk?.cells.L), W = parseFloat(blk?.cells.W);
    // A field typed into redraws the table: look the fields up again each time.
    for (let k = 0; k < 8; k++) {
      const f = (await pg.$$('[data-fd-v$=":at"]'))[k];
      if (!f) break;
      if ((await f.inputValue()).trim()) continue;
      // A cylinder's centres count from its axis: a lone hole sits on it.
      // Each further hole one row lower, so two holes never share a place (a hole inside another cuts nothing).
      const y = W - 2.8 - 8 * k, at = sh.at ?? (blk ? (y > 1 ? `${(L / 2).toFixed(2)}, ${y.toFixed(2)}` : `${(L * (k + 1) / 9).toFixed(2)}, ${(W / 2).toFixed(2)}`) : `${(4 * k).toFixed(2)}, 0`);
      typed = (typed ?? "") + at;
      await f.click(); await f.fill(at); await pg.keyboard.press("Tab"); await idle(pg);
    }
    table.canBuild = await pg.evaluate(() => !document.querySelector('[data-fd="build"]')?.disabled);
    table.why2 = await pg.evaluate(() => document.querySelector("[data-v=fdbuildwhy]")?.textContent ?? "");
  }
  let built = null, imgB = null;
  if (table.canBuild && await pg.$('[data-fd="build"]')) {
    await pg.click('[data-fd="build"]');
    await pg.waitForFunction(() => document.querySelector("[data-fd-view]") || document.querySelector(".ai-fd-cmp") && !document.querySelector('[data-fd="build"]')?.textContent.includes("…"), null, { timeout: 300000 }).catch(() => {});
    await pg.waitForFunction(() => !document.querySelector(".ai-fd-cmp [role=status]"), null, { timeout: 60000 }).catch(() => {});
    await idle(pg);
    built = await pg.evaluate(() => {
      const d = window.__sv.model?.last();
      const b = d?.box ?? null;
      return { volume: d?.props?.volume ?? 0, box: document.querySelector("[data-v=fdbox]")?.textContent ?? "",
        made: [...document.querySelectorAll("[data-fd-cmp]")].map(e => `${e.textContent}`), ext: b ? [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z] : null };
    });
    if (!built.ext) built.ext = (built.box.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    imgB = await snap(pg, `${sh.id}-built`);
  }
  const holes = table.rows.filter(r => /hole/i.test(r.name));
  const holeDs = holes.map(r => parseFloat(r.cells.d));
  const centres = holes.flatMap(r => String(r.cells.at ?? "").replace(/[a-z]$/, "").split(";").map(p => p.split(",").map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite)));
  const blk = table.rows.find(r => /block|cylinder/i.test(r.name));
  // A sheet's body sizes leave the leads out: with pins under the part the body box is the built box less the pin length.
  const pinLen = Math.max(0, ...table.rows.filter(r => /pin grid/i.test(r.name)).map(r => parseFloat(r.cells.len) || 0), /len=3/.test(typed ?? "") ? 3 : 0);
  const boxOk = !!built && (boxFits(built.ext, sh.box) || (pinLen > 0 && boxFits([built.ext[0], built.ext[1], built.ext[2] - pinLen], sh.box)));
  const holesOk = sh.holes === null || (sh.holes.every(r => holeDs.some(d => inside(d, r))) && (sh.holes.length > 0 || holeDs.length === 0));
  let posOk = true, pos = null;
  if (sh.pitch) {
    const span = k => centres.length ? Math.max(...centres.map(c => c[k])) - Math.min(...centres.map(c => c[k])) : 0;
    pos = { n: centres.length, sx: span(0), sy: span(1) };
    posOk = !typed && centres.length >= 4 && inside(pos.sx, sh.pitch) && inside(pos.sy, sh.pitch);
  } else if (sh.mid) {
    const L = parseFloat(blk?.cells.L), W = parseFloat(blk?.cells.W);
    pos = { centres, L, W };
    posOk = !typed && centres.length >= 1 && centres.every(([x, y]) => Math.abs(x - L / 2) <= 0.5 || Math.abs(y - W / 2) <= 0.5);
  }
  const bossDs = table.rows.filter(r => /boss/i.test(r.name)).map(r => parseFloat(r.cells.d));
  const bossOk = !sh.boss || bossDs.some(d => inside(d, sh.boss));
  const pinRows = table.rows.filter(r => /pin/i.test(r.name));
  const pitches = pinRows.flatMap(r => [parseFloat(r.cells.px), parseFloat(r.cells.py)]).filter(Number.isFinite);
  const pinsOk = !sh.pins || pinRows.length > 0 && (sh.pins === true || pitches.some(v => inside(v, sh.pins.pitch)));
  const mine = calls.slice(n);
  check(sh.id, boxOk && holesOk && posOk && bossOk && pinsOk, `${sh.what}: part box, holes and hole places within the sheet's limits`,
    { group: sh.group, page: sh.page, s: Math.round((Date.now() - t0) / 1000), requests: mine.length, statuses: mine.map(c => c.status), err: hide(table.err), table: table.rows, why: table.why, typed, why2: table.why2, built, holeDs, pos, boxOk, holesOk, posOk, bossDs, bossOk, pitches, pinsOk }, imgT, imgB);
  if (await pg.$("#rp-ai [data-ai=discard]")) { await pg.click("#rp-ai [data-ai=discard]"); await idle(pg); }
}
const sum = calls.filter(c => /chat\/completions/.test(c.url)).map(c => { let tok = null; try { tok = JSON.parse(c.reply).usage ?? null; } catch {} return { status: c.status, ms: c.ms, sent: c.size, tok }; });
check("RM-ds-usage", true, "requests made", { n: sum.length, calls: sum });
await finish(browser, pg);
