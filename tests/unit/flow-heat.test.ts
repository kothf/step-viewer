// Flow analysis (FL3): heat in the flow. docs/FRS-flow.md AT-FL3-1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { heatedCavityProblem } from "../../src/flow/cases";
import { solveFlow, type FlowProblem } from "../../src/flow/solve";
import { buildMesh } from "../../src/flow/mesh";

test("heated cavity at Ra 1e5: the Nusselt number is de Vahl Davis's 4.519 within 3 %", () => {
  const c = heatedCavityProblem(1e5, 48);
  const r = solveFlow(c.pb, { iterations: 3000, tol: 1e-5 });
  const [hot, cold] = c.nusselt(r.heat!.patch);
  console.log("heated cavity", { it: r.iterations, converged: r.converged, hot, cold, res: r.history.at(-1) });
  assert.ok(Math.abs(hot / 4.519 - 1) < 0.03, `warm wall Nu ${hot}`);
  assert.ok(Math.abs(cold / 4.519 - 1) < 0.03, `cool wall Nu ${cold}`);
  assert.ok(Math.abs(hot - cold) < 0.01 * hot, "what goes in comes out");
});

test("heated cavity at Ra 1e4 and 1e6: Nu 2.243 and 8.80 within 3 %", () => {
  for (const [Ra, n, ref] of [[1e4, 32, 2.243], [1e6, 64, 8.8]] as const) {
    const c = heatedCavityProblem(Ra, n);
    const r = solveFlow(c.pb, { iterations: 4000, tol: 1e-5 });
    const [hot, cold] = c.nusselt(r.heat!.patch);
    console.log("heated cavity", Ra, { it: r.iterations, converged: r.converged, hot, cold });
    assert.ok(Math.abs(hot / ref - 1) < 0.03 && Math.abs(cold / ref - 1) < 0.03, `Ra ${Ra}: Nu ${hot}, ${cold}`);
  }
});

test("a heated channel: what the walls give leaves with the flow, within 1 %", () => {
  // air at 1 m/s through a 10 mm gap 0.2 m long, 200 W/m² into the fluid from the floor, the ceiling held 10 K warmer
  const n = 16, H = 0.01, h = H / n, L = 0.2, rho = 1.2, cp = 1005, k = 0.026, q = 200;
  const mesh = buildMesh({ n: [Math.round(L / (4 * h)), n, 1], h: [4 * h, h, h], o: [0, 0, 0] });
  const pb: FlowProblem = { mesh, rho, mu: 1.8e-5, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, { kind: "wall" }, { kind: "wall" }, { kind: "empty" }, { kind: "empty" }],
    heat: { cp, k, t0: 20, bc: [undefined, undefined, { kind: "flux", q }, { kind: "temp", T: 30 }] } };
  const r = solveFlow(pb, { iterations: 2000, tol: 1e-6 });
  const p = r.heat!.patch, into = p[2] + p[3], out = -(p[0] + p[1]);
  console.log("heated channel", { it: r.iterations, converged: r.converged, patch: [...p], into, out });
  assert.ok(r.converged);
  assert.ok(Math.abs(p[2] - q * L * h) < 1e-9 * q, "the floor's heat is what was asked");
  assert.ok(p[3] > 0 && Math.abs(out / into - 1) < 0.01, `in ${into}, out ${out}`);
  let lo = Infinity, hi = -Infinity;
  for (const t of r.heat!.T) { lo = Math.min(lo, t); hi = Math.max(hi, t); }
  assert.ok(lo > 20 - 1e-3 && hi < 60, `temperatures ${lo} to ${hi}`);
});
