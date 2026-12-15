// Large-deflection cantilever against the elastica (program R11-2): ALPHA (PL²/EI), P (degree), L, NL_LOG=1.
import { solveStatic } from "../src/sim/static";
import { elastica } from "../tests/unit/elastica";
const L = Number(process.env.L ?? 400), S = 10, E = 210000, nu = 0.3, p = Number(process.env.P ?? 3);
const lo = [0, -S / 2, -S / 2], hi = [L, S / 2, S / 2];
const inside = (x: number, y: number, z: number) => x >= -1e-12 && x <= L + 1e-12 && Math.abs(y) <= S / 2 + 1e-12 && Math.abs(z) <= S / 2 + 1e-12;
const face = (x: number, out: boolean) => { const A = [x, -5, -5], B = [x, 5, -5], C = [x, 5, 5], D = [x, -5, 5]; return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C]; };
const alpha = Number(process.env.ALPHA ?? 1), P = alpha * E * S ** 4 / 12 / (L * L);
for (const nl of [false, true]) {
  const t0 = Date.now();
  const r = solveStatic({ lo, hi, inside, h: 10, p, mat: { E, nu, rho: 7.85e-9 }, fixed: [{ tris: face(0, false) }], loads: [{ tris: face(L, true), force: [0, P, 0] }], ...(nl ? { nonlinear: {} } : {}) });
  const u = r.disp(L - 1e-6, 0, 0);
  console.log(nl ? "nonlinear" : "linear", `dofs ${r.dofs}`, `v/L ${(u[1] / L).toFixed(4)} u/L ${(-u[0] / L).toFixed(4)}`, `${Date.now() - t0} ms`, JSON.stringify(r.nonlinear && { ...r.nonlinear, steps: r.nonlinear.steps.length }));
}
const ref = elastica(alpha);
console.log("elastica", ref.v.toFixed(4), ref.u.toFixed(4));
