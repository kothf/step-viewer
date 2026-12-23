// Drawing references that find their model edges again (drawings after model changes).
// A `GeoRef` names an edge by the sorted names of the faces it joins. Redrawing a sketch or making a feature again
// renames those faces although the edge itself is where it was, so the dimension would be left hanging. Like mates
// (`asm/mateRefind.ts`) and part features (`Modeller.refindFace`), each reference keeps what its edge was when last
// found (`RefSeen`: kind, direction or centre and radius); when its name is gone, the nearest edge of the same kind
// takes over, but only when it is near and clearly nearer than any other. Pure: the workspace gives each view's edges.
import type { MEdge, Topo, V3 } from "../kernel/drawing";
import type { Annot, DrawingDoc, DrawingView, GeoRef, RefSeen, Sheet } from "./types";

/** How far a reference may move to a new edge: share of the model size, with what it was known (`g`) and without. */
export const FOLLOW_REACH = 0.25;
export const FOLLOW_REACH_BLIND = 0.02;
/** The edge taken must be this much nearer than the next one, else the reference stays as it is (left dangling). */
export const FOLLOW_CLEAR = 1.5;
/** A circle may change its radius by this share and still be taken as the same one. */
export const FOLLOW_RADIUS = 0.25;
/** Lines must keep their direction within this (cos of about 2.5°). */
const PARALLEL = 0.999;

type EdgeRefs = Extract<GeoRef, { e: string }>;
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const r6v = (v: V3): V3 => [r6(v[0]), r6(v[1]), r6(v[2])];

/** What an edge is, kept on its reference. */
export function seenOf(e: MEdge): RefSeen {
  if (e.t === "l") { const d = sub(e.b, e.a), n = len(d) || 1; return { t: "l", d: r6v([d[0] / n, d[1] / n, d[2] / n]) }; }
  if (e.t === "c" && e.c && e.r != null) return { t: "c", c: r6v(e.c), r: r6(e.r), ...(e.ax ? { ax: r6v(e.ax) } : {}) };
  return { t: e.t };
}

/** Distance of a point to a line edge (as a segment). */
function toSegment(p: V3, a: V3, b: V3) {
  const d = sub(b, a), l2 = dot(d, d);
  const s = l2 > 0 ? Math.max(0, Math.min(1, dot(sub(p, a), d) / l2)) : 0;
  return len(sub(p, [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s]));
}

/** The component part of each face name (`<comp>@<face>` in assemblies), sorted; "" for a part's own faces. */
const compsOf = (k: string) => [...new Set(k.split("|").map(n => { const i = n.indexOf("@"); return i > 0 ? n.slice(0, i) : ""; }))].sort().join("|");

/** How far `e` is from what the reference was, or null when it is not the same kind of edge. */
function distance(ref: EdgeRefs, g: RefSeen | undefined, e: MEdge): number | null {
  if (g && g.t !== e.t) return null;
  if (g?.t === "l" && g.d) {
    const d = sub(e.b, e.a), n = len(d);
    if (!n || Math.abs(dot(d, g.d)) / n < PARALLEL) return null;
    return toSegment(ref.h, e.a, e.b);
  }
  if (g?.t === "c" && g.c && g.r != null) {
    if (!e.c || e.r == null || Math.abs(e.r - g.r) > FOLLOW_RADIUS * g.r) return null;
    if (g.ax && e.ax && Math.abs(dot(g.ax, e.ax)) < PARALLEL) return null;
    return len(sub(e.c, g.c)) + Math.abs(e.r - g.r);
  }
  return e.t === "l" ? toSegment(ref.h, e.a, e.b) : len(sub(e.m, ref.h));
}

/**
 * The edge a reference whose name is gone stands for now: of the same kind, within reach of where it was, sharing a
 * face name when some candidate does, in the same components, and clearly the nearest. Null = leave it dangling.
 */
export function refindEdge(ref: EdgeRefs, topo: Topo, size: number): MEdge | null {
  const g = ref.g, reach = (g ? FOLLOW_REACH : FOLLOW_REACH_BLIND) * size, names = new Set(ref.e.split("|")), comps = compsOf(ref.e);
  let cands: { e: MEdge; d: number; shared: boolean }[] = [];
  for (const e of topo.edges) {
    if (e.rim || compsOf(e.k) !== comps) continue;
    const d = distance(ref, g, e);
    if (d == null || d > reach) continue;
    cands.push({ e, d, shared: e.k.split("|").some(n => names.has(n)) });
  }
  // A face that kept its name (the other one was made again) tells the edge apart from its neighbours.
  if (cands.some(c => c.shared)) cands = cands.filter(c => c.shared);
  cands.sort((a, b) => a.d - b.d);
  if (!cands.length) return null;
  // Pieces of one edge (one key: the same place, or the halves of one circle) are one candidate, not two.
  const tol = 1e-6 * size;
  const same = (a: MEdge, b: MEdge) => a.k === b.k && (len(sub(a.m, b.m)) < tol
    || (a.t === "c" && b.t === "c" && !!a.c && !!b.c && len(sub(a.c, b.c)) < tol && Math.abs((a.r ?? 0) - (b.r ?? 0)) < tol));
  const lead = cands[0];
  const group = cands.filter(c => same(c.e, lead.e));
  const other = cands.find(c => !group.includes(c));
  if (other && other.d < FOLLOW_CLEAR * lead.d + 1e-9 * size) return null;
  // Of the pieces, the one nearest the old hint.
  group.sort((a, b) => len(sub(a.e.m, ref.h)) - len(sub(b.e.m, ref.h)));
  return group[0].e;
}

/** The references of an annotation, each with a setter (so a caller can replace one in place). */
export function refsOf(a: Annot): { ref: GeoRef; put: (r: GeoRef) => void }[] {
  const out: { ref: GeoRef; put: (r: GeoRef) => void }[] = [];
  const one = <K extends string>(o: Record<K, unknown>, k: K) => { const r = o[k] as GeoRef | undefined; if (r && typeof r === "object") out.push({ ref: r, put: v => { (o as Record<string, unknown>)[k] = v; } }); };
  const many = (list: GeoRef[] | undefined) => list?.forEach((r, i) => out.push({ ref: r, put: v => { list[i] = v; } }));
  const o = a as unknown as Record<string, unknown>;
  if ("refs" in a) many(a.refs as GeoRef[]);
  if ("holes" in a && Array.isArray(o.holes)) many(o.holes as GeoRef[]);
  for (const k of ["ref", "leader", "origin"] as const) if (k in o) one(o as Record<string, unknown>, k);
  return out;
}

export interface FollowResult {
  /** Annotations with a reference moved onto another edge (by id), per sheet name. */
  found: { sheet: string; id: string; t: Annot["t"] }[];
  /** Whether anything in the document changed (also what was last seen of edges found by name). */
  changed: boolean;
}

/**
 * Walks every edge reference of the drawing in place: a reference found by its name notes what its edge is now (and
 * its middle as the hint); one whose name is gone takes the edge that `refindEdge` gives. `topoOf` = the edges a view
 * is drawn with, or null when they are not known yet (a configuration or a section still to come): its references are
 * left alone then. Section cut edges (`…|§`) and cone outlines (`rv`) follow the faces they come from and are skipped.
 */
export function followRefs(doc: DrawingDoc, topoOf: (sh: Sheet, v: DrawingView) => Topo | null, size: number): FollowResult {
  const res: FollowResult = { found: [], changed: false };
  if (!(size > 0)) return res;
  for (const sh of doc.sheets) {
    const topos = new Map<string, Topo | null>();
    for (const a of sh.annots ?? []) {
      const vid = (a as { view?: string }).view;
      if (!vid) continue;
      if (!topos.has(vid)) { const v = sh.views.find(x => x.id === vid); topos.set(vid, v ? topoOf(sh, v) : null); }
      const topo = topos.get(vid);
      if (!topo) continue;
      let moved = false;
      for (const { ref, put } of refsOf(a)) {
        if ("pt" in ref || ref.rv || ref.e.includes("§")) continue;
        let byName: MEdge | null = null, bd = Infinity;
        for (const e of topo.edges) if (e.k === ref.e) { const d = len(sub(e.m, ref.h)); if (d < bd) { bd = d; byName = e; } }
        const e = byName ?? refindEdge(ref, topo, size);
        if (!e) continue;
        // Found by name: only what it looks like now is noted, the hint keeps the piece it was picked on.
        const next: EdgeRefs = byName ? { ...ref, g: seenOf(e) } : { ...ref, e: e.k, h: e.m, g: seenOf(e) };
        if (!byName) {
          // An end keeps being the end nearer where it was.
          if (ref.q && e.t === "l") next.q = len(sub(e.a, ref.q)) <= len(sub(e.b, ref.q)) ? e.a : e.b;
          moved = true;
        }
        if (JSON.stringify(next) !== JSON.stringify(ref)) { put(next); res.changed = true; }
      }
      if (moved) res.found.push({ sheet: sh.name, id: a.id, t: a.t });
    }
  }
  return res;
}
