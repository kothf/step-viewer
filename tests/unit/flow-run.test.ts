// Flow analysis: a study's solve (src/flow/run.ts) on a tube made of triangles: conditions of every kind, the
// numbers at the openings against Poiseuille's law.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lidAt } from "../../src/flow/lids";
import { fanRise, fineBoxes, plateLoss, runFlow, type RunOpening } from "../../src/flow/run";

/** A tube along z: outer radius R, bore r, length L (mm); faces 0 = bore, 1 = outside, 2 = bottom ring, 3 = top ring. */
function tube(R: number, r: number, L: number, n = 48) {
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
  return { tris: Float64Array.from(t), face: Int32Array.from(f), lo: [-R, -R, 0], hi: [R, R, L] };
}

const R = 10, r = 6, L = 80, rho = 998, mu = 1e-3;
const g = tube(R, r, L), size = Math.hypot(2 * R, 2 * R, L);
const top = lidAt(g.tris, g.face, 3, [8, 0, L], size)!, bottom = lidAt(g.tris, g.face, 2, [8, 0, 0], size)!;
const base = { tris: g.tris, lo: g.lo, hi: g.hi, lids: [top, bottom], rho, mu, level: 3 };
const U = 50 * mu / (rho * 2 * r * 1e-3), A = Math.PI * (r * 1e-3) ** 2, Q = U * A;
/** Poiseuille's drop over the whole tube (the entry length adds to it). */
const exact = 8 * mu * (L * 1e-3) * Q / (Math.PI * (r * 1e-3) ** 4);

test("lids found on the triangle tube", () => {
  assert.ok(top && bottom);
  assert.ok(Math.abs(top.r - r) < 0.1 && top.n[2] > 0.99 && bottom.n[2] < -0.99);
});

test("flow rate in, open outlet: flow leaves through the outlet, the drop is Poiseuille's plus the entry", () => {
  const ops: RunOpening[] = [{ type: "flow", value: Q }, { type: "pressure", value: 0 }];
  let grid = 0, its = 0, last = 0;
  const res = runFlow({ ...base, openings: ops }, p => { if (p.stage === "grid") grid++; else { its++; last = p.done; } });
  console.log(`flow in: ${res.cells} cells, ${res.iterations} iterations, drop ${res.drop?.toFixed(4)} Pa (Poiseuille ${exact.toFixed(4)}), max ${res.maxSpeed.toFixed(4)} m/s (2U ${(2 * U).toFixed(4)})`);
  assert.ok(res.converged && !res.turbulent && grid === 1 && its === res.iterations && last > 0.95);
  assert.ok(Math.abs(res.openings[0].q / Q - 1) < 1e-6 && Math.abs(res.openings[1].q / Q + 1) < 0.01, JSON.stringify(res.openings));
  assert.ok(res.drop! > 0.9 * exact && res.drop! < 2.2 * exact, `drop ${res.drop} against ${exact}`);
  assert.ok(res.maxSpeed > 1.5 * U && res.maxSpeed < 2.2 * U);
  assert.ok(Math.abs(res.re - 50) < 3);
});

test("smaller cells about a small heat-making body: sizes, the cell budget, bodies left under two cells", () => {
  const diode = { lo: [0, 0, 0], hi: [2.7, 2.7, 5] }, tab = { lo: [0, 0, 0], hi: [10, 1.3, 15] }, big = { lo: [0, 0, 0], hi: [60, 50, 40] };
  // wall cells of 7.5 mm: the transformer has 4 across already, the tab (10 mm wide) and the diode get smaller ones
  const f = fineBoxes([diode, tab, big], 15, 1e5);
  // each small part: its own box, then one of cells twice the size reaching further (the air between neighbours)
  assert.equal(f.boxes.length, 4);
  assert.equal(f.parts, 2);
  assert.ok(Math.abs(f.boxes[0].size - 15 / 32) < 1e-9 && Math.abs(f.boxes[1].size - 15 / 16) < 1e-9 && f.boxes[1].pad > f.boxes[0].pad && Math.abs(f.boxes[2].size - 15 / 8) < 1e-9 && Math.abs(f.boxes[3].size - 15 / 4) < 1e-9, JSON.stringify(f.boxes));
  assert.equal(f.short, 0);
  assert.ok(Math.abs(f.size - 15 / 32) < 1e-9);
  // a budget of a few cells: sizes grow, and the diode is then under two cells across
  const tight = fineBoxes([diode, tab], 15, 40);
  assert.ok(tight.boxes.every(b => b.size > 15 / 32) && tight.short >= 1, JSON.stringify(tight));
  // in a solve: more cells, the same flow
  const ops: RunOpening[] = [{ type: "flow", value: Q }, { type: "pressure", value: 0 }];
  const plain = runFlow({ ...base, openings: ops }), fine = runFlow({ ...base, openings: ops, heated: [{ lo: [4.5, -0.5, 38], hi: [6.5, 0.5, 42] }] });
  console.log(`fine cells: ${plain.cells} -> ${fine.cells} cells, smallest ${fine.fine?.size}, drop ${plain.drop} -> ${fine.drop}`);
  assert.equal(plain.fine, undefined);
  assert.ok(fine.fine && fine.fine.parts === 1 && fine.fine.short === 0 && Math.abs(fine.fine.size / (fine.h / 8) - 1) < 1e-9, JSON.stringify(fine.fine));
  assert.ok(fine.cells > plain.cells + 50 && fine.cells < plain.cells * 4);
  assert.ok(fine.converged && Math.abs(fine.drop! / plain.drop! - 1) < 0.05, `${fine.drop} ${plain.drop}`);
});

test("two pressures: the flow runs from the higher to the lower", () => {
  const res = runFlow({ ...base, openings: [{ type: "pressure", value: 0 }, { type: "pressure", value: 1.5 * exact }] });
  console.log(`pressures: ${res.iterations} iterations, q ${res.openings.map(o => (o.q / Q).toFixed(3))} of Q, drop ${res.drop?.toFixed(4)}`);
  assert.ok(res.converged);
  assert.ok(res.openings[1].q > 0 && res.openings[0].q < 0 && Math.abs(res.openings[0].q + res.openings[1].q) < 0.02 * res.qin);
  assert.ok(res.qin > 1.1 * Q && res.qin < 1.8 * Q, `q ${res.qin} against ${Q}`);
  // the other way round (a cell the upper opening cuts in half had its middle on the plane: the flow in there ran away)
  const back = runFlow({ ...base, openings: [{ type: "pressure", value: 1.5 * exact }, { type: "pressure", value: 0 }] });
  assert.ok(back.converged && Math.abs(back.openings[0].q / res.qin - 1) < 0.02, `back ${back.openings[0].q} against ${res.qin}`);
});

test("velocity in, flow rate out: balanced flows with no pressure opening", () => {
  const res = runFlow({ ...base, openings: [{ type: "flow", out: true, value: Q }, { type: "velocity", value: U }] });
  console.log(`fixed both: ${res.iterations} iterations, q ${res.openings.map(o => (o.q / Q).toFixed(3))} of Q, drop ${res.drop?.toFixed(4)}`);
  assert.ok(res.converged);
  assert.ok(Math.abs(res.openings[0].q / Q + 1) < 0.01 && Math.abs(res.openings[1].q / Q - 1) < 0.05);
  assert.ok(res.drop! > 0.9 * exact && res.drop! < 2.2 * exact);
});

test("stopping and a missing lid", () => {
  const res = runFlow({ ...base, openings: [{ type: "flow", value: Q }, { type: "pressure", value: 0 }] }, p => p.stage !== "solve" || p.iteration < 5);
  assert.ok(!res.converged && res.iterations <= 6);
  assert.throws(() => runFlow({ ...base, lids: [top], openings: [{ type: "flow", value: Q }] }), /E-FL-LEAK/);
});

test("water near Reynolds 2,000 on cube cells settles (it went to infinity with the wall formula that reads a point further in)", () => {
  const U2 = 2000 * mu / (rho * 2 * r * 1e-3), Q2 = U2 * A;
  const res = runFlow({ ...base, level: 4, openings: [{ type: "flow", value: Q2 }, { type: "pressure", value: 0 }] });
  const fd = 8 * mu * (L * 1e-3) * Q2 / (Math.PI * (r * 1e-3) ** 4);
  console.log(`Re 2000: ${res.cells} cells, ${res.iterations} iterations, drop ${res.drop?.toFixed(3)} Pa (developed ${fd.toFixed(3)}), max ${(res.maxSpeed / U2).toFixed(2)} U`);
  assert.ok(res.converged && !res.turbulent && res.iterations < 300);
  assert.ok(Math.abs(res.openings[1].q / Q2 + 1) < 0.01);
  // the entry length is far longer than the tube: the drop is above the developed one, the core barely faster than the mean
  assert.ok(res.drop! > fd && res.drop! < 8 * fd, `drop ${res.drop} against ${fd}`);
  assert.ok(res.maxSpeed > U2 && res.maxSpeed < 1.6 * U2);
});

test("heat in the flow: the walls' watts warm the water by P / (ρ cp Q); walls held warm give what the flow carries off", () => {
  const ops: RunOpening[] = [{ type: "flow", value: Q }, { type: "pressure", value: 0 }], cp = 4182, k = 0.598;
  const P = 0.5, a = runFlow({ ...base, openings: ops, heat: { cp, k, inlet: 20, walls: { kind: "power", P } } });
  const rise = P / (rho * cp * Q);
  console.log(`heated tube: out ${a.openings[1].t?.toFixed(3)} °C (20 + ${rise.toFixed(3)}), walls ${a.heat?.walls.toFixed(4)} W, carried ${a.heat?.carried.toFixed(4)} W, ${a.heat?.tmin.toFixed(2)} to ${a.heat?.tmax.toFixed(2)} °C, ${a.iterations} iterations`);
  assert.ok(a.converged && a.heat);
  assert.ok(Math.abs(a.heat.walls / P - 1) < 1e-9 && Math.abs(a.heat.carried / P - 1) < 0.01, JSON.stringify(a.heat));
  assert.ok(Math.abs(a.openings[0].t! - 20) < 1e-9 && Math.abs((a.openings[1].t! - 20) / rise - 1) < 0.01);
  assert.ok(a.heat.tmin > 19.99 && a.heat.tmax > 20 + rise);
  const b = runFlow({ ...base, openings: ops, heat: { cp, k, inlet: 20, walls: { kind: "temp", T: 60 } } });
  console.log(`warm walls: ${b.heat?.tmin} to ${b.heat?.tmax}, out ${b.openings[1].t?.toFixed(2)} °C, walls ${b.heat?.walls.toFixed(3)} W, carried ${b.heat?.carried.toFixed(3)} W`);
  assert.ok(b.converged && b.heat && b.heat.walls > 0 && Math.abs(b.heat.carried / b.heat.walls - 1) < 0.01);
  // Graetz: Nu about 5.9 over this length, so the water leaves at 60 − 40·exp(−Nu k π L / (ρ cp Q)) = 34.5 °C
  assert.ok(Math.abs(b.openings[1].t! - 34.5) < 1 && b.heat.tmax <= 60.001 && b.heat.tmin > 19.4, `${b.heat.tmin} to ${b.heat.tmax}`);
  // forty times the flow (Reynolds 2,000): the water never gets warmer than the walls (cut cells read 61.9 °C)
  const f = runFlow({ ...base, openings: [{ type: "flow", value: 40 * Q }, { type: "pressure", value: 0 }], heat: { cp, k, inlet: 20, walls: { kind: "temp", T: 60 } } });
  console.log(`warm walls, fast: ${f.heat?.tmin} to ${f.heat?.tmax}, walls ${f.heat?.walls.toFixed(2)} W, carried ${f.heat?.carried.toFixed(2)} W, ${f.iterations} iterations`);
  assert.ok(f.heat && f.heat.tmax <= 60.001 && f.heat.tmin > 19.99 && Math.abs(f.heat.carried / f.heat.walls - 1) < 0.02, JSON.stringify(f.heat));
  // the same flow drawn out of the outlet (a given outflow) instead: the fluid leaves with its own temperature
  const c = runFlow({ ...base, openings: [{ type: "pressure", value: 0 }, { type: "flow", out: true, value: Q }], heat: { cp, k, inlet: 20, walls: { kind: "power", P } } });
  assert.ok(c.converged && Math.abs((c.openings[1].t! - 20) / rise - 1) < 0.02, `drawn out at ${c.openings[1].t}`);
});

test("a fan blowing in and a vent out: the flow sits on the fan curve and the vent's loss (AT-FL3-4, AT-FL3-5)", () => {
  const K = 10, P0 = 0.4, Qmax = 2 * Q;
  const ops: RunOpening[] = [{ type: "fan", value: 0, curve: [[0, P0], [Qmax, 0]] }, { type: "vent", value: 0, loss: K }];
  const res = runFlow({ ...base, openings: ops, iterations: 3000 });
  const q = res.openings[0].q, a0 = res.openings[0].area, a1 = res.openings[1].area;
  const rise = fanRise(ops[0].curve!, q), loss = K * 0.5 * rho * (q / a1) ** 2;
  // the pressure the fan makes less the vent's loss is what drives the tube: the same two pressures set by hand
  // move the same flow
  // (fluid entering through a pressure opening starts from rest and loses its dynamic pressure there; a fan's
  // pressure is the static one at its discharge, so that much is added to compare like with like)
  const plain = runFlow({ ...base, openings: [{ type: "pressure", value: rise - loss + 0.5 * rho * (q / a0) ** 2 }, { type: "pressure", value: 0 }], iterations: 3000 });
  console.log(`fan + vent: ${res.iterations} iterations (${res.converged}), q ${(q / Q).toFixed(3)} Q, fan rise ${rise.toFixed(4)} Pa, vent loss ${loss.toFixed(4)} Pa, the tube alone under ${(rise - loss).toFixed(4)} Pa ${(plain.openings[0].q / Q).toFixed(3)} Q, areas ${a0.toExponential(3)} ${a1.toExponential(3)}`);
  assert.ok(res.converged);
  assert.ok(q > 0.5 * Q && q < 1.9 * Q, "flow between the ends of the curve");
  assert.ok(Math.abs(res.openings[1].q + q) < 1e-3 * q, "what the fan brings leaves through the vent");
  assert.ok(loss > 0.1 * rise && Math.abs(plain.openings[0].q / q - 1) < 0.03, `tube alone ${plain.openings[0].q} against ${q}`);
  // an exhaust fan with the same curve at the other end moves the same flow the other way round
  const back = runFlow({ ...base, openings: [{ type: "vent", value: 0, loss: K }, { type: "fan", out: true, value: 0, curve: [[0, P0], [Qmax, 0]] }], iterations: 3000 });
  console.log(`exhaust fan: q ${(back.openings[1].q / Q).toFixed(3)} Q`);
  assert.ok(Math.abs(back.openings[1].q + q) < 0.03 * q);
});

test("air blown in by a fan through an opening that leaves a thin layer of cells, a grille out: settles either way round", () => {
  // the hands-on case of 1.831.0: bore 20 mm, 80 mm long, 3 Pa / 20 L/min, a grille 40 % open; the fan end's
  // plane left a layer 0.18 cell thick and the solve ran away
  const g2 = tube(15, 10, 80, 64), s2 = Math.hypot(30, 30, 80), air = { rho: 1.204, mu: 1.825e-5 };
  const lids = [lidAt(g2.tris, g2.face, 3, [12.5, 0, 80], s2)!, lidAt(g2.tris, g2.face, 2, [12.5, 0, 0], s2)!];
  const K = plateLoss(0.4), Qm = 20e-3 / 60, cv: [number, number][] = [[0, 3], [Qm, 0]];
  const b2 = { tris: g2.tris, lo: g2.lo, hi: g2.hi, lids, ...air, level: 3, iterations: 600 };
  const blow = runFlow({ ...b2, openings: [{ type: "fan", value: 0, curve: cv }, { type: "vent", value: 0, loss: K }] });
  const draw = runFlow({ ...b2, openings: [{ type: "fan", out: true, value: 0, curve: cv }, { type: "vent", value: 0, loss: K }] });
  const drive = runFlow({ ...b2, openings: [{ type: "pressure", value: 3 }, { type: "vent", value: 0, loss: K }] });
  console.log(`air fan: in ${blow.iterations} iterations q ${(blow.openings[0].q / Qm).toFixed(3)}, out ${draw.iterations} q ${(draw.openings[0].q / Qm).toFixed(3)}, 3 Pa ${drive.iterations} q ${(drive.openings[0].q / Qm).toFixed(3)} of the free flow`);
  for (const r of [blow, draw, drive]) assert.ok(r.converged && r.iterations < 300 && Math.abs(r.openings[0].q + r.openings[1].q) < 1e-4 * Math.abs(r.openings[0].q), `${r.iterations} ${r.converged}`);
  assert.ok(blow.openings[0].q > 0.4 * Qm && blow.openings[0].q < 0.6 * Qm && draw.openings[0].q < -0.4 * Qm && draw.openings[0].q > -0.6 * Qm);
  // 3 Pa outside, air from rest: one dynamic pressure to get in, K to get out, a little for the tube
  const v = drive.openings[1].q / drive.openings[1].area, dyn = 0.5 * air.rho * v * v;
  assert.ok((1 + K) * dyn < 3 && (1 + K) * dyn > 0.85 * 3, `${(1 + K) * dyn}`);
});

test("fan curve and plate loss", () => {
  const c: [number, number][] = [[0, 100], [1, 80], [2, 0]];
  assert.equal(fanRise(c, -1), 100); assert.equal(fanRise(c, 0.5), 90); assert.equal(fanRise(c, 1.5), 40); assert.equal(fanRise(c, 2.5), -40);
  assert.ok(Math.abs(plateLoss(0.5) - 4) < 0.1 && plateLoss(1) === 0 && plateLoss(0.2) > 40);
});

test("a study stepped in time: a sine inflow comes out at the other end with its period and size (AT-FL4-3)", () => {
  const P = 2, res = runFlow({ ...base, openings: [{ type: "flow", value: Q, pulse: { kind: "sine", amp: 0.5, period: P } }, { type: "pressure", value: 0 }], transient: { end: 3 * P } });
  const tm = res.time!;
  assert.ok(tm && tm.steps === 120, `steps ${tm?.steps}`);
  assert.ok(Math.abs(tm.period[1]! / P - 1) < 0.01, `outlet period ${tm.period[1]}`);
  assert.ok(Math.abs(-tm.qMean[1] / Q - 1) < 0.01, `outlet mean ${tm.qMean[1]}`);
  assert.ok(Math.abs((tm.qMax[1] - tm.qMin[1]) / 2 / (0.5 * Q) - 1) < 0.02, `outlet swing ${tm.qMin[1]}..${tm.qMax[1]}`);
  assert.ok(tm.frames.length > 10 && tm.frames[0] === 0);
});
