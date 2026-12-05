// Rotating regions (FL5, MRF): Taylor-Couette flow between two cylinders, the inner one turning, solved with the
// turning walls alone and with a turning frame over part of the gap (the absolute-velocity formulation must give the
// same flow whatever the frame turns at), and solid-body rotation (both walls turning, no shear, no torque).
// bench/flowmrf.bench.ts runs any size.
import test from "node:test";
import assert from "node:assert/strict";
import { couetteProblem } from "../../src/flow/cases";
import { solveFlow, sampler, wallLoads } from "../../src/flow/solve";

function couette(o: Parameters<typeof couetteProblem>[0]) {
  const t = couetteProblem(o);
  const r = solveFlow(t.pb, { iterations: 2000, tol: 1e-7 });
  const m = t.pb.mesh, inner = (c: number) => Math.hypot(m.cx[3 * c], m.cx[3 * c + 1]) < t.mid;
  const torque = wallLoads(t.pb, r, [0, 0, 0], inner, true).moment[2] / t.h;
  const u = sampler(m, r.u), v = sampler(m, r.v), a = 0.7;
  let err = 0;
  for (let i = 1; i < 10; i++) {
    const rr = 0.5 + 0.05 * i, x = rr * Math.cos(a), y = rr * Math.sin(a);
    err = Math.max(err, Math.abs(-u(x, y, t.h / 2) * Math.sin(a) + v(x, y, t.h / 2) * Math.cos(a) - t.speed(rr)));
  }
  return { t, r, torque, err: err / 0.5 };
}

test("Taylor-Couette, inner cylinder turning: torque within 3 % and speeds within 2 % of the wall's at 10 cells across", () => {
  const plain = couette({ per: 10 });
  assert.ok(plain.r.converged);
  assert.ok(Math.abs(plain.torque / plain.t.torque - 1) < 0.03, `torque ${plain.torque} vs ${plain.t.torque}`);
  assert.ok(plain.err < 0.02, `speed error ${plain.err}`);
  // a turning frame over the inner half of the gap, at the wall's speed, twice it and backwards: the same flow
  for (const frame of [1, 2, -1]) {
    const z = couette({ per: 10, zone: 0.75, frame });
    console.log(`frame ${frame} Ω: torque ${z.torque.toFixed(5)} (exact ${z.t.torque.toFixed(5)}), speed error ${(z.err * 100).toFixed(2)} %`);
    assert.ok(z.r.converged, `frame ${frame}: not converged`);
    assert.ok(Math.abs(z.torque / z.t.torque - 1) < 0.035, `frame ${frame}: torque ${z.torque}`);
    assert.ok(Math.abs(z.torque / plain.torque - 1) < 0.01, `frame ${frame}: torque moved from the plain answer`);
    assert.ok(z.err < 0.02, `frame ${frame}: speed error ${z.err}`);
  }
});

test("solid-body rotation in a turning frame: speeds within 1 % of Ω r and next to no torque", () => {
  const s = couette({ per: 10, outer: 1, zone: 0.75, frame: 1 });
  assert.ok(s.r.converged);
  assert.ok(s.err < 0.01, `speed error ${s.err}`);
  assert.ok(Math.abs(s.torque) < 0.01 * Math.abs(couetteProblem({ per: 10 }).torque), `torque ${s.torque}`);
});
