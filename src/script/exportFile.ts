// Makes the files a macro exports (FR-SC-140) with the run's own geometry kernel: STEP of a part or an assembly,
// STL and 3MF meshes at a quality preset, and a sheet metal part's flat pattern as DXF.
import type { ModelKernel } from "../model/kernelClient";
import type { PartDoc } from "../model/types";
import type { AsmDoc } from "../asm/types";
import { stlBytes, threeMfBytes, type ExportRequest } from "./ask";
import { MESH_PRESETS } from "../tools/meshQuality";
import { expandPatterns, flattenSubs } from "../asm/patterns";
import { flatPatternDoc } from "../sheetmetal/sheet";
import { flatDxf } from "../sheetmetal/flat";

const GREY: [number, number, number] = [0.62, 0.66, 0.72];

/** The bytes of one exported file. */
export async function exportBytes(k: ModelKernel, r: ExportRequest): Promise<Uint8Array> {
  const q = MESH_PRESETS[r.quality] ?? MESH_PRESETS.fine;
  const title = r.name.replace(/\.[^.]+$/, "");
  if (r.of === "asm") {
    const doc = flattenSubs(expandPatterns(r.doc as AsmDoc, () => null).doc);
    if (r.format === "step") return k.assemblyStep(doc);
    const meshes = (await k.exportMesh("asm", q.dev, q.ang * Math.PI / 180, doc)).map(m => m.mesh);
    if (!meshes.length) throw new Error("The assembly has no shown bodies to export");
    return r.format === "stl" ? stlBytes(meshes, title) : threeMfBytes(meshes, title);
  }
  const doc = r.doc as PartDoc;
  const built = await k.rebuild(doc, doc.color ?? GREY);
  if (!built) throw new Error("The build was replaced by a newer one");
  if (r.format === "step") return k.step(title, doc.color ?? GREY);
  if (r.format === "dxf") {
    const flat = flatPatternDoc(doc);
    const st = (flat ? await k.flatState(flat) : null) ?? built.sheet ?? null;
    if (!st) throw new Error("The part has no flat pattern (make a base flange first)");
    return new TextEncoder().encode(flatDxf(st, title));
  }
  const meshes = (await k.exportMesh("part", q.dev, q.ang * Math.PI / 180)).map(m => m.mesh);
  if (!meshes.length) throw new Error("The part has no bodies to export");
  return r.format === "stl" ? stlBytes(meshes, title) : threeMfBytes(meshes, title);
}
