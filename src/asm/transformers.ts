// Toolbox round 7: transformers and chokes for a chassis, every model with the sizes of its own Hammond drawing
// (hammfg.com/files/parts/pdf/<model>.pdf), in inches: A across, B deep, C high, D and E the mounting holes across and deep.
// Ways of mounting: four slotted feet (covers or an open coil), an open frame on two holes, through the chassis on four studs,
// through it on four holes in the core, and a potted case with four threaded inserts.
// Covers, core and coil inside those sizes are drawn. z = 0 is the chassis, the first mounting hole is on the axis. Pure.
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

const Z = n(0), IN = 25.4, inch = (v: number) => +(v * IN).toFixed(2), half = (a: E) => mul(a, 0.5);
const lines = (text: string) => text.trim().split("\n").flatMap(l => l.split(";")).map(l => l.trim().split(" "));
const src = (m: string) => `Hammond ${m}`;

/** Four slots: model A B C D E, slot width x length (0.203 x 0.375 when left out), depth over the feet where the drawing gives it.
 * (1750W: 2.8 there would cut its own slots open, so the usual depth is drawn.) The core between the feet is drawn: a low one (wider than high) reaches closer to its slots. */
const feet = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ey, W = 0.203, L = 0.375, F = Ey + 1.87 * L] = v.map(Number);
  return [m, { d: inch(W), src: src(m), x: { FlangeW: inch(A), Depth: inch(B), Height: inch(C), HolePitch: inch(D), HolePitchY: inch(Ey), SlotW: inch(W), SlotL: inch(L), FeetY: inch(F), Stack: inch(C < A ? Ey - 1.9 * L : Ey - 0.35 * D) } }];
}));
/** Two holes, Ø 0.187 when left out: model A B C D hole. The frame's width goes with its size (Hammond 125, 159, 166 drawings, F). */
const FRAME: [number, number][] = [[2.1, 1.451], [2.45, 1.7], [2.9, 1.95], [3.3, 2.33], [3.75, 2.71], [4.2, 3.076], [9, 3.46]];
const channel = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, G = 0.187] = v.map(Number);
  return [m, { d: inch(G), src: src(m), x: { FlangeW: inch(A), Depth: inch(B), Height: inch(C), HolePitch: inch(D), HoleDia: inch(G), FrameW: inch(FRAME.find(f => A <= f[0])![1]) } }];
}));
/** Through the chassis: model A B C D E F = width, whole height, length, core above the chassis, studs across and along, stud length (0.75 when left out). */
const through = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ex, F, S = 0.75] = v.map(Number);
  return [m, { d: 4.2, src: src(m), x: { FlangeW: inch(A), Total: inch(B), FlangeL: inch(C), CoreH: inch(D), HolePitch: inch(Ex), HolePitchY: inch(F), StudL: inch(S) } }];
}));
/** A bare core with solder lugs, screwed through it: model A B C D E G = core across, depth over the coil, core along, holes across and along, their Ø.
 * The core's own thickness is not on the drawings: 0.55 of the depth is drawn. */
const lams = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ey, G] = v.map(Number);
  return [m, { d: inch(G), src: src(m), x: { FlangeW: inch(A), Total: inch(B), FlangeL: inch(C), StackH: inch(0.55 * B), HolePitch: inch(D), HolePitchY: inch(Ey), HoleDia: inch(G) } }];
}));
/** Potted: model A B C D E F G H = across, along, high, inserts across and along, lead holes apart, tapping Ø, lead holes Ø. */
const potted = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ey, F, G, H] = v.map(Number);
  return [m, { d: 6.35, src: src(m), x: { FlangeW: inch(A), Depth: inch(B), Height: inch(C), HolePitch: inch(D), HolePitchY: inch(Ey), LeadPitch: inch(F), TapDia: inch(G), TapL: 12.7, LeadDia: inch(H) } }];
}));

const TABLES = {
  trpx: feet(`
    369AX 2.5 2.75 3.06 2 1.688; 369BX 2.5 2.75 3.06 2 1.688; 369EX 2.5 2.75 3.06 2 1.688; 369JX 2.5 2.75 3.06 2 1.688
    370AX 2.5 2.75 3.06 2 1.688; 370BX 2.5 3 3.06 2 1.938; 370CX 2.5 3 3.06 2 1.938; 370DX 2.813 3.313 3.421 2.25 2.125; 370EX 3.125 3.75 3.81 2.5 2.438 0.203 0.4
    370FX 3.125 3.936 3.8 2.5 2.688 0.203 0.4; 370HX 3.125 4.186 3.8 2.5 2.938 0.203 0.4; 370JX 3.125 4.186 3.795 2.5 2.938 0.203 0.4; 370KX 3.75 4.188 4.53 3 3.063; 370LX 4.375 4.846 5.3 3.5 3.25 0.281 0.625
    372BX 3.125 3.436 3.8 2.5 2.188 0.203 0.4; 372DX 3.125 3.75 3.81 2.5 2.438 0.203 0.4; 372FX 3.125 3.936 3.8 2.5 2.688 0.203 0.4; 372HX 3.75 4 4.563 3 2.813; 372JX 3.75 4.436 4.56 3 3.313
    373BX 3.75 4 4.563 3 2.813; 373DX 3.125 3.436 3.8 2.5 2.188 0.203 0.4; 373EX 4.375 4.846 5.3 3.5 3.25 0.281 0.625; 373FX 4.375 5.096 5.3 3.5 3.5 0.281 0.625
    374AX 3.125 3.75 3.81 2.5 2.438 0.203 0.4; 374BX 3.75 3.935 4.563 3 2.813
    270AX 2.188 2.5 2.625 1.75 1.438 0.188 0.25; 270BX 2.5 2.685 3.06 2 1.688; 270DX 2.5 3 3.06 2 1.938; 270EX 2.5 3.685 3.06 2 2.688; 270FX 3.125 3.438 3.8 2.5 2.188 0.203 0.4; 270HX 3.125 3.936 3.8 2.5 2.688 0.203 0.4
    290GX 3.75 4.25 4.6 3.22 3.21 0.218 0.438; 290HX 3.75 4.256 4.531 3.25 3.186 0.219 0.438; 290NX 4.389 4.7 5.265 3.52 2.3 0.281 0.563; 290RX 3.756 5.58 4.6 3 4.156 0.281 0.563; 290SX 3.75 5.625 4.75 3 4.188; 291JX 3.125 4.436 3.796 2.5 3.188 0.203 0.4
    300BX 3.75 4.935 4.56 3 3.813; 369GX 2.5 2.75 3.06 2 1.688; 369HX 3.125 3.5 3.795 2.5 2.188 0.203 0.4; 369KX 3.125 4.186 3.795 2.5 2.938 0.203 0.4; 370MX 4.375 5.096 5.3 3.5 3.5 0.281 0.625; 372KX 4.375 5.596 5.3 3.5 4 0.281 0.625; 372LX 4.375 5.596 5.3 3.5 4 0.281 0.625
    373HX 4.375 5.596 5.3 3.5 4 0.281 0.625; 373JX 5.281 6.596 6.36 4.25 5 0.281 0.75; 378CX 4.375 6 5.25 3.5 4 0.281 0.625; 378X 3.75 4.188 4.56 3 3.063; 382X 3.75 4.936 4.563 3 3.813
    269AX 2.188 2.5 2.625 1.75 1.438 0.188 0.25; 269BX 2.188 2.5 2.625 1.75 1.438 0.188 0.25; 269EX 2.188 2.625 2.625 1.75 1.563 0.188 0.25; 269GX 2.188 2.625 2.625 1.75 1.563 0.188 0.25; 269JX 2.188 2.625 2.625 1.75 1.563 0.188 0.25
    270CX 2.5 2.685 3.06 2 1.688; 272BX 2.5 3.185 3.06 2 2.188; 272DX 2.5 3.685 3.06 2 2.688; 272FX 3.125 3.438 3.8 2.5 2.188 0.203 0.4; 272HX 3.125 3.936 3.8 2.5 2.688 0.203 0.4; 272JX 3.75 3.936 4.56 3 2.813; 273BX 3.125 3.936 3.8 2.5 2.688 0.203 0.4; 273DX 2.813 3.56 3.421 2.25 2.375
    274AX 3.125 3.688 3.8 2.5 2.438 0.203 0.4; 274BX 3.125 3.936 3.8 2.5 2.688 0.203 0.4; 275X 3.125 3.686 3.8 2.5 2.438 0.203 0.4; 276X 3.125 3.438 3.8 2.5 2.188 0.203 0.4; 278X 3.125 4.186 3.8 2.5 2.938 0.203 0.4; 278CX 3.75 4.936 4.56 3 3.813; 282X 3.75 4.436 4.56 3 3.313
    290VX 4.125 3.985 3.795 3.441 2.65 0.203 0.375 3.212; 291GX 4.5 3.8 3.75 3.75 2.5 0.281 0.563; 291YX 3.75 5.625 4.5 3 4.125 0.281 0.563 5.25`),
  tropx: feet(`
    1608A 2.5 2.7 3.06 2 1.667; 1609 2.5 2.75 3.06 2 1.69; 1615A 2.5 2.95 3.06 2 1.917; 1620A 2.5 3.45 3.06 2 2.417; 1645 2.5 3.75 3.06 2 2.69
    1650E 2.5 3.45 3.06 2 2.417; 1650F 2.5 3.5 3.06 2 2.488; 1650H 3.125 4 3.813 2.5 2.688; 1650K 3.125 4 3.813 2.5 2.688; 1650N 3.125 4.25 3.813 2.5 2.94; 1650P 3.125 4.25 3.813 2.5 2.94
    1650R 3.75 4.188 4.59 3 3.063; 1650T 3.75 4.435 4.59 3 3.313; 1650W 4.375 7.5 5.3 3.5 5.875 0.275 0.615
    1627SEA 3.75 4.94 4.59 3 3.875 0.2 0.38; 1628SEA 3.75 4.9 4.59 3 3.863; 1629SEA 3.75 4.9 4.59 3 3.863; 1630SEA 3.75 4.9 4.59 3 3.863; 1640SEA 3.75 4.9 4.59 3 3.863
    1608 2.5 2.75 3.06 2 1.69; 1609A 2.5 2.7 3.06 2 1.667; 1615 2.5 3.25 3.06 2 1.917; 1620 2.5 3.5 3.06 2 2.488; 1645A 2.5 3.7 3.06 2 2.667
    1650FA 2.5 3.45 3.06 2 2.417; 1650G 3.125 3.436 3.796 2.5 2.188 0.203 0.4; 1650HA 3.125 3.95 3.825 2.5 2.657; 1650J 3.125 3.7 3.825 2.5 2.407; 1650KA 3.125 3.936 3.796 2.5 2.688 0.203 0.4; 1650M 3.125 4.185 3.813 2.5 2.938; 1650NA 3.125 4.186 3.796 2.5 2.938 0.203 0.4; 1650PA 3.125 4.186 3.796 2.5 2.938 0.203 0.4
    1650RA 3.75 4.15 4.59 3 3.113; 1650TA 3.75 4.4 4.59 3 3.363; 1650WA 4.375 7.5 5.3 3.5 5.875 0.275 0.615; 1638SEA 3.75 4.9 4.59 3 3.863; 1642SE 4.375 7.5 5.3 3.5 5.906 0.281 0.625
    1750D 4.05 3.715 3.5 3.5 2.5 0.187 0.3 3.02; 1750G 3.32 3.75 3.81 2.5 2.44 0.25 0.375; 1750K 4.063 3.125 3.453 3.5 2 0.177 0.3 2.56; 1750L 4.05 3.05 3.46 3.5 1.94 0.187 0.3 2.49; 1750M 4.05 3.22 3.5 3.5 2 0.187 0.3 2.51; 1750N 3.125 3.35 3.8 2.5 2.45 0.188 0.406; 1750Q 3.125 3.28 3.75 2.5 2.438 0.188 0.406
    1750R 3.75 3.936 4.56 3 2.813; 1750T 3.125 3.3 3.8 2.5 2.438 0.188 0.406; 1750U 3.75 3.936 4.6 3.28 2.813; 1750V 3.125 3.325 3.78 2.5 2.438 0.188 0.406; 1750W 4.063 3.45 3.5 3.5 2.5 0.187 0.3; 1750Y 2.5 3.328 3.06 1.875 2.376 0.185 0.37
    1760K 4.063 3.238 3.485 3.5 2 0.177 0.3 2.56; 1760L 4.063 3.15 3.5 3.5 1.955 0.18 0.3 2.48; 1760W 4.063 3.465 3.5 3.5 2.25 0.187 0.3 2.79`),
  chokx: feet(`
    193A 2.5 2.935 3.062 2 1.938; 193B 2.5 2.685 3.062 2 1.688; 193C 2.5 2.935 3.062 2 1.938; 193D 2.5 3.185 3.06 2 2.188; 193G 3.125 3.185 3.795 2.5 1.938 0.203 0.4; 193H 2.5 2.685 3.062 2 1.688; 193J 3.125 3.685 3.795 2.5 2.438 0.203 0.4; 193K 2.5 3.185 3.06 2 2.188
    193M 3.75 4.436 4.53 3 3.313; 193P 3.75 4.436 4.56 3 3.39; 193Q 3.75 5.436 4.56 3 4.313; 193S 3.75 3.936 4.56 3 2.813; 193T 2.5 2.685 3.06 2 1.688; 193U 3.125 4.185 3.81 2.5 2.938 0.203 0.4; 193V 3.75 4.436 4.56 3 3.313
    194C 2.5 2.781 3 1.875 1.845 0.187 0.375; 194D 2.188 2.447 2.625 1.75 1.438 0.188 0.325; 194F 2.188 2.573 2.625 1.75 1.56 0.244 0.325`),
  trpz: through(`
    290AX 2.5 2.817 3 1.28 2 2.5; 290BX 2.813 4.063 3.375 2.048 2.25 2.813; 290CX 3.125 4.063 3.75 1.975 2.5 3.125; 290DX 3.438 4.063 4.125 1.844 2.75 3.438; 290EX 3.438 3.938 4.125 1.81 2.75 3.438; 290FX 3.75 4.69 4.5 2.37 3 3.75; 290TX 3.438 4.3 4.125 1.96 2.75 3.438; 290UX 3.125 3.25 3.75 1.1 2.5 3.125
    291AX 2.5 2.817 3 1.28 2 2.5; 291BX 2.813 4.063 3.375 2.048 2.25 2.813; 291CX 3.125 4.063 3.75 1.975 2.5 3.125; 291DX 3.438 4.063 4.125 1.844 2.75 3.438; 291EX 3.438 4.063 4.125 1.844 2.75 3.438; 291FX 3.75 4.69 4.5 2.37 3 3.75; 291KX 3.75 4.186 4.5 2.03 3 3.75
    290YX 3.438 5.1 4.125 2.75 2.75 3.438; 291HX 2.813 3.25 3.375 1.78 2.25 2.813 0.625; 291LX 2.813 3.5 3.375 1.56 2.25 2.813 0.375`),
  trfc: channel(`
    166F6 2.063 1.35 1.245 1.75; 166E12 2.063 1.35 1.245 1.75; 166M12 3.688 2.09 2.308 3.125; 166J5 2.38 1.5 1.38 2; 166L5 2.81 1.63 1.69 2.38; 166R5 3.69 2 2.31 3.13; 166L2 2.81 1.5 1.69 2.38; 166M2 2.81 1.5 1.69 2.38
    166Q2 3.25 1.63 2 2.81; 166J6 2.81 1.5 1.69 2.38; 166L6 2.81 1.63 1.69 2.38; 166M6 3.25 2 2 2.81; 166N6 3.25 1.75 2 2.81; 166Q6 3.69 2 2.31 3.13; 166S6 4.03 2.25 2.63 3.56; 166M10 3.25 2 2 2.81
    166N10 3.69 2 2.31 3.13; 166J12 2.81 1.63 1.69 2.38; 166L12 3.25 2 2 2.81; 166N12 3.69 2.13 2.31 3.13; 166Q12 4.03 2.25 2.63 3.56; 266F6 2.06 1.38 1.25 1.75; 266J6 2.82 1.6 1.69 2.38; 266L6 3.25 2.06 2 2.81
    266S6 4 2.47 2.62 3.56; 266J12 3.25 1.75 2 2.81; 266K12 3.25 2.06 2 2.81; 266L12 3.69 2.2 2.31 3.13; 266M12 3.69 2.31 2.31 3.13; 266N12 4 2.4 2.62 3.56
    166E6 2.06 1.25 1.19 1.75; 166F10 2.06 1.38 1.19 1.75; 166F12 2.38 1.38 1.38 2; 166F2 2.06 1.25 1.19 1.75; 166F5 2.06 1.25 1.19 1.75; 166G10 2.38 1.5 1.38 2; 166G12 2.81 1.5 1.69 2.38; 166G2 2.06 1.25 1.19 1.75
    166G5 2.06 1.38 1.19 1.75; 166G6 2.38 1.38 1.38 2; 166G8 2.375 1.35 1.433 2; 166J10 2.81 1.63 1.69 2.38; 166J2 2.06 1.38 1.19 1.75; 166J8 2.81 1.5 1.69 2.38; 166K12 3.25 1.63 2 2.81; 166K2 2.38 1.38 1.38 2
    166K6 2.81 1.5 1.69 2.38; 166L10 3.25 1.75 2 2.81; 166L8 3.25 1.63 2 2.81; 166M8 3.25 1.75 2 2.81; 166N8 3.25 2 2 2.81; 166P10 3.69 2.13 2.31 3.13; 166R10 4.03 2.5 2.63 3.56; 166R12 4.5 2.5 3 4 0.203
    166S10 4.5 2.5 3 4 0.203; 166S2 3.69 2 2.31 3.13; 166S5 3.69 2.13 2.31 3.13; 166U5 4.03 2.25 2.63 3.56; 266E12 2.06 1.22 1.25 1.75; 266F12 2.38 1.5 1.45 2; 266G12 2.81 1.6 1.68 2.38; 266M2 2.82 1.69 1.69 2.38
    266M5 3.25 1.75 1.995 2.813; 266M6 3.25 1.87 1.995 2.813`),
  tropc: channel(`
    125A 2.063 1.25 1.188 1.75; 125B 2.38 1.38 1.38 2; 125C 2.813 1.75 1.683 2.375; 125D 3.25 2.1 2 2.813; 125E 3.69 2.48 2.31 3.13
    125ASE 2.813 1.468 1.688 2.375; 125BSE 3.25 1.75 1.95 2.813; 125CSE 3.69 2 2.295 3.13; 125DSE 4 2.2 2.63 3.56; 125ESE 4.5 2.45 2.94 4
    1750E 3.25 2.085 1.995 2.813; 1760E 3.25 2.085 1.995 2.813; 1760H 3.688 2.4 2.308 3.125; 1760J 4 2.8 2.63 3.56
    1750A 2 1.44 1.745 1.719; 1750B 2.875 1.9 2.37 2.375; 1750C 2.813 1.56 1.683 2.375; 1750F 3.25 1.687 1.995 2.813; 1750H 3.71 2.4 2.308 3.13; 1750J 4 2.8 2.63 3.56; 1750S 3.688 2.12 2.308 3.125; 1750Z 3.688 2.4 2.308 3.125
    1760C 2.813 1.56 1.683 2.375; 1760F 3.25 2.063 1.995 2.813`),
  chokc: channel(`
    159M 4.03 2.25 2.63 3.56; 159P 4 2.085 2.625 3.563; 159Q 4 2.085 2.625 3.563; 159R 4.03 2.25 2.63 3.56; 159S 4 2.085 2.625 3.563; 159T 4 2.085 2.625 3.563; 159V 4.03 2.25 2.63 3.56; 159Y 4 2.085 2.625 3.563; 159ZA 4.03 2.25 2.63 3.56; 159ZB 3.25 2 2 2.81; 159ZC 4 2.085 2.62 3.563; 159ZE 4 2.085 2.625 3.563; 159ZG 4 2.085 2.625 3.563
    154B 2.063 1.125 1.245 1.75; 154E 2.06 1.25 1.19 1.75; 154G 2.06 1.25 1.19 1.75; 156R 2.81 1.5 1.69 2.38
    154H 2.063 1.25 1.245 1.75; 154M 2.06 1.25 1.19 1.75; 155B 2.43 1.43 1.43 2; 155C 2.38 1.38 1.38 2; 155G 2.375 1.43 1.43 2; 155H 2.38 1.38 1.38 2; 155J 2.38 1.38 1.38 2; 155T 2.375 1.5 1.375 2
    156B 2.81 1.5 1.69 2.38; 156C 2.813 1.5 1.683 2.375; 156G 2.81 1.5 1.69 2.38; 156L 2.81 1.5 1.69 2.38; 156M 2.81 1.5 1.69 2.38; 157D 3.25 1.615 1.995 2.813; 157E 3.25 1.615 1.995 2.813; 157G 3.25 1.615 1.995 2.813; 157H 2.813 1.5 1.625 2.375
    157J 3.25 1.75 2 2.81; 157L 3.25 1.615 1.995 2.813; 157M 3.25 1.75 2 2.81; 157Q 3.25 1.75 2 2.81; 157R 3.25 1.75 2 2.81; 158L 3.25 2 2 2.81; 158M 3.25 1.885 1.995 2.813; 158Q 3.25 1.875 1.995 2.813; 158S 3.25 1.885 1.995 2.813; 158T 3.25 1.885 1.995 2.813
    159ZJ 4 2.214 2.625 3.563; 159ZL 4.17 2.06 2.707 3.563; 194A 2.38 1.2 1.375 2; 194B 3.25 1.75 1.995 2.813; 194E 4 2.085 2.62 3.563; 194G 3.25 2 1.995 2.813`),
  trpc: channel(`
    260A 3.25 2 1.995 2.813; 260C 4.031 2.47 2.62 3.563; 261C6 3.25 1.625 1.995 2.813; 261E6 3.688 1.85 2.308 3.125; 261G6 4 2.21 2.62 3.563; 261M6 4.5 2.47 2.933 4 0.203
    262B6 2.813 1.46 1.683 2.375; 262D6 3.25 1.61 1.995 2.813; 262E6 3.25 1.73 1.995 2.813; 262F6 3.688 1.85 2.308 3.125; 290WX 3.25 2.36 1.995 2.813`),
  trpf: feet(`
    260E 3 3.063 2.5 2.5 2.5 0.203 0.375 3.062; 260G 3.75 3.75 3.135 3.125 3 0.203 0.375 3.562; 260J 3.75 3.125 3.125 3.125 2.5 0.203 0.375 3.062; 260M 4.5 3.45 3.75 3.75 2.75 0.203 0.375 3.313; 165N12 3 2.47 2.5 2.5 2.5 0.219 0.562 3.25`),
  trpl: lams(`
    290JX 3.75 3.98 3.125 3.125 2.5 0.219; 290KX 3.78 4.05 3.16 3.15 2.52 0.215; 290LX 3.78 4.05 3.16 3.15 2.51 0.215; 290MX 3.78 4.05 3.16 3.13 2.5 0.215; 290PX 3.78 3 3.16 3.125 2.5 0.219`),
  trfx: feet(`
    167R6 2.188 2.56 2.625 1.75 1.563 0.188 0.25; 167S6 2.5 2.685 3.06 2 1.688; 167T6 2.5 2.685 3.06 2 1.688; 167U5 2.5 2.685 3.045 2 1.688`),
  tropf: feet(`
    125FSE 3.75 2.75 3.125 3.125 2.25 0.2 0.38 2.812; 125GSE 4.15 3.1 3.46 3.45 2.5 0.2 0.38 3.09`),
  tropl: lams(`
    1750P 3.76 3.09 3.13 3.128 2.5 0.219; 1750X 3.75 4.01 3.125 3.125 2.5 0.219`),
  chokp: potted(`
    193CP 3.313 3.875 4.25 2.5 3 1.5 0.201 0.5; 193GP 3.313 3.875 4.25 2.5 3 1.5 0.201 0.5`),
};
export type TransformerKind = keyof typeof TABLES;
export const TRANSFORMER_TABLES: Record<TransformerKind, Record<string, PRow>> = TABLES;
/** Card title, short name, the model it starts with. */
export const TRANSFORMER_KINDS: [TransformerKind, string, string, string][] = [
  ["trpx", "Power transformer, four feet", "Power transformer", "372JX"], ["trpz", "Power transformer, four studs", "Power transformer", "290BX"], ["trpl", "Power transformer, holes in core", "Power transformer", "290KX"],
  ["trpf", "Power transformer, open coil", "Power transformer", "260G"], ["trpc", "Power transformer, two holes", "Power transformer", "261G6"],
  ["trfx", "Heater transformer, four feet", "Heater transformer", "167S6"], ["trfc", "Heater transformer, two holes", "Heater transformer", "166L6"],
  ["tropx", "Output transformer, four feet", "Output transformer", "1650N"], ["tropc", "Output transformer, two holes", "Output transformer", "125CSE"],
  ["tropf", "Output transformer, open coil", "Output transformer", "125FSE"], ["tropl", "Output transformer, holes in core", "Output transformer", "1750X"],
  ["chokx", "Choke, four feet", "Choke", "193J"], ["chokc", "Choke, two holes", "Choke", "159Q"], ["chokp", "Choke, potted case", "Choke", "193CP"],
];
export const isTransformerKind = (k: string): k is TransformerKind => k in TABLES;

const box = (name: string, z: E, l: E, w: E, h: E, at: [E, E], extra: Partial<Step> = {}): Step => ({ name, z, l, r: [w, h], at, ...extra });
export function transformerSteps(kind: TransformerKind, x: Record<string, number>): Step[] {
  const k = (name: string) => K(x, name), W = k("FlangeW"), P = k("HolePitch"), C = half(P);
  if ("SlotW" in x) {
    // Feet under both covers, the core between them, a cover on each side (an open coil shows bare), four slots along the depth.
    const Q = k("HolePitchY"), at: [E, E] = [C, half(Q)], H = k("Height"), s = k("SlotW"), L = k("SlotL"), e = half(sub(L, s));
    const slot = (a: E, b: E): Step[] => [...[add(b, e), sub(b, e)].map((y): Step => ({ name: "Slot end", neg: true, z: Z, l: n(1.6), c: s, at: [a, y] })), box("Slot", Z, n(1.6), s, sub(L, s), [a, b], { neg: true })];
    return [box("Feet", Z, n(1.6), W, k("FeetY"), at), box("Core", Z, H, W, k("Stack"), at), kind === "trpf" || kind === "tropf" ? box("Coil", mul(H, 0.22), mul(H, 0.56), mul(W, 0.5), k("Depth"), at, { bevel: n(6) }) : box("Covers", n(1), sub(mul(H, 0.92), n(1)), mul(W, 0.7), k("Depth"), at, { bevel: n(6) }), ...slot(Z, Z), ...slot(P, Z), ...slot(Z, Q), ...slot(P, Q)];
  }
  if ("CoreH" in x) {
    // Half of it below: the core stands on the chassis, the lower cover and the studs go through.
    const Q = k("HolePitchY"), at: [E, E] = [C, half(Q)], D = k("CoreH"), cover = half(sub(k("Total"), D)), S = k("StudL"), w = mul(W, 0.72), h = mul(k("FlangeL"), 0.76);
    const each = (name: string, z: E, l: E, d: number): Step[] => [[Z, Z], [P, Z], [Z, Q], [P, Q]].map(p => ({ name, z, l, c: n(d), at: p as [E, E] }));
    return [box("Core", Z, D, W, k("FlangeL"), at), box("Upper cover", sub(D, n(1)), add(cover, n(1)), w, h, at, { bevel: n(6) }), box("Lower cover", neg(cover), add(cover, n(1)), w, h, at, { bevel: n(6) }), ...each("Stud", neg(S), add(S, n(1)), 4.2), ...each("Bolt head", sub(D, n(1)), n(4), 8)];
  }
  if ("StackH" in x) {
    // The bare core lies on the chassis, its coil sticks out of both sides, four holes go right through it.
    const Q = k("HolePitchY"), at: [E, E] = [C, half(Q)], S = k("StackH");
    return [box("Core", Z, S, W, k("FlangeL"), at), box("Coil", neg(half(sub(k("Total"), S))), k("Total"), mul(W, 0.5), mul(k("FlangeL"), 0.62), at, { bevel: n(4) }), ...[[Z, Z], [P, Z], [Z, Q], [P, Q]].map((p): Step => ({ name: "Screw hole", neg: true, z: Z, l: S, c: k("HoleDia"), at: p as [E, E] }))];
  }
  if ("TapDia" in x) {
    // The case stands on the face with its inserts and lead holes.
    const Q = k("HolePitchY"), F = half(k("LeadPitch")), at: [E, E] = [C, half(Q)];
    return [box("Case", Z, k("Height"), W, k("Depth"), at, { bevel: n(6) }), ...[[Z, Z], [P, Z], [Z, Q], [P, Q]].map((p): Step => ({ name: "Insert", neg: true, z: Z, l: k("TapL"), c: k("TapDia"), at: p as [E, E] })), ...[sub(half(Q), F), add(half(Q), F)].map((y): Step => ({ name: "Lead hole", neg: true, z: Z, l: n(5), c: k("LeadDia"), at: [C, y] }))];
  }
  // An open frame bent into a channel, its ears on the chassis, the coil out at both sides.
  const at: [E, E] = [C, Z], H = k("Height"), S = mul(k("Depth"), 0.5);
  return [box("Ears", Z, n(0.8), W, S, at, { bevel: mul(S, 0.28) }), box("Core", Z, H, k("FrameW"), S, at), box("Coil", mul(H, 0.2), mul(H, 0.62), mul(k("FrameW"), 0.62), k("Depth"), at, { bevel: n(4) }), ...[Z, P].map((a): Step => ({ name: "Screw hole", neg: true, z: Z, l: n(0.8), c: k("HoleDia"), at: [a, Z] }))];
}

/** The holes a model needs in the chassis, as a text to translate. */
export function transformerNeeds(r: PRow): [string, Record<string, number>] {
  const x = r.x;
  if (x.SlotW) return ["Four {s} x {l} mm slots, {p} x {q} mm apart.", { s: x.SlotW, l: x.SlotL, p: x.HolePitch, q: x.HolePitchY }];
  if (x.CoreH) return ["Four studs {p} x {q} mm apart, and a cut-out between them for the lower cover. The drawing gives no cut-out: measure the cover.", { p: x.HolePitch, q: x.HolePitchY }];
  if (x.StackH) return ["Four Ø{d} mm holes {p} x {q} mm apart, and a cut-out between them for the coil. The drawing gives no cut-out: measure the coil.", { d: x.HoleDia, p: x.HolePitch, q: x.HolePitchY }];
  if (x.TapDia) return ["Four holes for 1/4-20 screws, {p} x {q} mm apart, and two Ø{l} mm holes for the leads {f} mm apart between them.", { p: x.HolePitch, q: x.HolePitchY, l: x.LeadDia, f: x.LeadPitch }];
  return ["Two Ø{d} mm holes {p} mm apart.", { d: x.HoleDia, p: x.HolePitch }];
}
