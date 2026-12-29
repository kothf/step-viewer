// The part an inserted part came from (Insert part): what of its document the body is made of, so an edit of a property
// or a comment there is no change, and whether taking it would put a part inside itself.
import { activate } from "./configs";
import type { ImportFeature, PartDoc } from "./types";

/** A short hash (cyrb53) of the parts of a document that decide its body. */
export function bodyHash(d: PartDoc): string {
  const text = JSON.stringify([d.features, d.vars ?? [], d.rollback ?? null, d.naming ?? 0, d.joinFaces ?? 0, d.joinAfter ?? 0], (k, v) => (k === "comment" || k === "hidden" ? undefined : v));
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** The source in the configuration the body is taken from (its active one when that one is gone). */
export function sourceAs(d: PartDoc, config?: string): PartDoc {
  const out = structuredClone(d);
  if (config && out.config !== config && out.configs?.some(c => c.name === config)) activate(out, config);
  return out;
}

/** Whether `src` is `part` itself or already holds it: the body would contain itself. */
export const holdsPart = (src: PartDoc, part: PartDoc) => src.id === part.id || src.features.some(f => f.type === "import" && f.src?.id === part.id);

/** The linked inserted parts of a document. */
export const linkedImports = (d: PartDoc) => d.features.filter((f): f is ImportFeature & { src: NonNullable<ImportFeature["src"]> } => f.type === "import" && !!f.src);
