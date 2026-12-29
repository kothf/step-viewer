// Toolbox round 7: transformers and chokes for a chassis, every model with the sizes of its own Hammond drawing
// (hammfg.com/files/parts/pdf/<model>.pdf), in inches: A across, B deep, C high, D and E the mounting holes across and deep.
// Three ways of mounting: covers with four slotted feet, an open frame on two holes, and through the chassis on four studs.
// Covers, core and coil inside those sizes are drawn. z = 0 is the chassis, the first mounting hole is on the axis. Pure.
import { add, k as K, mul, n, neg, sub, type E, type PRow, type Step } from "./panelSteps";

const Z = n(0), IN = 25.4, inch = (v: number) => +(v * IN).toFixed(2), half = (a: E) => mul(a, 0.5);
const lines = (text: string) => text.trim().split("\n").flatMap(l => l.split(";")).map(l => l.trim().split(" "));
const src = (m: string) => `Hammond ${m}`;

/** Four slots: model A B C D E, slot width x length (0.203 x 0.375 when left out). */
const feet = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ey, W = 0.203, L = 0.375] = v.map(Number);
  return [m, { d: inch(W), src: src(m), x: { FlangeW: inch(A), Depth: inch(B), Height: inch(C), HolePitch: inch(D), HolePitchY: inch(Ey), SlotW: inch(W), SlotL: inch(L) } }];
}));
/** Two holes Ø 0.187: model A B C D. The frame's width goes with its size (Hammond 125, 159, 166 drawings, F). */
const FRAME: [number, number][] = [[2.1, 1.451], [2.4, 1.7], [2.85, 1.95], [3.3, 2.33], [3.75, 2.71], [4.1, 3.076], [9, 3.46]];
const channel = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D] = v.map(Number);
  return [m, { d: inch(0.187), src: src(m), x: { FlangeW: inch(A), Depth: inch(B), Height: inch(C), HolePitch: inch(D), HoleDia: inch(0.187), FrameW: inch(FRAME.find(f => A <= f[0])![1]) } }];
}));
/** Through the chassis: model A B C D E F = width, whole height, length, core above the chassis, studs across and along. */
const through = (text: string): Record<string, PRow> => Object.fromEntries(lines(text).map(([m, ...v]) => {
  const [A, B, C, D, Ex, F] = v.map(Number);
  return [m, { d: 4.2, src: src(m), x: { FlangeW: inch(A), Total: inch(B), FlangeL: inch(C), CoreH: inch(D), HolePitch: inch(Ex), HolePitchY: inch(F), StudL: inch(0.75) } }];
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
    290GX 3.75 4.25 4.6 3.22 3.21 0.218 0.438; 290HX 3.75 4.256 4.531 3.25 3.186 0.219 0.438; 290NX 4.389 4.7 5.265 3.52 2.3 0.281 0.563; 290RX 3.756 5.58 4.6 3 4.156 0.281 0.563; 290SX 3.75 5.625 4.75 3 4.188; 291JX 3.125 4.436 3.796 2.5 3.188 0.203 0.4`),
  tropx: feet(`
    1608A 2.5 2.7 3.06 2 1.667; 1609 2.5 2.75 3.06 2 1.69; 1615A 2.5 2.95 3.06 2 1.917; 1620A 2.5 3.45 3.06 2 2.417; 1645 2.5 3.75 3.06 2 2.69
    1650E 2.5 3.45 3.06 2 2.417; 1650F 2.5 3.5 3.06 2 2.488; 1650H 3.125 4 3.813 2.5 2.688; 1650K 3.125 4 3.813 2.5 2.688; 1650N 3.125 4.25 3.813 2.5 2.94; 1650P 3.125 4.25 3.813 2.5 2.94
    1650R 3.75 4.188 4.59 3 3.063; 1650T 3.75 4.435 4.59 3 3.313; 1650W 4.375 7.5 5.3 3.5 5.875 0.275 0.615
    1627SEA 3.75 4.94 4.59 3 3.875 0.2 0.38; 1628SEA 3.75 4.9 4.59 3 3.863; 1629SEA 3.75 4.9 4.59 3 3.863; 1630SEA 3.75 4.9 4.59 3 3.863; 1640SEA 3.75 4.9 4.59 3 3.863`),
  chokx: feet(`
    193A 2.5 2.935 3.062 2 1.938; 193B 2.5 2.685 3.062 2 1.688; 193C 2.5 2.935 3.062 2 1.938; 193D 2.5 3.185 3.06 2 2.188; 193G 3.125 3.185 3.795 2.5 1.938 0.203 0.4; 193H 2.5 2.685 3.062 2 1.688; 193J 3.125 3.685 3.795 2.5 2.438 0.203 0.4; 193K 2.5 3.185 3.06 2 2.188
    193M 3.75 4.436 4.53 3 3.313; 193P 3.75 4.436 4.56 3 3.39; 193Q 3.75 5.436 4.56 3 4.313; 193S 3.75 3.936 4.56 3 2.813; 193T 2.5 2.685 3.06 2 1.688; 193U 3.125 4.185 3.81 2.5 2.938 0.203 0.4; 193V 3.75 4.436 4.56 3 3.313`),
  trpz: through(`
    290AX 2.5 2.817 3 1.28 2 2.5; 290BX 2.813 4.063 3.375 2.048 2.25 2.813; 290CX 3.125 4.063 3.75 1.975 2.5 3.125; 290DX 3.438 4.063 4.125 1.844 2.75 3.438; 290EX 3.438 3.938 4.125 1.81 2.75 3.438; 290FX 3.75 4.69 4.5 2.37 3 3.75; 290TX 3.438 4.3 4.125 1.96 2.75 3.438; 290UX 3.125 3.25 3.75 1.1 2.5 3.125
    291AX 2.5 2.817 3 1.28 2 2.5; 291BX 2.813 4.063 3.375 2.048 2.25 2.813; 291CX 3.125 4.063 3.75 1.975 2.5 3.125; 291DX 3.438 4.063 4.125 1.844 2.75 3.438; 291EX 3.438 4.063 4.125 1.844 2.75 3.438; 291FX 3.75 4.69 4.5 2.37 3 3.75; 291KX 3.75 4.186 4.5 2.03 3 3.75`),
  trfc: channel(`
    166F6 2.063 1.35 1.245 1.75; 166E12 2.063 1.35 1.245 1.75; 166M12 3.688 2.09 2.308 3.125; 166J5 2.38 1.5 1.38 2; 166L5 2.81 1.63 1.69 2.38; 166R5 3.69 2 2.31 3.13; 166L2 2.81 1.5 1.69 2.38; 166M2 2.81 1.5 1.69 2.38
    166Q2 3.25 1.63 2 2.81; 166J6 2.81 1.5 1.69 2.38; 166L6 2.81 1.63 1.69 2.38; 166M6 3.25 2 2 2.81; 166N6 3.25 1.75 2 2.81; 166Q6 3.69 2 2.31 3.13; 166S6 4.03 2.25 2.63 3.56; 166M10 3.25 2 2 2.81
    166N10 3.69 2 2.31 3.13; 166J12 2.81 1.63 1.69 2.38; 166L12 3.25 2 2 2.81; 166N12 3.69 2.13 2.31 3.13; 166Q12 4.03 2.25 2.63 3.56; 266F6 2.06 1.38 1.25 1.75; 266J6 2.82 1.6 1.69 2.38; 266L6 3.25 2.06 2 2.81
    266S6 4 2.47 2.62 3.56; 266J12 3.25 1.75 2 2.81; 266K12 3.25 2.06 2 2.81; 266L12 3.69 2.2 2.31 3.13; 266M12 3.69 2.31 2.31 3.13; 266N12 4 2.4 2.62 3.56`),
  tropc: channel(`
    125A 2.063 1.25 1.188 1.75; 125B 2.38 1.38 1.38 2; 125C 2.813 1.75 1.683 2.375; 125D 3.25 2.1 2 2.813; 125E 3.69 2.48 2.31 3.13
    125ASE 2.813 1.468 1.688 2.375; 125BSE 3.25 1.75 1.95 2.813; 125CSE 3.69 2 2.295 3.13; 125DSE 4 2.2 2.63 3.56; 125ESE 4.5 2.45 2.94 4
    1750E 3.25 2.085 1.995 2.813; 1760E 3.25 2.085 1.995 2.813; 1760H 3.688 2.4 2.308 3.125; 1760J 4 2.8 2.63 3.56`),
  chokc: channel(`
    159M 4.03 2.25 2.63 3.56; 159P 4 2.085 2.625 3.563; 159Q 4 2.085 2.625 3.563; 159R 4.03 2.25 2.63 3.56; 159S 4 2.085 2.625 3.563; 159T 4 2.085 2.625 3.563; 159V 4.03 2.25 2.63 3.56; 159Y 4 2.085 2.625 3.563; 159ZA 4.03 2.25 2.63 3.56; 159ZB 3.25 2 2 2.81; 159ZC 4 2.085 2.62 3.563; 159ZE 4 2.085 2.625 3.563; 159ZG 4 2.085 2.625 3.563
    154B 2.063 1.125 1.245 1.75; 154E 2.06 1.25 1.19 1.75; 154G 2.06 1.25 1.19 1.75; 156R 2.81 1.5 1.69 2.38`),
};
export type TransformerKind = keyof typeof TABLES;
export const TRANSFORMER_TABLES: Record<TransformerKind, Record<string, PRow>> = TABLES;
/** Card title, short name, the model it starts with. */
export const TRANSFORMER_KINDS: [TransformerKind, string, string, string][] = [
  ["trpx", "Power transformer, four feet", "Power transformer", "372JX"], ["trpz", "Power transformer, through the chassis", "Power transformer", "290BX"], ["trfc", "Heater transformer, two holes", "Heater transformer", "166L6"],
  ["tropx", "Output transformer, four feet", "Output transformer", "1650N"], ["tropc", "Output transformer, two holes", "Output transformer", "125CSE"], ["chokx", "Choke, four feet", "Choke", "193J"], ["chokc", "Choke, two holes", "Choke", "159Q"],
];
export const isTransformerKind = (k: string): k is TransformerKind => k in TABLES;

const box = (name: string, z: E, l: E, w: E, h: E, at: [E, E], extra: Partial<Step> = {}): Step => ({ name, z, l, r: [w, h], at, ...extra });
export function transformerSteps(kind: TransformerKind, x: Record<string, number>): Step[] {
  const k = (name: string) => K(x, name), W = k("FlangeW"), P = k("HolePitch"), C = half(P);
  if ("SlotW" in x) {
    // Feet under both covers, the core between them, a cover on each side, four slots along the depth.
    const Q = k("HolePitchY"), at: [E, E] = [C, half(Q)], H = k("Height"), s = k("SlotW"), L = k("SlotL"), e = half(sub(L, s));
    const slot = (a: E, b: E): Step[] => [...[add(b, e), sub(b, e)].map((y): Step => ({ name: "Slot end", neg: true, z: Z, l: n(1.6), c: s, at: [a, y] })), box("Slot", Z, n(1.6), s, sub(L, s), [a, b], { neg: true })];
    return [box("Feet", Z, n(1.6), W, add(Q, mul(L, 1.87)), at), box("Core", Z, H, W, sub(Q, mul(P, 0.35)), at), box("Covers", n(1), sub(mul(H, 0.92), n(1)), mul(W, 0.7), k("Depth"), at, { bevel: n(6) }), ...slot(Z, Z), ...slot(P, Z), ...slot(Z, Q), ...slot(P, Q)];
  }
  if ("CoreH" in x) {
    // Half of it below: the core stands on the chassis, the lower cover and the studs go through.
    const Q = k("HolePitchY"), at: [E, E] = [C, half(Q)], D = k("CoreH"), cover = half(sub(k("Total"), D)), S = k("StudL"), w = mul(W, 0.72), h = mul(k("FlangeL"), 0.76);
    const each = (name: string, z: E, l: E, d: number): Step[] => [[Z, Z], [P, Z], [Z, Q], [P, Q]].map(p => ({ name, z, l, c: n(d), at: p as [E, E] }));
    return [box("Core", Z, D, W, k("FlangeL"), at), box("Upper cover", sub(D, n(1)), add(cover, n(1)), w, h, at, { bevel: n(6) }), box("Lower cover", neg(cover), add(cover, n(1)), w, h, at, { bevel: n(6) }), ...each("Stud", neg(S), add(S, n(1)), 4.2), ...each("Bolt head", sub(D, n(1)), n(4), 8)];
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
  return ["Two Ø{d} mm holes {p} mm apart.", { d: x.HoleDia, p: x.HolePitch }];
}
