// Topology optimisation TO2 (docs/FRS-topology.md, FR-TOP-008/009): a new part from a topology result. The source
// part's features are kept, the kept shape (a grown iso surface made a solid by mesh to solid) is added as an
// Imported body and a Combine common cuts the part back to it. The part's own faces keep their names through the
// common, so the topology study's supports and loads go over to a static study of the new part as they are.
import type { PartDoc } from "../model/types";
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
