// Peak stress beside round holes, pass by pass: a strip L × W × T with a hole of radius R pulled by 10 MPa at both ends
// (inertia relief, so nothing holds it), against Heywood's factor for a hole in a strip of finite width.
//   node bench/run.mjs bench/simhole.bench.ts        HOLE_R (5), HOLE_L|W|T (100, 40, 10), HOLE_CELLS (the app's 150), HOLE_PASSES (6), HOLE_N (facets round the hole, 126), HOLE_PLAIN=1 = no smaller cells at the hole, HOLE_RAW=1 = the cells' own stress, HOLE_WALL=1 = the stress round the wall at mid-thickness
import { faceTractions, runStatic, studyProblem, type SimBody } from "../src/sim/run";
import { newStudy } from "../src/sim/types";
import type { Sampler } from "../src/sim/run";
const env = (k: string, d: number) => Number(process.env[k] ?? d);
const R = env("HOLE_R", 5), L = env("HOLE_L", 100), W = env("HOLE_W", 40), T = env("HOLE_T", 10), N = env("HOLE_N", 126), passes = env("HOLE_PASSES", 6), X0 = env("HOLE_X", 0), Y0 = env("HOLE_Y", 0);
const tris: number[] = [], face: number[] = [], names = ["x0", "x1", "y0", "y1", "z0", "z1", "hole"];
const add = (f: number, ...p: number[][]) => { for (const q of p) tris.push(...q); face.push(f); };
// rays from the hole to the outline, corners included
const ang: number[] = Array.from({ length: N }, (_, i) => (2 * Math.PI * i) / N);
for (const [x, y] of [[L / 2, W / 2], [-L / 2, W / 2], [-L / 2, -W / 2], [L / 2, -W / 2]]) ang.push((Math.atan2(y - Y0, x - X0) + 2 * Math.PI) % (2 * Math.PI));
ang.sort((a, b) => a - b);
const out = (a: number) => { const c = Math.cos(a), s = Math.sin(a), t = Math.min(c > 1e-12 ? (L / 2 - X0) / c : c < -1e-12 ? (-L / 2 - X0) / c : Infinity, s > 1e-12 ? (W / 2 - Y0) / s : s < -1e-12 ? (-W / 2 - Y0) / s : Infinity); return [X0 + t * c, Y0 + t * s]; };
const inn = (a: number) => [X0 + R * Math.cos(a), Y0 + R * Math.sin(a)];
for (let i = 0; i < ang.length; i++) {
  const a = ang[i], b = ang[(i + 1) % ang.length], A = inn(a), B = inn(b), C = out(b), D = out(a), z = (p: number[], h: number) => [p[0], p[1], h];
  add(5, z(A, T), z(D, T), z(C, T)); add(5, z(A, T), z(C, T), z(B, T));
  add(4, z(A, 0), z(C, 0), z(D, 0)); add(4, z(A, 0), z(B, 0), z(C, 0));
  add(6, z(A, 0), z(A, T), z(B, T)); add(6, z(A, 0), z(B, T), z(B, 0));
  const m = [(C[0] + D[0]) / 2, (C[1] + D[1]) / 2], f = Math.abs(m[0] - L / 2) < 1e-6 ? 1 : Math.abs(m[0] + L / 2) < 1e-6 ? 0 : m[1] > 0 ? 3 : 2;
  add(f, z(D, 0), z(C, 0), z(C, T)); add(f, z(D, 0), z(C, T), z(D, T));
}
const body: SimBody = { tris: Float64Array.from(tris), face: Int32Array.from(face), names, lo: [-L / 2, -W / 2, 0], hi: [L / 2, W / 2, T] } as SimBody;
const st = newStudy([]);
st.settings.relief = true;
const F = 10 * W * T;
st.loads.push({ id: "l1", type: "force", faces: [{ name: "x1" }], comp: [{ v: F }, { v: 0 }, { v: 0 }] }, { id: "l2", type: "force", faces: [{ name: "x0" }], comp: [{ v: -F }, { v: 0 }, { v: 0 }] });
// the wall, every 3° and at 9 heights
const pos: number[] = [], nrm: number[] = [], A = 120, H = 9;
for (let j = 0; j < H; j++) for (let i = 0; i < A; i++) { const a = (2 * Math.PI * i) / A; pos.push(X0 + R * Math.cos(a), Y0 + R * Math.sin(a), (T * j) / (H - 1)); nrm.push(-Math.cos(a), -Math.sin(a), 0); }
const dw = (2 * R) / W, kt = (3 - 3.14 * dw + 3.667 * dw ** 2 - 1.527 * dw ** 3) / (1 - dw);
console.log(`Heywood ${(10 * kt).toFixed(2)} MPa`);
let S: Sampler | null = null, t0 = Date.now();
for (const r of runStatic({ body, mat: { name: "Steel", E: 210000, nu: 0.3, rho: 7.85e-9 }, problem: studyProblem(st, body), passes, energyTol: 0, pos: Float32Array.from(pos), nrm: Float32Array.from(nrm), ...(process.env.HOLE_PLAIN ? { finer: false } : {}), ...(process.env.HOLE_RAW ? {} : { wall: new Float32Array(nrm.length / 3).fill(faceTractions(st, ["hole"])[0]) }), ...(process.env.HOLE_CELLS ? { cells: env("HOLE_CELLS", 150) } : {}) } as never, s => { S = s; })) {
  let at = 0;
  for (let i = 0; i < r.vm.length; i++) if (r.vm[i] > r.vm[at]) at = i;
  const top = (d: number, j: number) => r.vm[j * A + d / 3];
  console.log(`pass ${r.pass} p ${r.p} cells ${r.cells} raised ${r.raised ?? "-"} dofs ${r.dofs}: peak ${r.maxVm.toFixed(2)} (${((r.maxVm / 10 / kt - 1) * 100).toFixed(1)} %) at ${(at % A) * 3}°, z ${((T * Math.floor(at / A)) / (H - 1)).toFixed(1)}; 90° mid ${top(90, 4).toFixed(2)} face ${top(90, 0).toFixed(2)}; 270° mid ${top(270, 4).toFixed(2)}; energy ${r.energy.toPrecision(8)}; ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  if (process.env.HOLE_WALL) console.log("  wall 60..120°: " + Array.from({ length: 21 }, (_, i) => r.vm[4 * A + 20 + i].toFixed(1)).join(" "));
}
