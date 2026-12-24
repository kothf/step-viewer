// Flush faces joined in parts made before face naming 4 (PartDoc.joinFaces): what has to hold before such a part is
// joined, and what happens to the names others keep of its faces. A face that went maps to the joined one; anything
// that would come out another size or be gone (a seam edge, an edge that runs on, a load's area) keeps the seams.
import type { AsmDoc } from "../asm/types";
import type { DrawingDoc } from "../drawing/types";
import type { EdgeRef, FaceRef, PartDoc } from "./types";
import type { Rebuild } from "./kernelClient";
import { fixRefsIn } from "./refFix";

export type JoinMap = Record<string, string>;

/**
 * Names that went, each with the face it is part of now (one that went into two faces has no single answer and maps
 * to ""), and names that stayed on a face that grew, each with itself.
 */
export function joinMap(joins: [string, string][], names: string[]): JoinMap {
  const step = new Map<string, Set<string>>();
  for (const [a, b] of joins) (step.get(a) ?? step.set(a, new Set()).get(a)!).add(b);
  const have = new Set(names), out: JoinMap = {};
  for (const a of step.keys()) {
    if (have.has(a)) { out[a] = a; continue; }
    const ends = new Set<string>(), seen = new Set<string>();
    const go = (n: string) => { if (seen.has(n)) return; seen.add(n); if (have.has(n)) ends.add(n); else step.get(n)?.forEach(go); };
    go(a);
    if (ends.size) out[a] = ends.size === 1 ? [...ends][0] : "";
  }
  return out;
}

const joinedSets = new WeakMap<JoinMap, Set<string>>();
/** Whether a face went or is one that grew. */
const involved = (m: JoinMap, n: string) => {
  let s = joinedSets.get(m);
  if (!s) joinedSets.set(m, s = new Set([...Object.keys(m), ...Object.values(m)]));
  return s.has(n);
};

/** The names of an edge (or a corner's faces) after the join; null when it is a seam or runs on past one. */
function keyAfter(names: string[], m: JoinMap): string[] | null {
  if (names.filter(n => involved(m, n)).length > 1) return null;
  const out = names.map(n => m[n] ?? n);
  return out.includes("") ? null : out;
}

/** A face, edge, vertex, path or cam reference (asm/refGeo.ts) after the join; null = it would be lost or change its extent. */
export function refAfter(ref: string, m: JoinMap): string | null {
  const kind = ref.slice(0, 3);
  if (kind === "@o:") return ref;
  if (!ref.startsWith("@")) return (m[ref] ?? ref) || null;
  const body = ref.slice(3);
  if (kind === "@v:") {
    // A corner stays one while three different faces meet there.
    const to = body.split("|").map(n => m[n] ?? n), u = [...new Set(to)];
    return u.includes("") || (u.length < 3 && u.length < to.length) ? null : kind + u.sort().join("|");
  }
  if (kind === "@c:") return body.split("|").some(n => involved(m, n)) ? null : ref;
  const parts = body.split(";").map(p => keyAfter(p.replace(/^@e:/, "").split("|"), m));
  if (parts.some(p => !p)) return null;
  const pre = body.startsWith("@e:") ? "@e:" : "";
  return kind + parts.map(p => pre + [...p!].sort().join("|")).join(";");
}

const near = (a: number, b: number, t: number) => Math.abs(a - b) <= t;
/** Two values of one shape with every number within `t`. */
function alike(a: unknown, b: unknown, t: number): boolean {
  if (typeof a === "number" && typeof b === "number") return near(a, b, t);
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => alike(x, b[i], t));
  return a === b;
}

/** Every string inside a value. */
function strings(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(v);
  else if (v && typeof v === "object") for (const x of Object.values(v)) strings(x, out);
  return out;
}

/**
 * Whether a part may take its flush faces joined: built both ways (`a` with the seams, `b` joined) it must be the same
 * model, every reference in its features must name the face that took its face in, and no study, face colour or mate
 * reference may lose or change its face.
 */
export function mayJoin(doc: PartDoc, a: Rebuild, b: Rebuild): boolean {
  const m = b.joins;
  if (!m || !Object.keys(m).length || !a.props || !b.props) return false;
  const rel = (x: number, y: number) => near(x, y, 1e-6 * Math.max(1, Math.abs(x)));
  if (!rel(a.props.volume, b.props.volume) || !rel(a.props.area, b.props.area)) return false;
  if (a.statuses.length !== b.statuses.length || a.statuses.some((s, i) => s.ok !== b.statuses[i].ok || s.code !== b.statuses[i].code || s.warning !== b.statuses[i].warning)) return false;
  const bodies = (r: Rebuild) => r.bodies ?? [];
  if (bodies(a).length !== bodies(b).length || bodies(a).some((x, i) => x.key !== bodies(b)[i].key || !rel(x.volume, bodies(b)[i].volume))) return false;
  // Sketch planes and hole faces where they were, and sketch curves on model edges as long as they were.
  for (const [id, f] of Object.entries(a.frames)) { const g = b.frames[id]; if (!g || !alike([f.o, f.x, f.y, f.n], [g.o, g.x, g.y, g.n], 1e-6)) return false; }
  const sk = (r: Rebuild, id: string) => (r.sketches?.[id] ?? doc.features.find(f => f.id === id)) as { ents?: unknown[]; pts?: unknown[]; rels?: { dangling?: boolean }[] } | undefined;
  const shape = (s: ReturnType<typeof sk>) => [(s?.ents ?? s?.pts ?? []).map(e => Object.values(e as object)), (s?.rels ?? []).map(x => !!x.dangling)];
  for (const id of new Set([...Object.keys(a.sketches ?? {}), ...Object.keys(b.sketches ?? {})])) if (!alike(shape(sk(a, id)), shape(sk(b, id)), 1e-6)) return false;
  for (const fixes of Object.values(b.refs ?? {})) for (const x of fixes) {
    if (!x.found) continue;
    const from = JSON.parse(x.from) as FaceRef | EdgeRef;
    const names = "faces" in from ? from.faces : [from.name], to = "faces" in x.to ? x.to.faces : [x.to.name];
    if (names.map(n => m[n] ?? n).sort().join("|") !== [...to].sort().join("|")) return false;
  }
  if (Object.keys(doc.faceColors ?? {}).some(n => involved(m, n))) return false;
  if (strings(doc.studies).some(s => involved(m, s))) return false;
  return (doc.mateRefs ?? []).every(r => r.faces.every(n => refAfter(n, m) !== null));
}

/** Turns the part to its joined faces (in place); its mate references follow. `after` = the features to join after (`PartDoc.joinAfter`). */
export function joinPart(doc: PartDoc, m: JoinMap, after?: string[]) {
  doc.joinFaces = m;
  if (after) doc.joinAfter = after;
  for (const r of doc.mateRefs ?? []) r.faces = [...new Set(r.faces.map(n => refAfter(n, m) ?? n))];
}

const MERGING = new Set(["extrude", "revolve", "sweep", "loft", "rib", "mirror", "lpattern", "cpattern", "spattern"]);

/** Whether a part comes from before face naming 4 and may have seams to join. Rolled back, not everything is built; other configurations could come out differently. */
export function canJoin(doc: PartDoc): boolean {
  return (doc.naming ?? 0) < 4 && doc.joinFaces === undefined && doc.rollback == null && (doc.configs?.length ?? 0) <= 1
    && doc.features.filter(f => MERGING.has(f.type) && !f.suppressed).length >= 2;
}

/**
 * An older part with its flush faces joined, or null when it must keep its seams. First as a new part is built, joining
 * after each feature. Where that changes a feature (a sketch on an edge that would run on), the features keep their
 * seams and the finished body is joined (`joinAfter`; with `late` only that is tried). `build` evaluates a document;
 * `doc` is left as it is.
 */
export function joinOlder(doc: PartDoc, build: (d: PartDoc) => Rebuild, late = false): PartDoc | null {
  if (!canJoin(doc)) return null;
  const shown = build(doc);
  const all = doc.features.map(f => f.id);
  for (const after of late ? [all] : [undefined, all]) {
    const r = build({ ...doc, joinFaces: {}, ...(after ? { joinAfter: after } : {}) });
    if (!mayJoin(doc, shown, r)) continue;
    const out = structuredClone(doc);
    for (const f of out.features) fixRefsIn(f, r.refs?.[f.id] ?? []);
    joinPart(out, r.joins!, after);
    return out;
  }
  return null;
}

/** The part a component id leads to, through sub-assemblies and pattern instances (`<pattern>~<seed>~<k>`). */
function partOf(doc: AsmDoc, id: string): PartDoc | undefined {
  let at: AsmDoc | undefined = doc, part: PartDoc | undefined;
  for (const seg of id.split("/")) {
    const s = seg.includes("~") ? seg.split("~")[1] : seg;
    const e: AsmDoc["parts"][string] | undefined = at?.parts[at.components.find(c => c.id === s)?.part ?? ""];
    at = e?.asm; part = e?.asm ? undefined : e?.doc;
  }
  return part;
}

/** The parts of `next` that came in joined and were not in `before` (their documents, at any depth). */
function gained(before: AsmDoc | undefined, next: AsmDoc, out = new Map<PartDoc, JoinMap>()): Map<PartDoc, JoinMap> {
  for (const [k, e] of Object.entries(next.parts)) {
    const was = before?.parts[k];
    if (!was) continue;
    if (e.asm) gained(was.asm, e.asm, out);
    else if (e.doc?.joinFaces && was.doc && was.doc.id === e.doc.id && !was.doc.joinFaces) out.set(e.doc, e.doc.joinFaces);
  }
  return out;
}

/**
 * An assembly whose parts were edited (`before` → `next`): names of faces that a part joined meanwhile are replaced by
 * the joined face's in mates, features, patterns and external references. A part something would lose a face or edge of
 * keeps its seams here (`joinFaces: false`). Changes `next` in place.
 */
export function settleJoins(before: AsmDoc, next: AsmDoc) {
  const got = gained(before, next);
  if (!got.size) return;
  const keep = new Set<PartDoc>();
  const level = (doc: AsmDoc, write: boolean) => {
    const of = (id: unknown) => { const p = typeof id === "string" ? partOf(doc, id) : undefined, m = p && !keep.has(p) ? got.get(p) : undefined; return m ? { p: p!, m } : null; };
    const walk = (v: unknown, centre = false) => {
      if (!v || typeof v !== "object") return;
      const o = v as Record<string, unknown>;
      const hit = of(o.comp);
      if (hit) for (const k of ["face", "ref"]) if (typeof o[k] === "string") {
        const r = centre && involved(hit.m, o[k] as string) ? null : refAfter(o[k] as string, hit.m);
        if (r === null) keep.add(hit.p); else if (write) o[k] = r;
      }
      const on = of((o.ctx as { comp?: string } | undefined)?.comp);
      // Joined after its last feature, a part still knows its edges as they were (`Modeller.oldEdges`): converted ones stay.
      if (on && Array.isArray(o.faces) && !on.p.joinAfter) {
        const r = keyAfter(o.faces as string[], on.m);
        if (!r) keep.add(on.p); else if (write) o.faces = r;
      }
      for (const c of Object.values(o)) walk(c, centre);
    };
    for (const mt of doc.mates ?? []) walk(mt, mt.type === "pcentre");
    const { parts, mates: _m, studies, ...rest } = doc;
    walk(rest);
    // A study's faces are areas (loads, supports): one that grows is another study.
    if (!write) for (const s of strings(studies)) {
      const i = s.indexOf("@"), hit = i > 0 ? of(s.slice(0, i)) : null;
      if (hit && s.slice(i + 1).split("|").some(n => involved(hit.m, n))) keep.add(hit.p);
    }
    for (const e of Object.values(parts)) { if (e.asm) level(e.asm, write); else walk(e.doc); }
  };
  level(next, false);
  for (const p of keep) p.joinFaces = false;
  level(next, true);
}

/** Every part document of a drawing's source. */
function sourceParts(src: DrawingDoc["source"], asm?: AsmDoc): PartDoc[] {
  if (asm) return Object.values(asm.parts).flatMap(e => (e.asm ? sourceParts(src, e.asm) : e.doc ? [e.doc] : []));
  return src.kind === "part" ? [src.doc] : src.kind === "asm" ? sourceParts(src, src.doc) : [];
}

/**
 * A drawing that takes a newer model (`before` = its source until now): annotations on faces a part joined meanwhile
 * follow, and a part whose joining would lose or lengthen an annotated edge is drawn with its seams (`source.seams`,
 * part document ids). Changes `d` in place.
 */
export function settleDrawing(before: DrawingDoc["source"], d: DrawingDoc) {
  const src = d.source;
  if (src.kind === "file" || src.kind !== before.kind) return;
  const was = new Map(sourceParts(before).map(p => [p.id, p]));
  const maps = new Map<string, JoinMap>();
  for (const p of sourceParts(src)) if (p.joinFaces && was.has(p.id) && !was.get(p.id)!.joinFaces && !src.seams?.includes(p.id)) maps.set(p.id, p.joinFaces);
  if (!maps.size) return;
  const seams = new Set<string>();
  const visit = (v: unknown, write: boolean) => {
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.e === "string" && Array.isArray(o.h)) {
      const names = o.e.split("|"), first = names.find(n => n.includes("@"));
      const comp = src.kind === "asm" && first ? first.slice(0, first.indexOf("@")) : "";
      const p = src.kind === "asm" ? partOf(src.doc, comp) : src.doc, m = p && !seams.has(p.id) ? maps.get(p.id) : undefined;
      if (m) {
        const bare = names.map(n => (comp && n.startsWith(`${comp}@`) ? n.slice(comp.length + 1) : n));
        const r = bare.includes("§") && bare.some(n => involved(m, n)) ? null : keyAfter(bare, m);
        if (!r) seams.add(p!.id);
        else if (write) o.e = r.map(n => (comp && n !== "§" ? `${comp}@${n}` : n)).sort().join("|");
      }
    }
    for (const c of Object.values(o)) visit(c, write);
  };
  for (const s of d.sheets) visit(s.annots, false);
  if (seams.size) src.seams = [...new Set([...(src.seams ?? []), ...seams])];
  for (const s of d.sheets) visit(s.annots, true);
}

/** The document a drawing builds: parts named in `source.seams` with their seams. */
export function seamed<T extends PartDoc | AsmDoc>(doc: T, seams?: string[]): T {
  if (!seams?.length) return doc;
  if ("parts" in doc) return { ...doc, parts: Object.fromEntries(Object.entries(doc.parts).map(([k, e]) => [k, e.asm ? { ...e, asm: seamed(e.asm, seams) } : e.doc ? { ...e, doc: seamed(e.doc, seams) } : e])) };
  return doc.joinFaces && seams.includes(doc.id) ? { ...doc, joinFaces: false } : doc;
}
