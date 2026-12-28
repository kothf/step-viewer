// Cosmetic threads that go along with what they are on: a tapped hole or a cosmetic thread copied by a pattern, a
// mirror or Copy body is threaded in every copy, and one moved by Move body moves too, as in other CAD apps. The
// kernel says how each feature copied (`FeatureCopies`); the view and the drawings both place their threads here.
import type { Feature, FeatureCopies, V3 } from "./types";

/** A thread with the features it belongs to. `at` = its feature's place in the tree. `fixed`: found on the finished
 * body (a Cosmetic thread's edge), so a later Move body has it in place already. */
export interface OwnedThread<T> { t: T; of: string[]; at: number; fixed?: boolean }
interface Placed { c: V3; ax: V3; r: number }

const point = (m: number[], p: V3): V3 => [0, 1, 2].map(i => m[4 * i] * p[0] + m[4 * i + 1] * p[1] + m[4 * i + 2] * p[2] + m[4 * i + 3]) as V3;
const turn = (m: number[], d: V3): V3 => [0, 1, 2].map(i => m[4 * i] * d[0] + m[4 * i + 1] * d[1] + m[4 * i + 2] * d[2]) as V3;
const offAxis = (p: V3, c: V3, d: V3) => {
  const w = [p[0] - c[0], p[1] - c[1], p[2] - c[2]], a = w[0] * d[0] + w[1] * d[1] + w[2] * d[2];
  return Math.hypot(w[0] - a * d[0], w[1] - a * d[1], w[2] - a * d[2]);
};

/** The features a Cosmetic thread goes with, by the faces beside its edge: the hole or cut when one is, else both. */
export function threadOwners(feats: Feature[], faces: string[]): string[] {
  const ids = [...new Set(faces.map(n => n.split(":")[0]))], of = (id: string) => feats.find(f => f.id === id);
  const cuts = ids.filter(id => { const f = of(id) as (Feature & { op?: string }) | undefined; return f?.type === "hole" || f?.op === "cut"; });
  return cuts.length ? cuts : ids;
}

/** Every thread of the part: the ones made by its features and their copies. `there` says whether a round wall is where a copy lands. */
export function carryThreads<T extends Placed>(feats: Feature[], own: OwnedThread<T>[], copies: Record<string, FeatureCopies> | undefined, there?: (t: T) => boolean): T[] {
  const all = own.map(o => ({ ...o }));
  if (copies) feats.forEach((f, at) => {
    const c = f.suppressed ? undefined : copies[f.id];
    if (!c) return;
    // A pattern copied by another one brings along what it copied itself.
    const of = new Set<string>(), add = (id: string) => { if (of.has(id)) return; of.add(id); if (!copies[id]?.move) for (const x of copies[id]?.of ?? []) add(x); };
    c.of.forEach(add);
    // Threads made later on a copied feature count for its copies (they are put on the seed after the pattern), not for a move or a whole body.
    const mine = all.filter(o => c.faces ? c.faces.some(r => r.hint && Math.abs(offAxis(r.hint, o.t.c, o.t.ax)) < o.t.r * 1.02 + 1e-6 && o.of.includes(r.name.split(":")[0]))
      : of.has("*") || c.move ? o.at < at && (of.has("*") || o.of.some(id => of.has(id))) : o.of.some(id => of.has(id)));
    if (c.move) { for (const o of mine) if (!o.fixed) o.t = { ...o.t, c: point(c.tf[0], o.t.c), ax: turn(c.tf[0], o.t.ax) }; return; }
    for (const m of c.tf) for (const o of mine) {
      const t: T = { ...o.t, c: point(m, o.t.c), ax: turn(m, o.t.ax) };
      const twin = all.some(q => Math.abs(q.t.r - t.r) < 1e-6 && Math.hypot(q.t.c[0] - t.c[0], q.t.c[1] - t.c[1], q.t.c[2] - t.c[2]) < 1e-5);
      if (!twin && (!there || there(t))) all.push({ t, of: [f.id], at, fixed: true });
    }
  });
  return all.map(o => o.t);
}

/** A test for `carryThreads`: is one of these round walls on the thread's axis with its radius? */
export function onWall<T extends Placed>(walls: { o: V3; d: V3; r: number }[]): (t: T) => boolean {
  return t => walls.some(w => Math.abs(w.r - t.r) < 1e-3 * t.r + 1e-4 && Math.abs(Math.abs(w.d[0] * t.ax[0] + w.d[1] * t.ax[1] + w.d[2] * t.ax[2]) - 1) < 1e-4 && offAxis(w.o, t.c, t.ax) < 1e-3 * t.r + 1e-4);
}
