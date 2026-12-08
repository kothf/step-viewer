/**
 * Routes in an assembly (FRS-mechanisms RT1): the Route panel's draft, its path, following the components the ends
 * are on, and the BOM rows. Pure.
 */
import type { PartDoc, RouteEnd, RouteFeature, Sketch3dFeature, V3 } from "../model/types";
import { autoPath, bendFactor, bendRadius, followEnds, pathSketch, PATH_ID, pipeLength, routeItems, routeMetrics, routeOf, routeProblem, withRadius, withRoute, type RouteMetrics, type RouteProblem } from "./route";
import { sizeRow } from "./sizes";
import { cableItems, cableMetrics, cableSketch, routePoints } from "./cable";

export interface RouteDraft {
  kind: "pipe" | "tube";
  /** The route component being edited. */
  edit?: string;
  /** Table size, "" = typed. */
  dn: string;
  od: number; wall: number;
  mode: "elbow" | "bent";
  /** Typed bend radius, null = the default for the size. */
  r: number | null;
  ends: [RouteEnd | null, RouteEnd | null];
  focus: 0 | 1;
  /** The user chose the size: a picked hole no longer changes it. */
  sized?: boolean;
  /** The path of the route being edited, kept unless an end is picked again. */
  keep?: Sketch3dFeature;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);

export function draftFeature(d: RouteDraft): Pick<RouteFeature, "kind" | "size" | "bend"> {
  const row = sizeRow(d.kind, d.dn);
  return {
    kind: d.kind,
    size: row ? { od: row.od, wall: row.wall, dn: row.dn } : { od: d.od, wall: d.wall },
    bend: d.mode === "elbow" ? { mode: "elbow" } : { mode: "bent", ...(d.r != null ? { r: d.r } : { factor: bendFactor(d.kind) }) },
  };
}

/** An end's way out; a vertex has none of its own, so it leaves along the world axis that leads most towards the other end. */
function outOf(e: RouteEnd, other: RouteEnd): V3 {
  if (len(e.dir) > 1e-9) return e.dir;
  const d = sub(other.at, e.at);
  let k = 0;
  for (let i = 1; i < 3; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i;
  const v: V3 = [0, 0, 0];
  v[k] = d[k] < 0 ? -1 : 1;
  return v;
}

/** The corner points of an automatic path between two ends: stubs of one bend radius plus one diameter, then legs along the axes. */
export function layPath(f: Pick<RouteFeature, "kind" | "size" | "bend">, a: RouteEnd, b: RouteEnd): V3[] {
  const r = bendRadius(f);
  let first: V3[] | null = null;
  // a stub of one bend radius plus a diameter; a longer one when the legs it leaves are too short for their two bends
  for (const stub of [r + f.size.od, 2 * r + f.size.od]) {
    const p = autoPath(a.at, outOf(a, b), b.at, outOf(b, a), stub);
    if (!routeMetrics(pathSketch(PATH_ID, "Path1", p, r)).error) return p;
    first ??= p;
  }
  return first!;
}

export interface DraftPath { sk: Sketch3dFeature; m: RouteMetrics; pts: V3[]; /** The edited route's own path did not take the bend radius and was laid afresh. */ relaid?: boolean }

/** The draft's path once both ends are picked (the edited route's own path while its ends are as they were). */
export function draftPath(d: RouteDraft): DraftPath | null {
  const [a, b] = d.ends;
  if (!a || !b) return null;
  const f = draftFeature(d), r = bendRadius(f);
  const fresh = () => pathSketch(PATH_ID, "Path1", layPath(f, a, b), r);
  let sk = d.keep ? withRadius(d.keep, r) : fresh(), m = routeMetrics(sk), relaid = false;
  if (d.keep && m.error) {
    const sk2 = fresh(), m2 = routeMetrics(sk2);
    if (!m2.error) { sk = sk2; m = m2; relaid = true; }
  }
  return { sk, m, pts: m.pts, ...(relaid ? { relaid } : {}) };
}

/** What stops the draft from being made, as an English key with parameters, or null. */
export function draftProblem(d: RouteDraft, p: DraftPath | null): RouteProblem | { code: "E-RTE-PATH"; text: string; params?: Record<string, string | number> } | null {
  const pr = routeProblem(draftFeature(d));
  if (pr) return pr;
  if (p?.m.error) return { code: "E-RTE-PATH", text: "The bends do not fit between the corners of the path. Use a smaller bend radius or move the ends further apart." };
  return null;
}

export type Where = { at: V3; dir: V3 } | "lost" | null;

/**
 * A route part after the components its ends are on moved (FR-RTE-007). `where` gives an end's place now, "lost" when
 * its reference is gone, null when it is not known yet. Returns null when nothing changes; `relaid` = the path could
 * not follow and was laid afresh.
 */
export function syncRoute(pd: PartDoc, where: (e: RouteEnd) => Where): { doc: PartDoc; relaid: boolean } | null {
  const r = routeOf(pd);
  if (!r) return null;
  let turned = false;
  const follow = (e: RouteEnd): RouteEnd => {
    if (!e.comp || !e.ref) return e;
    const w = where(e);
    if (w === "lost") return e.lost ? e : { ...e, lost: true };
    if (!w) return e;
    const moved = len(sub(w.at, e.at)) > 1e-7, swung = len(sub(w.dir, e.dir)) > 1e-6;
    if (swung) turned = true;
    if (!moved && !swung && !e.lost) return e;
    const { lost: _gone, ...rest } = e;
    return { ...rest, at: w.at, dir: w.dir };
  };
  const ends = r.f.ends.map(follow) as [RouteEnd, RouteEnd];
  if (r.f.kind === "cable") {
    // a cable's path is laid through its ends and clips, so it is laid again wherever they are now
    const f: RouteFeature = { ...r.f, ends, ...(r.f.via ? { via: r.f.via.map(follow) } : {}) };
    const doc = withRoute(pd, f, cableSketch(r.sk.id, r.sk.name, routePoints(f)));
    return JSON.stringify(doc) === JSON.stringify(pd) ? null : { doc, relaid: false };
  }
  const f: RouteFeature = { ...r.f, ends };
  const rad = bendRadius(f);
  let sk = withRadius(r.sk, rad), relaid = false;
  const fol = followEnds(sk, [ends[0].at, ends[1].at]);
  if (fol) sk = fol.sk;
  if (turned || (fol && (!fol.ok || routeMetrics(sk).error))) { sk = pathSketch(r.sk.id, r.sk.name, layPath(f, ends[0], ends[1]), rad); relaid = true; }
  const doc = withRoute(pd, f, sk);
  return JSON.stringify(doc) === JSON.stringify(pd) ? null : { doc, relaid };
}

export interface RouteBomRow { part: string; kind: "pipe" | "elbow" | "cable"; route: "pipe" | "tube" | "cable"; od: number; wall: number; length?: number; angle?: number; qty: number; mass: number | null; material: string; /** Cable rows: the cable's name. */ name?: string }

/** Mass of a hollow run of centreline length `l` mm, kg. */
export const runMass = (od: number, wall: number, l: number, density: number) => ((Math.PI / 4) * (od * od - (od - 2 * wall) ** 2) * l * density) / 1e6;

const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;

/**
 * BOM rows of the route parts (FR-RTE-009): pipe by size and material with its total length (one item), elbows by
 * size and angle with their count. `part` is the English text.
 */
export function routeBom(docs: PartDoc[]): RouteBomRow[] {
  const rows: RouteBomRow[] = [];
  for (const d of docs) {
    const r = routeOf(d);
    if (!r) continue;
    if (r.f.kind === "cable") {
      // cables by name and diameter with their total cut length (one item each)
      for (const it of cableItems(r.f, cableMetrics(r.sk).length)) {
        let row = rows.find(x => x.kind === "cable" && x.name === it.name && Math.abs(x.od - it.od) < 1e-6);
        if (!row) rows.push(row = { part: "", name: it.name, kind: "cable", route: "cable", od: it.od, wall: 0, length: 0, qty: 1, mass: null, material: "" });
        row.length! += it.length * it.qty;
      }
      continue;
    }
    const kind = r.f.kind;
    const m = routeMetrics(r.sk), mat = d.material, { od, wall } = r.f.size;
    const same = (x: RouteBomRow, k: "pipe" | "elbow", angle?: number) => x.kind === k && x.route === kind && Math.abs(x.od - od) < 1e-6 && Math.abs(x.wall - wall) < 1e-6 && x.material === (mat?.name ?? "") && (angle === undefined || Math.abs((x.angle ?? 0) - angle) < 0.05);
    const l = pipeLength(r.f, m);
    if (l > 1e-6) {
      let row = rows.find(x => same(x, "pipe"));
      if (!row) rows.push(row = { part: "", kind: "pipe", route: kind, od, wall, length: 0, qty: 1, mass: mat ? 0 : null, material: mat?.name ?? "" });
      row.length! += l;
      if (row.mass !== null && mat) row.mass += runMass(od, wall, l, mat.density);
    }
    for (const it of routeItems(r.f, m)) {
      if (it.kind !== "elbow") continue;
      let row = rows.find(x => same(x, "elbow", it.angle));
      const bend = m.bends.find(b => Math.abs((b.angle * 180) / Math.PI - it.angle!) < 0.05);
      if (!row) rows.push(row = { part: "", kind: "elbow", route: kind, od, wall, angle: it.angle, qty: 0, mass: mat && bend ? runMass(od, wall, bend.len, mat.density) : null, material: mat?.name ?? "" });
      row.qty += it.qty;
    }
  }
  for (const x of rows) x.part = x.kind === "cable" ? `${x.name}, Ø ${round(x.od, 2)}, ${Math.round(x.length!)} mm` : x.kind === "pipe" ? `${x.route === "pipe" ? "Pipe" : "Tube"} ${round(x.od, 2)} × ${round(x.wall, 2)}, ${Math.round(x.length!)} mm` : `Elbow ${round(x.od, 2)} × ${round(x.wall, 2)}, ${round(x.angle!)}°`;
  return rows;
}
