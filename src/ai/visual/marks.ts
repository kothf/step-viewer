// Marks drawn on the model for the assistant (docs/FRS-ai.md 7.4, AIV2): circles, lines, rectangles and free strokes
// on faces, and numbered points clicked one after another (7.6, AIV3).
// Pure: the numbers that go with a request and that `mc.marks()` gives a script.
import type { V3 } from "../../model/types";

export type MarkKind = "point" | "circle" | "line" | "rect" | "stroke";

/** A mark as the request and the script get it. `at`, `r`, `w`, `h` and `uv` are in the face's sketch frame
 *  (flat faces only); `points` are part coordinates, mm. */
export interface Mark {
  n: number;
  kind: MarkKind;
  face: string;
  feature: string | null;
  flat: boolean;
  at?: [number, number];
  r?: number;
  w?: number;
  h?: number;
  uv?: [number, number][];
  /** A point's outward face normal, part coordinates (points only). */
  normal?: V3;
  points: V3[];
}

export interface Frame { o: V3; x: V3; y: V3; n: V3 }

/** Free strokes keep at most this many points. */
export const STROKE_MAX = 32;

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** 0.1 mm, and no "-0". */
const r1 = (v: number) => { const x = Math.round(v * 10) / 10; return x === 0 ? 0 : x; };
const r1v = (a: V3): V3 => [r1(a[0]), r1(a[1]), r1(a[2])];

/** The sketch frame of a flat face with outward normal `n` through `p`: what `p.sketch({ face })` uses (the kernel's
 *  `planeFrame` with `ax: 1`): X = the part's X laid onto the face (its Y on a face square to X), origin = the part
 *  origin carried onto the plane. */
export function faceFrame(n: V3, p: V3): Frame {
  n = unit(n);
  const px: V3 = Math.abs(n[0]) > 0.99 ? [0, 1, 0] : [1, 0, 0];
  const x = unit(add(px, mul(n, -dot(px, n))));
  return { o: mul(n, dot(p, n)), x, y: cross(n, x), n };
}

/** A part point in the face frame (u, v). */
export const toUV = (f: Frame, p: V3): [number, number] => { const d = sub(p, f.o); return [dot(d, f.x), dot(d, f.y)]; };
/** A face-frame point back in part coordinates. */
export const fromUV = (f: Frame, u: number, v: number): V3 => add(f.o, add(mul(f.x, u), mul(f.y, v)));
/** A part point carried onto the face's plane. */
export const onPlane = (f: Frame, p: V3): V3 => sub(p, mul(f.n, dot(sub(p, f.o), f.n)));

interface On { face: string; feature: string | null; n: number }

/** A point clicked on the model; `n` = the face's outward normal there. On a flat face `at` is in its sketch frame. */
export function pointMark(on: On, f: Frame | null, p: V3, n: V3): Mark {
  const q = f ? onPlane(f, p) : p, nn = unit(n);
  const at = f ? toUV(f, q) : null;
  return {
    ...on, kind: "point", flat: !!f, ...(at ? { at: [r1(at[0]), r1(at[1])] as [number, number] } : {}),
    normal: [Math.round(nn[0] * 1000) / 1000 || 0, Math.round(nn[1] * 1000) / 1000 || 0, Math.round(nn[2] * 1000) / 1000 || 0], points: [r1v(q)],
  };
}

/** How many marks are points, and the faces they are on (for "3 points on Base"). */
export function pointCount(marks: Mark[]) {
  const pts = marks.filter(m => m.kind === "point");
  return { n: pts.length, all: pts.length === marks.length, faces: [...new Set(pts.map(m => m.feature ?? m.face))] };
}

/** A circle from its centre and a point on its rim, both on the face (carried onto its plane). */
export function circleMark(on: On, f: Frame, c: V3, rim: V3): Mark {
  const a = toUV(f, c), b = toUV(f, rim), r = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at: [number, number] = [r1(a[0]), r1(a[1])];
  const pts: V3[] = [];
  for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2; pts.push(r1v(fromUV(f, a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)))); }
  return { ...on, kind: "circle", flat: true, at, r: r1(r), uv: [at], points: [r1v(fromUV(f, a[0], a[1])), ...pts] };
}

/** A rectangle between two corners, its sides along the face frame's axes. */
export function rectMark(on: On, f: Frame, p: V3, q: V3): Mark {
  const a = toUV(f, p), b = toUV(f, q);
  const u0 = Math.min(a[0], b[0]), u1 = Math.max(a[0], b[0]), v0 = Math.min(a[1], b[1]), v1 = Math.max(a[1], b[1]);
  const uv: [number, number][] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [r1(u), r1(v)]);
  return {
    ...on, kind: "rect", flat: true, at: [r1((u0 + u1) / 2), r1((v0 + v1) / 2)], w: r1(u1 - u0), h: r1(v1 - v0), uv,
    points: uv.map(([u, v]) => r1v(fromUV(f, u, v))),
  };
}

/** A line between two points on the model (in the face plane when `f` is given). */
export function lineMark(on: On, f: Frame | null, p: V3, q: V3): Mark {
  const pts = [p, q].map(x => (f ? onPlane(f, x) : x));
  return { ...on, kind: "line", flat: !!f, ...(f ? { uv: pts.map(x => toUV(f, x)).map(([u, v]) => [r1(u), r1(v)] as [number, number]) } : {}), points: pts.map(r1v) };
}

/** A free stroke along the pointer, thinned to at most `STROKE_MAX` points. */
export function strokeMark(on: On, f: Frame | null, pts: V3[]): Mark {
  const kept = thin(f ? pts.map(x => onPlane(f, x)) : pts, STROKE_MAX);
  return { ...on, kind: "stroke", flat: !!f, ...(f ? { uv: kept.map(x => toUV(f, x)).map(([u, v]) => [r1(u), r1(v)] as [number, number]) } : {}), points: kept.map(r1v) };
}

const segDist = (p: V3, a: V3, b: V3) => {
  const ab = sub(b, a), l2 = dot(ab, ab), t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0;
  const d = sub(p, add(a, mul(ab, t)));
  return Math.hypot(d[0], d[1], d[2]);
};

/** Douglas–Peucker down to at most `max` points: the point farthest from the kept polyline goes in next. */
export function thin(pts: V3[], max: number): V3[] {
  if (pts.length <= max) return pts.slice();
  const keep = new Set([0, pts.length - 1]);
  while (keep.size < max) {
    const ks = [...keep].sort((a, b) => a - b);
    let best = -1, bestD = -1;
    for (let s = 0; s + 1 < ks.length; s++) {
      const a = ks[s], b = ks[s + 1];
      for (let i = a + 1; i < b; i++) { const d = segDist(pts[i], pts[a], pts[b]); if (d > bestD) { bestD = d; best = i; } }
    }
    if (best < 0 || bestD <= 1e-6) break;
    keep.add(best);
  }
  return [...keep].sort((a, b) => a - b).map(i => pts[i]);
}

/** The marks part of the system message; "" with none. */
export function marksText(marks: Mark[]): string {
  if (!marks.length) return "";
  return `\n\nMarked on the model by the user (when they say "here", "this", "along this", "these", they mean these marks, by number):\n${JSON.stringify(marks)}\n` +
    "Each mark lies on the face named in `face`. A point mark (kind \"point\") is one spot the user clicked, in order: \"here, here and here\" means the point marks by number, one item per point (a hole, a boss, a fastener…); `normal` is the face's outward normal there. For a flat face (flat: true), `at` (centre, or the point), `r` (circle radius), `w`/`h` (rectangle width along the sketch X and height along Y) and `uv` (points) are in that face's sketch frame: " +
    "the frame `p.sketch({ face: mark.face })` uses, so a sketch on that face can take them as they are. `points` are part coordinates (mm). The marks are rough hints drawn by hand: round to sensible sizes unless the user gives exact ones. " +
    "In the script, mc.marks() returns the same list, e.g. `const m = mc.marks()[0]; const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], m.r);` or, for points on one flat face, `const ps = mc.marks().filter(m => m.kind === \"point\"); const k = p.sketch({ face: ps[0].face }); for (const m of ps) k.circle(m.at[0], m.at[1], 3);`.";
}

/** "Ø6 mm" / "10 × 6 mm" / "" for the screen-reader label of a mark. */
export function markSize(m: Mark): string {
  if (m.kind === "circle" && m.r != null) return `Ø${r1(2 * m.r)} mm`;
  if (m.kind === "rect" && m.w != null && m.h != null) return `${m.w} × ${m.h} mm`;
  if (m.points.length >= 2) {
    let l = 0;
    for (let i = 1; i < m.points.length; i++) { const d = sub(m.points[i], m.points[i - 1]); l += Math.hypot(d[0], d[1], d[2]); }
    return `${r1(l)} mm`;
  }
  return "";
}
