// Inviscid flow past a cylinder (d'Alembert): no viscosity, slip side faces, uniform inflow.
// Potential flow gives zero drag, Cp 1 at the front and −3 on the sides (unbounded; blockage makes it lower). First-order
// convection (INV_BLEND=0 INV_A=0.5 INV_IN=0.05) settles: Cd 0.45 / 0.34 / 0.29 at 8 cells per D level 1 / 8 level 2 / 16 level 1.
// node bench/run.mjs bench/flowinviscid.bench.ts   (INV_PER root cells per diameter, INV_LEVEL, INV_MU, INV_BLEND, INV_W = width / D)
import { buildMesh } from "../src/flow/mesh";
import { solveFlow, wallLoads, sampler, type FlowProblem } from "../src/flow/solve";

const per = +(process.env.INV_PER ?? 8), level = +(process.env.INV_LEVEL ?? 1), mu = +(process.env.INV_MU ?? 0);
const D = 1, h = D / per, W = +(process.env.INV_W ?? 12), L = 20, nx = Math.round(L / h), ny = Math.round(W / h);
const cx = 8.037, cy = W / 2 + 0.013;
const mesh = buildMesh({ n: [nx, ny, 1], h: [L / nx, W / ny, h], o: [0, 0, 0] },
  { fluid: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 > 0.25, k: 16, wallLevel: level, buffer: 2 });
const E = { kind: "empty" as const };
const pb: FlowProblem = { mesh, rho: 1, mu, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, E, E, E, E] };
const t0 = Date.now();
const r = solveFlow(pb, { iterations: +(process.env.INV_IT ?? 3000), tol: 1e-6, ...(process.env.INV_BLEND ? { blend: +process.env.INV_BLEND } : {}), ...(process.env.INV_A ? { alphaU: +process.env.INV_A } : {}), ...(process.env.INV_IN ? { inertia: +process.env.INV_IN } : {}), onIteration: (i, res) => { if (i % 250 === 0) console.log(i, res.u.toExponential(2), res.mass.toExponential(2)); } });
const Ld = wallLoads(pb, r), q = 0.5 * D * h, p = sampler(mesh, r.p);
const p0 = p(1, cy, h / 2);
console.log(`cells ${mesh.nc} it ${r.iterations} conv ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log(`Cd ${(Ld.pressure[0] / q).toFixed(4)} (friction ${(Ld.friction[0] / q).toFixed(4)}) Cl ${(Ld.pressure[1] / q).toFixed(4)}`);
console.log(`Cp front ${((p(cx - 0.5 - 0.6 * h / 2 ** level, cy, h / 2) - p0) / 0.5).toFixed(3)} side ${((p(cx, cy + 0.5 + 0.6 * h / 2 ** level, h / 2) - p0) / 0.5).toFixed(3)} back ${((p(cx + 0.5 + 0.6 * h / 2 ** level, cy, h / 2) - p0) / 0.5).toFixed(3)}`);
