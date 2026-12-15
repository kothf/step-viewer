// The drawn content of a PDF page for Part from a drawing (docs/FRS-ai.md FR-AI-034): stroked lines, circles and arcs,
// and the texts, in page points with y up. Pure: it takes PDF.js's operator list and text content (drawingFile.ts asks
// for them), so tests can feed it the same lists saved from real drawings.

export type Pt = [number, number];
export interface VLine { a: Pt; b: Pt; /** Line width, points. */ w: number }
/** A circular arc (or a whole circle when `sweep` ≥ 2π − small): centre, radius, start angle, sweep (ccw), width. */
export interface VArc { c: Pt; r: number; a0: number; sweep: number; w: number }
export interface VText { s: string; x: number; y: number; /** Height, points. */ h: number; /** Degrees. */ rot: number; w: number }
export interface PageVector { lines: VLine[]; arcs: VArc[]; circles: VArc[]; texts: VText[]; width: number; height: number }

/** The PDF.js codes this reader uses (OPS and DrawOPS of pdfjs-dist 5). */
export const OP = {
  setLineWidth: 2, save: 10, restore: 11, transform: 12, rectangle: 19, stroke: 20, closeStroke: 21,
  fillStroke: 24, eoFillStroke: 25, closeFillStroke: 26, closeEOFillStroke: 27, paintFormXObjectBegin: 74,
  paintFormXObjectEnd: 75, constructPath: 91,
} as const;
const STROKES = new Set<number>([OP.stroke, OP.closeStroke, OP.fillStroke, OP.eoFillStroke, OP.closeFillStroke, OP.closeEOFillStroke]);
const D_MOVE = 0, D_LINE = 1, D_CURVE = 2, D_QUAD = 3, D_CLOSE = 4;

type M = [number, number, number, number, number, number];
const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: M, x: number, y: number): Pt => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
const scaleOf = (m: M) => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));

export interface OperatorList { fnArray: ArrayLike<number>; argsArray: ArrayLike<unknown> }
export interface TextItem { str: string; transform: number[]; width: number; height: number }

/** Circle through three points, or null when they are on a line. */
export function circle3(p: Pt, q: Pt, s: Pt): { c: Pt; r: number } | null {
  const ax = q[0] - p[0], ay = q[1] - p[1], bx = s[0] - p[0], by = s[1] - p[1];
  const d = 2 * (ax * by - ay * bx);
  if (Math.abs(d) < 1e-12) return null;
  const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by;
  const cx = (by * a2 - ay * b2) / d, cy = (ax * b2 - bx * a2) / d;
  return { c: [p[0] + cx, p[1] + cy], r: Math.hypot(cx, cy) };
}
const bez = (P: Pt[], t: number): Pt => {
  const u = 1 - t;
  return [
    u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0],
    u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1],
  ];
};
const norm = (a: number) => { const t = a % (2 * Math.PI); return t < 0 ? t + 2 * Math.PI : t; };

/** A cubic Bézier as a circular arc when it is one (within 0.2 % of its radius), else null. */
export function bezierArc(P: Pt[], w: number): VArc | null {
  const m = bez(P, 0.5), cr = circle3(P[0], m, P[3]);
  if (!cr || cr.r > 1e5) return null;
  for (const t of [0.15, 0.3, 0.7, 0.85]) {
    const q = bez(P, t);
    if (Math.abs(Math.hypot(q[0] - cr.c[0], q[1] - cr.c[1]) - cr.r) > Math.max(2e-3 * cr.r, 0.01)) return null;
  }
  const ang = (q: Pt) => Math.atan2(q[1] - cr.c[1], q[0] - cr.c[0]);
  const a = ang(P[0]), am = ang(m), b = ang(P[3]);
  // Ccw from a when the middle lies on the ccw way to b.
  const ccw = norm(am - a) < norm(b - a) || norm(b - a) < 1e-9;
  const sweep = ccw ? norm(b - a) : norm(a - b);
  return { c: cr.c, r: cr.r, a0: ccw ? a : b, sweep: sweep < 1e-9 ? 2 * Math.PI : sweep, w };
}

/** Arcs of one centre and radius joined; those covering a whole turn become circles. */
export function joinArcs(arcs: VArc[], tol = 0.05): { arcs: VArc[]; circles: VArc[] } {
  const groups: VArc[][] = [];
  for (const a of arcs) {
    const g = groups.find(g => Math.hypot(g[0].c[0] - a.c[0], g[0].c[1] - a.c[1]) < tol + 0.03 * a.r && Math.abs(g[0].r - a.r) < tol + 0.02 * a.r);
    if (g) g.push(a); else groups.push([a]);
  }
  const out: VArc[] = [], circles: VArc[] = [];
  for (const g of groups) {
    // Covered share of the turn, in 1° bins.
    const bins = new Uint8Array(360);
    for (const a of g) {
      // Half-degree steps, so rounding at a bin's edge never skips a bin.
      const n = Math.max(1, Math.ceil(a.sweep / (Math.PI / 360)));
      for (let i = 0; i <= n; i++) bins[Math.floor(norm(a.a0 + (a.sweep * i) / n) * 180 / Math.PI) % 360] = 1;
    }
    let covered = 0;
    for (const b of bins) covered += b;
    const c: Pt = [g.reduce((s, a) => s + a.c[0], 0) / g.length, g.reduce((s, a) => s + a.c[1], 0) / g.length];
    const r = g.reduce((s, a) => s + a.r, 0) / g.length, w = g[0].w;
    if (covered >= 354) circles.push({ c, r, a0: 0, sweep: 2 * Math.PI, w });
    else out.push(...g);
  }
  return { arcs: out, circles };
}

/** Least-squares circle through points (Kåsa), or null when they are on a line. */
export function fitCircle(pts: Pt[]): { c: Pt; r: number } | null {
  const n = pts.length;
  let mx = 0, my = 0;
  for (const p of pts) { mx += p[0]; my += p[1]; }
  mx /= n; my /= n;
  let suu = 0, svv = 0, suv = 0, suuu = 0, svvv = 0, suvv = 0, svuu = 0;
  for (const p of pts) {
    const u = p[0] - mx, v = p[1] - my;
    suu += u * u; svv += v * v; suv += u * v;
    suuu += u * u * u; svvv += v * v * v; suvv += u * v * v; svuu += v * u * u;
  }
  const det = suu * svv - suv * suv;
  if (Math.abs(det) < 1e-12) return null;
  const b1 = (suuu + suvv) / 2, b2 = (svvv + svuu) / 2;
  const uc = (b1 * svv - b2 * suv) / det, vc = (b2 * suu - b1 * suv) / det;
  const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
  return r > 1e5 ? null : { c: [mx + uc, my + vc], r };
}

/** Runs of short lines that follow a circle (CAD exports often draw circles as polygons) as arcs; the rest stay lines.
 * A run = at least 4 lines joined end to end, of similar length, each turning the same way by 1° to 40°,
 * all corners within 3 % of the radius of the circle fitted through them (exports round their corners coarsely). */
export function lineArcs(all: VLine[], tol = 0.05): { arcs: VArc[]; lines: VLine[] } {
  // Lines drawn twice (a frequent export habit) would make every joint look like a junction.
  const seen = new Set<string>(), lines: VLine[] = [];
  const q = (p: Pt) => `${Math.round(p[0] / tol)},${Math.round(p[1] / tol)}`;
  for (const l of all) {
    const a = q(l.a), b = q(l.b), k = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (!seen.has(k)) { seen.add(k); lines.push(l); }
  }
  const arcs: VArc[] = [], rest: VLine[] = [];
  const same = (p: Pt, q: Pt) => Math.abs(p[0] - q[0]) <= tol && Math.abs(p[1] - q[1]) <= tol;
  const len = (l: VLine) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]);
  const turn = (l: VLine, m: VLine) => {
    const a = Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]), b = Math.atan2(m.b[1] - m.a[1], m.b[0] - m.a[0]);
    let d = b - a;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    return d;
  };
  const MIN = Math.PI / 180, MAX = 40 * Math.PI / 180;
  const flush = (run: VLine[]) => {
    if (run.length >= 4) {
      const pts: Pt[] = [run[0].a, ...run.map(l => l.b)];
      const cr = fitCircle(pts);
      if (cr && pts.every(p => Math.abs(Math.hypot(p[0] - cr.c[0], p[1] - cr.c[1]) - cr.r) <= Math.max(0.03 * cr.r, 0.02))) {
        const ang = (q: Pt) => Math.atan2(q[1] - cr.c[1], q[0] - cr.c[0]);
        const ccw = turn(run[0], run[1]) > 0;
        let sweep = 0;
        for (let i = 1; i < pts.length; i++) { let d = ang(pts[i]) - ang(pts[i - 1]); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; sweep += Math.abs(d); }
        const a0 = ccw ? ang(pts[0]) : ang(pts[pts.length - 1]);
        arcs.push({ c: cr.c, r: cr.r, a0: norm(a0), sweep: Math.min(sweep, 2 * Math.PI), w: run[0].w });
        return;
      }
    }
    rest.push(...run);
  };
  // Chains of lines joined end to end at points where only two lines meet, in any order and either way round.
  const key = (p: Pt) => `${Math.round(p[0] / tol)},${Math.round(p[1] / tol)}`;
  const at = new Map<string, number[]>();
  const near = (p: Pt): number[] => {
    const gx = Math.round(p[0] / tol), gy = Math.round(p[1] / tol), out: number[] = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const i of at.get(`${gx + dx},${gy + dy}`) ?? []) {
        const l = lines[i];
        if ((same(l.a, p) || same(l.b, p)) && !out.includes(i)) out.push(i);
      }
    }
    return out;
  };
  lines.forEach((l, i) => { for (const p of [l.a, l.b]) { const k = key(p); const v = at.get(k); if (v) v.push(i); else at.set(k, [i]); } });
  const used = new Uint8Array(lines.length);
  const next = (end: Pt, from: number): VLine | null => {
    const ls = near(end).filter(i => i !== from);
    if (ls.length !== 1 || used[ls[0]]) return null;
    used[ls[0]] = 1;
    const l = lines[ls[0]];
    (l as VLine & { i?: number }).i = ls[0];
    return same(l.a, end) ? l : { a: l.b, b: l.a, w: l.w, i: ls[0] } as VLine;
  };
  for (let i = 0; i < lines.length; i++) {
    if (used[i]) continue;
    used[i] = 1;
    const chain: (VLine & { i?: number })[] = [{ ...lines[i], i }];
    for (let l = next(chain[0].b, i); l; l = next(l.b, (l as VLine & { i: number }).i)) chain.push(l);
    for (let l = next(chain[0].a, i); l; l = next(l.b, (l as VLine & { i: number }).i)) chain.unshift({ a: l.b, b: l.a, w: l.w, i: (l as VLine & { i: number }).i });
    let run: VLine[] = [];
    for (const l of chain) {
      const prev = run[run.length - 1];
      if (prev) {
        const d = turn(prev, l), L0 = len(prev), L1 = len(l);
        const sign = run.length >= 2 ? Math.sign(turn(run[run.length - 2], prev)) : Math.sign(d);
        if (Math.abs(d) >= MIN && Math.abs(d) <= MAX && Math.sign(d) === sign && L1 < 2 * L0 && L0 < 2 * L1) { run.push(l); continue; }
        flush(run);
      }
      run = [l];
    }
    flush(run);
  }
  return { arcs, lines: rest.map(l => ({ a: l.a, b: l.b, w: l.w })) };
}

/** The page's stroked geometry and texts. `size` = the page's [width, height] in points (view box). */
export function pageVector(ops: OperatorList, texts: TextItem[], size: [number, number]): PageVector {
  let ctm: M = [1, 0, 0, 1, 0, 0], lw = 1;
  const stack: { ctm: M; lw: number }[] = [];
  const lines: VLine[] = [], rawArcs: VArc[] = [];
  const n = ops.fnArray.length;
  for (let i = 0; i < n; i++) {
    const fn = ops.fnArray[i], args = ops.argsArray[i] as unknown[];
    if (fn === OP.save) stack.push({ ctm, lw });
    else if (fn === OP.restore) { const s = stack.pop(); if (s) ({ ctm, lw } = s); }
    else if (fn === OP.transform) ctm = mul(ctm, args as unknown as M);
    else if (fn === OP.setLineWidth) lw = Number(args[0]) || 0;
    else if (fn === OP.paintFormXObjectBegin) {
      stack.push({ ctm, lw });
      const m = args?.[0] as number[] | null;
      if (m && m.length === 6) ctm = mul(ctm, Array.from(m) as M);
    } else if (fn === OP.paintFormXObjectEnd) { const s = stack.pop(); if (s) ({ ctm, lw } = s); }
    else if (fn === OP.constructPath) {
      const op = Number(args[0]);
      if (!STROKES.has(op)) continue;
      const data = (args[1] as ArrayLike<number>[] | null)?.[0];
      if (!data) continue;
      const w = lw * scaleOf(ctm);
      let cur: Pt = [0, 0], start: Pt = [0, 0];
      const line = (p: Pt, q: Pt) => { if (Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6) lines.push({ a: p, b: q, w }); };
      for (let k = 0; k < data.length;) {
        const c = data[k++];
        if (c === D_MOVE) { cur = start = apply(ctm, data[k], data[k + 1]); k += 2; }
        else if (c === D_LINE) { const p = apply(ctm, data[k], data[k + 1]); k += 2; line(cur, p); cur = p; }
        else if (c === D_CURVE) {
          const P: Pt[] = [cur, apply(ctm, data[k], data[k + 1]), apply(ctm, data[k + 2], data[k + 3]), apply(ctm, data[k + 4], data[k + 5])];
          k += 6;
          const a = bezierArc(P, w);
          if (a) rawArcs.push(a);
          else for (let j = 1; j <= 8; j++) { const q = bez(P, j / 8); line(cur, q); cur = q; }
          cur = P[3];
        } else if (c === D_QUAD) {
          const q1 = apply(ctm, data[k], data[k + 1]), p = apply(ctm, data[k + 2], data[k + 3]);
          k += 4;
          line(cur, q1); line(q1, p); cur = p;
        } else if (c === D_CLOSE) { line(cur, start); cur = start; }
        else break;
      }
    }
  }
  const poly = lineArcs(lines);
  const { arcs, circles } = joinArcs([...rawArcs, ...poly.arcs]);
  const vt: VText[] = [];
  for (const t of texts) {
    const s = t.str.trim();
    if (!s) continue;
    const [a, b, , , e, f] = t.transform;
    vt.push({ s, x: e, y: f, h: Math.hypot(t.transform[2], t.transform[3]) || t.height, rot: Math.atan2(b, a) * 180 / Math.PI, w: t.width });
  }
  return { lines: poly.lines, arcs, circles, texts: vt, width: size[0], height: size[1] };
}

/** Points per millimetre a DXF is laid out at, so the view sizes the hole finder expects (in points) hold. */
export const DXF_PT = 72 / 25.4;

/** A DXF's shapes (millimetres) as a page: the drawing in the middle of a sheet three times its size, so an outline
 * filling the drawing is not taken for a sheet border. */
export function dxfVector(shapes: { t: "line" | "circle" | "arc"; a?: Pt; b?: Pt; c?: Pt; r?: number; a0?: number; a1?: number }[]): PageVector {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x: number, y: number) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const s of shapes) {
    if (s.t === "line") { grow(s.a![0], s.a![1]); grow(s.b![0], s.b![1]); }
    else { grow(s.c![0] - s.r!, s.c![1] - s.r!); grow(s.c![0] + s.r!, s.c![1] + s.r!); }
  }
  if (!(x1 > x0) && !(y1 > y0)) return { lines: [], arcs: [], circles: [], texts: [], width: 1, height: 1 };
  const k = DXF_PT, w = Math.max(x1 - x0, y1 - y0) * k;
  const P = (x: number, y: number): Pt => [(x - x0) * k + w, (y - y0) * k + w];
  const lines: VLine[] = [], raw: VArc[] = [];
  for (const s of shapes) {
    if (s.t === "line") lines.push({ a: P(s.a![0], s.a![1]), b: P(s.b![0], s.b![1]), w: 0.5 });
    else if (s.t === "circle") raw.push({ c: P(s.c![0], s.c![1]), r: s.r! * k, a0: 0, sweep: 2 * Math.PI, w: 0.5 });
    else {
      let sw = s.a1! - s.a0!;
      while (sw <= 0) sw += 2 * Math.PI;
      raw.push({ c: P(s.c![0], s.c![1]), r: s.r! * k, a0: s.a0!, sweep: sw, w: 0.5 });
    }
  }
  const { arcs, circles } = joinArcs(raw);
  return { lines, arcs, circles, texts: [], width: 3 * w, height: 3 * w };
}

/** A PDF.js page's vector content (drawingFile.ts and the tests share this). */
export async function vectorOfPage(page: {
  view: number[];
  getOperatorList(): Promise<OperatorList>;
  getTextContent(): Promise<{ items: unknown[] }>;
}): Promise<PageVector> {
  const ops = await page.getOperatorList();
  const tc = await page.getTextContent();
  const texts = tc.items.filter((t): t is TextItem => typeof (t as TextItem).str === "string");
  return pageVector(ops, texts, [page.view[2] - page.view[0], page.view[3] - page.view[1]]);
}
