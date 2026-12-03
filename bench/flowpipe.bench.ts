// Flow analysis (FL0): developed turbulent flow in a round pipe cut out of the grid (a quarter of it).
// Darcy friction factor against Prandtl's law for smooth pipes, 1/√f = 2 lg(Re √f) − 0.8.
//   node bench/run.mjs bench/flowpipe.bench.ts   (FLOWPIPE_NR, FLOWPIPE_LEVEL, FLOWPIPE_RE)
import { pipeProblem } from "../src/flow/cases";
import { solveFlow, sampler } from "../src/flow/solve";

const nr = +(process.env.FLOWPIPE_NR ?? 8), level = +(process.env.FLOWPIPE_LEVEL ?? 0), Re = +(process.env.FLOWPIPE_RE ?? 1e5);
const { pb, L } = pipeProblem(Re, nr, level), t0 = Date.now();
const r = solveFlow(pb, { iterations: 3000, tol: 1e-6, alphaU: 0.8, onIteration: (it, res) => { if (it % 50 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const p = sampler(pb.mesh, r.p), x1 = 0.7 * L, x2 = 0.9 * L, h = 0.25 / nr;
let fl = 0.02;
for (let i = 0; i < 50; i++) fl = (2 * Math.log10(Re * Math.sqrt(fl)) - 0.8) ** -2;
// The inlet's open area is the grid's quarter circle: the mean speed follows from the flux.
let q = 0, A = 0;
for (let i = 0; i < pb.mesh.nb; i++) if (pb.mesh.bpatch[i] === 0) { q -= r.bflux[i]; A += pb.mesh.bA[i]; }
const U = q / A, f = (p(x1, h, h) - p(x2, h, h)) / (x2 - x1) / (0.5 * U * U);
let lo = Infinity, hi = 0;
for (let c = 0; c < pb.mesh.nc; c++) if (r.yPlus![c] && pb.mesh.cx[3 * c] > x1) { lo = Math.min(lo, r.yPlus![c]); hi = Math.max(hi, r.yPlus![c]); }
console.log(`cells ${pb.mesh.nc} it ${r.iterations} ${((Date.now() - t0) / 1000).toFixed(1)} s  area ${(A / (Math.PI / 16)).toFixed(4)}  f ${f.toFixed(5)} Prandtl ${fl.toFixed(5)} (${((f / fl - 1) * 100).toFixed(1)} %)  y+ ${lo.toFixed(1)}..${hi.toFixed(1)}`);
