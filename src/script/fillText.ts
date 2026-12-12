// Fills the glyph outlines of sketch text a macro made (FR-SC-121): the sandbox cannot load fonts,
// so `sketch.text` leaves `gl` unset and the page makes it before the document is built or applied.
import type { PartDoc, SketchFeature, TextOutline } from "../model/types";
import type { AsmDoc } from "../asm/types";
import { textKey, textOutline } from "../sketch/text";

type Outline = (e: { text: string; font?: "sans" | "serif" | "mono"; bold?: boolean; italic?: boolean }) => Promise<TextOutline> | TextOutline;

async function fillPart(doc: PartDoc, outline: Outline): Promise<number> {
  let n = 0;
  for (const f of doc.features ?? []) {
    if (f.type !== "sketch") continue;
    for (const e of (f as SketchFeature).ents) {
      if (e.t !== "text" || !e.text) continue;
      if (e.gl && e.gl.key === textKey(e)) continue;
      e.gl = await outline(e);
      n++;
    }
  }
  return n;
}

/** Makes the missing or stale text outlines of a part (or of every part of an assembly) in place; returns how many. */
export async function fillText(doc: PartDoc | AsmDoc, outline: Outline = textOutline): Promise<number> {
  if ("components" in doc) {
    let n = 0;
    for (const p of Object.values((doc as AsmDoc).parts ?? {})) if (p?.doc && "features" in p.doc) n += await fillPart(p.doc as PartDoc, outline);
    return n;
  }
  return fillPart(doc, outline);
}
