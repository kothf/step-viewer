// Marks drawn on the model for the assistant (docs/FRS-ai.md 7.4, AIV2): circles, lines, rectangles and free strokes
// on faces, and numbered points clicked one after another (7.6, AIV3).
// A lasso (7.12, AIV6): a loop drawn on the screen round part of the model; the faces seen inside it are the region.
// A picture (7.14, AIV7): a photo or sketch the user dropped on a face, sent with the request as an image.
// Pure: the numbers that go with a request and that `mc.marks()` gives a script.
import type { V3 } from "../../model/types";
import { pointInPoly } from "../../boxSelect";

export type MarkKind = "point" | "circle" | "line" | "rect" | "stroke" | "region" | "picture";

/** A face inside a lasso and its share of what the lasso saw (0..1). */
export interface RegionFace { face: string; feature: string | null; share: number }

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
  /** The outward face normal, part coordinates (points, and circles/rectangles on a curved face). */
  normal?: V3;
  /** A region's faces, the largest share first (regions only). */
  faces?: RegionFace[];
  /** A region's box, part coordinates: [min, max] (regions only). */
  box?: [V3, V3];
  /** A picture mark's image: its number among the request's dropped pictures (1-based), its file name and the
   *  pixel size sent (pictures only). The image itself goes with the request, never in the mark. */
  picture?: { image: number; name: string; w: number; h: number };
  points: V3[];
}

/** At most this many pictures go with one request. */
export const MAX_PICTURES = 4;

/** A region lists at most this many faces. */
export const REGION_FACES = 24;

/** One spot of the model seen inside a lasso. */
export interface RegionHit { face: string; feature: string | null; flat: boolean; p: V3 }

/** The region a lasso took from the spots seen inside it: faces by share (spots on them), the middle of the spots
 *  and their box. `face`/`feature` = the face with the largest share; `flat` when every spot is on that one flat face.
 *  null with no spots. */
export function regionMark(n: number, hits: RegionHit[]): Mark | null {
  if (!hits.length) return null;
  const count = new Map<string, { feature: string | null; k: number; flat: boolean }>();
  const lo: V3 = [Infinity, Infinity, Infinity], hi: V3 = [-Infinity, -Infinity, -Infinity], c: V3 = [0, 0, 0];
  for (const h of hits) {
    const e = count.get(h.face);
    if (e) e.k++; else count.set(h.face, { feature: h.feature, k: 1, flat: h.flat });
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], h.p[i]); hi[i] = Math.max(hi[i], h.p[i]); c[i] += h.p[i] / hits.length; }
  }
  const faces = [...count].map(([face, e]) => ({ face, feature: e.feature, share: e.k / hits.length, flat: e.flat }))
    .sort((a, b) => b.share - a.share || (a.face < b.face ? -1 : 1));
  const top = faces[0];
  return {
    n, kind: "region", face: top.face, feature: top.feature, flat: faces.length === 1 && top.flat,
    faces: faces.slice(0, REGION_FACES).map(f => ({ face: f.face, feature: f.feature, share: Math.round(f.share * 100) / 100 })),
    box: [r1v(lo), r1v(hi)], points: [r1v(c)],
  };
}

/** The features a region touches, the largest share first ("Base, Upright"). */
export function regionFeatures(m: Mark): string[] {
  return [...new Set((m.faces ?? []).map(f => f.feature ?? f.face).filter(Boolean))];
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
/** A direction as a unit vector to three decimals. */
const r3v = (a: V3): V3 => { const n = unit(a); return [Math.round(n[0] * 1000) / 1000 || 0, Math.round(n[1] * 1000) / 1000 || 0, Math.round(n[2] * 1000) / 1000 || 0]; };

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

/** A picture dropped on the model: a point mark that carries which attached image it is. */
export function pictureMark(on: On, f: Frame | null, p: V3, n: V3, pic: { image: number; name: string; w: number; h: number }): Mark {
  return { ...pointMark(on, f, p, n), kind: "picture", picture: { ...pic, name: pic.name.slice(0, 80) } };
}

/** Number the picture marks 1, 2, … in mark order (after one is removed). */
export function renumberPictures(marks: Mark[]): Mark[] {
  let k = 0;
  return marks.map(m => m.kind === "picture" && m.picture ? { ...m, picture: { ...m.picture, image: ++k } } : m);
}

/** How many marks are points, and the faces they are on (for "3 points on Base"). */
export function pointCount(marks: Mark[]) {
  const pts = marks.filter(m => m.kind === "point");
  return { n: pts.length, all: pts.length === marks.length, faces: [...new Set(pts.map(m => m.feature ?? m.face))] };
}

/** A circle from its centre and a point on its rim, both on the face (carried onto its plane). */
export function circleMark(on: On, f: Frame, c: V3, rim: V3, flat = true): Mark {
  const a = toUV(f, c), b = toUV(f, rim), r = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const at: [number, number] = [r1(a[0]), r1(a[1])];
  const pts: V3[] = [];
  for (let k = 0; k < 4; k++) { const t = k * Math.PI / 2; pts.push(r1v(fromUV(f, a[0] + r * Math.cos(t), a[1] + r * Math.sin(t)))); }
  // On a curved face `f` is the plane touching it at the centre: no sketch can take its coordinates, so only the
  // size, the 3D points and the normal go out.
  if (!flat) return { ...on, kind: "circle", flat: false, r: r1(r), normal: r3v(f.n), points: [r1v(fromUV(f, a[0], a[1])), ...pts] };
  return { ...on, kind: "circle", flat: true, at, r: r1(r), uv: [at], points: [r1v(fromUV(f, a[0], a[1])), ...pts] };
}

/** A rectangle between two corners, its sides along the face frame's axes. */
export function rectMark(on: On, f: Frame, p: V3, q: V3, flat = true): Mark {
  const a = toUV(f, p), b = toUV(f, q);
  const u0 = Math.min(a[0], b[0]), u1 = Math.max(a[0], b[0]), v0 = Math.min(a[1], b[1]), v1 = Math.max(a[1], b[1]);
  const uv: [number, number][] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => [r1(u), r1(v)]);
  if (!flat) return { ...on, kind: "rect", flat: false, w: r1(u1 - u0), h: r1(v1 - v0), normal: r3v(f.n), points: uv.map(([u, v]) => r1v(fromUV(f, u, v))) };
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
    "Each mark lies on the face named in `face`. A picture mark (kind \"picture\") is a photo or sketch the user dropped on that face as a reference: it is attached to this message as image `picture.image` (counted among the dropped pictures, after the picture of the view when one is sent), `points[0]`/`at` is where it was dropped and `normal` the face's outward normal; read sizes, shapes and text from it when the user asks (\"make this\", \"like the photo\"), and say what you took from it. A region mark (kind \"region\") is a loop the user drew round part of the model: `faces` are the faces seen inside it with their share of the area (largest first; `face` is the largest), `box` its [min, max] corners and `points[0]` its middle, part coordinates; \"this area\" or \"round these\" means all of its faces, e.g. a fillet on the edges between them or a shell, colour or check of just those faces. A point mark (kind \"point\") is one spot the user clicked, in order: \"here, here and here\" means the point marks by number, one item per point (a hole, a boss, a fastener…); `normal` is the face's outward normal there. For a flat face (flat: true), `at` (centre, or the point), `r` (circle radius), `w`/`h` (rectangle width along the sketch X and height along Y) and `uv` (points) are in that face's sketch frame: " +
    "the frame `p.sketch({ face: mark.face })` uses, so a sketch on that face can take them as they are. A circle or rectangle drawn on a curved face (flat: false) lies in the plane touching the face where it was started: it has no `at`/`uv`, only `r` or `w`/`h`, `normal` (the face's outward normal there) and `points` (circle: centre, then four rim points; rectangle: its corners); never sketch on that face with it, use a plane or a hole at `points[0]` along `normal` instead. `points` are part coordinates (mm). The marks are rough hints drawn by hand: round to sensible sizes unless the user gives exact ones. " +
    "When the request holds [#n], the user spoke it while making mark n: [#n] stands right after the words said at that moment, so \"a hole here [#1] and a slot here [#2]\" means the hole at mark 1 and the slot at mark 2. " +
    "In the script, mc.marks() returns the same list, e.g. `const m = mc.marks()[0]; const k = p.sketch({ face: m.face }); k.circle(m.at[0], m.at[1], m.r);` or, for points on one flat face, `const ps = mc.marks().filter(m => m.kind === \"point\"); const k = p.sketch({ face: ps[0].face }); for (const m of ps) k.circle(m.at[0], m.at[1], 3);`.";
}

/** "Ø6 mm" / "10 × 6 mm" / "" for the screen-reader label of a mark. */
export function markSize(m: Mark): string {
  if (m.kind === "region" || m.kind === "picture") return "";
  if (m.kind === "circle" && m.r != null) return `Ø${r1(2 * m.r)} mm`;
  if (m.kind === "rect" && m.w != null && m.h != null) return `${m.w} × ${m.h} mm`;
  if (m.points.length >= 2) {
    let l = 0;
    for (let i = 1; i < m.points.length; i++) { const d = sub(m.points[i], m.points[i - 1]); l += Math.hypot(d[0], d[1], d[2]); }
    return `${r1(l)} mm`;
  }
  return "";
}

/** A lasso smaller than this on screen (px²) is a slip, not a loop. */
export const LASSO_MIN_AREA = 150;
/** At most this many rays look inside a lasso. */
export const LASSO_RAYS = 4000;

/** The area of a closed screen loop (flat x, y pairs), px². */
export function loopArea(pts: ArrayLike<number>): number {
  let a = 0;
  const n = pts.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) a += pts[j * 2] * pts[i * 2 + 1] - pts[i * 2] * pts[j * 2 + 1];
  return Math.abs(a) / 2;
}

/** Screen spots inside a loop on an even grid, at most about `max` of them (flat x, y pairs). */
export function lassoSpots(pts: ArrayLike<number>, max = LASSO_RAYS): number[] {
  const n = pts.length / 2;
  if (n < 3) return [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { x0 = Math.min(x0, pts[i * 2]); x1 = Math.max(x1, pts[i * 2]); y0 = Math.min(y0, pts[i * 2 + 1]); y1 = Math.max(y1, pts[i * 2 + 1]); }
  const step = Math.max(2, Math.sqrt(Math.max(loopArea(pts), 1) / max));
  const out: number[] = [];
  for (let y = y0 + step / 2; y < y1; y += step)
    for (let x = x0 + step / 2; x < x1; x += step) if (pointInPoly(pts, x, y)) out.push(x, y);
  return out;
}
