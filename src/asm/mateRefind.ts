// Mates find their faces again (references stress test, 2026-12-21). A mate stores a face, edge or vertex by its
// persistent name. When a part is edited so that a name goes away (a sketch drawn again, a feature made over,
// a face split), the reference is followed, like the part kernel's re-found references (1.586.0), to the face of
// the same kind and shape nearest to where it was last seen. Where that was is kept on the reference (`g`), so
// it works on a file opened later too. Pure: no viewer, no kernel.
import type { AsmDoc, MateRef, RefSeen } from "./types";
import type { Geo } from "./solver";
import { refKind } from "./refGeo";

type V = [number, number, number];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const r6 = (x: number) => Math.round(x * 1e6) / 1e6 + 0;
const v6 = (a: readonly number[]): V => [r6(a[0]), r6(a[1]), r6(a[2])];

/** Only these kinds of reference are followed: origins, paths and cams have names that do not go away. */
const FOLLOWED = new Set(["face", "edge", "vertex"]);

/** The part of a geometry kept on a reference, rounded so a file does not change for nothing. */
export function seenOf(g: Geo): RefSeen | null {
  if (g.k === "plane") return { k: "plane", p: v6(g.p), n: v6(g.n) };
  if (g.k === "axis") return { k: "axis", p: v6(g.p), d: v6(g.d), r: r6(g.r) };
  if (g.k === "point") return { k: "point", p: v6(g.p), r: r6(g.r) };
  return null;
}
const sameSeen = (a: RefSeen | undefined, b: RefSeen) => !!a && JSON.stringify(a) === JSON.stringify(b);

/**
 * How far `h` is from `g` (mm), or null when it is another kind of thing: planes must face the same way, axes
 * must be parallel with a radius within a quarter, points must have about the same radius. The distance counts
 * the offset across most and the slide along a little, so a moved face is found before a neighbour beside it.
 */
export function refDistance(g: RefSeen, h: Geo): number | null {
  if (g.k === "plane" && h.k === "plane") {
    if (dot(g.n, h.n as V) < 0.999) return null;
    const d = sub(h.p as V, g.p);
    return Math.abs(dot(g.n, d)) + 0.2 * len(sub(d, g.n.map(x => x * dot(g.n, d)) as V));
  }
  if (g.k === "axis" && h.k === "axis") {
    if (Math.abs(dot(g.d, h.d as V)) < 0.999) return null;
    if ((g.r === 0) !== (h.r === 0) || (g.r > 0 && Math.abs(h.r - g.r) > 0.25 * g.r)) return null;
    const d = sub(h.p as V, g.p);
    return len(cross(d, g.d)) + 2 * Math.abs(h.r - g.r) + 0.2 * Math.abs(dot(d, g.d));
  }
  if (g.k === "point" && h.k === "point") {
    if ((g.r === 0) !== (h.r === 0) || (g.r > 0 && Math.abs(h.r - g.r) > 0.25 * g.r)) return null;
    return len(sub(h.p as V, g.p)) + 2 * Math.abs(h.r - g.r);
  }
  return null;
}

/** How near a candidate must be, as a share of the part's size, and how much nearer than the next one. */
export const REFIND_REACH = 0.25;
export const REFIND_CLEAR = 1.5;

export interface FollowResult {
  /** Mates (names) whose references were found again under another name. */
  found: string[];
  /** Whether any `g` was set or changed. */
  noted: boolean;
}

/**
 * For every mate reference on a component of `part` (ids in `comps`): one that still resolves in `now` notes
 * where it is (`g`); one that does not is moved to the candidate of the same kind nearest to `g` (or to
 * `prev`'s geometry under its old name, for references made before `g` existed), when one lies within
 * REFIND_REACH × `size` and clearly nearer than any other. Changes the mates in place.
 */
export function followMateRefs(doc: AsmDoc, comps: Set<string>, now: Map<string, Geo>, size: number, prev?: Map<string, Geo>): FollowResult {
  const out: FollowResult = { found: [], noted: false };
  const refs: { ref: MateRef; mate: string }[] = [];
  for (const mt of doc.mates ?? []) for (const r of [mt.a, mt.b, mt.c, mt.d]) if (r && comps.has(r.comp) && FOLLOWED.has(refKind(r.face))) refs.push({ ref: r, mate: mt.name });
  // Names some reference still uses are not given to another.
  const held = new Set(refs.filter(x => now.has(x.ref.face)).map(x => x.ref.face));
  // Several mates on one face: the first that finds it again takes the others along.
  const moved = new Map<string, string>();
  for (const { ref, mate } of refs) {
    const to = moved.get(ref.face);
    if (to) {
      ref.face = to;
      const s = seenOf(now.get(to)!);
      if (s) ref.g = s;
      out.noted = true;
      if (!out.found.includes(mate)) out.found.push(mate);
      continue;
    }
    const g = now.get(ref.face);
    if (g) {
      const s = seenOf(g);
      if (s && !sameSeen(ref.g, s)) { ref.g = s; out.noted = true; }
      continue;
    }
    const was = ref.g ?? (prev?.get(ref.face) ? seenOf(prev.get(ref.face)!) ?? undefined : undefined);
    if (!was) continue;
    const kind = refKind(ref.face);
    let best: [string, number] | null = null, next = Infinity;
    for (const [name, h] of now) {
      if (refKind(name) !== kind || held.has(name)) continue;
      const d = refDistance(was, h);
      if (d == null) continue;
      if (!best || d < best[1]) { if (best) next = best[1]; best = [name, d]; }
      else if (d < next) next = d;
    }
    if (!best || best[1] > REFIND_REACH * size) continue;
    // Two about as near: no guess (a same name is better left missing than put on the wrong face).
    if (next < Infinity && next <= best[1] * REFIND_CLEAR + 1e-6 * size) continue;
    moved.set(ref.face, best[0]);
    ref.face = best[0];
    const s = seenOf(now.get(best[0])!);
    if (s) ref.g = s;
    held.add(best[0]);
    out.noted = true;
    if (!out.found.includes(mate)) out.found.push(mate);
  }
  return out;
}
