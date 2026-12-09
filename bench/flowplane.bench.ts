// Flow analysis: the simplified Cessna 172 of bench/c172.ts in the wind tunnel (half model, symmetry plane), lift and
// drag against the published figures (CL0 0.31, CLα 4.6 to 5.1 per rad, CD0 0.031 with gear and struts).
// node bench/run.mjs bench/flowplane.bench.ts   (PL_A angles "0,4", PL_LEVEL 6, PL_V m/s 50, PL_IT, PL_SAVE file.mcadprt, PL_GEO only build)
import { writeFileSync } from "node:fs";
import { Modeller } from "../src/kernel/model";
import { simGeometry } from "../src/kernel/simgeo";
import { packPart } from "../src/model/file";
import { runTunnel, TUNNEL_SIZE } from "../src/flow/tunnel";
import { c172Doc } from "./c172";
// @ts-expect-error no types
import init from "opencascade.js/dist/node.js";

const oc = await init();
const doc = c172Doc({ eqn: !!process.env.PL_EQN, parts: process.env.PL_PARTS?.split(","), z0: process.env.PL_Z0 ? +process.env.PL_Z0 : undefined });
const m = new Modeller(oc);
let t = performance.now();
const r = m.evaluate(doc);
console.log(`build ${((performance.now() - t) / 1000).toFixed(1)} s, statuses ${JSON.stringify(r.statuses ?? r.status ?? "")}`.slice(0, 400));
if (!r.body) throw new Error("no body");
const props = m.props(r.body);
console.log("props", JSON.stringify(props)?.slice(0, 300));
if (process.env.PL_SAVE) writeFileSync(process.env.PL_SAVE, await packPart(doc, "bench"));
const geo = simGeometry(oc, r.body.shape, r.body.faces, 5, 0.2);
if (process.env.PL_ROT) {
  // the model turned nose up by PL_ROT degrees about y through (2050, 0, 600), instead of tilting the wind
  const th = (+process.env.PL_ROT * Math.PI) / 180, co = Math.cos(th), si = Math.sin(th), T = geo.tris as Float64Array;
  for (let i = 0; i < T.length; i += 3) { const x = T[i] - 2050, z = T[i + 2] - 600; T[i] = 2050 + x * co + z * si; T[i + 2] = 600 - x * si + z * co; }
  for (let a = 0; a < 3; a++) { let lo = Infinity, hi = -Infinity; for (let i = a; i < T.length; i += 3) { lo = Math.min(lo, T[i]); hi = Math.max(hi, T[i]); } geo.lo[a] = lo; geo.hi[a] = hi; }
}
console.log(`triangles ${geo.face.length}, box ${geo.lo.map((v: number) => v.toFixed(0))} .. ${geo.hi.map((v: number) => v.toFixed(0))}`);
if (process.env.PL_TRIS) writeFileSync(process.env.PL_TRIS, Buffer.from(new Float64Array(geo.tris).buffer));
if (process.env.PL_CURVED) {
  // PL_CURVED h (mm): where the curvature rule asks for finer cells at surface cells of that size, by 250 mm of x
  const { curvedSurface } = await import("../src/flow/curved");
  const cs = curvedSurface(geo.tris, +process.env.PL_CURVED), by = new Map<number, number[]>();
  for (let i = 0; i < cs.levels.length; i++) { const k = Math.floor(cs.pts[3 * i] / 250); const e = by.get(k) ?? [0, Infinity, -Infinity, Infinity, -Infinity]; e[0]++; e[1] = Math.min(e[1], cs.pts[3 * i + 1]); e[2] = Math.max(e[2], cs.pts[3 * i + 1]); e[3] = Math.min(e[3], cs.pts[3 * i + 2]); e[4] = Math.max(e[4], cs.pts[3 * i + 2]); by.set(k, e); }
  console.log(`curved points ${cs.levels.length}, least radius ${cs.radius.toFixed(1)}`);
  for (const [k, e] of [...by].sort((p, q) => p[0] - q[0])) console.log(`  x ${k * 250}: ${e[0]} points, y ${e[1].toFixed(0)}..${e[2].toFixed(0)}, z ${e[3].toFixed(0)}..${e[4].toFixed(0)}`);
  process.exit(0);
}
if (process.env.PL_GEO) process.exit(0);
const S = 16.2, c = 1.49, V = Number(process.env.PL_V ?? 50), rho = 1.225, mu = 1.81e-5;
for (const a of (process.env.PL_A ?? "0,4").split(",").map(Number)) {
  t = performance.now();
  const res = runTunnel({
    tris: geo.tris, lo: geo.lo, hi: geo.hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: process.env.PL_SIZE ? { ahead: 3 * +process.env.PL_SIZE, behind: 8 * +process.env.PL_SIZE, side: 3 * +process.env.PL_SIZE, above: 3 * +process.env.PL_SIZE } : TUNNEL_SIZE,
    symmetry: process.env.PL_NOSYM ? undefined : { axis: 1, at: 0 }, angle: a ? { attack: a, slip: 0 } : undefined, speed: V, rho, mu,
    level: Number(process.env.PL_LEVEL ?? 6), grid: { ...(process.env.PL_GRID ? JSON.parse(process.env.PL_GRID) : {}), ...(process.env.PL_WALL ? { wall: Number(process.env.PL_WALL) } : {}), ...(process.env.PL_CELLS ? { cells: Number(process.env.PL_CELLS) } : {}) }, iterations: Number(process.env.PL_IT ?? 1500), area: S, length: c, about: [2050, 0, 600], transition: process.env.PL_TU ? { tu: +process.env.PL_TU } : undefined,
  }, p => { if (process.env.PL_LOG && p.stage === "solve" && p.iteration % 100 === 0) console.log(`  ${p.iteration} ${p.residual?.toExponential(2)} cells ${p.cells}`); }, process.env.PL_DBG ? s => {
    // PL_DBG n: the n fastest cells (where a run that blows up starts): place mm, level, share of the cell that is fluid
    const g = s.mesh, sp = Array.from({ length: g.nc }, (_, c) => Math.hypot(s.u[c], s.v[c], s.w[c])), ix = sp.map((_, c) => c).sort((p, q) => (sp[q] || 1e99) - (sp[p] || 1e99)).slice(0, +process.env.PL_DBG!);
    for (const c of ix) console.log(`  fast ${sp[c].toExponential(2)} at ${[0, 1, 2].map(a => (g.cx[3 * c + a] * 1e3).toFixed(0))} level ${g.level[c]} share ${g.share[c].toFixed(3)} wallD ${(g.wallD[c] * 1e3).toFixed(2)}`);
  } : undefined);
  console.log(`α ${a}: CL ${res.cl.toFixed(3)} CD ${res.cd.toFixed(4)} (p ${res.cdPressure.toFixed(4)} f ${res.cdFriction.toFixed(4)}) Cm ${res.cm?.toFixed?.(3)} cells ${res.cells} it ${res.iterations} conv ${res.converged} retried ${res.retried} y+ ${res.yplus ? res.yplus.max.toFixed(0) + " " + (res.yplus.between * 100).toFixed(0) + "%" : "-"} ${((performance.now() - t) / 1000).toFixed(0)} s`);
}
