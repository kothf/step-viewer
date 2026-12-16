// Target points from a sketch (docs/FRS-linkage.md FR-LS-011): evenly along one chain of curves, every point
// on the curve itself (each curve evaluated exactly at a parameter found from a dense length table).
import type { SketchFeature, V2 } from "../model/types";
import { sketchPath, type Seg } from "../sketch/profile";
import { ellParam, ellPt, ellSweep } from "../sketch/ellipse";
import type { Pt } from "./synth";

type Curve = (t: number) => V2;

const TABLE = 256;

function curvesOf(s: Seg): Curve[] {
  switch (s.kind) {
    case "line":
      return [(t) => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]];
    case "circle":
      return [(t) => [s.c[0] + s.r * Math.cos(2 * Math.PI * t), s.c[1] + s.r * Math.sin(2 * Math.PI * t)]];
    case "arc": {
      const a0 = Math.atan2(s.a[1] - s.c[1], s.a[0] - s.c[0]);
      let a1 = Math.atan2(s.b[1] - s.c[1], s.b[0] - s.c[0]);
      if (s.ccw) { while (a1 <= a0) a1 += 2 * Math.PI; } else { while (a1 >= a0) a1 -= 2 * Math.PI; }
      return [(t) => { const a = a0 + (a1 - a0) * t; return [s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]; }];
    }
    case "ellipse":
      return [(t) => ellPt(s.el, 2 * Math.PI * t)];
    case "earc": {
      const ta = ellParam(s.el, s.a), tb = ellParam(s.el, s.b);
      const sw = s.ccw ? ellSweep(ta, tb) : -ellSweep(tb, ta);
      return [(t) => ellPt(s.el, ta + sw * t)];
    }
    case "spline": {
      const out: Curve[] = [];
      for (let k = 0; k + 3 < s.bz.length; k += 3) {
        const [a, b, c, d] = [s.bz[k], s.bz[k + 1], s.bz[k + 2], s.bz[k + 3]];
        out.push((t) => {
          const u = 1 - t, w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
          return [w0 * a[0] + w1 * b[0] + w2 * c[0] + w3 * d[0], w0 * a[1] + w1 * b[1] + w2 * c[1] + w3 * d[1]];
        });
      }
      return out;
    }
  }
}

/** Why a sketch gives no path (English text, translated when shown), or null. */
export function sketchPathProblem(sk: SketchFeature): string | null {
  const p = sketchPath(sk);
  if (p.error) return p.error.message;
  if (!p.segs.length) return "The sketch has no curves.";
  return null;
}

/** `n` points evenly along the sketch's one chain; closed when the chain closes. Throws the chain's problem. */
export function sketchPoints(sk: SketchFeature, n: number): { pts: Pt[]; closed: boolean } {
  const p = sketchPath(sk);
  if (p.error) throw new Error(p.error.message);
  const curves = p.segs.flatMap(curvesOf);
  if (!curves.length) throw new Error("The sketch has no curves.");
  // Length table: per curve, the length up to each of TABLE + 1 even parameters.
  const lens: Float64Array[] = [];
  let total = 0;
  for (const c of curves) {
    const l = new Float64Array(TABLE + 1);
    let q = c(0);
    for (let i = 1; i <= TABLE; i++) {
      const r = c(i / TABLE);
      l[i] = l[i - 1] + Math.hypot(r[0] - q[0], r[1] - q[1]);
      q = r;
    }
    lens.push(l);
    total += l[TABLE];
  }
  const at = (s: number): Pt => {
    for (let k = 0; k < curves.length; k++) {
      const l = lens[k], L = l[TABLE];
      if (s <= L || k === curves.length - 1) {
        s = Math.max(0, Math.min(s, L));
        let i = 0;
        while (i < TABLE - 1 && l[i + 1] < s) i++;
        const span = l[i + 1] - l[i];
        const t = (i + (span > 0 ? (s - l[i]) / span : 0)) / TABLE;
        const v = curves[k](t);
        return [v[0], v[1]];
      }
      s -= L;
    }
    return [0, 0];
  };
  const out: Pt[] = [];
  const steps = p.closed ? n : n - 1;
  for (let i = 0; i < n; i++) out.push(at((total * i) / steps));
  return { pts: out, closed: p.closed };
}
