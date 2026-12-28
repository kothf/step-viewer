// Macro API, analysis (docs/FRS-scripting.md SC12d, AT-SC12d-1..6): studies set up, solved and read from a macro,
// checked against beam theory and one-dimensional conduction.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { simGeometry } from "../../src/kernel/simgeo";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { solveStudy } from "../../src/script/simSolve";
import { runBuckling, runModal, runStatic, runThermal, runTransient, type PassResult, type RunInput } from "../../src/sim/run";
import { occ } from "./occ";

let modeller: Modeller | null = null;
let solves = 0;
const build = async (doc: PartDoc) => {
  modeller ??= new Modeller(await occ());
  const r = modeller.evaluate(doc);
  const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
  return { r, data };
};
const passes = (input: RunInput): PassResult[] => [...(input.buckling ? runBuckling(input) : input.modal ? runModal(input) : input.thermal?.transient ? runTransient(input) : input.thermal ? runThermal(input) : runStatic(input))];
const host: ScriptHost = {
  async build(doc) {
    const { r, data } = await build(doc);
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller!.props(r.body) : null });
  },
  async solve(doc, study) {
    solves++;
    const { r, data } = await build(doc);
    if (!r.body || !data) throw new Error("No body");
    const oc = await occ(), body = r.body;
    const kernel = {
      async simGeo(lin: number, ang: number) {
        const g = simGeometry(oc, body.shape, body.faces, lin, ang);
        return { geo: { tris: g.tris, face: g.face, names: body.names, lo: g.lo, hi: g.hi }, solids: 1, parts: 1 };
      },
    };
    return solveStudy(doc, study, data, kernel, async input => passes(input));
  },
};
const run = (code: string) => runMacro(code, null, host, () => {});
// A bar 200 long (X) × 20 high (Y) × 10 deep (Z), steel.
const BAR = `const p = mc.newPart("Bar");
p.material = "Steel S235JR";
const s = p.sketch("XY");
const sides = s.rect(0, 0, 200, 20);
const box = p.extrude(s, 10);
const left = box.face(sides[3]), right = box.face(sides[1]);
`;
const val = async (code: string) => {
  const r = await run(BAR + code);
  assert.ok(r.ok, r.error);
  return { v: JSON.parse(r.value!), doc: r.doc! };
};
const E = 210000, I = 10 * 20 ** 3 / 12, L = 200, A = 200;

test("AT-SC12d-1 static cantilever: deflection, reaction and safety factor", async () => {
  const { v, doc } = await val(`
    const st = p.newStudy("static", "Tip load");
    st.fixed(left);
    st.force(right, [0, -100, 0]);
    st.set({ passes: 3 });
    return await p.solve(st);`);
  const theory = 100 * L ** 3 / (3 * E * I);
  assert.equal(v.study, "Tip load");
  assert.equal(v.kind, "static");
  assert.ok(Math.abs(v.maxDisplacement / theory - 1) < 0.08, `${v.maxDisplacement} vs ${theory}`);
  assert.ok(Math.abs(v.reaction[1] - 100) < 1, JSON.stringify(v.reaction));
  assert.ok(v.maxStress > 0 && Math.abs(v.safetyFactor - 235 / v.maxStress) < 1e-6, `${v.maxStress} ${v.safetyFactor}`);
  assert.ok(v.passes >= 2 && v.passes <= 3, String(v.passes));
  // the study stays in the part with its items
  const st = doc.studies!.find(s => s.name === "Tip load")!;
  assert.deepEqual(st.supports.map(s => s.type), ["fixed"]);
  assert.deepEqual(st.loads.map(l => l.type), ["force"]);
});

test("AT-SC12d-2 modal cantilever: first frequency against beam theory, mass", async () => {
  const { v } = await val(`
    const st = p.newStudy("modal");
    st.fixed(left);
    st.set({ modes: 2, passes: 3 });
    return await p.solve(st.name);`);
  // the bar is thinner across Z (10) than Y (20): the first mode bends it across Z
  const rho = 7.85e-9, Iz = 20 * 10 ** 3 / 12, f1 = 1.8751 ** 2 / (2 * Math.PI) * Math.sqrt(E * Iz / (rho * A * L ** 4));
  assert.equal(v.kind, "modal");
  assert.ok(Math.abs(v.frequencies[0] / f1 - 1) < 0.05, `${v.frequencies[0]} vs ${f1}`);
  assert.ok(Math.abs(v.massKg - 7.85e-6 * 200 * 20 * 10) < 1e-3, String(v.massKg));
  assert.equal(v.rigidModes, 0);
});

test("AT-SC12d-3 thermal bar: heat in one end, held at the other", async () => {
  const { v } = await val(`
    const st = p.newStudy("thermal");
    st.temperature(left, 20);
    st.heat(right, "5 W");
    st.set({ passes: 2 });
    return await p.solve(st);`);
  const k = 54e-3; // W/(mm·K)
  const rise = 5 * L / (k * A);
  assert.ok(Math.abs(v.minTemp - 20) < 0.2, String(v.minTemp));
  assert.ok(Math.abs((v.maxTemp - 20) / rise - 1) < 0.03, `${v.maxTemp} vs ${20 + rise}`);
  assert.ok(Math.abs(v.heatIn - 5) < 1e-6, String(v.heatIn));
});

test("AT-SC12d-4 buckling of a slender column against Euler", async () => {
  const r = await run(`const p = mc.newPart("Column");
    p.material = "Steel S235JR";
    const s = p.sketch("XY");
    const sides = s.rect(0, 0, 10, 10);
    const col = p.extrude(s, 300);
    const st = p.newStudy("buckling");
    st.fixed(col.face("start"));
    st.force(col.face("top"), [0, 0, -1]);
    st.set({ modes: 1, passes: 3 });
    return await p.solve(st);`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  const euler = Math.PI ** 2 * E * (10 ** 4 / 12) / (4 * 300 ** 2);
  assert.ok(Math.abs(v.factors[0] / euler - 1) < 0.06, `${v.factors[0]} vs ${euler}`);
});

test("AT-SC12d-5 listing, items, settings and removal", async () => {
  const { v, doc } = await val(`
    const a = p.newStudy();
    a.fixed(left); const f = a.force(right, "1 kN"); a.pressure(box.face("top"), "2 bar"); a.gravity();
    const items = a.items();
    a.remove(f);
    const b = p.newStudy("thermal", "Heat");
    b.convection("all", 10, 30); b.radiation("all", 0.8); b.heat("body", 2);
    b.set({ ambient: 30 });
    p.newStudy("modal", "Gone"); p.removeStudy("Gone");
    return { list: p.studies(), items, after: a.items().map(i => i.name), found: p.study("Heat").kind, none: p.study("Nope") };`);
  assert.deepEqual(v.list.map((s: { name: string }) => s.name), ["Static 1", "Heat"]);
  assert.deepEqual(v.items.map((i: { type: string }) => i.type), ["fixed", "force", "pressure", "gravity"]);
  assert.deepEqual(v.after, ["Fixed support 1", "Pressure 1", "Gravity 1"]);
  assert.equal(v.found, "thermal");
  assert.equal(v.none, null);
  const st = doc.studies![0];
  assert.equal(st.loads.find(l => l.type === "pressure")!.value!.v, 0.2);
  assert.deepEqual(st.loads.find(l => l.type === "gravity")!.comp!.map(c => Math.round(c.v)), [0, 0, -9807]);
  const h = doc.studies![1];
  assert.equal(h.settings.ambient, 30);
  assert.ok(h.supports[0].all && h.supports[0].h === 10 && h.supports[0].ambient === 30);
  assert.ok(h.loads[0].body && h.loads[0].value!.v === 2);
});

test("AT-SC12d-6 refusals in plain words", async () => {
  const fails = async (code: string, re: RegExp) => {
    const r = await run(BAR + code);
    assert.ok(!r.ok && re.test(r.error!), r.error);
  };
  const before = solves;
  await fails(`p.newStudy("flow");`, /kind is one of static, modal, buckling, thermal/);
  await fails(`p.newStudy("thermal").fixed(left);`, /fixed support is not for a thermal study/);
  await fails(`p.newStudy().heat(left, 3);`, /Heat power is not for a static study/);
  await fails(`p.newStudy().set({ passes: 9 });`, /passes: give a number from 1 to 6/);
  await fails(`p.newStudy().force(left, "3 apples");`, /force:/);
  await fails(`await p.solve("Nope");`, /No study named Nope/);
  await fails(`p.material = null; const st = p.newStudy(); st.fixed(left); st.force(right, 5); await p.solve(st);`, /no material/);
  assert.equal(solves, before + 1);
  await fails(`const st = p.newStudy(); st.fixed(left); await p.solve(st);`, /no loads/);
  await fails(`const st = p.newStudy(); st.force(right, 5); await p.solve(st);`, /free to move/);
});
