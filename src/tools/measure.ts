import * as THREE from "three";
import { ExtendedTriangle, MeshBVH, type HitPointInfo } from "three-mesh-bvh";
import type { Part, Viewer } from "../viewer/Viewer";
import type { EdgeInfo, FaceInfo, V3 } from "../topology";
import type { Snap } from "./Snapper";
import { fmtAngle, fmtArea, fmtLen, fmtVec, fmtVol } from "./units";
import { dirToLocal } from "./csys";
import { t } from "../i18n";

export interface Entity {
  kind: "point" | "edge" | "face";
  point: THREE.Vector3;
  part: Part;
  edge?: EdgeInfo;
  face?: FaceInfo;
  normal?: THREE.Vector3;
  /** A point found by a quadrant snap: named so, not "Vertex". */
  quadrant?: boolean;
}

export type MeasureType =
  | "distance" | "minDistance" | "angle3" | "angle" | "radius" | "diameter"
  | "centerDistance" | "arcLength" | "point" | "bbox" | "smart" | "note";

export interface Measurement {
  id: string;
  type: MeasureType;
  /** Primary value: mm for lengths, radians for angles. */
  value: number;
  color: string;
  visible: boolean;
  /** World-space geometry of the annotation. */
  points: V3[];
  segments: [number, number][];
  labelAt: V3;
  data: Record<string, number | number[] | string>;
  /** What it was measured on, by persistent names, so it re-measures after a part rebuild (modelling only). */
  src?: MeasureSource;
  /** Its geometry is gone after a rebuild: the value is from before the change. */
  stale?: boolean;
}

/** One pick of an associative measurement: a face or edge by name (point: where on it), or a fixed point. */
export interface PickRef { kind: Entity["kind"]; ref?: { edge?: { faces: [string, string]; hint?: V3 }; face?: { name: string; hint: V3 } }; at?: "center" | "mid" | "start" | "end" | "near"; point: V3; normal?: V3 }
/** `mode` = the arc/circle condition for every round pick; `modes` = one per pick (Custom). */
export interface MeasureSource { type: MeasureType | "smart"; mode?: CircleMode; modes?: [CircleMode, CircleMode]; picks: PickRef[] }

export const TOOL_INFO: Record<MeasureType, { title: string; picks: number; hint: string }> = {
  distance: { title: "Point to point", picks: 2, hint: "Pick two points (vertices, midpoints, centres…)" },
  minDistance: { title: "Shortest distance", picks: 2, hint: "Pick two entities: point, edge or face" },
  angle3: { title: "3-point angle", picks: 3, hint: "Pick start point, vertex, end point" },
  angle: { title: "Angle", picks: 2, hint: "Pick two edges or faces" },
  radius: { title: "Radius", picks: 1, hint: "Pick a circular edge or cylindrical face" },
  diameter: { title: "Diameter", picks: 1, hint: "Pick a circular edge or cylindrical face" },
  centerDistance: { title: "Centre to centre / pitch", picks: 2, hint: "Pick two holes, arcs or cylinders" },
  arcLength: { title: "Edge / arc length", picks: 1, hint: "Pick an edge" },
  point: { title: "Point & normal", picks: 1, hint: "Pick a point on the model" },
  bbox: { title: "Bounding box", picks: 0, hint: "" },
  note: { title: "Note", picks: 1, hint: "Click a point on the model, then type the note" },
  smart: { title: "Smart measure", picks: 2, hint: "Click a point, edge or face, then a second one to measure between them" },
};

const v3 = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];
const V = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
let seq = 0;
const newId = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

export function entityFromSnap(s: Snap): Entity {
  if (s.kind === "vertex" || s.kind === "quadrant" || s.kind === "intersection") return { kind: "point", point: s.point, part: s.part, edge: s.edge, ...(s.kind === "quadrant" ? { quadrant: true } : {}) };
  if (s.kind === "onCap") return { kind: "point", point: s.point, part: s.part, normal: s.normal };
  if (s.kind === "onFace" || s.kind === "faceCenter") return { kind: "face", point: s.point, part: s.part, face: s.face, normal: s.normal };
  return { kind: "edge", point: s.point, part: s.part, edge: s.edge };
}

/**
 * Puts a stored English phrase (entity descriptions, relations, notes; they are saved
 * with the measurement) into the current language: "Circle R5.000 mm → Planar face".
 */
export function tx(s: string): string {
  if (s.includes(" → ")) return s.split(" → ").map(tx).join(" → ");
  const exact = t(s);
  if (exact !== s) return exact;
  let m = /^Section (.+)$/.exec(s);
  if (m) { const w = tx(m[1][0].toUpperCase() + m[1].slice(1)); return t("Section {what}", { what: w[0].toLowerCase() + w.slice(1) }); }
  m = /^(Circle|Arc|Cylinder|Sphere|circle|arc) (R.+)$/.exec(s);
  if (m) return `${t(m[1])} ${m[2]}`;
  m = /^Skewed (.+)$/.exec(s);
  if (m) return t("Skewed {a}", { a: m[1] });
  return s;
}

export function describeEntity(e: Entity) {
  if (e.kind === "point") return e.normal ? "Section point" : e.quadrant ? "Quadrant point" : "Vertex";
  if (e.kind === "edge") {
    const ed = e.edge!;
    const what = ed.type === "line" ? "Line edge" : ed.type === "circle" ? `Circle R${fmtLen(ed.radius!)}` : ed.type === "arc" ? `Arc R${fmtLen(ed.radius!)}` : "Curve edge";
    return ed.id < 0 ? `Section ${what.toLowerCase()}` : what;
  }
  const f = e.face!;
  return f.type === "plane" ? "Planar face" : f.type === "cylinder" ? `Cylinder R${fmtLen(f.radius!)}` : f.type === "sphere" ? `Sphere R${fmtLen(f.radius!)}` : "Freeform face";
}

// ---------- geometry helpers ----------

function edgeSegments(v: Viewer, e: Entity): [THREE.Vector3, THREE.Vector3][] {
  const pts = e.edge!.pts, out: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 3; i < pts.length; i += 3) {
    out.push([v.toWorld(e.part, [pts[i - 3], pts[i - 2], pts[i - 1]]), v.toWorld(e.part, [pts[i], pts[i + 1], pts[i + 2]])]);
  }
  return out;
}

const faceBvhCache = new WeakMap<Part, Map<number, MeshBVH>>();
function faceBvh(part: Part, f: FaceInfo) {
  let m = faceBvhCache.get(part);
  if (!m) faceBvhCache.set(part, (m = new Map()));
  let b = m.get(f.id);
  if (!b) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", part.mesh.geometry.getAttribute("position"));
    g.setIndex(new THREE.BufferAttribute(part.data.index.slice(f.triStart * 3, (f.triStart + f.triCount) * 3), 1));
    b = new MeshBVH(g);
    // closestPointToGeometry only uses the other face's BVH when it is attached to its geometry;
    // without it every leaf is tested against every triangle (big faces froze the app).
    (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = b;
    m.set(f.id, b);
  }
  return b;
}

/** Closest points between segments p1-q1 and p2-q2 (Ericson, Real-Time Collision Detection 5.1.9). */
function segSeg(p1: THREE.Vector3, q1: THREE.Vector3, p2: THREE.Vector3, q2: THREE.Vector3, c1: THREE.Vector3, c2: THREE.Vector3) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r);
  let s = 0, t = 0;
  if (a <= 1e-18 && e <= 1e-18) { s = t = 0; }
  else if (a <= 1e-18) { t = THREE.MathUtils.clamp(f / e, 0, 1); }
  else {
    const c = d1.dot(r);
    if (e <= 1e-18) { s = THREE.MathUtils.clamp(-c / a, 0, 1); }
    else {
      const b = d1.dot(d2), den = a * e - b * b;
      s = den > 1e-18 ? THREE.MathUtils.clamp((b * f - c * e) / den, 0, 1) : 0;
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = THREE.MathUtils.clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = THREE.MathUtils.clamp((b - c) / a, 0, 1); }
    }
  }
  c1.copy(p1).addScaledVector(d1, s);
  c2.copy(p2).addScaledVector(d2, t);
  return c1.distanceTo(c2);
}

interface Closest { d: number; a: THREE.Vector3; b: THREE.Vector3; note?: string; planeGap?: number }

function closestPointEntity(v: Viewer, p: THREE.Vector3, e: Entity): Closest {
  if (e.kind === "point") return { d: p.distanceTo(e.point), a: p.clone(), b: e.point.clone() };
  if (e.kind === "edge") {
    let best: Closest = { d: Infinity, a: p.clone(), b: p.clone() };
    const line = new THREE.Line3(), c = new THREE.Vector3();
    for (const [s0, s1] of edgeSegments(v, e)) {
      line.set(s0, s1).closestPointToPoint(p, true, c);
      const d = c.distanceTo(p);
      if (d < best.d) best = { d, a: p.clone(), b: c.clone() };
    }
    return best;
  }
  const hit = faceBvh(e.part, e.face!).closestPointToPoint(v.toPart(e.part, p));
  return { d: hit!.distance, a: p.clone(), b: v.toWorld(e.part, hit!.point) };
}

function boxGap(a: THREE.Box3, b: THREE.Box3) {
  const dx = Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x);
  const dy = Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y);
  const dz = Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z);
  return Math.hypot(dx, dy, dz);
}

function swap(c: Closest): Closest { return { ...c, a: c.b, b: c.a }; }

export function shortestDistance(v: Viewer, A: Entity, B: Entity): Closest {
  if (A.kind === "point") return closestPointEntity(v, A.point, B);
  if (B.kind === "point") return swap(closestPointEntity(v, B.point, A));

  if (A.kind === "face" && B.kind === "face") {
    const fa = A.face!, fb = B.face!;
    const MA = v.placing(A.part).clone();
    const bvhA = faceBvh(A.part, fa), bvhB = faceBvh(B.part, fb);
    const m = MA.clone().invert().multiply(v.placing(B.part));
    const t1 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 } as HitPointInfo;
    const t2 = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 } as HitPointInfo;
    // Parallel planes: the plane gap is exact, but it is the distance between the
    // faces only where they overlap seen along the normal; otherwise the faces are further apart.
    const na = fa.type === "plane" && fb.type === "plane" ? v.dirToWorld(A.part, fa.normal!) : null;
    const parallel = !!na && Math.abs(na.dot(v.dirToWorld(B.part, fb.normal!))) > 1 - 1e-9;
    const gap = parallel ? Math.abs(v.toWorld(B.part, fb.centroid).sub(v.toWorld(A.part, fa.centroid)).dot(na!)) : 0;
    const gapTol = 1e-6 * (1 + gap);
    // Stop at the first triangle pair at the plane gap: nothing can be closer.
    bvhA.closestPointToGeometry(bvhB.geometry, m, t1, t2, parallel ? gap + gapTol : 0);
    const mesh: Closest = { d: t1.distance, a: t1.point.clone().applyMatrix4(MA), b: t2.point.clone().applyMatrix4(m).applyMatrix4(MA) };
    if (na && parallel) {
      if (mesh.d <= gap + gapTol) {
        const d = mesh.b.clone().sub(mesh.a).dot(na);
        return { d: gap, a: mesh.a, b: mesh.a.clone().addScaledVector(na, d), note: "parallel planes", planeGap: gap };
      }
      return { ...mesh, note: "parallel planes, offset sideways", planeGap: gap };
    }
    return mesh;
  }

  if (A.kind === "edge" && B.kind === "edge") {
    let best: Closest = { d: Infinity, a: new THREE.Vector3(), b: new THREE.Vector3() };
    const sa = edgeSegments(v, A), sb = edgeSegments(v, B);
    const c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
    for (const [p1, q1] of sa) for (const [p2, q2] of sb) {
      const d = segSeg(p1, q1, p2, q2, c1, c2);
      if (d < best.d) best = { d, a: c1.clone(), b: c2.clone() };
    }
    return best;
  }

  // edge - face
  const [E, F, flip] = A.kind === "edge" ? [A, B, false] : [B, A, true];
  // Walk the face's BVH per edge segment, nearest boxes first, so big faces stay fast.
  const bvh = faceBvh(F.part, F.face!);
  let best: Closest = { d: Infinity, a: new THREE.Vector3(), b: new THREE.Vector3() };
  const t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), seg = new THREE.Line3(), segBox = new THREE.Box3();
  for (const [p, q] of edgeSegments(v, E)) {
    seg.set(v.toPart(F.part, p), v.toPart(F.part, q));
    segBox.makeEmpty().expandByPoint(seg.start).expandByPoint(seg.end);
    bvh.shapecast({
      // Box-to-box distance never exceeds box-to-segment distance, so it is a safe lower bound.
      boundsTraverseOrder: box => boxGap(box, segBox),
      intersectsBounds: (_box, _leaf, score) => score! < best.d,
      intersectsTriangle: (tri: ExtendedTriangle) => {
        const d = tri.closestPointToSegment(seg, t1, t2);
        if (d < best.d) best = { d, a: v.toWorld(F.part, t2), b: v.toWorld(F.part, t1) };
        return false;
      },
    });
  }
  return flip ? swap(best) : best;
}

// ---------- analytic descriptors ----------

interface Circleish { center: THREE.Vector3; axis?: THREE.Vector3; radius?: number }

function circleOf(v: Viewer, e: Entity): Circleish | null {
  if (e.kind === "edge" && e.edge!.center) return { center: v.toWorld(e.part, e.edge!.center), axis: v.dirToWorld(e.part, e.edge!.axis!), radius: e.edge!.radius };
  if (e.kind === "face" && e.face!.type === "cylinder") {
    const f = e.face!, axis = v.dirToWorld(e.part, f.axis!), c = v.toWorld(e.part, f.center);
    // Centre on the axis level with the pick, so pitch lines sit at the hole.
    return { center: c.clone().addScaledVector(axis, e.point.clone().sub(c).dot(axis)), axis, radius: f.radius };
  }
  if (e.kind === "face" && e.face!.type === "sphere") return { center: v.toWorld(e.part, e.face!.center), radius: e.face!.radius };
  if (e.kind === "face" && e.face!.type === "plane") {
    // A disc, boss top or hole rim: a planar face bounded by a circle acts as that circle.
    const best = faceCircle(e.part, e.face!);
    if (best) return { center: v.toWorld(e.part, best.center!), axis: v.dirToWorld(e.part, e.face!.normal!), radius: best.radius };
  }
  return null;
}

/** Circle edges of a face, with arcs of one circle merged (STEP often stores a circle as two halves). */
function circlesOf(part: Part, ids: number[]) {
  const groups: { edge: EdgeInfo; sweep: number }[] = [];
  for (const id of ids) {
    const ed = part.data.edges[id];
    if (!ed?.center || !ed.radius || (ed.type !== "circle" && ed.type !== "arc")) continue;
    const sweep = ed.type === "circle" ? 2 * Math.PI : ed.sweep ?? 0;
    // Arcs are fitted to the tessellation, so halves of one circle agree only roughly.
    const tol = 0.02 * Math.max(1, ed.radius);
    const g = groups.find(x => Math.abs(x.edge.radius! - ed.radius!) < tol && V(x.edge.center!).distanceTo(V(ed.center!)) < tol);
    if (g) g.sweep += sweep; else groups.push({ edge: ed, sweep });
  }
  // Nearly closed counts: a flat or a gap in the rim still leaves the circle's centre and size.
  return groups.filter(g => g.sweep > 1.8 * Math.PI).map(g => g.edge);
}

/** The circle bounding a disc or ring face; none for a face that merely has holes in it. */
function faceCircle(part: Part, f: FaceInfo) {
  const c = circlesOf(part, f.edges).sort((a, b) => b.radius! - a.radius!)[0];
  if (!c) return undefined;
  const r = c.radius!;
  const inside = f.area <= Math.PI * r * r * 1.02 && V(f.centroid).distanceTo(V(c.center!)) < 0.05 * r;
  return inside ? c : undefined;
}

/** An arc that, with its neighbours on the same face, closes a circle. */
function closesCircle(part: Part, ed: EdgeInfo) {
  if (ed.type === "circle") return true;
  if (ed.type !== "arc") return false;
  return ed.faces.some(fi => fi >= 0 && circlesOf(part, part.data.faces[fi]?.edges ?? []).some(c =>
    Math.abs(c.radius! - ed.radius!) < 0.02 * Math.max(1, ed.radius!) && V(c.center!).distanceTo(V(ed.center!)) < 0.02 * Math.max(1, ed.radius!)));
}

// ---------- arc / circle conditions ----------

/** A circle or arc in world space: points c + r (cos t e1 + sin t e2) for t in [0, sweep]. */
interface RoundCurve { c: THREE.Vector3; n: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; r: number; sweep: number }

function roundCurve(v: Viewer, e: Entity): RoundCurve | null {
  let c: THREE.Vector3, n: THREE.Vector3, r: number, start: THREE.Vector3 | null = null, mid: THREE.Vector3 | null = null, sweep = 2 * Math.PI;
  if (e.kind === "edge") {
    const ed = e.edge!;
    if (!ed.center || !ed.radius || !ed.axis || (ed.type !== "circle" && ed.type !== "arc")) return null;
    c = v.toWorld(e.part, ed.center); n = v.dirToWorld(e.part, ed.axis).normalize(); r = ed.radius;
    if (ed.type === "arc" && ed.sweep && ed.sweep < 2 * Math.PI - 1e-6 && !closesCircle(e.part, ed)) {
      start = v.toWorld(e.part, ed.start); mid = v.toWorld(e.part, ed.mid); sweep = ed.sweep;
    }
  } else if (e.kind === "face" && e.face!.type === "plane") {
    const fc = faceCircle(e.part, e.face!);
    if (!fc) return null;
    c = v.toWorld(e.part, fc.center!); n = v.dirToWorld(e.part, e.face!.normal!).normalize(); r = fc.radius!;
  } else return null;
  const e1 = start ? start.clone().sub(c) : new THREE.Vector3(1, 0, 0).cross(n).lengthSq() > 1e-6 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  e1.addScaledVector(n, -e1.dot(n)).normalize();
  const e2 = n.clone().cross(e1).normalize();
  if (mid && mid.clone().sub(c).dot(e2) < 0) e2.negate();
  return { c, n, e1, e2, r, sweep };
}

const curveAt = (k: RoundCurve, t: number) => k.c.clone().addScaledVector(k.e1, k.r * Math.cos(t)).addScaledVector(k.e2, k.r * Math.sin(t));

/** Smallest (sign 1) or largest (sign -1) f over [0, span]: sampled, then a golden-section search about the best sample. */
function extremum(span: number, f: (t: number) => number, sign: 1 | -1, n = 180): { t: number; d: number } {
  const steps = Math.max(12, Math.ceil(n * span / (2 * Math.PI)));
  const closed = span >= 2 * Math.PI - 1e-9;
  let bi = 0, bv = Infinity;
  for (let i = 0; i <= steps; i++) {
    const x = sign * f(span * i / steps);
    if (x < bv) { bv = x; bi = i; }
  }
  let lo = span * (bi - 1) / steps, hi = span * (bi + 1) / steps;
  if (!closed) { lo = Math.max(0, lo); hi = Math.min(span, hi); }
  const g = (Math.sqrt(5) - 1) / 2;
  let x1 = hi - g * (hi - lo), x2 = lo + g * (hi - lo), f1 = sign * f(x1), f2 = sign * f(x2);
  for (let k = 0; k < 60 && hi - lo > 1e-12; k++) {
    if (f1 < f2) { hi = x2; x2 = x1; f2 = f1; x1 = hi - g * (hi - lo); f1 = sign * f(x1); }
    else { lo = x1; x1 = x2; f1 = f2; x2 = lo + g * (hi - lo); f2 = sign * f(x2); }
  }
  const tm = (lo + hi) / 2, fm = sign * f(tm);
  return fm < bv ? { t: tm, d: sign * fm } : { t: span * bi / steps, d: sign * bv };
}

/** Distance from a world point to the other pick: to an infinite line or plane when straight, else to the entity itself. */
function distanceTo(v: Viewer, O: Entity): (q: THREE.Vector3) => { d: number; foot: THREE.Vector3 } {
  if (O.kind === "point") return q => ({ d: q.distanceTo(O.point), foot: O.point.clone() });
  if (O.kind === "edge" && O.edge!.type === "line") {
    const p0 = v.toWorld(O.part, O.edge!.start), dir = v.dirToWorld(O.part, O.edge!.dir!).normalize();
    return q => { const foot = p0.clone().addScaledVector(dir, q.clone().sub(p0).dot(dir)); return { d: q.distanceTo(foot), foot }; };
  }
  if (O.kind === "face" && O.face!.type === "plane") {
    const n = v.dirToWorld(O.part, O.face!.normal!).normalize(), p0 = O.point.clone();
    return q => { const s = q.clone().sub(p0).dot(n); return { d: Math.abs(s), foot: q.clone().addScaledVector(n, -s) }; };
  }
  return q => { const c = closestPointEntity(v, q, O); return { d: c.d, foot: c.b }; };
}

/** Nearest (sign 1) or farthest (sign -1) point of a circle/arc from a point. */
function curvePoint(k: RoundCurve, q: THREE.Vector3, sign: 1 | -1, n = 72) {
  const r = extremum(k.sweep, t => curveAt(k, t).distanceTo(q), sign, n);
  return { p: curveAt(k, r.t), d: r.d };
}

function directionOf(v: Viewer, e: Entity): { v: THREE.Vector3; kind: "line" | "plane" } | null {
  if (e.kind === "edge") {
    const ed = e.edge!;
    if (ed.type === "line") return { v: v.dirToWorld(e.part, ed.dir!), kind: "line" };
    if (ed.axis) return { v: v.dirToWorld(e.part, ed.axis), kind: "line" };
    return null;
  }
  if (e.kind === "face") {
    const f = e.face!;
    if (f.type === "plane") return { v: v.dirToWorld(e.part, f.normal!), kind: "plane" };
    if (f.type === "cylinder") return { v: v.dirToWorld(e.part, f.axis!), kind: "line" };
    if (e.normal) return { v: e.normal.clone(), kind: "plane" };
  }
  return null;
}

// ---------- measurement builders ----------

export class MeasureError extends Error {}

function base(type: MeasureType, value: number, color: string, points: THREE.Vector3[], segments: [number, number][], labelAt: THREE.Vector3, data: Measurement["data"] = {}): Measurement {
  return { id: newId(), type, value, color, visible: true, points: points.map(v3), segments, labelAt: v3(labelAt), data };
}

export function measure(v: Viewer, type: MeasureType, picks: Entity[], color: string): Measurement {
  const mid = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b).multiplyScalar(0.5);
  switch (type) {
    case "distance": {
      const [a, b] = [picks[0].point, picks[1].point];
      const d = b.clone().sub(a);
      return base(type, d.length(), color, [a, b], [[0, 1]], mid(a, b), { dx: Math.abs(d.x), dy: Math.abs(d.y), dz: Math.abs(d.z), triad: 1 });
    }
    case "minDistance": {
      const c = shortestDistance(v, picks[0], picks[1]);
      return base(type, c.d, color, [c.a, c.b], [[0, 1]], mid(c.a, c.b), {
        a: describeEntity(picks[0]), b: describeEntity(picks[1]), note: c.note ?? "", ...(c.planeGap !== undefined ? { planeGap: c.planeGap } : {}),
        dx: Math.abs(c.b.x - c.a.x), dy: Math.abs(c.b.y - c.a.y), dz: Math.abs(c.b.z - c.a.z), triad: 1,
      });
    }
    case "angle3": {
      const [a, o, b] = picks.map(p => p.point);
      const ang = a.clone().sub(o).angleTo(b.clone().sub(o));
      const at = o.clone().add(mid(a, b).sub(o).multiplyScalar(0.4));
      return base(type, ang, color, [a, o, b], [[0, 1], [1, 2]], at, { supplement: Math.PI - ang });
    }
    case "angle": {
      const da = directionOf(v, picks[0]), db = directionOf(v, picks[1]);
      if (!da || !db) throw new MeasureError("Pick straight edges, planar faces or cylinders (axis).");
      let ang = da.v.angleTo(db.v), label = "between normals";
      if (da.kind === "line" && db.kind === "line") { ang = Math.min(ang, Math.PI - ang); label = "between lines"; }
      else if (da.kind !== db.kind) { const acute = Math.min(ang, Math.PI - ang); ang = Math.PI / 2 - acute; label = "line to plane"; }
      const L = v.modelSize * 0.06;
      const pa = picks[0].point, pb = picks[1].point;
      const pts = [pa, pa.clone().addScaledVector(da.v, L), pb, pb.clone().addScaledVector(db.v, L)];
      return base(type, ang, color, pts, [[0, 1], [2, 3], [0, 2]], mid(pa, pb), { mode: label, supplement: Math.PI - ang });
    }
    case "radius":
    case "diameter": {
      const c = circleOf(v, picks[0]);
      if (!c || !c.radius) throw new MeasureError("Pick a circular edge, arc, cylinder or sphere.");
      let radial = picks[0].point.clone().sub(c.center);
      if (c.axis) radial.addScaledVector(c.axis, -radial.dot(c.axis));
      if (radial.lengthSq() < 1e-12) radial = new THREE.Vector3(1, 0, 0).cross(c.axis ?? new THREE.Vector3(0, 0, 1));
      radial.normalize().multiplyScalar(c.radius);
      const rim = c.center.clone().add(radial);
      if (type === "radius") return base(type, c.radius, color, [c.center, rim], [[0, 1]], mid(c.center, rim), { center: v3(c.center) as number[] });
      const rim2 = c.center.clone().sub(radial);
      return base(type, c.radius * 2, color, [rim2, c.center, rim], [[0, 2]], mid(c.center, rim), { center: v3(c.center) as number[] });
    }
    case "centerDistance": {
      const ca = circleOf(v, picks[0]) ?? { center: picks[0].point }, cb = circleOf(v, picks[1]) ?? { center: picks[1].point };
      const d3 = ca.center.distanceTo(cb.center);
      const data: Measurement["data"] = { centerDistance: d3 };
      let a = ca.center, b = cb.center, value = d3;
      if (ca.axis && cb.axis && Math.abs(ca.axis.dot(cb.axis)) > 1 - 1e-6) {
        const w = cb.center.clone().sub(ca.center);
        const perp = w.clone().addScaledVector(ca.axis, -w.dot(ca.axis));
        value = perp.length();
        b = ca.center.clone().add(perp);
        data.pitch = value;
        data.axial = Math.abs(w.dot(ca.axis));
      }
      return base(type, value, color, [a, b, cb.center], [[0, 1]], mid(a, b), data);
    }
    case "arcLength": {
      const e = picks[0];
      if (e.kind !== "edge") throw new MeasureError("Pick an edge.");
      const ed = e.edge!;
      const pts = edgeSegments(v, e);
      const all = [pts[0][0], ...pts.map(s => s[1])];
      const segs = all.slice(1).map((_, i) => [i, i + 1] as [number, number]);
      const data: Measurement["data"] = { edgeType: ed.type };
      if (ed.radius) { data.radius = ed.radius; data.sweep = ed.sweep ?? 0; }
      return base(type, ed.length, color, all, segs, v.toWorld(e.part, ed.mid), data);
    }
    case "point": {
      const e = picks[0];
      const n = (e.normal ?? new THREE.Vector3(0, 0, 1)).clone().normalize();
      const tip = e.point.clone().addScaledVector(n, v.modelSize * 0.05);
      return base(type, 0, color, [e.point, tip], [[0, 1]], tip, { normal: v3(n) as number[], entity: describeEntity(e) });
    }
    default:
      throw new MeasureError("Unsupported tool");
  }
}

export function measureBBox(v: Viewer, parts: Part[], color: string): Measurement {
  const b = new THREE.Box3();
  for (const p of parts) b.expandByObject(p.mesh);
  const c = [0, 1, 2, 3, 4, 5, 6, 7].map(i => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
  const segs: [number, number][] = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const s = b.getSize(new THREE.Vector3());
  return base("bbox", s.length(), color, c, segs, c[7], {
    x: s.x, y: s.y, z: s.z, volume: s.x * s.y * s.z, parts: parts.length,
    min: v3(b.min) as number[], max: v3(b.max) as number[],
  });
}

/** Default place of a note's text box: up and to the right of its point, in screen pixels. */
export const NOTE_OFFSET: [number, number] = [48, -40];

/** A text note pinned to a point on the model, with a leader to a movable text box. */
export function makeNote(point: THREE.Vector3, text: string, color: string): Measurement {
  return { ...base("note", 0, color, [point], [], point), data: { text, off: [...NOTE_OFFSET] } };
}

/** Label text (title, main value, detail lines) in the current units. */
export function formatMeasurement(m: Measurement): { title: string; value: string; details: string[]; pairs?: [string, string][] } {
  const d = m.data;
  const L = (x: unknown) => fmtLen(x as number);
  // Axis components of the drawn segment, in the active CSYS.
  const dl = (k: "x" | "y" | "z") => L(Math.abs(dirToLocal(V(m.points[1]).sub(V(m.points[0])))[k]));
  switch (m.type) {
    case "distance": return { title: t("Distance"), value: L(m.value), details: [`ΔX ${dl("x")}`, `ΔY ${dl("y")}`, `ΔZ ${dl("z")}`] };
    case "minDistance": return { title: t("Min distance"), value: L(m.value), details: [`${tx(String(d.a))} → ${tx(String(d.b))}`, d.note ? t(String(d.note)) : "", d.planeGap !== undefined && Math.abs((d.planeGap as number) - m.value) > 1e-9 ? `${t("Plane gap")} ${L(d.planeGap)}` : "", `ΔX ${dl("x")}  ΔY ${dl("y")}  ΔZ ${dl("z")}`].filter(Boolean) };
    case "angle3": return { title: t("Angle"), value: fmtAngle(m.value), details: [`${t("Supplement")} ${fmtAngle(d.supplement as number)}`] };
    case "angle": return { title: t("Angle"), value: fmtAngle(m.value), details: [t(String(d.mode)), `${t("Supplement")} ${fmtAngle(d.supplement as number)}`] };
    case "radius": return { title: t("Radius"), value: "R " + L(m.value), details: [`Ø ${L(m.value * 2)}`, `${t("Centre")} ${fmtVec(new THREE.Vector3(...(d.center as V3)))}`] };
    case "diameter": return { title: t("Diameter"), value: "Ø " + L(m.value), details: [`R ${L(m.value / 2)}`, `${t("Centre")} ${fmtVec(new THREE.Vector3(...(d.center as V3)))}`] };
    case "centerDistance": return {
      title: t(d.pitch !== undefined ? "Pitch (axis to axis)" : "Centre to centre"), value: L(m.value),
      details: [d.pitch !== undefined ? `${t("3D centre distance")} ${L(d.centerDistance)}` : "", d.axial !== undefined ? `${t("Axial offset")} ${L(d.axial)}` : ""].filter(Boolean),
    };
    case "arcLength": return {
      title: t(d.edgeType === "line" ? "Edge length" : d.edgeType === "curve" ? "Curve length" : "Arc length"), value: L(m.value),
      details: d.radius ? [`R ${L(d.radius)}`, `${t("Sweep")} ${fmtAngle(d.sweep as number)}`] : [],
    };
    case "point": {
      const p = new THREE.Vector3(...m.points[0]);
      const n = d.normal as number[];
      return { title: t("Point"), value: fmtVec(p), details: [`${t("Normal")} (${n.map(x => x.toFixed(4)).join(", ")})`, tx(String(d.entity))] };
    }
    case "smart": {
      const rows = JSON.parse(String(d.rows)) as Row[];
      const pairs = rows.map(([label, kind, x]) => [t(label), kind === "text" ? tx(String(x)) : fmtRow(kind, x)] as [string, string]);
      return { title: t(String(d.title)), value: String(d.prefix ?? "") + fmtRow(d.kind as RowKind, m.value, m.points[0]), details: pairs.map(p => p.join(" ")), pairs };
    }
    case "note": return { title: t("Note"), value: String(d.text ?? ""), details: [] };
    case "bbox": return {
      title: t("Bounding box"), value: `${fmtLen(d.x as number, false)} × ${fmtLen(d.y as number, false)} × ${fmtLen(d.z as number)}`,
      details: [`${t("Diagonal")} ${L(m.value)}`, `${t("Parts")} ${d.parts}`],
    };
  }
}

// ---------- smart measure ----------

/** "dx"/"dy"/"dz": a world difference vector shown as its size along that axis of the active CSYS. */
type RowKind = "len" | "ang" | "area" | "vol" | "pos" | "dir" | "box" | "lens" | "dx" | "dy" | "dz" | "text";
type Row = [string, RowKind, number | number[] | string];

/** Which distance two round features report: centre to centre, nearest rims or farthest rims. */
export type CircleMode = "center" | "min" | "max";
export const CIRCLE_MODES: { mode: CircleMode; label: string }[] = [
  { mode: "center", label: "Centre" }, { mode: "min", label: "Minimum" }, { mode: "max", label: "Maximum" },
];
/**
 * Arc/circle conditions, as a CAD app's Measure tool offers them: `circleMode` for every round pick,
 * or `arcModes` = one per pick (Custom). Measurements say which picks are round in `data.round` (a, b or ab).
 */
export interface SmartOptions { circleMode?: CircleMode; arcModes?: [CircleMode, CircleMode] }

function fmtRow(kind: RowKind, x: unknown, fallback?: V3): string {
  switch (kind) {
    case "len": return fmtLen(x as number);
    case "ang": return fmtAngle(x as number);
    case "area": return fmtArea(x as number);
    case "vol": return fmtVol(x as number);
    case "pos": return fmtVec(V((Array.isArray(x) ? x : fallback) as V3));
    case "dir": return fmtVec(V(x as V3), false);
    case "box": return (x as number[]).map((s, i, a) => fmtLen(s, i === a.length - 1)).join(" × ");
    case "lens": return (x as number[]).map(s => fmtLen(s)).join(" / ");
    case "dx": case "dy": case "dz": return fmtLen(Math.abs(dirToLocal(V(x as V3))[kind[1] as "x" | "y" | "z"]));
    case "text": return String(x);
  }
}

/** Draw the ΔX/ΔY/ΔZ legs (with their own dimensions) between these two points. */
const legs = (a: THREE.Vector3, b: THREE.Vector3): Measurement["data"] => ({ triad: [...v3(a), ...v3(b)] });

function smart(geo: Measurement, title: string, value: number, kind: RowKind, rows: Row[], prefix = "", extra: Measurement["data"] = {}): Measurement {
  geo.type = "smart";
  geo.value = value;
  geo.data = { title, kind, prefix, rows: JSON.stringify(rows), ...extra };
  return geo;
}

const deltas = (a: THREE.Vector3, b: THREE.Vector3): Row[] => {
  const d = v3(b.clone().sub(a));
  return [["ΔX", "dx", d], ["ΔY", "dy", d], ["ΔZ", "dz", d]];
};

/** Total length of a face's boundary loops (outer and holes). */
function facePerimeter(part: Part, f: FaceInfo) {
  return f.edges.reduce((s, id) => s + (part.data.edges[id]?.length ?? 0), 0);
}

/** Extent of a face along an axis through `origin`: [min, max] of the projections of its vertices. */
function axialExtent(part: Part, f: FaceInfo, origin: V3, axis: V3): [number, number] {
  const P = part.data.positions, I = part.data.index;
  let lo = Infinity, hi = -Infinity;
  for (let k = f.triStart * 3; k < (f.triStart + f.triCount) * 3; k++) {
    const i = 3 * I[k];
    const t = (P[i] - origin[0]) * axis[0] + (P[i + 1] - origin[1]) * axis[1] + (P[i + 2] - origin[2]) * axis[2];
    if (t < lo) lo = t;
    if (t > hi) hi = t;
  }
  return [lo, hi];
}

/**
 * Smallest and largest normal curvature of a face, estimated along its
 * tessellation edges from the exact vertex normals OCCT supplies:
 * k = Δn·Δp / |Δp|².
 */
export function curvatureRange(part: Part, f: FaceInfo): { kMin: number; kMax: number } | null {
  const P = part.data.positions, N = part.data.normals, I = part.data.index;
  let kMin = Infinity, kMax = 0;
  for (let t = f.triStart; t < f.triStart + f.triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const i = 3 * I[3 * t + k], j = 3 * I[3 * t + (k + 1) % 3];
      const dx = P[j] - P[i], dy = P[j + 1] - P[i + 1], dz = P[j + 2] - P[i + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < 1e-18) continue;
      const kk = Math.abs(((N[j] - N[i]) * dx + (N[j + 1] - N[i + 1]) * dy + (N[j + 2] - N[i + 2]) * dz) / d2);
      if (kk < kMin) kMin = kk;
      if (kk > kMax) kMax = kk;
    }
  }
  return kMin === Infinity ? null : { kMin, kMax };
}

/** Radius for a curvature; flat (or nearly) reads as ∞. */
const curvRow = (label: string, k: number, size: number): Row =>
  k * size < 1e-4 ? [label, "text", "∞ (flat)"] : [label, "len", 1 / k];

/**
 * Picks what to measure from the entities themselves: one entity gives its own
 * size (diameter, length, area, position), two give the relation between them
 * (pitch, plane gap, angle or shortest distance) with the other values as details.
 */
export function smartMeasure(v: Viewer, picks: Entity[], color: string, opts: SmartOptions = {}): Measurement {
  return picks.length === 1 ? smartSingle(v, picks[0], color) : smartPair(v, picks[0], picks[1], color, opts);
}

/** Size of a whole part: bounding box, volume, surface area and centre of gravity. */
export function smartBody(v: Viewer, part: Part, color: string): Measurement {
  const geo = measureBBox(v, [part], color);
  const d = part.data, s = [geo.data.x, geo.data.y, geo.data.z] as number[];
  const volume = Math.abs(d.volume);
  const rows: Row[] = [["Box", "box", s]];
  if (d.closed) rows.push(["Volume", "vol", volume]);
  rows.push(["Surface area", "area", d.area]);
  if (d.closed) rows.push(["Centre of gravity", "pos", v3(v.toWorld(part, d.com))]);
  else rows.push(["Note", "text", "open shell: no volume"]);
  rows.push(["Part", "text", d.name || `#${part.idx + 1}`]);
  rows.push(["Values from", "text", d.exact ? "exact B-rep geometry" : "the tessellation"]);
  return smart(geo, "Part", d.closed ? volume : d.area, d.closed ? "vol" : "area", rows, "", { style: "box" });
}

function smartSingle(v: Viewer, e: Entity, color: string): Measurement {
  const desc = describeEntity(e);
  if (e.kind === "point") {
    return smart(base("smart", 0, color, [e.point], [], e.point), e.quadrant ? "Quadrant point" : "Vertex", 0, "pos", [["Point", "pos", v3(e.point)]]);
  }
  const c = circleOf(v, e);
  if (e.kind === "edge") {
    const ed = e.edge!;
    if (c && ed.type === "arc" && !closesCircle(e.part, ed)) {
      const rows: Row[] = [["Diameter", "len", c.radius! * 2], ["Arc length", "len", ed.length], ["Sweep", "ang", ed.sweep ?? 0], ["Centre", "pos", v3(c.center)], ["Normal", "dir", v3(c.axis!)]];
      return smart(measure(v, "radius", [e], color), "Arc", c.radius!, "len", rows, "R ");
    }
    if (c) {
      const rows: Row[] = [["Radius", "len", c.radius!], ["Circumference", "len", 2 * Math.PI * c.radius!], ["Centre", "pos", v3(c.center)], ["Normal", "dir", v3(c.axis!)]];
      return smart(measure(v, "diameter", [e], color), desc.startsWith("Section") ? "Section circle" : "Circle", c.radius! * 2, "len", rows, "Ø ");
    }
    const geo = measure(v, "arcLength", [e], color);
    const a = v.toWorld(e.part, ed.start), b = v.toWorld(e.part, ed.end);
    const rows: Row[] = ed.type === "line"
      ? [...deltas(a, b), ["Direction", "dir", v3(v.dirToWorld(e.part, ed.dir!))], ["Midpoint", "pos", v3(v.toWorld(e.part, ed.mid))]]
      : [["Chord", "len", a.distanceTo(b)]];
    return smart(geo, ed.type === "line" ? "Edge length" : ed.ellipse ? "Ellipse length" : "Curve length", ed.length, "len", rows);
  }
  const f = e.face!;
  const area: Row = ["Area", "area", f.area];
  if (c) {
    const rows: Row[] = [["Radius", "len", c.radius!], area];
    if (f.type === "cylinder") {
      const [lo, hi] = axialExtent(e.part, f, f.center, f.axis!);
      rows.push(["Length", "len", hi - lo], ["Axis", "dir", v3(c.axis!)], ["Axis point", "pos", v3(v.toWorld(e.part, f.center))]);
    } else rows.push(["Centre", "pos", v3(c.center)]);
    if (f.type === "plane") rows.push(["Perimeter", "len", facePerimeter(e.part, f)], ["Normal", "dir", v3(v.dirToWorld(e.part, f.normal!))]);
    const title = f.type === "cylinder" ? "Cylinder" : f.type === "sphere" ? "Sphere" : "Circular face";
    return smart(measure(v, "diameter", [e], color), title, c.radius! * 2, "len", rows, f.type === "sphere" ? "SØ " : "Ø ");
  }
  const geo = measure(v, "point", [e], color);
  if (f.type === "plane") {
    const rows: Row[] = [["Perimeter", "len", facePerimeter(e.part, f)], ["Normal", "dir", v3(v.dirToWorld(e.part, f.normal!))], ["Centroid", "pos", v3(v.toWorld(e.part, f.centroid))], ["Point", "pos", v3(e.point)]];
    return smart(geo, "Planar face", f.area, "area", rows);
  }
  const rows: Row[] = [];
  if (f.surface === "cone" && f.coneAngle !== undefined) rows.push(["Surface", "text", "Cone"], ["Half angle", "ang", Math.abs(f.coneAngle)], ["Included angle", "ang", 2 * Math.abs(f.coneAngle)]);
  else if (f.surface === "torus" && f.torus) rows.push(["Surface", "text", "Torus"], ["Major radius", "len", f.torus[0]], ["Minor radius", "len", f.torus[1]]);
  else if (f.curvature) {
    rows.push(curvRow("Min radius of curvature", f.curvature[1], v.modelSize), curvRow("Max radius of curvature", f.curvature[0], v.modelSize));
  } else {
    const k = curvatureRange(e.part, f);
    if (k) rows.push(curvRow("Min radius of curvature ≈", k.kMax, v.modelSize), curvRow("Max radius of curvature ≈", k.kMin, v.modelSize));
  }
  rows.push(["Point", "pos", v3(e.point)]);
  if (e.normal) rows.push(["Normal here", "dir", v3(e.normal)]);
  return smart(geo, "Face", f.area, "area", rows);
}

function axisRelation(a: Circleish, b: Circleish, coaxial: boolean): string {
  if (!a.axis || !b.axis) return "";
  const cos = Math.abs(a.axis.dot(b.axis));
  if (cos > 1 - 1e-6) return coaxial ? "Concentric" : "Parallel";
  if (cos < 1e-6) return "Perpendicular";
  return `Skewed ${fmtAngle(Math.acos(Math.min(1, cos)))}`;
}

function smartPair(v: Viewer, A: Entity, B: Entity, color: string, opts: SmartOptions): Measurement {
  const mid = (a: THREE.Vector3, b: THREE.Vector3) => a.clone().add(b).multiplyScalar(0.5);
  const line = (a: THREE.Vector3, b: THREE.Vector3) => base("smart", 0, color, [a, b], [[0, 1]], mid(a, b));
  const tol = 1e-6 * (1 + v.modelSize);
  const sd = shortestDistance(v, A, B);
  const gapRow: Row = ["Shortest distance", "len", sd.d];
  const names: Row = ["Between", "text", `${describeEntity(A)} → ${describeEntity(B)}`];
  const ca = circleOf(v, A), cb = circleOf(v, B);

  // Holes, bosses, arcs, cylinders: centre to centre (pitch for parallel axes), nearest or farthest rims.
  if (ca && cb) {
    const w = cb.center.clone().sub(ca.center);
    const r1 = ca.radius ?? 0, r2 = cb.radius ?? 0;
    const parallel = !!(ca.axis && cb.axis && Math.abs(ca.axis.dot(cb.axis)) > 1 - 1e-6);
    const axial = parallel ? w.dot(ca.axis!) : 0;
    // Parallel axes: measure square to them, in the plane of the first circle; otherwise centre to centre in 3D.
    const span = parallel ? w.clone().addScaledVector(ca.axis!, -axial) : w.clone();
    const L = span.length();
    const coaxial = L < 1e-6 * (1 + w.length());
    const dias: Row = ["Ø", "lens", [2 * r1, 2 * r2]];
    const relation = axisRelation(ca, cb, coaxial);
    const relRow: Row[] = relation ? [["Axes", "text", relation]] : [];
    if (coaxial) {
      const rows: Row[] = [["Centre distance", "len", w.length()], dias, ["Radial gap", "len", Math.abs(r1 - r2)], ...relRow, gapRow, names];
      return smart(line(ca.center, cb.center), parallel ? "Coaxial, axial distance" : "Concentric", Math.abs(axial), "len", rows, "", legs(ca.center, cb.center));
    }
    const u = span.clone().divideScalar(L);
    const minD = L - r1 - r2, maxD = L + r1 + r2;
    const both = r1 > 0 && r2 > 0;
    const mA: CircleMode = both ? opts.arcModes?.[0] ?? opts.circleMode ?? "center" : "center";
    const mB: CircleMode = both ? opts.arcModes?.[1] ?? opts.circleMode ?? "center" : "center";
    const mode = mA === mB && !opts.arcModes ? mA : "custom";
    const rows: Row[] = [["Centre distance", "len", w.length()]];
    if (parallel) rows.push(["Pitch", "len", L]);
    if (Math.abs(axial) > tol) rows.push(["Axial offset", "len", Math.abs(axial)]);
    rows.push([minD < 0 ? "Min edge to edge (overlap)" : "Min edge to edge", "len", minD], ["Max outer span", "len", maxD]);
    rows.push(...deltas(ca.center, cb.center), dias, ...relRow, gapRow, names);
    const axialVec = parallel ? ca.axis!.clone().multiplyScalar(axial) : new THREE.Vector3();
    const sgn = (m: CircleMode) => m === "max" ? -1 : m === "min" ? 1 : 0;
    const sA = sgn(mA), sB = sgn(mB);
    let a = ca.center.clone().addScaledVector(u, sA * r1);
    let b = ca.center.clone().add(span).addScaledVector(u, -sB * r2);
    let value = L - sA * r1 - sB * r2;
    let pts = [a, b, b.clone().add(axialVec)];
    let segs: [number, number][] = Math.abs(axial) > tol ? [[0, 1], [1, 2]] : [[0, 1]];
    // Circles in different planes: the rims' nearest or farthest points found on the curves themselves.
    const ka = parallel ? null : roundCurve(v, A), kb = parallel ? null : roundCurve(v, B);
    if (ka && kb && (sA || sB)) {
      if (!sB) { const q = curvePoint(ka, cb.center, sA as 1 | -1); a = q.p; b = cb.center.clone(); value = q.d; }
      else if (!sA) { const q = curvePoint(kb, ca.center, sB as 1 | -1); a = ca.center.clone(); b = q.p; value = q.d; }
      else {
        // Walk the first curve for its condition, taking the second's nearest or farthest point from each place on it.
        const outer = extremum(ka.sweep, t => curvePoint(kb, curveAt(ka, t), sB as 1 | -1, 36).d, sA as 1 | -1, 120);
        a = curveAt(ka, outer.t); const q = curvePoint(kb, a, sB as 1 | -1); b = q.p; value = q.d;
      }
      pts = [a, b]; segs = [[0, 1]];
    }
    const geo = base("smart", 0, color, pts, segs, mid(a, b));
    const extra: Measurement["data"] = {
      ...(both ? { modes: CIRCLE_MODES.map(m => m.mode).join(","), mode, round: "ab", modeA: mA, modeB: mB } : {}),
      ...(mode === "center" ? legs(ca.center, cb.center) : legs(a, pts[pts.length - 1])),
    };
    if (mode === "min") return smart(geo, value < 0 ? "Edge to edge (overlap)" : "Edge to edge (min)", value, "len", rows, "", extra);
    if (mode === "max") return smart(geo, "Overall span (max)", value, "len", rows, "", extra);
    if (mode === "custom") return smart(geo, "Custom distance", value, "len", rows, "", extra);
    return smart(geo, parallel ? "Pitch (axis to axis)" : "Centre to centre", L, "len", rows, "", extra);
  }

  // One round pick (circle, arc, round face, cylinder, sphere) against anything else: centre, nearest or farthest.
  const roundPick = ca ? 0 : cb ? 1 : -1;
  if (roundPick >= 0) {
    const R = roundPick === 0 ? A : B, O = roundPick === 0 ? B : A, c = (roundPick === 0 ? ca : cb)!;
    const r = c.radius ?? 0;
    const k = roundCurve(v, R);
    const isCyl = R.kind === "face" && R.face!.type === "cylinder", isSphere = R.kind === "face" && R.face!.type === "sphere";
    const oLine = O.kind === "edge" && O.edge!.type === "line" ? v.dirToWorld(O.part, O.edge!.dir!).normalize() : null;
    const oPlane = O.kind === "face" && O.face!.type === "plane" ? v.dirToWorld(O.part, O.face!.normal!).normalize() : null;
    const fits = r > 0 && (k ? true
      : isSphere ? O.kind === "point" || !!oLine || !!oPlane
      : isCyl ? O.kind === "point" || (!!oLine && Math.abs(oLine.dot(c.axis!)) > 1 - 1e-6) || (!!oPlane && Math.abs(oPlane.dot(c.axis!)) < 1e-6)
      : false);
    if (fits) {
      const mode: CircleMode = opts.arcModes?.[roundPick as 0 | 1] ?? opts.circleMode ?? "center";
      const dist = distanceTo(v, O);
      // Centre: the circle's or sphere's centre, a cylinder's axis (level with the other pick when that is a point).
      let cen = c.center.clone();
      if (isCyl && O.kind === "point") cen = c.center.clone().addScaledVector(c.axis!, O.point.clone().sub(c.center).dot(c.axis!));
      const cf = dist(cen);
      const ends = (m: CircleMode): [THREE.Vector3, THREE.Vector3, number] => {
        if (m === "center") return [cen, cf.foot, cf.d];
        const s = m === "min" ? 1 : -1;
        if (k) {
          const e = extremum(k.sweep, t => dist(curveAt(k, t)).d, s);
          const p = curveAt(k, e.t);
          return [p, dist(p).foot, e.d];
        }
        // Sphere or cylinder: along the line from the centre (axis) to the other pick.
        const uu = cf.foot.clone().sub(cen);
        if (uu.lengthSq() < 1e-24) uu.copy(c.axis ? new THREE.Vector3(1, 0, 0).cross(c.axis).lengthSq() > 1e-6 ? new THREE.Vector3(1, 0, 0).cross(c.axis) : new THREE.Vector3(0, 1, 0).cross(c.axis) : new THREE.Vector3(1, 0, 0));
        uu.normalize();
        const p = cen.clone().addScaledVector(uu, s * r);
        return [p, cf.foot, s > 0 ? Math.abs(cf.d - r) : cf.d + r];
      };
      const [a, b, d] = ends(mode);
      const dMin = mode === "min" ? d : ends("min")[2], dMax = mode === "max" ? d : ends("max")[2];
      const rows: Row[] = [["Centre distance", "len", cf.d], ["Minimum distance", "len", dMin], ["Maximum distance", "len", dMax], [isSphere ? "SØ" : "Ø", "len", 2 * r]];
      if (Math.abs(sd.d - dMin) > Math.max(2e-3 * r, 1e-6 * (1 + v.modelSize))) rows.push(gapRow);
      rows.push(...deltas(a, b), names);
      const centreTitle = O.kind === "point" ? (isCyl ? "Axis to point" : "Centre to point")
        : oLine ? (isCyl ? "Axis to line" : "Centre to line")
        : oPlane ? (isCyl ? "Axis to face" : k && Math.abs(k.n.dot(oPlane)) > 1 - 1e-6 ? "Circle to face" : "Centre to face")
        : "Centre distance";
      const title = mode === "center" ? centreTitle : mode === "min" ? "Minimum distance" : "Maximum distance";
      const [a0, b0] = roundPick === 0 ? [a, b] : [b, a];
      const extra: Measurement["data"] = { modes: CIRCLE_MODES.map(m => m.mode).join(","), mode, round: roundPick === 0 ? "a" : "b", ...legs(a0, b0) };
      return smart(line(a0, b0), title, d, "len", rows, "", extra);
    }
  }

  // A point against a straight edge or a plane: square to the infinite line or plane, with the foot.
  const pt = A.kind === "point" ? A : B.kind === "point" ? B : null;
  const other = pt === A ? B : A;
  if (pt && other.kind === "edge" && other.edge!.type === "line") {
    const ed = other.edge!;
    const p0 = v.toWorld(other.part, ed.start), p1 = v.toWorld(other.part, ed.end), dir = v.dirToWorld(other.part, ed.dir!);
    const t = pt.point.clone().sub(p0).dot(dir), edgeLen = p0.distanceTo(p1);
    const foot = p0.clone().addScaledVector(dir, t);
    const onEdge = t >= -tol && t <= edgeLen + tol;
    const d = pt.point.distanceTo(foot);
    const rows: Row[] = [["Foot on line", "pos", v3(foot)], ["Foot lies", "text", onEdge ? "on the edge" : "on the extension"]];
    if (Math.abs(sd.d - d) > tol) rows.push(gapRow);
    rows.push(names);
    const geo = line(pt.point, foot);
    if (!onEdge) { geo.points.push(v3(t < 0 ? p0 : p1)); geo.segments.push([1, 2]); }
    return smart(geo, "Point to line", d, "len", rows, "", legs(pt.point, foot));
  }
  if (pt && other.kind === "face" && other.face!.type === "plane") {
    const n = v.dirToWorld(other.part, other.face!.normal!);
    const d = pt.point.clone().sub(other.point).dot(n);
    const foot = pt.point.clone().addScaledVector(n, -d);
    const rows: Row[] = [["Foot on plane", "pos", v3(foot)]];
    if (Math.abs(sd.d - Math.abs(d)) > tol) rows.push(["Shortest to the face", "len", sd.d]);
    rows.push(names);
    return smart(line(pt.point, foot), "Point to plane", Math.abs(d), "len", rows, "", legs(pt.point, foot));
  }

  // A hole or boss against a face or a straight edge: from its centre.
  const circ = ca ? { c: ca, e: A, o: B } : cb ? { c: cb, e: B, o: A } : null;
  if (circ) {
    const { c, e, o } = circ;
    const isCylinder = e.kind === "face" && e.face!.type === "cylinder";
    if (o.kind === "face" && o.face!.type === "plane") {
      const n = v.dirToWorld(o.part, o.face!.normal!);
      const cos = c.axis ? Math.abs(c.axis.dot(n)) : 0;
      // Axis along the face: centre to face. Axis square to it: the circle's depth (a cylinder has no single centre there).
      if (cos < 1e-6 || (cos > 1 - 1e-6 && !isCylinder)) {
        const d = c.center.clone().sub(o.point).dot(n);
        const foot = c.center.clone().addScaledVector(n, -d);
        const rows: Row[] = [["Ø", "len", (c.radius ?? 0) * 2], gapRow, names];
        return smart(line(c.center, foot), cos < 1e-6 ? "Centre to face" : "Circle to face", Math.abs(d), "len", rows, "", legs(c.center, foot));
      }
    } else if (o.kind === "edge" && o.edge!.type === "line") {
      const p0 = v.toWorld(o.part, o.edge!.start), dir = v.dirToWorld(o.part, o.edge!.dir!);
      const w = c.center.clone().sub(p0);
      const foot = p0.clone().addScaledVector(dir, w.dot(dir));
      const rows: Row[] = [["Ø", "len", (c.radius ?? 0) * 2], gapRow, names];
      return smart(line(c.center, foot), "Centre to line", c.center.distanceTo(foot), "len", rows, "", legs(c.center, foot));
    }
  }

  const da = directionOf(v, A), db = directionOf(v, B);
  const lineEdge = (e: Entity) => e.kind === "edge" && e.edge!.type === "line";
  if (da && db) {
    const raw = da.v.angleTo(db.v), acute = Math.min(raw, Math.PI - raw);
    const parallel = da.kind === db.kind ? acute < 1e-6 : Math.abs(acute - Math.PI / 2) < 1e-6;
    if (parallel) {
      // Plane–plane and line–plane use the plane normal; line–line the common perpendicular.
      const n = da.kind === "plane" ? da.v : db.kind === "plane" ? db.v : null;
      const pa = A.point, pb = B.point;
      const w = pb.clone().sub(pa);
      const off = n ? n.clone().multiplyScalar(w.dot(n)) : w.clone().addScaledVector(da.v, -w.dot(da.v));
      const dist = off.length();
      const title = da.kind === "plane" && db.kind === "plane" ? "Parallel faces" : da.kind === "line" && db.kind === "line" ? "Parallel lines" : "Parallel to the face";
      // Two straight edges side by side: how far one is slid along the other (midpoint to midpoint).
      const align: Row[] = lineEdge(A) && lineEdge(B)
        ? [["Alignment offset", "len", Math.abs(v.toWorld(B.part, B.edge!.mid).sub(v.toWorld(A.part, A.edge!.mid)).dot(da.v))]]
        : [];
      if (dist > tol) {
        const rows: Row[] = [["Normal distance", "len", dist], ...align];
        if (Math.abs(sd.d - dist) > 1e-6) rows.push(gapRow);
        rows.push(names);
        return smart(line(pa, pa.clone().add(off)), title, dist, "len", rows);
      }
      // Coplanar / collinear: what is left is how far apart they sit.
      const rows: Row[] = [["Plane gap", "len", 0], ...align, ...deltas(sd.a, sd.b), names];
      return smart(line(sd.a, sd.b), da.kind === "plane" && db.kind === "plane" ? "Coplanar faces" : "Collinear", sd.d, "len", rows);
    }
    let geo = measure(v, "angle", [A, B], color);
    const rows: Row[] = [["Supplement", "ang", Math.PI - geo.value], ["Mode", "text", String(geo.data.mode)]];
    if (lineEdge(A) && lineEdge(B)) {
      // Closest points of the two infinite lines: they meet (on the edges or on their extensions) or pass skew.
      const p1 = v.toWorld(A.part, A.edge!.start), p2 = v.toWorld(B.part, B.edge!.start);
      const d1 = da.v, d2 = db.v, r = p1.clone().sub(p2);
      const b = d1.dot(d2), c = d1.dot(r), f = d2.dot(r), den = 1 - b * b;
      const s = (b * f - c) / den, t = (f - b * c) / den;
      const q1 = p1.clone().addScaledVector(d1, s), q2 = p2.clone().addScaledVector(d2, t);
      const skew = q1.distanceTo(q2);
      if (skew < tol) {
        const X = mid(q1, q2);
        const real = s >= -tol && s <= A.edge!.length + tol && t >= -tol && t <= B.edge!.length + tol;
        rows.push(["Intersection", "pos", v3(X)], ["Intersection is", "text", real ? "on both edges" : "on the extension (virtual)"]);
        const ma = v.toWorld(A.part, A.edge!.mid), mb = v.toWorld(B.part, B.edge!.mid);
        if (X.distanceTo(ma) < 20 * v.modelSize && X.distanceTo(mb) < 20 * v.modelSize) {
          geo = { ...geo, points: [v3(ma), v3(X), v3(mb)], segments: [[0, 1], [1, 2]], labelAt: v3(X) };
        }
      } else {
        rows.push(["Skew distance (lines)", "len", skew]);
      }
    } else if (da.kind === "plane" && db.kind === "plane" && A.kind === "face" && B.kind === "face") {
      // Two planes meet in a line: its direction and the point on it nearest the picks.
      const dir = da.v.clone().cross(db.v).normalize();
      const m = new THREE.Matrix3().set(da.v.x, da.v.y, da.v.z, db.v.x, db.v.y, db.v.z, dir.x, dir.y, dir.z);
      const rhs = new THREE.Vector3(da.v.dot(A.point), db.v.dot(B.point), dir.dot(mid(A.point, B.point)));
      const X = rhs.applyMatrix3(m.invert());
      rows.push(["Intersection line", "dir", v3(dir)], ["Through", "pos", v3(X)]);
    }
    rows.push(gapRow, names);
    return smart(geo, "Angle", geo.value, "ang", rows);
  }

  const rows: Row[] = [...deltas(sd.a, sd.b)];
  const c = ca ?? cb, p = A.kind === "point" ? A.point : B.kind === "point" ? B.point : null;
  if (c && p) {
    rows.push(["To centre", "len", p.distanceTo(c.center)]);
    if (c.axis) {
      const w = p.clone().sub(c.center);
      rows.push(["To axis", "len", w.addScaledVector(c.axis, -w.dot(c.axis)).length()]);
    }
  }
  rows.push(names);
  const both = A.kind === "point" && B.kind === "point";
  return smart(line(sd.a, sd.b), both ? "Distance" : "Shortest distance", sd.d, "len", rows, "", legs(sd.a, sd.b));
}
