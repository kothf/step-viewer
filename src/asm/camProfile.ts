// Cams for the cam follower mate (FR-MMT-005): an extruded cam (a face, or faces tangent to each other, all
// square to a flat end face) read as a closed profile in the plane of that end face. A cam that is one cylinder
// keeps its exact circle; any other profile is its end edges' polyline smoothed by a centripetal Catmull-Rom
// spline (pathCurve.ts), dense enough to follow a B-spline edge drawn at the fine mesh within about 1e-3 of the
// cam's size. The follower stays on the profile: a point on it, a roller's axis at its radius outside, a flat face
// touching it. Queries take points in the cam's part coordinates.
import type { PartData } from "../topology";
import type { V3 } from "../model/types";
import { chainPolylines, makePath } from "./pathCurve";

export interface CamProfile {
  /** A point on the profile's plane, the extrusion direction (unit) and two unit axes in the plane. */
  o: V3; d: V3; u: V3; v: V3;
  /** The cam's extent along d from o (mm), to say when a follower runs off it (E-MMT-CAMOFF). */
  h0: number; h1: number;
  /** An exact circle (centre in u, v and radius) when the cam is one cylinder. */
  circle?: { x: number; y: number; r: number };
  /** Otherwise a dense closed loop x, y in u, v. */
  poly?: Float64Array;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Two unit axes square to d. */
export function planeAxes(d: V3): [V3, V3] {
  const a: V3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  const u = unit(cross(d, a));
  return [u, cross(d, u)];
}

/** A point in the cam's own coordinates: x, y in its plane and h along d. */
export function camLocal(c: CamProfile, q: V3): { x: number; y: number; h: number } {
  const w = sub(q, c.o);
  return { x: dot(w, c.u), y: dot(w, c.v), h: dot(w, c.d) };
}

/** Signed distance from (x, y) to the profile (outside positive) and the nearest profile point. */
export function camDistance(c: CamProfile, x: number, y: number): { sd: number; px: number; py: number } {
  if (c.circle) {
    const dx = x - c.circle.x, dy = y - c.circle.y, l = Math.hypot(dx, dy) || 1e-12;
    return { sd: l - c.circle.r, px: c.circle.x + (dx / l) * c.circle.r, py: c.circle.y + (dy / l) * c.circle.r };
  }
  const P = c.poly!, n = P.length / 2;
  let best = Infinity, bx = 0, by = 0, inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = P[2 * j], ay = P[2 * j + 1], ex = P[2 * i] - ax, ey = P[2 * i + 1] - ay;
    // Even-odd crossing count of the ray +x.
    if ((ay > y) !== (P[2 * i + 1] > y) && x < ax + ((y - ay) * ex) / ey) inside = !inside;
    const ll = ex * ex + ey * ey;
    let t = ll > 0 ? ((x - ax) * ex + (y - ay) * ey) / ll : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const qx = ax + ex * t, qy = ay + ey * t, d2 = (x - qx) ** 2 + (y - qy) ** 2;
    if (d2 < best) { best = d2; bx = qx; by = qy; }
  }
  return { sd: (inside ? -1 : 1) * Math.sqrt(best), px: bx, py: by };
}

/** The least value of (nx, ny) · q over the profile (where a flat follower facing +n touches it). */
export function camLow(c: CamProfile, nx: number, ny: number): number {
  const l = Math.hypot(nx, ny) || 1, ux = nx / l, uy = ny / l;
  if (c.circle) return c.circle.x * ux + c.circle.y * uy - c.circle.r;
  const P = c.poly!;
  let lo = Infinity, k = 0;
  for (let i = 0; i < P.length; i += 2) { const s = P[i] * ux + P[i + 1] * uy; if (s < lo) { lo = s; k = i; } }
  // A parabola through the lowest sample and its neighbours: the dense loop's chords cut a little off a round tip.
  const n = P.length / 2, i0 = k / 2, a = P[((i0 + n - 1) % n) * 2] * ux + P[((i0 + n - 1) % n) * 2 + 1] * uy, b = P[((i0 + 1) % n) * 2] * ux + P[((i0 + 1) % n) * 2 + 1] * uy;
  const den = a - 2 * lo + b;
  return den > 1e-15 ? lo - ((a - b) * (a - b)) / (8 * den) : lo;
}

/** The profile's points (x, y) for drawing: the circle sampled, or the loop. */
export function camLoop(c: CamProfile, n = 96): number[] {
  if (c.poly) return [...c.poly];
  const o: number[] = [];
  for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n; o.push(c.circle!.x + c.circle!.r * Math.cos(a), c.circle!.y + c.circle!.r * Math.sin(a)); }
  return o;
}

// ---------- references `@c:<face>|<face>…` ----------

export const camRef = (faces: Iterable<string>) => `@c:${[...new Set(faces)].sort().join("|")}`;

/** The cam reference of face `j`: it and the faces tangent to it across shared edges, or null when it is no cam side. */
export function camRefOf(d: PartData, names: string[], j: number): string | null {
  const f = d.faces[j];
  if (!f || !names[j] || f.type === "plane") return null;
  const set = new Set([j]), todo = [j];
  while (todo.length) {
    const k = todo.pop()!;
    for (const ei of d.faces[k].edges) {
      const e = d.edges[ei];
      if (!e?.tangent || e.faces[0] === e.faces[1]) continue;
      const o = e.faces[0] === k ? e.faces[1] : e.faces[0];
      if (set.has(o) || !names[o]) continue;
      set.add(o); todo.push(o);
      if (set.size > 64) return null;
    }
  }
  const key = camRef([...set].map(i => names[i]));
  return camGeoOf(d, names, key, q => q) ? key : null;
}

/**
 * A cam reference's profile in part coordinates (`pt` maps the shown mesh to them), or null when the faces are
 * gone or are not an extrusion with a flat end face square to them.
 */
export function camGeoOf(d: PartData, names: string[], key: string, pt: (p: V3) => V3): CamProfile | null {
  if (!key.startsWith("@c:")) return null;
  const want = new Set(key.slice(3).split("|"));
  const idx: number[] = [];
  d.faces.forEach((f, j) => { if (want.has(names[j])) idx.push(j); });
  if (!idx.length || idx.length < want.size) return null;
  const inSet = new Set(idx);
  const P = d.positions, I = d.index;
  const vert = (v: number): V3 => pt([P[3 * v], P[3 * v + 1], P[3 * v + 2]]);
  // The end face: a flat neighbour across a sharp edge, square to every side face's triangles.
  const normals: V3[] = [];
  for (const j of idx) {
    const f = d.faces[j];
    for (let tr = f.triStart; tr < f.triStart + f.triCount; tr++) {
      const a = vert(I[3 * tr]), b = vert(I[3 * tr + 1]), c = vert(I[3 * tr + 2]), n = cross(sub(b, a), sub(c, a));
      if (Math.hypot(n[0], n[1], n[2]) > 1e-12) normals.push(unit(n));
    }
  }
  let cap = -1, dir: V3 = [0, 0, 1], capP: V3 = [0, 0, 0];
  for (const j of idx) for (const ei of d.faces[j].edges) {
    const e = d.edges[ei], o = e ? (inSet.has(e.faces[0]) ? e.faces[1] : e.faces[0]) : -1;
    if (o < 0 || inSet.has(o) || cap >= 0) continue;
    const of = d.faces[o];
    if (of?.type !== "plane" || !of.normal) continue;
    const n = unit(sub(pt(of.normal), pt([0, 0, 0])));
    if (normals.every(m => Math.abs(dot(m, n)) < 0.02)) { cap = o; dir = n; capP = pt(of.centroid); }
  }
  if (cap < 0) return null;
  // The end edges between the sides and that face, chained into one closed loop.
  const lines: V3[][] = [];
  for (const e of d.edges) {
    if (!((inSet.has(e.faces[0]) && e.faces[1] === cap) || (inSet.has(e.faces[1]) && e.faces[0] === cap))) continue;
    const q: V3[] = [];
    for (let i = 0; i + 2 < e.pts.length; i += 3) q.push(pt([e.pts[i], e.pts[i + 1], e.pts[i + 2]]));
    if (e.closed && q.length > 2) q.push(q[0]);
    if (q.length >= 2) lines.push(q);
  }
  const ordered = orderLines(lines);
  if (!ordered) return null;
  const size = Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]) || 1;
  const ch = chainPolylines(ordered, size * 1e-4);
  if (!ch || !ch.closed || ch.pts.length < 3) return null;
  const [u, v] = planeAxes(dir);
  const o = capP;
  // Heights of the side faces along d.
  let h0 = Infinity, h1 = -Infinity;
  for (const j of idx) {
    const f = d.faces[j];
    for (let k = f.triStart * 3; k < (f.triStart + f.triCount) * 3; k++) { const h = dot(sub(vert(I[k]), o), dir); if (h < h0) h0 = h; if (h > h1) h1 = h; }
  }
  const cam: CamProfile = { o, d: dir, u, v, h0, h1 };
  // One cylinder (or several of one circle) along d: the exact circle.
  const cyl = idx.map(j => d.faces[j]);
  if (cyl.every(f => f.type === "cylinder" && f.axis && f.radius)) {
    const c0 = pt(cyl[0].center), r = cyl[0].radius!, a0 = unit(sub(pt(cyl[0].axis!), pt([0, 0, 0])));
    const same = cyl.every(f => Math.abs(f.radius! - r) < 1e-6 * size && Math.abs(Math.abs(dot(unit(sub(pt(f.axis!), pt([0, 0, 0]))), dir)) - 1) < 1e-6
      && Math.hypot(...(cross(sub(pt(f.center), c0), dir) as [number, number, number])) < 1e-6 * size);
    if (same && Math.abs(Math.abs(dot(a0, dir)) - 1) < 1e-6) { const w = sub(c0, o); cam.circle = { x: dot(w, u), y: dot(w, v), r }; return cam; }
  }
  const path = makePath(ch.pts, true), Q = path.pts, out = new Float64Array((Q.length / 3 - 1) * 2);
  for (let i = 0; i + 1 < Q.length / 3; i++) { const w = sub([Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]], o); out[2 * i] = dot(w, u); out[2 * i + 1] = dot(w, v); }
  cam.poly = out;
  return cam;
}

/** Puts unordered polylines into an order where each starts or ends at the previous one's free end. */
function orderLines(lines: V3[][]): V3[][] | null {
  if (!lines.length) return null;
  const d = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const left = lines.slice(1), out = [lines[0]];
  let a = lines[0][0], b = lines[0][lines[0].length - 1];
  while (left.length) {
    let best = -1, far = Infinity, atA = false;
    left.forEach((l, i) => {
      for (const [p, isA] of [[a, true], [b, false]] as [V3, boolean][]) {
        const dd = Math.min(d(p, l[0]), d(p, l[l.length - 1]));
        if (dd < far) { far = dd; best = i; atA = isA; }
      }
    });
    const l = left.splice(best, 1)[0];
    if (atA) { out.unshift(l); a = d(a, l[0]) < d(a, l[l.length - 1]) ? l[l.length - 1] : l[0]; }
    else { out.push(l); b = d(b, l[0]) < d(b, l[l.length - 1]) ? l[l.length - 1] : l[0]; }
  }
  return out;
}

/** A cam given straight from a 2D loop (tests, benches): extruded along d from o between h0 and h1. */
export function camFromLoop(o: V3, d: V3, pts: [number, number][], h0: number, h1: number): CamProfile {
  const [u, v] = planeAxes(d);
  const P3: V3[] = pts.map(([x, y]) => [o[0] + u[0] * x + v[0] * y, o[1] + u[1] * x + v[1] * y, o[2] + u[2] * x + v[2] * y]);
  const path = makePath(P3, true), Q = path.pts, out = new Float64Array((Q.length / 3 - 1) * 2);
  for (let i = 0; i + 1 < Q.length / 3; i++) { const w = sub([Q[3 * i], Q[3 * i + 1], Q[3 * i + 2]], o); out[2 * i] = dot(w, u); out[2 * i + 1] = dot(w, v); }
  return { o, d: unit(d), u, v, h0, h1, poly: out };
}
