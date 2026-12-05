// Natural convection in a closed enclosure (FR-FHT-003): a hollow box, one inner side warm, the opposite cool, the rest insulated, gravity down −Z.
import { boxTris } from "../src/flow/cases";
import { runFlow } from "../src/flow/run";
const S = +(process.env.BOX_S ?? 100), W = 10, dT = +(process.env.BOX_DT ?? 20), level = +(process.env.BOX_LEVEL ?? 3);
const outer = boxTris([-W, -W, -W], [S + W, S + W, S + W]), inner = boxTris([0, 0, 0], [S, S, S]);
// the cavity's faces face into it: the inner box wound the other way
const inv = new Float64Array(inner.length);
for (let t = 0; t < inner.length / 9; t++) for (let v = 0; v < 3; v++) for (let q = 0; q < 3; q++) inv[9 * t + 3 * v + q] = inner[9 * t + 3 * [0, 2, 1][v] + q];
const tris = new Float64Array(outer.length + inv.length); tris.set(outer); tris.set(inv, outer.length);
const nt = tris.length / 9, tri = new Int32Array(nt).fill(-1);
for (let t = outer.length / 9; t < nt; t++) { const x = [0, 3, 6].map(v => tris[9 * t + v]); if (x.every(v => v === 0)) tri[t] = 0; if (x.every(v => v === S)) tri[t] = 1; }
const rho = 1.204, mu = 1.81e-5, cp = 1005, k = 0.0257, beta = process.env.BOX_BETA ? +process.env.BOX_BETA : 1 / 293;
const t0 = performance.now();
const r = runFlow({ tris, lo: [-W, -W, -W], hi: [S + W, S + W, S + W], lids: [], seeds: [[S / 2, S / 2, S / 2]], openings: [], rho, mu, level, tune: JSON.parse(process.env.BOX_TUNE ?? "{}"), iterations: +(process.env.BOX_IT ?? 1500),
  heat: { cp, k, inlet: 20, beta, g: [0, 0, -9.81], items: { tri, conds: [{ kind: "temp", value: 20 + dT / 2 }, { kind: "temp", value: 20 - dT / 2 }] } } }, p => { if (p.stage === "solve" && p.iteration % 200 === 0) console.log(p.iteration, p.residual.toExponential(2)); });
const L = S * 1e-3, nu = mu / rho, al = k / (rho * cp), Ra = 9.81 * beta * dT * L ** 3 / (nu * al);
// the warm wall's heat over conduction across the gap
const q = r.heat!.walls, hot = r.heat!.items![0], cold = r.heat!.items![1], Nu = hot * L / (k * dT * L * L);
console.log(`Ra ${Ra.toExponential(2)}, cells ${r.cells}, it ${r.iterations} conv ${r.converged}, walls ${q.toFixed(4)} W, warm ${hot.toFixed(4)} cool ${cold.toFixed(4)} W, Nu ${Nu.toFixed(3)}, tmin ${r.heat!.tmin.toFixed(2)} tmax ${r.heat!.tmax.toFixed(2)}, vmax ${r.maxSpeed.toFixed(4)} m/s, ${(performance.now() - t0) / 1000 | 0} s`);
