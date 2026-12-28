// Flow analysis (docs/FRS-flow.md, FL1): what a flow study holds beside the fields every study has, the fluids it
// can use, how typed opening values are read, and the checks made before a solve. Pure: no DOM, no solver.
import { fanById, fanCurve } from "./fans";
import { exprShare } from "../sim/transient";
import { ANGLE_LIMIT, windAxes, type AxisDir, type Ground, type TunnelSize } from "./tunnel";

/** A fluid as the solver needs it: density kg/m³ and dynamic viscosity Pa·s, at 20 °C and 101.325 kPa. */
export interface FluidRef { name: string; rho: number; mu: number; gas?: boolean; custom?: boolean; /** Specific heat J/(kg·K), conductivity W/(m·K), thermal expansion 1/K (heat in the flow). */ cp?: number; k?: number; beta?: number }

/** The fluids offered (FR-FMAT-001). Values at 20 °C from common engineering tables. */
export const FLUIDS: readonly FluidRef[] = [
  { name: "Air", rho: 1.204, mu: 1.825e-5, gas: true, cp: 1006, k: 0.0257, beta: 3.41e-3 },
  { name: "Water", rho: 998.2, mu: 1.002e-3, cp: 4182, k: 0.598, beta: 2.07e-4 },
  { name: "Sea water", rho: 1025, mu: 1.08e-3, cp: 3993, k: 0.596, beta: 2.6e-4 },
  { name: "Ethylene glycol 50 %", rho: 1071, mu: 4.0e-3, cp: 3280, k: 0.39, beta: 5.0e-4 },
  { name: "Engine oil SAE 30", rho: 880, mu: 0.29, cp: 1900, k: 0.145, beta: 7.0e-4 },
  { name: "Hydraulic oil ISO VG 32", rho: 870, mu: 0.074, cp: 1880, k: 0.13, beta: 7.0e-4 },
  { name: "Hydraulic oil ISO VG 46", rho: 875, mu: 0.114, cp: 1880, k: 0.13, beta: 7.0e-4 },
  { name: "Nitrogen", rho: 1.165, mu: 1.76e-5, gas: true, cp: 1040, k: 0.0256, beta: 3.41e-3 },
  { name: "Helium", rho: 0.1664, mu: 1.96e-5, gas: true, cp: 5193, k: 0.150, beta: 3.41e-3 },
];

/** `flow` = volume flow m³/s, `velocity` = mean speed square to the opening m/s, `pressure` = static gauge pressure Pa. */
export type OpeningType = "flow" | "velocity" | "pressure" | "fan" | "vent";

/**
 * An opening of the fluid region: a flat lid over a hole of the model (FR-FSTU-010) with the flow condition on it.
 * The lid is found again from the face it was clicked on (`face`, a persistent face name) and the click (`at`, mm).
 */
export interface FlowOpening {
  id: string;
  name: string;
  type: OpeningType;
  /** `flow`, `velocity` and `fan`: the fluid leaves the model here (absent = it enters). */
  out?: boolean;
  face: string;
  at: [number, number, number];
  /** Made from a Toolbox fan component of the assembly (its id): never stored, not edited. */
  comp?: string;
  /** In SI units (m³/s, m/s, Pa). A fan: its highest pressure (at no flow), Pa. A vent: its loss coefficient K. */
  value: number;
  /** The value as it was typed ("2 L/min"), shown again in the panel. */
  text?: string;
  /** A fan: its free flow (at no pressure), m³/s, and that as typed. */
  flow?: number;
  flowText?: string;
  /** A fan picked from the library (`fans.ts` id): its ratings fill `value` and `flow`, and its P-Q curve drives the flow. */
  fan?: string;
  /** `flow` and `velocity`: how the value changes in a run in time (FL4, FR-FBC-007); absent = it holds. */
  pulse?: FlowPulse;
}

/**
 * An opening's value over time as a share of its value: a sine about it (`amp` = share either way, `period` s), or an
 * expression of t in s (`sin(2*pi*t/0.5 s)` style; the expression's units as in equations).
 */
export type FlowPulse = { kind: "sine"; amp: number; period: number } | { kind: "expr"; f: string };

/** The share of an opening's value at time t, s (1 without a pulse). */
export function pulseFactor(p: FlowPulse | undefined, t: number): number {
  if (!p) return 1;
  if (p.kind === "sine") return 1 + p.amp * Math.sin(2 * Math.PI * t / (p.period || 1));
  const v = exprShare(p.f, t);
  return Number.isFinite(v) ? v : 0;
}

/** The shortest swing a pulse has, s (null = none known): the time step is a share of it. */
export const pulsePeriod = (p: FlowPulse | undefined): number | null => p?.kind === "sine" && p.period > 0 ? p.period : null;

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
  /**
   * Free transition (FR-TRN-001): the boundary layer starts laminar and turns turbulent where the march in
   * transition.ts says, for the oncoming air's turbulence `tu` (%). Absent = fully turbulent.
   */
  layer?: { tu: number };
  /** The point moments are taken about (FR-FTUN-005): absent = the middle of the model's box, "origin", or a point in mm. Not part of the solve. */
  about?: "origin" | [number, number, number];
  /** Several runs in one solve (FR-FTUN-006): the angle of attack, the side-slip angle (degrees) or the speed (m/s) from–to–step. */
  sweep?: TunnelSweep;
  /** Stepped in time (FR-FSOL-004, FL4): the flow time to run, s, and the text as typed. Absent = a steady solve. */
  time?: { end: number; text?: string };
}

/**
 * A porous body (FR-FBC-007): a body of the part (Bodies folder key) the fluid flows through with a pressure drop
 * Δp/L = a·v + b·v² (Darcy-Forchheimer). The user gives one or two measured points of a sample `thick` mm long in the
 * direction of the flow: speed in front of it (m/s) and its drop (Pa); one point = Darcy only.
 */
export interface FlowPorous { id: string; name: string; body: string; thick: number; p1: [number, number]; p2?: [number, number] }
/** The next free porous body id and its number. */
export function nextPorous(list: readonly FlowPorous[]): { id: string; n: number } {
  const ids = new Set(list.map(o => o.id));
  let n = 1;
  while (ids.has(`p${n}`)) n++;
  return { id: `p${n}`, n };
}
/**
 * A body of the part that turns (FR-FBC-020, rotating region): `axis` 0/1/2 = X/Y/Z through the middle of the body's
 * box, `rpm` turns per minute, anticlockwise seen from the + end of the axis (a minus speed turns it the other way).
 */
/** `line`: the axis of a round face or edge picked on the model (a point on it, mm, and its direction) instead of X, Y or Z through the middle of the body's box. */
export interface FlowRotor { id: string; name: string; body: string; axis: 0 | 1 | 2; rpm: number; line?: { o: [number, number, number]; d: [number, number, number] } }
/** Where a rotating body's axis runs, for a body with this box. */
export function rotorLine(q: FlowRotor, lo: ArrayLike<number>, hi: ArrayLike<number>): { o: [number, number, number]; d: [number, number, number] } {
  const c = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2) as [number, number, number], d: [number, number, number] = [0, 0, 0];
  if (!q.line) { d[q.axis] = 1; return { o: c, d }; }
  // The point on the picked axis beside the middle of the body.
  const l = q.line, s = [0, 1, 2].reduce((a, k) => a + (c[k] - l.o[k]) * l.d[k], 0);
  return { o: [0, 1, 2].map(k => l.o[k] + s * l.d[k]) as [number, number, number], d: [...l.d] };
}
/** The next free rotating body id and its number. */
export function nextRotor(list: readonly FlowRotor[]): { id: string; n: number } {
  const ids = new Set(list.map(o => o.id));
  let n = 1;
  while (ids.has(`r${n}`)) n++;
  return { id: `r${n}`, n };
}
/** A turning speed as typed: "1500", "1500 rpm", "−300 об/мин", "157 rad/s", "25 Hz" / "25 1/s" → rpm; null = not one or 0. */
export function parseRpm(text: string): number | null {
  const m = /^\s*([-−–]?\s*\d+(?:[.,]\d+)?)\s*(rpm|об\/мин|rad\/s|рад\/с|hz|гц|1\/s|1\/с)?\s*$/i.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(/[−–]/, "-").replace(/\s/g, "").replace(",", ".")), u = (m[2] ?? "").toLowerCase();
  const rpm = /rad|рад/.test(u) ? v * 30 / Math.PI : /hz|гц|1\//.test(u) ? v * 60 : v;
  return Number.isFinite(rpm) && rpm !== 0 ? rpm : null;
}
/** Why the points do not give a resistance (English, for the field), or the fitted a (Pa·s/m²) and b (kg/m⁴). */
export function fitPorous(thick: number, p1: readonly number[], p2?: readonly number[]): { a: number; b: number } | { error: string; field: "thick" | "p1" | "p2" } {
  if (!(thick > 0)) return { error: "Give the sample's thickness along the flow.", field: "thick" };
  const L = thick / 1000, [v1, d1] = p1;
  if (!(v1 > 0) || !(d1 > 0)) return { error: "Give a speed and a pressure drop above zero.", field: "p1" };
  if (!p2) return { a: d1 / (v1 * L), b: 0 };
  const [v2, d2] = p2;
  if (!(v2 > 0) || !(d2 > 0)) return { error: "Give a speed and a pressure drop above zero.", field: "p2" };
  if (Math.abs(v2 - v1) <= 1e-9 * Math.max(v1, v2)) return { error: "The two points need different speeds.", field: "p2" };
  const y1 = d1 / L, y2 = d2 / L, det = v1 * v2 * (v2 - v1);
  const a = (y1 * v2 * v2 - y2 * v1 * v1) / det, b = (y2 * v1 - y1 * v2) / det;
  if (b < -1e-12 * Math.abs(a)) return { error: "The drop grows slower than the speed: no resistance fits these points.", field: "p2" };
  if (a < -1e-12 * Math.abs(b)) return { error: "The drop grows faster than the square of the speed: no resistance fits these points.", field: "p2" };
  return { a: Math.max(0, a), b: Math.max(0, b) };
}
/** A speed as typed: "0.5", "0.5 m/s", "1.8 km/h" → m/s; null = not one. */
export function parseSpeed(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(m\/s|м\/с|km\/h|км\/ч)?\s*$/i.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  return /k/i.test(m[2] ?? "") || /км/i.test(m[2] ?? "") ? v / 3.6 : v;
}
/** A pressure drop as typed: "120", "120 Pa", "1.2 kPa", "5 mbar", "0.1 bar" → Pa; null = not one. */
export function parseDrop(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(pa|па|kpa|кпа|mbar|мбар|bar|бар)?\s*$/i.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", ".")), u = (m[2] ?? "").toLowerCase();
  return u === "kpa" || u === "кпа" ? v * 1000 : u === "mbar" || u === "мбар" ? v * 100 : u === "bar" || u === "бар" ? v * 1e5 : v;
}

/** Flow time a new time run takes, in model lengths of travel at the wind speed. */
export const DEFAULT_TIME_LENGTHS = 60;
/** A flow time typed as "2 s", "500 ms", "0.5 min" or a bare number of seconds; NaN when not one. */
export function parseTime(text: string): number {
  const m = text.trim().replace(",", ".").match(/^([0-9]*\.?[0-9]+(?:e[-+]?[0-9]+)?)\s*(ms|s|sec|min|с|мс|мин)?$/i);
  if (!m) return NaN;
  const v = Number(m[1]), u = (m[2] ?? "s").toLowerCase();
  const k = u === "ms" || u === "мс" ? 1e-3 : u === "min" || u === "мин" ? 60 : 1;
  return v > 0 ? v * k : NaN;
}
/** A flow time for the screen: ms under a second, else s with 3 significant digits. */
export function formatTime(s: number): string {
  return s < 1 ? `${Number((s * 1e3).toPrecision(3))} ms` : `${Number(s.toPrecision(3))} s`;
}

export type SweepWhat = "attack" | "slip" | "speed";
export interface TunnelSweep { what: SweepWhat; from: number; to: number; step: number }
/** Most runs one sweep makes. */
export const MAX_SWEEP = 25;
export const DEFAULT_SWEEPS: Record<SweepWhat, Omit<TunnelSweep, "what">> = { attack: { from: 0, to: 10, step: 2.5 }, slip: { from: 0, to: 20, step: 5 }, speed: { from: 5, to: 25, step: 5 } };

/** The values a sweep runs, from `from` to `to` inclusive (the step's sign is ignored); [] when the step is not usable. */
export function sweepValues(s: TunnelSweep): number[] {
  const step = Math.abs(s.step), span = s.to - s.from;
  if (!(step > 0) || ![s.from, s.to].every(Number.isFinite)) return [];
  const n = Math.floor(Math.abs(span) / step + 1e-9), out: number[] = [];
  for (let i = 0; i <= n && i < 1000; i++) out.push(Number((s.from + Math.sign(span) * i * step).toPrecision(12)));
  return out;
}

/** The study one run of the sweep solves: the tunnel with that value in place. */
export function sweepStudy(tn: TunnelStudy, v: number): TunnelStudy {
  const c = JSON.parse(JSON.stringify(tn)) as TunnelStudy, w = tn.sweep?.what;
  delete c.sweep;
  if (w === "speed") { c.speed = v; delete c.text; }
  else if (w) c.angle = { attack: c.angle?.attack ?? 0, slip: c.angle?.slip ?? 0, [w]: v };
  return c;
}

/**
 * Why a sweep cannot run, "" when it can: "step" (no step), "one" (a single value), "many" (over MAX_SWEEP runs),
 * "range" (an angle past the limit), "ground" (angle of attack over a ground), "speed" (a speed not above zero),
 * "symmetry" (a run turns the wind out of the symmetry plane).
 */
export function sweepProblem(tn: TunnelStudy): "" | "step" | "one" | "many" | "range" | "ground" | "speed" | "symmetry" {
  const s = tn.sweep;
  if (!s) return "";
  const vs = sweepValues(s);
  if (!vs.length) return "step";
  if (vs.length < 2) return "one";
  if (vs.length > MAX_SWEEP) return "many";
  if (s.what === "speed") return vs.every(v => v > 0) ? "" : "speed";
  if (s.what === "attack" && tn.ground !== "none") return "ground";
  if (vs.some(v => Math.abs(v) > ANGLE_LIMIT)) return "range";
  if (tn.symmetry && vs.some(v => !symmetryFits(sweepStudy(tn, v), tn.symmetry!.axis))) return "symmetry";
  return "";
}

/** The point a study's moments are taken about, mm. */
export function momentCentre(tn: Pick<TunnelStudy, "about">, lo: readonly number[], hi: readonly number[]): [number, number, number] {
  return tn.about === "origin" ? [0, 0, 0] : tn.about ? [tn.about[0], tn.about[1], tn.about[2]] : [0.5 * (lo[0] + hi[0]), 0.5 * (lo[1] + hi[1]), 0.5 * (lo[2] + hi[2])];
}
/** A moment (N·m) taken about `from` moved to `to` (points in mm), with the force (N) it comes with. */
export function momentAt(force: readonly number[], moment: readonly number[], from: readonly number[], to: readonly number[]): [number, number, number] {
  const d = [0, 1, 2].map(a => (from[a] - to[a]) * 1e-3);
  return [moment[0] + d[1] * force[2] - d[2] * force[1], moment[1] + d[2] * force[0] - d[0] * force[2], moment[2] + d[0] * force[1] - d[1] * force[0]];
}
/** A typed point "x, y, z" in mm (spaces, commas or semicolons between; decimal commas only with semicolons or spaces), or null. */
export function parsePoint(text: string): [number, number, number] | null {
  const s = text.trim().replace(/mm\s*$/i, "").trim();
  const parts = s.includes(";") ? s.split(";") : /,\s/.test(s) || !/\s/.test(s) ? s.split(",") : s.split(/\s+/);
  if (parts.length !== 3) return null;
  const v = parts.map(p => Number(p.trim().replace(",", ".")));
  return v.every(Number.isFinite) ? [v[0], v[1], v[2]] : null;
}

/** `pm` = what the pitch coefficient needs to follow another moment centre: force and moment (model axes), the pitch axis, the centre used (mm) and 1 / (q A L). */
export interface SweepRow { pm?: { f: number[]; m: number[]; s: number[]; at: number[]; k: number }; v: number; cd: number; cl: number; cs: number; cm: number; drag: number; lift: number; side: number; re: number; converged: boolean }

/** The rows with the pitch coefficient taken about another point (mm). */
export function sweepAbout(rows: SweepRow[], to: readonly number[]): SweepRow[] {
  return rows.map(r => {
    if (!r.pm) return r;
    const m = momentAt(r.pm.f, r.pm.m, r.pm.at, to);
    return { ...r, cm: (m[0] * r.pm.s[0] + m[1] * r.pm.s[1] + m[2] * r.pm.s[2]) * r.pm.k };
  });
}

/** The sweep's curve as CSV (English; `unit` = deg or m/s). */
export function sweepCsv(what: SweepWhat, rows: SweepRow[]): string {
  const head = [what === "speed" ? "speed_m_s" : what === "attack" ? "angle_of_attack_deg" : "side_slip_deg", "Cd", "Cl", "Cs", "Cm_pitch", "drag_N", "lift_N", "side_N", "Re", "settled"];
  return [head.join(","), ...rows.map(r => [r.v, r.cd, r.cl, r.cs, r.cm, r.drag, r.lift, r.side, Math.round(r.re), r.converged ? "yes" : "no"].map(x => typeof x === "number" ? String(Number(x.toPrecision(6))) : x).join(","))].join("\n") + "\n";
}

/** A chart of coefficients over the swept value (`svg.sim-sweepchart`): one line with dots per series. */
export function sweepChartSvg(xs: number[], lines: { name: string; v: number[]; color: string }[], label: string): string {
  if (xs.length < 2 || !lines.length) return "";
  const W = 320, H = 150, x0 = 38, x1 = W - 10, y0 = 8, y1 = H - 18, a = Math.min(...xs), b = Math.max(...xs);
  let lo = Math.min(0, ...lines.flatMap(l => l.v)), hi = Math.max(0, ...lines.flatMap(l => l.v));
  if (!(hi > lo)) hi = lo + 1;
  const X = (x: number) => x0 + ((x1 - x0) * (x - a)) / (b - a || 1), Y = (v: number) => y1 - ((y1 - y0) * (v - lo)) / (hi - lo);
  const f = (v: number) => String(Number(v.toPrecision(3))), e = (t: string) => t.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  let s = `<svg class="sim-conv sim-tchart sim-sweepchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(label)}">`;
  for (const v of [...new Set([hi, 0, lo])]) s += `<line class="g" x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="a" x="${x0 - 4}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end">${f(v)}</text>`;
  s += `<text class="a" x="${x0}" y="${H - 4}" text-anchor="middle">${f(a)}</text><text class="a" x="${x1}" y="${H - 4}" text-anchor="end">${f(b)}</text>`;
  for (const l of lines) s += `<polyline style="stroke:${l.color}" points="${xs.map((x, i) => `${X(x).toFixed(1)},${Y(l.v[i]).toFixed(1)}`).join(" ")}"/>` + xs.map((x, i) => `<circle style="fill:${l.color}" cx="${X(x).toFixed(1)}" cy="${Y(l.v[i]).toFixed(1)}" r="2.2"/>`).join("");
  return s + `</svg>`;
}

/** A time run's force history as CSV: time, Cd, Cl, Cs per step (FR-FRES-020). */
/** The openings' flows over time as CSV: time, then each opening's flow into the model in L/min (negative = out) and its mean pressure in Pa. */
export function flowTimeCsv(times: number[], names: string[], q: number[][], p: number[][]): string {
  const f = (x: number) => String(Number(x.toPrecision(6))), head = ["time_s", ...names.flatMap(n => [`${n} L/min`, `${n} Pa`])].map(h => /[",]/.test(h) ? `"${h.replace(/"/g, '""')}"` : h);
  return [head.join(","), ...times.map((x, i) => [x, ...names.flatMap((_, k) => [q[k][i] * 6e4, p[k][i]])].map(f).join(","))].join("\n") + "\n";
}

export function timeCsv(times: number[], cd: number[], cl: number[], cs: number[]): string {
  const f = (x: number) => String(Number(x.toPrecision(6)));
  return ["time_s,Cd,Cl,Cs", ...times.map((x, i) => [x, cd[i], cl[i], cs[i]].map(f).join(","))].join("\n") + "\n";
}

/**
 * A chart of coefficients over flow time (`svg.sim-timechart`): a line per series, at most 400 points each, the
 * stretch the means are taken over shaded from `from`, and `at` (a shown picture's time) as a mark.
 */
export function timeChartSvg(times: number[], lines: { name: string; v: number[]; color: string }[], label: string, from: number, at?: number): string {
  const n = times.length;
  if (n < 2 || !lines.length) return "";
  const W = 320, H = 150, x0 = 38, x1 = W - 10, y0 = 8, y1 = H - 18, a = times[0], b = times[n - 1];
  let lo = Math.min(0, ...lines.flatMap(l => l.v)), hi = Math.max(0, ...lines.flatMap(l => l.v));
  if (!(hi > lo)) hi = lo + 1;
  const X = (x: number) => x0 + ((x1 - x0) * (x - a)) / (b - a || 1), Y = (v: number) => y1 - ((y1 - y0) * (v - lo)) / (hi - lo);
  const f = (v: number) => String(Number(v.toPrecision(3))), e = (t: string) => t.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
  const every = Math.max(1, Math.ceil(n / 400)), idx: number[] = [];
  for (let i = 0; i < n; i += every) idx.push(i);
  if (idx[idx.length - 1] !== n - 1) idx.push(n - 1);
  let s = `<svg class="sim-conv sim-tchart sim-timechart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${e(label)}">`;
  s += `<rect class="band" x="${X(from).toFixed(1)}" y="${y0}" width="${Math.max(0, x1 - X(from)).toFixed(1)}" height="${y1 - y0}"/>`;
  for (const v of [...new Set([hi, 0, lo])]) s += `<line class="g" x1="${x0}" x2="${x1}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="a" x="${x0 - 4}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end">${f(v)}</text>`;
  s += `<text class="a" x="${x0}" y="${H - 4}" text-anchor="middle">${f(a)}</text><text class="a" x="${x1}" y="${H - 4}" text-anchor="end">${f(b)} s</text>`;
  for (const l of lines) s += `<polyline style="stroke:${l.color}" points="${idx.map(i => `${X(times[i]).toFixed(1)},${Y(l.v[i]).toFixed(1)}`).join(" ")}"/>`;
  if (at !== undefined) s += `<line class="now" x1="${X(at).toFixed(1)}" x2="${X(at).toFixed(1)}" y1="${y0}" y2="${y1}"/>`;
  return s + `</svg>`;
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

/** Turbulence of the oncoming air for free transition, %: the default (a good wind tunnel, still air) and the range taken. */
export const DEFAULT_TU = 0.1, TU_MIN = 0.02, TU_MAX = 10;
/** "0.1", "0,5 %" → per cent; null when it is no number or outside TU_MIN..TU_MAX. */
export function parseTu(text: string): number | null {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*%?\s*$/.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", "."));
  return Number.isFinite(v) && v >= TU_MIN && v <= TU_MAX ? v : null;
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
  /** Heat in the flow (internal flow). */
  heat?: FlowHeatSetup;
  /**
   * The air of a closed enclosure (FR-FHT-003): a point on a face that air touches (`face`, `at` mm) and the way into
   * that air (`n`, unit). The region is the fluid it reaches; with no openings, only warm walls move it.
   */
  inside?: { face: string; at: [number, number, number]; n: [number, number, number] };
  /** Internal flow stepped in time (FL4): how long, s, and that as typed; the openings' pulses then drive it. */
  time?: { end: number; text?: string };
  /** Bodies the fluid passes through (FR-FBC-007): filters, foams, packed beds; internal flow, parts of several bodies. */
  porous?: FlowPorous[];
  /** Bodies that turn (FR-FBC-020): fans, impellers, stirrers; internal flow, parts of several bodies. */
  rotors?: FlowRotor[];
  /** Particle paths through the solved flow (FR-FRES-015): not part of the solve, so changing them keeps the results. */
  particles?: FlowParticles;
}

/** Small spheres the solved flow carries (dust, sand, droplets). SI units. */
export interface FlowParticles {
  on: boolean;
  /** Which kind of particle (`PARTICLE_KINDS` id, or "custom"). */
  kind: string;
  /** Diameter, m, and density, kg/m³. */
  d: number; rho: number;
  /** A wall catches a particle, or throws it back with `e` of the speed it hit with. */
  walls: "catch" | "bounce"; e: number;
  /** How many particles. */
  count: number;
  /** The way gravity pulls; null = not counted; absent = the study's own (heat's gravity, a wind tunnel's down, else −Z). */
  down?: AxisDir | null;
}

export const PARTICLE_KINDS: readonly { id: string; name: string; d: number; rho: number }[] = [
  { id: "dust", name: "Fine dust", d: 10e-6, rho: 2500 },
  { id: "sand", name: "Sand", d: 200e-6, rho: 2650 },
  { id: "drop", name: "Water droplets", d: 50e-6, rho: 998 },
  { id: "smoke", name: "Smoke", d: 1e-6, rho: 1200 },
];
export const DEFAULT_PARTICLES: FlowParticles = { on: true, kind: "dust", d: 10e-6, rho: 2500, walls: "catch", e: 0.5, count: 100 };
export const MAX_PARTICLES = 500;

/** The way gravity pulls on the particles, as a unit vector times g (m/s²); null = none. */
export function particleGravity(fl: FlowSetup): [number, number, number] | null {
  const p = fl.particles, d = p?.down === null ? null : p?.down ?? fl.heat?.down ?? (fl.tunnel ? { axis: fl.tunnel.up.axis, sign: (-fl.tunnel.up.sign) as 1 | -1 } : { axis: 2, sign: -1 as const });
  if (!d) return null;
  const g: [number, number, number] = [0, 0, 0];
  g[d.axis] = 9.81 * d.sign;
  return g;
}

/** A particle diameter as typed: a bare number is µm; mm and µm (um) are taken. Null = not one. */
export function parseDiameter(s: string): number | null {
  const m = /^\s*([0-9]+(?:[.,][0-9]*)?(?:e-?[0-9]+)?)\s*(µm|um|мкм|mm|мм)?\s*$/i.exec(s);
  if (!m) return null;
  const v = Number(m[1].replace(",", ".")), u = (m[2] ?? "µm").toLowerCase();
  const d = v * (u === "mm" || u === "мм" ? 1e-3 : 1e-6);
  return d > 0 && d <= 0.01 ? d : null;
}

/** A first flow time for an internal study: three of its openings' slowest swings, else one second. */
export function defaultFlowTime(fl: FlowSetup): number {
  const ps = fl.openings.map(o => pulsePeriod(o.pulse)).filter((x): x is number => x !== null);
  return ps.length ? Number((3 * Math.max(...ps)).toPrecision(3)) : 1;
}

/** What stops a closed enclosure's solve (no openings): heat with gravity, and a wall the heat can leave through. */
export function enclosureProblem(fl: FlowSetup): FlowProblemNote | null {
  const h = fl.heat;
  // a turning body stirs the air itself; heat then needs a way out only when it is on
  if (fl.rotors?.length && !h?.on) return null;
  if (!h?.on || !h.down) return { code: "E-FL-ENCLOSED", text: "Only warm walls move the air of a closed enclosure: turn on Heat in the flow and pick the way gravity pulls." };
  const holds = h.walls === "temp" || h.walls === "thermal" || (h.items ?? []).some(w => w.kind === "temp");
  if (!holds) return { code: "E-FL-ENCLOSED", text: "The heat has no way out of a closed enclosure: hold a wall at a temperature." };
  return null;
}

/** What the walls of the model do to the fluid's heat. */
/** `thermal` = each wall at the temperature thermal study `from` found for it (FR-FCPL-002: solved together). */
export type WallHeat = "none" | "temp" | "power" | "flux" | "thermal";
/** Heat in the flow of a study: temperatures in °C. */
export interface FlowHeatSetup {
  on: boolean;
  /** Temperature of the fluid that comes in. */
  inlet: number;
  /** All walls: insulated, held at `value` °C, giving `value` W in all, or `value` W/m². */
  walls: WallHeat; value: number;
  /** `walls` "thermal": the thermal study's id. */
  from?: string;
  /** Warm fluid rises: the way gravity pulls. */
  down?: AxisDir;
  /** Walls with a condition of their own on picked faces (FR-FBC-022); `walls` is then for the other walls. */
  items?: FlowWallItem[];
  /** Made by From thermal study… (FR-FHT-005): once the region closes, the thermal study `from` takes this flow's film on the faces the fluid touches (then dropped). */
  link?: boolean;
}
/** What a wall item does: held at a temperature, a heat in all, a heat per area, or insulated. */
export type WallItemKind = "temp" | "power" | "flux" | "none";
/** A thermal condition on some faces the fluid wets (FR-FBC-022): `value` in °C, W or W/m² by `kind`. */
export interface FlowWallItem { id: string; name: string; faces: string[]; kind: WallItemKind; value: number }
/** The next free wall item id and its number. */
export function nextWallItem(list: readonly FlowWallItem[]): { id: string; n: number } {
  const ids = new Set(list.map(o => o.id));
  let n = 1;
  while (ids.has(`w${n}`)) n++;
  return { id: `w${n}`, n };
}
export const DEFAULT_HEAT: FlowHeatSetup = { on: true, inlet: 20, walls: "temp", value: 60 };
export const WALL_HEAT_DEFAULT: Record<WallHeat, number> = { none: 0, temp: 60, power: 10, flux: 500, thermal: 0 };
/** Thermal properties of a fluid: its own, the library's by name, else air's for a gas (or anything lighter than 50 kg/m³) and water's. */
export function heatProps(f: FluidRef): { cp: number; k: number; beta: number } {
  const lib = FLUIDS.find(x => x.name === f.name), like = lib ?? (f.gas || f.rho < 50 ? FLUIDS[0] : FLUIDS[1]);
  return { cp: f.cp ?? like.cp!, k: f.k ?? like.k!, beta: f.beta ?? like.beta! };
}
/** A temperature as typed: "60", "60 °C", "140 F", "333 K" → °C; null = not a temperature. */
export function parseTemp(text: string): number | null {
  const m = /^\s*([-+]?\d+(?:[.,]\d+)?)\s*(°?\s*[cCсС]|°?\s*[fF]|[kKкК])?\s*$/.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", ".")), u = (m[2] ?? "c").replace(/[°\s]/g, "").toLowerCase();
  const c = u === "f" ? (v - 32) / 1.8 : u === "k" || u === "к" ? v - 273.15 : v;
  return c >= -273.15 && c < 5000 ? c : null;
}
/** Watts as typed: "10", "10 W", "1.5 kW" → W; with `area` "500 W/m²", "0.05 W/cm²" → W/m². */
export function parsePower(text: string, area = false): number | null {
  const m = /^\s*([-+]?\d+(?:[.,]\d+)?)\s*(.*?)\s*$/.exec(text);
  if (!m) return null;
  const v = Number(m[1].replace(",", ".")), u = m[2].toLowerCase().replace(/\s/g, "").replace("²", "2").replace("вт", "w").replace("к", "k").replace("м", "m").replace("с", "c");
  const units: Record<string, number> = area ? { "": 1, "w/m2": 1, "kw/m2": 1e3, "w/cm2": 1e4, "w/mm2": 1e6 } : { "": 1, w: 1, kw: 1e3, mw: 1e-3 };
  return u in units ? v * units[u] : null;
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
export type OpeningKind = "inflow" | "invel" | "pressure" | "outflow" | "outvel" | "fanin" | "fanout" | "vent";
export const OPENING_KINDS: readonly OpeningKind[] = ["inflow", "invel", "pressure", "outflow", "outvel", "fanin", "fanout", "vent"];
export const OPENING_LABEL: Record<OpeningKind, string> = {
  inflow: "Inlet flow rate", invel: "Inlet velocity", pressure: "Pressure opening", outflow: "Outlet flow rate", outvel: "Outlet velocity",
  fanin: "Fan blowing in", fanout: "Fan drawing out", vent: "Vent or grille",
};
export const kindOf = (o: Pick<FlowOpening, "type" | "out">): OpeningKind =>
  o.type === "pressure" ? "pressure" : o.type === "vent" ? "vent" : o.type === "fan" ? (o.out ? "fanout" : "fanin") : o.type === "flow" ? (o.out ? "outflow" : "inflow") : o.out ? "outvel" : "invel";
export function setKind(o: FlowOpening, k: OpeningKind) {
  o.type = k === "pressure" ? "pressure" : k === "vent" ? "vent" : k === "fanin" || k === "fanout" ? "fan" : k === "inflow" || k === "outflow" ? "flow" : "velocity";
  if (k === "outflow" || k === "outvel" || k === "fanout") o.out = true; else delete o.out;
  if (o.type !== "fan") { delete o.flow; delete o.flowText; delete o.fan; }
}
/** The fluid comes in here by the opening's own setting (a flow rate, a velocity, a fan blowing in). */
export const drivesIn = (o: Pick<FlowOpening, "type" | "out">) => !o.out && (o.type === "flow" || o.type === "velocity" || o.type === "fan");
/** An opening whose flow the solve finds: a pressure, a fan or a vent. */
export const pressureLike = (t: OpeningType) => t === "pressure" || t === "fan" || t === "vent";

/**
 * Loss coefficient of a thin perforated plate or grille on the speed through the whole opening, from the share of
 * it that is open (Idelchik's thin plate): K = (0.707·√(1 − f) + 1 − f)² / f².
 */
export const plateLoss = (free: number) => { const f = Math.max(0.02, Math.min(1, free)); return (0.707 * Math.sqrt(1 - f) + 1 - f) ** 2 / (f * f); };
/** A vent as typed: the open share in per cent ("50", "50 %") or the loss coefficient itself ("K 4", "K=2.5"). Null when it is neither. */
export function parseVent(text: string): number | null {
  const num = "((?:\\d+[.,]?\\d*|[.,]\\d+))";
  const k = new RegExp(`^\\s*[kKкК]\\s*=?\\s*${num}\\s*$`).exec(text);
  if (k) { const v = Number(k[1].replace(",", ".")); return Number.isFinite(v) && v >= 0 ? v : null; }
  const m = new RegExp(`^\\s*${num}\\s*%?\\s*$`).exec(text);
  if (!m) return null;
  const f = Number(m[1].replace(",", "."));
  return f > 0 && f <= 100 ? plateLoss(f / 100) : null;
}

/** Units a value may be typed in, each as its size in the SI unit; the first is the one shown. */
const PRESSURE_UNITS: [string, number][] = [["Pa", 1], ["kPa", 1e3], ["MPa", 1e6], ["bar", 1e5], ["mbar", 100], ["psi", 6894.757], ["mmH2O", 9.80665], ["inH2O", 249.0889]];
const UNITS: Record<OpeningType, [string, number][]> = {
  flow: [["L/min", 1e-3 / 60], ["l/min", 1e-3 / 60], ["L/s", 1e-3], ["l/s", 1e-3], ["m³/h", 1 / 3600], ["m3/h", 1 / 3600], ["m³/s", 1], ["m3/s", 1], ["mL/min", 1e-6 / 60], ["ml/min", 1e-6 / 60], ["CFM", 4.719474e-4], ["cfm", 4.719474e-4], ["GPM", 6.30902e-5], ["gpm", 6.30902e-5]],
  velocity: [["m/s", 1], ["mm/s", 1e-3], ["cm/s", 1e-2], ["km/h", 1 / 3.6], ["ft/s", 0.3048], ["mph", 0.44704]],
  pressure: [["Pa", 1], ["kPa", 1e3], ["MPa", 1e6], ["bar", 1e5], ["mbar", 100], ["psi", 6894.757], ["mmH2O", 9.80665], ["inH2O", 249.0889]],
  fan: PRESSURE_UNITS, vent: PRESSURE_UNITS,
};
export const unitOf = (t: OpeningType) => UNITS[t][0][0];

/** Reads a typed value ("2 L/min", "0,5", "1.2 bar") in SI units; null when it is not a number with a known unit. */
export function parseOpeningValue(text: string, type: OpeningType): number | null {
  if (type === "vent") return parseVent(text);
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
  if (type === "vent") return `K ${round(v, 3)}`;
  const [u, k] = UNITS[type][0];
  return `${round(v / k)} ${u}`;
}

/** What the panel's value field shows: the text as typed, else the value in the first unit. */
export const shownOpening = (o: FlowOpening) => o.text ?? (o.type === "vent" ? formatOpeningValue(o.value, "vent") : o.type !== "pressure" && !(o.value > 0) ? "" : formatOpeningValue(o.value, o.type));
/** A fan's P-Q curve for the solver ([m³/s, Pa] rows): the library model's when one is picked, else the straight line between the two typed numbers. */
export function openingCurve(o: FlowOpening): [number, number][] {
  const f = fanById(o.fan);
  return f ? fanCurve(f) : [[0, o.value], [o.flow ?? 0, 0]];
}
/** Puts a library fan on an opening (null = typed by hand again; the numbers stay). */
export function useFan(o: FlowOpening, id: string | null) {
  const f = id ? fanById(id) : undefined;
  if (!f) { delete o.fan; return; }
  o.fan = f.id;
  o.value = f.pressure; o.text = `${+f.pressure.toFixed(1)} Pa`;
  o.flow = f.flow / 3600; o.flowText = `${+f.flow.toFixed(1)} m³/h`;
}
/** A fan's free flow as the panel shows it. */
export const shownFanFlow = (o: FlowOpening) => o.flowText ?? (o.flow && o.flow > 0 ? formatOpeningValue(o.flow, "flow") : "");
/** The new vent: half of it open. */
export const DEFAULT_VENT = { value: plateLoss(0.5), text: "50 %" };

/** The line of an opening in the tree: "in, 2 L/min", "open to atmosphere (0 Pa)". Parts: English keys for `t()` and the value. */
export function openingSummary(o: FlowOpening): { key: string; value: string } {
  const value = o.text ?? formatOpeningValue(o.value, o.type);
  if (o.type === "pressure") return o.value === 0 ? { key: "open to atmosphere (0 Pa)", value: "" } : { key: "pressure {v}", value };
  if (o.type === "vent") return { key: o.text && !/^\s*[kKкК]/.test(o.text) ? "vent, {v} open" : "vent, {v}", value };
  if (o.type === "fan") return { key: o.out ? "fan out, {v}" : "fan in, {v}", value: fanById(o.fan)?.id ?? [value, shownFanFlow(o)].filter(Boolean).join(", ") };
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
  return list.some(drivesIn) ? "pressure" : "inflow";
}

export interface FlowProblemNote { code: "E-FL-OPENINGS" | "E-FL-BALANCE" | "E-FL-VALUE" | "E-FL-ENCLOSED"; /** English text for `t()`. */ text: string; params?: Record<string, string>; /** The opening it is about. */ id?: string }

/**
 * What stops a solve in the openings (FR-FBC-004): a way in and a way out, one pressure opening to set the level
 * (or flow rates that balance), a size on every inlet. Null when they are fine.
 */
export function openingsProblem(list: readonly FlowOpening[], areaOf: (o: FlowOpening) => number | null = () => null): FlowProblemNote | null {
  const fixedIn = list.filter(o => !pressureLike(o.type) && !o.out), fixedOut = list.filter(o => !pressureLike(o.type) && o.out), press = list.filter(o => pressureLike(o.type));
  for (const o of [...fixedIn, ...fixedOut]) if (!(o.value > 0)) return { code: "E-FL-VALUE", text: "Type the size of the flow at {name}.", params: { name: o.name }, id: o.id };
  for (const o of list) if (o.type === "fan" && !(o.value > 0 && o.flow && o.flow > 0)) return { code: "E-FL-VALUE", text: "Type the highest pressure and the free flow of the fan at {name}.", params: { name: o.name }, id: o.id };
  if (list.length < 2) return { code: "E-FL-OPENINGS", text: list.length ? "The flow needs a way in and a way out: add a second opening." : "The flow needs a way in and a way out: click the openings on the model." };
  if (!fixedIn.length && !fixedOut.length) {
    // pressure openings only: the flow runs from the higher pressure to the lower
    if (!press.some(o => o.type === "fan") && new Set(press.map(o => o.type === "vent" ? 0 : o.value)).size < 2) return { code: "E-FL-OPENINGS", text: "Nothing drives the flow: give one opening a flow rate, a velocity, a fan or a higher pressure." };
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

/** The wall item of each solver triangle (by its face's name), with the items' conditions (FR-FBC-022). */
export function wallItems(items: readonly FlowWallItem[], soup: { face: Int32Array; names: string[] }): { tri: Int32Array; conds: { kind: WallItemKind; value: number }[] } {
  const of = new Map<string, number>();
  items.forEach((w, i) => { for (const f of w.faces) if (!of.has(f)) of.set(f, i); });
  const tri = Int32Array.from(soup.face, f => f >= 0 ? of.get(soup.names[f]) ?? -1 : -1);
  return { tri, conds: items.map(w => ({ kind: w.kind, value: w.value })) };
}
