// Custom features (docs/FRS-scripting.md 15.8, FR-SC-160..165, AT-SC11-*): a plugin command's output kept as one
// feature, run again when what it is made from changes; the data side and a kernel build, without the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart, ownerId, featureRefs } from "../../src/model/doc";
import type { CustomFeature, PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { addedFeatures, customKey, expandCustom, foldStatuses, madeFrom, madeProblem } from "../../src/model/custom";
import { checkPlugin, PluginError } from "../../src/script/plugins";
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
const quiet = () => { /* quiet */ };

/** The boss command: a round boss on the top of the feature named "Block". */
const BOSS = `const p = mc.part;
const s = p.sketch(p.feature("Block").face("top"));
s.circle(0, 0, mc.params.r);
p.extrude(s, mc.params.h);`;

/** What the page's runCustom does, with runMacro in place of the sandbox. */
async function rerun(doc: PartDoc, f: CustomFeature, code = BOSS): Promise<CustomFeature> {
  const at = doc.features.findIndex(g => g.id === f.id);
  const before: PartDoc = JSON.parse(JSON.stringify({ ...doc, features: doc.features.slice(0, at), rollback: null }));
  const r = await runMacro(code, before, host, quiet, "dev", undefined, f.params as Record<string, number>);
  assert.ok(r.ok && r.doc, r.error);
  const why = madeProblem(before, r.doc!, f.id);
  if (why) return { ...f, error: why.error };
  return { ...f, made: madeFrom(f.id, addedFeatures(before, r.doc!, f.id)), key: customKey(doc, f) };
}

async function block(t: number): Promise<PartDoc> {
  const r = await runMacro(`const p = mc.part; const s = p.sketch("XY"); s.rect(0, 0, 80, 40); p.extrude(s, { depth: ${t}, name: "Block" });`, newPart("T"), host, quiet);
  assert.ok(r.ok, r.error);
  return r.doc!;
}

const custom = (params: Record<string, number>): CustomFeature => ({ id: "cboss", type: "custom", name: "Boss1", plugin: "Bosses", command: "boss", params, made: [] });

async function volume(doc: PartDoc): Promise<{ v: number; ok: boolean }> {
  const info = await host.build(doc);
  return { v: info.volume, ok: info.ok };
}

test("AT-SC11-1: a plugin command marked feature is read; others refused", () => {
  const base = { format: "mobiuscad-plugin", version: 1, name: "Bosses", commands: [{ id: "boss", label: "Boss", feature: true, script: "1" }] };
  assert.equal(checkPlugin(base).commands[0].feature, true);
  assert.throws(() => checkPlugin({ ...base, commands: [{ ...base.commands[0], feature: "yes" }] }), (e: unknown) => e instanceof PluginError && /feature of command/.test(e.key));
});

test("AT-SC11-1: the output is renamed by place and built as one feature; volume by hand", async () => {
  let doc = await block(10);
  let f = custom({ r: 5, h: 20 });
  doc.features.push(f);
  f = await rerun(doc, f);
  assert.deepEqual(f.made.map(g => g.id), ["cboss~0", "cboss~1"]);
  // The extrude's sketch reference follows the new id.
  assert.equal((f.made[1] as { sketch: string }).sketch, "cboss~0");
  doc.features[2] = f;
  const got = await volume(doc);
  assert.ok(got.ok);
  // block 80 × 40 × 10 + boss π·5²·20
  assert.ok(Math.abs(got.v - (32000 + 500 * Math.PI)) < 0.05, `${got.v}`);
  const info = await host.build(doc);
  assert.equal(info.errors.length, 0);
  assert.equal(ownerId("cboss~1:end"), "cboss");
});

test("AT-SC11-2/3: new values and an upstream change run it again; a later feature on its face keeps working", async () => {
  let doc = await block(10);
  let f = custom({ r: 5, h: 20 });
  doc.features.push(f);
  f = await rerun(doc, f);
  doc.features[2] = f;
  const k0 = customKey(doc, f);
  // A later cut on the boss's top face, as the user would add it.
  const r = await runMacro(`const p = mc.part; const s = p.sketch({ face: "cboss~1:end" }); s.circle(0, 0, 3); p.cut(s, { depth: 5, end: "blind", name: "Pit" });`, doc, host, quiet);
  assert.ok(r.ok, r.error);
  doc = r.doc!;
  assert.ok(featureRefs(doc.features[3]).faces.includes("cboss~1:end"));
  // The custom feature's own refs leave out what it makes and name the block.
  assert.ok(featureRefs(f).faces.every(n => ownerId(n) !== "cboss"));
  assert.ok(featureRefs(f).faces.some(n => ownerId(n) === doc.features[1].id));
  // block + boss − pit π·3²·5
  let got = await volume(doc);
  assert.ok(got.ok);
  assert.ok(Math.abs(got.v - (32000 + 455 * Math.PI)) < 0.05, `${got.v}`);
  // A comment changes nothing; new values do.
  assert.equal(customKey(doc, { ...f, comment: "x" } as CustomFeature), k0);
  assert.notEqual(customKey(doc, { ...f, params: { r: 5, h: 30 } }), k0);
  // The block is made 20 thick: the key changes, the script runs again, the ids stay.
  doc.features[1] = { ...doc.features[1], depth: { v: 20 } } as never;
  assert.notEqual(customKey(doc, f), k0);
  f = await rerun(doc, f);
  assert.deepEqual(f.made.map(g => g.id), ["cboss~0", "cboss~1"]);
  doc.features[2] = f;
  got = await volume(doc);
  assert.ok(got.ok);
  assert.ok(Math.abs(got.v - (64000 + 455 * Math.PI)) < 0.05, `${got.v}`);
});

test("AT-SC11-4: a failed run keeps the old output and says so; suppress and rollback", async () => {
  const doc = await block(10);
  let f = custom({ r: 5, h: 20 });
  doc.features.push(f);
  f = await rerun(doc, f);
  doc.features[2] = { ...f, error: "The plugin Bosses is not installed. Install it with File ▸ Plugins…" };
  const ex0 = expandCustom(doc);
  const st = foldStatuses(doc, ex0, modeller!.evaluate(ex0.doc).statuses);
  assert.equal(st.length, 3);
  assert.equal(st[2].ok, true);
  assert.match(String(st[2].warning), /^Could not run again: The plugin Bosses/);
  assert.ok(Math.abs((await volume(doc)).v - (32000 + 500 * Math.PI)) < 0.05);
  // Nothing made yet = a failure with the reason.
  const bare = { ...doc, features: [doc.features[0], doc.features[1], custom({})] };
  const empty = foldStatuses(bare, expandCustom(bare), [{ id: doc.features[0].id, ok: true }, { id: doc.features[1].id, ok: true }]);
  assert.equal(empty[2].ok, false);
  assert.equal(empty[2].code, "E-CUSTOM");
  // Suppressed: its features are suppressed with it.
  const sup = { ...doc, features: [doc.features[0], doc.features[1], { ...f, suppressed: true }] };
  assert.ok(expandCustom(sup).doc.features.slice(2).every(g => g.suppressed));
  assert.ok(Math.abs((await volume(sup)).v - 32000) < 0.05);
  // The rollback bar before it leaves its features out.
  const ex = expandCustom({ ...doc, features: [doc.features[0], doc.features[1], f], rollback: 2 });
  assert.equal(ex.doc.rollback, 2);
  assert.equal(ex.doc.features.length, 4);
});

test("madeProblem: a custom feature may only add features", async () => {
  const before = await block(10);
  const changed = JSON.parse(JSON.stringify(before)) as PartDoc;
  (changed.features[1] as { depth: { v: number } }).depth = { v: 11 };
  assert.match(madeProblem(before, changed, "c")!.error, /changed \{name\}/);
  assert.match(madeProblem(before, { ...before, features: [] }, "c")!.error, /removed \{name\}/);
  assert.match(madeProblem(before, { ...before, vars: [{ name: "A", value: { v: 1 } }] as never }, "c")!.error, /variables/);
  assert.match(madeProblem(before, before, "c")!.error, /made no feature/);
  assert.match(madeProblem(before, { ...before, features: [...before.features, custom({})] }, "c")!.error, /another custom/);
});

test("madeFrom rewrites ids and face names, nothing else", () => {
  const made = madeFrom("c1", [
    { id: "a", type: "sketch", name: "S", plane: { face: { name: "x:end" } }, ents: [], rels: [], dims: [] } as never,
    { id: "b", type: "extrude", name: "E", sketch: "a", faces: [{ name: "a:side:e1" }] } as never,
  ]);
  assert.equal(made[0].id, "c1~0");
  assert.equal(JSON.stringify(made[0]).includes("x:end"), true);
  assert.equal((made[1] as { sketch: string }).sketch, "c1~0");
  assert.equal(JSON.stringify(made[1]).includes("c1~0:side:e1"), true);
});
