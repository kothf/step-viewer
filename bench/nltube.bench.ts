// Thick tube collapse under internal pressure (program R11-3): H, P, F (share of Hill's pressure), MS (largest step), NL_LOG=1.
import { solveStatic } from "../src/sim/static";
function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const E = 210000, nu = 0.3, sy = 250, H = Number(process.env.H ?? 5), P = Number(process.env.P ?? 3), MS = Number(process.env.MS ?? 0);
function tube(pr: number, plastic: { sy: number; et?: number }) {
  const a = 10, b = 20, Lz = 10, N = 48, q = Math.PI / 2;
  const arc = (r: number, inward: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const P0 = [r * Math.cos(t0), r * Math.sin(t0), 0], P1 = [r * Math.cos(t1), r * Math.sin(t1), 0];
      const Q0 = [P0[0], P0[1], Lz], Q1 = [P1[0], P1[1], Lz];
      t.push(...(inward ? [...P0, ...Q1, ...P1, ...P0, ...Q0, ...Q1] : [...P0, ...P1, ...Q1, ...P0, ...Q1, ...Q0]));
    }
    return t;
  };
  const ring = (z: number, up: boolean) => {
    const t: number[] = [];
    for (let i = 0; i < N; i++) {
      const t0 = (q * i) / N, t1 = (q * (i + 1)) / N;
      const A0 = [a * Math.cos(t0), a * Math.sin(t0), z], A1 = [a * Math.cos(t1), a * Math.sin(t1), z];
      const B0 = [b * Math.cos(t0), b * Math.sin(t0), z], B1 = [b * Math.cos(t1), b * Math.sin(t1), z];
      t.push(...(up ? [...A0, ...B1, ...B0, ...A0, ...A1, ...B1] : [...A0, ...B0, ...B1, ...A0, ...B1, ...A1]));
    }
    return t;
  };
  const sym = (axis: number) => { const l = [0, 0, 0], h = [0, 0, Lz], o = axis === 0 ? 1 : 0; l[o] = a; h[o] = b; return rectFace(axis, 0, l, h, false); };
  return solveStatic({
    lo: [0, 0, 0], hi: [b, b, Lz], h: H, p: P, mat: { E, nu, rho: 7.85e-9 },
    inside: (x: number, y: number, z: number) => { const rr = x * x + y * y; return x >= 0 && y >= 0 && z >= 0 && z <= Lz && rr >= a * a && rr <= b * b; },
    fixed: [{ tris: sym(0), mode: "sliding" }, { tris: sym(1), mode: "sliding" }, { tris: ring(0, false), mode: "sliding" }, { tris: ring(Lz, true), mode: "sliding" }],
    loads: [{ tris: arc(a, true), pressure: pr }],
    nonlinear: { geo: false, plastic, ...(MS ? { maxStep: MS } : {}) },
  });
}

const pc = (2 / Math.sqrt(3)) * sy * Math.log(2), asked = Number(process.env.F ?? 1.3) * pc;
const t0 = Date.now();
const r = tube(asked, { sy });
const nl = r.nonlinear!;
console.log(`H ${H} P ${P} dofs ${r.dofs} collapse ${(nl.reached * asked).toFixed(1)} vs ${pc.toFixed(1)} ${Date.now() - t0} ms`, JSON.stringify({ steps: nl.steps.map(s => [+s.lambda.toFixed(4), s.iters, s.inner]), factors: nl.factors, newton: nl.newton, gmres: nl.gmres, plastic: nl.plastic }));
