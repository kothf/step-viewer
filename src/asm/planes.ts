// The assembly's own planes (FR-ASM-044): its Top, Front and Right planes and the reference planes made in it. A mate,
// mirror, pattern or in-context sketch names one as a reference of the pseudo component `ASM_HOME`: `@o:XY|YZ|ZX|…` for
// the origin, `@pl:<id>` for a plane. A plane whose references all sit on one component belongs to that component (its
// `home`): it moves with it, and the mate solver sees it as that component's geometry (`@pa:<id>`).
import { frameOn, placePlane, PlaneError, type PlanePlace, type RefGeo } from "../refPlane";
import type { StdKey } from "../model/stdNames";
import type { V3 } from "../model/types";
import { applyDir, applyPoint, compose, IDENTITY, invert } from "./math";
import { originGeo, originOf } from "./refGeo";
import { placeGeo, type Geo } from "./solver";
import type { AsmDoc, AsmPlane, Component, MateRef, Tf } from "./types";

/** The assembly itself as the owner of a reference (no component id starts with @). */
export const ASM_HOME = "@asm";
export const planeRef = (id: string): MateRef => ({ comp: ASM_HOME, face: `@pl:${id}` });
export const planeIdOf = (face: string) => (face.startsWith("@pl:") ? face.slice(4) : null);
/** The assembly's standard planes as references, with their names: Front, Top, Right as other CAD apps list them. */
export const STD_PLANES = [["XZ", "@o:ZX", "Front (XZ)"], ["XY", "@o:XY", "Top (XY)"], ["YZ", "@o:YZ", "Right (YZ)"]] as const;
export type StdPlane = (typeof STD_PLANES)[number][0];
/** The standard plane or origin a reference names, or null. */
export const stdKeyOf = (face: string): StdKey | null => (face === "@o:O" ? "O" : STD_PLANES.find(s => s[1] === face)?.[0] ?? null);

/** Geometry of a named reference in its part's (or sub-assembly's) coordinates, by part key. */
export type PartGeo = (part: string, face: string) => Geo | null;
type Find = (id: string) => Component | undefined;

export interface PlacedPlane {
  home: string;
  /** In the home's coordinates (the world for `ASM_HOME`). */
  local: PlanePlace | null;
  /** Where the home stands now. */
  world: PlanePlace | null;
  error?: { code: string; message: string };
}

/** The component a reference moves with: a flexible sub-assembly's child itself, else its top component; none for a pattern copy. */
function moverOf(doc: AsmDoc, id: string): string {
  if (id === ASM_HOME || id.includes("~")) return ASM_HOME;
  const top = id.split("/")[0];
  return top === id ? id : doc.components.find(c => c.id === top)?.flexible ? id : top;
}

/** The home of every plane: the one component all its references move with, else the assembly. */
export function planeHomes(doc: AsmDoc): Map<string, string> {
  const out = new Map<string, string>();
  for (const p of doc.planes ?? []) {
    const on = new Set(p.refs.map(r => { const j = r.comp === ASM_HOME ? planeIdOf(r.face) : null; return j ? out.get(j) ?? ASM_HOME : moverOf(doc, r.comp); }));
    out.set(p.id, on.size === 1 ? [...on][0] : ASM_HOME);
  }
  return out;
}

const asRef = (g: Geo): RefGeo | null => (g.k === "plane" ? { k: "plane", p: g.p, n: g.n } : g.k === "axis" ? { k: "axis", p: g.p, d: g.d, r: g.r, ...(g.c ? { c: true } : {}) } : g.k === "point" ? { k: "point", p: g.p } : null);
export const placeFrame = (f: PlanePlace, t: Tf): PlanePlace => ({ o: applyPoint(t, f.o), x: applyDir(t, f.x), y: applyDir(t, f.y), n: applyDir(t, f.n) });
const planeGeo = (f: PlanePlace): Geo => ({ k: "plane", p: f.o, n: f.n });

/** Where every plane of the assembly stands. `find` = a component by id, shown copies and sub-assembly children included. */
export function placePlanes(doc: AsmDoc, geo: PartGeo, find: Find = id => doc.components.find(c => c.id === id), depth = 0): Map<string, PlacedPlane> {
  const out = new Map<string, PlacedPlane>();
  if (!doc.planes?.length) return out;
  const homes = planeHomes(doc), inner = geoOf(doc, geo, depth);
  for (const p of doc.planes) {
    const home = homes.get(p.id)!, tf = home === ASM_HOME ? IDENTITY : find(home)?.tf ?? IDENTITY;
    try {
      const gone = () => new PlaneError("E-PLN-GONE", "A reference of this plane is gone or suppressed: edit the plane and pick it again.");
      const conds = p.refs.map(r => {
        let g: Geo | null = null;
        if (r.comp === ASM_HOME) {
          const j = planeIdOf(r.face), q = j ? out.get(j) : null;
          // A plane before it with the same home, or any other seen in the world.
          if (j) g = q ? (q.home === home ? q.local && planeGeo(q.local) : q.world && planeGeo(q.world)) : null;
          else { const o = originOf(r.face); g = o && originGeo(o); }
        } else {
          const c = find(r.comp);
          const l = c && !c.suppressed ? inner(c.part, r.face) : null;
          if (l) g = home === r.comp ? l : placeGeo(l, home === ASM_HOME ? c!.tf : compose(invert(tf), c!.tf));
        }
        // Front looks along -Y, as in a part: Offset from it goes the same way in both.
        if (g?.k === "plane" && originOf(r.face) === "ZX") g = { ...g, n: [-g.n[0], -g.n[1], -g.n[2]] };
        const q = g && asRef(g);
        if (!q) throw gone();
        return { g: q, how: r.how, v: r.v, flip: r.flip };
      });
      const local = placePlane(conds);
      out.set(p.id, { home, local, world: home === ASM_HOME ? local : placeFrame(local, tf) });
    } catch (e) {
      if (!(e instanceof PlaneError)) throw e;
      out.set(p.id, { home, local: null, world: null, error: { code: e.code, message: e.message } });
    }
  }
  return out;
}

/**
 * A face, edge or vertex of a component inside a rigid sub-assembly, as geometry of the sub-assembly itself: `@in:<child
 * path>|<face>`. A mate stores it as the shown component (`<sub>/<child>`); the solver sees the whole sub-assembly move.
 */
export const innerRef = (path: string, face: string) => `@in:${path}|${face}`;
export function innerOf(face: string): { path: string; face: string } | null {
  if (!face.startsWith("@in:")) return null;
  const i = face.indexOf("|");
  return { path: face.slice(4, i), face: face.slice(i + 1) };
}
function innerGeo(sub: AsmDoc, part: string, path: string, face: string, geo: PartGeo, depth: number): Geo | null {
  if (depth > 8) return null;
  const [head, ...rest] = path.split("/"), c = sub.components.find(x => x.id === head);
  if (!c || c.suppressed) return null;
  const e = sub.parts[c.part], key = `${part}/${c.part}`;
  const g = rest.length ? (e?.asm ? innerGeo(e.asm, key, rest.join("/"), face, geo, depth + 1) : null) : geo(key, face);
  return g && placeGeo(g, c.tf);
}

/** `geo` with a sub-assembly's own origin and planes added (its part entry holds an assembly). */
function geoOf(doc: AsmDoc, geo: PartGeo, depth: number): PartGeo {
  const subs = new Map<string, Map<string, PlacedPlane>>();
  return (part, face) => {
    const sub = doc.parts[part]?.asm;
    if (!sub) return geo(part, face);
    const o = originOf(face);
    if (o) return originGeo(o);
    const inside = innerOf(face);
    if (inside) return innerGeo(sub, part, inside.path, inside.face, geo, depth);
    const id = planeIdOf(face);
    if (!id || depth > 8) return null;
    let m = subs.get(part);
    if (!m) subs.set(part, (m = placePlanes(sub, (k, f) => geo(`${part}/${k}`, f), undefined, depth + 1)));
    const w = m.get(id)?.world;
    return w ? planeGeo(w) : null;
  };
}

/**
 * `geo` for a mate solve or a pattern: the assembly's origin and planes answer too. `placed` = `placePlanes` of the
 * document, `copies` = the components patterns and mirrors add, by id (`@in:<id>|<face>` of the assembly).
 */
export function withPlanes(doc: AsmDoc, geo: PartGeo, placed: Map<string, PlacedPlane>, copies?: Map<string, { part: string; tf: Tf }>): PartGeo {
  const inner = geoOf(doc, geo, 0);
  return (part, face) => {
    if (face.startsWith("@pa:")) { const l = placed.get(face.slice(4))?.local; return l ? planeGeo(l) : null; }
    if (part !== ASM_HOME) return inner(part, face);
    const o = originOf(face);
    if (o) return originGeo(o);
    // A pattern's or mirror's copy: where it stands now.
    const copy = innerOf(face), at = copy && copies?.get(copy.path), g = at && inner(at.part, copy!.face);
    if (copy) return at && g ? placeGeo(g, at.tf) : null;
    const w = placed.get(planeIdOf(face) ?? "")?.world;
    return w ? planeGeo(w) : null;
  };
}

/** A reference's geometry in the assembly. */
export function worldRef(doc: AsmDoc, geo: PartGeo, ref: MateRef, placed: Map<string, PlacedPlane>, find: Find = id => doc.components.find(c => c.id === id)): Geo | null {
  const all = withPlanes(doc, geo, placed);
  if (ref.comp === ASM_HOME) return all(ASM_HOME, ref.face);
  const c = find(ref.comp), g = c && all(c.part, ref.face);
  return c && g ? placeGeo(g, c.tf) : null;
}

/** What stands on a component or plane: ids of the planes and mates, names of the patterns, that would lose a reference with it. */
export function usersOf(doc: AsmDoc, hit: (r: MateRef) => boolean): { planes: AsmPlane[]; mates: string[]; patterns: string[] } {
  const planes: AsmPlane[] = [], gone = new Set<string>();
  for (const p of doc.planes ?? []) if (p.refs.some(r => hit(r) || (r.comp === ASM_HOME && gone.has(planeIdOf(r.face) ?? "")))) { planes.push(p); gone.add(p.id); }
  const any = (r: MateRef | null | undefined) => !!r && (hit(r) || (r.comp === ASM_HOME && gone.has(planeIdOf(r.face) ?? "")));
  return {
    planes,
    mates: (doc.mates ?? []).filter(m => [m.a, m.b, m.c, m.d].some(any)).map(m => m.id),
    patterns: (doc.patterns ?? []).filter(p => any(p.dir)).map(p => p.id),
  };
}

/** The next free name "Plane1", "Plane2"… */
export function planeName(doc: AsmDoc): string {
  const used = new Set((doc.planes ?? []).map(p => p.name));
  for (let i = 1; ; i++) if (!used.has(`Plane${i}`)) return `Plane${i}`;
}

/** The assembly's standard plane as a frame, X as a part's standard planes have it. */
export const stdPlace = (k: StdPlane): PlanePlace => (k === "XY" ? { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], n: [0, 0, 1] } : k === "XZ" ? { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], n: [0, -1, 0] } : { o: [0, 0, 0], x: [0, 1, 0], y: [0, 0, 1], n: [1, 0, 0] });
/** A frame on a plane reference's geometry (for drawing it and looking square at it). */
export const frameOfGeo = (g: Geo & { k: "plane" }): PlanePlace => frameOn(g.p as V3, g.n as V3);
