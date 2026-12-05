// Vortex shedding behind a cylinder in a channel (Schäfer & Turek 2D-2, Re 100, FL4): Strouhal 0.295 to 0.305,
// largest Cd 3.22 to 3.24, largest Cl 0.99 to 1.01.
// node bench/run.mjs bench/flowshed.bench.ts   (SHED_PER root cells per diameter, SHED_LEVEL, SHED_DT s, SHED_T s, SHED_INNER)
import { solveFlow, wallForce } from "../src/flow/solve";
import { cylinderProblem } from "../src/flow/cases";

const per = +(process.env.SHED_PER ?? 10), level = +(process.env.SHED_LEVEL ?? 1), dt = +(process.env.SHED_DT ?? 0.005), T = +(process.env.SHED_T ?? 8);
const t0 = Date.now(), s = cylinderProblem(per, level, 1, 1.5);
// a steady start, then a nudge across the flow so shedding begins sooner
const st = solveFlow(s.pb, { iterations: 300, tol: 1e-5 });
for (let c = 0; c < s.pb.mesh.nc; c++) { const x = s.pb.mesh.cx[3 * c]; if (x > 0.25 && x < 0.6) st.v[c] += 0.1 * Math.sin((x - 0.25) * 20); }
const ts: number[] = [], cd: number[] = [], cl: number[] = [];
let its = 0;
solveFlow(s.pb, {
  start: st, alphaU: 0.9,
  transient: {
    dt, steps: Math.round(T / dt), inner: +(process.env.SHED_INNER ?? 20),
    onStep: (k, t, now, n) => {
      its += n;
      const F = wallForce(s.pb, now);
      ts.push(t); cd.push(F[0] / s.q); cl.push(F[1] / s.q);
      if (k % 200 === 0) console.log(`t ${t.toFixed(2)} Cd ${cd.at(-1)!.toFixed(3)} Cl ${cl.at(-1)!.toFixed(3)} inner ${n} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    },
  },
});
// the last half: Cl's upward zero crossings give the period
const half = ts.findIndex(t => t >= T / 2), ups: number[] = [];
for (let i = Math.max(1, half); i < ts.length; i++) if (cl[i - 1] < 0 && cl[i] >= 0) ups.push(ts[i - 1] + (ts[i] - ts[i - 1]) * -cl[i - 1] / (cl[i] - cl[i - 1]));
const per1 = ups.length > 1 ? (ups.at(-1)! - ups[0]) / (ups.length - 1) : NaN;
const tail = (a: number[]) => a.slice(half);
console.log(`cells ${s.pb.mesh.nc} steps ${ts.length} inner mean ${(its / ts.length).toFixed(1)} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`St ${(s.D / per1).toFixed(4)} (0.295-0.305)  Cd max ${Math.max(...tail(cd)).toFixed(3)} (3.22-3.24)  Cl max ${Math.max(...tail(cl)).toFixed(3)} (0.99-1.01)`);
