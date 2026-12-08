/**
 * Pipe and tube sizes for routes (FRS-mechanisms RT1, D-M6). Every row comes from a published table; the page each was
 * read from is in `ROUTE_SOURCES`. Sizes in mm.
 */
export interface PipeSize {
  /** Nominal size, e.g. "DN25". */
  dn: string;
  od: number; wall: number;
  /** Centreline radius of the butt-weld elbow for this size (pipes only). */
  elbow?: number;
}

/** Steel pipe: outside diameters of the DN series, medium series walls, elbow radii of butt-weld elbows type 3D. */
export const PIPE_SIZES: readonly PipeSize[] = [
  { dn: "DN15", od: 21.3, wall: 2.6, elbow: 28 },
  { dn: "DN20", od: 26.9, wall: 2.6, elbow: 29 },
  { dn: "DN25", od: 33.7, wall: 3.2, elbow: 38 },
  { dn: "DN32", od: 42.4, wall: 3.2, elbow: 48 },
  { dn: "DN40", od: 48.3, wall: 3.2, elbow: 57 },
  { dn: "DN50", od: 60.3, wall: 3.6, elbow: 76 },
  { dn: "DN65", od: 76.1, wall: 3.6, elbow: 95 },
  { dn: "DN80", od: 88.9, wall: 4.0, elbow: 114 },
  { dn: "DN100", od: 114.3, wall: 4.5, elbow: 152 },
];

/** Copper tube (outside diameter × wall). */
export const TUBE_SIZES: readonly PipeSize[] = [
  { dn: "6 × 0.8", od: 6, wall: 0.8 },
  { dn: "8 × 0.8", od: 8, wall: 0.8 },
  { dn: "10 × 0.8", od: 10, wall: 0.8 },
  { dn: "12 × 1", od: 12, wall: 1.0 },
  { dn: "15 × 1", od: 15, wall: 1.0 },
  { dn: "22 × 1.2", od: 22, wall: 1.2 },
  { dn: "28 × 1.2", od: 28, wall: 1.2 },
  { dn: "35 × 1.5", od: 35, wall: 1.5 },
  { dn: "42 × 1.5", od: 42, wall: 1.5 },
  { dn: "54 × 2", od: 54, wall: 2.0 },
];

export const ROUTE_SOURCES = {
  pipe: "EN 10255 medium series walls (engineeringtoolbox.com/bs1387-steel-tubes-dimensions-d_97.html), outside diameters and EN 10253-2 type 3D elbow radii (steeltube.sk/product/buttwelding-steel-fittings-elbows-for-pipe-line-en-10253-2-l415ne)",
  tube: "EN 1057 copper tube (engineeringtoolbox.com/en-1075-copper-tubes-d_2115.html; 12 × 1 is the standard's own designation example)",
} as const;

export const sizesOf = (kind: "pipe" | "tube" | "cable"): readonly PipeSize[] => (kind === "pipe" ? PIPE_SIZES : kind === "tube" ? TUBE_SIZES : []);
export const sizeRow = (kind: "pipe" | "tube" | "cable", dn: string | undefined): PipeSize | undefined => (dn ? sizesOf(kind).find(s => s.dn === dn) : undefined);

/** The table size whose outer diameter fits a hole of diameter `d` (within 5 %, nearest), or the largest that goes through it. */
export function sizeForHole(kind: "pipe" | "tube", d: number): PipeSize | null {
  const all = sizesOf(kind);
  const near = all.filter(s => Math.abs(s.od - d) <= 0.05 * d).sort((a, b) => Math.abs(a.od - d) - Math.abs(b.od - d))[0];
  if (near) return near;
  const through = all.filter(s => s.od < d);
  return through.length ? through[through.length - 1] : null;
}
