// Questions a macro asks while it runs and files it makes (FRS-scripting 15.5, SC9a). Pure: the API checks
// the questions here, the page's question window reads typed answers with `readValue`, and the runner writes
// mesh files with `stlBytes` / `threeMfBytes`.
import { evaluate } from "../model/expr";
import { zip } from "../model/zip";

/** A question to the person running the macro (FR-SC-142); the page answers it, or null when they cancel. */
export type AskRequest =
  | { kind: "value"; prompt: string; def?: number; unit: "mm" | "deg" | "none"; min?: number; max?: number }
  | { kind: "text"; prompt: string; def?: string }
  | { kind: "choice"; prompt: string; options: string[]; def?: string }
  | { kind: "yesno"; prompt: string }
  | { kind: "pick"; prompt: string; what: "face" | "edge" | "any"; count: number }
  /** A text file (CSV, TXT, JSON, TSV) → `{ name, text }`. */
  | { kind: "file"; prompt: string; accept: string[] }
  /** A STEP, IGES or BREP file, read into a body → `{ name, brep, solids, faces }` (FR-SC-141). */
  | { kind: "model"; prompt: string };

/** A file the run makes (FR-SC-140): saved only when the run ends well. */
export interface ExportRequest {
  of: "part" | "asm";
  doc: import("../model/types").PartDoc | import("../asm/types").AsmDoc;
  format: "step" | "stl" | "3mf" | "dxf";
  /** The file name with its extension. */
  name: string;
  quality: "coarse" | "fine" | "xfine";
}

export const EXPORT_FORMATS = ["step", "stl", "3mf", "dxf"] as const;
export const EXPORT_QUALITY = ["coarse", "fine", "xfine"] as const;
/** Text files a macro may read, by extension. */
export const TEXT_FILES = ["csv", "txt", "json", "tsv"] as const;
/** Largest text file a macro may read (5 MB). */
export const TEXT_FILE_MAX = 5 * 1024 * 1024;

/**
 * Reads a typed answer to a value question: a number, or a number with a unit that converts ("2 in" = 50.8 mm,
 * "0.5 rad" = 28.65°). Gives the value, or an English message for the field.
 */
export function readValue(text: string, q: Extract<AskRequest, { kind: "value" }>): { value: number } | { error: string; params?: Record<string, string | number> } {
  const s = String(text ?? "").trim();
  if (!s) return { error: "Enter a value" };
  let v: number;
  try {
    if (q.unit === "deg") v = evaluate(s, "angle", "deg") * 180 / Math.PI;
    else if (q.unit === "mm") v = evaluate(s, "length", "mm");
    else v = evaluate(s, "number", "");
  } catch { return { error: "Not a number or a size with a unit" }; }
  if (!Number.isFinite(v)) return { error: "Not a number" };
  const u = q.unit === "none" ? "" : q.unit === "deg" ? "°" : " mm";
  if (q.min != null && v < q.min) return { error: "At least {n}", params: { n: `${q.min}${u}` } };
  if (q.max != null && v > q.max) return { error: "At most {n}", params: { n: `${q.max}${u}` } };
  return { value: +v.toPrecision(12) };
}

/** A file name the run may save: text without \ / : * ? " < > |, ending in `.ext`. */
export function exportFileName(name: unknown, fallback: string, ext: string): string {
  const raw = name == null ? fallback.replace(/[\\/:*?"<>|]+/g, "_").trim() || "export" : name;
  if (typeof raw !== "string" || !raw.trim() || /[\\/:*?"<>|]/.test(raw)) throw new Error(`A file name is text without \\ / : * ? " < > |`);
  const n = raw.trim(), e = `.${ext}`;
  return n.toLowerCase().endsWith(e) ? n : `${n}${e}`;
}

/** Triangles of one body for a mesh file: points in mm and corner indices. */
export interface MeshPart { pos: Float32Array; idx: Uint32Array }

/** Binary STL (mm): 80-byte header, the count, 50 bytes per triangle. */
export function stlBytes(meshes: MeshPart[], title = "MobiusCAD"): Uint8Array {
  const n = meshes.reduce((s, m) => s + m.idx.length / 3, 0);
  const buf = new ArrayBuffer(84 + 50 * n), dv = new DataView(buf), u8 = new Uint8Array(buf);
  const head = new TextEncoder().encode(`binary STL from ${title}`.replace(/[^\x20-\x7e]/g, "_").slice(0, 79));
  u8.set(head, 0);
  dv.setUint32(80, n, true);
  let o = 84;
  for (const m of meshes) {
    const p = m.pos, ix = m.idx;
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      dv.setFloat32(o, nx, true); dv.setFloat32(o + 4, ny, true); dv.setFloat32(o + 8, nz, true);
      o += 12;
      for (const k of [a, b, c]) { dv.setFloat32(o, p[k], true); dv.setFloat32(o + 4, p[k + 1], true); dv.setFloat32(o + 8, p[k + 2], true); o += 12; }
      dv.setUint16(o, 0, true);
      o += 2;
    }
  }
  return u8;
}

const xml = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** 3MF package (mm): one object per body, all placed in the build. */
export async function threeMfBytes(meshes: MeshPart[], title: string): Promise<Uint8Array> {
  const objs: string[] = [], items: string[] = [];
  meshes.forEach((m, i) => {
    const v: string[] = [], t: string[] = [];
    for (let k = 0; k < m.pos.length; k += 3) v.push(`<vertex x="${+m.pos[k].toFixed(5)}" y="${+m.pos[k + 1].toFixed(5)}" z="${+m.pos[k + 2].toFixed(5)}"/>`);
    for (let k = 0; k < m.idx.length; k += 3) t.push(`<triangle v1="${m.idx[k]}" v2="${m.idx[k + 1]}" v3="${m.idx[k + 2]}"/>`);
    objs.push(`<object id="${i + 1}" type="model" name="${xml(meshes.length > 1 ? `${title} ${i + 1}` : title)}"><mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh></object>`);
    items.push(`<item objectid="${i + 1}"/>`);
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Title">${xml(title)}</metadata><metadata name="Application">MöbiusCAD</metadata><resources>${objs.join("")}</resources><build>${items.join("")}</build></model>`;
  return zip([
    { name: "[Content_Types].xml", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>` },
    { name: "_rels/.rels", data: `<?xml version="1.0" encoding="UTF-8"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>` },
    { name: "3D/3dmodel.model", data: model },
  ]);
}
