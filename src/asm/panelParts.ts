// Toolbox round 3: panel parts (mains inlet, fuse holder, XLR, jacks, potentiometer, toggle switches), tube sockets and
// tubes. Each is a list of solids (`panelSteps`) from which `fastenerPart` makes sketches and extrudes and
// `fastenerShape` its side view, so both always agree. Lengths a maker's drawing gives are in the tables; the ones
// marked "drawn" are only there to make the part look right. Pure.

/** A value with the expression that gives it from the part's variables. */
export interface E { v: number; e: string }
const n = (v: number): E => ({ v, e: `${v}` });
const mul = (a: E, f: number): E => ({ v: a.v * f, e: `(${a.e}) * ${f}` });
const add = (a: E, b: E): E => ({ v: a.v + b.v, e: `${a.e} + ${b.e}` });
const sub = (a: E, b: E): E => ({ v: a.v - b.v, e: `${a.e} - (${b.e})` });
const neg = (a: E): E => ({ v: -a.v, e: `-(${a.e})` });

/** One solid, from `z` up by `l`: a circle Ø c, a hexagon h across flats, a rectangle r (X, Y), or round pins Ø d on fixed places. */
export interface Step {
  name: string; neg?: boolean; z: E; l: E;
  c?: E; h?: E; r?: [E, E]; pins?: { at: [number, number][]; d: number };
  /** Centre, when not on the axis. */
  at?: [E, E];
  /** Rounding of a circle's upper rim; bevel of a rectangle's upright edges. */
  round?: E; bevel?: E;
  /** Cosmetic thread from the lower end of a circle. */
  thread?: { size: string; p: number };
}
export type PanelKind = "inlet" | "fuse" | "xlr" | "jack63" | "phono" | "pot" | "toggle" | "toggle2" | "sock9" | "sock8" | "tube9" | "tube8";
type X = Record<string, number>;
interface PRow { d: number; D?: number; x: X }
const Z = n(0);
const ring = (count: number, dia: number, a0 = 0, all = count): [number, number][] =>
  Array.from({ length: count }, (_, i) => { const a = ((a0 + (360 / all) * i) * Math.PI) / 180; return [+((dia / 2) * Math.cos(a)).toFixed(4), +((dia / 2) * Math.sin(a)).toFixed(4)]; });
/** Pin places seen from above: noval = 9 of 10 places on Ø11.89, octal = 8 on Ø17.45 round the key. */
const NOVAL = ring(9, 11.89, -54, 10), OCTAL = ring(8, 17.45, 22.5);

/** `D` = the round panel hole; the variables' names are the part's own. */
export const PANEL_TABLES: Record<PanelKind, Record<string, PRow>> = {
  // Schurter 6100-3 data sheet p. 3 (cut-out 28 × 20 mm); body depth and bevel drawn.
  inlet: { "6100-3": { d: 3.5, x: { FlangeW: 48, FlangeH: 23, FlangeT: 2.5, HolePitch: 40, HoleDia: 3.5, FrontW: 28, FrontH: 20.5, FrontT: 2.5, BodyW: 27.5, BodyH: 19.5, BodyD: 11.6, TermL: 20.5 } } },
  // Schurter FEU data sheet p. 2; thread length and the thinner rear body drawn, the nut at the thickest panel (7 mm).
  fuse: { FEU: { d: 12.7, D: 13, x: { HeadDia: 15, HeadH: 7, ThreadDia: 12.7, ThreadL: 12, BodyDia: 10.5, BehindL: 41, NutFlats: 14, PanelMax: 7 } } },
  // Neutrik drawing 3102 St 10 10; the insert drawn.
  xlr: { "NC3FD-L-1": { d: 23.6, D: 23.6, x: { FlangeW: 26, FlangeH: 31, FlangeT: 2, RingDia: 23, RingH: 2.7, BodyDia: 20, BodyD: 16.3, HoleDia: 3.1, HoleX: 19, HoleY: 24 } } },
  // Neutrik drawing ST-NMJ6HCD2 (its nut and washers come loose).
  jack63: { NMJ6HCD2: { d: 11, D: 11.4, x: { BushDia: 11, BushL: 3, BodyW: 18.2, BodyH: 15.67, BodyL: 20.61, TotalL: 23.53, Bore: 6.35 } } },
  // Keystone catalogue M75 p. 124; hexagon height drawn.
  phono: { "581": { d: 6.35, D: 7.6, x: { FrontDia: 8.4, FrontL: 8.9, HexFlats: 9.5, ThreadDia: 6.35, ThreadL: 6.6, BehindL: 12.2 } } },
  // Bourns PDB18 data sheet p. 2, solder lug type, 20 mm shaft.
  pot: { "PDB181 20 mm": { d: 7, D: 7, x: { BodyDia: 17, BodyD: 9.5, BushDia: 7, BushL: 6.5, ShaftDia: 6, ShaftL: 20, LugW: 15, LugL: 13 } } },
  // C&K 7000 series data sheet p. F-4 and F-8.
  toggle: { "7101": { d: 6.35, D: 6.35, x: { BodyW: 12.7, BodyH: 6.86, BodyD: 8.89, BushDia: 6.35, BushL: 8.89, LeverDia: 2.92, LeverL: 10.67, TermL: 3.94, TermPitch: 4.7 } } },
  toggle2: { "7201": { d: 6.35, D: 6.35, x: { BodyW: 12.7, BodyH: 11.43, BodyD: 8.89, BushDia: 6.35, BushL: 8.89, LeverDia: 2.92, LeverL: 10.67, TermL: 3.94, TermPitch: 4.7, RowPitch: 4.83 } } },
  // Ceramic chassis sockets: hole and screw centres from btb-elektronik.de (noval) and tubesandmore.com (octal, body Ø26.5 × 14.5); plate and lugs drawn.
  sock9: { B9A: { d: 22, D: 22, x: { PlateW: 36, PlateH: 24, PlateT: 3, BodyDia: 21, BodyD: 8, HolePitch: 28, HoleDia: 3.2, LugL: 6 } } },
  sock8: { K8A: { d: 27, D: 27, x: { PlateW: 43, PlateH: 30, PlateT: 3, BodyDia: 26.5, BodyD: 11.5, HolePitch: 35, HoleDia: 3.2, LugL: 8 } } },
  // Largest sizes of the makers' sheets: Philips ECC83, EL84, EL34; GE 6L6-GC, 6SN7-GTB; M-O Valve KT88 (base height drawn).
  tube9: { ECC83: { d: 22, x: { Dia: 22, SeatedH: 49.2, TotalH: 55.6 } }, EL84: { d: 22, x: { Dia: 22, SeatedH: 71.4, TotalH: 77.8 } } },
  tube8: {
    "6SN7GTB": { d: 30.16, x: { Dia: 30.16, BaseDia: 32.54, SeatedH: 69.85, TotalH: 84.14 } }, EL34: { d: 33.3, x: { Dia: 33.3, BaseDia: 32, SeatedH: 98, TotalH: 112 } },
    "6L6GC": { d: 39.69, x: { Dia: 39.69, BaseDia: 34.93, SeatedH: 93.66, TotalH: 107.95 } }, KT88: { d: 52, x: { Dia: 52, BaseDia: 44, SeatedH: 110, TotalH: 125 } },
  },
};
export const isPanelKind = (k: string): k is PanelKind => k in PANEL_TABLES;
/** Parts whose body lies inside the case: their bush goes out through the hole. */
export const FROM_INSIDE: string[] = ["jack63", "pot", "toggle", "toggle2"];

export function panelSteps(kind: PanelKind, x: X): Step[] {
  const k = (name: string): E => ({ v: x[name], e: name });
  /** Down from z = 0 by `l`. */
  const down = (l: E) => ({ z: neg(l), l });
  switch (kind) {
    case "inlet": {
      const C = mul(k("HolePitch"), 0.5), mid: [E, E] = [C, Z], top = add(k("FlangeT"), k("FrontT"));
      const term = (dx: number, y: number): Step => ({ name: "Terminal", z: neg(k("TermL")), l: add(k("TermL"), k("FlangeT")), r: [n(2), n(4)], at: [add(C, n(dx)), n(y)] });
      const hole = (at?: [E, E]): Step => ({ name: "Screw hole", neg: true, z: Z, l: k("FlangeT"), c: k("HoleDia"), at });
      return [{ name: "Flange", z: Z, l: k("FlangeT"), r: [k("FlangeW"), k("FlangeH")], at: mid, bevel: n(6) }, { name: "Front", z: k("FlangeT"), l: k("FrontT"), r: [k("FrontW"), k("FrontH")], at: mid },
        { name: "Body", ...down(k("BodyD")), r: [k("BodyW"), k("BodyH")], at: mid }, { name: "Recess", neg: true, z: sub(n(1.5), k("BodyD")), l: add(sub(k("BodyD"), n(1.5)), top), r: [sub(k("FrontW"), n(4)), sub(k("FrontH"), n(4))], at: mid },
        term(-7, -2), term(0, 2), term(7, -2), hole(), hole([k("HolePitch"), Z])];
    }
    case "fuse": return [{ name: "Head", z: Z, l: k("HeadH"), c: k("HeadDia"), round: n(1) }, { name: "Slot", neg: true, z: sub(k("HeadH"), n(1.5)), l: n(1.5), r: [mul(k("HeadDia"), 0.6), n(1.8)] },
      { name: "Body", ...down(k("BehindL")), c: k("BodyDia") }, { name: "Thread", ...down(k("ThreadL")), c: k("ThreadDia"), thread: { size: "M12.7x1.5", p: 1.5 } }, { name: "Nut", z: neg(add(k("PanelMax"), n(3))), l: n(3), h: k("NutFlats") }];
    case "xlr": {
      const hx = mul(k("HoleX"), 0.5), hy = mul(k("HoleY"), 0.5);
      return [{ name: "Flange", z: Z, l: k("FlangeT"), r: [k("FlangeW"), k("FlangeH")], bevel: n(2) }, { name: "Ring", z: Z, l: add(k("FlangeT"), k("RingH")), c: k("RingDia") }, { name: "Body", ...down(k("BodyD")), c: k("BodyDia") },
        { name: "Recess", neg: true, z: sub(n(3), k("BodyD")), l: add(sub(k("BodyD"), n(3)), add(k("FlangeT"), k("RingH"))), c: sub(k("BodyDia"), n(1.5)) }, { name: "Insert", z: neg(k("BodyD")), l: add(k("BodyD"), k("FlangeT")), c: n(15.7) },
        { name: "Contacts", neg: true, z: sub(k("FlangeT"), n(10)), l: n(10), pins: { at: [[-4, 0], [4, 0], [0, -4]], d: 2.5 } },
        { name: "Screw hole", neg: true, z: Z, l: k("FlangeT"), c: k("HoleDia"), at: [neg(hx), hy] }, { name: "Screw hole", neg: true, z: Z, l: k("FlangeT"), c: k("HoleDia"), at: [hx, neg(hy)] }];
    }
    case "jack63": return [{ name: "Body", z: Z, l: k("BodyL"), r: [k("BodyW"), k("BodyH")] }, { name: "Bush", ...down(k("BushL")), c: k("BushDia") }, { name: "End", z: k("BodyL"), l: sub(k("TotalL"), k("BodyL")), c: n(9) },
      { name: "Bore", neg: true, z: neg(k("BushL")), l: add(k("BushL"), k("BodyL")), c: k("Bore") }];
    case "phono": return [{ name: "Barrel", z: Z, l: k("FrontL"), c: k("FrontDia") }, { name: "Hexagon", z: Z, l: n(2.5), h: k("HexFlats") }, { name: "Pin", ...down(k("BehindL")), c: n(3) },
      { name: "Thread", ...down(k("ThreadL")), c: k("ThreadDia"), thread: { size: "1/4-32 UNEF", p: 25.4 / 32 } }, { name: "Bore", neg: true, z: sub(k("FrontL"), n(8)), l: n(8), c: n(3.2) }];
    case "pot": return [{ name: "Body", z: Z, l: k("BodyD"), c: k("BodyDia") }, { name: "Lugs", z: Z, l: n(2), r: [k("LugW"), k("LugL")], at: [Z, mul(k("LugL"), -0.5)] }, { name: "Shaft", ...down(k("ShaftL")), c: k("ShaftDia") },
      { name: "Bush", ...down(k("BushL")), c: k("BushDia"), thread: { size: "M7x0.75", p: 0.75 } }, { name: "Slot", neg: true, z: neg(k("ShaftL")), l: n(6), r: [n(1), add(k("ShaftDia"), n(2))] }];
    case "toggle": case "toggle2": {
      const rows = kind === "toggle" ? [Z] : [mul(k("RowPitch"), -0.5), mul(k("RowPitch"), 0.5)];
      return [{ name: "Body", z: Z, l: k("BodyD"), r: [k("BodyW"), k("BodyH")] }, { name: "Lever", ...down(add(k("BushL"), k("LeverL"))), c: k("LeverDia") }, { name: "Bush", ...down(k("BushL")), c: k("BushDia"), thread: { size: "1/4-40 UNS", p: 25.4 / 40 } },
        ...rows.flatMap(y => [neg(k("TermPitch")), Z, k("TermPitch")].map((dx): Step => ({ name: "Terminal", z: k("BodyD"), l: k("TermL"), r: [n(0.76), n(2.03)], at: [dx, y] })))];
    }
    case "sock9": case "sock8": {
      const at = kind === "sock9" ? NOVAL : OCTAL, d = kind === "sock9" ? 1.4 : 2.8, h = mul(k("HolePitch"), 0.5), through = add(k("PlateT"), k("BodyD"));
      return [{ name: "Plate", z: Z, l: k("PlateT"), r: [k("PlateW"), k("PlateH")], bevel: n(6) }, { name: "Body", ...down(k("BodyD")), c: k("BodyDia") }, { name: "Lugs", z: neg(add(k("BodyD"), k("LugL"))), l: add(k("LugL"), n(1)), pins: { at, d } },
        { name: "Contacts", neg: true, z: sub(k("PlateT"), n(8)), l: n(8), pins: { at, d } }, { name: "Centre", neg: true, z: neg(k("BodyD")), l: through, c: n(kind === "sock9" ? 3 : 8.4) },
        { name: "Screw hole", neg: true, z: Z, l: k("PlateT"), c: k("HoleDia"), at: [neg(h), Z] }, { name: "Screw hole", neg: true, z: Z, l: k("PlateT"), c: k("HoleDia"), at: [h, Z] }];
    }
    case "tube9": return [{ name: "Bulb", z: Z, l: sub(k("SeatedH"), n(5)), c: k("Dia"), round: mul(k("Dia"), 0.3) }, { name: "Tip", z: Z, l: k("SeatedH"), c: n(4), round: n(1.5) },
      { name: "Pins", ...down(sub(k("TotalH"), k("SeatedH"))), pins: { at: NOVAL, d: 1.02 } }];
    case "tube8": return [{ name: "Base", z: Z, l: n(14), c: k("BaseDia") }, { name: "Bulb", z: n(13), l: sub(k("SeatedH"), n(13)), c: k("Dia"), round: mul(k("Dia"), 0.35) }, { name: "Key", ...down(sub(k("TotalH"), k("SeatedH"))), c: n(7.9) },
      { name: "Pins", ...down(n(11)), pins: { at: OCTAL, d: 2.36 } }];
  }
}
