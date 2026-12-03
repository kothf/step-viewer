// Flow analysis FL0 (docs/FRS-flow.md NFR-FL-020/031): the finite volume solver against laminar benchmarks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { solveFlow, sampleField, wallForce, type FlowGrid, type FlowProblem } from "../../src/flow/fv";
import { cutCells } from "../../src/flow/cut";
import { stepProblem, reattachment, sphereProblem } from "../../src/flow/cases";
import { Multigrid, mgcg, mulSym, type SparseSym } from "../../src/flow/amg";

// Ghia, Ghia & Shin (1982), lid-driven cavity, u along the vertical centreline.
const GHIA_Y = [0.9766, 0.9688, 0.9609, 0.9531, 0.8516, 0.7344, 0.6172, 0.5, 0.4531, 0.2813, 0.1719, 0.1016, 0.0703, 0.0625, 0.0547];
const GHIA_U100 = [0.84123, 0.78871, 0.73722, 0.68717, 0.23151, 0.00332, -0.13641, -0.20581, -0.2109, -0.15662, -0.1015, -0.06434, -0.04775, -0.04192, -0.03717];
// v along the horizontal centreline.
const GHIA_X = [0.9688, 0.9609, 0.9531, 0.9453, 0.9063, 0.8594, 0.8047, 0.5, 0.2344, 0.2266, 0.1563, 0.0938, 0.0781, 0.0703, 0.0625];
const GHIA_V100 = [-0.05906, -0.07391, -0.08864, -0.10313, -0.16914, -0.22445, -0.24533, 0.05454, 0.17527, 0.17507, 0.16077, 0.12317, 0.1089, 0.10091, 0.09233];

test("lid-driven cavity at Re 100 matches Ghia et al. within 1 % of the lid speed", () => {
  const n = 32, g: FlowGrid = { n: [n, n, 1], h: [1 / n, 1 / n, 1 / n], o: [0, 0, 0] };
  const r = solveFlow({ grid: g, rho: 1, mu: 0.01, bc: [{ kind: "wall" }, { kind: "wall" }, { kind: "wall" }, { kind: "wall", u: [1, 0, 0] }, { kind: "empty" }, { kind: "empty" }] },
    { iterations: 1000, tol: 1e-5 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  let worst = 0;
  GHIA_Y.forEach((y, i) => { worst = Math.max(worst, Math.abs(sampleField(g, r.u, 0.5, y, 0.5) - GHIA_U100[i])); });
  GHIA_X.forEach((x, i) => { worst = Math.max(worst, Math.abs(sampleField(g, r.v, x, 0.5, 0.5) - GHIA_V100[i])); });
  assert.ok(worst < 0.01, `worst ${worst}`);
});

/** Plane channel with a parabolic inlet: pressure gradient against 12 μ U / H². */
function channel(ny: number) {
  const H = 0.01, L = 0.1, nx = Math.round(ny * L / H / 2), Um = 0.01, mu = 1e-3;
  const g: FlowGrid = { n: [nx, ny, 1], h: [L / nx, H / ny, H / ny], o: [0, 0, 0] };
  const prof = (_x: number, y: number) => {
    const y0 = Math.floor(y / g.h[1]) * g.h[1], F = (t: number) => 6 * Um * (H * t * t / 2 - t * t * t / 3) / (H * H);
    return [(F(y0 + g.h[1]) - F(y0)) / g.h[1], 0, 0] as const;
  };
  const r = solveFlow({ grid: g, rho: 1000, mu, bc: [{ kind: "inlet", u: prof }, { kind: "outlet", p: 0 }, { kind: "wall" }, { kind: "wall" }, { kind: "empty" }, { kind: "empty" }] },
    { iterations: 2000, tol: 1e-7 });
  assert.ok(r.converged);
  const x1 = 0.3 * L, x2 = 0.7 * L;
  const dp = (sampleField(g, r.p, x1, H / 2, 0) - sampleField(g, r.p, x2, H / 2, 0)) / (x2 - x1);
  let out = 0, inn = 0;
  for (let c = 0; c < nx * ny; c++) { if (c % nx === nx - 1) out += r.flux[6 * c + 1]; if (c % nx === 0) inn -= r.flux[6 * c]; }
  return { err: Math.abs(dp / (12 * mu * Um / (H * H)) - 1), mass: Math.abs(out / inn - 1) };
}

test("plane channel: pressure drop within 1 %, second order, mass kept", () => {
  const a = channel(8), b = channel(16);
  assert.ok(a.err < 0.01 && b.err < 0.003, `errors ${a.err} ${b.err}`);
  assert.ok(a.err / b.err > 3, `order ${Math.log2(a.err / b.err)}`);
  assert.ok(b.mass < 1e-6, `mass ${b.mass}`);
});

test("multigrid conjugate gradients solves a Poisson problem with holes like plain CG", () => {
  const n = 24, N = n * n, solid = (i: number, j: number) => i > 8 && i < 14 && j > 5 && j < 18;
  const id = (i: number, j: number) => i + n * j;
  const rows: number[][] = [], vals: number[][] = [], diag = new Float64Array(N);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = id(i, j), r: number[] = [], v: number[] = [];
    if (!solid(i, j)) {
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= n || b >= n || solid(a, b)) continue;
        r.push(id(a, b)); v.push(-1); diag[c] += 1;
      }
      if (i === n - 1) diag[c] += 2; // a fixed value on one side
    }
    rows.push(r); vals.push(v);
  }
  const ptr = new Int32Array(N + 1);
  rows.forEach((r, c) => { ptr[c + 1] = ptr[c] + r.length; });
  const A: SparseSym = { n: N, ptr, col: Int32Array.from(rows.flat()), val: Float64Array.from(vals.flat()), diag };
  const b = new Float64Array(N).map((_, c) => diag[c] ? Math.sin(c) : 0), x = new Float64Array(N), y = new Float64Array(N);
  const its = mgcg(A, new Multigrid(A), b.slice(), x, false, 1e-10, 200);
  mulSym(A, x, y);
  let e = 0;
  for (let c = 0; c < N; c++) e = Math.max(e, Math.abs(y[c] - b[c]));
  assert.ok(e < 1e-8, `residual ${e}`);
  assert.ok(its < 40, `iterations ${its}`);
});

test("cut cells: cylinder in a channel at Re 20 (Schäfer & Turek 2D-1) drag within 5 %", () => {
  const D = 0.1, h = D / 10, H = 0.41, Lx = 2.2, Um = 0.3, nx = Math.round(Lx / h), ny = Math.round(H / h);
  const g: FlowGrid = { n: [nx, ny, 1], h: [Lx / nx, H / ny, h], o: [0, 0, 0] };
  const cut = cutCells(g, (x, y) => (x - 0.2) ** 2 + (y - 0.2) ** 2 > (D / 2) ** 2, 16);
  let solidArea = 0;
  for (let c = 0; c < nx * ny; c++) solidArea += (1 - cut.vol[c]) * g.h[0] * g.h[1];
  assert.ok(Math.abs(solidArea / (Math.PI * D * D / 4) - 1) < 0.01, `solid area ${solidArea}`);
  const pb: FlowProblem = { grid: g, rho: 1, mu: 1e-3, bc: [{ kind: "inlet", u: (_x, y) => [4 * Um * y * (H - y) / (H * H), 0, 0] }, { kind: "outlet", p: 0 }, { kind: "wall" }, { kind: "wall" }, { kind: "empty" }, { kind: "empty" }] };
  const r = solveFlow(pb, { iterations: 2000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const F = wallForce(pb, r), q = 0.5 * (2 * Um / 3) ** 2 * D * g.h[2];
  assert.ok(Math.abs(F[0] / q / 5.57953 - 1) < 0.05, `Cd ${F[0] / q}`);
  assert.ok(Math.abs(F[1] / q) < 0.05, `Cl ${F[1] / q}`);
});

test("backward-facing step at Re 389 (Armaly et al.): reattachment within 5 % of 7.94 step heights", () => {
  const s = stepProblem(389, 33, 20, 5), r = solveFlow(s.pb, { iterations: 3000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const x = (reattachment(s.pb.grid, r.u, s.x0) - s.x0) / s.S;
  assert.ok(Math.abs(x / 7.94 - 1) < 0.05, `reattachment ${x}`);
});

test("sphere at Re 100: drag within 3 % of the Schiller-Naumann curve", () => {
  const s = sphereProblem(100, 8), r = solveFlow(s.pb, { iterations: 500, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const F = wallForce(s.pb, r), cd = F[0] / s.q;
  assert.ok(Math.abs(cd / 1.0917 - 1) < 0.03, `Cd ${cd}`);
});

// Ghia, Ghia & Shin (1982), Re 1000, u along the vertical centreline at GHIA_Y.
const GHIA_U1000 = [0.65928, 0.57492, 0.51117, 0.46604, 0.33304, 0.18719, 0.05702, -0.0608, -0.10648, -0.27805, -0.38289, -0.2973, -0.2222, -0.20196, -0.18109];

test("lid-driven cavity at Re 1000 matches Ghia et al. within 2 % of the lid speed", () => {
  const n = 64, g: FlowGrid = { n: [n, n, 1], h: [1 / n, 1 / n, 1 / n], o: [0, 0, 0] };
  const r = solveFlow({ grid: g, rho: 1, mu: 0.001, bc: [{ kind: "wall" }, { kind: "wall" }, { kind: "wall" }, { kind: "wall", u: [1, 0, 0] }, { kind: "empty" }, { kind: "empty" }] },
    { iterations: 3000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  let worst = 0;
  GHIA_Y.forEach((y, i) => { worst = Math.max(worst, Math.abs(sampleField(g, r.u, 0.5, y, 0.5) - GHIA_U1000[i])); });
  assert.ok(worst < 0.02, `worst ${worst}`);
});
