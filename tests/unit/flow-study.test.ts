import { test } from "node:test";
import assert from "node:assert/strict";
import { FLUIDS, defaultKind, formatOpeningValue, formatVolume, kindOf, newFlowSetup, nextOpening, openingSummary, openingsProblem, parseOpeningValue, reynolds, setKind, shownOpening, type FlowOpening } from "../../src/flow/study";
import { newStudy } from "../../src/sim/types";

const op = (id: string, o: Partial<FlowOpening>): FlowOpening => ({ id, name: id, type: "flow", face: "f", at: [0, 0, 0], value: 0, ...o });

test("flow study: a new one has water, no openings and the default grid level", () => {
  const st = newStudy([], "flow");
  assert.equal(st.kind, "flow");
  assert.equal(st.flow?.fluid.name, "Water");
  assert.deepEqual(st.flow?.openings, []);
  // the study's fluid is its own copy
  st.flow!.fluid.rho = 1;
  assert.equal(FLUIDS[1].rho, 998.2);
  assert.equal(newFlowSetup(FLUIDS[0]).fluid.gas, true);
});

test("flow study: typed opening values are read in SI units", () => {
  const near = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
  near(parseOpeningValue("2 L/min", "flow"), 2e-3 / 60);
  near(parseOpeningValue("2", "flow"), 2e-3 / 60);
  near(parseOpeningValue("0,5 m3/h", "flow"), 0.5 / 3600);
  near(parseOpeningValue("10 cfm", "flow"), 10 * 4.719474e-4);
  near(parseOpeningValue("1.5", "velocity"), 1.5);
  near(parseOpeningValue("36 km/h", "velocity"), 10);
  near(parseOpeningValue("0.1 bar", "pressure"), 1e4);
  near(parseOpeningValue("-200", "pressure"), -200);
  near(parseOpeningValue("1e3 Pa", "pressure"), 1000);
  assert.equal(parseOpeningValue("2 kPa", "flow"), null);
  assert.equal(parseOpeningValue("fast", "velocity"), null);
  assert.equal(parseOpeningValue("", "flow"), null);
  assert.equal(formatOpeningValue(2e-3 / 60, "flow"), "2 L/min");
  assert.equal(formatOpeningValue(0, "pressure"), "0 Pa");
});

test("flow study: the kinds of opening, their rows and what a new one starts as", () => {
  const o = op("o1", {});
  setKind(o, "outvel");
  assert.equal(o.type, "velocity"); assert.equal(o.out, true); assert.equal(kindOf(o), "outvel");
  setKind(o, "pressure");
  assert.equal(o.out, undefined); assert.equal(kindOf(o), "pressure");
  assert.deepEqual(openingSummary(o), { key: "open to atmosphere (0 Pa)", value: "" });
  assert.deepEqual(openingSummary(op("a", { value: 2e-3 / 60, text: "2 L/min" })), { key: "in, {v}", value: "2 L/min" });
  assert.deepEqual(openingSummary(op("a", { type: "velocity", out: true, value: 3 })), { key: "out, {v}", value: "3 m/s" });
  // an inlet with no size yet shows an empty field, a pressure opening its 0 Pa
  assert.equal(shownOpening(op("a", {})), "");
  assert.equal(shownOpening(op("a", { type: "pressure" })), "0 Pa");
  assert.equal(defaultKind([]), "inflow");
  assert.equal(defaultKind([op("o1", { value: 1 })]), "pressure");
  assert.equal(defaultKind([op("o1", { type: "pressure" })]), "inflow");
  assert.equal(defaultKind([op("o1", { value: 1 })], "invel"), "invel");
  assert.deepEqual(nextOpening([op("o1", {}), op("o3", {})]), { id: "o2", n: 2 });
});

test("flow study: what stops a solve in the openings", () => {
  const inlet = op("o1", { value: 1e-4 }), out = op("o2", { type: "pressure" });
  assert.equal(openingsProblem([inlet, out]), null);
  assert.equal(openingsProblem([])?.code, "E-FL-OPENINGS");
  assert.equal(openingsProblem([inlet])?.code, "E-FL-OPENINGS");
  assert.equal(openingsProblem([op("o1", {}), out])?.code, "E-FL-VALUE");
  // two openings at one pressure: nothing moves; at two pressures the flow runs between them
  assert.equal(openingsProblem([out, op("o3", { type: "pressure" })])?.code, "E-FL-OPENINGS");
  assert.equal(openingsProblem([out, op("o3", { type: "pressure", value: 500 })]), null);
  // only inlets, or only outlets
  assert.match(openingsProblem([inlet, op("o3", { value: 1e-4 })])?.text ?? "", /way out/);
  assert.match(openingsProblem([op("o3", { value: 1e-4, out: true }), op("o4", { value: 1e-4, out: true })])?.text ?? "", /way in/);
  // every flow fixed: they have to add up; velocities need the openings' areas
  assert.equal(openingsProblem([inlet, op("o3", { value: 1e-4, out: true })]), null);
  const off = openingsProblem([inlet, op("o3", { value: 2e-4, out: true })]);
  assert.equal(off?.code, "E-FL-BALANCE");
  assert.equal(off?.params?.in, "6 L/min");
  const vel = op("o3", { type: "velocity", value: 2, out: true });
  assert.equal(openingsProblem([inlet, vel]), null, "no area known: not judged");
  assert.equal(openingsProblem([inlet, vel], () => 0.5e-4), null);
  assert.equal(openingsProblem([inlet, vel], () => 1e-4)?.code, "E-FL-BALANCE");
});

test("flow study: Reynolds number and volumes", () => {
  // water at 1 m/s in a 10 mm bore: about 9 960
  const re = reynolds(FLUIDS[1], 1, Math.PI * 0.005 ** 2);
  assert.ok(Math.abs(re - 998.2 * 0.01 / 1.002e-3) < 1e-6 * re);
  assert.equal(formatVolume(25.1e-6), "25.1 cm³");
  assert.equal(formatVolume(5e-7), "500 mm³");
  assert.equal(formatVolume(2.5e-3), "2.5 L");
});

test("wind tunnel study: air, a wind along +X, typed areas and lengths in SI", async () => {
  const { newTunnelSetup, parseArea, parseLength, formatArea, formatLength, parseDir, dirLabel, soundSpeed, DEFAULT_WIND } = await import("../../src/flow/study");
  const fl = newTunnelSetup();
  assert.equal(fl.type, "tunnel");
  // a symmetry plane: through the origin or the middle of the model's box; not across the wind, not the ground's
  const { symmetryFits, symmetryPlane } = await import("../../src/flow/study");
  const tn0 = { ...fl.tunnel!, symmetry: { axis: 1, at: 0, mid: true } };
  assert.deepEqual(symmetryPlane(tn0, [0, 10, 0], [5, 30, 5]), { axis: 1, at: 20 });
  assert.deepEqual(symmetryPlane({ ...tn0, symmetry: { axis: 1, at: 0 } }, [0, 10, 0], [5, 30, 5]), { axis: 1, at: 0 });
  assert.equal(symmetryPlane({ ...tn0, symmetry: { axis: 0, at: 0 } }, [0, 0, 0], [1, 1, 1]), undefined);
  assert.ok(symmetryFits(tn0, 2) && !symmetryFits({ ...tn0, ground: "fixed" }, tn0.up.axis) && !symmetryFits(tn0, 0));
  assert.equal(fl.fluid.name, "Air");
  assert.deepEqual(fl.openings, []);
  assert.deepEqual(fl.tunnel!.wind, { axis: 0, sign: 1 });
  assert.equal(fl.tunnel!.speed, DEFAULT_WIND);
  assert.equal(fl.tunnel!.ground, "none");
  const near = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), `${a} vs ${b}`);
  near(parseArea("350"), 0.035);
  near(parseArea("350 cm²"), 0.035);
  near(parseArea("2,2 m2"), 2.2);
  near(parseArea("1200 mm2"), 0.0012);
  assert.equal(parseArea("big"), null);
  assert.equal(parseArea("-3"), null);
  near(parseLength("120"), 0.12);
  near(parseLength("4.5 m"), 4.5);
  near(parseLength("12 cm"), 0.12);
  assert.equal(parseLength("0"), null);
  assert.match(formatArea(0.0012), /12 cm²/);
  assert.match(formatLength(0.1), /100 mm/);
  for (const d of ["+X", "-Y", "+Z"]) { const p = parseDir(d)!; assert.ok(p); assert.equal(parseDir(dirLabel(p))!.axis, p.axis); assert.equal(parseDir(dirLabel(p))!.sign, p.sign); }
  assert.equal(parseDir("up"), null);
  assert.ok(Math.abs(soundSpeed(fl.fluid) - 343) < 5);
  assert.ok(soundSpeed({ name: "Water", rho: 998, mu: 1e-3 }) > 1000);
});
