// A simplified Cessna 172 (no struts, gear, propeller or cabin windows) as a part document, built the way a person
// would in the app: a revolved fuselage, the wing as one ruled loft through NACA 2412 sections, the tail as lofts of
// NACA 0012 sections. X back from the nose, Y along the right wing, Z up; millimetres.
// Sources for the sizes: type certificate (span 11.0 m, wing 16.2 m²), NACA 2412 wing with 1.5° at the root and
// −1.5° at the tip, dihedral 1.73°; tail planform after the Wolfram System Modeler C172 model (3.28 m span, chords
// 1.2/0.7 m; fin 1.06 m, 1.04/0.67 m). Approximate, enough for whole-airplane lift.
import { nacaOutline } from "../src/flow/cases";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../src/model/types";

type Pt = [number, number];
const R = (d: number) => d * Math.PI / 180;

/** NACA section as two splines (top, bottom) meeting at a sharp trailing edge: chord c, leading edge at (x0, y0), nose up by `inc` degrees about the quarter chord. */
export function sectionEnts(code: string, c: number, x0: number, y0: number, inc: number, n = 12): SkEnt[] {
  const o = nacaOutline(code, n), a = R(inc), qc = 0.25 * c;
  const P = ([u, v]: Pt): Pt => { const x = u * c - qc, y = v * c; return [x0 + qc + x * Math.cos(a) + y * Math.sin(a), y0 - x * Math.sin(a) + y * Math.cos(a)]; };
  // o = top from the trailing edge to the nose (n + 1), then the bottom back to just before the trailing edge (n − 1)
  // the bottom's trailing edge point (mirror of the top's about the chord line, where the camber is 0)
  // one sharp trailing edge point at the chord's end (the section's own edge is 0.25 % of the chord thick)
  const top = [[1, 0] as Pt, ...o.slice(1, n + 1)].map(P), bot = o.slice(n).map(P);
  const ents: SkEnt[] = [];
  const pt = (p: Pt) => { const id = `p${ents.length}`; ents.push({ id, t: "point", x: p[0], y: p[1] }); return id; };
  const t = top.map(pt);
  const b = [t[n], ...bot.slice(1).map(pt), t[0]];
  ents.push({ id: "top", t: "spline", pts: t }, { id: "bot", t: "spline", pts: b });
  return ents;
}

/**
 * The same section as equation driven curves, as a person types them in the app: t from 0 to π runs the top from
 * the trailing edge to the nose, π to 2π the bottom back; h = cos(t/2) = ±√(x/c), the closed-edge NACA thickness,
 * the camber written with min/max (no if), the whole turned nose up about the quarter chord.
 */
export function sectionEq(code: string, c: number, x0: number, y0: number, inc: number): { x: string; y: string } {
  const m = Number(code[0]) / 100, p = Number(code[1]) / 10, tau = Number(code.slice(2)) / 100, a = R(inc);
  const f = (v: number) => String(+v.toPrecision(8));
  const X = "((1+cos(t))/2)", h = "cos(t/2)";
  const yt = `${f(5 * tau)}*(0.2969*${h}-${h}*abs(${h})*(0.126+0.3516*${X}-0.2843*${X}^2+0.1036*${X}^3))`;
  const yc = m ? `${f(m)}-${f(m)}*(min(${X}-${f(p)},0)^2/${f(p * p)}+max(${X}-${f(p)},0)^2/${f((1 - p) * (1 - p))})` : "0";
  const Y = `(${yc}+${yt})`, U = `(${X}-0.25)`;
  const ca = f(c * Math.cos(a)), sa = f(c * Math.sin(a));
  return { x: `${f(x0 + 0.25 * c)}+${ca}*${U}+${sa}*${Y}`, y: `${f(y0)}-${sa}*${U}+${ca}*${Y}` };
}
/**
 * Two curves (top, bottom), each with its own two end points the way Add curve makes them; the profile joins ends
 * that meet. One closed curve with both ends on one point made the loft inside out, so the section is split.
 */
export function sectionEqEnts(code: string, c: number, x0: number, y0: number, inc: number): SkEnt[] {
  const eq = sectionEq(code, c, x0, y0, inc), a = R(inc), q = x0 + 0.25 * c;
  const te: Pt = [q + 0.75 * c * Math.cos(a), y0 - 0.75 * c * Math.sin(a)], le: Pt = [q - 0.25 * c * Math.cos(a), y0 + 0.25 * c * Math.sin(a)];
  const e = (id: string, pts: string[], t0: string, t1: string) => ({ id, t: "spline", pts, kind: "eqn", eq: { mode: "param", x: eq.x, y: eq.y, t0, t1 } }) as SkEnt;
  const pt = (id: string, p: Pt) => ({ id, t: "point", x: p[0], y: p[1] }) as SkEnt;
  return [pt("a", te), pt("b", le), pt("c", le), pt("d", te), e("top", ["a", "b"], "0", "pi"), e("bot", ["c", "d"], "pi", "2*pi")];
}

const sketch = (id: string, name: string, plane: SketchFeature["plane"], ents: SkEnt[]): SketchFeature => ({ id, type: "sketch", name, plane, rels: [], dims: [], ents });
const plane = (id: string, base: "XY" | "XZ", off: number): Feature => ({ id, type: "plane", name: id, base: { std: base }, mode: "offset", offset: { v: off } });

export function c172Doc(o: { tailInc?: number; eqn?: boolean; parts?: string[]; z0?: number } = {}): PartDoc {
  const has = (k: string) => !o.parts || o.parts.includes(k);
  const sec = o.eqn ? (code: string, c: number, x: number, y: number, i: number) => sectionEqEnts(code, c, x, y, i) : (code: string, c: number, x: number, y: number, i: number) => sectionEnts(code, c, x, y, i);
  const f: Feature[] = [];
  // fuselage: radius along X (XZ sketch: x = X, y = Z), revolved about the X axis
  const prof: Pt[] = [[0, 0], [120, 300], [450, 500], [1200, 590], [2400, 600], [3500, 520], [5000, 340], [6500, 190], [7900, 90]];
  const fe: SkEnt[] = prof.map((p, i) => ({ id: `q${i}`, t: "point", x: p[0], y: p[1] }) as SkEnt);
  fe.push({ id: "qe", t: "point", x: 7900, y: 0 }, { id: "body", t: "spline", pts: prof.map((_, i) => `q${i}`) }, { id: "end", t: "line", a: `q${prof.length - 1}`, b: "qe" }, { id: "ax", t: "line", a: "qe", b: "q0" });
  f.push(sketch("sf", "Fuselage", { std: "XZ" }, fe), { id: "fus", type: "revolve", name: "Fuselage", sketch: "sf", op: "boss", axis: "ax", angle: { v: 360 } } as Feature);
  // wing: sections at the tips (y ±5500) and where the taper starts (y ±2500); XZ-offset planes have y = −offset
  const dih = Math.tan(R(1.73)), z0 = o.z0 ?? 285, x0 = 1650;
  const st = [[5500, 1130, x0 + 250, -1.5], [2500, 1630, x0, 1.5], [-2500, 1630, x0, 1.5], [-5500, 1130, x0 + 250, -1.5]] as const;
  const wp: string[] = [];
  st.forEach(([off, c, x, inc], i) => {
    f.push(plane(`wpl${i}`, "XZ", off), sketch(`ws${i}`, `Wing ${i + 1}`, { plane: `wpl${i}` }, sec("2412", c, x, z0 + Math.abs(off) * dih, inc)));
    wp.push(`ws${i}`);
  });
  f.push({ id: "wing", type: "loft", name: "Wing", op: "boss", profiles: wp, ruled: true } as Feature);
  // horizontal tail
  const ti = o.tailInc ?? 0, tp: string[] = [];
  [[1640, 700, 7000], [0, 1200, 6700], [-1640, 700, 7000]].forEach(([off, c, x], i) => {
    f.push(plane(`hpl${i}`, "XZ", off), sketch(`hs${i}`, `Tail ${i + 1}`, { plane: `hpl${i}` }, sec("0012", c, x, 60, ti)));
    tp.push(`hs${i}`);
  });
  f.push({ id: "htail", type: "loft", name: "Stabilizer", op: "boss", profiles: tp, ruled: true } as Feature);
  // fin: sections in XY-offset planes (x = X, y = Y), thickness along Y
  const fp: string[] = [];
  [[100, 1040, 6600], [1160, 670, 7300]].forEach(([off, c, x], i) => {
    f.push(plane(`vpl${i}`, "XY", off), sketch(`vs${i}`, `Fin ${i + 1}`, { plane: `vpl${i}` }, sec("0012", c, x, 0, 0)));
    fp.push(`vs${i}`);
  });
  f.push({ id: "fin", type: "loft", name: "Fin", op: "boss", profiles: fp, ruled: true } as Feature);
  const keep = new Set<string>();
  if (has("fus")) ["sf", "fus"].forEach(k => keep.add(k));
  if (has("wing")) f.filter(x => /^w(pl|s)\d|^wing$/.test(x.id)).forEach(x => keep.add(x.id));
  if (has("tail")) f.filter(x => /^(h|v)(pl|s)\d|^htail$|^fin$/.test(x.id)).forEach(x => keep.add(x.id));
  const ff = f.filter(x => keep.has(x.id));
  return { schema: 1, kind: "part", id: "c172", name: "Cessna 172", units: { length: "mm", decimals: 1 }, props: {}, features: ff, rollback: null } as PartDoc;
}
