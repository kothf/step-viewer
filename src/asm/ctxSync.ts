// In-context references (FR-ASM-030) followed through sub-assemblies: which face or edge each reference names
// now, read from the flattened document, so a reference to a part three sub-assemblies down follows it too.
import type { AsmDoc, Component } from "./types";
import type { V3 } from "../model/types";
import { applyDir, applyPoint, compose, invert } from "./math";
import { flattenSubs } from "./patterns";
import { ASM_HOME, placePlanes, worldRef } from "./planes";
import { placeGeo, type Geo } from "./solver";
import { ctxEdgeRefs, ctxRefs, findCtxEdge, moveEdgeGeo, syncCtx, type CtxEdgeSeen } from "../model/context";

/** What the assembly knows about each part's faces and edges, in part coordinates, by flattened part key. */
export interface CtxGeoSource {
  face(part: string, face: string): Geo | undefined;
  edges(part: string): CtxEdgeSeen[] | undefined;
}

export interface CtxSyncResult { changed: number; missing: number }

const finite = (v: readonly number[]) => v.every(Number.isFinite);
const unit = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };

/** A placed plane that a sketch can stand on: finite numbers and a normal of some length. */
export function usablePlane(g: { p: V3; n: V3 }): boolean {
  return finite(g.p) && finite(g.n) && Math.hypot(g.n[0], g.n[1], g.n[2]) > 1e-9;
}

/** The deepest sub-assembly nesting `flattenSubs` takes apart. */
export const MAX_SUB_DEPTH = 8;

/**
 * Moves every unlocked external reference of the in-context parts in `doc` to where its face or edge is now
 * (the parts are changed in place). `flat` = `doc` with pattern instances and sub-assemblies flattened (ids
 * `<comp>/<child>`, part keys `<key>/<subkey>`), so a reference may name a component at any depth. Parts inside a
 * sub-assembly keep references in that sub-assembly's own ids; they are followed inside it (relative placements do
 * not depend on where the sub-assembly sits), with `prefix` = its part key path for the geometry. A reference whose
 * component, host or face is gone, suppressed or gives no sensible plane stays where it was and counts as missing.
 */
export function syncAsmContext(doc: AsmDoc, flat: AsmDoc, geo: CtxGeoSource, prefix = "", depth = 0): CtxSyncResult {
  const out: CtxSyncResult = { changed: 0, missing: 0 };
  const byId = new Map<string, Component>();
  for (const c of flat.components) byId.set(c.id, c);
  const live = (id: string) => { const c = byId.get(id); return c && !c.suppressed ? c : undefined; };
  const local = (part: string, face: string) => geo.face(prefix + part, face) ?? null;
  const placed = placePlanes(doc, local, id => byId.get(id));
  for (const [key, entry] of Object.entries(doc.parts)) {
    if (entry.asm) {
      if (depth >= MAX_SUB_DEPTH) continue;
      const r = syncAsmContext(entry.asm, flattenSubs(entry.asm), geo, `${prefix}${key}/`, depth + 1);
      out.changed += r.changed; out.missing += r.missing;
      continue;
    }
    if (!entry.doc || (!ctxRefs(entry.doc).length && !ctxEdgeRefs(entry.doc).length)) continue;
    const r = syncCtx(entry.doc, ref => {
      // A plane of the assembly itself (FR-ASM-044) has no component.
      const host = live(ref.host), own = ref.comp === ASM_HOME, c = own ? undefined : live(ref.comp);
      if (!host || (!own && (!c || c.id === host.id))) return null;
      const f = c ? geo.face(prefix + c.part, ref.face) : undefined;
      const g = own ? worldRef(doc, local, ref, placed) : f ? placeGeo(f, c!.tf) : null;
      if (!g || g.k !== "plane" || !usablePlane(g)) return null;
      const inv = invert(host.tf), w = g;
      const p = applyPoint(inv, w.p), n = applyDir(inv, w.n);
      return usablePlane({ p, n }) ? { p, n: unit(n) } : null;
    }, ext => {
      // A converted edge: found again on its component by faces and place, then seen from the host.
      const host = live(ext.ctx.host), c = live(ext.ctx.comp);
      if (!host || !c || c.id === host.id) return null;
      const list = geo.edges(prefix + c.part), e = list && findCtxEdge(list, ext);
      if (!e || !finite(e.geo.start) || !finite(e.geo.end) || !finite(e.geo.mid)) return null;
      const m = compose(invert(host.tf), c.tf);
      return { geo: moveEdgeGeo(e.geo, q => applyPoint(m, q), q => applyDir(m, q)), hint: e.geo.mid };
    });
    out.changed += r.changed; out.missing += r.missing.length;
  }
  return out;
}

/**
 * Flattened part keys of every component that a converted in-context edge names, at any depth (the assembly keeps
 * edges only for those parts).
 */
export function ctxEdgeParts(doc: AsmDoc, flat: AsmDoc, prefix = "", depth = 0, out = new Set<string>()): Set<string> {
  for (const [key, entry] of Object.entries(doc.parts)) {
    if (entry.asm) { if (depth < MAX_SUB_DEPTH) ctxEdgeParts(entry.asm, flattenSubs(entry.asm), `${prefix}${key}/`, depth + 1, out); continue; }
    if (!entry.doc) continue;
    for (const { ext } of ctxEdgeRefs(entry.doc)) { const c = flat.components.find(x => x.id === ext.ctx.comp); if (c) out.add(prefix + c.part); }
  }
  return out;
}

/** Whether `asm` is the assembly `id` or holds it in a sub-assembly at any depth (inserting it would loop). */
export function holdsAssembly(asm: AsmDoc, id: string, depth = 0): boolean {
  if (asm.id === id) return true;
  if (depth > MAX_SUB_DEPTH * 4) return true;
  return Object.values(asm.parts).some(p => !!p.asm && holdsAssembly(p.asm, id, depth + 1));
}
