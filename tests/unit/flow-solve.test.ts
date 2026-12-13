// Flow analysis FL0 (docs/FRS-flow.md NFR-FL-020/031): the finite volume solver against laminar benchmarks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMesh, cellAt, type FlowMesh } from "../../src/flow/mesh";
import { solveFlow, sampler, wallForce, gradient, type FlowBc } from "../../src/flow/solve";
import { stepProblem, reattachment, sphereProblem, cylinderProblem, channelProblem, pipeProblem } from "../../src/flow/cases";
import { reichardt, wallYPlus } from "../../src/flow/sst";
import { Multigrid, mgcg, mulSym, type SparseSym } from "../../src/flow/amg";
import { Team, setFlowKernel } from "../../src/flow/team";

/** A matrix on a team's arrays. */
const onTeam = (t: Team, A: SparseSym): SparseSym => ({ n: A.n, ptr: t.i32of(A.ptr), col: t.i32of(A.col), val: t.f64of(A.val), diag: t.f64of(A.diag) });

const WALL: FlowBc = { kind: "wall" }, EMPTY: FlowBc = { kind: "empty" };

/** A box with a block of cells split `level` times in the middle. */
function patched(n: [number, number, number], size: [number, number, number], level: number): FlowMesh {
  const h: [number, number, number] = [size[0] / n[0], size[1] / n[1], size[2] / n[2]];
  return buildMesh({ n, h, o: [0, 0, 0] }, {
    maxLevel: level,
    refine: (x, y, z) => Math.abs(x / size[0] - 0.5) < 0.2 && Math.abs(y / size[1] - 0.45) < 0.25 && (n[2] === 1 || Math.abs(z / size[2] - 0.5) < 0.2),
  });
}

test("octree grid: 2:1 across faces, volumes add up, every cell's faces close", () => {
  for (const m of [patched([8, 8, 1], [1, 1, 1], 3), patched([6, 6, 6], [1, 2, 3], 2)]) {
    assert.ok(m.hanging);
    let vol = 0;
    for (let c = 0; c < m.nc; c++) vol += m.vol[c];
    const b = m.box, all = b.n[0] * b.h[0] * b.n[1] * b.h[1] * b.n[2] * b.h[2];
    assert.ok(Math.abs(vol / all - 1) < 1e-12, `volume ${vol}`);
    const sum = new Float64Array(3 * m.nc);
    for (let f = 0; f < m.nf; f++) {
      assert.ok(Math.abs(m.level[m.fo[f]] - m.level[m.fn[f]]) <= 1, "2:1");
      sum[3 * m.fo[f] + m.fa[f]] += m.fA[f]; sum[3 * m.fn[f] + m.fa[f]] -= m.fA[f];
    }
    for (let i = 0; i < m.nb; i++) sum[3 * m.bcell[i] + m.baxis[i]] += m.bsign[i] * m.bA[i];
    for (let c = 0; c < m.nc; c++) for (let a = 0; a < 3; a++) assert.ok(Math.abs(sum[3 * c + a]) < 1e-12, `cell ${c} axis ${a}: ${sum[3 * c + a]}`);
    for (let c = 0; c < m.nc; c += 7) assert.equal(cellAt(m, m.cx[3 * c], m.cx[3 * c + 1], m.cx[3 * c + 2]), c);
  }
});

test("gradient of a linear field is exact across cells of different sizes", () => {
  const m = patched([6, 6, 6], [1, 2, 3], 2), phi = new Float64Array(m.nc), g = new Float64Array(3 * m.nc);
  for (let c = 0; c < m.nc; c++) phi[c] = 1 + 2 * m.cx[3 * c] - 3 * m.cx[3 * c + 1] + 0.5 * m.cx[3 * c + 2];
  gradient(m, phi, null, undefined, g);
  let worst = 0;
  for (let c = 0; c < m.nc; c++) worst = Math.max(worst, Math.abs(g[3 * c] - 2), Math.abs(g[3 * c + 1] + 3), Math.abs(g[3 * c + 2] - 0.5));
  assert.ok(worst < 1e-11, `worst ${worst}`);
});

// Ghia, Ghia & Shin (1982), lid-driven cavity, u along the vertical centreline.
const GHIA_Y = [0.9766, 0.9688, 0.9609, 0.9531, 0.8516, 0.7344, 0.6172, 0.5, 0.4531, 0.2813, 0.1719, 0.1016, 0.0703, 0.0625, 0.0547];
const GHIA_U100 = [0.84123, 0.78871, 0.73722, 0.68717, 0.23151, 0.00332, -0.13641, -0.20581, -0.2109, -0.15662, -0.1015, -0.06434, -0.04775, -0.04192, -0.03717];
const GHIA_U1000 = [0.65928, 0.57492, 0.51117, 0.46604, 0.33304, 0.18719, 0.05702, -0.0608, -0.10648, -0.27805, -0.38289, -0.2973, -0.2222, -0.20196, -0.18109];
// v along the horizontal centreline.
const GHIA_X = [0.9688, 0.9609, 0.9531, 0.9453, 0.9063, 0.8594, 0.8047, 0.5, 0.2344, 0.2266, 0.1563, 0.0938, 0.0781, 0.0703, 0.0625];
const GHIA_V100 = [-0.05906, -0.07391, -0.08864, -0.10313, -0.16914, -0.22445, -0.24533, 0.05454, 0.17527, 0.17507, 0.16077, 0.12317, 0.1089, 0.10091, 0.09233];

function cavity(n: number, Re: number, level = 0) {
  const mesh = level ? buildMesh({ n: [n, n, 1], h: [1 / n, 1 / n, 1 / n], o: [0, 0, 0] }, { maxLevel: level, refine: (x, y, _z, s) => Math.min(x, 1 - x, y, 1 - y) < 4 * s })
    : buildMesh({ n: [n, n, 1], h: [1 / n, 1 / n, 1 / n], o: [0, 0, 0] });
  const r = solveFlow({ mesh, rho: 1, mu: 1 / Re, bc: [WALL, WALL, WALL, { kind: "wall", u: [1, 0, 0] }, EMPTY, EMPTY] }, { iterations: 3000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  return { u: sampler(mesh, r.u), v: sampler(mesh, r.v), mesh };
}

test("lid-driven cavity at Re 100 matches Ghia et al. within 1 % of the lid speed", () => {
  for (const c of [cavity(32, 100), cavity(16, 100, 1)]) {
    let worst = 0;
    GHIA_Y.forEach((y, i) => { worst = Math.max(worst, Math.abs(c.u(0.5, y, 0.5) - GHIA_U100[i])); });
    GHIA_X.forEach((x, i) => { worst = Math.max(worst, Math.abs(c.v(x, 0.5, 0.5) - GHIA_V100[i])); });
    assert.ok(worst < 0.01, `worst ${worst} with ${c.mesh.nc} cells`);
  }
});

test("lid-driven cavity at Re 1000 matches Ghia et al. within 2 % of the lid speed", () => {
  const c = cavity(64, 1000);
  let worst = 0;
  GHIA_Y.forEach((y, i) => { worst = Math.max(worst, Math.abs(c.u(0.5, y, 0.5) - GHIA_U1000[i])); });
  assert.ok(worst < 0.02, `worst ${worst}`);
});

/** Plane channel with a parabolic inlet: pressure gradient against 12 μ U / H², U from the flow that came in. */
function channel(ny: number, level = 0) {
  const H = 0.01, L = 0.1, nx = Math.round(ny * L / H / 2), Um = 0.01, mu = 1e-3, rho = 1000;
  const mesh = level ? patched([nx, ny, 1], [L, H, H / ny], level) : buildMesh({ n: [nx, ny, 1], h: [L / nx, H / ny, H / ny], o: [0, 0, 0] });
  const r = solveFlow({ mesh, rho, mu, bc: [{ kind: "inlet", u: (_x, y) => [6 * Um * y * (H - y) / (H * H), 0, 0] }, { kind: "outlet", p: 0 }, WALL, WALL, EMPTY, EMPTY] },
    { iterations: 3000, tol: 1e-7 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  let out = 0, inn = 0;
  for (let i = 0; i < mesh.nb; i++) { if (mesh.bpatch[i] === 1) out += r.bflux[i]; if (mesh.bpatch[i] === 0) inn -= r.bflux[i]; }
  const p = sampler(mesh, r.p), x1 = 0.75 * L, x2 = 0.95 * L, U = inn / (rho * H * H / ny);
  const dp = (p(x1, H / 2, 0) - p(x2, H / 2, 0)) / (x2 - x1);
  return { err: Math.abs(dp / (12 * mu * U / (H * H)) - 1), mass: Math.abs(out / inn - 1) };
}

test("plane channel: pressure drop within 1 %, second order, mass kept, also through a patch of smaller cells", () => {
  const a = channel(8), b = channel(16), c = channel(8, 1);
  assert.ok(a.err < 0.02 && b.err < 0.005, `errors ${a.err} ${b.err}`);
  assert.ok(a.err / b.err > 3, `order ${Math.log2(a.err / b.err)}`);
  assert.ok(b.mass < 1e-6 && c.mass < 1e-6, `mass ${b.mass} ${c.mass}`);
  assert.ok(c.err < 0.02, `with a patch ${c.err}`);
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
  const team = new Team(1 << 20, N);
  const A = onTeam(team, { n: N, ptr, col: Int32Array.from(rows.flat()), val: Float64Array.from(vals.flat()), diag });
  const b = new Float64Array(N).map((_, c) => diag[c] ? Math.sin(c) : 0), x = team.f64(N), y = new Float64Array(N);
  const its = mgcg(A, new Multigrid(A, team), team.f64of(b), x, false, 1e-10, 200);
  mulSym(A, x, y);
  let e = 0;
  for (let c = 0; c < N; c++) e = Math.max(e, Math.abs(y[c] - b[c]));
  assert.ok(e < 1e-8, `residual ${e}`);
  assert.ok(its < 40, `iterations ${its}`);
});

test("multigrid: the coarsest level solved exactly converges as well as sweeping it, fixed or floating pressure", () => {
  const n = 64, N = n * n, solid = (i: number, j: number) => i > 20 && i < 30 && j > 10 && j < 40;
  const id = (i: number, j: number) => i + n * j;
  for (const fixed of [true, false]) {
    const rows: number[][] = [], vals: number[][] = [], diag = new Float64Array(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const c = id(i, j), r: number[] = [], v: number[] = [];
      if (!solid(i, j)) {
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const a = i + di, b = j + dj;
          if (a < 0 || b < 0 || a >= n || b >= n || solid(a, b)) continue;
          r.push(id(a, b)); v.push(-1); diag[c] += 1;
        }
        if (fixed && i === n - 1) diag[c] += 2;
      }
      rows.push(r); vals.push(v);
    }
    const ptr = new Int32Array(N + 1);
    rows.forEach((r, c) => { ptr[c + 1] = ptr[c] + r.length; });
    let mean = 0, cnt = 0;
    const b0 = new Float64Array(N).map((_, c) => diag[c] ? Math.sin(c) : 0);
    if (!fixed) { for (let c = 0; c < N; c++) if (diag[c]) { mean += b0[c]; cnt++; } for (let c = 0; c < N; c++) if (diag[c]) b0[c] -= mean / cnt; }
    const its: number[] = [];
    for (const exact of [false, true]) {
      Multigrid.exactCoarse = exact;
      const team = new Team(1 << 22, N);
      const A = onTeam(team, { n: N, ptr, col: Int32Array.from(rows.flat()), val: Float64Array.from(vals.flat()), diag });
      const M = new Multigrid(A, team), x = team.f64(N), y = new Float64Array(N);
      assert.equal(!!(M as unknown as { dense: unknown }).dense, exact, "dense factor made");
      its.push(mgcg(A, M, team.f64of(b0), x, !fixed, 1e-10, 200));
      mulSym(A, x, y);
      let e = 0;
      for (let c = 0; c < N; c++) e = Math.max(e, Math.abs(y[c] - b0[c]));
      assert.ok(e < 1e-7, `residual ${e} (fixed ${fixed}, exact ${exact})`);
    }
    Multigrid.exactCoarse = true;
    assert.ok(its[1] <= its[0] + 1, `iterations ${its} (fixed ${fixed})`);
  }
});

test("cylinder in a channel at Re 20 (Schäfer & Turek 2D-1): drag within 2 %, recirculation within 5 %", () => {
  // 10 cells across the cylinder, 40 at its wall.
  const s = cylinderProblem(10, 2, 2), m = s.pb.mesh;
  let solid = m.box.n[0] * m.box.h[0] * m.box.n[1] * m.box.h[1] * m.box.h[2];
  for (let c = 0; c < m.nc; c++) solid -= m.vol[c];
  assert.ok(Math.abs(solid / (Math.PI * s.D * s.D / 4 * m.box.h[2]) - 1) < 0.01, `solid ${solid}`);
  const r = solveFlow(s.pb, { iterations: 2000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const F = wallForce(s.pb, r), u = sampler(m, r.u);
  assert.ok(Math.abs(F[0] / s.q / 5.57953 - 1) < 0.02, `Cd ${F[0] / s.q}`);
  assert.ok(Math.abs(F[1] / s.q - 0.0106) < 0.01, `Cl ${F[1] / s.q}`);
  let x = 0.2515;
  while (x < 0.6 && u(x, 0.2, 0) < 0) x += 0.0005;
  assert.ok(Math.abs((x - 0.25) / 0.0845 - 1) < 0.05, `recirculation ${x - 0.25}`);
});

test("backward-facing step at Re 389 (Armaly et al.): reattachment within 5 % of 7.94 step heights", () => {
  const s = stepProblem(389, 33), r = solveFlow(s.pb, { iterations: 3000, tol: 1e-6 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const x = (reattachment(s.pb, r, s.x0, s.h) - s.x0) / s.S;
  assert.ok(Math.abs(x / 7.94 - 1) < 0.05, `reattachment ${x}`);
});

test("sphere at Re 100: drag within 3 % of the Schiller-Naumann curve", () => {
  // 6 cells across the sphere, 12 at its wall.
  const s = sphereProblem(100, 6, 1), r = solveFlow(s.pb, { iterations: 500, tol: 1e-6 });
  assert.ok(s.pb.mesh.hanging);
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const cd = wallForce(s.pb, r)[0] / s.q;
  assert.ok(Math.abs(cd / 1.0917 - 1) < 0.03, `Cd ${cd}`);
});

test("law of the wall: the sublayer near the wall, the log law far from it, and its inverse", () => {
  assert.ok(Math.abs(reichardt(0.1)[0] / 0.1 - 1) < 0.02);
  for (const yp of [100, 1000, 10000]) assert.ok(Math.abs(reichardt(yp)[0] / (Math.log(yp) / 0.41 + 5.2) - 1) < 0.03, `u+ at y+ ${yp}`);
  for (const yp of [0.01, 1, 12, 80, 3000]) {
    const [f, fp] = reichardt(yp), e = 1e-4 * yp;
    assert.ok(Math.abs(wallYPlus(yp * f) / yp - 1) < 1e-8);
    assert.ok(Math.abs((reichardt(yp + e)[0] - reichardt(yp - e)[0]) / (2 * e) / fp - 1) < 1e-5);
  }
});

test("turbulent channel at Re 50,000 (k-ω SST, wall cells in the log layer): friction within 4 % of DNS", () => {
  const Re = 50000, { pb, L } = channelProblem(Re, 10);
  const r = solveFlow(pb, { iterations: 1500, tol: 1e-6, alphaU: 0.8 });
  assert.ok(r.converged, `not converged in ${r.iterations}`);
  const p = sampler(pb.mesh, r.p), cf = (p(0.7 * L, 0.5, 0) - p(0.9 * L, 0.5, 0)) / (0.2 * L) / 0.5;
  // Dean's correlation is about 3 % above the DNS of Lee & Moser at this Reynolds number.
  const dns = 0.97 * 0.073 * Re ** -0.25;
  assert.ok(Math.abs(cf / dns - 1) < 0.04, `Cf ${cf} against ${dns}`);
  let yp = 0, n = 0, top = 0;
  for (let c = 0; c < pb.mesh.nc; c++) { if (r.yPlus![c] && pb.mesh.cx[3 * c] > 0.7 * L) { yp += r.yPlus![c]; n++; } top = Math.max(top, r.mut![c] / pb.mu); }
  assert.ok(yp / n > 40 && yp / n < 80, `y+ ${yp / n}`);
  assert.ok(top > 50 && top < 300, `turbulent viscosity ratio ${top}`);
  // The wall shear the wall law gives is the shear the pressure drop balances.
  let tw = 0, m = 0;
  for (let i = 0; i < pb.mesh.nb; i++) if (pb.mesh.bpatch[i] === 2 && pb.mesh.bx[3 * i] > 0.7 * L && pb.mesh.bx[3 * i] < 0.9 * L) { tw += r.muB[i] * r.u[pb.mesh.bcell[i]] / pb.mesh.bd[i]; m++; }
  assert.ok(Math.abs(tw / m / (cf * 0.5) - 1) < 0.01, `wall shear ${tw / m} against ${cf * 0.5}`);
});

test("laminar pipe cut out of the grid (Re 100): friction within 1 % of 64/Re", () => {
  // 12 cells per radius: −0.6 % (8: −1.9 %, 16: −0.1 %; second order, with the exact cut cells of 1.827.0)
  const Re = 100, nr = 12, { pb, L } = pipeProblem(Re, nr, 0, 20, 4);
  delete pb.turbulence;
  const r = solveFlow(pb, { iterations: 600, tol: 1e-7 });
  assert.ok(r.converged, "converged");
  const m = pb.mesh, p = sampler(m, r.p), h = 0.25 / nr;
  let q = 0, A = 0;
  for (let i = 0; i < m.nb; i++) if (m.bpatch[i] === 0) { q -= r.bflux[i]; A += m.bA[i]; }
  // A quarter of a pipe of diameter 1: the mean speed over the open inlet faces, the friction factor from the
  // pressure drop over the developed stretch (ρ = 1).
  const U = q / A, f = (p(0.6 * L, h, h) - p(0.9 * L, h, h)) / (0.3 * L) / (0.5 * U * U);
  assert.ok(Math.abs(f / (64 / Re) - 1) < 0.01, `f ${f}`);
  // Cells whose centre lies in the wall take their shear from the cell further in.
  let probes = 0;
  for (let c = 0; c < m.nc; c++) if (m.wallP[c] >= 0) probes++;
  assert.ok(probes > 0, "probe cells");
});

test("turbulent pipe of cube cells: the slivers at the wall settle (they flipped for ever without their hold)", () => {
  const { pb } = pipeProblem(1e5, 8, 0, 10, 1), m = pb.mesh;
  const run = (hold: number) => {
    const r = solveFlow(pb, { iterations: 150, tol: 1e-12, alphaU: 0.8, hold });
    let back = 0;
    for (let c = 0; c < m.nc; c++) if (r.u[c] < -0.05) back++;
    return { v: r.history[r.history.length - 1].v, back };
  };
  const held = run(0.05), free = run(0);
  assert.ok(held.back === 0 && held.v < 5e-3, `held ${JSON.stringify(held)}`);
  assert.ok(free.back > 0 && free.v > 10 * held.v, `free ${JSON.stringify(free)}`);
});

test("loops in WebAssembly make the same numbers as the TypeScript loops; a refreshed multigrid equals a new one", () => {
  const run = (kernel: boolean) => {
    setFlowKernel(kernel);
    const { pb } = sphereProblem(100, 4, 1);
    const r = solveFlow(pb, { iterations: 12, tol: 1e-12 });
    setFlowKernel(true);
    return r;
  };
  const a = run(true), b = run(false);
  assert.deepEqual(Array.from(a.p), Array.from(b.p));
  assert.deepEqual(Array.from(a.u), Array.from(b.u));
  // A Poisson matrix on a grid, then the same pattern with other values: refresh against a multigrid built anew.
  const n = 12, N = n * n * n, ptr = new Int32Array(N + 1), cols: number[] = [], id = (i: number, j: number, k: number) => (i * n + j) * n + k;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let k = 0; k < n; k++) {
    for (const [di, dj, dk] of [[-1, 0, 0], [0, -1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [1, 0, 0]]) {
      const a = i + di, b = j + dj, c = k + dk;
      if (a >= 0 && a < n && b >= 0 && b < n && c >= 0 && c < n) cols.push(id(a, b, c));
    }
    ptr[id(i, j, k) + 1] = cols.length;
  }
  const team = new Team(1 << 22, cols.length);
  const A = onTeam(team, { n: N, ptr, col: Int32Array.from(cols), val: new Float64Array(cols.length), diag: new Float64Array(N) });
  const fill = (w: number) => {
    A.diag.fill(0.01);
    for (let r = 0; r < N; r++) for (let q = ptr[r]; q < ptr[r + 1]; q++) { const v = 1 + w * ((r + A.col[q]) % 7); A.val[q] = -v; A.diag[r] += v; }
  };
  const blocks = () => { const agg = new Int32Array(N); for (let r = 0; r < N; r++) agg[r] = r >> 3; return { agg, n: Math.ceil(N / 8) }; };
  const pick = (A: SparseSym, l: number) => l === 0 ? blocks() : null;
  fill(0);
  const M = new Multigrid(A, team, pick);
  fill(0.3); M.refresh();
  const F = new Multigrid(A, team, pick);
  // Coarse levels pair by the strongest link, which the new values may change: the first coarse level has the same blocks.
  assert.deepEqual(Array.from(M.levels[1].A.val), Array.from(F.levels[1].A.val));
  assert.deepEqual(Array.from(M.levels[1].A.diag), Array.from(F.levels[1].A.diag));
});
