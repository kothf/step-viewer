// Where a reference plane lies from up to three references (FR-REF-002), as in other CAD apps: each reference is a
// plane, a straight line, a cylinder, a circle or a point with one condition (Coincident, Parallel, Perpendicular,
// Tangent, At angle, Offset, Mid plane). Pure sums shared by the assembly's planes and a part's plane feature.
import type { IconName } from "./icons";
import type { V3 } from "./model/types";

export type RefGeo =
  | { k: "plane"; p: V3; n: V3; x?: V3 }
  /** `r` > 0: a cylinder of that radius about the line; `c`: a circle of radius r about it, centred on `p`. */
  | { k: "axis"; p: V3; d: V3; r: number; c?: boolean }
  | { k: "point"; p: V3 };

export const PLANE_HOWS = ["coincident", "parallel", "perpendicular", "tangent", "angle", "offset", "mid"] as const;
export type PlaneHow = (typeof PLANE_HOWS)[number];
/** The conditions in words and pictures, the same in the part's and the assembly's Plane panel. */
export const HOW_LABEL: Record<PlaneHow, string> = { coincident: "Coincident", parallel: "Parallel", perpendicular: "Perpendicular", tangent: "Tangent", angle: "At angle", offset: "Offset distance", mid: "Midway" };
export const HOW_ICON: Record<PlaneHow, IconName> = { coincident: "mCoincident", parallel: "mParallel", perpendicular: "mPerpendicular", tangent: "mTangent", angle: "mAngle", offset: "mDistance", mid: "mSymmetric" };
/** One reference with its condition: `v` = distance (mm) or angle (rad), `flip` = the other side. */
export interface PlaneCond { g: RefGeo; how: PlaneHow; v?: number; flip?: boolean }
export interface PlanePlace { o: V3; x: V3; y: V3; n: V3 }

/** Why there is no plane: too few references, or ones that cannot all hold. */
export class PlaneError extends Error {
  constructor(readonly code: "E-PLN-MORE" | "E-PLN-MISS" | "E-PLN-TANGENT" | "E-PLN-ANGLE" | "E-PLN-MID" | "E-PLN-GONE", message: string) { super(message); }
}

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: V3): V3 => mul(a, 1 / (len(a) || 1));
const turn = (v: V3, u: V3, a: number): V3 => add(add(mul(v, Math.cos(a)), mul(cross(u, v), Math.sin(a))), mul(u, dot(u, v) * (1 - Math.cos(a))));

/** What a reference is for the panel: which conditions it offers, the likely one first. */
export type RefShape = "plane" | "line" | "cylinder" | "circle" | "point";
export const shapeOf = (g: RefGeo): RefShape => (g.k === "axis" ? (g.c ? "circle" : g.r > 0 ? "cylinder" : "line") : g.k);
export function howsOf(g: RefGeo): PlaneHow[] {
  switch (shapeOf(g)) {
    case "plane": return ["parallel", "perpendicular", "coincident", "angle", "offset", "mid"];
    case "line": return ["coincident", "perpendicular", "parallel"];
    case "cylinder": return ["tangent", "coincident", "perpendicular"];
    case "circle": return ["coincident", "perpendicular"];
    default: return ["coincident"];
  }
}

/** The conditions a set of references starts with: what they most likely mean together. */
export function guessHows(gs: RefGeo[]): PlaneHow[] {
  const shapes = gs.map(shapeOf), n = (s: RefShape) => shapes.filter(x => x === s).length;
  const planes = n("plane");
  if (gs.length === 1) return [shapes[0] === "plane" ? "offset" : shapes[0] === "cylinder" ? "tangent" : "coincident"];
  if (planes >= 2 && gs.length === 2) return ["mid", "mid"];
  let turned = false;
  return gs.map((g, i) => {
    const s = shapes[i];
    if (s === "plane") {
      // A line or a cylinder beside a plane it runs along: the plane turns about it (At angle); a point: Parallel through it.
      const other = gs.find((h, j) => j !== i && h.k === "axis" && !h.c);
      if (other && other.k === "axis" && g.k === "plane" && !turned) {
        turned = true;
        return Math.abs(dot(unit(other.d), unit(g.n))) > 1e-6 ? "perpendicular" : other.r > 0 ? "parallel" : "angle";
      }
      return planes === 1 ? "parallel" : "perpendicular";
    }
    // A line with a point off it and nothing else: square to the line at the point is as likely, but through both is what the picks say.
    return s === "cylinder" ? "tangent" : "coincident";
  });
}

/** The frame on a plane through `p` with normal `n`: its origin is the model origin's foot, X the reference's own or the nearest model axis. */
export function frameOn(p: V3, n: V3, x?: V3): PlanePlace {
  n = unit(n);
  const on = (v: V3) => sub(v, mul(n, dot(v, n)));
  let u = x ? on(x) : on([1, 0, 0]);
  if (len(u) < 1e-6) u = on([0, 1, 0]);
  if (len(u) < 0.1 && !x) u = on([0, 1, 0]);
  u = unit(u);
  return { o: mul(n, dot(p, n)), x: u, y: cross(n, u), n };
}

const MORE = () => new PlaneError("E-PLN-MORE", "These references leave the plane free: add another one.");
const MISS = () => new PlaneError("E-PLN-MISS", "No plane meets all these references: change a condition or remove one.");

/** The plane that meets every condition. */
export function placePlane(conds: PlaneCond[]): PlanePlace {
  if (!conds.length) throw new PlaneError("E-PLN-MORE", "Pick a plane, a face, an edge or a point.");
  const cs = conds.map(c => ({ ...c, g: c.g.k === "plane" ? { ...c.g, n: unit(c.g.n) } : c.g.k === "axis" ? { ...c.g, d: unit(c.g.d) } : c.g }));
  const size = Math.max(1, ...cs.flatMap(c => cs.map(q => len(sub(c.g.p, q.g.p)))), ...cs.map(c => (c.g.k === "axis" ? c.g.r : 0)));
  const tol = 1e-6 * size;

  const mids = cs.filter(c => c.how === "mid");
  if (mids.length) {
    if (cs.length !== 2 || mids.length !== 2 || cs.some(c => c.g.k !== "plane")) throw new PlaneError("E-PLN-MID", "Midway takes two flat references.");
    const a = cs[0].g as RefGeo & { k: "plane" }, b = cs[1].g as RefGeo & { k: "plane" };
    const w = cross(a.n, b.n), s = len(w);
    if (s < 1e-9) return frameOn(mul(add(a.p, add(a.p, mul(a.n, dot(sub(b.p, a.p), a.n)))), 0.5), a.n, a.x);
    // Bisector through the line where they meet; the first is the one between the faces, Reverse gives the other.
    const da = dot(a.p, a.n), db = dot(b.p, b.n);
    const p = mul(add(mul(cross(b.n, w), da), mul(cross(w, a.n), db)), 1 / (s * s));
    const flip = !!(cs[0].flip || cs[1].flip);
    return frameOn(p, flip ? add(a.n, b.n) : sub(a.n, b.n), w);
  }

  // The normal: fixed by a reference, or square to directions the plane holds.
  let N: V3 | null = null, X: V3 | undefined;
  const along: V3[] = [];                          // directions lying in the plane
  const through: V3[] = [];                        // points on it
  const offs: { n: V3; p: V3; d: number }[] = [];  // offset planes
  const tans: (PlaneCond & { g: RefGeo & { k: "axis" } })[] = [];
  let ang: { n: V3; a: number; flip: boolean } | null = null;
  const fix = (n: V3, x?: V3) => { if (N && len(cross(N, n)) > 1e-6) throw MISS(); if (!N) { N = n; X = x; } };
  for (const c of cs) {
    const g = c.g;
    if (g.k === "point") { through.push(g.p); continue; }
    if (g.k === "axis") {
      if (g.c && c.how !== "perpendicular") { fix(g.d); through.push(g.p); }
      else if (c.how === "perpendicular") { fix(g.d); if (g.c) through.push(g.p); }
      else if (c.how === "tangent" && g.r > 0) { along.push(g.d); tans.push(c as typeof tans[number]); }
      else if (c.how === "parallel") along.push(g.d);
      else { along.push(g.d); through.push(g.p); }
      continue;
    }
    if (c.how === "coincident") { fix(g.n, g.x); through.push(g.p); }
    else if (c.how === "parallel") fix(g.n, g.x);
    else if (c.how === "offset") { fix(g.n, g.x); offs.push({ n: g.n, p: g.p, d: (c.flip ? -1 : 1) * (c.v ?? 0) }); }
    else if (c.how === "perpendicular") along.push(g.n);
    else if (c.how === "angle") { if (ang) throw MISS(); ang = { n: g.n, a: c.v ?? 0, flip: !!c.flip }; }
    else throw MISS();
  }

  if (!N) {
    // Points spread directions too: from the first to every other one (a line's point to a point beside it).
    const dirs = [...along];
    for (let i = 1; i < through.length; i++) { const v = sub(through[i], through[0]); if (len(v) > tol) dirs.push(unit(v)); }
    const u = dirs[0];
    let w: V3 | null = null;
    for (const v of dirs.slice(1)) { const c = cross(u, v); if (len(c) > 1e-6 && (!w || len(c) > len(w))) w = c; }
    if (w) N = unit(w);
    else if (u && ang) {
      // Turned about the direction it holds: the angle is measured between the two planes.
      const flat = sub(ang.n, mul(u, dot(ang.n, u))), m = len(flat), k = Math.cos(ang.a);
      if (m < 1e-9 || Math.abs(k) > m + 1e-9) throw new PlaneError("E-PLN-ANGLE", "The plane cannot stand at this angle here: change the angle or the edge.");
      N = turn(unit(flat), u, (ang.flip ? -1 : 1) * (m > 1 - 1e-12 ? ang.a : Math.acos(Math.max(-1, Math.min(1, k / m)))));
      X = u;
      ang = null;
    } else if (u && tans.length && through.length) {
      // Tangent to a cylinder from a point outside it, or at a point on it.
      const c = tans[0], q = sub(through[0], c.g.p), e = sub(q, mul(u, dot(q, u))), d = len(e), r = c.g.r;
      if (d < r - tol) throw new PlaneError("E-PLN-TANGENT", "The point is inside the cylinder: no tangent plane goes through it.");
      N = turn(unit(e), u, (c.flip ? -1 : 1) * Math.acos(Math.min(1, r / d)));
      X = u;
      // The turned normal points at the tangent line, on the +r side of the axis.
      c.flip = false;
    } else throw MORE();
  }
  const n: V3 = unit(N as V3);
  for (const v of along) if (Math.abs(dot(n, v)) > 1e-6) throw MISS();
  if (ang && Math.abs(Math.abs(dot(n, ang.n)) - Math.abs(Math.cos(ang.a))) > 1e-6) throw MISS();

  // Where along the normal.
  const at: number[] = [];
  for (const p of through) at.push(dot(p, n));
  for (const o of offs) at.push(dot(add(o.p, mul(o.n, o.d)), n));
  for (const c of tans) {
    const m = dot(c.g.p, n), r = c.g.r;
    // With the place already known the cylinder must touch it on either side; else it sets it, Reverse on the far side.
    if (at.length) { if (Math.min(Math.abs(at[0] - m - r), Math.abs(at[0] - m + r)) > tol) throw MISS(); } else at.push(m + (c.flip ? -r : r));
  }
  if (!at.length) throw MORE();
  if (at.some(v => Math.abs(v - at[0]) > tol)) throw MISS();
  return frameOn(mul(n, at[0]), n, X);
}
