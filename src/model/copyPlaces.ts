// Where a mirror, linear or circular pattern puts its copies, worked out in the page from what the view shows: the
// quick preview draws the seed's faces there while the values change, and the kernel builds them on ✓ (its own
// `linearPattern`, `circularPattern` and `mirror` place the real copies by the same rules).
import type { CircularPatternFeature, LinearPatternFeature, LineRef, MirrorFeature, PlaneRef, V3 } from "./types";

export interface CopyPlace { key: string; m: number[] }
export interface PlaceGeo { line(r: LineRef | undefined): { o: V3; d: V3 } | null; plane(r: PlaneRef | undefined): { o: V3; n: V3 } | null }
export type PlacedCopy = MirrorFeature | LinearPatternFeature | CircularPatternFeature;

const shift = (v: V3): number[] => [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2]];
/** Rotation by `q` about the line through `o` along the unit direction `d`. */
export function turnRows(o: V3, d: V3, q: number): number[] {
  const c = Math.cos(q), s = Math.sin(q), k = 1 - c, [x, y, z] = d;
  const R = [c + x * x * k, x * y * k - z * s, x * z * k + y * s, y * x * k + z * s, c + y * y * k, y * z * k - x * s, z * x * k - y * s, z * y * k + x * s, c + z * z * k];
  const t = [0, 1, 2].map(i => o[i] - R[3 * i] * o[0] - R[3 * i + 1] * o[1] - R[3 * i + 2] * o[2]);
  return [R[0], R[1], R[2], t[0], R[3], R[4], R[5], t[1], R[6], R[7], R[8], t[2]];
}

/** The copies' transforms (the seed itself left out); null when something is not picked yet or only the kernel can tell (up to a reference). */
export function copyPlaces(f: PlacedCopy, geo: PlaceGeo): CopyPlace[] | null {
  if (f.type === "mirror") {
    const p = geo.plane(f.plane);
    if (!p) return null;
    const [a, b, c] = p.n, w = 2 * (p.o[0] * a + p.o[1] * b + p.o[2] * c);
    return [{ key: "1", m: [1 - 2 * a * a, -2 * a * b, -2 * a * c, w * a, -2 * b * a, 1 - 2 * b * b, -2 * b * c, w * b, -2 * c * a, -2 * c * b, 1 - 2 * c * c, w * c] }];
  }
  const skip = new Set(f.skip ?? []), out: CopyPlace[] = [];
  if (f.type === "cpattern") {
    const ax = geo.line(f.axis), n = Math.round(f.count);
    if (!ax || n < 2 || !(f.angle.v > 1e-9)) return null;
    const stepOf = (tot: number, cnt: number, eq: boolean) => eq ? tot / (Math.abs(tot - 2 * Math.PI) < 1e-9 ? cnt : cnt - 1) : tot;
    const step = stepOf(f.angle.v, n, f.equal), n2 = f.dir2 ? Math.max(1, Math.round(f.sym ? n : f.count2 ?? n)) : 1;
    const step2 = f.sym ? step : stepOf(f.angle2?.v ?? f.angle.v, n2, f.equal2 ?? f.equal), s = f.flip ? -1 : 1;
    const turns = [...Array.from({ length: n - 1 }, (_, i) => ({ key: `${i + 1}`, q: s * step * (i + 1) })), ...Array.from({ length: n2 - 1 }, (_, i) => ({ key: `-${i + 1}`, q: -s * step2 * (i + 1) }))];
    for (const { key, q } of turns) {
      if (key.startsWith("-") && turns.some(o => !o.key.startsWith("-") && Math.abs(Math.cos(o.q - q) - 1) < 1e-12)) continue;
      if (!skip.has(key)) out.push({ key, m: turnRows(ax.o, ax.d, q) });
    }
    return out;
  }
  const d1 = geo.line(f.dir), d2 = f.dir2 ? geo.line(f.dir2) : null;
  if (!d1 || (f.dir2 && !d2) || f.upTo || f.upTo2) return null;
  const n1 = Math.max(1, Math.round(f.count)), n2 = f.dir2 ? Math.max(1, Math.round(f.count2 ?? 1)) : 1;
  const s1 = (f.total ? f.spacing.v / Math.max(1, n1 - 1) : f.spacing.v) * (f.flip ? -1 : 1), b = f.spacing2?.v ?? 0, s2 = (f.total2 ? b / Math.max(1, n2 - 1) : b) * (f.flip2 ? -1 : 1);
  for (let j = 0; j < n2; j++) for (let i = 0; i < n1; i++) {
    if ((!i && !j) || (f.seedOnly && i && j)) continue;
    const key = f.dir2 ? `${i},${j}` : `${i}`;
    if (!skip.has(key)) out.push({ key, m: shift([0, 1, 2].map(k => d1.d[k] * i * s1 + (d2 ? d2.d[k] * j * s2 : 0)) as V3) });
  }
  return out;
}
