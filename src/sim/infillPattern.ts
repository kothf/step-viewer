// The infill as the slicer lays it down (FR-PRT-010 preview): for a point of the part, how much of it is plastic of
// the infill's walls, so a section cap can draw the pattern itself at its real spacing. Pure TS.
import type { InfillPattern, PrintSettings } from "./print";

/** The slicer's layer height the preview assumes, mm. */
export const LAYER = 0.2;
const TAU = 2 * Math.PI, R3 = Math.sqrt(3);

/** Walls of the infill per unit of spacing: the infill share is `fill × width / spacing`. */
const FILL: Record<InfillPattern, number> = {
  rectilinear: 1, // one set of lines a layer, turning 90° each layer
  grid: 2, // two sets crossing in every layer
  triangles: 3, // three sets at 60°
  cubic: 3 * Math.sqrt(2 / 3), // three sets of planes slanted 54.7°: each crosses a layer √(3/2) further apart
  honeycomb: 2, // hexagons: wall length √3·D per cell of area √3/2·D²
  gyroid: 2.3, // period a; set so the drawn walls (one extrusion wide across them in a layer) cover the infill share
  lightning: 1 / 0.6, // zigzag branches: a wall per spacing, 1/0.6 longer than straight
};

/** Spacing of the pattern, mm: line spacing, hexagon width across flats, or the gyroid's period. */
export function infillSpacing(s: Pick<PrintSettings, "infill" | "pattern" | "width">): number {
  const rho = Math.min(1, Math.max(0.005, s.infill / 100)), w = Math.max(0.05, s.width);
  return (FILL[s.pattern] ?? 1) * w / rho;
}

/** Axes of the print: e1, e2 lie in a layer, n = up. */
export function printAxes(up: ArrayLike<number>): { e1: number[]; e2: number[]; n: number[] } {
  const L = Math.hypot(up[0], up[1], up[2]) || 1, n = [up[0] / L, up[1] / L, up[2] / L];
  // world X seen in the layer, else world Y
  const ref = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], d = ref[0] * n[0] + ref[1] * n[1] + ref[2] * n[2];
  let e1 = [ref[0] - d * n[0], ref[1] - d * n[1], ref[2] - d * n[2]];
  const l1 = Math.hypot(e1[0], e1[1], e1[2]);
  e1 = [e1[0] / l1, e1[1] / l1, e1[2] / l1];
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  return { e1, e2, n };
}

/** Layer index (from 0) of a height above the bed; a cut within a micron of a layer line counts as the layer above it. */
export const layerOf = (h: number) => Math.floor(h / LAYER + 5e-3);

/** Distance from x to the nearest multiple of d. */
const wrap = (x: number, d: number) => { const f = x / d - Math.floor(x / d); return Math.min(f, 1 - f) * d; };

// cubic: the cube's three axes with its diagonal along up (each 54.7° from up, 120° apart around it)
const CUBE_H = 1 / R3, CUBE_S = Math.sqrt(2 / 3);
const CUBE = [0, 1, 2].map(i => [CUBE_S * Math.cos(i * TAU / 3), CUBE_S * Math.sin(i * TAU / 3), CUBE_H]);

/**
 * The infill's walls in print axes (u, v in the layer, h up): the distance (mm, in the layer) from the point to the
 * nearest wall's middle. `d` = `infillSpacing`.
 */
export function wallDistance(p: InfillPattern, u: number, v: number, h: number, d: number): number {
  switch (p) {
    case "lightning": {
      // branches zigzag along v (slope 4/3: cos 0.6), one per spacing across u, staggered every other one
      // each branch keeps to its own line k·d, so its phase does not change halfway across its zigzag
      const k = Math.round(u / d), P = d / 2, A = d / 6, t = ((v + (k & 1) * P / 2) / P) % 1, tri = 4 * Math.abs((t < 0 ? t + 1 : t) - 0.5) - 1;
      return Math.abs(u - k * d - A * tri) * 0.6;
    }
    case "rectilinear": {
      // 45° lines, the other way every layer
      const odd = layerOf(h) & 1;
      return wrap((odd ? u - v : u + v) / Math.SQRT2, d);
    }
    case "grid":
      return Math.min(wrap((u + v) / Math.SQRT2, d), wrap((u - v) / Math.SQRT2, d));
    case "triangles":
      return Math.min(wrap(v, d), wrap(v * 0.5 + u * R3 / 2, d), wrap(v * 0.5 - u * R3 / 2, d));
    case "cubic": {
      // planes square to each cube axis; their trace in a layer moves as the layer rises
      let m = Infinity;
      for (const a of CUBE) m = Math.min(m, wrap(a[0] * u + a[1] * v + a[2] * h, d) / CUBE_S);
      return m;
    }
    case "honeycomb": {
      // hexagons of width d across flats: centres on the lattice b1 = d(1, 0), b2 = d(½, √3/2)
      const j = v / (d * R3 / 2), i = u / d - j / 2, i0 = Math.floor(i), j0 = Math.floor(j);
      let best = Infinity, cu = 0, cv = 0;
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) {
        const x = (i0 + a + (j0 + b) / 2) * d, y = (j0 + b) * d * R3 / 2, q = (u - x) ** 2 + (v - y) ** 2;
        if (q < best) { best = q; cu = u - x; cv = v - y; }
      }
      // the cell's edge lies d/2 out along each neighbour direction
      const r = Math.max(Math.abs(cu), Math.abs(cu / 2 + cv * R3 / 2), Math.abs(cu / 2 - cv * R3 / 2));
      return d / 2 - r;
    }
    case "gyroid": {
      const k = TAU / d, X = k * u, Y = k * v, Z = k * h;
      const sx = Math.sin(X), cx = Math.cos(X), sy = Math.sin(Y), cy = Math.cos(Y), sz = Math.sin(Z), cz = Math.cos(Z);
      const f = sx * cy + sy * cz + sz * cx;
      // gradient in the layer: walls are as wide as the extrusion measured across them in the layer
      const gu = k * (cx * cy - sz * sx), gv = k * (cy * cz - sx * sy);
      return Math.abs(f) / Math.max(Math.hypot(gu, gv), 0.25 * k);
    }
  }
  return Infinity;
}

/** How much of a texel of size `px` (mm) at the point is infill plastic, 0..1. */
export function infillCover(p: InfillPattern, u: number, v: number, h: number, d: number, w: number, px: number): number {
  const dist = wallDistance(p, u, v, h, d), half = w / 2, soft = Math.max(px, 1e-3);
  const c = (half - dist) / soft + 0.5;
  return c <= 0 ? 0 : c >= 1 ? 1 : c;
}
