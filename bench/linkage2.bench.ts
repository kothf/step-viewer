// LS2 limits: node bench/run.mjs bench/linkage2.bench.ts (SEEDS, ONLY)
import { synthesize, pose, rockerPivot, type Pt, type Limits, type Linkage } from "../src/linkage/synth";
const D = (p: Pt[]) => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]); return Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)); };
const KNOWN: Linkage = { a0: [0, 0], th0: 0, a: 30, b: 90, c: 80, d: 100, p: 60, al: Math.PI / 6, sigma: 1 };
const known: Pt[] = [];
for (let i = 0; i < 12; i++) known.push(pose(KNOWN, (2 * Math.PI * i) / 12 + 0.3).P);
const step: Pt[] = [];
for (let i = 0; i < 8; i++) step.push([80 - 10 * i, 0]);
for (let i = 0; i < 8; i++) step.push([10 * i, 30 * Math.sin(Math.PI * i / 8)]);
const ell: Pt[] = [];
for (let i = 0; i < 16; i++) ell.push([50 * Math.cos(2 * Math.PI * i / 16), 25 * Math.sin(2 * Math.PI * i / 16)]);
const cases: [string, Pt[], Limits][] = [
  ["known-fixed", known, { a0: [0, 0], b0: [100, 0] }],
  ["step-a0", step, { a0: [40, -60] }],
  ["step-a0b", step, { a0: [40, -40] }],
  ["step-a0c", step, { a0: [0, -50] }],
  ["step-a0d", step, { a0: [60, -80] }],
  ["ell-region", ell, { region: [-60, -110, 60, -40] }],
  ["ell-max", ell, { maxLen: 0.8 * D(ell) }],
  ["miss", ell, { a0: [0, 200], maxLen: 0.5 * D(ell) }],
];
const env = process.env;
for (const [name, t, lim] of cases) {
  if (env.ONLY && !env.ONLY.split(",").includes(name)) continue;
  for (const seed of (env.SEEDS ?? "1,2,3").split(",").map(Number)) {
    const t0 = performance.now();
    const r = synthesize(t, { closed: true, seed, limits: lim })[0];
    const L = r.linkage, B0 = rockerPivot(L);
    console.log(name, seed, "dev", (100 * r.pointDev / D(t)).toFixed(3), "path", (100 * r.pathDev / D(t)).toFixed(3), "mu", (r.minMu * 180 / Math.PI).toFixed(1),
      "A0", L.a0.map(v => v.toFixed(3)).join(","), "B0", B0.map(v => v.toFixed(3)).join(","),
      "bars", [L.a, L.b, L.c, L.d].map(v => v.toFixed(1)).join(","), "misses", r.misses.join("|") || "-", (performance.now() - t0).toFixed(0) + " ms");
  }
}
