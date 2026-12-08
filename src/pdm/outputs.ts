// Transition actions (FR-PDM-036): releasing a drawing stores its PDF beside it, releasing a part or an assembly
// its STEP (and, with the vault's DWG setting, a DWG per drawing sheet), named `<part number or name>_rev<revision>`; PDFs of versions that are not released carry a
// "Not released" watermark. STEP files carry the revision and part number (FR-PDM-034).
import fontUrl from "dejavu-fonts-ttf/ttf/DejaVuSans.ttf?url";
import { stampStepBytes } from "./stepStamp";
import { PART_NUMBER } from "./workflow";
import type { Vault } from "./vault";

const occtBase = () => new URL("occt/", document.baseURI).href;
const base = (path: string) => path.split("/").pop()!.replace(/\.[^.]+$/, "");
const folderOf = (path: string) => (path.includes("/") ? `${path.split("/").slice(0, -1).join("/")}/` : "");
const safe = (s: string) => s.replace(/[\\/:*?"<>|]+/g, "_").trim();

/** A drawing file's sheets as one PDF, optionally watermarked. */
export async function drawingPdf(bytes: Uint8Array, title: string, watermark?: string): Promise<Uint8Array> {
  const [{ renderDrawing }, { sheetsPdf }] = await Promise.all([import("../drawing/render"), import("../drawing/output")]);
  const sheets = await renderDrawing(bytes, occtBase());
  const font = await (await fetch(fontUrl)).arrayBuffer();
  return new Uint8Array(await (await sheetsPdf(sheets, font, title, watermark)).arrayBuffer());
}

/** A drawing file's release files from one rendering: the PDF of all sheets and, when asked, a DWG per sheet (FR-DWG-010). */
export async function drawingOutputs(bytes: Uint8Array, title: string, dwg: boolean): Promise<{ pdf: Uint8Array; dwgs: { sheet: string; bytes: Uint8Array }[] }> {
  const [{ renderDrawing }, { sheetsPdf }] = await Promise.all([import("../drawing/render"), import("../drawing/output")]);
  const sheets = await renderDrawing(bytes, occtBase());
  const font = await (await fetch(fontUrl)).arrayBuffer();
  const pdf = new Uint8Array(await (await sheetsPdf(sheets, font, title)).arrayBuffer());
  if (!dwg) return { pdf, dwgs: [] };
  const { sheetDwg } = await import("../drawing/dwg");
  return { pdf, dwgs: sheets.map(sh => ({ sheet: sh.name, bytes: sheetDwg(sh.prims, sh.W, sh.H) })) };
}

/** A part's or an assembly's STEP, made in a geometry kernel of its own, stamped with the revision. */
export async function documentStep(path: string, bytes: Uint8Array, stamp: { revision?: string; number?: string; description?: string }): Promise<Uint8Array> {
  const { ModelKernel } = await import("../model/kernelClient");
  const k = new ModelKernel(occtBase());
  try {
    let out: Uint8Array, name: string;
    if (/\.mcadprt$/i.test(path)) {
      const { unpackPart } = await import("../model/file");
      const doc = await unpackPart(bytes.slice().buffer);
      const color = doc.color ?? [0.62, 0.66, 0.72];
      const r = await k.rebuild(doc, color);
      if (!r) throw new Error("The part could not be built.");
      name = doc.name;
      out = await k.step(name, color);
    } else {
      const [{ unpackAsm }, { flattenSubs }] = await Promise.all([import("../asm/file"), import("../asm/patterns")]);
      const doc = await unpackAsm(bytes.slice().buffer);
      name = doc.name;
      out = await k.assemblyStep(flattenSubs(doc));
    }
    return stampStepBytes(out, { name, ...stamp });
  } finally { k.stop(); }
}

/** What a release makes from a file, if anything: a PDF for drawings, a STEP for parts and assemblies. */
export const releaseOutputKind = (path: string): "pdf" | "step" | null => (/\.mcaddrw$/i.test(path) ? "pdf" : /\.mcad(prt|asm)$/i.test(path) ? "step" : null);

/**
 * Makes and stores the release outputs of files that are now in a released state. A file already there (an earlier
 * try) gets a new version. Returns the stored paths and the files that failed, with why.
 */
export async function releaseOutputs(v: Vault, ids: string[]): Promise<{ made: string[]; failed: { path: string; error: string }[] }> {
  const made: string[] = [], failed: { path: string; error: string }[] = [];
  const files = await v.files();
  for (const id of ids) {
    const f = files.find(x => x.id === id);
    if (!f || !v.stateOf(f.state).released) continue;
    const kind = releaseOutputKind(f.path);
    if (!kind) continue;
    const latest = v.latest(f);
    try {
      const bytes = await v.versionBytes(f.id, latest.n);
      const number = f.card?.[PART_NUMBER] || "";
      const stem = `${safe(number || base(f.path))}${f.revision ? `_rev${safe(f.revision)}` : ""}`;
      const why = `Made on release of ${f.path}${f.revision ? ` (revision ${f.revision})` : ""}`;
      const path = `${folderOf(f.path)}${stem}.${kind}`;
      if (kind === "pdf") {
        const r = await drawingOutputs(bytes, number || base(f.path), v.info.outputDwg === true);
        await v.putOutput(path, r.pdf, f, why);
        for (const d of r.dwgs) {
          const dp = `${folderOf(f.path)}${stem}${r.dwgs.length > 1 ? `_${safe(d.sheet)}` : ""}.dwg`;
          await v.putOutput(dp, d.bytes, f, why);
          made.push(dp);
        }
      } else await v.putOutput(path, await documentStep(f.path, bytes, { revision: f.revision, number: number || undefined, description: f.card?.Description || undefined }), f, why);
      made.push(path);
    } catch (e) {
      failed.push({ path: f.path, error: (e as Error).message });
    }
  }
  return { made, failed };
}
