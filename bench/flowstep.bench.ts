// Backward-facing step of Armaly et al. (1983), laminar: reattachment length (7.94 step heights measured at Re 389).
// node bench/run.mjs bench/flowstep.bench.ts   (FLOWSTEP_RE, FLOWSTEP_NY, FLOWSTEP_LEVEL, FLOWSTEP_TOL)
import { solveFlow } from "../src/flow/solve";
import { stepProblem, reattachment } from "../src/flow/cases";

const Re = +(process.env.FLOWSTEP_RE ?? 389), ny = +(process.env.FLOWSTEP_NY ?? 33), level = +(process.env.FLOWSTEP_LEVEL ?? 0);
const t0 = Date.now(), s = stepProblem(Re, ny, 20, 5, level);
const r = solveFlow(s.pb, { iterations: 20000, tol: +(process.env.FLOWSTEP_TOL ?? 1e-6) });
console.log(`Re ${Re} cells ${s.pb.mesh.nc} iterations ${r.iterations} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`reattachment x/S = ${((reattachment(s.pb, r, s.x0, s.h) - s.x0) / s.S).toFixed(3)}`);
