// Large deflection (FR-SOL-040, program R11-2, R11-6): a cantilever under a tip load against the elastica.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveStatic } from "../../src/sim/static";
import { elastica } from "./elastica";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const L = 400, S = 10, E = 210000, nu = 0.3;
const lo = [0, -S / 2, -S / 2], hi = [L, S / 2, S / 2];
const inBox = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && Math.abs(y) <= S / 2 + 1e-12 && Math.abs(z) <= S / 2 + 1e-12;
const EI = E * S ** 4 / 12;

function tip(P: number, nonlinear: boolean, p = 3) {
  const r = solveStatic({
    lo, hi, inside: inBox, h: 10, p, mat: { E, nu, rho: 7.85e-9 },
    fixed: [{ tris: rectFace(0, 0, lo, hi, false) }],
    loads: [{ tris: rectFace(0, L, lo, hi, true), force: [0, P, 0] }],
    ...(nonlinear ? { nonlinear: {} } : {}),
  });
  return { u: r.disp(L - 1e-6, 0, 0), r };
}

test("elastica reference: known tip deflections", () => {
  // Bisshopp & Drucker: v/L = 0.3017 at α = 1, 0.4935 at α = 2
  assert.ok(Math.abs(elastica(1).v - 0.3017) < 2e-3, `${elastica(1).v}`);
  assert.ok(Math.abs(elastica(2).v - 0.4935) < 2e-3, `${elastica(2).v}`);
});

test("R11-6: a small load gives the linear answer", () => {
  const P = 1;
  const a = tip(P, false).u, b = tip(P, true).u;
  console.log("small", a[1], b[1]);
  assert.ok(Math.abs(b[1] - a[1]) / Math.abs(a[1]) < 1e-3);
});

// α = 1 and 5 run in bench/nlbeam.bench.ts (ALPHA=…): 11 s and 40 s
test("R11-2: cantilever tip load against the elastica (PL²/EI = 2)", () => {
  for (const alpha of [2]) {
    const P = alpha * EI / (L * L);
    const t0 = Date.now();
    const { u, r } = tip(P, true);
    const ref = elastica(alpha);
    console.log(`α ${alpha}: v/L ${(u[1] / L).toFixed(4)} (elastica ${ref.v.toFixed(4)}), u/L ${(-u[0] / L).toFixed(4)} (${ref.u.toFixed(4)}), ${Date.now() - t0} ms`, JSON.stringify(r.nonlinear?.steps.length), r.nonlinear?.newton, r.nonlinear?.gmres);
    assert.ok(r.nonlinear?.reached === 1 || r.nonlinear?.reached === undefined);
    assert.ok(Math.abs(u[1] / L - ref.v) / ref.v < 0.02, `α ${alpha} v ${u[1] / L} vs ${ref.v}`);
    assert.ok(Math.abs(-u[0] / L - ref.u) / ref.u < 0.04, `α ${alpha} u ${-u[0] / L} vs ${ref.u}`);
    // the support holds what is applied (reaction = the force on the body from the support)
    const R = [0, 1, 2].map((c) => r.reactions.reduce((s, q) => s + q.force[c], 0));
    console.log("reaction", R);
    assert.ok(Math.abs(R[1] + P) / P < 0.02, `reaction ${R[1]} vs ${-P}`);
    assert.ok(Math.abs(R[0]) / P < 0.02, `reaction x ${R[0]}`);
  }
});
