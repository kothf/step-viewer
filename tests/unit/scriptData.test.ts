// Macro API, document data (docs/FRS-scripting.md SC6, AT-SC6-1..6): properties, material, mass and
// inertia, configurations, rename and reorder.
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
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};
const run = (code: string, start: PartDoc | null = null) => runMacro(code, start, host, () => {});
const BLOCK = `const p = mc.newPart("Block");
const s = p.sketch("XY");
s.rect(0, 0, 100, 60);
const box = p.extrude(s, 20);
`;
const near = (a: number, b: number, rel: number) => assert.ok(Math.abs(a - b) <= rel * Math.abs(b), `${a} is not ${b}`);

test("AT-SC6-1 properties and custom properties round trip", async () => {
  const r = await run(`${BLOCK}
    p.props.title = "Base plate";
    p.props = { partNumber: "PL-100" };
    p.custom.set("Finish", "Anodised");
    p.custom.set("Batch", 12);
    p.custom.remove("Batch");
    return [p.props.title, p.props.partNumber, p.props.author, p.custom.get("Finish"), p.custom.get("Batch"), p.custom.all()];`);
  assert.ok(r.ok, r.error);
  assert.equal(r.value, JSON.stringify(["Base plate", "PL-100", "", "Anodised", null, { Finish: "Anodised" }]));
  assert.deepEqual(r.doc!.props, { title: "Base plate", partNumber: "PL-100", custom: { Finish: "Anodised" } });
  const bad = await run(`${BLOCK} p.props = { colour: "red" };`);
  assert.ok(!bad.ok && /colour/.test(bad.error!));
});

test("AT-SC6-2, AT-SC6-3 material, mass and inertia of a block", async () => {
  const r = await run(`${BLOCK}
    p.material = "AISI 1045";
    const b = await p.build();
    return { name: p.material, mass: b.mass, inertia: b.inertia };`);
  assert.ok(r.ok, r.error);
  const v = JSON.parse(r.value!);
  assert.equal(v.name, "Steel C45 (normalized)");
  assert.ok(Math.abs(v.mass - 0.942) < 1e-6, String(v.mass));
  const m = 0.942;
  near(v.inertia.atCom.xx, m * (60 * 60 + 20 * 20) / 12, 1e-3);
  near(v.inertia.atCom.yy, m * (100 * 100 + 20 * 20) / 12, 1e-3);
  near(v.inertia.atCom.zz, m * (100 * 100 + 60 * 60) / 12, 1e-3);
  for (const k of ["xy", "yz", "zx"]) assert.ok(Math.abs(v.inertia.atCom[k]) < 1e-3 * 314, k);
  near(v.inertia.principal[0], 314.0, 1e-3);
  near(v.inertia.principal[2], 1067.6, 1e-3);
  assert.equal(r.doc!.material!.density, 7.85);
  const none = await run(`${BLOCK} p.material = "Steel C45 (normalized)"; p.material = null; const b = await p.build(); return [p.material, b.mass, b.inertia];`);
  assert.equal(none.value, "[null,null,null]");
});

const CONFIGS = `const p = mc.newPart("Bar");
p.setVar("W", "80 mm");
const s = p.sketch("XY");
s.rect(0, 0, "W", 60);
p.extrude(s, 20);
p.addConfig("Long");
p.setVar("W", "120 mm");
`;

test("AT-SC6-4 configurations", async () => {
  const r = await run(`${CONFIGS}
    const out = [p.configs(), p.config];
    p.activate("Default"); out.push((await p.build()).volume);
    p.activate("Long"); out.push((await p.build()).volume);
    return out;`);
  assert.ok(r.ok, r.error);
  const [names, cur, a, b] = JSON.parse(r.value!);
  assert.deepEqual(names, ["Default", "Long"]);
  assert.equal(cur, "Long");
  near(a, 96000, 1e-9); near(b, 144000, 1e-9);
  const bad = await run(`${CONFIGS} p.activate("Short");`);
  assert.ok(!bad.ok && /no configuration "Short"/.test(bad.error!), bad.error);
  const dup = await run(`${CONFIGS} p.addConfig("Long");`);
  assert.ok(!dup.ok && /already/.test(dup.error!));
  const rm = await run(`${CONFIGS} p.removeConfig("Long"); return [p.configs(), p.dim("W")];`);
  assert.equal(rm.value, JSON.stringify([["Default"], 80]));
});

test("AT-SC6-5 configuration table", async () => {
  const r = await run(`${CONFIGS}
    const t = p.configTable();
    const res = p.setConfigTable(t + "Short,40 mm\\n".replace("Short,", "Short," + ",".repeat(t.split("\\n")[0].split(",").indexOf("$VAR@W") - 1)));
    p.activate("Short");
    return [res.added, (await p.build()).volume, t.split("\\n")[0]];`);
  assert.ok(r.ok, r.error);
  const [added, vol, head] = JSON.parse(r.value!);
  assert.deepEqual(added, ["Short"]);
  near(vol, 48000, 1e-9);
  assert.match(head, /\$VAR@W/);
  const bad = await run(`${CONFIGS} p.setConfigTable("Configuration,$VAR@Nope\\nShort,1\\n");`);
  assert.ok(!bad.ok && /Unknown columns.*Nope/.test(bad.error!), bad.error);
});

test("AT-SC6-6 rename, move and their refusals", async () => {
  const r = await run(`${BLOCK}
    p.rename(box, "Base");
    const k = p.sketch("YZ"); k.circle(0, 10, 3);
    p.move(k, { before: "Sketch1" });
    return p.features().map(f => f.name);`);
  assert.ok(r.ok, r.error);
  assert.deepEqual(JSON.parse(r.value!), ["Sketch2", "Sketch1", "Base"]);
  const start = (await run(`${BLOCK} p.fillet(box.edges("sides"), 5, "Round");`)).doc!;
  const before = JSON.stringify(start);
  for (const [code, re] of [
    [`part.move("Round", { before: "Extrude1" });`, /Round uses Extrude1/],
    [`part.move("Sketch1", { after: "Extrude1" });`, /Extrude1 uses Sketch1/],
    [`part.rename("Round", "Extrude1");`, /already a feature named "Extrude1"/],
    [`part.material = "Steel C54";`, /no material "Steel C54".*did you mean.*C45/],
  ] as [string, RegExp][]) {
    const bad = await runMacro(code, start, host, () => {});
    assert.ok(!bad.ok, code);
    assert.match(bad.error!, re);
    assert.equal(bad.doc, undefined);
  }
  assert.equal(JSON.stringify(start), before);
});
