// Topology optimisation TO2 (docs/FRS-topology.md, FR-TOP-008/009): a new part from a topology result. The source
// part's features are kept, the kept shape (a grown iso surface made a solid by mesh to solid) is added as an
// Imported body and a Combine common cuts the part back to it. The part's own faces keep their names through the
// common, so the topology study's supports and loads go over to a static study of the new part as they are.
import type { PartDoc, SkEnt } from "../model/types";
import type { MillResult, P2 } from "./mill";
import { newPart, uid } from "../model/doc";
import { newStudy, type Study } from "../sim/types";

export interface LightenedNames {
  /** Name of the new part, e.g. "Bracket lightened" (already translated). */
  part: string;
  /** Name of the static study on it, e.g. "Topology 1 check". */
  study: string;
}

/** The face a support or a load of the study names first: it names the body the common keeps. */
export function mainFace(st: Study) {
  for (const it of [...st.supports, ...st.loads]) if (it.faces?.length) return it.faces[0];
  return null;
}

/**
 * The lightened part: `src` (up to its rollback bar) + the kept shape `brep` as an Imported body + a Combine common
 * of the body holding the study's first support face with it. Its one study is a static study with the topology
 * study's supports and loads. Throws "E-TOP-NOFACE" when the study names no face.
 */
export function lightenedDoc(src: PartDoc, st: Study, brep: string, names: LightenedNames): PartDoc {
  const main = mainFace(st);
  if (!main) throw new Error("E-TOP-NOFACE");
  const doc: PartDoc = JSON.parse(JSON.stringify(src));
  const fresh = newPart(names.part);
  doc.id = fresh.id;
  doc.name = names.part;
  if (doc.rollback != null) doc.features = doc.features.slice(0, doc.rollback);
  doc.rollback = null;
  delete doc.configs; delete doc.config; delete doc.freezeAfter;
  const used = new Set(doc.features.map(f => f.id));
  const id = (p: string) => { let k = uid(p); while (used.has(k)) k = uid(p); used.add(k); return k; };
  const imp = id("f_"), cmb = id("f_");
  doc.features.push({ id: imp, type: "import", name: "Kept shape", file: "", brep, tol: { v: 0.1 } });
  doc.features.push({ id: cmb, type: "combine", name: "Lighten", op: "common", main: JSON.parse(JSON.stringify(main)), tools: [{ name: `${imp}:f0` }], largest: true });
  const check = newStudy([], "static");
  check.name = names.study;
  check.supports = JSON.parse(JSON.stringify(st.supports));
  check.loads = JSON.parse(JSON.stringify(st.loads));
  doc.studies = [check];
  return doc;
}

/** The standard plane square to each tool axis. Its sketch coordinates are the two other model axes in rising order. */
const MILL_PLANE = ["YZ", "XZ", "XY"] as const;

/**
 * The part for milling (FR-TOP-016): `src` (up to its rollback bar) + one sketch of the pocket outlines (lines and
 * arcs only) on the standard plane square to the tool + a cut through all, both ways. No imported body: the part's
 * own faces and holes stay exact. Its one study is a static study with the topology study's supports and loads.
 */
export function milledDoc(src: PartDoc, st: Study, mills: MillResult | MillResult[], names: LightenedNames): PartDoc {
  // with several tool axes an axis may have nothing to cut: it is left out
  const list = (Array.isArray(mills) ? mills : [mills]).filter((m, _, all) => all.length === 1 || m.loops.length);
  if (list.some(m => m.apart)) throw new Error("E-TOP-APART");
  if (!list.length || !list[0].loops.length) throw new Error("E-TOP-NOPOCKET");
  const doc: PartDoc = JSON.parse(JSON.stringify(src));
  const fresh = newPart(names.part);
  doc.id = fresh.id;
  doc.name = names.part;
  if (doc.rollback != null) doc.features = doc.features.slice(0, doc.rollback);
  doc.rollback = null;
  delete doc.configs; delete doc.config; delete doc.freezeAfter;
  const used = new Set(doc.features.map(f => f.id));
  const id = (p: string) => { let k = uid(p); while (used.has(k)) k = uid(p); used.add(k); return k; };
  for (const mill of list) {
  const along = (3 - mill.u - mill.v) as 0 | 1 | 2, many = list.length > 1;
  const ents: SkEnt[] = [];
  let n = 0;
  const point = (p: P2) => { const k = `p${++n}`; ents.push({ id: k, t: "point", x: p[0], y: p[1] }); return k; };
  for (const loop of mill.loops) {
    // One sketch point per corner of the loop: a piece ends on the point the next one starts on.
    const first = point(loop.segs[0].a);
    let at = first;
    loop.segs.forEach((s, i) => {
      const end = i === loop.segs.length - 1 ? first : point(s.b);
      if (s.t === "line") ents.push({ id: `e${++n}`, t: "line", a: at, b: end });
      // A sketch arc runs counter-clockwise from a to b.
      else ents.push({ id: `e${++n}`, t: "arc", c: point(s.c), a: s.ccw ? at : end, b: s.ccw ? end : at });
      at = end;
    });
  }
  const sk = id("f_"), cut = id("f_");
  doc.features.push({ id: sk, type: "sketch", name: many ? `Pockets ${"XYZ"[along]}` : "Pockets", plane: { std: MILL_PLANE[along] }, ents, rels: [], dims: [] });
  doc.features.push({ id: cut, type: "extrude", name: many ? `Lighten ${"XYZ"[along]}` : "Lighten", sketch: sk, op: "cut", end: "through2", depth: { v: 10 } });
  }
  const check = newStudy([], "static");
  check.name = names.study;
  check.supports = JSON.parse(JSON.stringify(st.supports));
  check.loads = JSON.parse(JSON.stringify(st.loads));
  doc.studies = [check];
  return doc;
}
