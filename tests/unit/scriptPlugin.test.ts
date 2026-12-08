// Plugins (docs/FRS-scripting.md, FR-SC-070..075, AT-SC3-*) without the UI: file checks, install/update,
// parameter values, mc.params and a macro exported as a plugin, run on the kernel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart } from "../../src/model/doc";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import {
  activeCommands, checkPlugin, compareRelease, install, installKind, loadPlugins, macroPlugin, paramDefaults, paramValue, parsePlugin,
  PluginError, rememberParams, savePlugins, type PluginFile, type PluginParam,
} from "../../src/script/plugins";
import { occ } from "./occ";

// localStorage for loadPlugins / paramDefaults
const mem = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k),
};

let modeller: Modeller | null = null;
const host: ScriptHost = {
  async build(doc: PartDoc) {
    modeller ??= new Modeller(await occ());
    const r = modeller.evaluate(doc);
    const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) : null;
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller.props(r.body) : null });
  },
};

const PLATE: PluginFile = {
  format: "mobiuscad-plugin", version: 1, name: "Plates", release: "1.0", author: "A. Tester", description: "Makes plates.",
  commands: [{
    id: "plate", label: "Plate", icon: "▭",
    params: [
      { id: "w", label: "Width", kind: "length", default: 80, min: 1 },
      { id: "t", label: "Thickness", kind: "length", default: 10, min: 0.1, max: 100 },
      { id: "round", label: "Round edges", kind: "check" },
      { id: "shape", label: "Shape", kind: "choice", options: ["Square", "Long"], default: "Long" },
    ],
    script: `const p = mc.part ?? mc.newPart("Plate");
const s = p.sketch("XY");
const h = mc.params.shape === "Long" ? mc.params.w / 2 : mc.params.w;
s.rect(0, 0, mc.params.w, h);
const b = p.extrude(s, mc.params.t);
if (mc.params.round) p.fillet(b.edges("sides"), 2);
return (await p.build()).volume;`,
  }, { id: "list", label: "List", script: "log(1)" }],
};

const throwsKey = (fn: () => unknown, key: RegExp) => assert.throws(fn, (e: unknown) => e instanceof PluginError && key.test(e.key));

test("AT-SC3-1: a plugin file is read and checked (FR-SC-070)", () => {
  const p = parsePlugin(JSON.stringify(PLATE));
  assert.equal(p.name, "Plates");
  assert.equal(p.commands.length, 2);
  assert.equal(p.commands[0].params!.length, 4);
  assert.equal(p.commands[0].params![2].default, false);
  throwsKey(() => parsePlugin("{"), /not JSON/);
  throwsKey(() => parsePlugin(JSON.stringify({ ...PLATE, format: "x" })), /not a MöbiusCAD plugin/);
  throwsKey(() => parsePlugin(JSON.stringify({ ...PLATE, version: 2 })), /newer MöbiusCAD/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [] }), /no commands/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [PLATE.commands[0], PLATE.commands[0]] }), /Two commands/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [{ ...PLATE.commands[1], id: "a b" }] }), /needs an id/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [{ ...PLATE.commands[1], icon: "<svg>" }] }), /icon/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [{ ...PLATE.commands[1], params: [{ id: "x", label: "X", kind: "colour" }] }] }), /unknown kind/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [{ ...PLATE.commands[1], params: [{ id: "x", label: "X", kind: "choice" }] }] }), /list of options/);
  throwsKey(() => checkPlugin({ ...PLATE, commands: [{ ...PLATE.commands[1], params: [{ id: "x", label: "X", kind: "number", min: 5, max: 1 }] }] }), /min is above max/);
  // unknown keys are dropped, so nothing but the format reaches storage
  const q = checkPlugin({ ...PLATE, extra: "x", commands: [{ ...PLATE.commands[1], onclick: "x" }] });
  assert.equal("extra" in q, false);
  assert.equal("onclick" in q.commands[0], false);
});

test("AT-SC3-4: parameter values: units, limits, options (FR-SC-073)", () => {
  const len: PluginParam = { id: "w", label: "W", kind: "length", min: 1, max: 500 };
  assert.equal(paramValue(len, "12"), 12);
  assert.equal(paramValue(len, "1,5 cm"), 15);
  assert.equal(paramValue(len, "2 in"), 50.8);
  throwsKey(() => paramValue(len, "0.5"), /At least/);
  throwsKey(() => paramValue(len, "1 m"), /At most/);
  throwsKey(() => paramValue(len, "12 kg"), /Type a length/);
  throwsKey(() => paramValue(len, "abc"), /Type a number/);
  const ang: PluginParam = { id: "a", label: "A", kind: "angle" };
  assert.equal(paramValue(ang, "30°"), 30);
  assert.ok(Math.abs((paramValue(ang, `${Math.PI / 2} rad`) as number) - 90) < 1e-9);
  assert.equal(paramValue({ id: "n", label: "N", kind: "number" }, "3"), 3);
  throwsKey(() => paramValue({ id: "n", label: "N", kind: "number" }, "3 mm"), /plain number/);
  const ch: PluginParam = { id: "c", label: "C", kind: "choice", options: ["A", "B"] };
  assert.equal(paramValue(ch, "B"), "B");
  throwsKey(() => paramValue(ch, "Z"), /Pick one/);
  assert.equal(paramValue({ id: "k", label: "K", kind: "check" }, true), true);
  // the values used last come back; ones the plugin no longer allows fall back to its default
  const cmd = checkPlugin(PLATE).commands[0];
  assert.deepEqual(paramDefaults("Plates", cmd), { w: 80, t: 10, round: false, shape: "Long" });
  rememberParams("Plates", "plate", { w: 120, t: 500, round: true, shape: "Gone" });
  assert.deepEqual(paramDefaults("Plates", cmd), { w: 120, t: 10, round: true, shape: "Long" });
});

test("AT-SC3-6: install, update, older and off (FR-SC-074)", () => {
  mem.clear();
  const a = checkPlugin(PLATE);
  let list = install([], a, 1);
  assert.equal(installKind(list, a).kind, "same");
  assert.equal(installKind(list, { ...a, release: "1.10" }).kind, "update");
  assert.equal(installKind(list, { ...a, name: "plates", release: "0.9" }).kind, "older");
  assert.equal(installKind(list, { ...a, name: "Other" }).kind, "new");
  assert.equal(compareRelease("1.10", "1.9"), 1);
  assert.equal(compareRelease("2", "2.0"), 0);
  list[0].off = true;
  list = install(list, { ...a, release: "1.1", commands: [a.commands[1]] }, 2);
  assert.equal(list.length, 1);
  assert.equal(list[0].file.release, "1.1");
  assert.equal(list[0].off, true, "an update keeps the plugin off");
  assert.ok(savePlugins(install(list, { ...a, name: "Other" }, 3)));
  const back = loadPlugins();
  assert.equal(back.length, 2);
  assert.deepEqual(activeCommands(back).map(c => `${c.plugin}/${c.cmd.id}`), ["Other/plate", "Other/list"]);
  // a stored entry that fails the checks is dropped, not trusted
  mem.set("mc:plugins", JSON.stringify([...back, { file: { format: "mobiuscad-plugin", version: 1, name: "Bad", commands: [{ id: "x", label: "X" }] }, at: 4 }]));
  assert.equal(loadPlugins().length, 2);
});

test("AT-SC3-4: mc.params reach the script and change what it builds (FR-SC-073)", async () => {
  const code = checkPlugin(PLATE).commands[0].script;
  const run = async (params: Record<string, number | string | boolean>) => {
    const r = await runMacro(code, newPart("T"), host, () => { /* quiet */ }, "dev", undefined, params);
    assert.ok(r.ok, r.error);
    return +r.value!;
  };
  const long = await run({ w: 80, t: 10, round: false, shape: "Long" });
  assert.ok(Math.abs(long - 80 * 40 * 10) < 1e-3, `${long}`);
  const square = await run({ w: 50, t: 4, round: false, shape: "Square" });
  assert.ok(Math.abs(square - 50 * 50 * 4) < 1e-3, `${square}`);
  const rounded = await run({ w: 50, t: 4, round: true, shape: "Square" });
  assert.ok(rounded < square && rounded > square * 0.98, `${rounded}`);
  // params cannot be changed by the script, and a plain macro has none
  const r = await runMacro("try { mc.params.w = 1; } catch { /* frozen */ } return mc.params.w", null, host, () => { /* quiet */ }, "dev", undefined, { w: 5 });
  assert.equal(r.value, "5");
  const r2 = await runMacro("return Object.keys(mc.params).length", null, host, () => { /* quiet */ });
  assert.equal(r2.value, "0");
});

test("AT-SC3-7: a macro exported as a plugin installs and runs the same (FR-SC-075)", async () => {
  const f = macroPlugin({ id: "m1", name: "Box 20", code: "const p = mc.newPart('B'); const s = p.sketch('XY'); s.rect(0,0,20,20); p.extrude(s, 20); return (await p.build()).volume", at: 0 });
  const back = parsePlugin(JSON.stringify(f));
  assert.equal(back.commands.length, 1);
  assert.equal(back.commands[0].id, "box-20");
  assert.equal(back.commands[0].label, "Box 20");
  const r = await runMacro(back.commands[0].script, null, host, () => { /* quiet */ });
  assert.ok(r.ok, r.error);
  assert.ok(Math.abs(+r.value! - 8000) < 1e-6);
  assert.equal(macroPlugin({ id: "m", name: "3 holes", code: "x", at: 0 }).commands[0].id, "m-3-holes");
});
