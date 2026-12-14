// Pins on faces (docs/FRS-ai.md 7, AIV5): the answer names the places its remarks are about in square brackets
// ([Fillet1], [#2], [face:<name>]); each such place gets a numbered pin on the model and a chip in the answer.
// This module is pure: it reads the tags and says where on a face a pin goes.
import type { FaceInfo } from "../../topology";

export type PinRef = { kind: "feature"; id: string; name: string } | { kind: "mark"; n: number } | { kind: "face"; face: string };

export interface Pin {
  /** 1, 2, … in the order the answer first names the places. */
  n: number;
  ref: PinRef;
  /** The sentence that names it first, tags written as plain names. */
  remark: string;
}

/** A piece of the answer: plain text, or a tag that became pin `pin`. */
export type Segment = { text: string } | { pin: number; text: string };

export interface Remarks { parts: Segment[]; pins: Pin[] }

export interface Known {
  /** The part's features: id and name. */
  features: { id: string; name: string }[];
  /** Numbers of the marks the user drew with the request. */
  marks: number[];
  /** Face names of the shown part. */
  faces?: Set<string>;
}

/** Most pins one answer gets. */
export const MAX_PINS = 12;
/** Longest remark kept with a pin. */
export const REMARK_MAX = 200;

const TAG = /\[([^[\]\n]{1,80})\]/g;

const refKey = (r: PinRef) => r.kind === "feature" ? `f:${r.id}` : r.kind === "mark" ? `m:${r.n}` : `s:${r.face}`;

/** What a tag's text names, or null when it names nothing the model has (the tag then stays as written). */
export function readTag(raw: string, k: Known): PinRef | null {
  const s = raw.trim();
  const m = /^#\s*(\d{1,3})$/.exec(s) ?? /^(?:mark|метка)\s*#?\s*(\d{1,3})$/i.exec(s);
  if (m) { const n = +m[1]; return k.marks.includes(n) ? { kind: "mark", n } : null; }
  const f = /^face\s*:\s*(.+)$/i.exec(s);
  if (f) { const face = f[1].trim(); return !k.faces || k.faces.has(face) ? { kind: "face", face } : null; }
  const low = s.toLowerCase();
  const feat = k.features.find(x => x.name.toLowerCase() === low) ?? k.features.find(x => x.id === s);
  return feat ? { kind: "feature", id: feat.id, name: feat.name } : null;
}

/** The sentences of a text with where each starts. */
function sentences(text: string): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = [];
  const re = /[.!?](?=\s|$)|\n/g;
  let at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    // A full stop inside a tag ([face:a.b]) or a number (2.5) does not end a sentence.
    const end = m.index + 1;
    if (insideTag(text, m.index)) continue;
    out.push({ at, end });
    at = end;
  }
  if (at < text.length) out.push({ at, end: text.length });
  return out;
}

function insideTag(text: string, i: number) {
  const open = text.lastIndexOf("[", i), close = text.lastIndexOf("]", i), nl = text.lastIndexOf("\n", i);
  if (open < 0 || open < close || open < nl) return false;
  const shut = text.indexOf("]", i), next = text.indexOf("\n", i);
  return shut > i && (next < 0 || shut < next);
}

/** Splits an answer into text and pins. A place named again keeps its first number. */
export function parseRemarks(text: string, k: Known, label: (r: PinRef) => string = defaultLabel): Remarks {
  const parts: Segment[] = [], pins: Pin[] = [], byKey = new Map<string, number>();
  const sent = sentences(text);
  const re = new RegExp(TAG.source, "g");
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const ref = readTag(m[1], k);
    if (!ref) continue;
    const key = refKey(ref);
    let n = byKey.get(key);
    if (n == null) {
      if (pins.length >= MAX_PINS) continue;
      n = pins.length + 1;
      byKey.set(key, n);
      const s = sent.find(x => m!.index >= x.at && m!.index < x.end) ?? { at: 0, end: text.length };
      pins.push({ n, ref, remark: plain(text.slice(s.at, s.end), k, label) });
    }
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ pin: n, text: label(ref) });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return { parts: joinText(parts), pins };
}

const joinText = (ps: Segment[]) => {
  const out: Segment[] = [];
  for (const p of ps) {
    const q = out[out.length - 1];
    if (!("pin" in p) && q && !("pin" in q)) q.text += p.text; else out.push({ ...p });
  }
  return out;
};

function defaultLabel(r: PinRef) { return r.kind === "feature" ? r.name : r.kind === "mark" ? `#${r.n}` : r.face; }

/** A sentence with its known tags written as names and the rest left alone, trimmed. */
function plain(s: string, k: Known, label: (r: PinRef) => string) {
  const out = s.replace(new RegExp(TAG.source, "g"), (all, raw: string) => { const r = readTag(raw, k); return r ? label(r) : all; }).replace(/\s+/g, " ").trim();
  return out.length > REMARK_MAX ? out.slice(0, REMARK_MAX - 1).trimEnd() + "…" : out;
}

/** Text without tags, for a screen reader or a copy: known tags become names. */
export function remarksText(r: Remarks) { return r.parts.map(p => p.text).join(""); }

/** Faces a feature made: names start with its id and ":". */
export function featureFaces(names: Iterable<string>, id: string): string[] {
  const out: string[] = [];
  for (const n of names) if (n.startsWith(id + ":") && !out.includes(n)) out.push(n);
  return out;
}

export interface Spot { at: [number, number, number]; normal: [number, number, number]; face: string }

/** Where a pin on these faces goes, in part coordinates: on the largest face, at its triangle nearest the face's middle. */
export function pinSpot(faces: { name: string; f: FaceInfo }[], positions: ArrayLike<number>, index: ArrayLike<number>): Spot | null {
  const big = faces.filter(x => x.f.triCount > 0).sort((a, b) => b.f.area - a.f.area)[0];
  if (!big) return null;
  const f = big.f, c = f.centroid;
  let best = -1, bd = Infinity, at: [number, number, number] = [0, 0, 0], nrm: [number, number, number] = [0, 0, 1];
  for (let t = f.triStart; t < f.triStart + f.triCount; t++) {
    const p = [0, 1, 2].map(j => index[3 * t + j]);
    const g: [number, number, number] = [0, 1, 2].map(a => (positions[3 * p[0] + a] + positions[3 * p[1] + a] + positions[3 * p[2] + a]) / 3) as [number, number, number];
    const d = (g[0] - c[0]) ** 2 + (g[1] - c[1]) ** 2 + (g[2] - c[2]) ** 2;
    if (d < bd) {
      bd = d; best = t; at = g;
      const u = [0, 1, 2].map(a => positions[3 * p[1] + a] - positions[3 * p[0] + a]), v = [0, 1, 2].map(a => positions[3 * p[2] + a] - positions[3 * p[0] + a]);
      const n: [number, number, number] = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const l = Math.hypot(...n) || 1;
      nrm = [n[0] / l, n[1] / l, n[2] / l];
    }
  }
  return best < 0 ? null : { at, normal: nrm, face: big.name };
}
