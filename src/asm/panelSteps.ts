// Building blocks of the Toolbox parts made as lists of solids (panelParts.ts, tubes.ts): values that carry the expression
// they come from, and the solids `fastenerPart` turns into features and `fastenerShape` into its side view. Pure.

/** A value with the expression that gives it from the part's variables. */
export interface E { v: number; e: string }
export const n = (v: number): E => ({ v, e: `${v}` });
export const mul = (a: E, f: number): E => ({ v: a.v * f, e: `(${a.e}) * ${f}` });
export const add = (a: E, b: E): E => ({ v: a.v + b.v, e: `${a.e} + ${b.e}` });
export const sub = (a: E, b: E): E => ({ v: a.v - b.v, e: `${a.e} - (${b.e})` });
export const neg = (a: E): E => ({ v: -a.v, e: `-(${a.e})` });

/** One solid, from `z` up by `l`: a circle Ø c, a hexagon h across flats, a rectangle r (X, Y), or round pins Ø d on fixed places. */
export interface Step {
  name: string; neg?: boolean; z: E; l: E;
  c?: E; h?: E; r?: [E, E]; pins?: { at: [number, number][]; d: number | E };
  /** Turned about the axis: the profile (radius, height) from the axis round to it again, and the rounding of each corner. */
  rev?: [E, E][]; radii?: (E | null)[];
  /** A flange along X: overall length, width across the middle circle, radius of the two ends. */
  oval?: [E, E, E];
  /** A profile in the XZ plane (x, z), `l` wide, its middle on Y = 0. */
  side?: [E, E][];
  /** A closed outline of corners, on the step's own plane. */
  poly?: [E, E][];
  /** Sketched as seen from the front (X, Z): `z` and `l` then run towards the viewer (-Y) from the axis. */
  front?: true;
  /** The colour its faces get. */
  tone?: Tone;
  /** A round hole Ø `c` along Y at height `z`, through everything. */
  cross?: true;
  /** Not in this size (its features are suppressed, so all sizes of a kind have the same ones). */
  off?: boolean;
  /** Centre, when not on the axis. */
  at?: [E, E];
  /** Rounding of a circle's upper rim; bevel of a rectangle's upright edges. */
  round?: E; bevel?: E;
  /** Cosmetic thread from the free end of a circle: the lower one below the panel, the upper one above it. */
  thread?: { size: string; p: number };
}
export type Tone = "glass" | "base" | "metal" | "neon" | "green" | "lamp" | "dark";
/** One size: `d` its nominal size, `D` its round panel hole, `x` the part's own named variables; its other names, where the
 * sizes come from, `est` when they are the usual ones and not from that part's drawing, `half` when only the holes are the maker's, `loose` when
 * the drawing leaves out where the pins or leads stand. */
export interface PRow { d: number; D?: number; x: Record<string, number>; also?: string; src?: string; est?: true; half?: true; loose?: true }
/** The variable `name` of a part. */
export const k = (x: Record<string, number>, name: string): E => ({ v: x[name], e: name });
/** Down from z = 0 by `l`. */
export const down = (l: E) => ({ z: neg(l), l });
/** Diameter of a step's pins. */
export const pinDia = (d: number | E): E => (typeof d === "number" ? n(d) : d);
/** A profile with its corners rounded (arcs as points), for pictures. */
export function roundedProfile(pts: [number, number][], radii: number[] = []): [number, number][] {
  return pts.flatMap((p, i) => {
    const r = radii[i] ?? 0, a = pts[i - 1], b = pts[i + 1];
    if (!r || !a || !b) return [p];
    const u = [a[0] - p[0], a[1] - p[1]], w = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0], u[1]), lw = Math.hypot(w[0], w[1]);
    const half = Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / lu / lw))) / 2, t = Math.min(r / Math.tan(half), lu, lw);
    const s = [p[0] + (u[0] / lu) * t, p[1] + (u[1] / lu) * t], e = [p[0] + (w[0] / lw) * t, p[1] + (w[1] / lw) * t], q = t * Math.tan(half);
    const m = [u[0] / lu + w[0] / lw, u[1] / lu + w[1] / lw], lm = Math.hypot(m[0], m[1]), c = [p[0] + (m[0] / lm) * Math.hypot(t, q), p[1] + (m[1] / lm) * Math.hypot(t, q)];
    const a0 = Math.atan2(s[1] - c[1], s[0] - c[0]);
    let da = Math.atan2(e[1] - c[1], e[0] - c[0]) - a0;
    da -= 2 * Math.PI * Math.round(da / (2 * Math.PI));
    return Array.from({ length: 7 }, (_, j) => [c[0] + q * Math.cos(a0 + (da * j) / 6), c[1] + q * Math.sin(a0 + (da * j) / 6)] as [number, number]);
  });
}
