// Macro API, geometry queries (docs/FRS-scripting.md SC8a, AT-SC8a-1..6): the feature that made a face,
// what drives it, faces by kind and direction, neighbours, measure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

let modeller: Modeller | null = null;
let builds = 0;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    builds++;
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const run = (code: string, start: PartDoc | null = null) => runMacro(code, start, host, () => {});
// Block 100 × 60 × 20 from a rect with dimensions, a Ø20 hole through it at (20, 10).
const BLOCK = `const p = mc.newPart("Block");
const s = p.sketch("XY");
const sides = s.rect(0, 0, "100 mm", "60 mm");
const box = p.extrude(s, 20);
const k = p.sketch(box.face("top"));
k.circle(20, 10, 10);
const hole = p.cut(k);
`;
const val = async (code: string) => {
  const r = await run(BLOCK + code);
  assert.ok(r.ok, r.error);
  return JSON.parse(r.value!);
};

test("AT-SC8a-1 owner and drivers of a cap face and a side face", async () => {
  const v = await val(`
    const top = box.face("top");
    return { owner: p.owner(top).name, nobody: p.owner("nope:x"), cap: p.drivers(top).map(d => d.name + "=" + d.value),
      side: p.drivers(box.face(sides[1])).map(d => d.name), edge: p.owner(p.edge(top, box.face(sides[0]))).name };`);
  assert.equal(v.owner, "Extrude1");
  assert.equal(v.nobody, null);
  assert.deepEqual(v.cap, ["depth@Extrude1=20"]);
  // The right side (second line of the rect) is set by the width dimension on it or its ends, then the depth.
  assert.deepEqual(v.side.slice(0, 1), ["D1@Sketch1"], JSON.stringify(v.side));
  assert.equal(v.side[v.side.length - 1], "depth@Extrude1");
  assert.equal(v.edge, "Extrude1");
});

test("AT-SC8a-2 setDim takes a feature's value", async () => {
  const v = await val(`p.setDim("depth@Extrude1", 30); const b = await p.build(); return { vol: b.volume };`);
  const hole = Math.PI * 100 * 30;
  assert.ok(Math.abs(v.vol - (100 * 60 * 30 - hole)) < 1, String(v.vol));
  const bad = await run(BLOCK + `p.setDim("width@Extrude1", 3);`);
  assert.ok(!bad.ok && /depth@Extrude1/.test(bad.error!), bad.error);
});

test("AT-SC8a-3 faces by kind, normal, axis, radius and feature", async () => {
  const v = await val(`
    const up = await p.faces({ kind: "plane", normal: [0, 0, 1] });
    const round = await p.faces({ kind: "cylinder" });
    const byAxis = await p.faces({ axis: [0, 0, -1], radius: 10 });
    const ofCut = await p.faces({ feature: hole });
    const one = await p.face({ kind: "plane", normal: [1, 0, 0] });
    let many = "";
    try { await p.face({ kind: "plane" }); } catch (e) { many = e.message; }
    return { up: up.map(f => f.face), round: round.length, byAxis: byAxis.length, ofCut: ofCut.length, one: one.face, many };`);
  assert.equal(v.up.length, 1);
  assert.match(v.up[0], /:end$/);
  assert.equal(v.round, 1);
  assert.equal(v.byAxis, 1);
  assert.equal(v.ofCut, 1);
  assert.match(v.one, /:side:/);
  assert.match(v.many, /^face\(\): 6 faces fit/);
});

test("AT-SC8a-4 neighbours of the top face", async () => {
  const v = await val(`const n = await p.adjacent(box.face("top")); return n.map(f => f.face);`);
  assert.equal(v.length, 5, JSON.stringify(v)); // four sides and the hole
});

test("AT-SC8a-5 measure between faces, axes and points", async () => {
  const v = await val(`
    const top = box.face("top"), bottom = box.face("bottom");
    const L = box.face(sides[1]), R = box.face(sides[3]);
    const cyl = await p.face({ kind: "cylinder" });
    return {
      tb: await p.measure(top, bottom), lr: await p.measure(L, R), ts: await p.measure(top, L),
      cr: await p.measure(cyl, R), ct: await p.measure(cyl, top), pp: await p.measure([0, 0, 0], [3, 4, 0]),
      cp: await p.measure(cyl, [20, 0, 5]),
    };`);
  assert.deepEqual(v.tb, { distance: 20, angle: 180 });
  assert.deepEqual(v.lr, { distance: 100, angle: 180 });
  assert.deepEqual(v.ts, { distance: null, angle: 90 });
  // Hole axis at x = 20; the sides are at x = ±50: 30 to one and 70 to the other.
  assert.ok([30, 70].includes(Math.round(v.cr.distance)), JSON.stringify(v.cr));
  assert.equal(v.cr.angle, 0);
  assert.deepEqual(v.ct, { distance: null, angle: 90 });
  assert.deepEqual(v.pp, { distance: 5, angle: null });
  assert.ok(Math.abs(v.cp.distance - 10) < 1e-6, JSON.stringify(v.cp));
});

test("AT-SC8a-6 queries build once per state; errors name the reason", async () => {
  builds = 0;
  const r = await run(BLOCK + `await p.faces(); await p.faces({ kind: "plane" }); await p.adjacent(box.face("top")); return 1;`);
  assert.ok(r.ok, r.error);
  assert.equal(builds, 1);
  for (const [code, re] of [
    [`await p.faces({ colour: 1 })`, /unknown filter "colour"/],
    [`await p.faceInfo("nope")`, /no face "nope"/],
    [`await p.measure(box.face("top"), 5)`, /faces .* points/],
    [`p.drivers(7)`, /Give a face/],
  ] as const) {
    const b = await run(BLOCK + code);
    assert.ok(!b.ok && re.test(b.error!), `${code}: ${b.error}`);
  }
});
