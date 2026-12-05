// Fan library: published ratings, P-Q curves, Toolbox parts and the flow opening that uses them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { occ } from "./occ";
import { Modeller } from "../../src/kernel/model";
import { activate } from "../../src/model/configs";
import { refreshExprs } from "../../src/model/params";
import { BLOWER_SIZES, FANS, FAN_SIZES, blowerFrame, fanById, fanCurve, fanFrame } from "../../src/flow/fans";
import { fastenerPart, fastenerSizes, searchFasteners } from "../../src/asm/fasteners";
import { fastenerShape, shapeSvg } from "../../src/asm/toolboxShape";
import { openingCurve, setKind, useFan, type FlowOpening } from "../../src/flow/study";
import { fanRise } from "../../src/flow/run";

const close = (a: number, b: number, tol = 1e-3) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test("fans: ratings in SI, ids unique, curves through the published ends", () => {
  assert.equal(new Set(FANS.map(f => f.id)).size, FANS.length);
  assert.deepEqual(FAN_SIZES, [20, 25, 30, 40, 60, 80, 92, 120, 140, 200]);
  assert.deepEqual(BLOWER_SIZES, [51]);
  const a12 = fanById("Noctua NF-A12x25 PWM")!;
  close(a12.pressure, 2.34 * 9.80665, 1e-3);
  assert.equal(a12.flow, 102.1);
  const delta = fanById("Delta AFB0412HHA-A")!;
  close(delta.flow, 8.15 * 1.699011, 1e-3);
  close(delta.pressure, 0.19 * 249.089, 1e-3);
  for (const f of FANS) {
    const c = fanCurve(f);
    assert.equal(c[0][0], 0); close(c[0][1], f.pressure);
    close(c[c.length - 1][0], f.flow / 3600); assert.equal(c[c.length - 1][1], 0);
    for (let i = 1; i < c.length; i++) assert.ok(c[i][0] > c[i - 1][0] && c[i][1] < c[i - 1][1], f.id);
    assert.ok(f.rpm === null || f.rpm > 0); assert.ok(f.power > 0 && f.thick > 0);
  }
  assert.deepEqual(fanFrame(120).pitch, 105);
  assert.deepEqual(fanFrame(40).pitch, 32);
});

test("fans: a library fan on an opening fills both numbers and its curve drives the solver", () => {
  const o: FlowOpening = { id: "o1", name: "Fan 1", type: "flow", face: "f", at: [0, 0, 0], value: 0 };
  setKind(o, "fanin");
  useFan(o, "Noctua NF-A8 PWM");
  assert.equal(o.fan, "Noctua NF-A8 PWM");
  close(o.value, 2.37 * 9.80665);
  close(o.flow!, 55.5 / 3600);
  const c = openingCurve(o);
  assert.equal(c.length, 11);
  close(fanRise(c, 0), o.value);
  close(fanRise(c, o.flow! / 2), 0.43 * o.value, 1e-2);
  // typed by hand again: the straight line
  useFan(o, null);
  assert.equal(o.fan, undefined);
  assert.equal(openingCurve(o).length, 2);
  // another kind drops the fan
  useFan(o, "Noctua NF-A8 PWM"); setKind(o, "inflow");
  assert.equal(o.fan, undefined);
});

test("fans: Toolbox parts build, switch models and find by name", async () => {
  assert.deepEqual(searchFasteners("noctua").map(f => f.kind).slice(0, 1), ["fan40"]);
  assert.ok(searchFasteners("nf-a12x25").some(f => f.kind === "fan120"));
  assert.ok(fastenerSizes("fan120").includes("Noctua NF-A12x25 PWM"));
  const m = new Modeller(await occ());
  for (const sz of FAN_SIZES) {
    const id = fastenerSizes(`fan${sz}`)[0], pd = fastenerPart(`fan${sz}`, id);
    const r = m.evaluate(pd);
    assert.ok(r.statuses.every(s => s.ok), `${id} ${JSON.stringify(r.statuses)}`);
    const f = fanById(id)!, fr = fanFrame(sz), v = m.props(r.body!).volume;
    // frame less bore and holes, plus hub; spokes are small
    const box = sz * sz * f.thick, bore = Math.PI * fr.bore ** 2 / 4 * f.thick, hub = Math.PI * fr.hub ** 2 / 4 * f.thick;
    assert.ok(v > box - bore + hub * 0.9 - 4 * Math.PI * fr.hole ** 2 / 4 * f.thick && v < box - bore + hub * 1.6, `${id} ${v}`);
    assert.equal(pd.props?.custom?.Model, f.model);
    const svg = shapeSvg(fastenerShape(`fan${sz}`, id), { w: 200, h: 120, dims: true });
    assert.ok(svg.startsWith("<svg") && !svg.includes("NaN"));
  }
  const pd = fastenerPart("fan120", "Noctua NF-A12x15 PWM");
  activate(pd, "Noctua NF-A12x25 PWM");
  refreshExprs(pd);
  const r = m.evaluate(pd);
  assert.ok(r.statuses.every(s => s.ok));
  const b = m.props(r.body!);
  assert.ok(b.volume > 0);
});

test("fans: DIY models and radial blowers", async () => {
  const a4 = fanById("Noctua NF-A4x20 PWM")!;
  assert.equal(a4.thick, 20); close(a4.pressure, 2.26 * 9.80665);
  const bl = fanById("Delta BFB0512HH-F00")!;
  assert.equal(bl.kind, "blower"); close(bl.pressure, 0.866 * 249.089); close(bl.flow, 4.6 * 1.699011);
  // a blower holds its pressure longer than an axial fan of the same end points
  const ax = fanCurve({ flow: bl.flow, pressure: bl.pressure }), bc = fanCurve(bl);
  assert.ok(bc[5][1] > ax[5][1] * 1.3);
  assert.ok(!searchFasteners("bfb0512").every(f => f.kind !== "blower51"));
  assert.ok(fastenerSizes("blower51").includes("Sunon MF50151VX-1B00U-A99"));
  assert.ok(!fastenerSizes("fan40").some(id => fanById(id)?.kind));
  const m = new Modeller(await occ()), g = blowerFrame(51);
  for (const id of fastenerSizes("blower51")) {
    const pd = fastenerPart("blower51", id), r = m.evaluate(pd), f = fanById(id)!;
    assert.ok(r.statuses.every(s => s.ok), `${id} ${JSON.stringify(r.statuses)}`);
    const v = m.props(r.body!).volume, box = 51 * 51 * f.thick, cav = Math.PI * (51 - 2 * g.wall) ** 2 / 4 * (f.thick - 2 * g.wall);
    // the box less the scroll, less a little for inlet and outlet
    assert.ok(v < box - cav && v > box - cav - Math.PI * g.inlet ** 2 / 4 * g.wall - g.outW * g.outH * 26, `${id} ${v}`);
    assert.equal(pd.props?.custom?.Model, f.model);
    const svg = shapeSvg(fastenerShape("blower51", id), { w: 200, h: 120, dims: true });
    assert.ok(svg.startsWith("<svg") && !svg.includes("NaN"));
  }
  const o: FlowOpening = { id: "o1", name: "Fan 1", type: "flow", face: "f", at: [0, 0, 0], value: 0 };
  setKind(o, "fanout"); useFan(o, "Delta BFB0524HH-F00");
  close(openingCurve(o)[5][1], 0.66 * o.value, 1e-2);
});
