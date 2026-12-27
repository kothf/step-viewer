// Simulation results kept with a model (.mcadres): the solved studies of one part or assembly, so they come back
// when the model is opened again. The study set-ups live in the model's own document; this file holds only what the
// solver made, which is large and goes out of date when the model changes. It is written beside the model file
// where MöbiusCAD may write into the folder (an assembly saved into its folder, Pack and Go), else carried inside the
// model file as `results.mcadres`. A ZIP:
//   results.json                manifest: format, version, the model's document id and name, one entry per study
//   <study id>.json / .bin      the study's results: JSON with every typed array moved into the .bin file
//   thermal/<name>-thermal.*    a steady thermal study as a thermal package (the board design app's format), when known
//   parts/<n>.mcadres           an assembly saved as one file: the results of the studies its embedded parts hold
//
// What goes in is made small first (`slim`, `encodeValue`): of the earlier passes only what a study still shows, plot
// values to about five digits, and an array that is there twice once. Files stay readable by older versions.
import { press, unzipLimited, zip, type Pressed } from "../model/zip";

export const RESULTS_EXT = ".mcadres";
/** The entry name inside a part or assembly file. */
export const RESULTS_ENTRY = "results.mcadres";
export const RESULTS_FORMAT = "mobiuscad-results";
export const RESULTS_VERSION = 1;

/** One study's results as kept. `key` fingerprints the model and the study set-up they were solved for. */
export interface SavedStudy {
  id: string;
  name: string;
  kind: string;
  key: string;
  /** When it was solved (ISO time). */
  at: string;
  data: unknown;
}

export interface ResultsManifest {
  format: string;
  version: number;
  /** The part's or assembly's document id: results only go back onto that model. */
  doc: string;
  model: string;
  app: string;
  saved: string;
  studies: { id: string; name: string; kind: string; key: string; at: string; file: string; thermal?: string[] }[];
  /** Results of an assembly's embedded parts: the part's document id and the file, with its studies as fingerprints. */
  parts?: { doc: string; file: string; studies: string[] }[];
  /** The study that was open when the model was saved: it opens first again. */
  active?: string;
}

export interface ResultsFile {
  doc: string; model: string; saved: string; studies: SavedStudy[]; active?: string;
  /** Results files of an assembly's embedded parts, by document id. */
  parts?: { doc: string; bytes: Uint8Array }[];
  /** Read: names of studies whose data was damaged and left out. */
  lost?: string[];
}

/** JSON with every object's keys sorted: the same text for a document read from a file (saved with sorted keys) and as built here. */
export function stableJson(v: unknown): string {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === "object") return Object.fromEntries(Object.keys(x).sort().map(k => [k, walk((x as Record<string, unknown>)[k])]));
    return x;
  };
  return JSON.stringify(walk(v));
}

/** A short fingerprint of a long key text (two 32-bit hashes and the length). */
export function keyHash(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${s.length.toString(36)}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

type Typed = Float32Array | Float64Array | Int32Array | Uint32Array | Int8Array | Uint8Array | Int16Array | Uint16Array;
const KINDS: Record<string, { new(b: ArrayBuffer, o: number, n: number): Typed; BYTES_PER_ELEMENT: number }> = {
  f32: Float32Array, f64: Float64Array, i32: Int32Array, u32: Uint32Array, i8: Int8Array, u8: Uint8Array, i16: Int16Array, u16: Uint16Array,
};
const kindOf = (v: unknown): string | null => {
  if (v instanceof Float32Array) return "f32";
  if (v instanceof Float64Array) return "f64";
  if (v instanceof Int32Array) return "i32";
  if (v instanceof Uint32Array) return "u32";
  if (v instanceof Int8Array) return "i8";
  if (v instanceof Uint8Array) return "u8";
  if (v instanceof Int16Array) return "i16";
  if (v instanceof Uint16Array) return "u16";
  return null;
};
// markers no real key starts with
const TA = "\u0000ta", NUM = "\u0000n";

/** 32-bit floats to 15 bits after the point (one part in 65,000): their last byte is then zero, which compresses. */
export function roundF32(a: Float32Array): Float32Array {
  const out = a.slice(), u = new Uint32Array(out.buffer);
  for (let i = 0; i < u.length; i++) {
    const x = u[i];
    // infinities and NaN stay; a value so near the largest that rounding up would pass it is cut instead
    if ((x & 0x7f800000) === 0x7f800000) continue;
    const r = (x + 0x80) & ~0xff;
    u[i] = (r & 0x7f800000) === 0x7f800000 ? x & ~0xff : r;
  }
  return out;
}
/** Entries that are places, not results: they keep every digit. */
const EXACT = new Set(["mesh", "lids", "openings", "grid"]);

const hashBytes = (b: Uint8Array) => { let h = 0x811c9dc5; const step = Math.max(1, b.length >> 14); for (let i = 0; i < b.length; i += step) h = Math.imul(h ^ b[i], 16777619); return h >>> 0; };
const sameBytes = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };

/**
 * Any value of plain objects, arrays, numbers, strings, booleans and typed arrays as JSON text plus binary. Arrays
 * that hold the same bytes are written once. `round`: 32-bit floats outside `EXACT` entries go through `roundF32`.
 */
export function encodeValue(value: unknown, round = false): { json: string; bin: Uint8Array } {
  const chunks: { v: Uint8Array; o: number }[] = [], seen = new Map<string, { v: Uint8Array; o: number }[]>();
  let size = 0;
  const walk = (v: unknown, exact: boolean): unknown => {
    if (typeof v === "number") return Number.isFinite(v) ? v : { [NUM]: Number.isNaN(v) ? "NaN" : v > 0 ? "Inf" : "-Inf" };
    if (v === null || typeof v !== "object") return v;
    const k = kindOf(v);
    if (k) {
      const t = round && !exact && v instanceof Float32Array ? roundF32(v) : v as Typed;
      const b = new Uint8Array(t.buffer, t.byteOffset, t.byteLength), tag = `${b.length}:${hashBytes(b)}`, same = seen.get(tag) ?? [];
      const had = same.find(c => sameBytes(c.v, b));
      if (had) return { [TA]: k, o: had.o, n: t.length };
      size = Math.ceil(size / 8) * 8;
      const c = { v: b, o: size };
      chunks.push(c); same.push(c); seen.set(tag, same);
      size += b.length;
      return { [TA]: k, o: c.o, n: t.length };
    }
    if (Array.isArray(v)) return v.map(x => walk(x, exact));
    const out: Record<string, unknown> = {};
    for (const [key, x] of Object.entries(v as Record<string, unknown>)) if (x !== undefined && typeof x !== "function") out[key] = walk(x, exact || EXACT.has(key));
    return out;
  };
  const json = JSON.stringify(walk(value, false));
  const bin = new Uint8Array(size);
  for (const c of chunks) bin.set(c.v, c.o);
  return { json, bin };
}

export function decodeValue(json: string, bin: Uint8Array): unknown {
  // an own copy, aligned for every array kind
  const buf = bin.slice().buffer;
  const walk = (v: unknown): unknown => {
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map(walk);
    const o = v as Record<string, unknown>;
    if (typeof o[TA] === "string") {
      const K = KINDS[o[TA] as string], at = Number(o.o), n = Number(o.n);
      if (!K || !(at >= 0) || !(n >= 0) || at + n * K.BYTES_PER_ELEMENT > buf.byteLength) throw new Error("The results file is damaged.");
      return new K(buf, at, n);
    }
    if (typeof o[NUM] === "string") return o[NUM] === "NaN" ? NaN : o[NUM] === "Inf" ? Infinity : -Infinity;
    const out: Record<string, unknown> = {};
    for (const [key, x] of Object.entries(o)) out[key] = walk(x);
    return out;
  };
  return walk(JSON.parse(json));
}

/** What the results of a solve in passes hold, as far as `slim` looks. */
interface SlimPass { u?: Float32Array; vm?: Float32Array; err?: Float32Array; shapes?: Float32Array[]; thermal?: unknown }
/** The hot spot lists compare the last three passes. */
const PEAK_PASSES = 3;
/**
 * A study's results without what nothing shows again: an earlier pass keeps its numbers, and of its plot values the
 * stresses (or temperatures and heat flux) of the last three passes, which tell a singular corner from a real peak.
 * Mode shapes, displacements and error plots are the last pass's only. The value itself is left alone.
 */
export function slim(data: unknown): unknown {
  const none = new Float32Array(0);
  const passes = (l: SlimPass[]) => l.map((p, i) => {
    if (i === l.length - 1 || !p || typeof p !== "object") return p;
    const near = i >= l.length - PEAK_PASSES, { shapes: _s, ...rest } = p;
    return { ...rest, ...(p.err ? { err: none } : {}), ...(p.u && !(near && p.thermal) ? { u: none } : {}), ...(p.vm && !near ? { vm: none } : {}) };
  });
  const d = data as { passes?: SlimPass[]; cases?: { passes: SlimPass[] }[] } | null;
  if (!d || typeof d !== "object" || !Array.isArray(d.passes)) return data;
  return { ...d, passes: passes(d.passes), ...(Array.isArray(d.cases) ? { cases: d.cases.map(c => ({ ...c, passes: passes(c.passes) })) } : {}) };
}

/** A study's data made small and compressed: kept with the data, so saving again and again compresses it once. */
interface PressedStudy { json: Pressed; bin: Pressed }
const pressed = new WeakMap<object, Promise<PressedStudy>>(), sizes = new WeakMap<object, number>();
export function pressStudy(data: unknown): Promise<PressedStudy> {
  const o = data as object;
  let p = pressed.get(o);
  if (!p) {
    p = (async () => {
      const { json, bin } = encodeValue(slim(o), true), r = { json: await press(json), bin: await press(bin) };
      sizes.set(o, r.json.packed.length + r.bin.packed.length);
      return r;
    })();
    pressed.set(o, p);
    p.catch(() => pressed.delete(o));
  }
  return p;
}
/** What a study's results take in the file, bytes; null until `pressStudy` has run. */
export const studySize = (data: unknown): number | null => (data && typeof data === "object" ? sizes.get(data) ?? null : null);

const safeName = (s: string) => s.replace(/[^\w.-]+/g, "_").slice(0, 60) || "study";

/** The results file of one model. `thermal` = extra files per study id (a thermal package), put under thermal/. */
export async function packResults(r: ResultsFile, app: string, thermal: Map<string, { name: string; data: Uint8Array | string }[]> = new Map()): Promise<Uint8Array> {
  const files: { name: string; data: Uint8Array | string | Pressed }[] = [];
  const used = new Set<string>();
  const mf: ResultsManifest = { format: RESULTS_FORMAT, version: RESULTS_VERSION, doc: r.doc, model: r.model, app, saved: r.saved, studies: [], ...(r.active ? { active: r.active } : {}) };
  for (const s of r.studies) {
    let base = safeName(s.id), k = 2;
    while (used.has(base)) base = `${safeName(s.id)}-${k++}`;
    used.add(base);
    const { json, bin } = await pressStudy(s.data);
    files.push({ name: `${base}.json`, data: json }, { name: `${base}.bin`, data: bin });
    const extra = thermal.get(s.id) ?? [];
    for (const f of extra) files.push({ name: `thermal/${f.name}`, data: f.data });
    mf.studies.push({ id: s.id, name: s.name, kind: s.kind, key: s.key, at: s.at, file: base, ...(extra.length ? { thermal: extra.map(f => `thermal/${f.name}`) } : {}) });
  }
  for (const p of r.parts ?? []) {
    const head = await resultsHead(p.bytes);
    if (!head) continue;
    const file = `parts/${(mf.parts?.length ?? 0) + 1}${RESULTS_EXT}`;
    files.push({ name: file, data: p.bytes });
    (mf.parts ??= []).push({ doc: p.doc, file, studies: head.studies.map(printOf) });
  }
  files.unshift({ name: "results.json", data: `${JSON.stringify(mf, null, 2)}\n` });
  return zip(files);
}

export class ResultsError extends Error {}

const bufOf = (bytes: Uint8Array | ArrayBuffer) => (bytes instanceof Uint8Array ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer : bytes);

/** Reads a results file. A damaged study is left out and named in `lost`; the others come back. */
export async function unpackResults(bytes: Uint8Array | ArrayBuffer): Promise<ResultsFile> {
  const bad: string[] = [];
  const files = await unzipLimited(bufOf(bytes), 1024 ** 3, { only: n => !n.startsWith("thermal/"), soft: n => n !== "results.json", lost: bad });
  const head = files.get("results.json");
  if (!head) throw new ResultsError("Not a MöbiusCAD results file.");
  const dec = new TextDecoder();
  let mf: ResultsManifest;
  try { mf = JSON.parse(dec.decode(head)) as ResultsManifest; } catch { throw new ResultsError("Not a MöbiusCAD results file."); }
  if (mf.format !== RESULTS_FORMAT) throw new ResultsError("Not a MöbiusCAD results file.");
  if (mf.version > RESULTS_VERSION) throw new ResultsError("These results were saved by a newer MöbiusCAD. Update the app to read them.");
  const studies: SavedStudy[] = [], lost: string[] = [];
  for (const s of mf.studies ?? []) {
    const j = files.get(`${s.file}.json`), b = files.get(`${s.file}.bin`);
    try {
      if (!j || !b) throw new Error();
      studies.push({ id: s.id, name: s.name, kind: s.kind, key: s.key, at: s.at, data: decodeValue(dec.decode(j), b) });
    } catch { lost.push(s.name || s.id); }
  }
  const parts = (mf.parts ?? []).flatMap(p => { const b = files.get(p.file); if (!b) lost.push(p.file); return b ? [{ doc: p.doc, bytes: b }] : []; });
  return { doc: mf.doc, model: mf.model, saved: mf.saved, studies, ...(mf.active ? { active: mf.active } : {}), ...(parts.length ? { parts } : {}), ...(lost.length ? { lost } : {}) };
}

/** Only the manifest: which model the results belong to (cheap: nothing else is read). */
export async function resultsHead(bytes: Uint8Array | ArrayBuffer): Promise<ResultsManifest | null> {
  try {
    const head = (await unzipLimited(bufOf(bytes), 1024 ** 3, { only: n => n === "results.json" })).get("results.json");
    const mf = head ? JSON.parse(new TextDecoder().decode(head)) as ResultsManifest : null;
    return mf?.format === RESULTS_FORMAT && Array.isArray(mf.studies) ? mf : null;
  } catch { return null; }
}

/** One study's results as text: the same solve gives the same, whenever and by whichever version it was packed. */
const printOf = (s: { id: string; name: string; key: string; at: string }) => `${s.id}|${s.name}|${s.key}|${s.at}`;
const prints = (m: ResultsManifest) => [...m.studies.map(printOf), ...(m.parts ?? []).flatMap(p => p.studies.map(x => `${p.doc}|${x}`))].sort().join("\n");
/** Whether two results files hold the same solves (the time they were packed and the study on screen do not count). */
export async function sameResults(a: Uint8Array | null | undefined, b: Uint8Array | null | undefined): Promise<boolean> {
  if (!a || !b) return !a === !b;
  const [x, y] = await Promise.all([resultsHead(a), resultsHead(b)]);
  return !!x && !!y && x.doc === y.doc && prints(x) === prints(y);
}
/** Of two results files of one document, the one with the later solve (`a` when they are level). */
export async function laterResults(a: Uint8Array | null, b: Uint8Array | null): Promise<Uint8Array | null> {
  if (!a || !b) return a ?? b;
  const at = async (r: Uint8Array) => (await resultsHead(r))?.studies.reduce((m, s) => (s.at > m ? s.at : m), "") ?? "";
  return await at(b) > await at(a) ? b : a;
}

/** "Bracket.mcadprt" → "Bracket.mcadres". */
export const resultsName = (modelFile: string) => `${modelFile.replace(/\.[^./]+$/, "")}${RESULTS_EXT}`;

/** A document as the hub needs it: an assembly also has the parts embedded in it. */
export interface ResultsDoc { id: string; name: string; studies?: { id: string }[]; parts?: Record<string, { doc?: ResultsDoc; asm?: ResultsDoc }> }

/**
 * The bridge between the simulation and the model controllers: they pack and read results files without knowing
 * the simulation's state. The simulation sets it up when it starts; it tells the person when results could not be
 * packed or read, so a save or an open never fails for them.
 */
export interface ResultsHub {
  /** The results file of a document, null when it has no results. `parts`: with those of an assembly's embedded parts. */
  pack(doc: ResultsDoc, parts: boolean): Promise<Uint8Array | null>;
  /** A results file read with a document: its studies' results come back when it is shown. Gives how many. */
  take(docId: string, bytes: Uint8Array): Promise<number>;
  /** The results in the model's file were damaged and left out. */
  lost(): void;
}
let hub: ResultsHub | null = null;
export const setResultsHub = (h: ResultsHub | null) => { hub = h; };
export async function resultsOf(doc: ResultsDoc, parts = false): Promise<Uint8Array | null> {
  if (!hub || (!doc.studies?.length && !(parts && doc.parts))) return null;
  return hub.pack(doc, parts);
}
export async function takeResults(docId: string, bytes: Uint8Array | null | undefined, damaged = false): Promise<number> {
  if (hub && damaged) hub.lost();
  if (!hub || !bytes?.length) return 0;
  return hub.take(docId, bytes);
}
