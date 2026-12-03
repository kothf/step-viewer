// Flow analysis (FL0, AT-FL0-2): turbulent backward-facing step of Jovic & Driver (1994) at Re 5,100 with the
// k-ω SST model. Reattachment: 6.0 ± 0.15 step heights measured, 6.28 in the DNS of Le, Moin & Kim (1997).
// FLOWSTEP_DS=1: Driver & Seegmiller (1985) at Re 36,000, reattachment 6.26 ± 0.1 measured.
//   node bench/run.mjs bench/flowstept.bench.ts   (FLOWSTEP_PER root cells per step height, FLOWSTEP_LEVEL, FLOWSTEP_LEAD)
import { turbulentStepProblem, reattachment } from "../src/flow/cases";
import { solveFlow, sampler } from "../src/flow/solve";

const ds = !!process.env.FLOWSTEP_DS;
const per = +(process.env.FLOWSTEP_PER ?? 4), level = +(process.env.FLOWSTEP_LEVEL ?? 1);
const { pb, x0, h } = turbulentStepProblem(per, level, 30, ds, process.env.FLOWSTEP_LEAD ? +process.env.FLOWSTEP_LEAD : undefined), t0 = Date.now();
const r = solveFlow(pb, { iterations: +(process.env.ITER ?? 3000), tol: 1e-6, alphaU: +(process.env.ALPHA ?? 0.8), limit: !process.env.NOLIMIT, blend: +(process.env.BLEND ?? 1),
  onIteration: (it, res) => { if (it % 100 === 0) console.log(it, res.u.toExponential(2), res.v.toExponential(2), res.mass.toExponential(2)); } });
const u = sampler(pb.mesh, r.u);
// Boundary layer thickness one step height ahead of the step: where the speed reaches 99 % of the stream's.
let d = 0;
const top = u(x0 - 1, 4, 0);
for (let y = 1 + h / 2; y < 4; y += h / 2) if (u(x0 - 1, y, 0) < 0.99 * top) d = y - 1;
let lo = Infinity, hi = 0;
for (let c = 0; c < pb.mesh.nc; c++) if (r.yPlus![c]) { lo = Math.min(lo, r.yPlus![c]); hi = Math.max(hi, r.yPlus![c]); }
console.log(`cells ${pb.mesh.nc} it ${r.iterations} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s  reattachment ${(reattachment(pb, r, x0 + 1, h) - x0).toFixed(2)} (${ds ? "6.26 measured" : "6.0 measured, 6.28 DNS"})  boundary layer ${d.toFixed(2)} (${ds ? 1.5 : 1.2})  y+ ${lo.toFixed(1)}..${hi.toFixed(1)}`);
// Friction ahead of the step (0.0047 measured) and the largest turbulent viscosity ratio.
{
  const m = pb.mesh;
  let s = "", top = 0;
  for (const xx of [x0 - 30, x0 - 20, x0 - 10, x0 - 1]) {
    for (let c = 0; c < m.nc; c++) if (m.wallA[c] && Math.abs(m.cx[3 * c] - xx) < 0.51 * m.cs[3 * c] && m.cx[3 * c + 1] < 1 + m.cs[3 * c + 1]) { s += ` ${xx - x0}: ${(2 * r.muW[c] * r.u[c] / m.wallD[c]).toFixed(5)} (y+ ${r.yPlus![c].toFixed(1)})`; break; }
  }
  for (let c = 0; c < m.nc; c++) top = Math.max(top, r.mut![c] / pb.mu);
  console.log(`Cf ahead of the step${s}  μt/μ up to ${top.toFixed(0)}`);
}
