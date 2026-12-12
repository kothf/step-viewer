// Save bodies (FR-BODY-008): each solid body of a multibody part becomes a part file of its own, and an assembly
// file can put them back together where they were. A saved part holds the body as exact imported geometry at its
// place in the source part; it is a copy, with no link back to the source.
import type { AsmDoc } from "../asm/types";
import { IDENTITY } from "../asm/math";
import { ASM_EXT, packAsm } from "../asm/file";
import { writeRefs, type RefDir } from "../asm/refs";
import { newPart, uid } from "./doc";
import type { MatRef } from "../tools/materials";
import type { PartDoc, V3 } from "./types";

export interface BodyOut {
  /** The body's key in the Bodies folder. */
  key: string;
  /** The part's name (and file name). */
  name: string;
  /** The body as BREP text, in the source part's coordinates. */
  brep: string;
  material?: MatRef;
  color?: V3;
}

const SAFE = /[<>:"/\\|?*\u0000-\u001f]/g;

/** A name usable as a file name: no path characters, no dots or spaces at the ends. */
export function safeName(name: string): string {
  return name.replace(SAFE, "_").replace(/^[\s.]+|[\s.]+$/g, "");
}

/** Why a typed name cannot be used, as an English key; "" when it can. `others` = the other names in the list. */
export function nameProblem(name: string, others: string[]): string {
  const n = name.trim();
  if (!n) return "Type a name.";
  if (safeName(n) !== n) return "Leave out \\ / : * ? \" < > | and dots at the ends.";
  if (others.some(o => o.trim().toLowerCase() === n.toLowerCase())) return "Another body has this name.";
  return "";
}

/** Names made different from each other (and from `taken`) by "(2)", "(3)"…, safe as file names. */
export function freeNames(names: string[], taken: string[] = []): string[] {
  const used = new Set(taken.map(x => x.toLowerCase()));
  return names.map((raw, i) => {
    const base = safeName(raw) || `Body${i + 1}`;
    let n = base;
    for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base} (${k})`;
    used.add(n.toLowerCase());
    return n;
  });
}

/** The part a body is saved as: one imported body, the source's units, the body's material (else the source's). */
export function bodyPart(source: PartDoc, b: BodyOut): PartDoc {
  const pd = newPart(b.name);
  pd.units = structuredClone(source.units);
  pd.features.push({ id: "i", type: "import", name: "Imported1", file: `${source.name}.mcadprt`, brep: b.brep });
  const mat = b.material ?? source.material;
  if (mat) pd.material = structuredClone(mat);
  const color = b.color ?? source.color;
  if (color) pd.color = [...color] as V3;
  return pd;
}

/** An assembly of the saved parts, each fixed where its body was. */
export function bodiesAsm(name: string, source: PartDoc, parts: { name: string; doc: PartDoc }[]): AsmDoc {
  const doc: AsmDoc = { schema: 1, kind: "assembly", id: uid("a_"), name, units: structuredClone(source.units), components: [], parts: {} };
  for (const p of parts) {
    const key = uid("p_");
    doc.parts[key] = { name: p.name, file: `${p.name}.mcadprt`, doc: p.doc };
    doc.components.push({ id: uid("c_"), name: `${p.name}<1>`, part: key, tf: IDENTITY, fixed: true });
  }
  return doc;
}

export interface SavedBodies {
  /** Part file names written, in the bodies' order. */
  parts: string[];
  /** The assembly file written ("" = none asked for). */
  asm: string;
  /** The assembly as written (its parts refer to the files). */
  doc: AsmDoc | null;
  /** Files saved under another name than asked for, since that name was another document's file. */
  renamed: { from: string; to: string }[];
}

/**
 * Writes one part file per body into `dir` and, with `asm`, an assembly file that refers to them. A file of the
 * same name that holds another document is never overwritten: the new one gets "(2)".
 */
export async function saveBodiesInto(dir: RefDir, source: PartDoc, bodies: BodyOut[], asm: string | null, app: string): Promise<SavedBodies> {
  const parts = bodies.map(b => ({ name: b.name, doc: bodyPart(source, b) }));
  const doc = bodiesAsm(asm ?? source.name, source, parts);
  let asmFile = "";
  if (asm != null) {
    const stem = safeName(asm) || "Assembly";
    for (let k = 1; !asmFile; k++) {
      const f = `${k === 1 ? stem : `${stem} (${k})`}${ASM_EXT}`;
      if (!(await dir.read(f))) asmFile = f;
    }
  }
  const w = await writeRefs(doc, dir, new Map(), app, "", asmFile);
  const renamed = w.renamed.filter(r => r.to && r.from.toLowerCase() !== r.to.toLowerCase()).map(r => ({ from: r.from, to: r.to }));
  if (asm != null && asmFile !== `${safeName(asm) || "Assembly"}${ASM_EXT}`) renamed.push({ from: `${safeName(asm) || "Assembly"}${ASM_EXT}`, to: asmFile });
  if (asmFile) await dir.write(asmFile, await packAsm(w.doc, app));
  return { parts: Object.values(w.doc.parts).map(e => e.file ?? ""), asm: asmFile, doc: asmFile ? w.doc : null, renamed };
}
