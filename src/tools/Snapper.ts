import * as THREE from "three";
import type { Part, Viewer } from "../viewer/Viewer";
import type { EdgeInfo, FaceInfo, V3 } from "../topology";
import { polyDistance } from "../selectOther";

/** Cut curves supplied by the section manager (part-local coordinates). */
export type SectionSource = () => { part: Part; edges: EdgeInfo[] }[];

export type SnapKind = "vertex" | "circleCenter" | "midpoint" | "quadrant" | "intersection" | "faceCenter" | "onEdge" | "onFace" | "onCap";

export interface Snap {
  kind: SnapKind;
  point: THREE.Vector3;
  part: Part;
  face?: FaceInfo;
  edge?: EdgeInfo;
  /** World normal at the picked surface point (onFace / faceCenter). */
  normal?: THREE.Vector3;
  /** Feature of a section profile rather than of the model. */
  section?: boolean;
  px: number;
}

/** Vertices and centres first, then midpoints and quadrants, edge intersections and face centres, and points anywhere on an edge or face. */
const PRIORITY: Record<SnapKind, number> = { vertex: 0, circleCenter: 0.5, midpoint: 2, quadrant: 2, intersection: 3, faceCenter: 3, onEdge: 4, onFace: 5, onCap: 5 };

export const SNAP_FILTERS = {
  vertex: true, midpoint: true, center: true, edge: true,
  /** With a section active: snap only to the cut (profiles and cap faces), not to the 3D model. */
  planeOnly: false,
};

/**
 * Selection filter (FR-SEL-003): which kinds of entity a click may pick. Point snaps (vertices, centres,
 * midpoints) count as vertices; with vertices off, an edge is still picked along its length.
 */
export const SEL_FILTER = { faces: true, edges: true, vertices: true };
const POINT_KINDS = new Set<SnapKind>(["vertex", "circleCenter", "midpoint", "quadrant", "intersection"]);
export function selAllowed(kind: SnapKind) {
  if (POINT_KINDS.has(kind)) return SEL_FILTER.vertices;
  if (kind === "onEdge") return SEL_FILTER.edges;
  return SEL_FILTER.faces;
}

/**
 * Three stages: BVH raycasts at the cursor and on a small ring around it find
 * the faces near the cursor, the snap features of those faces' edges (and every
 * circle centre, since a hole's centre lies over empty space) are scored in
 * screen space, and the best candidates are checked for occlusion in turn. In
 * opaque display modes (Shaded, Shaded+Edges, HLR) only geometry the camera can
 * see is pickable; in Wire and X-ray hidden geometry stays pickable.
 */
export class Snapper {
  radiusPx = 15;
  private current: Snap | null = null;
  /**
   * CAD-app-style inference point: hovering a circle or arc shows its centre, hovering a straight edge its
   * midpoint. The point stays offered (and pickable, even when the model hides it) until another edge is
   * hovered or the cursor wanders well away.
   */
  hint: Snap | null = null;
  private tmpA = new THREE.Vector3();
  private tmpB = new THREE.Vector3();
  /** Own raycaster for probes and occlusion tests, so the viewer's cursor ray stays intact. */
  private probe = new THREE.Raycaster();

  sectionSource: SectionSource | null = null;

  /**
   * Select other (FR-SEL-004): while set, every pick answers with this face or edge, whatever lies in front of it
   * ("none" = nothing of the shown parts: a component of the edit-in-context view was chosen).
   */
  forced: Snap | "none" | null = null;

  constructor(private viewer: Viewer) {}

  private toScreen(p: THREE.Vector3, out: THREE.Vector2) {
    const v = this.tmpA.copy(p).project(this.viewer.camera);
    out.set((v.x * 0.5 + 0.5) * this.viewer.size.x, (-v.y * 0.5 + 0.5) * this.viewer.size.y);
    return v.z <= 1;
  }

  /** Hidden geometry is pickable only when the display shows it (Wire, X-ray). */
  get seesThrough() {
    const m = this.viewer.mode;
    return m === "wireframe" || m === "xray";
  }

  private ndc(sx: number, sy: number) {
    const v = this.viewer;
    return new THREE.Vector2((sx / v.size.x) * 2 - 1, -(sy / v.size.y) * 2 + 1);
  }

  /** Surface hits along the ray through ndc, nearest first, with clipped-away hits dropped. */
  private hitsAt(ndc: THREE.Vector2, all: boolean, occludersOnly = false): THREE.Intersection[] {
    const v = this.viewer;
    const rc = this.probe;
    rc.setFromCamera(ndc, v.camera);
    const meshes = v.parts.filter(p => p.visible && (!occludersOnly || !(p.material as THREE.Material).transparent)).map(p => p.mesh);
    (rc as any).firstHitOnly = !all && v.clipPlanes.length === 0;
    const hits = rc.intersectObjects(meshes, false);
    const kept = v.clipPlanes.length ? hits.filter(h => v.clipPlanes.every(pl => pl.distanceToPoint(h.point) >= -1e-6)) : hits;
    return all ? kept : kept.slice(0, 1);
  }

  /** World size of one screen pixel at a point (for depth tolerances). */
  private pxWorld(p: THREE.Vector3) { return this.viewer.pxWorld(p); }


  /**
   * True when nothing opaque lies between the camera and a world point. Points
   * on the surface itself (edges, vertices, centres on a face) count as visible
   * within a couple of pixels of depth. With a section active, a point seen
   * through a cap (the ray reaches it from inside the material) is hidden.
   */
  isVisible(world: THREE.Vector3, onCut = false): boolean {
    if (this.seesThrough || this.forced) return true;
    const v = this.viewer;
    const s = world.clone().project(v.camera);
    if (s.z > 1) return false;
    const hits = this.hitsAt(new THREE.Vector2(s.x, s.y), false, true);
    const h = hits[0];
    if (!h) return true;
    const ray = this.probe.ray;
    const t = world.clone().sub(ray.origin).dot(ray.direction);
    const eps = 2.5 * this.pxWorld(world) + 1e-6 * v.modelSize;
    if (h.distance < t - eps) return false;
    // First thing the ray meets is the inside of a solid: it came in through a section cap.
    if (!onCut && v.clipPlanes.length && h.face && h.face.normal.dot(ray.direction) > 0 && h.distance <= t + eps) {
      for (const pl of v.clipPlanes) {
        const tp = ray.distanceToPlane(pl);
        if (tp !== null && tp < t - eps) return false;
      }
    }
    return true;
  }

  /**
   * Every face along the ray under a screen point, front to back, one per face: Select other
   * (FR-SEL-004) cycles through them to reach faces hidden behind the front one.
   */
  facesUnder(sx: number, sy: number): Snap[] {
    if (this.forced) return this.forced !== "none" && this.forced.face ? [this.forced] : [];
    if (!SEL_FILTER.faces) return [];
    const v = this.viewer;
    const out: Snap[] = [];
    const seen = new Set<string>();
    for (const h of this.hitsAt(this.ndc(sx, sy), true)) {
      const part = v.partOf(h.object);
      const face = part.data.faces[part.triFace[h.faceIndex!]];
      if (!face || seen.has(`${part.idx}:${face.id}`)) continue;
      seen.add(`${part.idx}:${face.id}`);
      out.push({ kind: "onFace", point: h.point.clone(), part, face, normal: this.faceNormal(part, face, h), px: 0 });
    }
    return out;
  }

  /**
   * Every edge within `px` pixels of a screen point, hidden ones included, of the faces the pointer's ray (and a ring of
   * rays `px` around it) goes through: the nearest point on each and how far that is from the eye.
   */
  edgesUnder(sx: number, sy: number, px = 8): { part: Part; edge: EdgeInfo; point: THREE.Vector3; dist: number }[] {
    if (!SEL_FILTER.edges) return [];
    const v = this.viewer, seen = new Set<EdgeInfo>(), done = new Set<FaceInfo>();
    const out: { part: Part; edge: EdgeInfo; point: THREE.Vector3; dist: number }[] = [];
    const rays = [[0, 0]];
    for (let k = 0; k < 8; k++) rays.push([Math.cos((k * Math.PI) / 4) * px, Math.sin((k * Math.PI) / 4) * px]);
    const eye = this.probe.ray;
    for (const [dx, dy] of rays) for (const h of this.hitsAt(this.ndc(sx + dx, sy + dy), true)) {
      const part = v.partOf(h.object), face = part.data.faces[part.triFace[h.faceIndex!]];
      if (!face || done.has(face)) continue;
      done.add(face);
      for (const id of face.edges) {
        const edge = part.data.edges[id];
        if (!edge || seen.has(edge)) continue;
        seen.add(edge);
        const M = v.placing(part), world: THREE.Vector3[] = [], scr = new THREE.Vector2();
        for (let i = 0; i + 2 < edge.pts.length; i += 3) world.push(new THREE.Vector3(edge.pts[i], edge.pts[i + 1], edge.pts[i + 2]).applyMatrix4(M));
        const near = polyDistance(world.map(w => (this.toScreen(w, scr) ? [scr.x, scr.y] : null)), sx, sy);
        if (near.px > px) continue;
        const point = world[near.seg].clone().lerp(world[near.seg + 1], near.u);
        if (v.clipPlanes.some(pl => pl.distanceToPoint(point) < -1e-6 * v.modelSize)) continue;
        out.push({ part, edge, point, dist: 0 });
      }
    }
    this.probe.setFromCamera(this.ndc(sx, sy), v.camera);
    for (const o of out) o.dist = o.point.clone().sub(eye.origin).dot(eye.direction);
    return out;
  }

  /**
   * The nearest visible edge within the snap radius, whatever point snaps beat it in `pick` (a narrow face's
   * centre or a fillet's virtual corner sits within the radius of its edges): what a click that wants an edge takes.
   * Leaves the current snap and inference hint alone.
   */
  edgeNear(sx: number, sy: number): Snap | null {
    const keep = this.current, hint = this.hint;
    try { return this.pick(sx, sy, true); } finally { this.current = keep; this.hint = hint; }
  }

  pick(sx: number, sy: number, edgesOnly = false): Snap | null {
    if (this.forced) return this.forced === "none" || (edgesOnly && !this.forced.edge) ? null : this.forced;
    const v = this.viewer;
    const ndc = this.ndc(sx, sy);
    const hit = v.pickMeshes(ndc);
    const ray = v.raycaster.ray;
    const cursor = new THREE.Vector2(sx, sy);
    const scr = new THREE.Vector2();
    const R = this.radiusPx;
    const see = this.seesThrough;
    const score = (s: Snap) => PRIORITY[s.kind] * R + s.px;
    /** Candidates in snap radius; checked for occlusion only once ranked. */
    const cands: Snap[] = [];
    /** Already visible by construction (the surface under the cursor, a cap). */
    const sure = new Set<Snap>();

    const consider = (kind: SnapKind, world: THREE.Vector3, part: Part, extra: Partial<Snap>) => {
      if (!this.toScreen(world, scr)) return;
      if (v.clipPlanes.some(pl => pl.distanceToPoint(world) < -1e-6 * v.modelSize)) return;
      const px = scr.distanceTo(cursor);
      if (px > R) return;
      cands.push({ kind, point: world.clone(), part, px, ...extra });
    };

    const seenEdges = new Set<EdgeInfo>();
    const edgeCandidates = (part: Part, e: EdgeInfo, section = false) => {
      if (!e || seenEdges.has(e)) return;
      seenEdges.add(e);
      if (SNAP_FILTERS.vertex) {
        consider("vertex", v.toWorld(part, e.start), part, { edge: e, section });
        if (!e.closed) consider("vertex", v.toWorld(part, e.end), part, { edge: e, section });
      }
      if (SNAP_FILTERS.midpoint && !e.closed) consider("midpoint", v.toWorld(part, e.mid), part, { edge: e, section });
      if (SNAP_FILTERS.center && e.center) consider("circleCenter", v.toWorld(part, e.center), part, { edge: e, section });
      if (SNAP_FILTERS.midpoint && e.center && e.axis && e.radius) {
        for (const q of quadrants(e)) consider("quadrant", v.toWorld(part, q), part, { edge: e, section });
      }
      if (SNAP_FILTERS.edge) {
        // Closest point of each visible stretch of the edge to the cursor ray: a part-hidden
        // edge (a circle half behind its cylinder) snaps on the half that shows.
        const M = v.placing(part);
        const segs: { d: number; p: THREE.Vector3 }[] = [];
        for (let i = 3; i < e.pts.length; i += 3) {
          this.tmpA.set(e.pts[i - 3], e.pts[i - 2], e.pts[i - 1]).applyMatrix4(M);
          this.tmpB.set(e.pts[i], e.pts[i + 1], e.pts[i + 2]).applyMatrix4(M);
          const seg = new THREE.Vector3();
          const d = ray.distanceSqToSegment(this.tmpA, this.tmpB, undefined, seg);
          segs.push({ d, p: seg });
        }
        segs.sort((a, b) => a.d - b.d);
        // Up to three distinct nearest points (they may be on different sides of a closed curve).
        const picked: THREE.Vector3[] = [];
        const tol = 2 * this.pxWorld(segs[0]?.p ?? ray.origin);
        for (const s of segs) {
          if (picked.length >= 3) break;
          if (picked.some(q => q.distanceTo(s.p) < tol)) continue;
          picked.push(s.p);
          consider("onEdge", s.p, part, { edge: e, section });
        }
      }
    };

    const profiles = this.sectionSource?.() ?? [];
    const restricted = SNAP_FILTERS.planeOnly && profiles.length > 0;
    for (const pr of profiles) for (const e of pr.edges) edgeCandidates(pr.part, e, true);
    const cap = this.capPoint(ray, hit);
    if (cap) {
      const s: Snap = { kind: "onCap", point: cap.point, part: cap.part, normal: cap.normal, section: true, px: 0 };
      cands.push(s); sure.add(s);
    }

    if (!restricted) {
      // Faces near the cursor: the one under it plus those under a ring of probes at the snap
      // radius, so an edge just beside the cursor is found even when the face under the
      // cursor belongs to something else. See-through modes take every face along each probe.
      const faces = new Map<string, { part: Part; face: FaceInfo }>();
      const addHit = (h: THREE.Intersection) => {
        const part = v.partOf(h.object);
        const face = part.data.faces[part.triFace[h.faceIndex!]];
        if (face) faces.set(`${part.idx}:${face.id}`, { part, face });
      };
      if (hit) addHit(hit);
      const probes = [[0, 0]];
      for (let k = 0; k < 8; k++) probes.push([Math.cos((k * Math.PI) / 4) * R * 0.8, Math.sin((k * Math.PI) / 4) * R * 0.8]);
      for (const [dx, dy] of probes) {
        const hs = this.hitsAt(this.ndc(sx + dx, sy + dy), see);
        for (const h of hs.slice(0, see ? 6 : 1)) addHit(h);
      }
      for (const { part, face } of faces.values()) for (const eid of face.edges) edgeCandidates(part, part.data.edges[eid]);

      if (hit) {
        const part = v.partOf(hit.object);
        const face = part.data.faces[part.triFace[hit.faceIndex!]];
        if (SNAP_FILTERS.vertex) {
          // This face's virtual corners and its neighbours' (a fillet under the cursor rounds off the corner of the faces beside it).
          const near = new Set([face.id, ...face.edges.flatMap(i => part.data.edges[i]?.faces ?? [])]);
          for (const fi of near) {
            const nf = part.data.faces[fi];
            if (nf) for (const x of virtualCorners(part, nf)) consider("intersection", v.toWorld(part, x), part, { face: nf });
          }
        }
        if (SNAP_FILTERS.center) consider("faceCenter", v.toWorld(part, face.center), part, { face, normal: this.faceNormal(part, face, hit) });
        const n = this.faceNormal(part, face, hit);
        if (!cap) {
          const onFace: Snap = { kind: "onFace", point: hit.point.clone(), part, face, normal: n, px: 0 };
          cands.push(onFace); sure.add(onFace);
        }
      } else if (v.mode === "wireframe" || v.mode === "hlr") {
        // No face under the cursor: test edges of every visible part.
        for (const part of v.parts) if (part.visible) for (const e of part.data.edges) edgeCandidates(part, e);
      }
    }

    // Circle centres anywhere on screen (holes): cheap projection of all of them.
    if (SNAP_FILTERS.center && !restricted) {
      let budget = 30000;
      for (const part of v.parts) {
        if (!part.visible) continue;
        for (const e of part.data.edges) {
          if (!e.center || budget-- <= 0) continue;
          consider("circleCenter", v.toWorld(part, e.center), part, { edge: e });
        }
      }
    }

    // The inference point from the last hovered edge: pickable within the snap radius, seen or not.
    const h = this.hint;
    if (h && h.part.visible && this.toScreen(h.point, scr)) {
      const px = scr.distanceTo(cursor);
      const reach = Math.max(3 * R, h.edge?.radius ? this.radiusOnScreen(h.point, h.edge.radius) + 2 * R : 0);
      if (px > reach) this.hint = null;
      else if (px <= R && selAllowed(h.kind)) { const c = { ...h, px }; cands.push(c); sure.add(c); }
    } else this.hint = null;

    // Best first; the first one the camera can actually see wins.
    if (!SEL_FILTER.faces || !SEL_FILTER.edges || !SEL_FILTER.vertices) {
      for (let i = cands.length - 1; i >= 0; i--) if (!selAllowed(cands[i].kind)) { sure.delete(cands[i]); cands.splice(i, 1); }
    }
    if (edgesOnly) {
      // Every candidate on an edge, ranked by how far it is from the cursor only.
      for (let i = cands.length - 1; i >= 0; i--) if (!cands[i].edge || cands[i].section) { sure.delete(cands[i]); cands.splice(i, 1); }
      cands.sort((a, b) => a.px - b.px);
      for (const c of cands.slice(0, 40)) if (see || this.isVisible(c.point, false)) return c;
      return null;
    }
    // The pointer right on a round edge means that edge: a quadrant or seam point of the same circle
    // further than half the snap radius away would otherwise win and the pick read as a vertex.
    const onRim = new Set(cands.filter(c => c.kind === "onEdge" && c.px <= 3 && c.edge?.closed).map(c => c.edge!));
    if (onRim.size) for (let i = cands.length - 1; i >= 0; i--) {
      const c = cands[i];
      if ((c.kind === "quadrant" || c.kind === "vertex") && c.edge && onRim.has(c.edge) && c.px > R / 2) { sure.delete(c); cands.splice(i, 1); }
    }
    cands.sort((a, b) => score(a) - score(b));
    let best: Snap | null = null;
    let tests = 0;
    for (const c of cands) {
      if (sure.has(c) || see) { best = c; break; }
      if (tests++ > 40) continue;
      if (this.isVisible(c.point, !!c.section)) { best = c; break; }
    }

    this.current = this.hysteresis(best, cursor);
    const e = this.current?.edge;
    if (e && !this.current!.section && this.current!.kind !== "circleCenter" && this.current!.kind !== "midpoint") {
      const part = this.current!.part;
      if (e.center && e.radius) this.hint = { kind: "circleCenter", point: v.toWorld(part, e.center), part, edge: e, px: 0 };
      else if (e.type === "line" && !e.closed) this.hint = { kind: "midpoint", point: v.toWorld(part, e.mid), part, edge: e, px: 0 };
    }
    return this.current;
  }

  /** On-screen size in pixels of a length r at a world point. */
  private radiusOnScreen(p: THREE.Vector3, r: number) { return r / Math.max(this.pxWorld(p), 1e-12); }

  /**
   * Where the ray meets a section cap: the nearest enabled plane point that is
   * kept by the other planes and lies inside material (the first model hit
   * beyond it is a back face, i.e. the ray is travelling inside a solid).
   */
  private capPoint(ray: THREE.Ray, hit: THREE.Intersection | null) {
    const v = this.viewer;
    if (!hit || !hit.face || !v.clipPlanes.length) return null;
    const hitNormal = hit.face.normal;
    if (hitNormal.dot(ray.direction) <= 0) return null;
    let best: { point: THREE.Vector3; part: Part; normal: THREE.Vector3; t: number } | null = null;
    for (const pl of v.clipPlanes) {
      const t = ray.distanceToPlane(pl);
      if (t === null || t >= hit.distance) continue;
      const point = ray.at(t, new THREE.Vector3());
      if (v.clipPlanes.some(o => o !== pl && o.distanceToPoint(point) < 0)) continue;
      if (!best || t < best.t) best = { point, part: v.partOf(hit.object), normal: pl.normal.clone().negate(), t };
    }
    return best;
  }

  /** The face's normal where it is shown (the hit's normal is in the part's own coordinates, like the face's). */
  private faceNormal(part: Part, face: FaceInfo, hit: THREE.Intersection) {
    if (face.type === "plane" && face.normal) return this.viewer.dirToWorld(part, face.normal);
    const n = (hit as any).normal as THREE.Vector3 | undefined;
    if (n) return this.viewer.dirToWorld(part, n);
    return hit.face ? this.viewer.dirToWorld(part, hit.face.normal) : new THREE.Vector3(0, 0, 1);
  }

  /** Keeps the current snap unless the new one is clearly closer, so markers do not flicker. */
  private hysteresis(next: Snap | null, cursor: THREE.Vector2): Snap | null {
    const cur = this.current;
    if (!cur || !next || cur.kind !== next.kind || next.kind === "onFace" || cur.point.equals(next.point)) return next;
    const scr = new THREE.Vector2();
    if (!this.toScreen(cur.point, scr)) return next;
    const px = scr.distanceTo(cursor);
    return px <= this.radiusPx && px < next.px + 3 && this.isVisible(cur.point, !!cur.section) ? { ...cur, px } : next;
  }

  reset() { this.current = null; this.hint = null; }
}

/**
 * 0°, 90°, 180° and 270° points of a circle or arc: world X (or Y, for a circle
 * square to X) projected into its plane, then turned about the axis. Points an
 * arc does not reach are left out.
 */
export function quadrants(e: EdgeInfo): THREE.Vector3[] {
  const c = new THREE.Vector3(...e.center!), n = new THREE.Vector3(...e.axis!).normalize(), r = e.radius!;
  const u = Math.abs(n.x) > 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0);
  u.addScaledVector(n, -u.dot(n)).normalize();
  const w = n.clone().cross(u);
  const pts = [u, w, u.clone().negate(), w.clone().negate()].map(d => c.clone().addScaledVector(d, r));
  if (e.type === "circle") return pts;
  // On the arc if close to its polyline (chords sag by at most a small fraction of r).
  const seg = new THREE.Line3(), tmp = new THREE.Vector3();
  return pts.filter(p => {
    for (let i = 3; i < e.pts.length; i += 3) {
      seg.set(new THREE.Vector3(e.pts[i - 3], e.pts[i - 2], e.pts[i - 1]), new THREE.Vector3(e.pts[i], e.pts[i + 1], e.pts[i + 2]));
      if (seg.closestPointToPoint(p, true, tmp).distanceTo(p) < 0.02 * r) return true;
    }
    return false;
  });
}

const cornerCache = new WeakMap<Part, Map<number, V3[]>>();

/**
 * Where the extensions of a face's straight edges meet away from any vertex:
 * the sharp corner a fillet or chamfer rounds off. Part-local coordinates.
 */
export function virtualCorners(part: Part, f: FaceInfo): V3[] {
  let m = cornerCache.get(part);
  if (!m) cornerCache.set(part, (m = new Map()));
  const hit = m.get(f.id);
  if (hit) return hit;
  const edges = f.edges.map(i => part.data.edges[i]).filter(Boolean);
  const lines = edges.filter(e => e.type === "line" && e.dir).slice(0, 64);
  const ends = edges.flatMap(e => [e.start, e.end]);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of ends) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); }
  const size = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
  const tol = 1e-6 * size;
  const out: V3[] = [];
  const V = (a: V3) => new THREE.Vector3(a[0], a[1], a[2]);
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    const d1 = V(a.dir!), d2 = V(b.dir!), p1 = V(a.start), p2 = V(b.start);
    const bb = d1.dot(d2), den = 1 - bb * bb;
    if (den < 1e-9) continue;
    const r = p1.clone().sub(p2), c = d1.dot(r), ff = d2.dot(r);
    const q1 = p1.clone().addScaledVector(d1, (bb * ff - c) / den), q2 = p2.clone().addScaledVector(d2, (ff - bb * c) / den);
    if (q1.distanceTo(q2) > tol) continue;
    const x = q1.add(q2).multiplyScalar(0.5);
    if (ends.some(e => x.distanceTo(V(e)) < tol * 100)) continue;
    // Only corners close to both edges: far crossings of unrelated edges are noise.
    const far = (e: EdgeInfo) => Math.min(x.distanceTo(V(e.start)), x.distanceTo(V(e.end))) > Math.max(e.length, 0.5 * size);
    if (far(a) || far(b)) continue;
    if (!out.some(o => x.distanceTo(V(o)) < tol * 100)) out.push([x.x, x.y, x.z]);
  }
  m.set(f.id, out);
  return out;
}
