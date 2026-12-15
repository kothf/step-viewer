// Hole centres from a drawing's own lines (docs/FRS-ai.md FR-AI-034..036). Pure: takes a page's vector content
// (pdfVector.ts) and the stock size the table already holds, finds the view that shows the stock outline at one scale
// with circles inside it, and gives each group of equal circles as hole centres in table millimetres.
import type { PageVector, VArc, Pt } from "./pdfVector";
import { parsePts, ptsText, type DrawingTable, type Row } from "./drawingIn";

export type Stock = { kind: "block"; L: number; W: number } | { kind: "cylinder"; D: number };
export interface HoleGroup { d: number; at: [number, number][] }
export interface FoundHoles {
  /** Page points per millimetre. */
  scale: number;
  /** The outline found: a box (lower left, upper right) or a circle, page points. */
  view: { box: [number, number, number, number]; rotated: boolean } | { c: Pt; r: number };
  groups: HoleGroup[];
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Straight lines along one axis gathered by their place across it: place → covered spans along it. */
function edges(v: PageVector, axis: 0 | 1): { at: number; spans: [number, number][] }[] {
  const other = 1 - axis, out: { at: number; spans: [number, number][] }[] = [];
  const tol = 0.3;
  for (const l of v.lines) {
    const d = [l.b[0] - l.a[0], l.b[1] - l.a[1]], len = Math.hypot(d[0], d[1]);
    // An edge along `axis` has no run across it.
    if (len < 2 || Math.abs(d[other]) > 0.02 * len) continue;
    const at = (l.a[other] + l.b[other]) / 2, s: [number, number] = [Math.min(l.a[axis], l.b[axis]), Math.max(l.a[axis], l.b[axis])];
    const e = out.find(e => Math.abs(e.at - at) <= tol);
    if (e) e.spans.push(s); else out.push({ at, spans: [s] });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** A side of the outline: the spans cover at least half of [lo, hi] and reach near both corners (rounded corners
 * leave a little of each end out; a line that only runs part of the way is another shape's). */
function side(spans: [number, number][], lo: number, hi: number): boolean {
  if (cover(spans, lo, hi) < SUPPORT) return false;
  const near = END_GAP * (hi - lo);
  return spans.some(([a, b]) => a <= lo + near && b > lo) && spans.some(([a, b]) => b >= hi - near && a < hi);
}

/** Share of [lo, hi] the spans cover. */
function cover(spans: [number, number][], lo: number, hi: number): number {
  const cut = spans.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)] as [number, number]).filter(([a, b]) => b > a).sort((p, q) => p[0] - q[0]);
  let sum = 0, end = lo;
  for (const [a, b] of cut) { if (b <= end) continue; sum += b - Math.max(a, end); end = b; }
  return hi > lo ? sum / (hi - lo) : 0;
}

const SUPPORT = 0.5;
/** How far (share of the side) a side's lines may stop short of a corner. */
const END_GAP = 0.2;
/** A view's smaller side on the page at least (points): smaller boxes are tolerance frames and symbols. */
const MIN_VIEW = 25;
/** …and at most this share of the page: larger boxes are the sheet's border. */
const MAX_VIEW = 0.7;
/** Circles larger than this share of the stock's smaller side are taken for features of the part's face, not holes. */
const HOLE_SHARE = 0.5;

/** Circles of one diameter (within 2 %) together, largest group first. */
function groupCircles(cs: VArc[], scale: number): { d: number; cs: VArc[] }[] {
  const gs: { d: number; cs: VArc[] }[] = [];
  for (const c of cs) {
    const d = (2 * c.r) / scale;
    const g = gs.find(g => Math.abs(g.d - d) <= Math.max(0.02 * d, 0.02));
    if (g) g.cs.push(c); else gs.push({ d, cs: [c] });
  }
  return gs.map(g => ({ d: g.cs.reduce((s, c) => s + 2 * c.r, 0) / g.cs.length / scale, cs: g.cs }))
    .sort((a, b) => b.cs.length - a.cs.length || b.d - a.d);
}

/** The stock outline as a box at one scale with circles inside it. The smallest such box wins: a frame or a
 * border around the whole view also has the stock's proportions, the part's own outline is the innermost one. */
function findBox(v: PageVector, L: number, W: number) {
  const vs = edges(v, 1), hs = edges(v, 0);
  let best: { box: [number, number, number, number]; rotated: boolean; scale: number; inside: VArc[] } | null = null;
  for (const rotated of [false, true]) {
    if (rotated && Math.abs(L - W) < 1e-9) break;
    const across = rotated ? W : L, up = rotated ? L : W;
    for (let i = 0; i < vs.length; i++) for (let j = i + 1; j < vs.length; j++) {
      const xl = vs[i].at, xr = vs[j].at, gap = xr - xl;
      const s = gap / across, h = up * s;
      if (Math.min(gap, h) < MIN_VIEW || gap > MAX_VIEW * v.width || h > MAX_VIEW * v.height) continue;
      if (best && s >= best.scale) continue;
      for (const yb of hs) {
        const want = yb.at + h, yt = hs.find(e => Math.abs(e.at - want) <= Math.max(0.01 * h, 0.3));
        if (!yt) continue;
        if (!side(vs[i].spans, yb.at, yt.at) || !side(vs[j].spans, yb.at, yt.at)) continue;
        if (!side(yb.spans, xl, xr) || !side(yt.spans, xl, xr)) continue;
        const inside = v.circles.filter(c => c.c[0] - c.r > xl && c.c[0] + c.r < xr && c.c[1] - c.r > yb.at && c.c[1] + c.r < yt.at
          && 2 * c.r < HOLE_SHARE * Math.min(gap, yt.at - yb.at));
        if (!inside.length) continue;
        if (!best || s < best.scale) best = { box: [xl, yb.at, xr, yt.at], rotated, scale: s, inside };
      }
    }
  }
  return best;
}

/** The stock outline as a circle with smaller circles inside it; the largest such circle wins. */
function findRound(v: PageVector, D: number) {
  let best: { c: Pt; r: number; scale: number; inside: VArc[] } | null = null;
  for (const o of v.circles) {
    const inside = v.circles.filter(c => c !== o && Math.hypot(c.c[0] - o.c[0], c.c[1] - o.c[1]) + c.r < o.r && 2 * c.r < HOLE_SHARE * 2 * o.r);
    if (!inside.length) continue;
    if (!best || o.r > best.r) best = { c: o.c, r: o.r, scale: (2 * o.r) / D, inside };
  }
  return best;
}

/** Holes on one page, or null when the stock outline is not there as lines (a picture, another view, no holes). */
export function findHoles(v: PageVector, stock: Stock): FoundHoles | null {
  if (stock.kind === "block") {
    const b = findBox(v, stock.L, stock.W);
    if (!b) return null;
    const [xl, yb, xr, yt] = b.box;
    // Each direction at its own scale: a drawn outline is often a little off its size across the other way.
    const sx = (xr - xl) / (b.rotated ? stock.W : stock.L), sy = (yt - yb) / (b.rotated ? stock.L : stock.W);
    const groups = groupCircles(b.inside, b.scale).map(g => ({
      d: r2(g.d),
      at: g.cs.map(c => (b.rotated
        ? [r2((c.c[1] - yb) / sy), r2((xr - c.c[0]) / sx)]
        : [r2((c.c[0] - xl) / sx), r2((c.c[1] - yb) / sy)]) as [number, number]).sort((p, q) => p[1] - q[1] || p[0] - q[0]),
    }));
    return { scale: b.scale, view: { box: b.box, rotated: b.rotated }, groups };
  }
  const o = findRound(v, stock.D);
  if (!o) return null;
  const groups = groupCircles(o.inside, o.scale).map(g => ({
    d: r2(g.d),
    at: g.cs.map(c => [r2((c.c[0] - o.c[0]) / o.scale), r2((c.c[1] - o.c[1]) / o.scale)] as [number, number])
      .sort((p, q) => Math.atan2(p[1], p[0]) - Math.atan2(q[1], q[0])),
  }));
  return { scale: o.scale, view: { c: o.c, r: o.r }, groups };
}

/** The table's stock in millimetres, when its sizes are there. */
export function stockOf(t: DrawingTable): Stock | null {
  const s = t.rows.find(r => r.kind === "block" || r.kind === "cylinder");
  if (!s) return null;
  const n = (k: string) => { const c = s.cells[k]; return c && c.mark !== "missing" ? Number(c.v) : NaN; };
  if (s.kind === "block") { const L = n("L"), W = n("W"); return L > 0 && W > 0 ? { kind: "block", L, W } : null; }
  const D = n("D");
  return D > 0 ? { kind: "cylinder", D } : null;
}

export interface Filled {
  table: DrawingTable;
  /** Rows whose centres were filled. */
  rows: number[];
  /** Rows whose diameter the drawing's lines confirmed. */
  checked: number[];
  /** Groups found that no hole row asks for: offered, never added on their own. */
  extra: HoleGroup[];
  /** The table's hole sizes and the drawn circles disagree: the drawing is not to scale, nothing was taken. */
  offScale: boolean;
}

const sameD = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.03 * b, 0.05);

/** Missing hole centres taken from the drawing's lines. The model's own values are never changed; a hole row with no
 * diameter takes the group nobody else matches when there is exactly one such row and group. */
export function fillHoles(t: DrawingTable, found: FoundHoles): Filled {
  const rows = t.rows.map(r => ({ ...r, cells: { ...r.cells } }));
  const used = new Set<number>(), filled: number[] = [], checked: number[] = [];
  const dOf = (r: Row) => (r.cells.d && r.cells.d.mark !== "missing" ? Number(r.cells.d.v) : NaN);
  // Sizes known and not one drawn circle of any of them: a sketch not to scale (an outline of the right proportions
  // with a hole drawn too big), so its places are not to be trusted either.
  const sizes = rows.filter(r => r.kind === "hole").map(dOf).filter(d => d > 0);
  if (sizes.length && found.groups.length && !found.groups.some(g => sizes.some(d => sameD(g.d, d))))
    return { table: t, rows: [], checked: [], extra: [], offScale: true };
  rows.forEach((r, i) => {
    if (r.kind !== "hole") return;
    const d = dOf(r);
    if (!(d > 0)) return;
    const gi = found.groups.findIndex((g, k) => !used.has(k) && sameD(g.d, d));
    if (gi < 0) return;
    used.add(gi);
    const g = found.groups[gi];
    if (r.cells.d.mark === "inferred") { r.cells.d = { v: r.cells.d.v, mark: "verified" }; checked.push(i); }
    const at = r.cells.at;
    if (!at || at.mark === "missing" || !parsePts(at.v)) { r.cells.at = { v: ptsText(g.at), mark: "inferred" }; filled.push(i); }
  });
  // One hole row without a diameter and one group left: they belong together.
  const bare = rows.map((r, i) => i).filter(i => rows[i].kind === "hole" && !(dOf(rows[i]) > 0));
  const left = found.groups.map((g, k) => k).filter(k => !used.has(k));
  if (bare.length === 1 && left.length === 1) {
    const r = rows[bare[0]], g = found.groups[left[0]];
    used.add(left[0]);
    r.cells.d = { v: String(g.d), mark: "inferred" };
    if (!r.cells.at || r.cells.at.mark === "missing" || !parsePts(r.cells.at.v)) { r.cells.at = { v: ptsText(g.at), mark: "inferred" }; filled.push(bare[0]); }
  }
  const extra = found.groups.filter((g, k) => !used.has(k));
  return { table: { ...t, rows }, rows: filled, checked, extra, offScale: false };
}

/** A new hole row for a group the drawing shows (through, since a drawing view of circles says nothing of depth). */
export function holeRow(g: HoleGroup): Row {
  return { kind: "hole", thru: true, cells: { d: { v: String(g.d), mark: "inferred" }, depth: { v: "", mark: "missing" }, at: { v: ptsText(g.at), mark: "inferred" } } };
}
