/**
 * Places dimension labels where they do not lie on the sketch's curves (a CAD app keeps a new dimension's text
 * off the geometry). Pure: sketch coordinates only; the label is an upright box of half sizes `half` round its
 * centre (the sketch is seen square on while it is edited).
 */
import type { SketchFeature, V2 } from "../model/types";
import { ORIGIN } from "./solver";
import { entBezier } from "./conic";

/** Polylines of the sketch's curves: lines, circles, arcs, ellipses (as their box circle) and splines. */
export function sketchPolys(sk: SketchFeature): V2[][] {
  const P = (id: string): V2 => {
    if (id === ORIGIN) return [0, 0];
    const e = sk.ents.find(x => x.id === id);
    return e?.t === "point" ? [e.x, e.y] : [0, 0];
  };
  const arc = (c: V2, r: number, a0: number, a1: number, n: number): V2[] => {
    const out: V2[] = [];
    for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; out.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); }
    return out;
  };
  const out: V2[][] = [];
  for (const e of sk.ents) {
    if (e.t === "line") out.push([P(e.a), P(e.b)]);
    else if (e.t === "circle") out.push(arc(P(e.c), e.r, 0, Math.PI * 2, 48));
    else if (e.t === "arc") {
      const c = P(e.c), a = P(e.a), b = P(e.b), r = Math.hypot(a[0] - c[0], a[1] - c[1]);
      const a0 = Math.atan2(a[1] - c[1], a[0] - c[0]);
      let a1 = Math.atan2(b[1] - c[1], b[0] - c[0]);
      while (a1 <= a0) a1 += Math.PI * 2;
      out.push(arc(c, r, a0, a1, 32));
    } else if (e.t === "ellipse") {
      const c = P(e.c), a = P(e.a);
      out.push(arc(c, Math.hypot(a[0] - c[0], a[1] - c[1]), 0, Math.PI * 2, 48));
    } else if (e.t === "spline") {
      try {
        const b = entBezier(e, P);
        const line: V2[] = [b[0]];
        for (let i = 0; i + 3 < b.length; i += 3) {
          for (let k = 1; k <= 8; k++) {
            const t = k / 8, u = 1 - t;
            line.push([
              u * u * u * b[i][0] + 3 * u * u * t * b[i + 1][0] + 3 * u * t * t * b[i + 2][0] + t * t * t * b[i + 3][0],
              u * u * u * b[i][1] + 3 * u * u * t * b[i + 1][1] + 3 * u * t * t * b[i + 2][1] + t * t * t * b[i + 3][1],
            ]);
          }
        }
        out.push(line);
      } catch { /* a spline that cannot be drawn has no place to keep clear */ }
    }
  }
  return out;
}

/** Does the segment p–q meet the upright box c ± h? (Liang–Barsky clip.) */
export function segMeetsBox(p: V2, q: V2, c: V2, h: V2): boolean {
  let t0 = 0, t1 = 1;
  const d: V2 = [q[0] - p[0], q[1] - p[1]];
  for (let k = 0; k < 2; k++) {
    const lo = c[k] - h[k] - p[k], hi = c[k] + h[k] - p[k];
    if (Math.abs(d[k]) < 1e-15) { if (lo > 0 || hi < 0) return false; continue; }
    let a = lo / d[k], b = hi / d[k];
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}

/** Does the label box at c (half sizes h) touch a curve or another label box? */
export function labelHits(polys: V2[][], boxes: { c: V2; h: V2 }[], c: V2, h: V2): boolean {
  for (const l of polys) for (let i = 0; i + 1 < l.length; i++) if (segMeetsBox(l[i], l[i + 1], c, h)) return true;
  return boxes.some(b => Math.abs(b.c[0] - c[0]) < b.h[0] + h[0] && Math.abs(b.c[1] - c[1]) < b.h[1] + h[1]);
}

/**
 * The first place along `dir` from `pos` (steps of `step`, up to `tries`) where the label is clear; `pos` when
 * none is. `dir` need not be a unit vector.
 */
export function clearSpot(polys: V2[][], boxes: { c: V2; h: V2 }[], pos: V2, dir: V2, h: V2, step: number, tries = 12): V2 {
  const L = Math.hypot(dir[0], dir[1]) || 1, u: V2 = [dir[0] / L, dir[1] / L];
  for (let k = 0; k <= tries; k++) {
    const c: V2 = [pos[0] + u[0] * step * k, pos[1] + u[1] * step * k];
    if (!labelHits(polys, boxes, c, h)) return c;
  }
  return pos;
}
