// Four-bar synthesis timing and accuracy: node bench/run.mjs bench/linkage.bench.ts (SHAPES, ROUGH, FINE, SEEDS)
import { synthesize, type Pt } from "../src/linkage/synth";
const D = (p: Pt[]) => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
const step: Pt[] = [];
for (let i = 0; i < 8; i++) step.push([80 - 10 * i, 0]);
for (let i = 0; i < 8; i++) step.push([10 * i, 30 * Math.sin(Math.PI * i / 8)]);
const ell: Pt[] = [];
for (let i = 0; i < 16; i++) ell.push([50 * Math.cos(2 * Math.PI * i / 16), 25 * Math.sin(2 * Math.PI * i / 16)]);
const env = process.env;
for (const [name, t] of [["step", step], ["ellipse", ell]] as const) {
  for (const seed of (env.SEEDS ?? "1,2,3").split(",").map(Number)) {
    const t0 = performance.now();
    const r = synthesize(t, { closed: true, seed, shapes: +(env.SHAPES ?? 3000), rough: +(env.ROUGH ?? 48), fine: +(env.FINE ?? 10) });
    console.log(name, seed, (100 * r[0].pointDev / D(t)).toFixed(3), (100 * r[0].pathDev / D(t)).toFixed(3), (r[0].minMu * 180 / Math.PI).toFixed(1), (performance.now() - t0).toFixed(0) + " ms");
  }
}
