// Flow analysis: turbulent flow between two plates 2 apart, turned by an angle through a grid of cubes, so both
// walls are walls inside cells. Friction (from the pressure fall along the middle) against the same channel
// along the grid: the wall treatment of cut cells must not depend on how the wall crosses the cells.
//   node bench/run.mjs bench/flowtilt.bench.ts   (TILT deg, TILT_NY cells per half height, TILT_L, TILT_SHIFT
//   share of a cell, TILT_RE, TILT_LEVEL, TILT_BAND, TILT_LINK, TILT_KWALL=1, ITER)
import { buildMesh } from "../src/flow/mesh";
import { solveFlow, sampler, type FlowProblem, type FlowBc } from "../src/flow/solve";

const e = process.env;
const deg = +(e.TILT ?? 0), ny = +(e.TILT_NY ?? 10), L = +(e.TILT_L ?? 120), shift = +(e.TILT_SHIFT ?? 0), Re = +(e.TILT_RE ?? 50000), level = +(e.TILT_LEVEL ?? 0);
const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), h = 1 / ny;
const along = (x: number, y: number) => x * c + y * s, across = (x: number, y: number) => -x * s + y * c;
const corners = [[0, -1], [0, 1], [L, -1], [L, 1]].map(([t, n]) => [t * c - n * s, t * s + n * c]);
const lo = [Math.min(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1]))], hi = [Math.max(...corners.map(p => p[0])), Math.max(...corners.map(p => p[1]))];
const o: [number, number, number] = [lo[0] - 2.37 * h, Math.floor(lo[1] / h) * h - 2 * h - shift * h, 0];
const n: [number, number, number] = [Math.ceil((hi[0] - o[0]) / h) + 3, Math.ceil((hi[1] - o[1]) / h) + 2, 1];
const t0 = Date.now();
const mesh = buildMesh({ n, h: [h, h, h], o }, {
  fluid: (x, y) => Math.abs(across(x, y)) < 1 && along(x, y) > 0 && along(x, y) < L, wallLevel: level, region: true,
  openings: [{ o: [0, 0, 0], n: [-c, -s, 0] }, { o: [L * c, L * s, 0], n: [c, s, 0] }],
});
const W: FlowBc = { kind: "wall" }, E: FlowBc = { kind: "empty" };
const pb: FlowProblem = { mesh, rho: 1, mu: 2 / Re, bc: [W, W, W, W, E, E, { kind: "inlet", u: [c, s, 0] }, { kind: "outlet", p: 0 }],
  turbulence: { band: +(e.TILT_BAND ?? 0) || undefined, link: +(e.TILT_LINK ?? 0) || undefined, kwall: e.TILT_KWALL === "1", even: +(e.TILT_EVEN ?? 0) || undefined, pgrad: e.TILT_PGRAD === "1" } };
const r = solveFlow(pb, { iterations: +(e.ITER ?? 3000), tol: +(e.TOL ?? 1e-5), alphaU: +(e.ALPHA ?? 0.7), inertia: +(e.INERTIA ?? 0) || undefined,
  onIteration: (it, res) => { if (it % 100 === 0) console.log(it, res.u.toExponential(2), res.mass.toExponential(2)); } });
const p = sampler(mesh, r.p), u = sampler(mesh, r.u), v = sampler(mesh, r.v);
const at = (f: (x: number, y: number, z: number) => number, t: number, nn: number) => f(t * c - nn * s, t * s + nn * c, h / 2);
const s1 = 0.6 * L, s2 = 0.9 * L;
const tw = (at(p, s1, 0) - at(p, s2, 0)) / (s2 - s1), cf = tw / 0.5, dean = 0.073 * Re ** -0.25;
let yp = 0, k = 0, ymin = 1e9, ymax = 0;
for (let i = 0; i < mesh.nc; i++) if (r.yPlus![i]) { yp += r.yPlus![i]; k++; ymin = Math.min(ymin, r.yPlus![i]); ymax = Math.max(ymax, r.yPlus![i]); }
const prof = [0, 0.5, 0.8, 0.95].map(q => (at(u, s2, q) * c + at(v, s2, q) * s).toFixed(3)).join(" ");
console.log(`tilt ${deg} shift ${shift} cells ${mesh.nc} it ${r.iterations} ${((Date.now() - t0) / 1000).toFixed(1)} s  Cf ${cf.toFixed(5)} Dean ${dean.toFixed(5)} (${((cf / dean - 1) * 100).toFixed(1)} %)  y+ ${(yp / k).toFixed(0)} [${ymin.toFixed(0)}..${ymax.toFixed(0)}]  u at 0/0.5/0.8/0.95: ${prof}`);
