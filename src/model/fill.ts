/**
 * Fill pattern layout (pure): which grid places inside a flat region take a copy of the seed. Works in the
 * region's plane, in 2D coordinates (u, v) whose origin is the seed's centre.
 */
export type P2 = [number, number];

export interface FillGrid {
  /** Square: rows `row` apart, columns `spacing` apart. Staggered: rows `spacing`·sin(stagger) apart, each one shifted `spacing`·cos(stagger) along. */
  layout: "square" | "stagger";
  spacing: number;
  row: number;
  /** Stagger angle (rad), 60° makes equal triangles. */
  stagger: number;
  /** Turn of the grid from the u axis (rad). */
  angle: number;
  /** Least distance from the region's edge to a copy's outline. */
  margin: number;
}

export interface FillPlace { key: string; i: number; j: number; p: P2 }

/** Most copies one fill pattern makes. */
export const FILL_MAX = 2000;

/** Even-odd test against the boundary segments (pairs of points, 4 numbers each). */
export function insideSegs(segs: Float64Array, x: number, y: number): boolean {
  let c = false;
  for (let k = 0; k < segs.length; k += 4) {
    const ay = segs[k + 1], by = segs[k + 3];
    if ((ay > y) !== (by > y)) {
      const ax = segs[k], bx = segs[k + 2];
      if (ax + ((y - ay) * (bx - ax)) / (by - ay) > x) c = !c;
    }
  }
  return c;
}

/** Distance from a point to the nearest boundary segment. */
export function distSegs(segs: Float64Array, x: number, y: number): number {
  let best = Infinity;
  for (let k = 0; k < segs.length; k += 4) {
    const ax = segs[k], ay = segs[k + 1], dx = segs[k + 2] - ax, dy = segs[k + 3] - ay, q = dx * dx + dy * dy;
    const t = q > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / q)) : 0;
    const ex = ax + t * dx - x, ey = ay + t * dy - y, d = ex * ex + ey * ey;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

/**
 * The grid places (not the seed's) where a copy of `foot` (the seed's outline points round 0, 0) lies wholly
 * inside the region bounded by `loops` (polylines, closed; holes inside are left out by even-odd) and at
 * least `margin` from its edge. A copy may not hold a boundary point closer to its centre than its own
 * outline (a small hole inside a big copy). Keys are "i,j" (column, row from the seed).
 */
export function fillPlaces(loops: P2[][], foot: P2[], g: FillGrid): { places: FillPlace[]; many: boolean } {
  const segs: number[] = [];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const l of loops) for (let k = 0; k + 1 < l.length; k++) {
    segs.push(l[k][0], l[k][1], l[k + 1][0], l[k + 1][1]);
    for (const q of [l[k], l[k + 1]]) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
  }
  const S = Float64Array.from(segs);
  const pts = loops.flat();
  const fp: P2[] = foot.length ? foot : [[0, 0]];
  let fx0 = Infinity, fy0 = Infinity, fx1 = -Infinity, fy1 = -Infinity, rin = Infinity;
  for (const q of fp) { fx0 = Math.min(fx0, q[0]); fy0 = Math.min(fy0, q[1]); fx1 = Math.max(fx1, q[0]); fy1 = Math.max(fy1, q[1]); rin = Math.min(rin, Math.hypot(q[0], q[1])); }
  const size = Math.max(x1 - x0, y1 - y0, 1e-9), tol = 1e-7 * size;
  const ca = Math.cos(g.angle), sa = Math.sin(g.angle);
  const stag = g.layout === "stagger";
  const row = stag ? g.spacing * Math.sin(g.stagger) : g.row, shift = stag ? g.spacing * Math.cos(g.stagger) : 0;
  // How far the grid must reach: the region's box seen from the seed, with the copy's own size.
  const reach = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1)) * Math.SQRT2 + Math.max(fx1 - fx0, fy1 - fy0);
  const nj = Math.ceil(reach / row) + 1;
  const places: FillPlace[] = [];
  let many = false;
  for (let j = -nj; j <= nj && !many; j++) {
    const off = shift * j - g.spacing * Math.round((shift * j) / g.spacing);
    const ni = Math.ceil((reach + Math.abs(off)) / g.spacing) + 1;
    for (let i = -ni; i <= ni; i++) {
      if (i === 0 && j === 0) continue;
      const a = g.spacing * i + off, b = row * j;
      const cx = a * ca - b * sa, cy = a * sa + b * ca;
      if (cx + fx0 < x0 - tol || cx + fx1 > x1 + tol || cy + fy0 < y0 - tol || cy + fy1 > y1 + tol) continue;
      let ok = insideSegs(S, cx, cy);
      for (let k = 0; ok && k < fp.length; k++) {
        const x = cx + fp[k][0], y = cy + fp[k][1];
        if (!insideSegs(S, x, y) && distSegs(S, x, y) > tol) ok = false;
        else if (g.margin > 0 && distSegs(S, x, y) < g.margin - tol) ok = false;
      }
      if (ok && rin > tol) for (const q of pts) if (Math.hypot(q[0] - cx, q[1] - cy) < rin - tol) { ok = false; break; }
      if (!ok) continue;
      if (places.length >= FILL_MAX) { many = true; break; }
      places.push({ key: `${i},${j}`, i, j, p: [cx, cy] });
    }
  }
  return { places, many };
}
