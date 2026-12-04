// Times the flow solver on a turbulent pipe cut out of the grid (docs/FRS-flow.md, AT-FL0-3):
//   node bench/run.mjs bench/flowspeed.bench.ts
// NR (16) cells per radius, LEN (80) pipe length in diameters, STRETCH (1) cells' length over width, IT (10)
// iterations, SIMTHREADS (1), FLOWTS=1 runs the TypeScript loops. Prints each iteration's time and residuals, and a
// sum of the result, so runs can be compared for speed and sameness.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { fileURLToPath } from "node:url";
import { pipeProblem } from "../src/flow/cases";
import { solveFlow } from "../src/flow/solve";
import { setFlowKernel, teamStats } from "../src/flow/team";
import { serve, setHelpers } from "../src/sim/threads";

if (!isMainThread) { parentPort!.on("message", (j: any) => serve(j)); await new Promise(() => {}); }
const threads = Number(process.env.SIMTHREADS ?? 1);
if (threads > 1) {
  const ws = Array.from({ length: threads - 1 }, () => new Worker(fileURLToPath(import.meta.url)));
  await Promise.all(ws.map(w => new Promise(r => w.once("online", r))));
  setHelpers(ws);
}
if (process.env.FLOWTS) setFlowKernel(false);
let t0 = Date.now();
const { pb } = pipeProblem(1e5, +(process.env.NR ?? 16), 0, +(process.env.LEN ?? 80), +(process.env.STRETCH ?? 1));
console.log("cells", pb.mesh.nc, "faces", pb.mesh.nf, "grid", (Date.now() - t0) / 1000, "s");
t0 = Date.now();
let last = t0;
const r = solveFlow(pb, { iterations: +(process.env.IT ?? 10), tol: 1e-9, alphaU: +(process.env.ALPHA ?? 0.8), onIteration: (it, res) => { const n = Date.now(); console.log(it, n - last, "ms", res.u.toExponential(3), res.mass.toExponential(3)); last = n; } });
let s = 0;
for (let c = 0; c < r.p.length; c++) s += r.p[c] + r.u[c];
console.log("total", (Date.now() - t0) / 1000, "s; sum", s, JSON.stringify(teamStats()));
setHelpers([]);
process.exit(0);
