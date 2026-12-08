// Mate references beside faces (FR-MATE-001): straight and circular edges, vertices, cones, spheres and a
// component's own origin planes, axes and point. A reference is stored as a MateRef's `face` string, so files
// keep their shape: a face name, `@e:<face>|<face>` (an edge by the faces it joins), `@v:<faces>` (a vertex by
// the faces meeting there) or `@o:XY|YZ|ZX|X|Y|Z|O` (the part's origin).
import type { PartData } from "../topology";
import type { Geo } from "./solver";
import type { V3 } from "../model/types";
import { chainPolylines, makePath } from "./pathCurve";

export const ORIGIN_REFS = ["XY", "YZ", "ZX", "X", "Y", "Z", "O"] as const;
export type OriginRef = (typeof ORIGIN_REFS)[number];

/** The part's origin entity as mate geometry (part coordinates). */
export function originGeo(k: OriginRef): Geo {
  const o: V3 = [0, 0, 0];
  switch (k) {
    case "XY": return { k: "plane", p: o, n: [0, 0, 1] };
    case "YZ": return { k: "plane", p: o, n: [1, 0, 0] };
    case "ZX": return { k: "plane", p: o, n: [0, 1, 0] };
    case "X": return { k: "axis", p: o, d: [1, 0, 0], r: 0 };
    case "Y": return { k: "axis", p: o, d: [0, 1, 0], r: 0 };
    case "Z": return { k: "axis", p: o, d: [0, 0, 1], r: 0 };
    default: return { k: "point", p: o, r: 0 };
  }
}

export type RefKind = "face" | "edge" | "vertex" | "origin" | "path";
export const refKind = (face: string): RefKind => (face.startsWith("@p:") ? "path" : face.startsWith("@e:") ? "edge" : face.startsWith("@v:") ? "vertex" : face.startsWith("@o:") ? "origin" : "face");
export const originOf = (face: string): OriginRef | null => (face.startsWith("@o:") && (ORIGIN_REFS as readonly string[]).includes(face.slice(3)) ? (face.slice(3) as OriginRef) : null);
export const edgeRef = (a: string, b: string) => `@e:${[a, b].sort().join("|")}`;
export const vertexRef = (faces: Iterable<string>) => `@v:${[...new Set(faces)].sort().join("|")}`;

const unit = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/**
 * Every reference of a part with its geometry, mapped into part coordinates by `pt`/`dir` (the shown mesh is
 * placed by its component). Faces: planes, cylinders, cones (their axis), spheres (centre and radius). Edges:
 * straight ones as lines, circles and arcs as circles. Vertices: the ends of edges, by the faces meeting there.
 * Edge and vertex keys that come out twice (two edges between the same faces) keep the first.
 */
export function partRefs(d: PartData, names: string[], pt: (p: V3) => V3, dir: (v: V3) => V3): Map<string, Geo> {
  const m = new Map<string, Geo>();
  d.faces.forEach((f, j) => {
    const name = names[j];
    if (!name || m.has(name)) return;
    if (f.type === "plane" && f.normal) m.set(name, { k: "plane", p: pt(f.centroid), n: unit(dir(f.normal)) });
    else if (f.type === "cylinder" && f.axis) m.set(name, { k: "axis", p: pt(f.center), d: unit(dir(f.axis)), r: f.radius ?? 0 });
    else if (f.cone) m.set(name, { k: "axis", p: pt(f.cone.o), d: unit(dir(f.cone.a)), r: f.cone.r });
    else if (f.type === "sphere" && f.radius) m.set(name, { k: "point", p: pt(f.center), r: f.radius });
  });
  // Vertices: edge ends welded by place, with every face of the edges ending there.
  const size = Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]) || 1;
  const tol = size * 1e-6, cell = tol * 4;
  const ends = new Map<string, { p: V3; faces: Set<string> }[]>();
  const keyOf = (p: V3) => `${Math.round(p[0] / cell)},${Math.round(p[1] / cell)},${Math.round(p[2] / cell)}`;
  const endAt = (p: V3, fa: string, fb: string) => {
    const k = keyOf(p);
    let list = ends.get(k);
    if (!list) ends.set(k, (list = []));
    let e = list.find(x => Math.hypot(x.p[0] - p[0], x.p[1] - p[1], x.p[2] - p[2]) <= tol * 4);
    if (!e) list.push((e = { p, faces: new Set() }));
    e.faces.add(fa); e.faces.add(fb);
  };
  for (const e of d.edges) {
    const a = names[e.faces[0]], b = names[e.faces[1]];
    if (!a || !b || a === b) continue;
    const key = edgeRef(a, b);
    if (!m.has(key)) {
      if (e.type === "line" && e.dir) m.set(key, { k: "axis", p: pt(e.mid), d: unit(dir(e.dir)), r: 0 });
      else if ((e.type === "circle" || e.type === "arc") && e.center && e.axis && e.radius) m.set(key, { k: "axis", p: pt(e.center), d: unit(dir(e.axis)), r: e.radius, c: true });
    }
    if (!e.closed) { endAt(e.start, a, b); endAt(e.end, a, b); }
  }
  for (const list of ends.values()) for (const v of list) {
    if (v.faces.size < 3) continue;
    const key = vertexRef(v.faces);
    if (!m.has(key)) m.set(key, { k: "point", p: pt(v.p), r: 0 });
  }
  for (const k of ORIGIN_REFS) m.set(`@o:${k}`, originGeo(k));
  return m;
}

// Paths for the path mate (FR-MMT-004): `@p:<edge key>;<edge key>…` = model edges chained end to end, each named
// as an edge reference by the faces it joins. Picking one edge takes the edges that run on from it smoothly.

const PATH_TURN = Math.cos((10 * Math.PI) / 180);
const ptsOf = (e: PartData["edges"][number]): V3[] => { const q: V3[] = []; for (let i = 0; i + 2 < e.pts.length; i += 3) q.push([e.pts[i], e.pts[i + 1], e.pts[i + 2]]); return q; };
const dirAt = (q: V3[], end: boolean): V3 => {
  const a = end ? q[q.length - 2] : q[1], b = end ? q[q.length - 1] : q[0];
  return unit(end ? [b[0] - a[0], b[1] - a[1], b[2] - a[2]] : [a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
};

/** The path reference of edge `i` with the edges that carry on from it tangentially (at most 64), or null. */
export function pathRefOf(d: PartData, names: string[], i: number): string | null {
  const keyOf = (j: number) => { const e = d.edges[j], a = names[e.faces[0]], b = names[e.faces[1]]; return a && b && a !== b ? edgeRef(a, b) : null; };
  if (!d.edges[i] || !keyOf(i)) return null;
  const size = Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]) || 1, tol = size * 1e-5;
  const near = (p: V3, q: V3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) <= tol;
  const chain = [i], used = new Set([i]);
  // Walks one way from the chain's end (or start): the one edge leaving that point smoothly.
  const grow = (atEnd: boolean) => {
    for (let n = 0; n < 64; n++) {
      const j0 = atEnd ? chain[chain.length - 1] : chain[0], e0 = d.edges[j0];
      if (e0.closed) return;
      const q0 = ptsOf(e0);
      if (q0.length < 2) return;
      // The free end of the chain's last edge: the one not shared with its neighbour.
      const nb = chain.length > 1 ? d.edges[atEnd ? chain[chain.length - 2] : chain[1]] : null;
      const tail = nb ? (near(e0.end, nb.start) || near(e0.end, nb.end) ? e0.start : e0.end) : atEnd ? e0.end : e0.start;
      const out = near(tail, e0.end) ? dirAt(q0, true) : scaleNeg(dirAt(q0, false));
      const next: number[] = [];
      d.edges.forEach((e, j) => {
        if (used.has(j) || e.closed || !keyOf(j)) return;
        const q = ptsOf(e);
        if (q.length < 2) return;
        const v = near(e.start, tail) ? dirAt(q, false) : near(e.end, tail) ? scaleNeg(dirAt(q, true)) : null;
        if (v && v[0] * out[0] + v[1] * out[1] + v[2] * out[2] >= PATH_TURN) next.push(j);
      });
      if (next.length !== 1) return;
      used.add(next[0]);
      if (atEnd) chain.push(next[0]); else chain.unshift(next[0]);
    }
  };
  grow(true); grow(false);
  return `@p:${chain.map(keyOf).join(";")}`;
}
const scaleNeg = (v: V3): V3 => [-v[0], -v[1], -v[2]];

/** A path reference's curve in part coordinates (`pt` maps the shown mesh), or null when its edges are gone. */
export function pathGeo(d: PartData, names: string[], key: string, pt: (p: V3) => V3): Geo | null {
  if (!key.startsWith("@p:")) return null;
  const lines: V3[][] = [];
  for (const k of key.slice(3).split(";")) {
    const e = d.edges.find(x => { const a = names[x.faces[0]], b = names[x.faces[1]]; return a && b && edgeRef(a, b) === k; });
    if (!e) return null;
    const q = ptsOf(e).map(pt);
    if (e.closed && q.length > 2) q.push(q[0]);
    lines.push(q);
  }
  const size = Math.hypot(d.bboxMax[0] - d.bboxMin[0], d.bboxMax[1] - d.bboxMin[1], d.bboxMax[2] - d.bboxMin[2]) || 1;
  const ch = chainPolylines(lines, size * 1e-4);
  if (!ch || ch.pts.length < 2) return null;
  const path = makePath(ch.pts, ch.closed);
  return { k: "curve", path, p: [path.pts[0], path.pts[1], path.pts[2]] };
}
