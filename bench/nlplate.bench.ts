// Plate with a hole pulled past yield against CalculiX (program R11-5): a quarter of a plate 200 × 100 × 5 mm with a
// 40 mm hole, J2 with linear hardening, small strains. Compares the load–displacement curve (mean end displacement,
// within 3 %) and the plastic zone (share of sample points with plastic strain, within 10 %).
//   node bench/run.mjs bench/nlplate.bench.ts <work folder>
//   env: F (quarter load, N; default 17000 = 0.9 × the net-section collapse), H (cell mm), P (degree),
//        SIZE (CalculiX element size mm), NLPLATE_REUSE=1 (keep CalculiX's answer), PEQ (zone threshold, 1e-4)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { solveStatic } from "../src/sim/static";

function rectFace(axis: number, at: number, lo: number[], hi: number[], out: boolean): number[] {
  const a1 = (axis + 1) % 3, a2 = (axis + 2) % 3;
  const P = (u: number, v: number) => { const p = [0, 0, 0]; p[axis] = at; p[a1] = u; p[a2] = v; return p; };
  const A = P(lo[a1], lo[a2]), B = P(hi[a1], lo[a2]), C = P(hi[a1], hi[a2]), D = P(lo[a1], hi[a2]);
  return out ? [...A, ...B, ...C, ...A, ...C, ...D] : [...A, ...C, ...B, ...A, ...D, ...C];
}

const work = process.argv[2] ?? "/tmp/nlplate";
mkdirSync(work, { recursive: true });
const L = 100, W = 50, T = 2.5, R = 20, E = 210000, nu = 0.3, sy = 250, et = 2100;
const F = Number(process.env.F ?? 17000), H = Number(process.env.H ?? 5), Pdeg = Number(process.env.P ?? 3);
const SIZE = Number(process.env.SIZE ?? 2), PEQ = Number(process.env.PEQ ?? 1e-4), INCS = 20;

// sample points: a 1 mm grid at two depths for the plastic zone, then the loaded end
const zone: number[] = [];
for (const z of [T / 4, (3 * T) / 4])
  for (let x = 0.5; x < L; x += 1) for (let y = 0.5; y < W; y += 1) if (x * x + y * y > R * R + 1e-9) zone.push(x, y, z);
const nz = zone.length / 3;
const end: number[] = [];
for (let y = 0.5; y < W; y += 1) for (const z of [T / 4, (3 * T) / 4]) end.push(L - 1e-6, y, z);
const ne = end.length / 3;

const ccxFile = join(work, "ccx.json");
if (!(process.env.NLPLATE_REUSE && existsSync(ccxFile))) {
  writeFileSync(join(work, "job.json"), JSON.stringify({ work, F, size: SIZE, E, nu, sy, et, incs: INCS, pts: zone }));
  const t = Date.now();
  console.log(execFileSync("python3", ["bench/nlplate.py", join(work, "job.json")], { encoding: "utf8" }).trim(), `${((Date.now() - t) / 1000).toFixed(1)} s`);
}
const ccx = JSON.parse(readFileSync(ccxFile, "utf8")) as { nodes: number; tets: number; lambda: number[]; u: number[]; peq: number[] };

const lo = [0, 0, 0], hi = [L, W, T];
const t0 = Date.now();
const r = solveStatic({
  lo, hi, h: H, p: Pdeg, mat: { E, nu, rho: 7.85e-9 },
  inside: (x: number, y: number, z: number) => x >= 0 && y >= 0 && z >= 0 && x <= L && y <= W && z <= T && x * x + y * y >= R * R,
  fixed: [
    { tris: rectFace(0, 0, [0, R, 0], [0, W, T], false), mode: "sliding" },
    { tris: rectFace(1, 0, [R, 0, 0], [L, 0, T], false), mode: "sliding" },
    // z = 0 minus the hole: a fan of the quarter ring is enough for a sliding hold, made of strips
    { tris: (() => { const t: number[] = []; const N = 64; for (let i = 0; i < N; i++) { const a0 = (Math.PI / 2) * i / N, a1 = (Math.PI / 2) * (i + 1) / N;
      const far = (a: number) => { const c = Math.cos(a), s = Math.sin(a); const k = Math.min(L / Math.max(c, 1e-12), W / Math.max(s, 1e-12)); return [k * c, k * s, 0]; };
      const A0 = [R * Math.cos(a0), R * Math.sin(a0), 0], A1 = [R * Math.cos(a1), R * Math.sin(a1), 0], B0 = far(a0), B1 = far(a1);
      t.push(...A0, ...B1, ...B0, ...A0, ...A1, ...B1);
      if (a0 < Math.atan2(W, L) && a1 > Math.atan2(W, L)) t.push(...B0, ...B1, L, W, 0); } return t; })(), mode: "sliding" },
  ],
  loads: [{ tris: rectFace(0, L, [L, 0, 0], [L, W, T], true), force: [F, 0, 0] }],
  nonlinear: { geo: false, plastic: { sy, et }, frames: { pos: [...zone, ...end] } },
});
const ms = Date.now() - t0;
const fr = r.nonlinear!.frames!;
const meanU = (k: number) => { let s = 0; for (let i = 0; i < ne; i++) s += fr.u[k][3 * (nz + i)]; return s / ne; };
// CalculiX's curve at our load factors (linear between its increments)
const at = (lam: number) => {
  const l = [0, ...ccx.lambda], u = [0, ...ccx.u];
  for (let i = 1; i < l.length; i++) if (lam <= l[i] + 1e-12) return u[i - 1] + ((u[i] - u[i - 1]) * (lam - l[i - 1])) / (l[i] - l[i - 1]);
  return u[u.length - 1];
};
let worst = 0;
const rows = fr.lambda.map((lam, k) => { const a = meanU(k), b = at(lam), d = (a - b) / b; if (Math.abs(d) > Math.abs(worst)) worst = d; return { lam, ours: a, ccx: b, d }; });
const last = fr.peq!.length - 1;
let zOurs = 0, zCcx = 0, both = 0;
for (let i = 0; i < nz; i++) { const a = fr.peq![last][i] > PEQ, b = ccx.peq[i] > PEQ; if (a) zOurs++; if (b) zCcx++; if (a && b) both++; }
const zd = (zOurs - zCcx) / zCcx;
console.log(`CalculiX ${ccx.nodes} nodes ${ccx.tets} C3D10; ours H ${H} P ${Pdeg} dofs ${r.dofs}, ${r.nonlinear!.steps.length} steps, ${(ms / 1000).toFixed(1)} s`);
for (const q of rows) console.log(`λ ${q.lam.toFixed(4)}  u ${q.ours.toFixed(5)}  CalculiX ${q.ccx.toFixed(5)}  ${(100 * q.d).toFixed(2)} %`);
console.log(`worst displacement difference ${(100 * worst).toFixed(2)} % (≤ 3 %)`);
console.log(`plastic zone: ${zOurs} of ${nz} points ours, ${zCcx} CalculiX, ${both} both; ${(100 * zd).toFixed(1)} % (≤ 10 %), overlap ${(100 * both / Math.max(zOurs, zCcx)).toFixed(1)} %`);
console.log(Math.abs(worst) <= 0.03 && Math.abs(zd) <= 0.1 ? "R11-5 PASS" : "R11-5 FAIL");
