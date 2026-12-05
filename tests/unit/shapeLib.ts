// Shared helpers of the sketch solver tests: small sketch builders and a measure of what a solve did to the shape.
import assert from "node:assert/strict";
import { solve } from "../../src/sketch/solver";
import type { SketchFeature, SkEnt, SkRel, SkDim, V2 } from "../../src/model/types";

export const sk = (ents: SkEnt[], rels: SkRel[] = [], dims: SkDim[] = []): SketchFeature => ({ id: "s", type: "sketch", name: "S", plane: { std: "XY" }, ents, rels, dims });
export const pt = (id: string, x: number, y: number): SkEnt => ({ id, t: "point", x, y });
export const ln = (id: string, a: string, b: string): SkEnt => ({ id, t: "line", a, b });
export const arc = (id: string, c: string, a: string, b: string): SkEnt => ({ id, t: "arc", c, a, b });
let n = 0;
export const rel = (t: SkRel["t"], ...e: string[]): SkRel => ({ id: `r${n++}`, t, e });
export const dim = (t: SkDim["t"], v: number, ...e: string[]): SkDim => ({ id: `d${n++}`, name: `D${n}`, t, e, val: { v } });

export const pts = (s: SketchFeature) => new Map(s.ents.flatMap(e => (e.t === "point" ? [[e.id, [e.x, e.y] as V2] as const] : [])));

/** Closed polygons of the sketch's lines, as point id loops (each point used by exactly two lines). */
export function loops(s: SketchFeature): string[][] {
  const lines = s.ents.filter(e => e.t === "line" && !e.cons) as Extract<SkEnt, { t: "line" }>[];
  const nb = new Map<string, string[]>();
  for (const l of lines) { nb.set(l.a, [...(nb.get(l.a) ?? []), l.b]); nb.set(l.b, [...(nb.get(l.b) ?? []), l.a]); }
  const seen = new Set<string>(), out: string[][] = [];
  for (const start of nb.keys()) {
    if (seen.has(start) || nb.get(start)!.length !== 2) continue;
    const loop = [start]; seen.add(start);
    let prev = start, cur = nb.get(start)![0];
    while (cur !== start && nb.get(cur)?.length === 2 && !seen.has(cur)) { loop.push(cur); seen.add(cur); const nx = nb.get(cur)!.find(q => q !== prev)!; prev = cur; cur = nx; }
    if (cur === start && loop.length > 2) out.push(loop);
  }
  return out;
}
export const area = (p: Map<string, V2>, loop: string[]) => loop.reduce((s, id, i) => { const a = p.get(id)!, b = p.get(loop[(i + 1) % loop.length])!; return s + a[0] * b[1] - a[1] * b[0]; }, 0) / 2;
export const sweep = (p: Map<string, V2>, e: Extract<SkEnt, { t: "arc" }>) => {
  const c = p.get(e.c)!, a = p.get(e.a)!, b = p.get(e.b)!;
  let s = Math.atan2((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0]), (a[0] - c[0]) * (b[0] - c[0]) + (a[1] - c[1]) * (b[1] - c[1]));
  if (s <= 0) s += 2 * Math.PI;
  return s;
};

/** What a solve did to the shape: flips, how far lines turned, and how far it is from a scaled copy. */
export function report(before: SketchFeature, after: SketchFeature) {
  const p0 = pts(before), p1 = pts(after);
  const flips: string[] = [];
  let turn = 0;
  for (const e of before.ents) if (e.t === "line") {
    const a0 = p0.get(e.a)!, b0 = p0.get(e.b)!, a1 = p1.get(e.a)!, b1 = p1.get(e.b)!;
    const u: V2 = [b0[0] - a0[0], b0[1] - a0[1]], v: V2 = [b1[0] - a1[0], b1[1] - a1[1]];
    const t = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
    if (t > 0.75 * Math.PI) flips.push(`line ${e.id} reversed`);
    turn = Math.max(turn, t);
  }
  for (const l of loops(before)) if (Math.sign(area(p0, l)) !== Math.sign(area(p1, l))) flips.push(`loop ${l.join("")} turned over`);
  for (const e of before.ents) if (e.t === "arc") {
    const s0 = sweep(p0, e), s1 = sweep(p1, e);
    if (Math.abs(s1 - s0) > Math.PI / 2) flips.push(`arc ${e.id} sweep ${(s0 * 180 / Math.PI).toFixed(0)}° → ${(s1 * 180 / Math.PI).toFixed(0)}°`);
  }
  // Least squares similarity (scale, turn, move) of the old points onto the new: what is left is distortion.
  const ids = [...p0.keys()].filter(id => p1.has(id));
  const c0 = ids.reduce((s, id) => [s[0] + p0.get(id)![0] / ids.length, s[1] + p0.get(id)![1] / ids.length] as V2, [0, 0] as V2);
  const c1 = ids.reduce((s, id) => [s[0] + p1.get(id)![0] / ids.length, s[1] + p1.get(id)![1] / ids.length] as V2, [0, 0] as V2);
  let sa = 0, sb = 0, ss = 0;
  for (const id of ids) {
    const x = p0.get(id)![0] - c0[0], y = p0.get(id)![1] - c0[1], X = p1.get(id)![0] - c1[0], Y = p1.get(id)![1] - c1[1];
    sa += x * X + y * Y; sb += x * Y - y * X; ss += x * x + y * y;
  }
  const a = sa / ss, b = sb / ss;
  let worst = 0, size1 = 0;
  for (const id of ids) {
    const x = p0.get(id)![0] - c0[0], y = p0.get(id)![1] - c0[1], X = p1.get(id)![0] - c1[0], Y = p1.get(id)![1] - c1[1];
    worst = Math.max(worst, Math.hypot(a * x - b * y - X, b * x + a * y - Y));
    size1 = Math.max(size1, Math.hypot(X, Y));
  }
  return { flips, turnDeg: turn * 180 / Math.PI, distortion: worst / size1, scale: Math.hypot(a, b) };
}

export function change(s: SketchFeature, f: (s: SketchFeature) => void) {
  const before = structuredClone(s);
  f(s);
  const r = solve(s);
  assert.equal(r.status, "ok", "solves");
  return report(before, s);
}

export const show = (name: string, r: ReturnType<typeof report>) => console.log(`${name}: flips ${r.flips.length ? r.flips.join(", ") : "none"}, lines turned ${r.turnDeg.toFixed(1)}°, distortion ${(r.distortion * 100).toFixed(2)} %, scale ${r.scale.toFixed(3)}`);

