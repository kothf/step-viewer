// Colours of parts nobody gave a colour (design review item 9): the material's colour, else a soft tone of the part's
// own, so the parts of an assembly tell apart. Only how a part is drawn: files and exports keep "no colour".
import type { PartData } from "../topology";
import type { MatRef } from "../tools/materials";

type V3 = [number, number, number];

/** The grey a part without a colour has in the data (topology.ts). */
export const NO_COLOR: V3 = [0.72, 0.74, 0.78];
const isPlain = (c: readonly number[]) => c.every((x, i) => Math.abs(x - NO_COLOR[i]) < 1e-3);

/** Soft tones of about one lightness; none is a colour the app gives a meaning (selection, errors, cuts). */
const TONES = ["#b3bfcd", "#cbc0a8", "#b0c1b4", "#cab2ab", "#bab6cb", "#abc2c4", "#c6c1b9", "#c1b3bf"];
const hex = (h: string): V3 => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255) as V3;
const shade = (c: V3, f: number): V3 => c.map(x => Math.min(1, Math.max(0, x * f))) as V3;
const lum = (c: V3) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

/** The n-th part's tone: eight hues, then the same ones a little darker, then a little lighter. */
export function softTone(n: number): V3 { return shade(hex(TONES[n % TONES.length]), [1, 0.86, 1.1][Math.floor(n / TONES.length) % 3]); }

/** A material's appearance colour; a very dark one (rubber, carbon) is lifted so the black edges still show on it. */
export function materialTone(m: MatRef | undefined): V3 | null {
  if (!m?.color || !/^#[0-9a-f]{6}$/i.test(m.color)) return null;
  const c = hex(m.color), l = lum(c);
  return l < 0.26 ? c.map(x => x + 0.26 - l) as V3 : c;
}

/** What is known of a shown part: `key` = the same part, `own` = it (or its component) has a colour. */
export interface AutoPart { key: string; own?: boolean; material?: MatRef }

/** Numbers parts in the order they are first seen, so inserting or deleting one leaves the others' tones alone. */
export class ToneBook {
  private at = new Map<string, number>();
  of(key: string) { let n = this.at.get(key); if (n === undefined) this.at.set(key, n = this.at.size); return n; }
}

/** Sets `auto` (the colour to draw) on every part without a colour. `many` = tones and shades tell parts apart. */
export function autoColors(parts: PartData[], info: AutoPart[], tones: ToneBook, many = parts.length > 1) {
  const sameMat = new Map<string, Map<string, number>>();
  parts.forEach((d, i) => {
    const p = info[i];
    delete d.auto;
    if (!p || p.own || !isPlain(d.color)) return;
    const m = materialTone(p.material);
    if (m) {
      // Parts of one material: a small step in lightness from one part to the next.
      let seen = sameMat.get(p.material!.name);
      if (!seen) sameMat.set(p.material!.name, seen = new Map());
      if (!seen.has(p.key)) seen.set(p.key, seen.size);
      d.auto = many ? shade(m, [1, 0.9, 1.08, 0.95, 0.85][seen.get(p.key)! % 5]) : m;
    } else if (many) d.auto = softTone(tones.of(p.key));
  });
}

/** An opened file's parts: by name (instances of one part match), or one by one when the file names them all the same. */
export function filePartKeys(parts: PartData[]): AutoPart[] {
  const named = new Set(parts.map(p => p.name)).size > 1;
  return parts.map((p, i) => ({ key: named ? p.name : String(i), own: !!p.colors }));
}
