// A turbulent flat plate whose wall lies inside the cells (cut cells), the way a model's surface does in the wind
// tunnel: friction along it against the turbulent correlation, with the tunnel's wall settings.
//   node bench/run.mjs bench/flowcutplate.bench.ts
//   CP_RE (1e6), CP_PER root cells per length (24), CP_WALL wall splits (1), CP_CUT share of a wall cell below the
//   wall (0.5; 0 = the wall on the box face), CP_LINK (0.5), CP_BAND (2.5), CP_IT (1500), CP_TILT degrees between wall and grid (0), CP_EVEN (`Turbulence.even`), CP_PGRAD=1, CP_TUNE, CP_CSV
import { writeFileSync } from "node:fs";
import { buildMesh } from "../src/flow/mesh";
import { solveFlow, type FlowProblem, type FlowBc } from "../src/flow/solve";

const env = (k: string, d: number) => Number(process.env[k] ?? d);
const Re = env("CP_RE", 1e6), per = env("CP_PER", 24), lev = env("CP_WALL", 1), cut = env("CP_CUT", 0.5), iters = env("CP_IT", 1500);
const L = 1.2, H = 0.3, h = 1 / per, nu = 1 / Re, hw = h / 2 ** lev, y0 = cut * hw;
const tilt = env("CP_TILT", 0) * Math.PI / 180, tn = Math.tan(tilt), cs = Math.cos(tilt), sn = Math.sin(tilt);
const mesh = buildMesh({ n: [Math.round(L / h), Math.round((H + L * Math.abs(tn)) / h) + (cut ? 1 : 0), 1], h: [h, h, h], o: [0, cut ? y0 - h : 0, 0] },
  cut ? { fluid: (x, y) => y > (tn < 0 ? (x - L) * tn : x * tn), wallLevel: lev, maxLevel: lev } : lev ? { maxLevel: lev, refine: (_x, y, _z, s) => y < 1.5 * s } : {});
const WALL: FlowBc = { kind: "wall" }, EMPTY: FlowBc = { kind: "empty" };
const pb: FlowProblem = {
  mesh, rho: 1, mu: nu,
  bc: [{ kind: "inlet", u: [cs, sn, 0] }, { kind: "outlet", p: 0 }, WALL, tilt > 0 ? { kind: "outlet", p: 0 } : tilt < 0 ? { kind: "inlet", u: [cs, sn, 0] } : EMPTY, EMPTY, EMPTY],
  turbulence: { intensity: 0.033, link: env("CP_LINK", 0.5), band: env("CP_BAND", 2.5), ...(process.env.CP_EVEN ? { even: +process.env.CP_EVEN } : {}), pgrad: process.env.CP_PGRAD === "1" },
};
const t0 = Date.now();
const r = solveFlow(pb, { iterations: iters, tol: 1e-6, alphaU: 0.7, ...(process.env.CP_TUNE ? JSON.parse(process.env.CP_TUNE) : {}) });
// friction per tenth of the length
const nb = 10, f = new Float64Array(nb), ar = new Float64Array(nb);
const add = (x: number, tw: number, A: number) => { const b = Math.floor(x * nb); if (b >= 0 && b < nb) { f[b] += tw * A; ar[b] += A; } };
if (cut) { for (let c = 0; c < mesh.nc; c++) { const A = mesh.wallA[c]; if (A) add(mesh.cx[3 * c] / cs, r.muW[c] * (r.u[c] * cs + r.v[c] * sn) / mesh.wallD[c], A); } }
else for (let i = 0; i < mesh.nb; i++) if (mesh.bpatch[i] === 2) add(mesh.bx[3 * i], r.muB[i] * r.u[mesh.bcell[i]] / mesh.bd[i], mesh.bA[i]);
const rows = ["x,cf,ref,err%,y1/delta"];
let tot = 0, ref = 0;
for (let b = 1; b < nb; b++) {
  const x = (b + 0.5) / nb, cf = 2 * f[b] / ar[b], tb = 0.0592 * (x * Re) ** -0.2, d = 0.37 * x * (x * Re) ** -0.2;
  rows.push(`${x.toFixed(2)},${cf.toExponential(3)},${tb.toExponential(3)},${((cf / tb - 1) * 100).toFixed(1)},${((cut ? Math.max(cut, 1 - cut) * hw / 2 + (cut > 0.5 ? 0 : 0) : hw / 2) / d).toFixed(2)}`);
  if (b >= 2) { tot += cf; ref += tb; }
}
if (process.env.CP_CSV) writeFileSync(process.env.CP_CSV, rows.join("\n"));
console.log(rows.join("\n"));
console.log(`cells ${mesh.nc} it ${r.iterations} conv ${r.converged} ${((Date.now() - t0) / 1000).toFixed(1)} s  per ${per} wall ${lev} cut ${cut}  friction x 0.2..1 ${((tot / ref - 1) * 100).toFixed(1)} %`);
if (process.env.CP_CELLS && cut) {
  const [a, b] = process.env.CP_CELLS.split(",").map(Number), out: string[] = [];
  for (let c = 0; c < mesh.nc; c++) {
    const A = mesh.wallA[c], s = mesh.cx[3 * c] / cs; if (!A || s < a || s > b) continue;
    const ut = r.u[c] * cs + r.v[c] * sn, un = -r.u[c] * sn + r.v[c] * cs, tb = 0.0592 * (s * Re) ** -0.2;
    out.push(`${s.toFixed(4)} share ${mesh.share[c].toFixed(2)} d/h ${(mesh.wallD[c] / hw).toFixed(2)} t/h ${(mesh.wallT[c] / hw).toFixed(2)} A/h ${(A / hw / h).toFixed(2)} ut ${ut.toFixed(3)} un ${un.toFixed(3)} cf/ref ${(2 * r.muW[c] * ut / mesh.wallD[c] / tb).toFixed(2)} mut ${(r.mut![c] / nu).toFixed(0)}`);
  }
  console.log(out.sort().join("\n"));
}
