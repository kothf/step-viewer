// Flow analysis (FL5, rotating regions): Taylor-Couette flow between two cylinders, the inner one turning, with and
// without a turning frame (MRF) over part of the gap; torque and speed profile against the exact answer.
//   node bench/run.mjs bench/flowmrf.bench.ts   (MRF_PER cells across the gap, MRF_ZONE radius (0 = none), MRF_FRAME
//   × Ω, MRF_OUTER × Ω, MRF_RE, MRF_LEVEL, ITER)
import { couetteProblem } from "../src/flow/cases";
import { solveFlow, sampler, wallLoads } from "../src/flow/solve";

const e = process.env;
const t = couetteProblem({ per: +(e.MRF_PER ?? 10), zone: +(e.MRF_ZONE ?? 0), frame: +(e.MRF_FRAME ?? 1), outer: +(e.MRF_OUTER ?? 0), Re: +(e.MRF_RE ?? 10), level: +(e.MRF_LEVEL ?? 0) });
const t0 = Date.now();
const r = solveFlow(t.pb, { iterations: +(e.ITER ?? 3000), tol: +(e.TOL ?? 1e-7), probe: e.PROBE !== "0",
  onIteration: (it, res) => { if (it % 200 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const m = t.pb.mesh, inner = (c: number) => Math.hypot(m.cx[3 * c], m.cx[3 * c + 1]) < t.mid;
const T = wallLoads(t.pb, r, [0, 0, 0], inner, e.PROBE !== "0").moment[2] / t.h;
const u = sampler(m, r.u), v = sampler(m, r.v);
let err = 0;
for (let i = 1; i < 10; i++) {
  const rr = 0.5 + 0.05 * i, x = rr * Math.cos(0.7), y = rr * Math.sin(0.7), ut = -u(x, y, t.h / 2) * Math.sin(0.7) + v(x, y, t.h / 2) * Math.cos(0.7);
  err = Math.max(err, Math.abs(ut - t.speed(rr)));
}
console.log(`${m.nc} cells, ${r.iterations} it (${r.converged ? "converged" : "not converged"}), ${(Date.now() - t0) / 1000} s: torque ${T.toFixed(5)} exact ${t.torque.toFixed(5)} (${((T / t.torque - 1) * 100).toFixed(2)} %), speed error ${(err / 0.5 * 100).toFixed(2)} % of the wall's`);
