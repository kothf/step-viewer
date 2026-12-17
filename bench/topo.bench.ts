// Our optimiser against bench/topo_ref.py (docs/FRS-topology.md R1–R3).
// node bench/run.mjs bench/topo.bench.ts <case> [ref.json]   TOL = CG tolerance
import { readFileSync } from "node:fs";
import { referenceCase, type CaseName } from "../src/topo/cases";
import { optimise } from "../src/topo/simp";

const [name, refFile] = process.argv.slice(2) as [CaseName, string?];
const { p, target } = referenceCase(name);
const t0 = performance.now();
let last = t0;
const r = optimise(p, { target, tol: Number(process.env.TOL ?? 1e-4), maxIt: Number(process.env.MAXIT ?? 200), solver: { smooth: Number(process.env.SMOOTH ?? 1), omega: Number(process.env.OMEGA ?? 0.5), coarseMax: Number(process.env.COARSE ?? 900) } }, st => {
  const now = performance.now();
  if (st.it <= 3 || st.it % 20 === 0) console.log(`it ${st.it} c ${st.c.toFixed(6)} vol ${st.vol.toFixed(4)} ch ${st.change.toFixed(4)} cg ${st.cg} ${(now - last).toFixed(0)} ms`);
  last = now;
});
const s = (performance.now() - t0) / 1000;
console.log(`${name}: ${r.steps.length} its, c ${r.c.toFixed(6)} (first ${r.steps[0].c.toFixed(6)}, full ${r.cFull.toFixed(6)}), vol ${r.vol.toFixed(4)}, ${s.toFixed(1)} s`);
if (name === "bar") {
  const nx = p.nx, node = (j: number, k: number) => nx + (nx + 1) * (j + (p.ny + 1) * k);
  let tip = 0;
  for (let k = 0; k <= p.nz; k++) for (let j = 0; j <= p.ny; j++) tip += r.u[3 * node(j, k) + 1];
  console.log(`tip ${(tip / ((p.ny + 1) * (p.nz + 1))).toFixed(6)}`);
}
if (refFile) {
  const ref = JSON.parse(readFileSync(refFile, "utf8"));
  let diff = 0;
  for (let e = 0; e < r.x.length; e++) diff += Math.abs(r.x[e] - ref.x[e]);
  console.log(`ref: ${ref.iterations} its, c ${ref.c.toFixed(6)} first ${ref.c0.toFixed(6)} vol ${ref.vol.toFixed(4)}`);
  console.log(`first c rel ${((r.steps[0].c - ref.c0) / ref.c0).toExponential(2)}, final c ${(100 * (r.c - ref.c) / ref.c).toFixed(2)} %, vol ${(r.vol - ref.vol).toExponential(2)}, its ${r.steps.length}/${ref.iterations}, mean |dx| ${(diff / r.x.length).toFixed(4)}`);
}
