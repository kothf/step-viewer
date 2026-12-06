// Flow analysis: a study's solve (`runFlow`) on a tube of triangles, to see how it settles.
// node bench/run.mjs bench/flowtube.bench.ts   (TUBE_PULSE amplitude share + TUBE_PERIOD s + TUBE_END s = a sine inflow stepped in time, TUBE_HIST; TUBE_R bore radius mm, TUBE_L length, TUBE_Q L/min, TUBE_LEVEL, TUBE_MU, TUBE_RHO, TUBE_IT, TUBE_HEAT = wall temperature °C, TUBE_SHAPE = the library's typical fan curve instead of the line, TUBE_FAN = in|out: a fan of TUBE_P0 Pa and free flow TUBE_Q at the top, a grille of TUBE_K at the bottom; inp = fan in, open outlet; pv = TUBE_P0 at the top, the grille; pp / ppr = two pressures, the higher at the top / the bottom)
import { lidAt } from "../src/flow/lids";
import { runFlow } from "../src/flow/run";
import { setFlowKernel } from "../src/flow/team";

if (process.env.TUBE_TS) setFlowKernel(false);

const env = (k: string, d: number) => Number(process.env[k] ?? d);
const r = env("TUBE_R", 10), R = r * 1.5, L = env("TUBE_L", 80), n = 64;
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
// TUBE_ROT = rpm: a shaft of half the bore from 30 to 50 mm (a body of its own) turning about Z
const shaft: number[] = [];
if (process.env.TUBE_ROT) {
  const q = r / 2, z0 = 30, z1 = 50, st = (a: number[], b: number[], c: number[]) => { shaft.push(...a, ...b, ...c); tri(a, b, c, 4); };
  for (let i = 0; i < n; i++) {
    const a0 = 2 * Math.PI * i / n, a1 = 2 * Math.PI * (i + 1) / n, p0 = [q * Math.cos(a0), q * Math.sin(a0)], p1 = [q * Math.cos(a1), q * Math.sin(a1)];
    st([...p0, z0], [...p1, z0], [...p1, z1]); st([...p0, z0], [...p1, z1], [...p0, z1]);
    st([0, 0, z0], [...p1, z0], [...p0, z0]); st([0, 0, z1], [...p0, z1], [...p1, z1]);
  }
}
const tris = Float64Array.from(t), face = Int32Array.from(f), size = Math.hypot(2 * R, 2 * R, L);
const top = lidAt(tris, face, 3, [(r + R) / 2, 0, L], size)!, bottom = lidAt(tris, face, 2, [(r + R) / 2, 0, 0], size)!;
const Q = env("TUBE_Q", 2) * 1e-3 / 60, SH = [1, 0.86, 0.72, 0.6, 0.5, 0.43, 0.36, 0.28, 0.19, 0.1, 0], fanC = (): [number, number][] => process.env.TUBE_SHAPE ? SH.map((p, i) => [Q * i / 10, env("TUBE_P0", 3) * p]) : [[0, env("TUBE_P0", 3)], [Q, 0]], rho = env("TUBE_RHO", 998.2), mu = env("TUBE_MU", 1.002e-3);
const res = runFlow({ tris, lo: [-R, -R, 0], hi: [R, R, L], lids: [top, bottom], openings: process.env.TUBE_FAN === "pp" ? [{ type: "pressure", value: env("TUBE_P0", 3) }, { type: "pressure", value: 0 }] : process.env.TUBE_FAN === "ppr" ? [{ type: "pressure", value: 0 }, { type: "pressure", value: env("TUBE_P0", 3) }] : process.env.TUBE_FAN === "inp" ? [{ type: "fan", value: 0, curve: fanC() }, { type: "pressure", value: 0 }] : process.env.TUBE_FAN === "pv" ? [{ type: "pressure", value: env("TUBE_P0", 3) }, { type: "vent", value: 0, loss: env("TUBE_K", 8.23) }] : process.env.TUBE_FAN ? (process.env.TUBE_FAN === "out" ? [{ type: "fan", out: true, value: 0, curve: fanC() }, { type: "vent", value: 0, loss: env("TUBE_K", 8.23) }] : [{ type: "fan", value: 0, curve: fanC() }, { type: "vent", value: 0, loss: env("TUBE_K", 8.23) }]) : [{ type: "flow", value: Q, ...(process.env.TUBE_PULSE ? { pulse: { kind: "sine" as const, amp: env("TUBE_PULSE", 0.5), period: env("TUBE_PERIOD", 5) } } : {}) }, { type: "pressure", value: 0 }], rho, mu, ...(process.env.TUBE_END ? { transient: { end: env("TUBE_END", 15) } } : {}), level: env("TUBE_LEVEL", 4), heat: process.env.TUBE_HEAT ? { cp: 4182, k: 0.598, beta: 2.1e-4, inlet: 20, walls: { kind: "temp", T: env("TUBE_HEAT", 60) } } : undefined, iterations: env("TUBE_IT", 1500), ...(shaft.length && !process.env.TUBE_NOROT ? { rotors: [{ tris: Float64Array.from(shaft), o: [0, 0, 40] as [number, number, number], d: [0, 0, 1] as [number, number, number], rpm: env("TUBE_ROT", 3000) }] } : {}), tune: JSON.parse(process.env.TUBE_TUNE ?? "{}") },
  p => { if (p.stage === "solve" && (p.iteration < 10 || p.iteration % 25 === 0)) console.log(`${p.iteration} ${p.residual.toExponential(2)}`); });
const tm = res.time;
if (tm) {
  console.log(`time: steps ${tm.steps} dt ${tm.dt.toFixed(4)} hard ${tm.hard} frames ${tm.frames.length} cells ${res.cells} ${(res.ms / 1000).toFixed(1)} s`);
  tm.q.forEach((_, i) => console.log(`opening ${i}: mean ${(tm.qMean[i] * 6e4).toFixed(4)} L/min  ${(tm.qMin[i] * 6e4).toFixed(4)}..${(tm.qMax[i] * 6e4).toFixed(4)}  period ${tm.period[i]?.toFixed(4)} s`));
  if (process.env.TUBE_HIST) console.log(tm.times.map((t, k) => `${t.toFixed(3)} ${tm.q.map(y => (y[k] * 6e4).toFixed(4)).join(" ")} ${tm.p.map(y => y[k].toFixed(4)).join(" ")}`).join("\n"));
} else console.log(JSON.stringify({ ...res, history: undefined, openings: undefined }));
console.log(`Poiseuille ${(8 * mu * L * 1e-3 * Q / (Math.PI * (r * 1e-3) ** 4)).toFixed(4)} Pa`);
