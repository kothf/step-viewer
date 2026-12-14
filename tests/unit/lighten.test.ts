// AI13 Lighten my part (docs/FRS-ai.md AT-AI13-1..5): pockets where a cantilever plate's stress is low.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planLighten, lightenScript, findPlates, largestRect, faceFrame, sectionRatio, maxShare, POCKET_KT, DEFAULT_SETTINGS, SHARE_STEP, type LightenInput } from "../../src/ai/lighten";
import { castOf } from "../../src/ai/dfmCast";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

let modeller: Modeller | null = null;
const built = async (doc: PartDoc) => {
  modeller ??= new Modeller(await occ());
  const r = modeller.evaluate(doc);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const data = analyzeMesh(modeller.mesh(r.body!, doc.name, [0.7, 0.7, 0.7]) as never) as PartData;
  return { r, data, names: r.body?.names ?? [] };
};
const host: ScriptHost = {
  async build(doc: PartDoc) {
    const { r, data, names } = await built(doc);
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: names, props: r.body ? modeller!.props(r.body) : null });
  },
};
const run = async (code: string, start: PartDoc | null = null) => {
  const made = await runMacro(code, start, host, () => {});
  assert.ok(made.ok && made.doc, made.error);
  return made.doc as PartDoc;
};

// The reference case: 200 × 100 × 6 mm aluminium plate, fixed at x = 0, 200 N down at x = 200.
const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(100, 50, 200, 100);
p.extrude(s, 6);`;
const SY = 276, DENSITY = 2.7;
/** Beam stress σ = M c / I = F (L − x) · 6 / (b t²) at points through the plate. */
const beamStress = () => {
  const pos: number[] = [], vm: number[] = [];
  for (let x = 0; x <= 200; x += 2) for (let y = 0; y <= 100; y += 5) for (const z of [0, 3, 6]) {
    pos.push(x, y, z);
    vm.push(200 * (200 - x) * 6 / (100 * 36) * Math.abs(z - 3) / 3 || 0.01);
  }
  return { pos, vm };
};
const inputOf = async (doc: PartDoc, busy: string[]) => {
  const { data, names } = await built(doc);
  const inp: LightenInput = {
    positions: data.positions, index: data.index ?? null, faces: data.faces as never, names,
    cast: castOf(data), stress: beamStress(), sy: SY, busy, density: DENSITY,
  };
  const b = data.box ?? null;
  const size = b ? Math.hypot(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]) : 224;
  return { inp, data, names, size };
};
const faceNamed = (names: string[], data: PartData, want: (n: number[], c: number[]) => boolean) =>
  names[data.faces.findIndex(f => f.normal && want(f.normal as number[], f.centroid as number[]))];

test("AT-AI13-1 the plate faces are found with their thickness", async () => {
  const doc = await run(PLATE);
  const { inp, size } = await inputOf(doc, []);
  const plates = findPlates(inp, size);
  assert.equal(plates.length, 2);
  for (const p of plates) assert.ok(Math.abs(p.t - 6) < 0.05, `t ${p.t}`);
  assert.equal(plates[0].n[2], 1, "the face looking up comes first");
  assert.deepEqual(plates[0].opposite, [plates[1].face]);
});

test("AT-AI13-2 pockets lie only where the stress is low, ribs round them", async () => {
  const doc = await run(PLATE);
  const { inp, data, names, size } = await inputOf(doc, []);
  const fixed = faceNamed(names, data, (n, c) => n[0] < -0.99 && c[0] < 1);
  const load = faceNamed(names, data, (n, c) => n[0] > 0.99 && c[0] > 199);
  inp.busy = [fixed, load];
  const plan = planLighten(inp, DEFAULT_SETTINGS, size);
  assert.equal(plan.why, "", plan.why);
  assert.ok(Math.abs(plan.allowed - 138) < 0.1);
  assert.ok(Math.abs(plan.limit - 48.3) < 0.1);
  assert.equal(plan.rib, 12);
  assert.equal(plan.floor, 1.5);
  assert.equal(plan.depth, 4.5);
  assert.ok(plan.pockets.length >= 1 && plan.pockets.length <= 3, `${plan.pockets.length} pockets`);
  const { x, y } = faceFrame(plan.plate!.n);
  // every pocket corner is at x ≥ 55 + rib (the stress there ≤ the limit) and a rib inside the plate's edges
  for (const q of plan.pockets) for (const [u, v] of [[q.u0, q.v0], [q.u1, q.v1], [q.u0, q.v1], [q.u1, q.v0]]) {
    const px = u * x[0] + v * y[0], py = u * x[1] + v * y[1];
    assert.ok(px >= 55 && px <= 200 - 11.9, `x ${px}`);
    assert.ok(py >= 11.9 && py <= 100 - 11.9, `y ${py}`);
  }
  const area = plan.pockets.reduce((a, q) => a + (q.u1 - q.u0) * (q.v1 - q.v0), 0);
  assert.ok(area > 3000 && area < 6500, `area ${area}`);
  assert.ok(plan.grams > 30 && plan.grams < 80, `${plan.grams} g`);
  // the section through each pocket keeps the stress under the allowed, corners counted (FR-AI-111)
  for (const q of plan.pockets) {
    const x0 = Math.min(q.u0 * x[0] + q.v0 * y[0], q.u1 * x[0] + q.v1 * y[0]);
    const share = (q.v1 - q.v0) / 100, beam = 200 * (200 - x0) * 6 / (100 * 36);
    assert.ok(beam * sectionRatio(share, 0.25) * POCKET_KT <= 138.1, `${beam} × ${sectionRatio(share, 0.25)}`);
  }
});

test("AT-AI13-3 the macro cuts the pockets: volume falls by the plan's amount, depth is a variable", async () => {
  const doc = await run(PLATE);
  const { inp, size } = await inputOf(doc, []);
  const plan = planLighten(inp, DEFAULT_SETTINGS, size);
  const before = modeller!.props(modeller!.evaluate(doc).body!).volume;
  const after = await run(lightenScript(plan, "pocket"), doc);
  const vol = modeller!.props(modeller!.evaluate(after).body!).volume;
  assert.ok(Math.abs(before - vol - plan.removed) < 0.02 * plan.removed, `${before - vol} vs ${plan.removed}`);
  assert.ok(after.vars?.some(v => v.name === "Pocket_depth"));
  assert.ok(after.features.some(f => f.name === "Lightening pockets"));
  // a second run makes its own names
  const twice = await run(lightenScript(planLighten(inp, { ...DEFAULT_SETTINGS, share: 0.2 }, size), "pocket"), after);
  assert.ok(twice.features.some(f => f.name === "Lightening pockets 2"));
});

test("AT-AI13-4 windows go through; a busy face across refuses windows", async () => {
  const doc = await run(PLATE);
  const { inp, size } = await inputOf(doc, []);
  const win = planLighten(inp, { ...DEFAULT_SETTINGS, style: "window" }, size);
  assert.equal(win.floor, 0);
  assert.ok(Math.abs(win.depth - 6) < 0.05);
  const plates = findPlates(inp, size);
  inp.busy = [plates[1].face];
  const no = planLighten(inp, { ...DEFAULT_SETTINGS, style: "window", face: plates[0].face }, size);
  assert.equal(no.why, "The face across holds a support or a load: use pockets with a floor");
});

test("AT-AI13-5 reasons: no yield, too stressed, smaller pockets on Find again", async () => {
  const doc = await run(PLATE);
  const { inp, size } = await inputOf(doc, []);
  assert.equal(planLighten({ ...inp, sy: 0 }, DEFAULT_SETTINGS, size).why, "Pick a material with a yield strength for the part");
  assert.equal(planLighten(inp, { ...DEFAULT_SETTINGS, target: 40 }, size).why, "The low-stress areas are too small for pockets with {rib} mm ribs");
  const hot = planLighten({ ...inp, stress: { pos: inp.stress.pos, vm: Array.from(inp.stress.vm, v => v + 60) } }, DEFAULT_SETTINGS, size);
  assert.equal(hot.why, "The stress is too high everywhere on this face to take material away at a safety factor of {sf}");
  assert.deepEqual(hot.params, { sf: 2 });
  const a = planLighten(inp, DEFAULT_SETTINGS, size), b = planLighten(inp, { ...DEFAULT_SETTINGS, share: DEFAULT_SETTINGS.share * SHARE_STEP }, size);
  assert.ok(b.removed < a.removed, `${b.removed} < ${a.removed}`);
});

test("sectionRatio: no cut = 1, a through cut of half = 2, maxShare inverts it", () => {
  assert.equal(sectionRatio(0, 0.25), 1);
  assert.ok(Math.abs(sectionRatio(0.5, 0) - 2) < 1e-9);
  assert.ok(Math.abs(sectionRatio(0.7, 0.25) - 2.566) < 0.01);
  assert.ok(Math.abs(sectionRatio(maxShare(2, 0.25), 0.25) - 2) < 1e-6);
  assert.equal(maxShare(1, 0.25), 0);
});

test("largestRect finds the biggest block of set cells", () => {
  const m = new Uint8Array([0, 0, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1]);
  assert.deepEqual(largestRect(m, 4, 3), [0, 1, 2, 2]);
});
