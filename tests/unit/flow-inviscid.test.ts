// D'Alembert: a closed body in an ideal fluid feels no force. (1) The exact potential-flow pressure on a cylinder and on
// a sphere, placed off the grid's lines, integrated over the walls inside cut cells: what is left is the error of the
// surface geometry and the force integration alone (a faceted surface read pressure drag on wings). (2) The steady
// Euler solve (no viscosity, slip side faces): what drag it still gives is the numerical dissipation of first-order
// convection, which must shrink as the grid is refined. bench/flowinviscid.bench.ts runs any size.
import test from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { solveFlow, wallLoads, sampler, type FlowProblem } from "../../src/flow/solve";

const E = { kind: "empty" as const };

function cylinder(per: number, level: number) {
  const h = 1 / per, W = 12, L = 20, nx = Math.round(L / h), ny = Math.round(W / h), cx = 8.037, cy = W / 2 + 0.013;
  const mesh = buildMesh({ n: [nx, ny, 1], h: [L / nx, W / ny, h], o: [0, 0, 0] },
    { fluid: (x, y) => (x - cx) ** 2 + (y - cy) ** 2 > 0.25, k: 16, wallLevel: level, buffer: 2 });
  const pb: FlowProblem = { mesh, rho: 1, mu: 0, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, E, E, E, E] };
  return { pb, cx, cy, q: 0.5 * h };
}

test("d'Alembert: the exact potential pressure on a cylinder and a sphere off the grid lines sums to next to no force", () => {
  for (const [per, level, tol] of [[8, 1, 0.06], [8, 2, 0.01]]) {
    const { pb, cx, cy, q } = cylinder(per, level), m = pb.mesh, p = new Float64Array(m.nc), z = new Float64Array(m.nc);
    for (let c = 0; c < m.nc; c++) {
      const x = m.cx[3 * c] - cx, y = m.cx[3 * c + 1] - cy, r2 = x * x + y * y;
      p[c] = 0.25 * (x * x - y * y) / (r2 * r2) - 0.5 * 0.0625 / (r2 * r2);
    }
    const F = wallLoads(pb, { u: z, v: z, w: z, p }).pressure;
    assert.ok(Math.abs(F[0] / q) < tol && Math.abs(F[1] / q) < tol, `cylinder ${per}/${level}: Cd ${F[0] / q} Cl ${F[1] / q}`);
  }
  const h = 0.25, W = 6, L = 8, n = W / h, c0 = [3.037, 3.013, 3.021];
  const mesh = buildMesh({ n: [L / h, n, n], h: [h, h, h], o: [0, 0, 0] },
    { fluid: (x, y, w) => (x - c0[0]) ** 2 + (y - c0[1]) ** 2 + (w - c0[2]) ** 2 > 0.25, k: 16, wallLevel: 1, buffer: 2 });
  const pb: FlowProblem = { mesh, rho: 1, mu: 0, bc: [{ kind: "inlet", u: [1, 0, 0] }, { kind: "outlet", p: 0 }, E, E, E, E] };
  const p = new Float64Array(mesh.nc), z = new Float64Array(mesh.nc);
  for (let c = 0; c < mesh.nc; c++) {
    const x = mesh.cx[3 * c] - c0[0], y = mesh.cx[3 * c + 1] - c0[1], w = mesh.cx[3 * c + 2] - c0[2], r = Math.hypot(x, y, w), ct = x / r;
    const ur = (1 - 0.125 / r ** 3) * ct, ut = 1 + 0.0625 / r ** 3;
    p[c] = 0.5 * (1 - ur * ur - ut * ut * (1 - ct * ct));
  }
  const F = wallLoads(pb, { u: z, v: z, w: z, p }).pressure, q = 0.5 * Math.PI * 0.25;
  // a sphere's drag coefficient at Re 100 is 1.09: what is left here is a few hundredths of it
  for (const k of [0, 1, 2]) assert.ok(Math.abs(F[k] / q) < 0.04, `sphere 4/1: force ${k} ${F[k] / q}`);
});

test("d'Alembert: the Euler solve's drag on a cylinder is numerical and shrinks with the grid; the front holds Cp 1", () => {
  const cd: number[] = [];
  for (const level of [1, 2]) {
    const per = 8, { pb, cx, cy, q } = cylinder(per, level);
    const r = solveFlow(pb, { iterations: 3000, tol: 1e-6, blend: 0, alphaU: 0.5, inertia: 0.05 });
    assert.ok(r.converged, `level ${level}: settles`);
    const F = wallLoads(pb, r), p = sampler(pb.mesh, r.p), hh = 1 / per / 2 ** level;
    cd.push(F.pressure[0] / q);
    assert.ok(Math.abs(F.friction[0]) < 1e-12, "no viscosity, no friction");
    const front = (p(cx - 0.5 - 0.6 * hh, cy, hh) - p(1, cy, hh)) / 0.5;
    assert.ok(Math.abs(front - 1) < 0.06, `level ${level}: Cp at the front ${front}`);
  }
  // first-order dissipation, 8 cells per diameter: 0.45 with one split at the wall, 0.34 with two (0.29 at 16 cells
  // and one split); a viscous cylinder at Re 40 reads 1.5. The second-order convection does not settle with no
  // viscosity at all (nothing damps it): the app always has some.
  assert.ok(cd[1] < 0.85 * cd[0] && cd[1] < 0.4, `drag ${cd}`);
});
