// Flow analysis FL5 (docs/FRS-flow.md FR-FBC-007): porous regions (Darcy-Forchheimer) against the exact drop of a plug flow.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh } from "../../src/flow/mesh";
import { solveFlow, sampler, type FlowBc } from "../../src/flow/solve";
import { lidAt } from "../../src/flow/lids";
import { runFlow } from "../../src/flow/run";

const EMPTY: FlowBc = { kind: "empty" };

/**
 * A box with symmetry sides, uniform inflow U and a porous slab x0..x1 across it: the flow stays a plug, so the
 * pressure drops by (a + b U) U (x1 − x0) across the slab and by nothing elsewhere.
 */
function plug(nx: number, x0: number, x1: number, a: number, b: number, U: number, refine = false) {
  const L = 1, h = L / nx, rho = 1.2, mu = 1.8e-5;
  const mesh = buildMesh({ n: [nx, 4, 4], h: [h, h, h], o: [0, 0, 0] }, refine ? { maxLevel: 1, refine: x => Math.abs(x - x0) < 0.06 } : {});
  const pa = new Float64Array(mesh.nc), pb = new Float64Array(mesh.nc);
  for (let c = 0; c < mesh.nc; c++) {
    // the share of the cell inside the slab
    const lo = mesh.cx[3 * c] - mesh.cs[3 * c] / 2, hi = lo + mesh.cs[3 * c];
    const share = Math.max(0, Math.min(hi, x1) - Math.max(lo, x0)) / (hi - lo);
    pa[c] = a * share; pb[c] = b * share;
  }
  const r = solveFlow({ mesh, rho, mu, bc: [{ kind: "inlet", u: [U, 0, 0] }, { kind: "outlet", p: 0 }, EMPTY, EMPTY, EMPTY, EMPTY], porous: { a: pa, b: pb } },
    { iterations: 2000, tol: 1e-8 });
  const p = sampler(mesh, r.p), y = 3 * h, z = 2 * h;
  const before = p(0.5 * x0, y, z), after = p(0.5 * (x1 + L), y, z);
  // the pressure falls only inside the slab
  const gradOut = Math.abs(p(0.25 * x0, y, z) - p(0.75 * x0, y, z)) / (0.5 * x0);
  return { converged: r.converged, dp: before - after, exact: (a + b * U) * U * (x1 - x0), gradOut, umax: Math.max(...r.u), umin: Math.min(...r.u) };
}

test("porous slab: drop of a plug flow within 1 % (Darcy, Forchheimer, both), slab edges on faces and inside cells", () => {
  for (const [a, b] of [[2000, 0], [0, 800], [500, 300]] as const) for (const [x0, x1] of [[0.4, 0.6], [0.37, 0.58]] as const) {
    const r = plug(40, x0, x1, a, b, 2);
    assert.ok(r.converged, `not converged a ${a} b ${b} slab ${x0}..${x1}`);
    assert.ok(Math.abs(r.dp / r.exact - 1) < 0.01, `a ${a} b ${b} slab ${x0}..${x1}: drop ${r.dp.toFixed(2)} vs ${r.exact.toFixed(2)}`);
    assert.ok(r.gradOut < 1e-3 * r.exact, `pressure falls outside the slab: ${r.gradOut}`);
    assert.ok(r.umax < 2 * 1.001 && r.umin > 2 * 0.999, `plug not kept: ${r.umin}..${r.umax}`);
  }
});

// A size step must not touch a partly porous cell: where the resistance is far above the dynamic pressure, the
// few pascals by which a coarse cell 70 % porous and the fine cells 40 % and 100 % porous beside it differ inside
// the cell drive a cross-flow of 40 % of the speed (the grid's picture of the slab, not the solver's fault). The
// grids of runFlow give a porous body's surface one level over a band; with the band ending inside the slab and in
// the plain fluid, the plug holds.
test("porous slab: the same with smaller cells over a band about one of its faces", () => {
  const r = plug(40, 0.37, 0.58, 500, 300, 2, true);
  assert.ok(r.converged, "not converged");
  assert.ok(Math.abs(r.dp / r.exact - 1) < 0.01, `drop ${r.dp.toFixed(2)} vs ${r.exact.toFixed(2)}`);
  assert.ok(r.umax < 2 * 1.01 && r.umin > 2 * 0.99, `plug not kept: ${r.umin}..${r.umax}`);
});

/** A tube along z: outer radius R, bore r, length L (mm); faces 0 = bore, 1 = outside, 2 = bottom ring, 3 = top ring. */
function tube(R: number, r: number, L: number, n = 48) {
  const t: number[] = [], f: number[] = [];
  const tri = (a: number[], b: number[], c: number[], face: number) => { t.push(...a, ...b, ...c); f.push(face); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
    const P = (q: number, c: number, s: number, z: number) => [q * c, q * s, z];
    tri(P(r, c0, s0, 0), P(r, c0, s0, L), P(r, c1, s1, L), 0); tri(P(r, c0, s0, 0), P(r, c1, s1, L), P(r, c1, s1, 0), 0);
    tri(P(R, c0, s0, 0), P(R, c1, s1, L), P(R, c0, s0, L), 1); tri(P(R, c0, s0, 0), P(R, c1, s1, 0), P(R, c1, s1, L), 1);
    tri(P(r, c0, s0, 0), P(r, c1, s1, 0), P(R, c1, s1, 0), 2); tri(P(r, c0, s0, 0), P(R, c1, s1, 0), P(R, c0, s0, 0), 2);
    tri(P(r, c0, s0, L), P(R, c1, s1, L), P(r, c1, s1, L), 3); tri(P(r, c0, s0, L), P(R, c0, s0, L), P(R, c1, s1, L), 3);
  }
  return { tris: Float64Array.from(t), face: Int32Array.from(f), lo: [-R, -R, 0], hi: [R, R, L] };
}
/** Closed cylinder along z, radius q, z0..z1 (outward normals). */
function cyl(q: number, z0: number, z1: number, n = 48) {
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n;
    const p = (a: number, z: number) => [q * Math.cos(a), q * Math.sin(a), z];
    t.push(...p(a0, z0), ...p(a1, z0), ...p(a1, z1), ...p(a0, z0), ...p(a1, z1), ...p(a0, z1));
    t.push(0, 0, z0, ...p(a1, z0), ...p(a0, z0));
    t.push(0, 0, z1, ...p(a0, z1), ...p(a1, z1));
  }
  return Float64Array.from(t);
}
/** Modified Bessel functions I0 and I1 by their series (x up to about 100). */
function bessel(x: number) {
  let i0 = 0, i1 = 0, t0 = 1, t1 = x / 2;
  for (let k = 0; k < 400; k++) {
    i0 += t0; i1 += t1;
    t0 *= (x / 2) ** 2 / ((k + 1) * (k + 1)); t1 *= (x / 2) ** 2 / ((k + 1) * (k + 2));
  }
  return [i0, i1];
}

// FR-FBC-007 at the grid levels the app uses: a porous plug filling a pipe's bore over 20 mm (its body reaches into
// the wall, as a plug the user draws would). The solver's porous cells keep the viscous terms, so the flow in the plug
// is Darcy-Brinkman's: in a pipe u(ρ) = G/a (1 − I0(λρ)/I0(λr)), λ = √(a/μ), and the drop for a mean speed U is
// a·U·L / (1 − 2 I1(λr) / (λr I0(λr))): 8 % above Darcy's alone here, from the wall shear in the plug.
test("porous plug in a pipe (study solve): drop of Darcy-Brinkman's within 3 % at levels 1 to 3, Forchheimer settles", () => {
  const R = 10, r = 6, L = 80, rho = 998, mu = 1e-3, Lp = 20e-3;
  const g = tube(R, r, L), size = Math.hypot(2 * R, 2 * R, L);
  const top = lidAt(g.tris, g.face, 3, [8, 0, L], size)!, bottom = lidAt(g.tris, g.face, 2, [8, 0, 0], size)!;
  const U = 50 * mu / (rho * 2 * r * 1e-3), Q = U * Math.PI * (r * 1e-3) ** 2;
  const plug = cyl(r + 1, 30, 50), a = 1.5 / (U * Lp), x = Math.sqrt(a / mu) * r * 1e-3, [i0, i1] = bessel(x);
  const brinkman = a * U * Lp / (1 - 2 * i1 / (x * i0));
  for (const level of [1, 2, 3]) {
    const base = { tris: g.tris, lo: g.lo, hi: g.hi, lids: [top, bottom], rho, mu, level, openings: [{ type: "flow" as const, value: Q }, { type: "pressure" as const, value: 0 }] };
    const r0 = runFlow(base), r1 = runFlow({ ...base, porous: [{ tris: plug, a, b: 0 }] });
    const got = r1.drop! - r0.drop!;
    console.log(`level ${level}: plug drop ${got.toFixed(4)} Pa, Darcy-Brinkman ${brinkman.toFixed(4)}, Darcy alone ${(a * U * Lp).toFixed(4)}, ${r1.iterations} iterations`);
    assert.ok(r1.converged, `level ${level} did not settle`);
    assert.ok(Math.abs(got / brinkman - 1) < 0.03, `level ${level}: ${got} against ${brinkman}`);
    if (level === 2) {
      // Forchheimer alone and both together: settled (a two-step cycle before the term was linearised by Newton)
      for (const [aa, bb] of [[0, 1.5 / (U * U * Lp)], [a / 2, 0.75 / (U * U * Lp)]]) {
        const rf = runFlow({ ...base, porous: [{ tris: plug, a: aa, b: bb }] });
        const want = (aa * U + bb * U * U) * Lp;
        assert.ok(rf.converged && rf.drop! - r0.drop! > want && rf.drop! - r0.drop! < 1.15 * want, `Forchheimer ${rf.drop! - r0.drop!} against ${want}`);
      }
    }
  }
});
