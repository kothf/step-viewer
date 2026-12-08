// Flow analysis (FL3): natural convection in a closed enclosure (docs/FRS-flow.md FR-FHT-003).
import { test } from "node:test";
import assert from "node:assert/strict";
import { boxTris } from "../../src/flow/cases";
import { airSeeds } from "../../src/flow/region";
import { runFlow } from "../../src/flow/run";
import { enclosureProblem, type FlowSetup } from "../../src/flow/study";
import { MeshBody } from "../../src/sim/body";
import { fieldOf, filmValues, type FlowSolution } from "../../src/flow/plots";

/** A hollow cube (mm): cavity 0..S, walls W thick; triangle tags 0 = the cavity's x = 0 side, 1 = its x = S side. */
function hollow(S: number, W = 10) {
  const outer = boxTris([-W, -W, -W], [S + W, S + W, S + W]), inner = boxTris([0, 0, 0], [S, S, S]);
  const inv = new Float64Array(inner.length);
  for (let t = 0; t < inner.length / 9; t++) for (let v = 0; v < 3; v++) for (let q = 0; q < 3; q++) inv[9 * t + 3 * v + q] = inner[9 * t + 3 * [0, 2, 1][v] + q];
  const tris = new Float64Array(outer.length + inv.length); tris.set(outer); tris.set(inv, outer.length);
  const nt = tris.length / 9, tag = new Int32Array(nt).fill(-1);
  for (let t = outer.length / 9; t < nt; t++) { const x = [0, 3, 6].map(v => tris[9 * t + v]); if (x.every(v => v === 0)) tag[t] = 0; if (x.every(v => v === S)) tag[t] = 1; }
  return { tris, tag, lo: [-W, -W, -W], hi: [S + W, S + W, S + W] };
}

const AIR = { rho: 1.204, mu: 1.81e-5, cp: 1005, k: 0.0257 };

function nusselt(S: number, beta: number, level = 4, keep?: (s: FlowSolution) => void) {
  const b = hollow(S), dT = 20;
  const r = runFlow({ tris: b.tris, lo: b.lo, hi: b.hi, lids: [], seeds: [[S / 2, S / 2, S / 2]], openings: [], rho: AIR.rho, mu: AIR.mu, level,
    heat: { cp: AIR.cp, k: AIR.k, inlet: 20, beta, g: [0, 0, -9.81], items: { tri: b.tag, conds: [{ kind: "temp", value: 30 }, { kind: "temp", value: 10 }] } } }, () => {}, keep);
  const L = S * 1e-3, hot = r.heat!.items![0], cold = r.heat!.items![1];
  return { Nu: hot * L / (AIR.k * dT * L * L), hot, cold, r };
}

test("the air of a closed box is found from a click on its outside, and from an inside face seen through a section", () => {
  const S = 40, b = hollow(S), body = new MeshBody(b.tris), size = Math.hypot(S + 20, S + 20, S + 20);
  const inCavity = (p: number[]) => p.every(v => v > 0 && v < S);
  // looking down at the lid from above: the air behind the wall
  const top = airSeeds(body, [S / 2, S / 2, S + 10], [0, 0, -1], size);
  assert.ok(inCavity(top[0]), `behind the lid: ${top[0]}`);
  // the floor of the cavity seen from inside: nothing closed behind it, the air is in front
  const floor = airSeeds(body, [S / 2, S / 2, 0], [0, 0, -1], size);
  assert.equal(floor.length, 1);
  assert.ok(inCavity(floor[0]), `in front of the floor: ${floor[0]}`);
});

test("closed enclosure with no buoyancy: heat crosses the air by conduction (Nu 1 within 3 %)", () => {
  const { Nu, hot, cold } = nusselt(17.5, 0);
  assert.ok(Math.abs(Nu - 1) < 0.03, `Nu ${Nu}`);
  assert.ok(Math.abs(hot + cold) < 0.02 * hot, "what the warm side gives the cool side takes");
});

test("closed enclosure at Ra 1.1e4: the Nusselt number is the 3D cube's 2.18 (Fusegi) within 10 %", () => {
  const { Nu, r } = nusselt(17.5, 1 / 293);
  assert.ok(r.converged, "settles");
  assert.ok(Math.abs(Nu / 2.18 - 1) < 0.1, `Nu ${Nu}`);
});

test("a closed enclosure's study needs heat with gravity and a wall at a set temperature", () => {
  const fl = { type: "internal", fluid: { name: "Air", rho: 1.204, mu: 1.81e-5 }, openings: [], inside: { face: "f", at: [0, 0, 0], n: [0, 0, -1] } } as unknown as FlowSetup;
  assert.equal(enclosureProblem(fl)?.code, "E-FL-ENCLOSED");
  fl.heat = { on: true, inlet: 20, walls: "power", value: 5, down: { axis: 2, sign: -1 } } as FlowSetup["heat"];
  assert.match(enclosureProblem(fl)!.text, /no way out/);
  fl.heat!.walls = "temp";
  assert.equal(enclosureProblem(fl), null);
});

test("films of a closed enclosure: the wall the air warms takes the heat the warm wall gives", () => {
  // the start temperature (20) lies between the walls: the cool wall is below it and still takes its heat
  const S = 17.5;
  let sol: FlowSolution | undefined;
  const { hot, cold } = nusselt(S, 1 / 293, 4, s => { sol = s; });
  const f = fieldOf(sol!), n = 12, each = (S * 1e-3 / n) ** 2, pos: number[] = [], nrm: number[] = [], tw: number[] = [];
  // both walls at once, as a thermal study asks: every face the air touches
  for (const [x, nx, t] of [[0, 1, 30], [S, -1, 10]]) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { pos.push(x * 1e-3, (i + 0.5) * S * 1e-3 / n, (j + 0.5) * S * 1e-3 / n); nrm.push(nx, 0, 0); tw.push(t); }
  const fv = filmValues(f, Float64Array.from(pos), Float64Array.from(nrm), new Float64Array(2 * n * n).fill(each), Float64Array.from(tw));
  let qh = 0, qc = 0;
  for (let i = 0; i < 2 * n * n; i++) { const q = fv.h[i] * (tw[i] - fv.t[i]) * each; if (i < n * n) qh += q; else qc += q; }
  console.log(`enclosure films: warm wall ${qh.toFixed(4)} W (flow ${hot.toFixed(4)}), cool wall ${qc.toFixed(4)} W (flow ${cold.toFixed(4)})`);
  // (edge cells no point leans on keep about 5 % back)
  assert.ok(Math.abs(qh / hot - 1) < 0.06, `${qh} vs ${hot}`);
  assert.ok(Math.abs(qc / cold - 1) < 0.06, `${qc} vs ${cold}`);
});
