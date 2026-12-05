// Flow analysis: an inlet that changes in time (FL4, AT-FL4-3). Laminar flow between plates, half height 1 (wall at
// y = 0, symmetry at y = 1), uniform inlet speed U (1 + A sin ωt). Reference: Womersley's oscillating flow at a given
// flow rate: the centreline speed's oscillation is A·(1 − 1/cosh kh) / (1 − tanh(kh)/kh), k = √(iω/ν), its steady part 1.5.
// node bench/run.mjs bench/flowpulse.bench.ts   (PU_ALPHA Womersley number, PU_RE = U h / ν, PU_NY cells across, PU_L length, PU_STEPS steps per period, PU_PERIODS, PU_A amplitude)
import { buildMesh } from "../src/flow/mesh";
import { solveFlow, type FlowProblem } from "../src/flow/solve";
import { womersley } from "../src/flow/cases";

const env = (k: string, d: number) => Number(process.env[k] ?? d);
/** Mean and first harmonic (sin, cos) of samples over whole periods. */
export function harmonic(t: number[], v: number[], w: number) {
  let m = 0, a = 0, b = 0; const n = v.length;
  for (let i = 0; i < n; i++) { m += v[i]; a += v[i] * Math.sin(w * t[i]); b += v[i] * Math.cos(w * t[i]); }
  return { mean: m / n, sin: 2 * a / n, cos: 2 * b / n };
}

if (process.argv[1]?.includes("flowpulse")) {
  const alpha = env("PU_ALPHA", 4), re = env("PU_RE", 50), ny = env("PU_NY", 20), L = env("PU_L", 20), A = env("PU_A", 0.5);
  const per = env("PU_STEPS", 40), periods = env("PU_PERIODS", 4), nu = 1 / re, w = alpha * alpha * nu, T = 2 * Math.PI / w;
  const h = 1 / ny, nx = Math.round(L / (2 * h));
  const mesh = buildMesh({ n: [nx, ny, 1], h: [L / nx, h, h], o: [0, 0, 0] }, {});
  const pb: FlowProblem = { mesh, rho: 1, mu: nu, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, { kind: "wall" }, { kind: "empty" }, { kind: "empty" }, { kind: "empty" }] };
  // Probe: the column of cells nearest x = 0.75 L; flow rate through it and the speed of its top cell.
  const xs = 0.75 * L; let best = Infinity;
  for (let c = 0; c < mesh.nc; c++) best = Math.min(best, Math.abs(mesh.cx[3 * c] - xs));
  const col: number[] = []; for (let c = 0; c < mesh.nc; c++) if (Math.abs(Math.abs(mesh.cx[3 * c] - xs) - best) < 1e-9 && mesh.cx[3 * c] <= xs + 1e-9) col.push(c);
  col.sort((a, b) => mesh.cx[3 * a + 1] - mesh.cx[3 * b + 1]);
  const top = col[col.length - 1], ytop = mesh.cx[3 * top + 1];
  const ts: number[] = [], uc: number[] = [], qs: number[] = [];
  const t0 = Date.now();
  const steady = solveFlow(pb, { iterations: 600, tol: 1e-6 });
  const r = solveFlow(pb, {
    start: steady,
    transient: {
      dt: T / per, steps: per * periods, inner: 30,
      scale: (_p, t) => 1 + A * Math.sin(w * t),
      onStep: (s, t, now) => {
        if (s <= per * (periods - 1)) return;
        let q = 0; for (const c of col) q += now.u[c] * mesh.cs[3 * c + 1];
        ts.push(t); uc.push(now.u[top]); qs.push(q);
      },
    },
  });
  const hu = harmonic(ts, uc, w), hq = harmonic(ts, qs, w);
  const ref = womersley(alpha, 1 - ytop), sAmp = Math.hypot(hu.sin, hu.cos) / A, sPh = Math.atan2(hu.cos, hu.sin);
  const rAmp = Math.hypot(ref[0], ref[1]), rPh = Math.atan2(ref[1], ref[0]);
  // Period of the probe's flow rate: mean time between upward crossings of its mean.
  const up: number[] = []; for (let i = 1; i < qs.length; i++) if (qs[i - 1] < hq.mean && qs[i] >= hq.mean) up.push(ts[i - 1] + (ts[i] - ts[i - 1]) * (hq.mean - qs[i - 1]) / (qs[i] - qs[i - 1]));
  console.log(`cells ${mesh.nc} α ${alpha} Re ${re} T ${T.toFixed(3)} dt ${(T / per).toFixed(4)} converged ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  console.log(`flow rate: mean ${hq.mean.toFixed(4)} (1) amplitude ${(Math.hypot(hq.sin, hq.cos) / A).toFixed(4)} (1) phase ${(Math.atan2(hq.cos, hq.sin) * 180 / Math.PI).toFixed(2)}° (0) crossings ${up.length}`);
  console.log(`speed at y ${ytop.toFixed(3)}: mean ${hu.mean.toFixed(4)} (${(1.5 * (1 - (1 - ytop) ** 2)).toFixed(4)}) amplitude ${sAmp.toFixed(4)} (${rAmp.toFixed(4)}, ${((sAmp / rAmp - 1) * 100).toFixed(2)} %) phase ${(sPh * 180 / Math.PI).toFixed(2)}° (${(rPh * 180 / Math.PI).toFixed(2)}°)`);
}
