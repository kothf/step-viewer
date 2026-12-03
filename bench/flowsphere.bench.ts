// Sphere in a uniform stream: drag coefficient (Schiller-Naumann: 1.092 at Re 100).
// node bench/run.mjs bench/flowsphere.bench.ts   (FLOWSPHERE_RE, FLOWSPHERE_PER = cells per diameter, FLOWSPHERE_SIDE)
import { solveFlow, wallForce } from "../src/flow/fv";
import { sphereProblem } from "../src/flow/cases";

const Re = +(process.env.FLOWSPHERE_RE ?? 100), per = +(process.env.FLOWSPHERE_PER ?? 10), side = +(process.env.FLOWSPHERE_SIDE ?? 4);
const t0 = Date.now(), s = sphereProblem(Re, per, side, 2 * side, side), n = s.pb.grid.n;
console.log(`cells ${n[0]} x ${n[1]} x ${n[2]} = ${n[0] * n[1] * n[2]}, cut in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const r = solveFlow(s.pb, { iterations: 3000, tol: +(process.env.FLOWSPHERE_TOL ?? 1e-5), onIteration: (it, res) => { if (it % 50 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const F = wallForce(s.pb, r);
console.log(`Re ${Re} iterations ${r.iterations} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s, Cd ${(F[0] / s.q).toFixed(4)} (Schiller-Naumann ${(24 / Re * (1 + 0.15 * Re ** 0.687)).toFixed(4)})`);
