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

// Through the app's run (`runFlow` with `rotors`): a sphere turning inside a spherical cavity at Re 1, torque
// against Stokes' exact T = −8πμΩ R1³R2³/(R2³ − R1³). Measured: −5.4 / −4.2 / −3.3 / −2.8 % at levels 2 to 5.
import { sphereTris, boxTris } from "../../src/flow/cases";
import { runFlow } from "../../src/flow/run";

function sphereInCavity(level: number, rpm: number) {
  const R1 = 10, R2 = 20, rho = 1000, mu = rho * 1e-4, B = R2 + 10;
  const rotor = sphereTris(2 * R1, 5), cav = sphereTris(2 * R2, 5), box = boxTris([-B, -B, -B], [B, B, B]);
  const tris = new Float64Array(box.length + cav.length + rotor.length);
  tris.set(box); tris.set(cav, box.length); tris.set(rotor, box.length + cav.length);
  const w = rpm * Math.PI / 30, exact = -8 * Math.PI * mu * w * 1e-6 * 8e-6 / (8e-6 - 1e-6);
  const r = runFlow({ tris, lo: [-B, -B, -B], hi: [B, B, B], lids: [], seeds: [[15, 0, 0]], openings: [], rho, mu, level,
    rotors: [{ tris: rotor, o: [0, 0, 0], d: [0, 0, 1], rpm }], iterations: 1500, tol: 1e-5 });
  return { r, rot: r.rotors![0], exact, w };
}

test("rotating body through runFlow: sphere in a cavity against Stokes, power, turning the other way", () => {
  for (const [level, tol] of [[2, 0.07], [4, 0.045]] as const) {
    const { r, rot, exact, w } = sphereInCavity(level, 30 / Math.PI);
    assert.ok(r.converged, `level ${level} converged`);
    assert.ok(Math.abs(rot.torque / exact - 1) < tol, `level ${level}: torque ${rot.torque} exact ${exact}`);
    assert.ok(Math.abs(rot.power + rot.torque * w) < 1e-12, "power = −torque × Ω");
    assert.ok(rot.cells > 0 && rot.walls > 0);
  }
  const a = sphereInCavity(2, 30 / Math.PI).rot.torque, b = sphereInCavity(2, -30 / Math.PI).rot.torque;
  assert.ok(Math.abs(a + b) < 1e-2 * Math.abs(a), `reversed: ${a} ${b}`);
});
