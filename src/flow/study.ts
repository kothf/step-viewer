// Flow analysis (docs/FRS-flow.md, FL1): what a flow study holds beside the fields every study has, the fluids it
// can use, how typed opening values are read, and the checks made before a solve. Pure: no DOM, no solver.
import { windAxes, type AxisDir, type Ground, type TunnelSize } from "./tunnel";

/** A fluid as the solver needs it: density kg/m³ and dynamic viscosity Pa·s, at 20 °C and 101.325 kPa. */
export interface FluidRef { name: string; rho: number; mu: number; gas?: boolean; custom?: boolean }

/** The fluids offered (FR-FMAT-001). Values at 20 °C from common engineering tables. */
export const FLUIDS: readonly FluidRef[] = [
  { name: "Air", rho: 1.204, mu: 1.825e-5, gas: true },
  { name: "Water", rho: 998.2, mu: 1.002e-3 },
  { name: "Sea water", rho: 1025, mu: 1.08e-3 },
  { name: "Ethylene glycol 50 %", rho: 1071, mu: 4.0e-3 },
  { name: "Engine oil SAE 30", rho: 880, mu: 0.29 },
  { name: "Hydraulic oil ISO VG 32", rho: 870, mu: 0.074 },
  { name: "Hydraulic oil ISO VG 46", rho: 875, mu: 0.114 },
  { name: "Nitrogen", rho: 1.165, mu: 1.76e-5, gas: true },
  { name: "Helium", rho: 0.1664, mu: 1.96e-5, gas: true },
];

/** `flow` = volume flow m³/s, `velocity` = mean speed square to the opening m/s, `pressure` = static gauge pressure Pa. */
export type OpeningType = "flow" | "velocity" | "pressure";

/**
 * An opening of the fluid region: a flat lid over a hole of the model (FR-FSTU-010) with the flow condition on it.
 * The lid is found again from the face it was clicked on (`face`, a persistent face name) and the click (`at`, mm).
 */
export interface FlowOpening {
  id: string;
  name: string;
  type: OpeningType;
  /** `flow` and `velocity`: the fluid leaves the model here (absent = it enters). */
  out?: boolean;
  face: string;
  at: [number, number, number];
  /** In SI units (m³/s, m/s, Pa). */
  value: number;
  /** The value as it was typed ("2 L/min"), shown again in the panel. */
  text?: string;
}

/** A wind tunnel study's set-up (FL2, FR-FTUN-001..005): the wind, the ground, the room around the model, the reference values. */
export interface TunnelStudy {
  wind: AxisDir; up: AxisDir; ground: Ground; size: TunnelSize;
  /** Wind speed, m/s, and the text as typed ("100 km/h"). */
  speed: number; text?: string;
  /** Reference area (m²) and length (m) typed in place of the frontal area and the model's length along the wind. */
  area?: number; length?: number;
  /**
   * A plane of symmetry (FR-FTUN-003): square to `axis` at `at` mm, or with `mid` through the middle of the model's
   * box (found again when the model changes). The half on the + side is solved.
   */
  symmetry?: { axis: number; at: number; mid?: boolean };
  /** The wind turned off its axis, degrees (FR-FTUN-001): `attack` towards up, `slip` towards up × wind. */
  angle?: { attack: number; slip: number };
}

/** The angles a study's solve uses: none of attack over a ground. */
export const tunnelAngle = (tn: Pick<TunnelStudy, "angle" | "ground">): { attack: number; slip: number } | undefined => {
  const a = { attack: tn.ground === "none" ? tn.angle?.attack || 0 : 0, slip: tn.angle?.slip || 0 };
  return a.attack || a.slip ? a : undefined;
};
/** A typed angle in degrees ("5", "5°", "-2,5 deg"), or null. */
export function parseAngle(text: string): number | null {
  const m = /^\s*([-+−]?\d+(?:[.,]\d+)?)\s*(?:°|deg|degrees)?\s*$/i.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace("−", "-").replace(",", "."));
  return Number.isFinite(v) ? v : null;
}

/** Whether a symmetry plane square to `axis` can be used: it holds the wind, and is not the ground's own plane. */
export const symmetryFits = (tn: Pick<TunnelStudy, "wind" | "up" | "ground" | "angle">, axis: number): boolean =>
  axis !== tn.wind.axis && !(tn.ground !== "none" && axis === tn.up.axis) && Math.abs(windAxes({ wind: tn.wind, up: tn.up, angle: tunnelAngle(tn) }).wind[axis]) < 1e-9;
/** The plane as the solver takes it, for a model box (mm). */
export function symmetryPlane(tn: TunnelStudy, lo: readonly number[], hi: readonly number[]): { axis: number; at: number } | undefined {
  const y = tn.symmetry;
  return y && symmetryFits(tn, y.axis) ? { axis: y.axis, at: y.mid ? 0.5 * (lo[y.axis] + hi[y.axis]) : y.at } : undefined;
}

export interface FlowSetup {
  /** `internal` = through the model, between openings; `tunnel` = around it, in a wind tunnel. */
  type: "internal" | "tunnel";
  fluid: FluidRef;
  openings: FlowOpening[];
  /** Grid level 1..7 (FR-FSOL-001). */
  level: number;
  tunnel?: TunnelStudy;
}

export const DEFAULT_LEVEL = 4;

export function newFlowSetup(fluid: FluidRef = FLUIDS[1]): FlowSetup {
  return { type: "internal", fluid: { ...fluid }, openings: [], level: DEFAULT_LEVEL };
}

/** A wind tunnel study starts at this grid level: a first answer in about a minute; the next levels refine it. */
export const DEFAULT_TUNNEL_LEVEL = 2;
export const DEFAULT_WIND = 10;

/** A new wind tunnel study: air at 10 m/s along +X, up +Z, free air, the usual room around the model. */
export function newTunnelSetup(fluid: FluidRef = FLUIDS[0]): FlowSetup {
  return { type: "tunnel", fluid: { ...fluid }, openings: [], level: DEFAULT_TUNNEL_LEVEL, tunnel: { wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: { ahead: 3, behind: 8, side: 3, above: 3 }, speed: DEFAULT_WIND } };
}

/** "+X" … "−Z" for a direction, and back (also with an ASCII minus). */
export const dirLabel = (d: AxisDir) => `${d.sign > 0 ? "+" : "−"}${"XYZ"[d.axis]}`;
export function parseDir(s: string): AxisDir | null {
  const m = /^([+\-−])([XYZ])$/.exec(s.trim().toUpperCase());
  return m ? { axis: "XYZ".indexOf(m[2]), sign: m[1] === "+" ? 1 : -1 } : null;
}
export const ALL_DIRS: readonly AxisDir[] = [0, 1, 2].flatMap(axis => [{ axis, sign: 1 as const }, { axis, sign: -1 as const }]);

/** Speed of sound, m/s: the library's value by name, else air's for a light fluid and a liquid's for a dense one. */
const SOUND: Record<string, number> = { Air: 343, Nitrogen: 349, Helium: 1007, Water: 1482, "Sea water": 1522, "Ethylene glycol 50 %": 1680, "Engine oil SAE 30": 1400, "Hydraulic oil ISO VG 32": 1400, "Hydraulic oil ISO VG 46": 1400 };
export const soundSpeed = (f: FluidRef) => (!f.custom && SOUND[f.name]) || (f.rho < 50 ? 343 : 1450);

const AREAS: [string, number][] = [["cm²", 1e-4], ["cm2", 1e-4], ["m²", 1], ["m2", 1], ["mm²", 1e-6], ["mm2", 1e-6], ["in²", 6.4516e-4], ["in2", 6.4516e-4], ["ft²", 0.09290304], ["ft2", 0.09290304]];
const LENGTHS: [string, number][] = [["mm", 1e-3], ["cm", 1e-2], ["m", 1], ["in", 0.0254], ["ft", 0.3048]];
function sized(text: string, units: [string, number][]): number | null {
  const m = /^\s*((?:\d+[.,]?\d*|[.,]\d+)(?:[eE][-+]?\d+)?)\s*(.*?)\s*$/.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", ".")), u = m[2] ? units.find(x => x[0].toLowerCase() === m[2].toLowerCase()) : units[0];
  return Number.isFinite(v) && v > 0 && u ? v * u[1] : null;
}
/** A typed reference area in m² (a bare number is cm²), a typed reference length in m (a bare number is mm); null when not one. */
export const parseArea = (text: string) => sized(text, AREAS);
export const parseLength = (text: string) => sized(text, LENGTHS);
/** An area for reading: mm² below 1 cm², cm² below 1 m², else m². `a` in m². */
export function formatArea(a: number): string { return a < 1e-4 ? `${round(a * 1e6, 3)} mm²` : a < 1 ? `${round(a * 1e4, 3)} cm²` : `${round(a, 3)} m²`; }
export function formatLength(l: number): string { return l < 1 ? `${round(l * 1e3, 3)} mm` : `${round(l, 3)} m`; }

/** The panel's kinds of opening: the type with its direction. */
export type OpeningKind = "inflow" | "invel" | "pressure" | "outflow" | "outvel";
export const OPENING_KINDS: readonly OpeningKind[] = ["inflow", "invel", "pressure", "outflow", "outvel"];
export const OPENING_LABEL: Record<OpeningKind, string> = {
  inflow: "Inlet flow rate", invel: "Inlet velocity", pressure: "Pressure opening", outflow: "Outlet flow rate", outvel: "Outlet velocity",
};
export const kindOf = (o: Pick<FlowOpening, "type" | "out">): OpeningKind =>
  o.type === "pressure" ? "pressure" : o.type === "flow" ? (o.out ? "outflow" : "inflow") : o.out ? "outvel" : "invel";
export function setKind(o: FlowOpening, k: OpeningKind) {
  o.type = k === "pressure" ? "pressure" : k === "inflow" || k === "outflow" ? "flow" : "velocity";
  if (k === "outflow" || k === "outvel") o.out = true; else delete o.out;
}

/** Units a value may be typed in, each as its size in the SI unit; the first is the one shown. */
const UNITS: Record<OpeningType, [string, number][]> = {
  flow: [["L/min", 1e-3 / 60], ["l/min", 1e-3 / 60], ["L/s", 1e-3], ["l/s", 1e-3], ["m³/h", 1 / 3600], ["m3/h", 1 / 3600], ["m³/s", 1], ["m3/s", 1], ["mL/min", 1e-6 / 60], ["ml/min", 1e-6 / 60], ["CFM", 4.719474e-4], ["cfm", 4.719474e-4], ["GPM", 6.30902e-5], ["gpm", 6.30902e-5]],
  velocity: [["m/s", 1], ["mm/s", 1e-3], ["cm/s", 1e-2], ["km/h", 1 / 3.6], ["ft/s", 0.3048], ["mph", 0.44704]],
  pressure: [["Pa", 1], ["kPa", 1e3], ["MPa", 1e6], ["bar", 1e5], ["mbar", 100], ["psi", 6894.757], ["mmH2O", 9.80665], ["inH2O", 249.0889]],
};
export const unitOf = (t: OpeningType) => UNITS[t][0][0];

/** Reads a typed value ("2 L/min", "0,5", "1.2 bar") in SI units; null when it is not a number with a known unit. */
export function parseOpeningValue(text: string, type: OpeningType): number | null {
  const m = /^\s*([-+]?(?:\d+[.,]?\d*|[.,]\d+)(?:[eE][-+]?\d+)?)\s*(.*?)\s*$/.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  if (!Number.isFinite(v)) return null;
  if (!m[2]) return v * UNITS[type][0][1];
  const u = UNITS[type].find(x => x[0] === m[2]) ?? UNITS[type].find(x => x[0].toLowerCase() === m[2].toLowerCase());
  return u ? v * u[1] : null;
}

const round = (v: number, digits = 4) => (v === 0 ? "0" : String(Number(v.toPrecision(digits))));

/** A value in the type's first unit, with the unit. */
export function formatOpeningValue(v: number, type: OpeningType): string {
  const [u, k] = UNITS[type][0];
  return `${round(v / k)} ${u}`;
}

/** What the panel's value field shows: the text as typed, else the value in the first unit. */
export const shownOpening = (o: FlowOpening) => o.text ?? (o.type !== "pressure" && !(o.value > 0) ? "" : formatOpeningValue(o.value, o.type));

/** The line of an opening in the tree: "in, 2 L/min", "open to atmosphere (0 Pa)". Parts: English keys for `t()` and the value. */
export function openingSummary(o: FlowOpening): { key: string; value: string } {
  const value = o.text ?? formatOpeningValue(o.value, o.type);
  if (o.type === "pressure") return o.value === 0 ? { key: "open to atmosphere (0 Pa)", value: "" } : { key: "pressure {v}", value };
  return { key: o.out ? "out, {v}" : "in, {v}", value };
}

/** The next free opening id and name. */
export function nextOpening(list: readonly FlowOpening[]): { id: string; n: number } {
  const ids = new Set(list.map(o => o.id));
  let n = 1;
  while (ids.has(`o${n}`)) n++;
  return { id: `o${n}`, n };
}

/**
 * The kind a new opening starts as (FR-FSTU-014): the first is an inlet flow rate, the next ones outlets open to
 * the atmosphere; with `want` (a bar command) that kind.
 */
export function defaultKind(list: readonly FlowOpening[], want?: OpeningKind): OpeningKind {
  if (want) return want;
  return list.some(o => o.type !== "pressure" && !o.out) ? "pressure" : "inflow";
}

export interface FlowProblemNote { code: "E-FL-OPENINGS" | "E-FL-BALANCE" | "E-FL-VALUE"; /** English text for `t()`. */ text: string; params?: Record<string, string>; /** The opening it is about. */ id?: string }

/**
 * What stops a solve in the openings (FR-FBC-004): a way in and a way out, one pressure opening to set the level
 * (or flow rates that balance), a size on every inlet. Null when they are fine.
 */
export function openingsProblem(list: readonly FlowOpening[], areaOf: (o: FlowOpening) => number | null = () => null): FlowProblemNote | null {
  const fixedIn = list.filter(o => o.type !== "pressure" && !o.out), fixedOut = list.filter(o => o.type !== "pressure" && o.out), press = list.filter(o => o.type === "pressure");
  for (const o of [...fixedIn, ...fixedOut]) if (!(o.value > 0)) return { code: "E-FL-VALUE", text: "Type the size of the flow at {name}.", params: { name: o.name }, id: o.id };
  if (list.length < 2) return { code: "E-FL-OPENINGS", text: list.length ? "The flow needs a way in and a way out: add a second opening." : "The flow needs a way in and a way out: click the openings on the model." };
  if (!fixedIn.length && !fixedOut.length) {
    // pressure openings only: the flow runs from the higher pressure to the lower
    if (new Set(press.map(o => o.value)).size < 2) return { code: "E-FL-OPENINGS", text: "Nothing drives the flow: give one opening a flow rate, a velocity or a higher pressure." };
    return null;
  }
  if (press.length) return null;
  if (!fixedIn.length) return { code: "E-FL-OPENINGS", text: "The flow needs a way in: make one opening an inlet or a pressure opening." };
  if (!fixedOut.length) return { code: "E-FL-OPENINGS", text: "The flow needs a way out: make one opening a pressure opening." };
  // every opening has its flow fixed: they must add up (areas are needed for velocities)
  let qin = 0, qout = 0;
  for (const o of [...fixedIn, ...fixedOut]) {
    const a = o.type === "velocity" ? areaOf(o) : 1;
    if (a == null) return null;
    if (o.out) qout += o.value * a; else qin += o.value * a;
  }
  if (Math.abs(qin - qout) > 1e-3 * Math.max(qin, qout)) return { code: "E-FL-BALANCE", text: "The flow rates of the openings do not balance ({in} in, {out} out): set one opening to a pressure.", params: { in: formatOpeningValue(qin, "flow"), out: formatOpeningValue(qout, "flow") } };
  return null;
}

/** Reynolds number of a mean speed in an opening of area `a` (m²): the hydraulic diameter of a round opening of that area. */
export function reynolds(f: FluidRef, speed: number, a: number): number {
  return f.rho * Math.abs(speed) * Math.sqrt(4 * a / Math.PI) / f.mu;
}

/** A volume for the Region row: mm³ below 1 cm³, cm³ below 1 L, else L. `v` in m³. */
export function formatVolume(v: number): string {
  const cm3 = v * 1e6;
  if (cm3 < 1) return `${round(cm3 * 1e3, 3)} mm³`;
  if (cm3 < 1000) return `${round(cm3, 3)} cm³`;
  return `${round(cm3 / 1000, 3)} L`;
}
