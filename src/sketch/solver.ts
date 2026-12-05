// 2D geometric constraint solver for sketches (FRS 8.6, decision D-2: our own
// TypeScript solver, so there is no licence question).
//
// Unknowns are point coordinates and circle radii. Each relation and driving
// dimension adds residual equations. Newton steps take the minimum-norm update
// (Jᵀ(JJᵀ + μI)⁻¹r), so an under-defined sketch moves as little as possible:
// that is what makes dragging feel natural. Degrees of freedom and which
// entities are fully defined come from the rank and null space of the Jacobian.
import type { SkDim, SkEnt, SkRel, SketchFeature, V2 } from "../model/types";
import { entBezier } from "./conic";

/** The sketch origin: a fixed point every sketch has. */
export const ORIGIN = "O";

type Term = { vars: number[]; f: (x: Float64Array) => number };

interface System {
  x: Float64Array;
  /** Variable index of each point's x (y is +1), circle radius; -1 for fixed values. */
  px: Map<string, number>;
  rad: Map<string, number>;
  terms: Term[];
  /** Which relation or dimension each term came from. */
  owner: string[];
  /** Entity → its variables. */
  entVars: Map<string, number[]>;
  fixedXY: Map<string, V2>;
  fixedR: Map<string, number>;
  /** Point pairs held together by a coincident relation ("a|b", both orders). */
  coin: Set<string>;
}

export type SolveStatus = "ok" | "conflict" | "failed";

export interface SolveResult {
  status: SolveStatus;
  /** Degrees of freedom left. */
  dof: number;
  /** Entities whose position is fully determined. */
  defined: Set<string>;
  /** Largest remaining residual. */
  residual: number;
  /** Relations/dimensions involved when the sketch is over-defined. */
  conflicting: string[];
  /**
   * Driving dimensions that solve but add nothing (their value already follows from the relations and the
   * dimensions before them): the sketch is over defined, as other CAD apps say, though it still solves.
   */
  over: string[];
}

/** Over defined: a conflict, or a driving dimension that adds nothing. */
export const isOver = (r: SolveResult) => r.status !== "ok" || r.over.length > 0;

export type Drag = { point: string; to: V2 } | { circle: string; to: V2 } | { points: { id: string; to: V2 }[] };

const TOL = 1e-9;

// ---------- building the system ----------

function fixedSet(sk: SketchFeature) {
  const fixed = new Set<string>([ORIGIN]);
  const ent = new Map(sk.ents.map(e => [e.id, e] as const));
  for (const r of sk.rels) if (r.t === "fix" || r.t === "pierce") for (const id of r.e) {
    const e = ent.get(id);
    if (!e) continue;
    if (e.t === "point") fixed.add(e.id);
    else if (e.t === "line") { fixed.add(e.a); fixed.add(e.b); }
    else if (e.t === "circle") { fixed.add(e.c); fixed.add(`${e.id}#r`); }
    else if (e.t === "arc") { fixed.add(e.c); fixed.add(e.a); fixed.add(e.b); }
    else if (e.t === "ellipse") { for (const q of [e.c, e.a, e.b, e.p0, e.p1]) if (q) fixed.add(q); }
    else if (e.t === "spline") for (const q of e.pts) fixed.add(q);
    else if (e.t === "text") fixed.add(e.p);
  }
  return fixed;
}

function build(sk: SketchFeature, extra: Term[] = []): System {
  const fixed = fixedSet(sk);
  const vals: number[] = [];
  const px = new Map<string, number>(), rad = new Map<string, number>();
  const fixedXY = new Map<string, V2>([[ORIGIN, [0, 0]]]), fixedR = new Map<string, number>();
  for (const e of sk.ents) {
    if (e.t === "point") {
      if (fixed.has(e.id)) { fixedXY.set(e.id, [e.x, e.y]); px.set(e.id, -1); }
      else { px.set(e.id, vals.length); vals.push(e.x, e.y); }
    } else if (e.t === "circle") {
      if (fixed.has(`${e.id}#r`)) { fixedR.set(e.id, e.r); rad.set(e.id, -1); }
      else { rad.set(e.id, vals.length); vals.push(e.r); }
    }
  }
  const sys: System = { x: Float64Array.from(vals), px, rad, terms: [], owner: [], entVars: new Map(), fixedXY, fixedR, coin: coinPairs(sk) };
  const ents = new Map(sk.ents.map(e => [e.id, e] as const));
  const pv = (id: string) => { const i = px.get(id); return i === undefined || i < 0 ? [] : [i, i + 1]; };
  for (const e of sk.ents) {
    sys.entVars.set(e.id,
      e.t === "point" ? pv(e.id)
      : e.t === "line" ? [...pv(e.a), ...pv(e.b)]
      : e.t === "circle" ? [...pv(e.c), ...((rad.get(e.id) ?? -1) >= 0 ? [rad.get(e.id)!] : [])]
      : e.t === "ellipse" ? [e.c, e.a, e.b, e.p0, e.p1].flatMap(q => (q ? pv(q) : []))
      : e.t === "spline" ? e.pts.flatMap(pv)
      : e.t === "text" ? pv(e.p)
      : [...pv(e.c), ...pv(e.a), ...pv(e.b)]);
  }
  const add = (owner: string, t: Term) => { sys.terms.push(t); sys.owner.push(owner); };
  // Arcs: both ends on the same circle.
  for (const e of sk.ents) if (e.t === "arc") {
    const C = P(sys, e.c), A = P(sys, e.a), B = P(sys, e.b);
    add(e.id, term([C, A, B], x => dist(C(x), A(x)) - dist(C(x), B(x))));
  }
  // Ellipses: the minor-axis point square to the major axis; arc ends on the ellipse.
  for (const e of sk.ents) if (e.t === "ellipse") {
    const C = P(sys, e.c), A = P(sys, e.a), B = P(sys, e.b);
    add(e.id, term([C, A, B], x => dot(sub(A(x), C(x)), sub(B(x), C(x))) / nrm(sub(A(x), C(x)))));
    for (const q of [e.p0, e.p1]) if (q) { const Q = P(sys, q); add(e.id, onEllipse(C, A, B, Q)); }
  }
  const relMap = new Map(sk.rels.map(r => [r.id, r] as const));
  for (const r of sk.rels) for (const t of relTerms(sys, ents, r, relMap)) add(r.id, t);
  for (const d of sk.dims) if (!d.driven) { const t = dimTerm(sys, ents, d); if (t) add(d.id, t); }
  for (const t of extra) add("drag", t);
  return sys;
}

type Pt = ((x: Float64Array) => V2) & { vars: number[] };
type Sc = ((x: Float64Array) => number) & { vars: number[] };

function P(sys: System, id: string): Pt {
  const i = sys.px.get(id);
  if (i === undefined || i < 0) {
    const v = sys.fixedXY.get(id) ?? [0, 0];
    const f = (() => v) as unknown as Pt; f.vars = []; return f;
  }
  const f = ((x: Float64Array) => [x[i], x[i + 1]] as V2) as Pt; f.vars = [i, i + 1]; return f;
}
function R(sys: System, ents: Map<string, SkEnt>, id: string): Sc {
  const e = ents.get(id)!;
  if (e.t === "arc") {
    const C = P(sys, e.c), A = P(sys, e.a);
    const f = ((x: Float64Array) => dist(C(x), A(x))) as Sc; f.vars = [...C.vars, ...A.vars]; return f;
  }
  const i = sys.rad.get(id);
  if (i === undefined || i < 0) { const v = sys.fixedR.get(id) ?? (e.t === "circle" ? e.r : 0); const f = (() => v) as unknown as Sc; f.vars = []; return f; }
  const f = ((x: Float64Array) => x[i]) as Sc; f.vars = [i]; return f;
}
/** Centre of a circle, arc or ellipse, or a point itself. */
function center(sys: System, ents: Map<string, SkEnt>, id: string): Pt {
  const e = ents.get(id);
  return e && (e.t === "circle" || e.t === "arc" || e.t === "ellipse") ? P(sys, e.c) : P(sys, id);
}
/** Roughly the distance of q from the ellipse (c, major end a, minor end b): zero on it. */
function onEllipse(C: Pt, A: Pt, B: Pt, Q: Pt): Term {
  return term([C, A, B, Q], x => {
    const c = C(x), a = A(x), q = Q(x);
    const r1 = nrm(sub(a, c)), u: V2 = [(a[0] - c[0]) / r1, (a[1] - c[1]) / r1];
    const r2 = Math.abs(cross(u, sub(B(x), c))) || 1e-12, d = sub(q, c);
    return (Math.hypot(dot(d, u) / r1, cross(u, d) / r2) - 1) * Math.sqrt(r1 * r2);
  });
}
function ends(sys: System, ents: Map<string, SkEnt>, id: string): [Pt, Pt] {
  const e = ents.get(id);
  if (!e || e.t !== "line") throw new Error(`Not a line: ${id}`);
  return [P(sys, e.a), P(sys, e.b)];
}
function term(parts: { vars: number[] }[], f: (x: Float64Array) => number): Term {
  return { vars: [...new Set(parts.flatMap(p => p.vars))], f };
}

const dist = (a: V2, b: V2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];
const cross = (a: V2, b: V2) => a[0] * b[1] - a[1] * b[0];
const dot = (a: V2, b: V2) => a[0] * b[0] + a[1] * b[1];
const nrm = (a: V2) => Math.hypot(a[0], a[1]) || 1e-12;
/** Signed distance from p to the line through a, b. */
const lineDist = (p: V2, a: V2, b: V2) => cross(sub(b, a), sub(p, a)) / nrm(sub(b, a));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function relTerms(sys: System, ents: Map<string, SkEnt>, r: SkRel, rels: Map<string, SkRel> = new Map()): Term[] {
  const E = (i: number) => ents.get(r.e[i]);
  const kind = (i: number) => (r.e[i] === ORIGIN ? "point" : E(i)?.t);
  switch (r.t) {
    case "coincident": {
      if (kind(0) === "point" && kind(1) === "point") {
        const A = P(sys, r.e[0]), B = P(sys, r.e[1]);
        return [term([A, B], x => A(x)[0] - B(x)[0]), term([A, B], x => A(x)[1] - B(x)[1])];
      }
      return relTerms(sys, ents, { ...r, t: "onCurve", e: kind(0) === "point" ? r.e : [r.e[1], r.e[0]] });
    }
    case "onCurve": {
      const p = P(sys, r.e[0]), k = kind(1);
      if (k === "line") { const [a, b] = ends(sys, ents, r.e[1]); return [term([p, a, b], x => lineDist(p(x), a(x), b(x)))]; }
      const el = ents.get(r.e[1]);
      if (el?.t === "ellipse") return [onEllipse(P(sys, el.c), P(sys, el.a), P(sys, el.b), p)];
      const c = center(sys, ents, r.e[1]), rr = R(sys, ents, r.e[1]);
      return [term([p, c, rr], x => dist(p(x), c(x)) - rr(x))];
    }
    case "intersection":
      return [...relTerms(sys, ents, { ...r, t: "onCurve", e: [r.e[0], r.e[1]] }), ...relTerms(sys, ents, { ...r, t: "onCurve", e: [r.e[0], r.e[2]] })];
    case "horizontal": case "vertical": {
      const k = r.t === "horizontal" ? 1 : 0;
      const [a, b] = r.e.length === 1 ? ends(sys, ents, r.e[0]) : [P(sys, r.e[0]), P(sys, r.e[1])];
      return [term([a, b], x => a(x)[k] - b(x)[k])];
    }
    case "parallel": case "perpendicular": case "collinear": {
      const [a, b] = ends(sys, ents, r.e[0]), [c, d] = ends(sys, ents, r.e[1]);
      const u = (x: Float64Array) => sub(b(x), a(x)), v = (x: Float64Array) => sub(d(x), c(x));
      if (r.t === "perpendicular") return [term([a, b, c, d], x => dot(u(x), v(x)) / (nrm(u(x)) * nrm(v(x))))];
      const par = term([a, b, c, d], x => cross(u(x), v(x)) / (nrm(u(x)) * nrm(v(x))));
      if (r.t === "parallel") return [par];
      return [par, term([a, b, c], x => lineDist(c(x), a(x), b(x)))];
    }
    case "equal": {
      const len = (i: number): Sc => {
        if (kind(i) === "line") { const [a, b] = ends(sys, ents, r.e[i]); const f = ((x: Float64Array) => dist(a(x), b(x))) as Sc; f.vars = [...a.vars, ...b.vars]; return f; }
        return R(sys, ents, r.e[i]);
      };
      const A = len(0), B = len(1);
      return [term([A, B], x => A(x) - B(x))];
    }
    case "curvature": return jointTerms(sys, ents, r, true);
    case "tangent": {
      if (kind(0) === "spline" || kind(1) === "spline") return jointTerms(sys, ents, r, false);
      const li = kind(0) === "line" ? 0 : kind(1) === "line" ? 1 : -1;
      // Curves that share an end (a sketch fillet's arc and its lines): tangent there means the radius to that
      // end is square to the line, or both centres and the end are in line. The distance form below is flat
      // at the solution in that case (its gradient vanishes), so the solver counted 1 spare DOF per tangency.
      const endIds = (i: number) => { const e = E(i); return e && (e.t === "line" || e.t === "arc") ? [e.a, e.b] : []; };
      const shared = endIds(0).find(q => endIds(1).includes(q));
      if (shared) {
        const S = P(sys, shared);
        if (li >= 0) {
          const [a, b] = ends(sys, ents, r.e[li]);
          const c = center(sys, ents, r.e[1 - li]);
          return [term([a, b, c, S], x => dot(sub(c(x), S(x)), sub(b(x), a(x))) / nrm(sub(b(x), a(x))))];
        }
        const c1 = center(sys, ents, r.e[0]), c2 = center(sys, ents, r.e[1]);
        return [term([c1, c2, S], x => cross(sub(c1(x), S(x)), sub(c2(x), S(x))) / (nrm(sub(c1(x), S(x))) + nrm(sub(c2(x), S(x)))))];
      }
      if (li >= 0) {
        const [a, b] = ends(sys, ents, r.e[li]);
        const c = center(sys, ents, r.e[1 - li]), rr = R(sys, ents, r.e[1 - li]);
        // The circle stays on the side of the line it is on now (an absolute value would let it jump across).
        const side = Math.sign(lineDist(c(sys.x), a(sys.x), b(sys.x))) || 1;
        return [term([a, b, c, rr], x => side * lineDist(c(x), a(x), b(x)) - rr(x))];
      }
      const c1 = center(sys, ents, r.e[0]), r1 = R(sys, ents, r.e[0]), c2 = center(sys, ents, r.e[1]), r2 = R(sys, ents, r.e[1]);
      return [term([c1, r1, c2, r2], x => dist(c1(x), c2(x)) - (r.inner ? Math.abs(r1(x) - r2(x)) : r1(x) + r2(x)))];
    }
    case "concentric": {
      const A = center(sys, ents, r.e[0]), B = center(sys, ents, r.e[1]);
      return [term([A, B], x => A(x)[0] - B(x)[0]), term([A, B], x => A(x)[1] - B(x)[1])];
    }
    case "midpoint": {
      const pi = kind(0) === "point" ? 0 : 1;
      const p = P(sys, r.e[pi]), [a, b] = ends(sys, ents, r.e[1 - pi]);
      return [term([p, a, b], x => p(x)[0] - (a(x)[0] + b(x)[0]) / 2), term([p, a, b], x => p(x)[1] - (a(x)[1] + b(x)[1]) / 2)];
    }
    case "symmetric": {
      // Two points (or the ends of two lines, matched) mirrored about a line.
      const [a, b] = ends(sys, ents, r.e[2]);
      const pairs: [Pt, Pt][] = kind(0) === "point" ? [[P(sys, r.e[0]), P(sys, r.e[1])]] : (() => {
        const [p1, p2] = ends(sys, ents, r.e[0]), [q1, q2] = ends(sys, ents, r.e[1]);
        // Ends matched by where they are now, not by the order the lines were drawn in: two lines drawn
        // the opposite way round (one up, one down) are still each other's mirror image.
        const x0 = sys.x, A = a(x0), B = b(x0);
        const mirror = (q: V2): V2 => { const u = sub(B, A), l = nrm(u), t = dot(sub(q, A), u) / (l * l), f: V2 = [A[0] + t * u[0], A[1] + t * u[1]]; return [2 * f[0] - q[0], 2 * f[1] - q[1]]; };
        const off = (p: Pt, q: Pt) => dist(mirror(p(x0)), q(x0));
        return off(p1, q1) + off(p2, q2) <= off(p1, q2) + off(p2, q1) ? [[p1, q1], [p2, q2]] as [Pt, Pt][] : [[p1, q2], [p2, q1]] as [Pt, Pt][];
      })();
      return pairs.flatMap(([p, q]) => [
        term([p, q, a, b], x => lineDist([(p(x)[0] + q(x)[0]) / 2, (p(x)[1] + q(x)[1]) / 2], a(x), b(x))),
        term([p, q, a, b], x => dot(sub(q(x), p(x)), sub(b(x), a(x))) / nrm(sub(b(x), a(x)))),
      ]);
    }
    case "offset": {
      // Signed offset of a curve from its source: line from line, or radius difference of concentric curves.
      const offOf = (src: string, dst: string): Sc | null => {
        const a = ents.get(src), b = ents.get(dst);
        if (!a || !b) return null;
        if (a.t === "line" && b.t === "line") {
          const [p, q] = ends(sys, ents, src), [c] = ends(sys, ents, dst);
          const f = ((x: Float64Array) => lineDist(c(x), p(x), q(x))) as Sc; f.vars = [...new Set([...p.vars, ...q.vars, ...c.vars])]; return f;
        }
        if ((a.t === "arc" || a.t === "circle") && (b.t === "arc" || b.t === "circle")) {
          const r0 = R(sys, ents, src), r1 = R(sys, ents, dst);
          const f = ((x: Float64Array) => r1(x) - r0(x)) as Sc; f.vars = [...new Set([...r0.vars, ...r1.vars])]; return f;
        }
        return null;
      };
      const out: Term[] = [];
      // Open chain ends: the offset end lies on the normal to the source through the source end.
      const s = ents.get(r.e[0]);
      for (let k = 2; k + 1 < r.e.length; k += 2) {
        const Ps = P(sys, r.e[k]), Pd = P(sys, r.e[k + 1]);
        if (s?.t === "line") { const [a, b] = ends(sys, ents, r.e[0]); out.push(term([Ps, Pd, a, b], x => dot(sub(Pd(x), Ps(x)), sub(b(x), a(x))) / nrm(sub(b(x), a(x))))); }
        else if (s?.t === "arc" || s?.t === "circle") { const c = P(sys, s.c); out.push(term([Ps, Pd, c], x => cross(sub(Ps(x), c(x)), sub(Pd(x), c(x))) / (nrm(sub(Ps(x), c(x))) + nrm(sub(Pd(x), c(x)))))); }
      }
      const lead = r.of ? rels.get(r.of) : undefined;
      if (lead) {
        const A = offOf(r.e[0], r.e[1]), B = offOf(lead.e[0], lead.e[1]);
        if (A && B) out.push(term([A, B], x => Math.abs(A(x)) - Math.abs(B(x))));
      }
      return out;
    }
    case "pattern": {
      const turn = r.ang !== undefined, m = r.move ?? [0, 0];
      const C = turn ? P(sys, r.e[r.e.length - 1]) : null;
      const co = Math.cos(r.ang ?? 0), si = Math.sin(r.ang ?? 0);
      const out: Term[] = [];
      for (let k = 0; k + 1 < r.e.length - (turn ? 1 : 0); k += 2) {
        const Q = P(sys, r.e[k]), S = P(sys, r.e[k + 1]);
        if (C) {
          const at = (x: Float64Array): V2 => { const c = C(x), s = S(x), dx = s[0] - c[0], dy = s[1] - c[1]; return [c[0] + dx * co - dy * si, c[1] + dx * si + dy * co]; };
          out.push(term([Q, S, C], x => Q(x)[0] - at(x)[0]), term([Q, S, C], x => Q(x)[1] - at(x)[1]));
        } else out.push(term([Q, S], x => Q(x)[0] - S(x)[0] - m[0]), term([Q, S], x => Q(x)[1] - S(x)[1] - m[1]));
      }
      return out;
    }
    case "fix": case "pierce": return [];
  }
}

function coinPairs(sk: SketchFeature): Set<string> {
  const out = new Set<string>();
  for (const r of sk.rels) if (r.t === "coincident" && r.e.length === 2) { out.add(`${r.e[0]}|${r.e[1]}`); out.add(`${r.e[1]}|${r.e[0]}`); }
  return out;
}

/** End point ids of a line, arc or open spline (others have none). */
function curveEnds(e: SkEnt | undefined): string[] {
  if (!e) return [];
  if (e.t === "line" || e.t === "arc") return [e.a, e.b];
  if (e.t === "spline" && !e.closed && e.pts.length >= 2) return [e.pts[0], e.pts[e.pts.length - 1]];
  return [];
}

/**
 * Where two curves meet (FR-SK-050 tangent with splines, FR-SK-051 equal curvature): an end of each that is
 * the same point or held to it by a coincident relation. Null when they do not share an end.
 */
export function curveJoint(sk: SketchFeature, a: string, b: string): [string, string] | null {
  const ents = new Map(sk.ents.map(e => [e.id, e] as const));
  return jointIn(ents, coinPairs(sk), a, b);
}
function jointIn(ents: Map<string, SkEnt>, coin: Set<string>, a: string, b: string): [string, string] | null {
  const ea = curveEnds(ents.get(a)), eb = curveEnds(ents.get(b));
  for (const p of ea) for (const q of eb) if (p === q || coin.has(`${p}|${q}`)) return [p, q];
  return null;
}

type EndGeo = ((x: Float64Array) => { t: V2; k: number }) & { vars: number[] };
/**
 * A curve leaving its end q: the outgoing tangent (any length) and the signed curvature seen along it
 * (positive = turning left). Splines use their end Bézier piece: B' = 3(B1 - B0), B'' = 6(B2 - 2B1 + B0).
 */
function endGeo(sys: System, ents: Map<string, SkEnt>, id: string, q: string): EndGeo | null {
  const e = ents.get(id);
  if (!e) return null;
  const mk = (vars: number[], f: (x: Float64Array) => { t: V2; k: number }) => { const g = f as EndGeo; g.vars = [...new Set(vars)]; return g; };
  if (e.t === "line") {
    const A = P(sys, e.a), B = P(sys, e.b), first = q === e.a;
    return mk([...A.vars, ...B.vars], x => ({ t: first ? sub(B(x), A(x)) : sub(A(x), B(x)), k: 0 }));
  }
  if (e.t === "arc") {
    const C = P(sys, e.c), A = P(sys, e.a), B = P(sys, e.b), first = q === e.a;
    return mk([...C.vars, ...A.vars, ...B.vars], x => {
      const v = sub(first ? A(x) : B(x), C(x)), r = nrm(v);
      // Counter-clockwise from a: the radius turned left; leaving b goes clockwise.
      return first ? { t: [-v[1], v[0]], k: 1 / r } : { t: [v[1], -v[0]], k: -1 / r };
    });
  }
  if (e.t === "spline") {
    const pts = e.pts.map(p => P(sys, p)), first = q === e.pts[0];
    return mk(pts.flatMap(p => p.vars), x => {
      const bz = entBezier(e, pid => pts[e.pts.indexOf(pid)](x));
      const [b0, b1, b2] = first ? [bz[0], bz[1], bz[2]] : [bz[bz.length - 1], bz[bz.length - 2], bz[bz.length - 3]];
      const d1 = sub(b1, b0), d2: V2 = [b2[0] - 2 * b1[0] + b0[0], b2[1] - 2 * b1[1] + b0[1]];
      const l = nrm(d1);
      return { t: [3 * d1[0], 3 * d1[1]], k: (2 / 3) * cross(d1, d2) / (l * l * l) };
    });
  }
  return null;
}

/**
 * Tangent (with a spline) and equal curvature at the shared end of two curves: the curves leave the joint in
 * opposite directions, and for curvature their signed curvatures along those directions cancel (G2).
 * The curvature residual is scaled by the curves' size now, so it reads in millimetres like the others.
 */
function jointTerms(sys: System, ents: Map<string, SkEnt>, r: SkRel, curvature: boolean): Term[] {
  const j = jointIn(ents, sys.coin, r.e[0], r.e[1]);
  if (!j) return [];
  const g0 = endGeo(sys, ents, r.e[0], j[0]), g1 = endGeo(sys, ents, r.e[1], j[1]);
  if (!g0 || !g1) return [];
  const out: Term[] = [term([g0, g1], x => { const a = g0(x).t, b = g1(x).t; return cross(a, b) / (nrm(a) * nrm(b)); })];
  if (curvature) {
    const L = Math.max(1e-6, (nrm(g0(sys.x).t) + nrm(g1(sys.x).t)) / 2);
    out.push(term([g0, g1], x => (g0(x).k + g1(x).k) * L));
  }
  return out;
}

/** Current value of a dimension (for driven ones, and to start new ones). */
export function measureDim(sk: SketchFeature, d: Pick<SkDim, "t" | "e" | "flip" | "dia" | "off" | "cond">): number {
  const sys = build({ ...sk, rels: [], dims: [] });
  const ents = new Map(sk.ents.map(e => [e.id, e] as const));
  const f = dimFn(sys, ents, d);
  return f ? f(sys.x) : NaN;
}

function dimFn(sys: System, ents: Map<string, SkEnt>, d: Pick<SkDim, "t" | "e" | "flip" | "dia" | "off" | "cond">): Sc | null {
  const kind = (i: number) => (d.e[i] === ORIGIN ? "point" : ents.get(d.e[i])?.t);
  const mk = (parts: { vars: number[] }[], f: (x: Float64Array) => number) => { const g = f as Sc; g.vars = [...new Set(parts.flatMap(p => p.vars))]; return g; };
  switch (d.t) {
    case "radius": case "diameter": { const r = R(sys, ents, d.e[0]); const k = d.t === "diameter" ? 2 : 1; return mk([r], x => k * r(x)); }
    case "angle": {
      const [a, b] = ends(sys, ents, d.e[0]), [c, e] = ends(sys, ents, d.e[1]);
      const s1 = d.flip?.[0] ? -1 : 1, s2 = d.flip?.[1] ? -1 : 1;
      return mk([a, b, c, e], x => {
        const u = sub(b(x), a(x)), v = sub(e(x), c(x));
        return Math.abs(Math.atan2(cross([u[0] * s1, u[1] * s1], [v[0] * s2, v[1] * s2]), dot([u[0] * s1, u[1] * s1], [v[0] * s2, v[1] * s2])));
      });
    }
    case "arclen": {
      const e = ents.get(d.e[0]);
      if (e?.t !== "arc") return null;
      const C = P(sys, e.c), A = P(sys, e.a), B = P(sys, e.b);
      return mk([C, A, B], x => {
        const c = C(x), u = sub(A(x), c), v = sub(B(x), c);
        let s = Math.atan2(cross(u, v), dot(u, v));
        if (s <= 1e-12) s += 2 * Math.PI;
        return nrm(u) * s;
      });
    }
    case "distance": case "hdistance": case "vdistance": {
      const base = distFn(sys, ents, d, kind, mk);
      if (!base || !d.cond?.some(c => c === "min" || c === "max")) return base;
      // Arc conditions: each circle/arc measured from its near side takes its radius off, from its far side adds it.
      const adj: { s: number; r: Sc }[] = [];
      d.cond.forEach((c, i) => { const k = kind(i); if ((c === "min" || c === "max") && (k === "circle" || k === "arc")) adj.push({ s: c === "min" ? -1 : 1, r: R(sys, ents, d.e[i]) }); });
      return mk([base, ...adj.map(a => a.r)], x => adj.reduce((v, a) => v + a.s * a.r(x), base(x)));
    }
  }
  return null;
}

function distFn(sys: System, ents: Map<string, SkEnt>, d: Pick<SkDim, "t" | "e" | "flip" | "dia" | "off" | "cond">, kind: (i: number) => string | undefined, mk: (parts: { vars: number[] }[], f: (x: Float64Array) => number) => Sc, signed = false): Sc | null {
  const abs = signed ? (v: number) => v : Math.abs;
  switch (d.t) {
    case "distance": case "hdistance": case "vdistance": {
      let A: Pt, B: Pt;
      if (d.e.length === 1 && kind(0) === "line") [A, B] = ends(sys, ents, d.e[0]);
      else if (d.t === "distance" && kind(0) === "line" && kind(1) === "line") {
        // Between parallel lines: from the second line's start to the first line.
        const [a, b] = ends(sys, ents, d.e[0]), [c] = ends(sys, ents, d.e[1]);
        const k = d.dia ? 2 : 1;
        return mk([a, b, c], x => k * abs(lineDist(c(x), a(x), b(x))));
      } else if (d.t === "distance" && (kind(0) === "line" || kind(1) === "line")) {
        const li = kind(0) === "line" ? 0 : 1;
        const [a, b] = ends(sys, ents, d.e[li]), p = center(sys, ents, d.e[1 - li]);
        const k = d.dia ? 2 : 1;
        return mk([a, b, p], x => k * abs(lineDist(p(x), a(x), b(x))));
      } else if (d.off) {
        const r0 = R(sys, ents, d.e[0]), r1 = R(sys, ents, d.e[1]);
        return mk([r0, r1], x => abs(r1(x) - r0(x)));
      } else { A = center(sys, ents, d.e[0]); B = center(sys, ents, d.e[1]); }
      if (d.t === "hdistance") return mk([A, B], x => abs(B(x)[0] - A(x)[0]));
      if (d.t === "vdistance") return mk([A, B], x => abs(B(x)[1] - A(x)[1]));
      return mk([A, B], x => dist(A(x), B(x)));
    }
  }
  return null;
}

/**
 * The equation of a driving dimension. Distances and angles are measured unsigned, but the equation keeps the
 * side the geometry is on when the system is built: a point 30 right of the origin set to 2 stays right of it,
 * a triangle's apex stays on its side of the base, as in other CAD apps (no jump to the mirror solution).
 */
function dimTerm(sys: System, ents: Map<string, SkEnt>, d: SkDim): Term | null {
  const f = dimFn(sys, ents, d);
  if (!f) return null;
  const v = d.val.v;
  const x0 = sys.x;
  if (d.t === "angle") {
    const [a, b] = ends(sys, ents, d.e[0]), [c, e] = ends(sys, ents, d.e[1]);
    const s1 = d.flip?.[0] ? -1 : 1, s2 = d.flip?.[1] ? -1 : 1;
    const signedAngle = (x: Float64Array) => {
      const u = sub(b(x), a(x)), w = sub(e(x), c(x));
      return Math.atan2(s1 * s2 * cross(u, w), s1 * s2 * dot(u, w));
    };
    const side = Math.sign(signedAngle(x0)) || 1;
    return { vars: f.vars, f: x => wrap(signedAngle(x) - side * v) };
  }
  if (d.t === "distance" || d.t === "hdistance" || d.t === "vdistance") {
    const kind = (i: number) => (d.e[i] === ORIGIN ? "point" : ents.get(d.e[i])?.t);
    const mk = (parts: { vars: number[] }[], g: (x: Float64Array) => number) => { const h = g as Sc; h.vars = [...new Set(parts.flatMap(p => p.vars))]; return h; };
    const g = distFn(sys, ents, d, kind, mk, true);
    if (g) {
      const side = Math.sign(g(x0)) || 1;
      const adj: { s: number; r: Sc }[] = [];
      d.cond?.forEach((c, i) => { const k = kind(i); if ((c === "min" || c === "max") && (k === "circle" || k === "arc")) adj.push({ s: c === "min" ? -1 : 1, r: R(sys, ents, d.e[i]) }); });
      return { vars: f.vars, f: x => g(x) - side * adj.reduce((t, a) => t - a.s * a.r(x), v) };
    }
  }
  return { vars: f.vars, f: x => f(x) - v };
}

// ---------- numerics ----------

function residuals(sys: System, x: Float64Array) {
  const r = new Float64Array(sys.terms.length);
  for (let k = 0; k < r.length; k++) r[k] = sys.terms[k].f(x);
  return r;
}

/** Sparse Jacobian by central differences over each term's own variables. */
function jacobian(sys: System, x: Float64Array): { rows: { idx: number[]; val: number[] }[] } {
  const rows = sys.terms.map(t => {
    const val = t.vars.map(i => {
      const h = 1e-7 * Math.max(1, Math.abs(x[i]));
      const o = x[i];
      x[i] = o + h; const fp = t.f(x);
      x[i] = o - h; const fm = t.f(x);
      x[i] = o;
      return (fp - fm) / (2 * h);
    });
    return { idx: t.vars, val };
  });
  return { rows };
}

/** Solves (A + μI) y = b for symmetric A in place (Gaussian elimination with partial pivoting). */
function solveSym(A: Float64Array[], b: Float64Array): Float64Array {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-300) continue;
    if (p !== c) { [A[p], A[c]] = [A[c], A[p]]; [b[p], b[c]] = [b[c], b[p]]; }
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const y = new Float64Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * y[k];
    y[r] = Math.abs(A[r][r]) < 1e-300 ? 0 : s / A[r][r];
  }
  return y;
}

const maxAbs = (r: Float64Array) => r.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

/** Damped minimum-norm Newton. Returns the final residual. */
function newton(sys: System, scale: number, iters = 80): number {
  const x = sys.x;
  const m = sys.terms.length;
  if (!m) return 0;
  let r = residuals(sys, x);
  let err = maxAbs(r);
  let mu = 1e-9;
  const tol = TOL * scale;
  for (let it = 0; it < iters && err > tol; it++) {
    const { rows } = jacobian(sys, x);
    // A = J Jᵀ (m×m), computed from the sparse rows.
    const A: Float64Array[] = Array.from({ length: m }, () => new Float64Array(m));
    for (let i = 0; i < m; i++) {
      const ri = rows[i];
      for (let j = i; j < m; j++) {
        const rj = rows[j];
        let s = 0;
        for (let a = 0; a < ri.idx.length; a++) {
          const k = rj.idx.indexOf(ri.idx[a]);
          if (k >= 0) s += ri.val[a] * rj.val[k];
        }
        A[i][j] = s; A[j][i] = s;
      }
    }
    let accepted = false;
    for (let tries = 0; tries < 12 && !accepted; tries++) {
      const M = A.map((row, i) => { const c = Float64Array.from(row); c[i] += mu * (1 + row[i]); return c; });
      const y = solveSym(M, Float64Array.from(r));
      const step = new Float64Array(x.length);
      rows.forEach((row, i) => row.idx.forEach((v, a) => { step[v] += row.val[a] * y[i]; }));
      const old = Float64Array.from(x);
      for (let k = 0; k < x.length; k++) x[k] -= step[k];
      const r2 = residuals(sys, x);
      const e2 = maxAbs(r2);
      if (Number.isFinite(e2) && e2 < err * (1 - 1e-4) + tol * 0.1) { r = r2; err = e2; mu = Math.max(mu / 10, 1e-15); accepted = true; }
      else { x.set(old); mu *= 10; }
    }
    if (!accepted) break;
  }
  return err;
}

/** Rank and the variables pinned by the constraints (not free in any direction of the null space). */
function analyse(sys: System): { rank: number; pinned: boolean[] } {
  const { rank, pinned } = nullSpace(sys);
  return { rank, pinned };
}

/**
 * Driving dimensions whose Jacobian row lies in the span of the rows before it (relations come first, then
 * dimensions in the order they were added), so the newest of a redundant set is the one named.
 */
function redundantDims(sys: System, dims: Set<string>): string[] {
  if (!dims.size) return [];
  const n = sys.x.length;
  const { rows } = jacobian(sys, sys.x);
  const basis: Float64Array[] = [];
  const out: string[] = [];
  rows.forEach((r, i) => {
    const v = new Float64Array(n);
    r.idx.forEach((k, a) => { v[k] += r.val[a]; });
    const n0 = Math.hypot(...v);
    if (n0 < 1e-12) return;
    for (const b of basis) { let d = 0; for (let k = 0; k < n; k++) d += v[k] * b[k]; if (d) for (let k = 0; k < n; k++) v[k] -= d * b[k]; }
    const n1 = Math.hypot(...v);
    if (n1 < 1e-5 * n0) { if (dims.has(sys.owner[i]) && !out.includes(sys.owner[i])) out.push(sys.owner[i]); return; }
    for (let k = 0; k < n; k++) v[k] /= n1;
    basis.push(v);
  });
  return out;
}

/** Row-reduces the Jacobian: rank, pinned variables and a basis of the null space (the free motions). */
function nullSpace(sys: System): { rank: number; pinned: boolean[]; basis: Float64Array[] } {
  const n = sys.x.length;
  const { rows } = jacobian(sys, sys.x);
  const M = rows.map(r => { const a = new Float64Array(n); r.idx.forEach((v, k) => { a[v] = r.val[k]; }); return a; });
  // Row-reduce to echelon form with column pivots.
  const pivCols: number[] = [];
  let row = 0;
  const scale = M.reduce((s, r) => Math.max(s, maxAbs(r)), 0) || 1;
  for (let c = 0; c < n && row < M.length; c++) {
    let p = row;
    for (let r = row + 1; r < M.length; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    // Derivatives are central differences (noise about 1e-9 at 100 mm), so the threshold sits well above that.
    if (Math.abs(M[p][c]) < 1e-6 * scale) continue;
    [M[p], M[row]] = [M[row], M[p]];
    const piv = M[row][c];
    for (let k = c; k < n; k++) M[row][k] /= piv;
    for (let r = 0; r < M.length; r++) {
      if (r === row) continue;
      const f = M[r][c];
      if (f) for (let k = c; k < n; k++) M[r][k] -= f * M[row][k];
    }
    pivCols.push(c);
    row++;
  }
  const rank = pivCols.length;
  const free = [];
  const isPiv = new Array(n).fill(false);
  for (const c of pivCols) isPiv[c] = true;
  for (let c = 0; c < n; c++) if (!isPiv[c]) free.push(c);
  // Null space basis: for each free column f, x_f = 1 and x_pivot = -M[row][f].
  const pinned = new Array(n).fill(true);
  const basis: Float64Array[] = [];
  for (const f of free) {
    pinned[f] = false;
    const v = new Float64Array(n);
    v[f] = 1;
    pivCols.forEach((c, r) => { if (Math.abs(M[r][f]) > 1e-7) { pinned[c] = false; v[c] = -M[r][f]; } });
    basis.push(v);
  }
  return { rank, pinned, basis };
}

/**
 * Under-defined analysis (FR-SLV-010): for each point, the unit directions in which it can still
 * move (none when it is fully defined, one along a curve, two when it is free in the plane).
 */
export function freeDirections(sk: SketchFeature, points: string[]): Map<string, V2[]> {
  const sys = build(sk);
  const { basis } = nullSpace(sys);
  const out = new Map<string, V2[]>();
  for (const id of points) {
    const i = sys.px.get(id);
    if (i === undefined || i < 0) { out.set(id, []); continue; }
    // Gram–Schmidt on the point's share of each free motion.
    const dirs: V2[] = [];
    for (const v of basis) {
      let d: V2 = [v[i], v[i + 1]];
      for (const u of dirs) { const k = d[0] * u[0] + d[1] * u[1]; d = [d[0] - k * u[0], d[1] - k * u[1]]; }
      const l = Math.hypot(d[0], d[1]);
      if (l > 1e-6 && dirs.length < 2) dirs.push([d[0] / l, d[1] / l]);
    }
    out.set(id, dirs);
  }
  return out;
}

function writeBack(sk: SketchFeature, sys: System) {
  for (const e of sk.ents) {
    if (e.t === "point") { const i = sys.px.get(e.id)!; if (i >= 0) { e.x = sys.x[i]; e.y = sys.x[i + 1]; } }
    else if (e.t === "circle") { const i = sys.rad.get(e.id)!; if (i >= 0) e.r = sys.x[i]; }
  }
}

function sizeOf(sk: SketchFeature) {
  let s = 1;
  for (const e of sk.ents) if (e.t === "point") s = Math.max(s, Math.abs(e.x), Math.abs(e.y));
  for (const d of sk.dims) if (d.t !== "angle") s = Math.max(s, Math.abs(d.val.v));
  return s;
}

// ---------- shape keeping ----------

/** Variables at most this many: above it the shape stage is skipped (dense normal equations). */
const SHAPE_VARS = 900;
/** Weight of "stay where you are" against "keep the shape" (only picks where a free shape scales about). */
const STAY_W = 1e-4;
/** Weight of "keep the scale" (log of each group's factor). */
const SCALE_W = 0.005;

/** Groups of variables tied by equations or by being points of one entity. */
function components(sys: System, n: number): Int32Array {
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  const join = (vs: number[]) => { for (let k = 1; k < vs.length; k++) { const a = find(vs[0]), b = find(vs[k]); if (a !== b) up[a] = b; } };
  for (const t of sys.terms) join(t.vars);
  for (const vs of sys.entVars.values()) join(vs);
  for (let i = 0; i < n; i++) up[i] = find(i);
  return up;
}

/** For each variable, how many variables its drawn group holds (points joined by entities only, not relations). */
function drawnGroups(sys: System, n: number): Int32Array {
  const up = Int32Array.from({ length: n }, (_, i) => i);
  const find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
  for (const vs of sys.entVars.values()) for (let k = 1; k < vs.length; k++) { const a = find(vs[0]), b = find(vs[k]); if (a !== b) up[a] = b; }
  // A point's two coordinates are one item even when no entity holds it.
  for (const i of sys.px.values()) if (i >= 0 && i + 1 < n) { const a = find(i), b = find(i + 1); if (a !== b) up[a] = b; }
  const size = new Int32Array(n), out = new Int32Array(n);
  for (let i = 0; i < n; i++) size[find(i)]++;
  for (let i = 0; i < n; i++) out[i] = size[find(i)];
  return out;
}

/** Point-to-point vectors each entity is drawn by (the shape the soft equations keep). */
function entityPairs(sk: SketchFeature): { ent: string; a: string; b: string }[] {
  const out: { ent: string; a: string; b: string }[] = [];
  for (const e of sk.ents) {
    if (e.t === "line") out.push({ ent: e.id, a: e.a, b: e.b });
    else if (e.t === "arc") out.push({ ent: e.id, a: e.c, b: e.a }, { ent: e.id, a: e.c, b: e.b });
    else if (e.t === "ellipse") { out.push({ ent: e.id, a: e.c, b: e.a }, { ent: e.id, a: e.c, b: e.b }); for (const q of [e.p0, e.p1]) if (q) out.push({ ent: e.id, a: e.c, b: q }); }
    else if (e.t === "spline") for (let i = 1; i < e.pts.length; i++) out.push({ ent: e.id, a: e.pts[i - 1], b: e.pts[i] });
  }
  return out;
}

/** Signs that a step turned the sketch over: a line reversed, an arc's sweep jumped, a radius through zero. */
function turnedOver(sk: SketchFeature, sys: System, xa: Float64Array, xb: Float64Array, scale: number): boolean {
  const at = (x: Float64Array, id: string): V2 => { const i = sys.px.get(id); return i === undefined || i < 0 ? (sys.fixedXY.get(id) ?? [0, 0]) : [x[i], x[i + 1]]; };
  const tiny = 1e-6 * scale;
  for (const e of sk.ents) {
    if (e.t === "line") {
      const u = sub(at(xa, e.b), at(xa, e.a)), v = sub(at(xb, e.b), at(xb, e.a));
      if (nrm(u) > tiny && nrm(v) > tiny && dot(u, v) < 0) return true;
    } else if (e.t === "arc") {
      const sw = (x: Float64Array) => { const c = at(x, e.c), u = sub(at(x, e.a), c), v = sub(at(x, e.b), c); let a = Math.atan2(cross(u, v), dot(u, v)); if (a <= 0) a += 2 * Math.PI; return a; };
      if (Math.abs(sw(xa) - sw(xb)) > Math.PI / 2) return true;
    } else if (e.t === "circle") {
      const i = sys.rad.get(e.id);
      if (i !== undefined && i >= 0 && xb[i] <= 0) return true;
    }
  }
  return false;
}

/**
 * Minimises the soft terms' squares subject to the hard terms being zero: Gauss–Newton steps from the KKT
 * system [JsᵀJs Jhᵀ; Jh -εI] [dx; λ] = [-Jsᵀrs; -rh] with a backtracking line search on soft cost + ρ|rh|.
 */
function constrained(hard: Term[], soft: Term[], x: Float64Array, tol: number, iters = 60): boolean {
  const n = x.length, m = hard.length, K = n + m;
  const vals = (ts: Term[]) => { const r = new Float64Array(ts.length); for (let k = 0; k < ts.length; k++) r[k] = ts[k].f(x); return r; };
  const rho = 100;
  const merit = (rs: Float64Array, rh: Float64Array) => 0.5 * rs.reduce((q, v) => q + v * v, 0) + rho * rh.reduce((q, v) => q + Math.abs(v), 0);
  let rs = vals(soft), rh = vals(hard), f = merit(rs, rh);
  if (!Number.isFinite(f)) return false;
  for (let it = 0; it < iters; it++) {
    const M: Float64Array[] = Array.from({ length: K }, () => new Float64Array(K));
    const rhs = new Float64Array(K);
    jacobian({ terms: soft } as System, x).rows.forEach((row, k) => {
      const { idx, val } = row;
      for (let a = 0; a < idx.length; a++) {
        rhs[idx[a]] -= val[a] * rs[k];
        for (let b = 0; b < idx.length; b++) M[idx[a]][idx[b]] += val[a] * val[b];
      }
    });
    for (let i = 0; i < n; i++) M[i][i] += 1e-12 * (1 + M[i][i]);
    jacobian({ terms: hard } as System, x).rows.forEach((row, k) => {
      row.idx.forEach((v, a) => { M[n + k][v] += row.val[a]; M[v][n + k] += row.val[a]; });
      M[n + k][n + k] = -1e-12;
      rhs[n + k] = -rh[k];
    });
    const sol = solveSym(M, rhs);
    const old = Float64Array.from(x);
    let accepted = false, stepMax = 0;
    for (let t = 1; t > 1e-3; t /= 2) {
      for (let i = 0; i < n; i++) x[i] = old[i] + t * sol[i];
      const rs2 = vals(soft), rh2 = vals(hard), f2 = merit(rs2, rh2);
      if (Number.isFinite(f2) && f2 <= f + 1e-12 * (1 + Math.abs(f))) {
        for (let i = 0; i < n; i++) stepMax = Math.max(stepMax, Math.abs(t * sol[i]));
        rs = rs2; rh = rh2; f = f2; accepted = true;
        break;
      }
    }
    if (!accepted) { x.set(old); break; }
    if (stepMax < 1e-12 * (1 + tol) && maxAbs(rh) <= tol) break;
  }
  return Number.isFinite(f);
}

/**
 * Shape stage (FR-SLV-005): when a dimension changed or a relation was added, the sketch goes to where the
 * equations hold while every entity that is not fully defined keeps its shape as far as it can: each line,
 * arc and spline span stays a copy of itself scaled by one factor per connected group (so a lone dimension
 * scales the whole profile in proportion, and lines keep their direction), and points barely move otherwise.
 * The change is followed in steps when one go would turn something over (a line through its own ends, an arc
 * to its other side). Returns the start point for the exact solve, or null to solve as before.
 */
function keepShape(sk: SketchFeature, sys: System, scale: number): Float64Array | null {
  const n = sys.x.length;
  if (!n || n > SHAPE_VARS) return null;
  const x0 = Float64Array.from(sys.x);
  const r0 = residuals(sys, x0);
  const tol = 1e-5 * scale;
  if (maxAbs(r0) <= tol) return null;
  const comp = components(sys, n);
  const active = new Set<number>();
  sys.terms.forEach((t, k) => { if (Math.abs(r0[k]) > tol) for (const v of t.vars) active.add(comp[v]); });
  if (!active.size) return null;
  const { pinned } = nullSpace(sys);
  // The sketch's only dimension (nothing fixed, no model edge): the whole sketch scales about the origin, items
  // with no relation to the dimensioned one too, as other CAD apps do with the first dimension of a sketch.
  const whole = sk.dims.filter(d => !d.driven).length === 1 && !sk.rels.some(r => r.t === "fix" || r.t === "pierce");
  if (whole) { for (let i = 0; i < n; i++) comp[i] = 0; active.clear(); active.add(0); }
  // One scale factor per active group, after the variables.
  const sIdx = new Map<number, number>();
  for (const c of active) sIdx.set(c, n + sIdx.size);
  const N = n + sIdx.size;
  const soft: Term[] = [];
  const P0 = (id: string): V2 => { const i = sys.px.get(id); return i === undefined || i < 0 ? (sys.fixedXY.get(id) ?? [0, 0]) : [x0[i], x0[i + 1]]; };
  const w = 1 / scale;
  for (const { ent, a, b } of entityPairs(sk)) {
    const vs = sys.entVars.get(ent) ?? [];
    if (!vs.length || vs.every(v => pinned[v]) || !active.has(comp[vs[0]])) continue;
    const s = sIdx.get(comp[vs[0]])!;
    const A = P(sys, a), B = P(sys, b), u0 = sub(P0(b), P0(a));
    if (nrm(u0) < 1e-9 * scale) continue;
    const vars = [...new Set([...A.vars, ...B.vars, s])];
    for (const k of [0, 1]) soft.push({ vars, f: x => w * ((B(x)[k] - A(x)[k]) / x[s] - u0[k]) });
  }
  for (const e of sk.ents) if (e.t === "circle") {
    const i = sys.rad.get(e.id);
    if (i === undefined || i < 0 || pinned[i] || !active.has(comp[i])) continue;
    const s = sIdx.get(comp[i])!;
    const r = x0[i];
    soft.push({ vars: [i, s], f: x => w * (x[i] / x[s] - r) });
  }
  // Points of a bigger drawn group stay more firmly: a new coincident between a free point and a corner of a
  // rectangle moves the point, not the rectangle (weight by the group's size, at most 10× the smallest).
  const grp = drawnGroups(sys, n);
  let least = Infinity;
  for (let i = 0; i < n; i++) if (active.has(comp[i]) && !pinned[i]) least = Math.min(least, grp[i]);
  if (whole) {
    // Every point a scaled copy of itself about the origin (radii already are).
    const s = sIdx.get(0)!;
    for (const i of sys.px.values()) if (i >= 0) for (const j of [i, i + 1]) if (!pinned[j]) { const o = x0[j]; soft.push({ vars: [j, s], f: x => w * (x[j] / x[s] - o) }); }
  } else for (let i = 0; i < n; i++) if (active.has(comp[i]) && !pinned[i]) {
    const o = x0[i], k = STAY_W * w * Math.min(grp[i] / least, 10) ** 2;
    soft.push({ vars: [i], f: x => k * (x[i] - o) });
  }
  // Each factor stays near 1 unless the equations need it otherwise (log, so it can never reach 0: a whole
  // sketch shrunk to a point keeps every direction and would cost nothing).
  for (const s of sIdx.values()) soft.push({ vars: [s], f: x => SCALE_W * (x[s] > 0 ? Math.log(x[s]) : -1e3) });
  const run = (steps: number): Float64Array | null => {
    const x = new Float64Array(N);
    x.set(x0);
    for (const s of sIdx.values()) x[s] = 1;
    let prev = Float64Array.from(x0);
    for (let k = 1; k <= steps; k++) {
      const left = 1 - k / steps;
      const hard: Term[] = sys.terms.map((t, j) => ({ vars: t.vars, f: (y: Float64Array) => t.f(y) - left * r0[j] }));
      if (!constrained(hard, soft, x, tol * 1e-3)) return null;
      const now = x.slice(0, n);
      if (turnedOver(sk, sys, prev, now, scale)) return null;
      prev = now;
    }
    return prev;
  };
  return run(1) ?? run(8) ?? run(32);
}

/**
 * Solves the sketch in place: moves points and radii so every relation and
 * driving dimension holds, with the least movement. With a drag, the dragged
 * point follows the cursor as far as the constraints allow.
 */
export function solve(sk: SketchFeature, drag?: Drag): SolveResult {
  const scale = sizeOf(sk);
  const ents = new Map(sk.ents.map(e => [e.id, e] as const));
  if (drag) {
    const probe = build(sk);
    let extra: Term[] = [];
    const pointTerms = (id: string, to: V2) => { const p = P(probe, id); return p.vars.length ? [term([p], x => p(x)[0] - to[0]), term([p], x => p(x)[1] - to[1])] : []; };
    if ("point" in drag) extra = pointTerms(drag.point, drag.to);
    else if ("points" in drag) extra = drag.points.flatMap(q => pointTerms(q.id, q.to));
    else {
      const c = center(probe, ents, drag.circle), r = R(probe, ents, drag.circle);
      if (r.vars.length) extra = [term([c, r], x => dist(c(x), drag.to) - r(x))];
    }
    if (extra.length) {
      const sys = build(sk, extra);
      const err = newton(sys, scale, 30);
      if (err <= TOL * scale * 1e3) {
        // Tidy up without the drag terms, so the constraints hold exactly.
        writeBack(sk, sys);
        return solve(sk);
      }
      // The drag cannot be followed exactly (a dragged line or profile with a point held by the origin, a fix or a
      // dimension): go as near as the relations and dimensions allow instead of not moving at all, as in other CAD
      // apps (a line held at one end turns and stretches towards the cursor).
      const near = build(sk);
      if (near.x.length <= SHAPE_VARS * 2 && constrained(near.terms, extra, near.x, TOL * scale)) {
        const e2 = maxAbs(residuals(near, near.x));
        if (e2 <= TOL * scale * 1e3) { writeBack(sk, near); return solve(sk); }
      }
    }
  }
  const sys = build(sk);
  const x0 = Float64Array.from(sys.x);
  const start = keepShape(sk, sys, scale);
  if (start) sys.x.set(start);
  let err = newton(sys, scale);
  if (start && (err > TOL * scale * 1e3 || turnedOver(sk, sys, start, sys.x, scale))) {
    // The shape stage led nowhere: solve from where the sketch was, as before.
    sys.x.set(x0);
    err = newton(sys, scale);
  }
  const ok = err <= TOL * scale * 1e3;
  if (ok) {
    writeBack(sk, sys);
    // Reference dimensions keep the value the geometry has now, so the property panel, equations and
    // drawings never show the value from when they were placed.
    for (const d of sk.dims) if (d.driven) { const v = measureDim(sk, d); if (Number.isFinite(v) && v !== d.val.v) d.val = { ...d.val, v }; }
  }
  const { rank, pinned } = analyse(sys);
  const over = ok ? redundantDims(sys, new Set(sk.dims.filter(d => !d.driven).map(d => d.id))) : [];
  const defined = new Set<string>();
  for (const [id, vars] of sys.entVars) if (vars.every(v => pinned[v])) defined.add(id);
  return {
    status: ok ? "ok" : "conflict",
    dof: sys.x.length - rank,
    defined,
    residual: err,
    over,
    conflicting: ok ? [] : [...new Set(sys.terms.map((t, i) => (Math.abs(t.f(sys.x)) > TOL * scale * 1e3 ? sys.owner[i] : "")).filter(Boolean))],
  };
}

/**
 * Sketch assistant (FR-SLV-009): for an over-defined sketch, sets of relations and driving dimensions
 * whose removal makes it solvable again, smallest first. The conflicting items are tried first, then
 * the rest; pairs only when no single item does it. Bounded by `budgetMs`.
 */
export function repairs(sk: SketchFeature, max = 5, budgetMs = 1500): string[][] {
  const t0 = Date.now();
  const first = solve(structuredClone(sk));
  if (first.status === "ok") return [];
  const all = [...sk.rels.map(r => r.id), ...sk.dims.filter(d => !d.driven).map(d => d.id)];
  const bad = new Set(first.conflicting);
  const pool = [...all.filter(i => bad.has(i)), ...all.filter(i => !bad.has(i))];
  const fixes = (ids: string[]) => {
    const c: SketchFeature = structuredClone(sk);
    c.rels = c.rels.filter(r => !ids.includes(r.id));
    c.dims = c.dims.filter(d => !ids.includes(d.id));
    return solve(c).status === "ok";
  };
  const out: string[][] = [];
  const late = () => out.length >= max || Date.now() - t0 > budgetMs;
  for (const id of pool) { if (late()) break; if (fixes([id])) out.push([id]); }
  if (!out.length) {
    const few = pool.slice(0, 14);
    for (let i = 0; i < few.length && !late(); i++) for (let j = i + 1; j < few.length && !late(); j++) if (fixes([few[i], few[j]])) out.push([few[i], few[j]]);
  }
  return out;
}

/** Whether adding this relation/dimension keeps the sketch solvable, and whether it adds information. */
export function tryAdd(sk: SketchFeature, item: { rel?: SkRel; dim?: SkDim }): { ok: boolean; redundant: boolean; sketch: SketchFeature; result: SolveResult } {
  const before = analyseOnly(sk);
  const next: SketchFeature = structuredClone(sk);
  if (item.rel) next.rels.push(item.rel);
  if (item.dim) next.dims.push(item.dim);
  if (item.rel) holdOthers(next, item.rel);
  const result = solve(next);
  if (result.status !== "ok") return { ok: false, redundant: false, sketch: sk, result };
  return { ok: true, redundant: result.dof === before.dof && !item.dim?.driven, sketch: next, result };
}

/**
 * A new relation between points and curves moves the points, as in other CAD apps: a free point given a
 * Midpoint on a line goes to the middle instead of the line (and what hangs on it) shifting towards it.
 * Solves once with every other point held; when that works, those positions are the start of the real
 * solve, which then has nothing left to move. Otherwise the usual least-movement solve decides.
 */
function holdOthers(sk: SketchFeature, rel: SkRel) {
  const ent = new Map(sk.ents.map(e => [e.id, e] as const));
  const movers = rel.e.filter(id => id !== ORIGIN && ent.get(id)?.t === "point");
  if (!movers.length || movers.length === rel.e.length) return;
  const held = sk.ents.filter(e => e.t === "point" && !movers.includes(e.id)).map(e => e.id);
  const trial: SketchFeature = structuredClone(sk);
  trial.rels.push({ id: "__hold", t: "fix", e: held });
  if (solve(trial).status !== "ok") return;
  const moved = new Map(trial.ents.map(e => [e.id, e] as const));
  for (const e of sk.ents) {
    const m = moved.get(e.id);
    if (e.t === "point" && m?.t === "point") { e.x = m.x; e.y = m.y; }
  }
}

function analyseOnly(sk: SketchFeature) {
  const copy: SketchFeature = structuredClone(sk);
  return solve(copy);
}
