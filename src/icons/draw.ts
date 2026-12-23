/**
 * The app's 3D icons: small isometric solids with three shades per colour, the same camera, light and colours
 * as the file type icons (scripts/file-icons.mjs). An icon is a list of shapes in back-to-front order; this file
 * turns shapes into SVG, `set.ts` holds the pictures.
 *
 * Colours carry meaning: cyan = the geometry a command makes or works on, steel = what is already there,
 * amber = the action (arrows, tools, picks), red = taken away, green = held or done, violet = loads and surfaces.
 * Every shape has a dark edge and light faces, so one picture reads on the light and on the dark theme.
 *
 * Model space: x runs right and down, y left and down, z up. Screen space: a 24 × 24 box, y down.
 */

export interface Tone { top: string; left: string; right: string; line: string }
export const TONES = {
  C: { top: "#9beaf6", left: "#38bdd3", right: "#1a8aa3", line: "#0b3b4d" },
  S: { top: "#e3ebf3", left: "#a9b9c9", right: "#74879c", line: "#2a3848" },
  A: { top: "#ffdc94", left: "#f5a838", right: "#c97a14", line: "#5a3305" },
  R: { top: "#ffb3a8", left: "#f0604d", right: "#b93425", line: "#571208" },
  G: { top: "#b4efb0", left: "#4fc067", right: "#258a45", line: "#0d3f1e" },
  V: { top: "#ddccff", left: "#a27df0", right: "#7049c4", line: "#2e1862" },
  D: { top: "#5b7088", left: "#3a4d63", right: "#25364a", line: "#131f2d" },
  W: { top: "#ffffff", left: "#eaf1f7", right: "#b4c6d7", line: "#33475c" },
  // the text colour, for marks whose colour says a state (a relation in conflict is red)
  X: { top: "currentColor", left: "currentColor", right: "currentColor", line: "currentColor" },
} satisfies Record<string, Tone>;
export type ToneKey = keyof typeof TONES;

type P2 = [number, number];
export type P3 = [number, number, number];
type Axis = "x" | "y" | "z";
/** One drawn piece. `w` is a stroke width in icon units (24 = the whole icon), so lines keep their weight at any fit. */
interface Piece { pts: P2[]; fill?: string; op?: number; edge?: string; w?: number; open?: boolean; round?: boolean; dash?: string; fit?: boolean }
export type Shape = Piece[];
/** What an icon is made of: solids (fitted to the box) and marks laid over them in screen space. */
export interface Picture { solid: Shape[]; over: Shape[]; pad: [number, number, number, number] }

const EDGE = 0.85;
const COS = 0.866;
const iso = ([x, y, z]: P3): P2 => [(x - y) * COS, (x + y) * 0.5 - z];
const face = (pts: P3[], fill: string, line: string, op?: number): Piece => ({ pts: pts.map(iso), fill, edge: line, w: EDGE, op });

// ---------- solids ----------

export function box(t: ToneKey, x: number, y: number, z: number, dx: number, dy: number, dz: number): Shape {
  const c = TONES[t], X = x + dx, Y = y + dy, Z = z + dz;
  return [
    face([[x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]], c.left, c.line),
    face([[X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]], c.right, c.line),
    face([[x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]], c.top, c.line),
  ];
}
/** A box's twelve edges alone, the three hidden ones dashed: what goes away, or a shape still to come. */
export function cage(t: ToneKey, x: number, y: number, z: number, dx: number, dy: number, dz: number, hidden = true): Shape {
  const c = TONES[t], X = x + dx, Y = y + dy, Z = z + dz;
  const l = (pts: P3[], dash?: string): Piece[] => tube(t, pts, { w: 1.1, dash });
  return [
    ...(hidden ? [...l([[x, y, z], [X, y, z]], "1.6 1.4"), ...l([[x, y, z], [x, Y, z]], "1.6 1.4"), ...l([[x, y, z], [x, y, Z]], "1.6 1.4")] : []),
    { pts: ([[x, Y, z], [X, Y, z], [X, y, z], [X, y, Z], [x, y, Z], [x, Y, Z]] as P3[]).map(iso), fill: c.left, op: 0.16 },
    ...l([[x, Y, Z], [x, Y, z], [X, Y, z], [X, y, z], [X, y, Z], [x, y, Z], [x, Y, Z], [X, Y, Z], [X, y, Z]]),
    ...l([[X, Y, Z], [X, Y, z]]),
  ];
}

/** Which way a plane outline runs from the viewer's side: its shade and whether it can be seen. */
function shade(c: Tone, n: P3): string | null {
  // the viewer looks along (-1, -1, -1); light comes from above, a little from the left
  const d = n[0] + n[1] + n[2];
  if (d <= 1e-6) return null;
  const a = Math.abs(n[2]), x = Math.max(n[0], 0), y = Math.max(n[1], 0);
  if (a > 0.6 && n[2] > 0) return c.top;
  return y >= x ? c.left : c.right;
}
const put = (axis: Axis, u: number, v: number, h: number): P3 => (axis === "x" ? [h, u, v] : axis === "y" ? [u, h, v] : [u, v, h]);
const depth = (p: P3) => p[0] + p[1] + p[2];

/**
 * An outline pushed along an axis: (u, v) are (y, z) for x, (x, z) for y, (x, y) for z. Edges are drawn at corners,
 * not along rounded sides. Sides are drawn from the back, the cap facing the viewer last.
 */
export function prism(t: ToneKey, axis: Axis, h0: number, h1: number, outline: P2[]): Shape {
  const c = TONES[t], n = outline.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; area += a[0] * b[1] - a[1] * b[0]; }
  const s = area > 0 ? 1 : -1;
  const at = (i: number) => outline[(i + n) % n];
  const norm = (i: number): P2 => { const a = at(i), b = at(i + 1), len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(s * (b[1] - a[1])) / len, (-s * (b[0] - a[0])) / len]; };
  const fills = outline.map((_, i) => { const [u, v] = norm(i); return shade(c, put(axis, u, v, 0)); });
  // a line runs along the solid at a corner, or where a round side turns out of sight
  const crease = (i: number) => { const p = norm(i - 1), q = norm(i); return !!fills[(i + n - 1) % n] !== !!fills[i % n] || p[0] * q[0] + p[1] * q[1] < 0.9; };
  const sides: { d: number; s: Shape }[] = [];
  for (let i = 0; i < n; i++) {
    const fill = fills[i];
    if (!fill) continue;
    const a = at(i), b = at(i + 1);
    const q = [put(axis, a[0], a[1], h0), put(axis, b[0], b[1], h0), put(axis, b[0], b[1], h1), put(axis, a[0], a[1], h1)], e = q.map(iso);
    const line = (x: P2, y: P2): Piece => ({ pts: [x, y], open: true, edge: c.line, w: EDGE, round: true });
    sides.push({ d: q.reduce((k, p) => k + depth(p), 0), s: [{ pts: e, fill, edge: fill, w: 0.3 }, line(e[0], e[1]), ...(crease(i) ? [line(e[0], e[3])] : []), ...(crease(i + 1) ? [line(e[1], e[2])] : [])] });
  }
  sides.sort((a, b) => a.d - b.d);
  return [...sides.flatMap(q => q.s), face(outline.map(([u, v]) => put(axis, u, v, h1)), axis === "z" ? c.top : axis === "y" ? c.left : c.right, c.line)];
}
function hullOf(pts: P2[]): P2[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q: P2[]) => {
    const out: P2[] = [];
    for (const c of q) {
      while (out.length > 1) {
        const a = out[out.length - 2], b = out[out.length - 1];
        if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-9) break;
        out.pop();
      }
      out.push(c);
    }
    out.pop();
    return out;
  };
  return [...half(p), ...half(p.reverse())];
}
const STEPS = 24;
/** Points of a circle or an arc (degrees) in a plane outline. */
export const arc = (u: number, v: number, r: number, a0 = 0, a1 = 360, r2 = r): P2[] => {
  const full = Math.abs(a1 - a0) >= 360, n = Math.max(3, Math.round((Math.abs(a1 - a0) / 360) * STEPS)), out: P2[] = [];
  for (let i = 0; i < n + (full ? 0 : 1); i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; out.push([u + r * Math.cos(a), v + r2 * Math.sin(a)]); }
  return out;
};
/** A round bar along an axis, shaded in stripes from light to dark. */
export function cyl(t: ToneKey, axis: Axis, u: number, v: number, r: number, h0: number, h1: number, r1 = r): Shape {
  const c = TONES[t];
  const lo = arc(u, v, r).map(([a, b]) => iso(put(axis, a, b, h0))), hi = arc(u, v, r1).map(([a, b]) => iso(put(axis, a, b, h1)));
  // the stripes run across the bar's outline as seen on screen
  const dir = iso(put(axis, 0, 0, 1)), len = Math.hypot(dir[0], dir[1]), s: P2 = [-dir[1] / len, dir[0] / len];
  const side = axis === "z" ? 1 : axis === "x" ? -1 : -1;
  const at = (p: P2) => side * (p[0] * s[0] + p[1] * s[1]);
  const ends = (ring: P2[]) => { let a = ring[0], b = ring[0]; for (const p of ring) { if (at(p) < at(a)) a = p; if (at(p) > at(b)) b = p; } return [a, b] as const; };
  const [l0, m0] = ends(lo), [l1, m1] = ends(hi), mix = (a: P2, b: P2, k: number): P2 => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const hull = hullOf([...lo, ...hi]);
  const out: Shape = [{ pts: hull, fill: c.left }];
  // the stripes run past both ends and are cut to the outline
  const past = (p: P2, k: number): P2 => [p[0] + dir[0] * k, p[1] + dir[1] * k], far = 4 * r;
  const band = (a: number, b: number, fill: string) => out.push({ pts: clip([past(mix(l0, m0, a), -far), past(mix(l0, m0, b), -far), past(mix(l1, m1, b), far), past(mix(l1, m1, a), far)], hull), fill });
  band(0.14, 0.34, c.top);
  band(0.66, 1, c.right);
  out.push({ pts: hull, edge: c.line, w: EDGE });
  out.push({ pts: hi, fill: axis === "z" ? c.top : axis === "y" ? c.left : c.right, edge: c.line, w: EDGE });
  return out;
}
/** A hole's mouth on a flat face: dark, with the far wall catching light. */
export function hole(t: ToneKey, axis: Axis, u: number, v: number, r: number, h: number): Shape {
  const c = TONES[t], ring = arc(u, v, r);
  const d = r * 0.42, back: P3 = axis === "z" ? [0, 0, -d] : axis === "y" ? [0, -d, 0] : [-d, 0, 0];
  const m = ring.map(([a, b]) => iso(put(axis, a, b, h))), o = iso(back), inner = m.map(([a, b]): P2 => [a + o[0], b + o[1]]);
  return [
    { pts: m, fill: c.right },
    { pts: clip(inner, m), fill: c.line },
    { pts: m, edge: c.line, w: EDGE },
  ];
}
/** A convex shape cut to another convex shape (Sutherland-Hodgman). */
function clip(sub: P2[], by: P2[]): P2[] {
  let area = 0;
  for (let i = 0; i < by.length; i++) { const a = by[i], b = by[(i + 1) % by.length]; area += a[0] * b[1] - a[1] * b[0]; }
  const s = Math.sign(area) || 1;
  let out = sub;
  for (let i = 0; i < by.length; i++) {
    const a = by[i], b = by[(i + 1) % by.length], side = (p: P2) => s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const src = out;
    out = [];
    for (let j = 0; j < src.length; j++) {
      const p = src[j], q = src[(j + 1) % src.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if (sp >= 0 !== sq >= 0) { const k = sp / (sp - sq); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); }
    }
  }
  return out;
}
/** A ball: the only round-shaded body, three nested discs. */
export function ball(t: ToneKey, p: P3, r: number): Shape {
  const c = TONES[t], [x, y] = iso(p);
  return [{ pts: arc(x, y, r), fill: c.left, edge: c.line, w: EDGE }, { pts: clip(arc(x + r * 0.5, y + r * 0.55, r), arc(x, y, r)), fill: c.right, op: 0.75, fit: false }, { pts: arc(x - r * 0.3, y - r * 0.35, r * 0.36), fill: c.top }, { pts: arc(x, y, r), edge: c.line, w: EDGE }];
}
/** A flat face in space (a surface, a plane, a picked face); see-through with `op`. */
export const sheet = (t: ToneKey, pts: P3[], op = 1, side: "top" | "left" | "right" = "top"): Shape => [{ pts: pts.map(iso), fill: TONES[t][side], op, fit: true }, { pts: pts.map(iso), edge: TONES[t].line, w: EDGE }];

// ---------- lines, in model space (P3) or on the screen (P2) ----------

interface TubeOpts { w?: number; dash?: string; closed?: boolean; flat?: boolean }
const to2 = (p: P2 | P3): P2 => (p.length === 3 ? iso(p) : p);
/** A line drawn as a thin round bar: dark casing, colour, a light streak. */
export function tube(t: ToneKey, pts: (P2 | P3)[], o: TubeOpts = {}): Shape {
  const c = TONES[t], w = o.w ?? 1.7, q = pts.map(to2), closed = !!o.closed;
  if (t === "X") return [{ pts: q, open: !closed, edge: c.left, w, round: true, dash: o.dash }];
  const out: Shape = [{ pts: q, open: !closed, edge: c.line, w: w + 1.3, round: true, dash: o.dash }, { pts: q, open: !closed, edge: c.left, w, round: true, dash: o.dash }];
  if (!o.flat && w >= 1.3 && !o.dash) out.push({ pts: q, open: !closed, edge: c.top, w: w * 0.4, round: true });
  return out;
}
/** An arrow from a to b with a solid head; `both` = a head at either end. */
export function arrow(t: ToneKey, a: P2 | P3, b: P2 | P3, o: { w?: number; head?: number; both?: boolean } = {}): Shape {
  const c = TONES[t], w = o.w ?? 1.9, L = o.head ?? 4.2, spaceL = a.length === 3;
  const p = to2(a), q = to2(b), d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ux = (q[0] - p[0]) / d, uy = (q[1] - p[1]) / d;
  const head = (x: P2, s: number): Piece => ({ pts: [[0, 0], [-L, L * 0.62], [-L, -L * 0.62]].map(([m, n]) => [x[0], x[1], s * (m * ux - n * uy), s * (m * uy + n * ux)] as unknown as P2), fill: c.left, edge: c.line, w: EDGE, round: true });
  const lit = (x: P2, s: number): Piece => ({ pts: [[-0.9, 0], [-L + 0.5, -L * 0.42], [-L + 0.5, 0]].map(([m, n]) => [x[0], x[1], s * (m * ux - n * uy), s * (m * uy + n * ux)] as unknown as P2), fill: c.top });
  // the shaft stops inside the head; in model space heads keep their size on the screen (offsets are applied after the fit)
  const cut = spaceL ? 0 : L * 0.7;
  const s: P2[] = [o.both ? [p[0] + ux * cut, p[1] + uy * cut] : p, [q[0] - ux * cut, q[1] - uy * cut]];
  return [...tube(t, s, { w }), head(q, 1), lit(q, 1), ...(o.both ? [head(p, -1), lit(p, -1)] : [])];
}
/** A round point on a line or a corner. */
export function dot(t: ToneKey, p: P2 | P3, r = 1.6): Shape {
  const c = TONES[t], [x, y] = to2(p);
  const ring = (k: number, dx = 0, dy = 0): P2[] => arc(0, 0, k).map(([a, b]) => [x, y, a + dx, b + dy] as unknown as P2);
  return t === "X" ? [{ pts: ring(r), fill: c.left }] : [{ pts: ring(r), fill: c.left, edge: c.line, w: EDGE }, { pts: ring(r * 0.42, -r * 0.25, -r * 0.3), fill: c.top }];
}

// ---------- plates: flat outlines with a thickness towards the lower right, for things seen face on ----------

const SLANT: P2 = [1.5, 1.5];
export function plate(t: ToneKey, outline: P2[], d = 1, tone?: "top" | "left"): Shape {
  const c = TONES[t], n = outline.length, dx = SLANT[0] * d, dy = SLANT[1] * d;
  let area = 0;
  for (let i = 0; i < n; i++) { const a = outline[i], b = outline[(i + 1) % n]; area += a[0] * b[1] - a[1] * b[0]; }
  const s = area > 0 ? 1 : -1, sides: Shape = [];
  for (let i = 0; i < n; i++) {
    const a = outline[i], b = outline[(i + 1) % n], nx = s * (b[1] - a[1]), ny = -s * (b[0] - a[0]);
    if (nx * dx + ny * dy <= 1e-9) continue;
    const fill = ny > nx ? c.right : c.left;
    sides.push({ pts: [a, b, [b[0] + dx, b[1] + dy], [a[0] + dx, a[1] + dy]], fill: tone === "left" ? c.right : fill, edge: c.line, w: EDGE });
  }
  return [...sides, { pts: outline, fill: tone === "left" ? c.left : c.top, edge: c.line, w: EDGE }];
}
export const rect = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
/** A flat patch or a cut-out on the screen. */
export const patch = (t: ToneKey, pts: P2[], side: "top" | "left" | "right" | "line" = "left", op = 1, edge = true): Shape => [{ pts, fill: TONES[t][side], op, ...(edge ? { edge: TONES[t].line, w: EDGE } : {}) }];
/** Thin plain lines on a plate (text lines, hatching). */
export const ink = (t: ToneKey, pts: (P2 | P3)[], w = 1, dash?: string, side: "line" | "left" | "right" | "top" = "line"): Shape => [{ pts: pts.map(to2), open: true, edge: TONES[t][side], w, round: true, dash }];

// ---------- to SVG ----------

export const pic = (solid: Shape[], over: Shape[] = [], pad: [number, number, number, number] = [0, 0, 0, 0]): Picture => ({ solid, over, pad });

const num = (v: number) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, "$1.");
/** The picture as SVG elements for a 24 × 24 box. */
export function draw(p: Picture): string {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of p.solid) for (const q of s) if (q.fit !== false) for (const v of q.pts) { x0 = Math.min(x0, v[0]); y0 = Math.min(y0, v[1]); x1 = Math.max(x1, v[0]); y1 = Math.max(y1, v[1]); }
  const [pl, pt, pr, pb] = p.pad, M = 1, W = 24 - 2 * M - pl - pr, H = 24 - 2 * M - pt - pb;
  const k = Math.min(W / (x1 - x0 || 1), H / (y1 - y0 || 1)), ox = M + pl + (W - (x1 - x0) * k) / 2 - x0 * k, oy = M + pt + (H - (y1 - y0) * k) / 2 - y0 * k;
  const out: string[] = [];
  const emit = (q: Piece, fit: boolean) => {
    // points may carry an offset in screen units (heads and dots keep their size at any fit)
    const at = (v: number[]): P2 => (fit ? [v[0] * k + ox + (v[2] ?? 0), v[1] * k + oy + (v[3] ?? 0)] : [v[0] + (v[2] ?? 0), v[1] + (v[3] ?? 0)]);
    const d = "M" + q.pts.map(v => at(v as unknown as number[]).map(num).join(" ")).join("L") + (q.open ? "" : "z");
    out.push(`<path d="${d}" fill="${q.fill ?? "none"}"${q.op != null && q.op < 1 ? ` fill-opacity="${q.op}"` : ""}${q.edge ? ` stroke="${q.edge}" stroke-width="${num(q.w ?? EDGE)}"${q.round ? ' stroke-linecap="round"' : ""}${q.dash ? ` stroke-dasharray="${q.dash}"` : ""}` : ""}/>`);
  };
  for (const s of p.solid) for (const q of s) emit(q, true);
  for (const s of p.over) for (const q of s) emit(q, false);
  return out.join("");
}
