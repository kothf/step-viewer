// MöbiusCAD part files (.mcadprt, FRS 12.1): a ZIP with manifest.json,
// document.json (the feature history) and an optional thumbnail. Plus the
// autosave journal in the browser, for crash recovery (FR-STO-003).
import { SCHEMA, type PartDoc } from "./types";
import { parseEntry, unzipLimited, zip } from "./zip";
import { FEATURE_TYPES } from "./doc";
import { PREVIEW_FILE } from "./preview";
import { RESULTS_ENTRY } from "../sim/resultsFile";

export const PART_EXT = ".mcadprt";
export const FORMAT = "mobiuscad";

export interface Manifest { format: string; schema: number; kind: "part" | "assembly" | "drawing"; app: string; created?: string; modified: string; units: string }

/** Stable key order, two-space indent: files diff well in git (FR-IO-004). */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, stable((v as Record<string, unknown>)[k])]));
  return v;
}
export const toJson = (v: unknown) => `${JSON.stringify(stable(v), null, 2)}\n`;

export async function packPart(doc: PartDoc, app: string, thumbnail?: Uint8Array, preview?: Uint8Array | null, results?: Uint8Array | null): Promise<Uint8Array> {
  const manifest: Manifest = { format: FORMAT, schema: SCHEMA, kind: "part", app, modified: new Date().toISOString(), units: doc.units.length };
  const files: { name: string; data: Uint8Array | string }[] = [
    { name: "manifest.json", data: toJson(manifest) },
    { name: "document.json", data: toJson(doc) },
  ];
  if (thumbnail) files.push({ name: "thumbnail.png", data: thumbnail });
  // The display mesh (src/model/preview.ts), shown while the next open rebuilds; older versions ignore it.
  if (preview) files.push({ name: PREVIEW_FILE, data: preview });
  // Simulation results (src/sim/resultsFile.ts) when the part is saved on its own; older versions ignore them.
  if (results) files.push({ name: RESULTS_ENTRY, data: results });
  return zip(files);
}

export class FileError extends Error {}

/** Older schemas are migrated here, one step at a time (FR-IO-030). */
const MIGRATIONS: Record<number, (d: Record<string, unknown>) => Record<string, unknown>> = {};

export async function unpackPart(buf: ArrayBuffer): Promise<PartDoc> {
  return (await unpackPartFile(buf)).doc;
}

/** The document and, when the file keeps one, its display mesh (`preview.bin`). */
export async function unpackPartFile(buf: ArrayBuffer): Promise<{ doc: PartDoc; preview: Uint8Array | null; results: Uint8Array | null; /** The results kept in it were damaged. */ lost: boolean }> {
  // the picture and the analysis results can be made again: damaged ones never keep the model from opening
  const lost: string[] = [];
  const files = await unzipLimited(buf, 512 * 1024 ** 2, { soft: n => n === PREVIEW_FILE || n === RESULTS_ENTRY, lost });
  const mf = files.get("manifest.json"), dj = files.get("document.json");
  if (!mf || !dj) throw new FileError("Not a MöbiusCAD file: manifest or document missing.");
  const manifest = parseEntry<Manifest>(mf, "Not a MöbiusCAD file.");
  if (manifest.format !== FORMAT) throw new FileError("Not a MöbiusCAD file.");
  if (manifest.kind !== "part") throw new FileError("Only part files can be opened in this version.");
  if (manifest.schema > SCHEMA) throw new FileError(`This file was made by a newer MöbiusCAD (schema ${manifest.schema}). Update the app to open it.`);
  let doc = parseEntry<Record<string, unknown>>(dj, "The document is damaged.");
  // Schemas before the first (none, 0) are read as the first; a step with no migration keeps the document as it is.
  for (let s = Math.max(1, Math.floor(Number(doc.schema) || 1)); s < SCHEMA; s++) doc = MIGRATIONS[s]?.(doc) ?? doc;
  return { doc: validate(doc), preview: files.get(PREVIEW_FILE) ?? null, results: files.get(RESULTS_ENTRY) ?? null, lost: lost.includes(RESULTS_ENTRY) };
}

/** Checks the shape of a document read from a file or the journal. */
export function validate(d: Record<string, unknown>): PartDoc {
  if (d.kind !== "part" || !Array.isArray(d.features)) throw new FileError("The document is damaged.");
  const doc = d as unknown as PartDoc;
  doc.units ??= { length: "mm", decimals: 2 };
  doc.props ??= {};
  doc.rollback ??= null;
  const known = new Set(FEATURE_TYPES);
  for (const f of doc.features) if (!known.has(f.type)) throw new FileError(`Unknown feature type "${f.type}". Update the app to open this file.`);
  return doc;
}
