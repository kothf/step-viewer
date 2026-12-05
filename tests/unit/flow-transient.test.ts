// Flow analysis FL4 (docs/FRS-flow.md AT-FL4-1, AT-FL4-3, AT-FL4-4): time stepping.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { solveFlow, wallForce, type FlowBc } from "../../src/flow/solve";
import { cylinderProblem } from "../../src/flow/cases";
import { runTunnel } from "../../src/flow/tunnel";

const WALL: FlowBc = { kind: "wall" }, EMPTY: FlowBc = { kind: "empty" };

test("a steady flow stepped in time stays where it is (AT-FL4-4)", () => {
  const s = cylinderProblem(8, 1, 1), st = solveFlow(s.pb, { iterations: 3000, tol: 1e-7 });
  assert.ok(st.converged);
  const F0 = wallForce(s.pb, st);
  let F1 = F0;
  solveFlow(s.pb, { start: st, transient: { dt: 0.05, steps: 10, onStep: (_k, _t, now) => { F1 = wallForce(s.pb, now); } } });
  // without TIME_FLUX 1.1 %, with it 0.4 % (the face smoothing mixes the two cells' shares)
  assert.ok(Math.abs(F1[0] / F0[0] - 1) < 0.01, `drag ${F1[0]} against ${F0[0]}`);
});

test("a flow started from rest keeps its mass balance at every step and settles to the steady answer", () => {
  const n = 40, mesh = buildMesh({ n: [n, 10, 1], h: [0.1, 0.1, 0.1], o: [0, 0, 0] }, {});
  const pb = { mesh, rho: 1, mu: 0.05, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] as FlowBc[] };
  const steady = solveFlow(pb, { iterations: 3000, tol: 1e-8 }), zero = () => new Float64Array(mesh.nc);
  let u: Float64Array = zero();
  solveFlow(pb, {
    start: { u: zero(), v: zero(), w: zero(), p: zero() },
    transient: {
      dt: 0.1, steps: 300, inner: 30,
      onStep: (_k, _t, now) => {
        let out = 0;
        for (let c = 0; c < mesh.nc; c++) if (Math.abs(mesh.cx[3 * c] - (n - 0.5) * 0.1) < 1e-9) out += now.u[c] * 0.1 * 0.1;
        assert.ok(Math.abs(out / 0.1 - 1) < 0.02, `outflow ${out / 0.1}`);
        u = now.u.slice();
      },
    },
  });
  let worst = 0;
  for (let c = 0; c < mesh.nc; c++) worst = Math.max(worst, Math.abs(u[c] - steady.u[c]));
  assert.ok(worst < 0.015, `furthest from steady ${worst}`);
});

test("a sinusoidal inlet gives a periodic flow with its period (AT-FL4-3)", () => {
  const mesh = buildMesh({ n: [30, 8, 1], h: [0.1, 0.1, 0.1], o: [0, 0, 0] }, {});
  const pb = { mesh, rho: 1, mu: 0.02, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] as FlowBc[] };
  const st = solveFlow(pb, { iterations: 2000, tol: 1e-7 }), P = 1, dt = 0.025, ts: number[] = [], dp: number[] = [];
  solveFlow(pb, {
    start: st,
    transient: {
      dt, steps: Math.round(4 * P / dt), inner: 30,
      scale: (k, t) => k === 0 ? 1 + 0.5 * Math.sin(2 * Math.PI * t / P) : 1,
      onStep: (_k, t, now) => { ts.push(t); dp.push(now.p[0] - now.p[mesh.nc - 1]); },
    },
  });
  // the pressure drop rises through its mean once a period
  const mean = dp.slice(dp.length / 2).reduce((a, b) => a + b, 0) / (dp.length / 2), ups: number[] = [];
  for (let i = Math.round(ts.length / 4); i < ts.length; i++) if (dp[i - 1] < mean && dp[i] >= mean) ups.push(ts[i - 1] + (ts[i] - ts[i - 1]) * (mean - dp[i - 1]) / (dp[i] - dp[i - 1]));
  assert.ok(ups.length >= 2, `${ups.length} crossings`);
  const period = (ups.at(-1)! - ups[0]) / (ups.length - 1);
  assert.ok(Math.abs(period / P - 1) < 0.02, `period ${period}`);
});

test("vortex shedding behind a cylinder at Re 100 (Schäfer & Turek 2D-2, AT-FL4-1): Strouhal within 3 %", () => {
  const s = cylinderProblem(10, 1, 1, 1.5), st = solveFlow(s.pb, { iterations: 300, tol: 1e-5 });
  for (let c = 0; c < s.pb.mesh.nc; c++) { const x = s.pb.mesh.cx[3 * c]; if (x > 0.25 && x < 0.6) st.v[c] += 0.1 * Math.sin((x - 0.25) * 20); }
  const dt = 0.005, T = 6, ts: number[] = [], cl: number[] = [], cd: number[] = [];
  solveFlow(s.pb, {
    start: st,
    transient: { dt, steps: Math.round(T / dt), inner: 20, onStep: (_k, t, now) => { const F = wallForce(s.pb, now); ts.push(t); cd.push(F[0] / s.q); cl.push(F[1] / s.q); } },
  });
  const ups: number[] = [];
  for (let i = Math.round(ts.length / 2); i < ts.length; i++) if (cl[i - 1] < 0 && cl[i] >= 0) ups.push(ts[i - 1] + (ts[i] - ts[i - 1]) * -cl[i - 1] / (cl[i] - cl[i - 1]));
  const St = s.D / ((ups.at(-1)! - ups[0]) / (ups.length - 1));
  assert.ok(Math.abs(St / 0.3 - 1) < 0.03, `St ${St}`);
  const cdMax = Math.max(...cd.slice(ts.length / 2)), clMax = Math.max(...cl.slice(ts.length / 2));
  assert.ok(Math.abs(cdMax / 3.23 - 1) < 0.05, `Cd max ${cdMax}`);
  assert.ok(Math.abs(clMax - 1) < 0.15, `Cl max ${clMax}`);
});

test("wind tunnel in time: the wake of a cylinder at Re 100 swings with a Strouhal number near 0.16 (AT-FL4-2)", () => {
  // a circular cylinder of 100 mm along Y, as a section (one layer of cells along the span)
  const d = 100, n = 96, r = d / 2, out: number[] = [], P = (i: number) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)];
  for (let i = 0; i < n; i++) {
    const [x0, z0] = P(i), [x1, z1] = P(i + 1);
    out.push(x0, -2 * d, z0, x1, -2 * d, z1, x1, 2 * d, z1, x0, -2 * d, z0, x1, 2 * d, z1, x0, 2 * d, z0);
    out.push(0, -2 * d, 0, x1, -2 * d, z1, x0, -2 * d, z0, 0, 2 * d, 0, x0, 2 * d, z0, x1, 2 * d, z1);
  }
  const unit = d * 1e-3, mu = 1 * 1 * unit / 100;
  const res = runTunnel({
    tris: Float64Array.from(out), lo: [-r, -2 * d, -r], hi: [r, 2 * d, r], wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", span: 1,
    size: { ahead: 6, behind: 12, side: 6, above: 6 }, speed: 1, rho: 1, mu, level: 7, length: unit, grid: { cells: 24 }, transient: { end: 50 * unit },
  }, () => {});
  const tm = res.time!;
  assert.ok(tm.st !== null, "the lift swings");
  // Williamson: St 0.164; this grid gives about 0.15 (the coarse wake damps it a little)
  assert.ok(tm.st! > 0.13 && tm.st! < 0.18, `St ${tm.st}`);
  assert.ok(res.cd > 1.2 && res.cd < 1.5, `Cd ${res.cd}`);
  assert.ok(tm.clMax - tm.clMin > 0.4, `Cl swing ${tm.clMin}..${tm.clMax}`);
  assert.ok(tm.frames.length > 10 && tm.frames[tm.frames.length - 1] <= tm.end + 1e-9);
});
