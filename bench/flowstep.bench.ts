// Backward-facing step of Armaly et al. (1983), laminar: reattachment length against the Reynolds number.
// node bench/run.mjs bench/flowstep.bench.ts   (FLOWSTEP_RE, FLOWSTEP_NY, FLOWSTEP_L = length in step heights, FLOWSTEP_LEAD = inlet channel)
import { solveFlow, type FlowGrid } from "../src/flow/fv";
import { stepProblem, reattachment } from "../src/flow/cases";

const Re = +(process.env.FLOWSTEP_RE ?? 389), ny = +(process.env.FLOWSTEP_NY ?? 20), L = +(process.env.FLOWSTEP_L ?? 30);
const lead = +(process.env.FLOWSTEP_LEAD ?? 0);
const t0 = Date.now(), s = stepProblem(Re, ny, L, lead);
const r = solveFlow(s.pb, { iterations: 20000, tol: +(process.env.FLOWSTEP_TOL ?? 1e-6), onIteration: (it, res) => { if (it % 1000 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const g: FlowGrid = s.pb.grid;
console.log(`Re ${Re} cells ${g.n[0]} x ${g.n[1]} iterations ${r.iterations} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`reattachment x/S = ${((reattachment(g, r.u, s.x0) - s.x0) / s.S).toFixed(3)}`);
