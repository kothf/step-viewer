// The autosave journal (FR-STO-003): unsaved parts, assemblies and drawings are kept in the browser's local storage,
// so work comes back after a crash, a closed window or a reload. One entry per document, by its id.
import type { PartDoc } from "./types";
import type { AsmDoc } from "../asm/types";
import type { DrawingDoc } from "../drawing/types";
import { validate } from "./file";
import { validateAsm } from "../asm/file";
import { validateDrawing } from "../drawing/file";

const JOURNAL = "mcad:journal";

export type JournalEntry =
  | { kind: "part"; doc: PartDoc; at: string; fileName: string }
  | { kind: "assembly"; doc: AsmDoc; at: string; fileName: string }
  | { kind: "drawing"; doc: DrawingDoc; at: string; fileName: string };
export type JournalDoc = PartDoc | AsmDoc | DrawingDoc;

/**
 * Keeps an unsaved document; false when the browser had no room for it (or no storage at all), so the caller can
 * say that this work would not come back after a crash. A drawing of a STEP file is not kept: its model is too big.
 */
export function journalSave(doc: JournalDoc, fileName: string): boolean {
  if (doc.kind === "drawing" && doc.source.kind === "file") return true;
  const entry = { kind: doc.kind, doc, at: new Date().toISOString(), fileName };
  try { localStorage.setItem(`${JOURNAL}:${doc.id}`, JSON.stringify(entry)); return true; }
  catch {
    // an older copy of the same document must not come back in its place
    try { localStorage.removeItem(`${JOURNAL}:${doc.id}`); } catch { /* private mode */ }
    return false;
  }
}
export function journalDrop(id: string) {
  try { localStorage.removeItem(`${JOURNAL}:${id}`); } catch { /* private mode */ }
}
/** Every kept document, newest first; a damaged entry, or one this version cannot read, is dropped. */
export function journalList(): JournalEntry[] {
  const out: JournalEntry[] = [];
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k?.startsWith(`${JOURNAL}:`)) keys.push(k); }
    for (const k of keys) {
      try {
        const e = JSON.parse(localStorage.getItem(k)!) as JournalEntry;
        // entries written before 1.1017.0 have no kind: they are parts
        const kind = e.kind ?? "part";
        if (kind === "part") e.doc = validate(e.doc as unknown as Record<string, unknown>);
        else if (kind === "assembly") validateAsm(e.doc as AsmDoc);
        else if (kind === "drawing") validateDrawing(e.doc as DrawingDoc);
        else throw new Error("kind");
        if (typeof e.at !== "string") throw new Error("at");
        out.push({ ...e, kind } as JournalEntry);
      } catch { localStorage.removeItem(k); }
    }
  } catch { /* private mode */ }
  return out.sort((a, b) => b.at.localeCompare(a.at));
}

let onFull: ((name: string) => void) | null = null;
const warned = new Set<string>();
/** Says what to do when the journal has no room (main.ts: a warning toast). */
export function onJournalFull(fn: (name: string) => void) { onFull = fn; }
/** journalSave that warns once per document and session when the work could not be kept. */
export function journalKeep(doc: JournalDoc, fileName: string): boolean {
  const ok = journalSave(doc, fileName);
  if (ok) warned.delete(doc.id);
  else if (!warned.has(doc.id)) { warned.add(doc.id); onFull?.(fileName || doc.name); }
  return ok;
}
