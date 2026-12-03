// 3D printed parts (FR-PRT-005): the cells' quadrature with the print's skin and core in it. The stiffness rule
// integrates f·g with f = 1 in the skin and the core's stiffness share k in the core, the mass rule the same with
// the core's density share; both are moment-fitted back onto as many points as the cell's own rule, so the volume
// terms, the mass and the energy only take other points. Kept out of `solveStatic` (see the note on its size there).
//
// Source points: each cell is split as an octree; boxes surely in the core take a Gauss rule, boxes near the skin's
// inner edge are split down to boxes of about the thinnest skin and take the midpoints of their eight eighths, each
// with the skin's share across its spacing from how far past the edge it lies (a step drawn with antialiasing: a
// flat edge between the points then comes out where it is, not where the nearest point is).

import { gauss, fitPoints, boxState, Points, type Inside } from "./quad";
import type { Cell, Grid } from "./grid";
import type { PrintField } from "./print";

interface CellPrint {
  /** Source points and the skin's share at each, 0..1. */
  src: Points;
  share: Float32Array;
  /** 0 = all core, 1 = all skin, 2 = both. */
  kind: number;
  skinVol: number;
  coreVol: number;
  fits: Map<number, { k: Points; m: Points }>;
}

const kept = new WeakMap<PrintField, WeakMap<Cell, CellPrint>>();

function cellPrint(field: PrintField, c: Cell, inside: Inside): CellPrint {
  let m = kept.get(field);
  if (!m) kept.set(field, (m = new WeakMap()));
  let cp = m.get(c);
  if (cp) return cp;
  const src = new Points(), share: number[] = [];
  if (!field.maybeSkin(c.lo, c.hi)) {
    cp = { src, share: new Float32Array(0), kind: 0, skinVol: 0, coreVol: c.pts.weight(), fits: new Map() };
    m.set(c, cp);
    return cp;
  }
  const h = c.hi[0] - c.lo[0];
  // At least two levels: the leaves' midpoints then give 8 places a direction, so no strain of a function up to degree 6
  // vanishes at every source point (with one level, 4 places left degree-5 cells singular and the matrix indefinite).
  const depth = Math.max(2, Math.min(5, Math.ceil(Math.log2(h / field.thin))));
  const g = gauss(3), lo = [0, 0, 0], hi = [0, 0, 0];
  const rec = (l: number[], u: number[], d: number, whole: boolean) => {
    const st = whole ? 1 : boxState(l, u, inside);
    if (st === 0) return;
    const sz = u[0] - l[0];
    if (!field.maybeSkin(l, u) && st === 1) {
      const w0 = (sz * sz * sz) / 8;
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        src.push(l[0] + (sz * (1 + g.x[i])) / 2, l[1] + (sz * (1 + g.x[j])) / 2, l[2] + (sz * (1 + g.x[k])) / 2, w0 * g.w[i] * g.w[j] * g.w[k]);
        share.push(0);
      }
      return;
    }
    if (d < depth) {
      const hs = sz / 2;
      for (let o = 0; o < 8; o++) {
        for (let a = 0; a < 3; a++) { lo[a] = l[a] + ((o >> a) & 1) * hs; hi[a] = lo[a] + hs; }
        rec(lo.slice(), hi.slice(), d + 1, st === 1);
      }
      return;
    }
    // a leaf: the midpoints of its eighths, the skin's share over their spacing
    const q = sz / 2, w = q * q * q;
    for (let o = 0; o < 8; o++) {
      const x = l[0] + q * (0.5 + (o & 1)), y = l[1] + q * (0.5 + ((o >> 1) & 1)), z = l[2] + q * (0.5 + ((o >> 2) & 1));
      if (st !== 1 && !inside(x, y, z)) continue;
      const past = field.depth(x, y, z, q);
      src.push(x, y, z, w);
      share.push(Math.min(1, Math.max(0, 0.5 - past / q)));
    }
  };
  rec(c.lo, c.hi, 0, c.state === 1);
  let skinVol = 0, coreVol = 0;
  for (let i = 0; i < src.n; i++) { const w = src.a[4 * i + 3]; skinVol += w * share[i]; coreVol += w * (1 - share[i]); }
  // the cell's own rule knows its volume exactly (a cut cell's octree only to its leaves)
  const tot = skinVol + coreVol, want = c.pts.weight();
  if (tot > 0 && c.state !== 1) {
    const f = want / tot;
    for (let i = 0; i < src.n; i++) src.a[4 * i + 3] *= f;
    skinVol *= f; coreVol *= f;
  }
  const sh = Float32Array.from(share);
  let ns = 0, nc = 0;
  for (const v of sh) { if (v >= 1) ns++; if (v <= 0) nc++; }
  cp = { src, share: sh, kind: ns === sh.length ? 1 : nc === sh.length ? 0 : 2, skinVol, coreVol, fits: new Map() };
  m.set(c, cp);
  return cp;
}

function scaled(P: Points, s: number): Points {
  const o = new Points();
  o.a = P.a.slice(0, 4 * P.n); o.n = P.n;
  for (let i = 0; i < P.n; i++) o.a[4 * i + 3] *= s;
  return o;
}

function weighted(src: Points, share: Float32Array, core: number): Points {
  const o = new Points();
  o.a = src.a.slice(0, 4 * src.n); o.n = src.n;
  for (let i = 0; i < src.n; i++) o.a[4 * i + 3] *= core + (1 - core) * share[i];
  return o;
}

export interface PrintRules {
  /** Stiffness and mass rules per cell (null = the cell's own points). */
  kpts: (Points | null)[];
  mpts: (Points | null)[];
  /**
   * Elements whose penalty must be measured (FR-PRT-005): those holding skin and core, and (after `printFaces`)
   * those whose faces carry another share than their volume.
   */
  mixed: Uint8Array;
  /** Per element: 0 all core, 1 all skin, 2 both. */
  kindE: Int8Array;
  /** Skin and core volumes of the body, mm³. */
  skinVol: number;
  coreVol: number;
}

/**
 * The print's rules on the grid's cells, each fitted to `fitOf(c)` points a direction (the q `refit` gave the
 * cell's own points). Kept per field and cell, so later passes only fit again.
 */
export function printRules(grid: Grid, field: PrintField, inside: Inside, fitOf: (c: Cell) => number): PrintRules {
  const n = grid.cells.length, kpts: (Points | null)[] = new Array(n).fill(null), mpts: (Points | null)[] = new Array(n).fill(null);
  const kinds = new Int8Array(grid.elems.length).fill(-1), mixed = new Uint8Array(grid.elems.length);
  let skinVol = 0, coreVol = 0;
  for (let i = 0; i < n; i++) {
    const c = grid.cells[i], cp = cellPrint(field, c, inside);
    skinVol += cp.skinVol; coreVol += cp.coreVol;
    // a solid core changes nothing
    if (field.k >= 1 && field.m >= 1) continue;
    const e = c.el;
    if (cp.kind === 2 || (kinds[e] >= 0 && kinds[e] !== cp.kind)) mixed[e] = 1;
    kinds[e] = cp.kind;
    if (cp.kind === 1) continue;
    if (cp.kind === 0) {
      if (field.k < 1) kpts[i] = scaled(c.pts, field.k);
      if (field.m < 1) mpts[i] = scaled(c.pts, field.m);
      continue;
    }
    const q = fitOf(c);
    let f = cp.fits.get(q);
    if (!f) {
      f = { k: fitPoints(weighted(cp.src, cp.share, field.k), c.lo, c.hi, q), m: fitPoints(weighted(cp.src, cp.share, field.m), c.lo, c.hi, q) };
      cp.fits.set(q, f);
    }
    kpts[i] = f.k; mpts[i] = f.m;
  }
  for (let e = 0; e < kinds.length; e++) if (mixed[e]) kinds[e] = 2;
  return { kpts, mpts, mixed, kindE: kinds, skinVol, coreVol };
}

/**
 * A face's points weighed by the stiffness share where they are (FR-PRT-005). The fitted rule has negative weights
 * where it can; weighed point by point across the skin's edge it would no longer be positive on what it integrates,
 * so a face the edge crosses takes its positive source points (a cut face's) or a finer Gauss rule instead.
 */
export function printFace(field: PrintField, out: Points, fine: Points | null, gaussRule: () => Points): Points {
  const k = field.k;
  if (k >= 1) return out;
  let ns = 0;
  for (let t = 0; t < out.n; t++) if (field.skin(out.a[4 * t], out.a[4 * t + 1], out.a[4 * t + 2])) ns++;
  if (ns === out.n) return out;
  if (ns === 0) { for (let t = 0; t < out.n; t++) out.a[4 * t + 3] *= k; return out; }
  const src = fine ?? gaussRule(), P = new Points();
  P.a = src.a.slice(0, 4 * src.n); P.n = src.n;
  for (let t = 0; t < P.n; t++) if (!field.skin(P.a[4 * t], P.a[4 * t + 1], P.a[4 * t + 2])) P.a[4 * t + 3] *= k;
  return P;
}

/**
 * Marks for measuring every element a face of which carries another share than its volume does (a core element
 * under a face in the skin: the formula's penalty, scaled by the core's share, would not hold its tractions there).
 * The faces are weighed already (`printFace` in `facePts`).
 */
export function printFaces(grid: Grid, pr: PrintRules, field: PrintField, facePts: (ca: number, ea: number, eb: number, axis: number) => { a: Float64Array; n: number }) {
  const k = field.k;
  if (k >= 1) return;
  for (let c = 0; c < grid.cells.length; c++) {
    const [i, j, l] = grid.cells[c].ijk, d = grid.cells[c].dom, ea = grid.cells[c].el;
    for (let axis = 0; axis < 3; axis++) {
      const cb = grid.at(i + (axis === 0 ? 1 : 0), j + (axis === 1 ? 1 : 0), l + (axis === 2 ? 1 : 0), d);
      if (cb < 0) continue;
      const eb = grid.cells[cb].el;
      if (eb === ea || (pr.mixed[ea] && pr.mixed[eb])) continue;
      const P = facePts(c, ea, eb, axis);
      for (let t = 0; t < P.n; t++) {
        const f = field.skin(P.a[4 * t], P.a[4 * t + 1], P.a[4 * t + 2]) ? 1 : k;
        for (const e of [ea, eb]) if (pr.kindE[e] !== 2 && f !== (pr.kindE[e] === 1 ? 1 : k)) pr.mixed[e] = 1;
      }
    }
  }
}
