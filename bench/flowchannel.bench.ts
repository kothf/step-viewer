// Flow analysis (FL0): developed turbulent flow between two plates, half of it (the top face is the mid-plane).
// Friction against Dean's correlation Cf = 0.073 Re^-0.25 (Re on the mean speed and the whole height).
//   node bench/run.mjs bench/flowchannel.bench.ts   (FLOWCH_NY, FLOWCH_LEVEL, FLOWCH_RE, ITER, ALPHA)
import { channelProblem } from "../src/flow/cases";
import { solveFlow, sampler } from "../src/flow/solve";

const ny = +(process.env.FLOWCH_NY ?? 10), level = +(process.env.FLOWCH_LEVEL ?? 0), Re = +(process.env.FLOWCH_RE ?? 50000);
const { pb, L } = channelProblem(Re, ny, level);
const t0 = Date.now();
const r = solveFlow(pb, { iterations: +(process.env.ITER ?? 1500), tol: +(process.env.TOL ?? 1e-5), alphaU: +(process.env.ALPHA ?? 0.8),
  onIteration: (it, res) => { if (it % 50 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const p = sampler(pb.mesh, r.p), x1 = 0.7 * L, x2 = 0.9 * L;
const tw = (p(x1, 0.5, 0) - p(x2, 0.5, 0)) / (x2 - x1), cf = tw / 0.5, dean = 0.073 * Re ** -0.25;
let yp = 0, n = 0;
for (let c = 0; c < pb.mesh.nc; c++) if (r.yPlus![c] && pb.mesh.cx[3 * c] > x1) { yp += r.yPlus![c]; n++; }
const u = sampler(pb.mesh, r.u);
console.log(`cells ${pb.mesh.nc} it ${r.iterations} ${((Date.now() - t0) / 1000).toFixed(1)} s  Cf ${cf.toFixed(5)} Dean ${dean.toFixed(5)} (${((cf / dean - 1) * 100).toFixed(1)} %)  y+ ${(yp / n).toFixed(1)}  Uc/Ub ${u(x2, 1 - 0.5 / ny, 0).toFixed(3)}`);
