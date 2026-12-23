// Documents opened from an assembly (FR-ASM-007, FR-DOC-003): Open part, Edit in context, Insert part in place and
// Open sub-assembly put the component's document in a tab of its own, beside the assembly's. The two tabs hold one
// document, as in other CAD apps: showing the assembly takes in what was edited in the part's tab (one undo step in
// the assembly), and showing the part takes in what the assembly changed in it (its material, an undo, a newer file).
// This module is pure: which entry of the assembly a tab stands for, and what goes which way when a tab is shown.
import { toJson } from "./model/file";
import { settleJoins } from "./model/joined";
import type { PartDoc } from "./model/types";
import type { AsmDoc } from "./asm/types";
import { IDENTITY } from "./asm/math";
import { hasContent } from "./asm/inPlace";
import { bare, joinPath } from "./asm/refs";
import { restore, snap, type Snap } from "./undoSnap";

export type AnyDoc = PartDoc | AsmDoc;

/** What ties a document's tab to an assembly's tab. */
export interface DocLink {
  /** The assembly's tab. */
  tab: string;
  /** The entry in the assembly's `parts`; an entry inside a sub-assembly is `<key>/<key>`. */
  key: string;
  /** The document (as `docText`) when both tabs last held the same. */
  sent: string;
  /** The tab's edit counter at that moment: a rebuild refreshes references without an edit, which is not a change. */
  rev: number;
  /** A new part (Insert part in place) that is not in the assembly yet: the component it becomes once it has something in it. */
  place?: { id: string };
  /** Edits were handed over, so closing the assembly without saving leaves them in this tab only. */
  given?: boolean;
}

/** The document as compared between tabs: file hashes inside a sub-assembly move on with every save and are no change. */
export function docText(d: AnyDoc): string {
  return bare(toJson(d));
}

/** The assembly document a key's last step lies in, and the entry itself. */
function find(doc: AsmDoc, key: string): { parts: AsmDoc["parts"]; k: string } | null {
  const steps = key.split("/"), k = steps.pop()!;
  let d: AsmDoc | undefined = doc;
  for (const s of steps) d = d?.parts[s]?.asm;
  return d?.parts[k] ? { parts: d.parts, k } : null;
}
export function entryAt(doc: AsmDoc, key: string): AsmDoc["parts"][string] | null {
  const f = find(doc, key);
  return f ? f.parts[f.k] : null;
}
/** A copy that shares the long texts (imported bodies) with the original, so undo steps hold them once. */
export const copyDoc = <T>(d: T): T => restore<T>(snap(d));
/** The document an entry holds. */
export const entryDoc = (e: AsmDoc["parts"][string]): AnyDoc => e.asm ?? e.doc;

/** The entry's file, relative to the folder of the assembly `doc`; null when it (or a sub-assembly above it) has none. */
export function linkPath(doc: AsmDoc, key: string): string | null {
  const steps = key.split("/");
  let d: AsmDoc | undefined = doc, at = "", path = "";
  for (const s of steps) {
    const e: AsmDoc["parts"][string] | undefined = d?.parts[s];
    if (!e) return null;
    if (!e.link) { if (!e.virtual || !e.asm) return null; path = ""; d = e.asm; continue; }
    path = joinPath(at, e.link.path);
    at = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    d = e.asm;
  }
  return path || null;
}

/** The parts of a parked assembly this module changes. */
export interface AsmSide { doc: AsmDoc; undo: Snap[]; redo: Snap[]; rev: number }

/** Puts a document into a parked assembly's entry as one undo step. */
export function putEntry(st: AsmSide, key: string, doc: AnyDoc) {
  const next = copyDoc(st.doc), f = find(next, key);
  if (!f) return;
  const e = f.parts[f.k];
  if (e.asm) e.asm = copyDoc(doc) as AsmDoc; else e.doc = copyDoc(doc) as PartDoc;
  commit(st, next);
}

/** Adds the new part of an Insert part in place, fixed at the assembly's origin. Returns the component's base name. */
export function placeEntry(st: AsmSide, key: string, id: string, doc: PartDoc, ext: string): string {
  const next = copyDoc(st.doc), base = doc.name.trim() || "Part";
  const n = next.components.filter(c => c.name.startsWith(`${base}<`)).length + 1;
  next.parts[key] = { name: base, file: `${base}${ext}`, doc: copyDoc(doc) };
  next.components.push({ id, name: `${base}<${n}>`, part: key, tf: IDENTITY, fixed: true });
  commit(st, next);
  return base;
}

function commit(st: AsmSide, next: AsmDoc) {
  // a part whose flush faces were joined meanwhile: mates and external references follow
  settleJoins(st.doc, next);
  st.undo.push(snap(st.doc));
  if (st.undo.length > 100) st.undo.shift();
  st.redo.length = 0;
  st.doc = next;
  st.rev++;
}

/**
 * What to do when one of the two tabs is about to be shown, `doc`/`rev` being the opened document's tab and `asm`
 * the assembly:
 * - "give": the tab was edited since both held the same (its edits win, as the open document does in other CAD apps),
 * - "take": the assembly's copy changed and the tab did not,
 * - "same": nothing to pass on, "gone": the assembly has no such entry any more.
 */
export function compareLink(l: DocLink, doc: AnyDoc, rev: number, asm: AsmDoc): "same" | "give" | "take" | "gone" {
  if (l.place) return hasContent(doc as PartDoc) ? "give" : "same";
  const e = entryAt(asm, l.key);
  if (!e || !!e.asm !== ("components" in doc)) return "gone";
  const mine = docText(doc);
  if (rev !== l.rev && mine !== l.sent) return "give";
  const theirs = docText(entryDoc(e));
  return theirs !== l.sent && theirs !== mine ? "take" : "same";
}
