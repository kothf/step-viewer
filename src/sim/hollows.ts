// Where a static study needs smaller cells: small hollows (hole walls, inside fillets, grooves) that carry a high stress.
// The stress beside a hollow of radius r falls off over a length of about r. A cell as large as the hollow has the hollow's
// centre near its own corner, and no polynomial of a practical degree follows the stress there: a hole of 10 mm in a strip,
// with cells of 6.7 mm, read its peak 15 to 30 % too high at every degree from 4 to 7.
import { triNormals } from "./static";

/** A piece of a hollow surface: a point on it, the direction out of the body there, and the hollow's radius, mm. */
export interface Hollow { p: number[]; n: number[]; r: number }

/** The hollow pieces of a closed triangle surface (outward wound) with a radius under `rmax`; sharp inside edges are not hollows. */
export function hollows(tris: ArrayLike<number>, rmax: number): Hollow[] {
  const nt = tris.length / 9, n = triNormals(tris), edges = new Map<string, number[]>(), best = new Map<number, number>();
  const id = (o: number) => `${Math.round(tris[o] * 1e5)},${Math.round(tris[o + 1] * 1e5)},${Math.round(tris[o + 2] * 1e5)}`;
  for (let t = 0; t < nt; t++) {
    const v = [id(9 * t), id(9 * t + 3), id(9 * t + 6)];
    for (let k = 0; k < 3; k++) { const a = v[k], b = v[(k + 1) % 3], key = a < b ? `${a}|${b}` : `${b}|${a}`, l = edges.get(key); if (l) l.push(3 * t + k); else edges.set(key, [3 * t + k]); }
  }
  for (const l of edges.values()) {
    if (l.length !== 2) continue;
    const s = l[0] % 3, t = (l[0] - s) / 3, u = Math.floor(l[1] / 3), k2 = l[1] % 3;
    const c = n[3 * t] * n[3 * u] + n[3 * t + 1] * n[3 * u + 1] + n[3 * t + 2] * n[3 * u + 2];
    const th = Math.acos(Math.max(-1, Math.min(1, c)));
    // flat across, or a real corner
    if (th < 0.01 || th > 0.45) continue;
    const at = (tt: number, k: number) => [tris[9 * tt + 3 * (k % 3)], tris[9 * tt + 3 * (k % 3) + 1], tris[9 * tt + 3 * (k % 3) + 2]];
    const A = at(t, s), B = at(t, s + 1), C = at(t, s + 2), D = at(u, k2 + 2), e = B.map((x, i) => x - A[i]), le = Math.hypot(e[0], e[1], e[2]);
    if (!(le > 0)) continue;
    // hollow: the neighbour's far corner stands out of this triangle's plane
    if ((D[0] - A[0]) * n[3 * t] + (D[1] - A[1]) * n[3 * t + 1] + (D[2] - A[2]) * n[3 * t + 2] <= 0) continue;
    const far = (P: number[]) => { const w = P.map((x, i) => x - A[i]); return Math.hypot(w[1] * e[2] - w[2] * e[1], w[2] * e[0] - w[0] * e[2], w[0] * e[1] - w[1] * e[0]) / le; };
    const r = (far(C) + far(D)) / 2 / th;
    if (r > rmax) continue;
    for (const q of [t, u]) best.set(q, Math.min(best.get(q) ?? Infinity, r));
  }
  return [...best].map(([t, r]) => ({ p: [0, 1, 2].map(i => (tris[9 * t + i] + tris[9 * t + 3 + i] + tris[9 * t + 6 + i]) / 3), n: [n[3 * t], n[3 * t + 1], n[3 * t + 2]], r }));
}

/** Cells aimed for at a hollow's wall, in its radii, and how fast they may grow with the distance from it. */
const WALL = 0.55, GROW = 0.6;
/** The most often a cell is halved, and about how many cells may be added. */
const LEVELS = 3, EXTRA = 700;

/** Thinned out: one hollow piece per small box, the tightest one. */
function thinned(list: Hollow[], step: number): Hollow[] {
  const at = new Map<string, Hollow>();
  for (const q of list) { const k = q.p.map(v => Math.floor(v / Math.max(step, 0.3 * q.r))).join(), o = at.get(k); if (!o || q.r < o.r) at.set(k, q); }
  return [...at.values()];
}

/**
 * How the grid's cells of size `h` over [lo, hi] are halved around the hollows given with their stress: all that carry a
 * good part of the highest one, fewer or in fewer steps when that would add too many cells. Null = none.
 */
export function splitAt(list: Hollow[], stress: ArrayLike<number>, lo: number[], hi: number[], h: number, near: (lo: number[], size: number) => boolean): { levels: number; at: (lo: number[], size: number) => boolean } | null {
  let top = 0;
  for (let i = 0; i < stress.length; i++) top = Math.max(top, stress[i]);
  if (!(top > 0)) return null;
  for (let levels = LEVELS; levels > 0; levels--) for (const share of [0.6, 0.75, 0.9]) {
    const hot = thinned(list.filter((_, i) => stress[i] >= share * top), h / 16);
    const at = (clo: number[], size: number) => hot.some(q => {
      let d = 0;
      for (let a = 0; a < 3; a++) { const v = Math.max(0, clo[a] - q.p[a], q.p[a] - clo[a] - size); d += v * v; }
      return size > 1.1 * (WALL * q.r + GROW * Math.sqrt(d));
    });
    // counted on the cubes the material reaches
    const n = [0, 1, 2].map(a => Math.max(1, Math.ceil((hi[a] - lo[a]) / h - 1e-4))), lo0 = [0, 1, 2].map(a => (lo[a] + hi[a]) / 2 - (n[a] * h) / 2);
    let more = 0, deep = 0;
    const walk = (c: number[], size: number, level: number) => {
      if (more > EXTRA) return;
      if (level < levels && at(c, size)) {
        const s = size / 2;
        for (let k = 0; k < 8; k++) walk([c[0] + (k & 1 ? s : 0), c[1] + (k & 2 ? s : 0), c[2] + (k & 4 ? s : 0)], s, level + 1);
        return;
      }
      if (level && near(c, size)) { more++; deep = Math.max(deep, level); }
    };
    for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) walk([lo0[0] + i * h, lo0[1] + j * h, lo0[2] + k * h], h, 0);
    if (!deep) return null;
    if (more <= EXTRA) return { levels: deep, at };
  }
  return null;
}
