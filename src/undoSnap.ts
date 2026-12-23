/**
 * Undo snapshots that share long strings.
 *
 * Undo keeps a copy of the whole document per step. A part made from a STEP file, or an assembly of such parts,
 * holds each body as BREP text of megabytes inside the document, so a plain `JSON.stringify` per step stored
 * that text again every time (a 4 MB body: 730 MB after 200 edits). A snapshot here keeps the text of the
 * document with every string of `LONG` characters or more taken out, and those strings themselves beside it.
 * Restoring puts the very same string objects back, so the next snapshot takes the same objects again and all
 * steps share one copy. Nothing is pooled globally: a string lives as long as a snapshot or the document holds it.
 */

/** Strings at least this long are kept beside the text instead of in it. */
export const LONG = 4096;
/** Marks a taken-out string in the text: a private-use character JSON writes as it is, then its index. */
const MARK = "\uE000mcS:";

/** A snapshot: plain JSON text when the document has no long strings, else the text and the strings taken out. */
export type Snap = string | { t: string; b: string[] };

/** A snapshot of `v`. */
export function snap(v: unknown): Snap {
  const b: string[] = [];
  const t = JSON.stringify(v, (_k, x) => {
    // a string that could be read as a mark is taken out too, so restoring never mistakes it
    if (typeof x !== "string" || (x.length < LONG && x.charCodeAt(0) !== 0xe000)) return x;
    b.push(x);
    return MARK + (b.length - 1);
  });
  return b.length ? { t, b } : t;
}

/** A fresh copy of what `s` was taken of; long strings are the snapshot's own objects. */
export function restore<T>(s: Snap): T {
  if (typeof s === "string") return JSON.parse(s) as T;
  const b = s.b;
  return JSON.parse(s.t, (_k, x) => (typeof x === "string" && x.startsWith(MARK) ? b[+x.slice(MARK.length)] : x)) as T;
}

/** True when two snapshots are of equal documents. */
export function sameSnap(a: Snap | null | undefined, c: Snap | null | undefined): boolean {
  if (a == null || c == null) return a === c;
  if (typeof a === "string" || typeof c === "string") return a === c;
  if (a.t !== c.t || a.b.length !== c.b.length) return false;
  for (let i = 0; i < a.b.length; i++) if (a.b[i] !== c.b[i]) return false;
  return true;
}

/** True when `v` is the document `s` was taken of. */
export const isSnapOf = (v: unknown, s: Snap | null | undefined) => sameSnap(snap(v), s);

/** Characters a snapshot keeps of its own, long strings counted once each (for tests and the debug handle). */
export function snapSize(list: Snap[]): { text: number; long: number } {
  const seen = new Set<string>();
  let text = 0, long = 0;
  for (const s of list) {
    if (typeof s === "string") { text += s.length; continue; }
    text += s.t.length;
    for (const x of s.b) if (!seen.has(x)) { seen.add(x); long += x.length; }
  }
  return { text, long };
}
