// Colours of a modelled part's faces: a face's own colour, else its feature's, else its body's, else the part's.
// The part view and assemblies both paint with these, so a part looks the same in either.
import type { PartData } from "../topology";
import type { PartDoc, V3 } from "./types";

/** True when the part has any colour besides its own one. */
export function hasLooks(doc: PartDoc): boolean {
  return Object.keys(doc.faceColors ?? {}).length > 0 || Object.keys(doc.featureColors ?? {}).length > 0 || hasBodyColors(doc);
}

export function hasBodyColors(doc: PartDoc): boolean { return Object.values(doc.bodies ?? {}).some(b => b.color); }

/** A colour from a file: anything but three numbers counts as none, so it never stops the part from opening. */
const valid = (c: unknown): V3 | null => (Array.isArray(c) && c.length === 3 && c.every(Number.isFinite) ? (c as V3) : null);

/** Each face's colour by its name (null = the part's colour); `bodyOf(i)` = the Bodies folder key face i belongs to. */
export function faceLooks(doc: PartDoc, names: string[], bodyOf: (i: number) => string | undefined): (V3 | null)[] {
  const fc = doc.faceColors ?? {}, gc = doc.featureColors ?? {}, bodies = doc.bodies ?? {};
  return names.map((n, i) => {
    const b = bodyOf(i);
    return valid(fc[n]) ?? valid(gc[n.split(":")[0]]) ?? valid(b !== undefined ? bodies[b]?.color : undefined);
  });
}

/** Colours are picked in sRGB; vertex colours are drawn as linear light. */
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

/** Colours per vertex for `looks` (one per face of `d`), over `base`; null when no face has its own. */
export function lookColors(d: Pick<PartData, "positions" | "index" | "faces">, looks: (V3 | null)[], base: V3): Float32Array | null {
  if (!looks.some(Boolean)) return null;
  const out = new Float32Array(d.positions.length);
  const plain = base.map(linear);
  for (let i = 0; i < out.length; i++) out[i] = plain[i % 3];
  d.faces.forEach((f, i) => {
    const c = looks[i];
    if (!c) return;
    const l = c.map(linear);
    for (let k = 3 * f.triStart; k < 3 * (f.triStart + f.triCount); k++) out.set(l, 3 * d.index[k]);
  });
  return out;
}

/** Paints a part's mesh with `looks`: the vertex colours and each face's own colour. */
export function paintLooks(d: PartData, looks: (V3 | null)[], base: V3) {
  d.colors = lookColors(d, looks, base);
  d.faces.forEach((f, i) => { f.color = looks[i] ?? null; });
}
