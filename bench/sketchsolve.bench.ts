// Time of a sketch solve after a dimension change, by sketch size (shape keeping stage, FR-SLV-005).
// node bench/run.mjs bench/sketchsolve.bench.ts
import { solve } from "../src/sketch/solver";
import type { SketchFeature, SkEnt, SkRel, SkDim } from "../src/model/types";

for (const n of [10, 30, 60, 120, 200, 300, 440]) {
  const ents: SkEnt[] = [], rels: SkRel[] = [], dims: SkDim[] = [];
  for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; ents.push({ id: `p${i}`, t: "point", x: 50 * Math.cos(t) + Math.sin(7 * i), y: 50 * Math.sin(t) + Math.cos(5 * i) }); }
  for (let i = 0; i < n; i++) ents.push({ id: `l${i}`, t: "line", a: `p${i}`, b: `p${(i + 1) % n}` });
  for (let i = 0; i < n; i += 3) rels.push({ id: `h${i}`, t: "equal", e: [`l${i}`, `l${(i + 1) % n}`] });
  const L = Math.hypot((ents[1] as any).x - (ents[0] as any).x, (ents[1] as any).y - (ents[0] as any).y);
  dims.push({ id: "d", name: "D1", t: "distance", e: ["l0"], val: { v: L } });
  const s: SketchFeature = { id: "s", type: "sketch", name: "S", plane: { std: "XY" }, ents, rels, dims };
  solve(s);
  s.dims[0].val.v = L * 1.5;
  const len = (q: SketchFeature, i: number) => { const P = (id: string) => q.ents.find(e => e.id === id) as any; return Math.hypot(P(`p${(i + 1) % n}`).x - P(`p${i}`).x, P(`p${(i + 1) % n}`).y - P(`p${i}`).y); };
  const before = Array.from({ length: n }, (_, i) => len(s, i));
  const t0 = performance.now();
  const r = solve(s);
  console.log(`${n} points (${rels.length} relations): ${(performance.now() - t0).toFixed(0)} ms, ${r.status}, line length ratios ${Math.min(...before.map((b, i) => len(s, i) / b)).toFixed(3)}..${Math.max(...before.map((b, i) => len(s, i) / b)).toFixed(3)}`);
}
