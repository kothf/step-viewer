// Cylinder in a channel (Schäfer & Turek 2D-1, Re 20): Cd 5.5795, Cl 0.0106, recirculation length 0.0845 m.
// node bench/run.mjs bench/flowcyl.bench.ts   (FLOWCYL_PER = root cells per diameter, FLOWCYL_LEVEL, FLOWCYL_BUFFER)
import { solveFlow, wallForce, sampler } from "../src/flow/solve";
import { cylinderProblem } from "../src/flow/cases";

const t0 = Date.now(), s = cylinderProblem(+(process.env.FLOWCYL_PER ?? 10), +(process.env.FLOWCYL_LEVEL ?? 0), +(process.env.FLOWCYL_BUFFER ?? 1));
const r = solveFlow(s.pb, { iterations: 5000, tol: 1e-6 }), F = wallForce(s.pb, r), u = sampler(s.pb.mesh, r.u);
let x = 0.2515;
while (x < 0.6 && u(x, 0.2, 0) < 0) x += 0.0005;
console.log(`cells ${s.pb.mesh.nc} iterations ${r.iterations} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`Cd ${(F[0] / s.q).toFixed(4)} Cl ${(F[1] / s.q).toFixed(4)} recirculation ${(x - 0.25).toFixed(4)} m`);
