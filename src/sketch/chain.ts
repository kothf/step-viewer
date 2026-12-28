// Select chain (FR-SK-045): the curves joined end to end with a sketch curve, for the right-click menu and a double-click.
// Broader than the editor's `chainOf` (which Offset and the slot tools need: lines and arcs on shared points only):
// splines and elliptical arcs count, and ends are joined by a shared point, a Coincident relation or lying in one place.

import type { SkEnt } from "../model/types";

/** Two ends nearer than this (mm) are in one place: tighter than any gap a person would draw. */
const JOIN = 1e-4;

/** The two end points of an open curve; null for circles, ellipses, closed splines, points and text. */
export function curveEnds(e: SkEnt): [string, string] | null {
  if (e.t === "line" || e.t === "arc") return [e.a, e.b];
  if (e.t === "ellipse") return e.p0 && e.p1 ? [e.p0, e.p1] : null;
  if (e.t === "spline") {
    if (e.closed || e.pts.length < 2) return null;
    // A conic keeps its top vertex between its ends; an open spline runs from its first point to its last.
    return [e.pts[0], e.pts[e.pts.length - 1]];
  }
  return null;
}

/** A curve a chain can hold: open, drawn here (no hidden model edge copy) and not inside a placed block. */
const chains = (e: SkEnt) => !e.id.includes("~") && !("ref" in e && e.ref) && !!curveEnds(e);

/**
 * The curves of the chain through curve `id`, in order; [] when it cannot be in one. The chain stops at an open end and
 * where three or more curves meet, and keeps to the kind it started on: construction or not.
 */
export function chainThrough(sk: { ents: SkEnt[]; rels: { t: string; e: string[] }[] }, id: string): string[] {
  const byId = new Map(sk.ents.map(e => [e.id, e]));
  const seed = byId.get(id);
  if (!seed || !chains(seed)) return [];
  const cons = (e: SkEnt) => !!(e as { cons?: boolean }).cons;
  const curves = sk.ents.filter(e => chains(e) && cons(e) === cons(seed));
  // Ends that are one place share a node.
  const up = new Map<string, string>();
  const find = (k: string): string => { const p = up.get(k); if (p === undefined || p === k) return k; const r = find(p); up.set(k, r); return r; };
  const join = (a: string, b: string) => { const x = find(a), y = find(b); if (x !== y) up.set(x, y); };
  for (const r of sk.rels) if (r.t === "coincident") for (let i = 1; i < r.e.length; i++) join(r.e[0], r.e[i]);
  const ends = [...new Set(curves.flatMap(e => curveEnds(e)!))];
  const at = ends.map(p => byId.get(p)).filter((p): p is SkEnt & { t: "point" } => p?.t === "point").sort((a, b) => a.x - b.x);
  for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length && at[j].x - at[i].x <= JOIN; j++) if (Math.abs(at[j].y - at[i].y) <= JOIN) join(at[i].id, at[j].id);
  const nodes = (e: SkEnt) => curveEnds(e)!.map(find);
  const use = new Map<string, SkEnt[]>();
  for (const e of curves) for (const n of nodes(e)) use.set(n, [...(use.get(n) ?? []), e]);
  const seen = new Set([id]);
  const walk = (from: string) => {
    const out: string[] = [];
    for (let n = from; ;) {
      const here = use.get(n) ?? [];
      const next = here.length === 2 ? here.find(e => !seen.has(e.id)) : undefined;
      if (!next) return out;
      seen.add(next.id);
      out.push(next.id);
      const [a, b] = nodes(next);
      n = a === n ? b : a;
    }
  };
  const [a, b] = nodes(seed);
  const fwd = walk(b);
  return [...walk(a).reverse(), id, ...fwd];
}
