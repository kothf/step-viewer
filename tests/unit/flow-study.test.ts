import { test } from "node:test";
import assert from "node:assert/strict";
import { FLUIDS, defaultKind, formatOpeningValue, formatVolume, kindOf, newFlowSetup, nextOpening, openingSummary, openingsProblem, parseOpeningValue, parseVent, plateLoss, reynolds, setKind, shownOpening, nextWallItem, wallItems, parseRpm, nextRotor, type FlowOpening } from "../../src/flow/study";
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

test("sweep: values from–to–step, the study of one run, problems and the CSV", async () => {
  const { sweepValues, sweepStudy, sweepProblem, sweepCsv, sweepChartSvg, newTunnelSetup } = await import("../../src/flow/study");
  assert.deepEqual(sweepValues({ what: "attack", from: 0, to: 10, step: 2.5 }), [0, 2.5, 5, 7.5, 10]);
  assert.deepEqual(sweepValues({ what: "slip", from: 10, to: -10, step: 10 }), [10, 0, -10]);
  assert.deepEqual(sweepValues({ what: "speed", from: 5, to: 12, step: 5 }), [5, 10]);
  assert.deepEqual(sweepValues({ what: "speed", from: 0.1, to: 0.3, step: 0.1 }), [0.1, 0.2, 0.3]);
  assert.deepEqual(sweepValues({ what: "speed", from: 5, to: 12, step: 0 }), []);
  const tn = newTunnelSetup().tunnel!;
  tn.angle = { attack: 3, slip: 4 };
  tn.sweep = { what: "attack", from: 0, to: 10, step: 2.5 };
  const one = sweepStudy(tn, 7.5);
  assert.deepEqual(one.angle, { attack: 7.5, slip: 4 });
  assert.equal(one.sweep, undefined);
  assert.equal(sweepProblem(tn), "");
  assert.equal(sweepProblem({ ...tn, ground: "fixed" }), "ground");
  assert.equal(sweepProblem({ ...tn, sweep: { ...tn.sweep, to: 60, step: 10 } }), "range");
  assert.equal(sweepProblem({ ...tn, sweep: { ...tn.sweep, step: 0.1 } }), "many");
  assert.equal(sweepProblem({ ...tn, sweep: { ...tn.sweep, step: 20 } }), "one");
  assert.equal(sweepProblem({ ...tn, sweep: { ...tn.sweep, step: 0 } }), "step");
  assert.equal(sweepProblem({ ...tn, sweep: { what: "speed", from: 0, to: 10, step: 5 } }), "speed");
  const side = [0, 1, 2].find(a => a !== tn.wind.axis && a !== tn.up.axis)!;
  assert.equal(sweepProblem({ ...tn, angle: undefined, symmetry: { axis: side, at: 0 }, sweep: { what: "slip", from: 0, to: 10, step: 5 } }), "symmetry");
  assert.equal(sweepProblem({ ...tn, angle: undefined, symmetry: { axis: side, at: 0 } }), "");
  const sp = sweepStudy({ ...tn, text: "36 km/h", sweep: { what: "speed", from: 5, to: 10, step: 5 } }, 5);
  assert.equal(sp.speed, 5); assert.equal(sp.text, undefined);
  const rows = [0, 5].map(v => ({ v, cd: 1 + v / 10, cl: v / 20, cs: 0, cm: -0.01, drag: 2, lift: 1, side: 0, re: 12345.6, converged: v === 0 }));
  const csv = sweepCsv("attack", rows).trim().split("\n");
  assert.equal(csv[0], "angle_of_attack_deg,Cd,Cl,Cs,Cm_pitch,drag_N,lift_N,side_N,Re,settled");
  assert.equal(csv[2], "5,1.5,0.25,0,-0.01,2,1,0,12346,no");
  const svg = sweepChartSvg(rows.map(r => r.v), [{ name: "Cd", v: rows.map(r => r.cd), color: "#e03131" }], "Coefficients");
  assert.ok(svg.includes("<polyline") && (svg.match(/<circle/g) ?? []).length === 2 && !svg.includes("NaN"));
});

test("moment centre: a moment moves with the point it is taken about, and so does a sweep's pitch coefficient", async () => {
  const { momentAt, momentCentre, parsePoint, sweepAbout } = await import("../../src/flow/study");
  // a force of 10 N along +Z at the point (100, 0, 0) mm: no moment about that point, −1 N·m about Y at the origin
  const m = momentAt([0, 0, 10], [0, 0, 0], [100, 0, 0], [0, 0, 0]);
  assert.ok(Math.abs(m[0]) < 1e-12 && Math.abs(m[1] + 1) < 1e-12 && Math.abs(m[2]) < 1e-12, String(m));
  // and back again
  const b = momentAt([0, 0, 10], m, [0, 0, 0], [100, 0, 0]);
  assert.ok(b.every(x => Math.abs(x) < 1e-12));
  assert.deepEqual(momentCentre({}, [0, 0, 0], [10, 20, 30]), [5, 10, 15]);
  assert.deepEqual(momentCentre({ about: "origin" }, [1, 1, 1], [2, 2, 2]), [0, 0, 0]);
  assert.deepEqual(momentCentre({ about: [1, 2, 3] }, [0, 0, 0], [9, 9, 9]), [1, 2, 3]);
  assert.deepEqual(parsePoint("25, 0, -3.5"), [25, 0, -3.5]);
  assert.deepEqual(parsePoint("25;0,5;1 mm"), [25, 0.5, 1]);
  assert.deepEqual(parsePoint("1 2 3"), [1, 2, 3]);
  assert.equal(parsePoint("1, 2"), null);
  assert.equal(parsePoint("a, b, c"), null);
  const row = { v: 0, cd: 0, cl: 0, cs: 0, cm: 0, drag: 0, lift: 10, side: 0, re: 1, converged: true, pm: { f: [0, 0, 10], m: [0, 0, 0], s: [0, 1, 0], at: [100, 0, 0], k: 0.5 } };
  assert.ok(Math.abs(sweepAbout([row], [0, 0, 0])[0].cm + 0.5) < 1e-12);
  assert.equal(sweepAbout([{ ...row, pm: undefined }], [0, 0, 0])[0].cm, 0);
});

test("flow study: fans and vents as openings", () => {
  const op = (id: string, o: Partial<FlowOpening>): FlowOpening => ({ id, name: id, type: "flow", face: "f", at: [0, 0, 0], value: 0, ...o });
  const fan = op("o1", { type: "fan", value: 40, flow: 60 / 3600 }), vent = op("o2", { type: "vent", value: plateLoss(0.5), text: "50 %" });
  assert.equal(kindOf(fan), "fanin");
  assert.equal(kindOf({ type: "fan", out: true }), "fanout");
  assert.equal(kindOf(vent), "vent");
  // a fan drives the flow through a vent or an open outlet; a fan needs both of its numbers
  assert.equal(openingsProblem([fan, vent]), null);
  assert.equal(openingsProblem([fan, op("o3", { type: "pressure" })]), null);
  assert.equal(openingsProblem([op("o1", { type: "fan", value: 40 }), vent])?.code, "E-FL-VALUE");
  // a vent and an open outlet: nothing drives the flow
  assert.equal(openingsProblem([vent, op("o3", { type: "pressure" })])?.code, "E-FL-OPENINGS");
  // the open share in per cent, or the coefficient itself
  assert.ok(Math.abs(parseVent("50 %")! - plateLoss(0.5)) < 1e-12);
  assert.ok(Math.abs(parseVent("50")! - plateLoss(0.5)) < 1e-12);
  assert.equal(parseVent("K 4"), 4);
  assert.equal(parseVent("k=2,5"), 2.5);
  assert.equal(parseVent("100"), 0);
  assert.equal(parseVent("0"), null);
  assert.equal(parseVent("150"), null);
  assert.equal(parseVent("half"), null);
  // half open: about 4 dynamic pressures (Idelchik's thin plate)
  assert.ok(plateLoss(0.5) > 3.5 && plateLoss(0.5) < 4.5, String(plateLoss(0.5)));
  assert.deepEqual(openingSummary(vent), { key: "vent, {v} open", value: "50 %" });
  assert.equal(openingSummary(fan).key, "fan in, {v}");
  // a new opening after a fan blowing in is an outlet
  assert.equal(defaultKind([fan]), "pressure");
  // changing a fan to another kind drops its flow
  const c = { ...fan }; setKind(c, "pressure");
  assert.equal(c.flow, undefined);
});

test("flow study: wall items name each solver triangle by its face, the first item holding a face wins", () => {
  const items = [
    { id: "w1", name: "Hot", faces: ["a", "c"], kind: "temp" as const, value: 80 },
    { id: "w2", name: "Heater", faces: ["c", "b"], kind: "power" as const, value: 5 },
  ];
  const r = wallItems(items, { face: Int32Array.from([0, 1, 2, -1, 3]), names: ["a", "b", "c", "d"] });
  assert.deepEqual(Array.from(r.tri), [0, 1, 0, -1, -1]);
  assert.deepEqual(r.conds, [{ kind: "temp", value: 80 }, { kind: "power", value: 5 }]);
  assert.deepEqual(nextWallItem(items), { id: "w3", n: 3 });
});

test("flow study: rotating body speeds in rpm, rad/s or Hz, ids that follow", () => {
  assert.equal(parseRpm("1500"), 1500);
  assert.equal(parseRpm("-1500 rpm"), -1500);
  assert.equal(parseRpm("3000 об/мин"), 3000);
  assert.ok(Math.abs(parseRpm("10 Hz")! - 600) < 1e-9);
  assert.ok(Math.abs(parseRpm("6.283185307 rad/s")! - 60) < 1e-6);
  assert.equal(parseRpm("0"), null);
  assert.equal(parseRpm("fast"), null);
  const a = nextRotor([]), b = nextRotor([{ id: a.id, name: "x", body: "k", axis: 2, rpm: 1 }]);
  assert.equal(a.id, "r1"); assert.equal(b.id, "r2");
});
