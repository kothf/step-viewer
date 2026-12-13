// Matching holes (FR-ASM-031): once a part is mated into one hole of another component, the other holes of the
// same size on that face, or made by the same hole feature or a pattern of it, are offered for copies of it.
// Pure: everything here is in the hole component's part coordinates.
import type { PartData } from "../topology";
import type { Geo } from "./solver";
import type { V3 } from "../model/types";

/** A round hole (a cylinder with material outside it): axis point `p`, unit `d`, radius, extent `lo..hi` along `d` from `p`. */
export interface HoleInfo { face: string; p: V3; d: V3; r: number; lo: number; hi: number }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/**
 * The holes of a part: its cylinder faces whose mesh normals point at the axis (a shaft's point away), with how
 * far each runs. Faces with one name (a cylinder split in halves) are one hole. `pt`/`dir` map the shown mesh
 * into part coordinates.
 */
export function partHoles(d: PartData, names: string[], pt: (p: V3) => V3, dir: (v: V3) => V3): HoleInfo[] {
  const by = new Map<string, HoleInfo>();
  d.faces.forEach((f, j) => {
    const name = names[j];
    if (!name || f.type !== "cylinder" || !f.axis || !f.radius || !f.triCount) return;
    const ax = unit(f.axis), c = f.center;
    // Hole or shaft: the normal at a corner against the way out from the axis there.
    let side = 0, lo = Infinity, hi = -Infinity;
    for (let i = f.triStart * 3; i < (f.triStart + f.triCount) * 3; i++) {
      const v = d.index[i] * 3;
      const q: V3 = [d.positions[v] - c[0], d.positions[v + 1] - c[1], d.positions[v + 2] - c[2]];
      const s = dot(q, ax);
      if (s < lo) lo = s;
      if (s > hi) hi = s;
      if (i < f.triStart * 3 + 9) {
        const rad: V3 = [q[0] - ax[0] * s, q[1] - ax[1] * s, q[2] - ax[2] * s];
        side += rad[0] * d.normals[v] + rad[1] * d.normals[v + 1] + rad[2] * d.normals[v + 2];
      }
    }
    if (side >= 0) return;
    const p = pt(c), dd = unit(dir(ax));
    const old = by.get(name);
    if (!old) { by.set(name, { face: name, p, d: dd, r: f.radius, lo, hi }); return; }
    // A second half: its extent measured from the first one's axis point.
    const sh = dot([p[0] - old.p[0], p[1] - old.p[1], p[2] - old.p[2]], old.d), k = dot(dd, old.d) < 0 ? -1 : 1;
    const a = sh + k * lo, b = sh + k * hi;
    old.lo = Math.min(old.lo, a, b);
    old.hi = Math.max(old.hi, a, b);
  });
  return [...by.values()];
}

/**
 * The feature a face comes from, for "same feature": the face name starts with its feature's id; a pattern or
 * mirror copy (`p1:i1s0:h1:h0:1`) carries the copied face's name after its tag, so it belongs to that feature
 * (`h1`). Null when the name starts with no feature of `types` (feature id → type) or with an imported body.
 */
export function featureOf(face: string, types: Map<string, string>): string | null {
  const parts = face.split(":");
  let i = 0;
  while (i < parts.length) {
    const ty = types.get(parts[i]);
    if (!ty || ty === "import") return null;
    if (/pattern|mirror/.test(ty) && types.has(parts[i + 2] ?? "")) { i += 2; continue; }
    return parts[i];
  }
  return null;
}

/** One matching hole: its face, the flat face to seat on (when the first one had one) and the move from the first hole, part coordinates. */
export interface HoleMatch { face: string; seat?: string; shift: V3; why: "feature" | "face" }

export interface MatchInput {
  holes: HoleInfo[];
  /** Every reference of the part (`partRefs`): flat faces are looked up as seats. */
  geo: Map<string, Geo>;
  /** The hole the part went into. */
  hole: string;
  /** The flat face it seats on, if a mate holds it there. */
  seat?: string;
  /** Where along the first hole the part sits (a point of the part on the axis, part coordinates), without a seat. */
  at?: V3;
  /** Holes already used by a mate. */
  used: Set<string>;
  /** The part's features: id → type. */
  types: Map<string, string>;
  /** Model size, for tolerances. */
  size: number;
}

/**
 * The other holes the same part would go into: the same radius and direction, not used, and either made by the
 * same feature (or a pattern of it) or opening on the same flat face. With a seat the hole must open on a flat
 * face parallel to it (the same one, or one at another level for a feature's copies); the part keeps its place
 * along the hole relative to that face. Sorted by distance from the first hole.
 */
export function matchingHoles(q: MatchInput): HoleMatch[] {
  const h0 = q.holes.find(h => h.face === q.hole);
  if (!h0) return [];
  const tol = Math.max(1e-4, q.size * 1e-6), rt = Math.max(1e-3, h0.r * 1e-3);
  const f0 = featureOf(h0.face, q.types);
  const seat = q.seat ? q.geo.get(q.seat) : undefined;
  const plane = seat?.k === "plane" && Math.abs(dot(seat.n, h0.d)) > 0.999 ? seat : null;
  // The first hole's reference point: where its axis meets the seat, else the part's point on the axis.
  const foot = (h: HoleInfo, n: V3, p: V3): V3 | null => {
    const k = dot(h.d, n);
    if (Math.abs(k) < 1e-9) return null;
    const t = dot([p[0] - h.p[0], p[1] - h.p[1], p[2] - h.p[2]], n) / k;
    return [h.p[0] + h.d[0] * t, h.p[1] + h.d[1] * t, h.p[2] + h.d[2] * t];
  };
  let ref: V3;
  if (plane) ref = foot(h0, plane.n, plane.p)!;
  else {
    const a = q.at ?? h0.p, t = dot([a[0] - h0.p[0], a[1] - h0.p[1], a[2] - h0.p[2]], h0.d);
    ref = [h0.p[0] + h0.d[0] * t, h0.p[1] + h0.d[1] * t, h0.p[2] + h0.d[2] * t];
  }
  // Which end of the first hole the seat is at (its opening there).
  const at0 = dot([ref[0] - h0.p[0], ref[1] - h0.p[1], ref[2] - h0.p[2]], h0.d);
  const openAt = (h: HoleInfo, t: number) => t >= h.lo - tol && t <= h.hi + tol && Math.min(Math.abs(t - h.lo), Math.abs(t - h.hi)) <= tol * 10;
  if (plane && !openAt(h0, at0)) return [];
  const planes = [...q.geo].filter(([name, g]) => g.k === "plane" && !name.startsWith("@")) as [string, Geo & { k: "plane" }][];
  const out: HoleMatch[] = [];
  for (const h of q.holes) {
    if (h.face === h0.face || q.used.has(h.face) || Math.abs(h.r - h0.r) > rt || Math.abs(dot(h.d, h0.d)) < 0.9999) continue;
    const same = !!f0 && featureOf(h.face, q.types) === f0;
    const sgn = dot(h.d, h0.d) < 0 ? -1 : 1;
    let p: V3 | null, seatName: string | undefined, why: HoleMatch["why"] = same ? "feature" : "face";
    if (plane) {
      // On the seat face itself, else (same feature only) on a parallel flat face facing the same way.
      p = foot(h, plane.n, plane.p);
      if (p && openAt(h, dot([p[0] - h.p[0], p[1] - h.p[1], p[2] - h.p[2]], h.d))) seatName = q.seat;
      else if (same) {
        p = null;
        for (const [name, g] of planes) {
          if (dot(g.n, plane.n) < 0.999) continue;
          const f = foot(h, g.n, g.p);
          if (f && openAt(h, dot([f[0] - h.p[0], f[1] - h.p[1], f[2] - h.p[2]], h.d))) { p = f; seatName = name; break; }
        }
      } else p = null;
      if (!p) continue;
      if (seatName === q.seat && !same) why = "face";
    } else {
      if (!same) continue;
      // The same end: as far from that end as the part is in the first hole.
      const fromHi = at0 - h0.hi, fromLo = at0 - h0.lo;
      const nearHi = Math.abs(fromHi) <= Math.abs(fromLo);
      const t = sgn > 0 ? (nearHi ? h.hi + fromHi : h.lo + fromLo) : nearHi ? h.lo - fromHi : h.hi - fromLo;
      p = [h.p[0] + h.d[0] * t, h.p[1] + h.d[1] * t, h.p[2] + h.d[2] * t];
    }
    out.push({ face: h.face, ...(seatName ? { seat: seatName } : {}), shift: [p[0] - ref[0], p[1] - ref[1], p[2] - ref[2]], why });
  }
  return out.sort((a, b) => Math.hypot(...a.shift) - Math.hypot(...b.shift));
}

/** A mate reference string with the first hole's faces swapped for a match's (faces, and edges between them). */
export function swapRef(face: string, map: Map<string, string>): string | null {
  if (map.has(face)) return map.get(face)!;
  if (face.startsWith("@e:")) {
    const [a, b] = face.slice(3).split("|");
    if (!map.has(a) && !map.has(b)) return null;
    return `@e:${[map.get(a) ?? a, map.get(b) ?? b].sort().join("|")}`;
  }
  return null;
}

/** Faces a mate already uses (edges and vertices count for the faces they join). */
export function usedFaces(refs: string[]): Set<string> {
  const s = new Set<string>();
  for (const r of refs) {
    if (r.startsWith("@e:") || r.startsWith("@v:")) for (const f of r.slice(3).split("|")) s.add(f);
    else if (!r.startsWith("@")) s.add(r);
  }
  return s;
}
