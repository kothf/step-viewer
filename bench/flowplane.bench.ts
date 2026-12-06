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
const doc = c172Doc({ eqn: !!process.env.PL_EQN });
const m = new Modeller(oc);
let t = performance.now();
const r = m.evaluate(doc);
console.log(`build ${((performance.now() - t) / 1000).toFixed(1)} s, statuses ${JSON.stringify(r.statuses ?? r.status ?? "")}`.slice(0, 400));
if (!r.body) throw new Error("no body");
const props = m.props(r.body);
console.log("props", JSON.stringify(props)?.slice(0, 300));
if (process.env.PL_SAVE) writeFileSync(process.env.PL_SAVE, await packPart(doc, "bench"));
const geo = simGeometry(oc, r.body.shape, r.body.faces, 5, 0.2);
console.log(`triangles ${geo.face.length}, box ${geo.lo.map((v: number) => v.toFixed(0))} .. ${geo.hi.map((v: number) => v.toFixed(0))}`);
if (process.env.PL_GEO) process.exit(0);
const S = 16.2, c = 1.49, V = Number(process.env.PL_V ?? 50), rho = 1.225, mu = 1.81e-5;
for (const a of (process.env.PL_A ?? "0,4").split(",").map(Number)) {
  t = performance.now();
  const res = runTunnel({
    tris: geo.tris, lo: geo.lo, hi: geo.hi, wind: { axis: 0, sign: 1 }, up: { axis: 2, sign: 1 }, ground: "none", size: TUNNEL_SIZE,
    symmetry: { axis: 1, at: 0 }, angle: a ? { attack: a, slip: 0 } : undefined, speed: V, rho, mu,
    level: Number(process.env.PL_LEVEL ?? 6), grid: { ...(process.env.PL_WALL ? { wall: Number(process.env.PL_WALL) } : {}), ...(process.env.PL_CELLS ? { cells: Number(process.env.PL_CELLS) } : {}) }, iterations: Number(process.env.PL_IT ?? 1500), area: S, length: c, about: [2050, 0, 600],
  }, p => { if (process.env.PL_LOG && p.stage === "solve" && p.iteration % 100 === 0) console.log(`  ${p.iteration} ${p.residual?.toExponential(2)} cells ${p.cells}`); });
  console.log(`α ${a}: CL ${res.cl.toFixed(3)} CD ${res.cd.toFixed(4)} (p ${res.cdPressure.toFixed(4)} f ${res.cdFriction.toFixed(4)}) Cm ${res.cm?.toFixed?.(3)} cells ${res.cells} it ${res.iterations} conv ${res.converged} retried ${res.retried} y+ ${res.yplus ? res.yplus.max.toFixed(0) + " " + (res.yplus.between * 100).toFixed(0) + "%" : "-"} ${((performance.now() - t) / 1000).toFixed(0)} s`);
}
