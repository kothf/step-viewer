// Macro recording and selection (docs/FRS-scripting.md, AT-SC2-1..4, 6) on the kernel, without the UI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart } from "../../src/model/doc";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import { recordChange } from "../../src/script/record";
import type { ScriptHost, Selection } from "../../src/script/api";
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
const close = (a: number, b: number, rel = 1e-6) => assert.ok(Math.abs(a - b) <= Math.abs(b) * rel, `${a} ≠ ${b}`);
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

async function run(code: string, start: PartDoc | null = newPart("T"), selection?: Selection) {
  const r = await runMacro(code, start, host, () => { /* quiet */ }, "dev", selection);
  assert.ok(r.ok, r.error);
  return r;
}
const volume = async (d: PartDoc) => (await host.build(d)).volume;

/** A part made the way the commands make it: sketch, extrude, fillet of the vertical edges. */
async function handMade() {
  const r = await run(`
    const s = part.sketch("XY"); s.rect(0, 0, 60, 40);
    const box = part.extrude(s, 25);
    part.fillet(box.edges("sides"), 4);
  `);
  return r.doc!;
}

test("AT-SC2-1 a recording of sketch, extrude and fillet rebuilds the same part", async () => {
  const start = newPart("Bracket"), made = await handMade();
  const after = { ...made, id: start.id, name: start.name };
  const rec = recordChange(start, after);
  assert.equal(rec.steps, 3);
  assert.match(rec.code, /^const p = mc\.part \?\? mc\.newPart\("Bracket"\);$/m);
  // On a new part
  const r = await run(rec.code, newPart("Other"));
  assert.deepEqual(r.doc!.features.map(f => f.type), after.features.map(f => f.type));
  close(await volume(r.doc!), await volume(after));
  // With no part open, it makes one
  const n = await run(rec.code, null);
  assert.equal(n.isNew, true);
  assert.equal(n.doc!.name, "Bracket");
  // Twice on one part: the second copy gets new ids and its fillet follows them
  const twice = await run(rec.code + rec.code.replace(/^const p = .*$/m, ""), newPart("T"));
  assert.equal(twice.doc!.features.length, 6);
  assert.equal(new Set(twice.doc!.features.map(f => f.id)).size, 6);
  const ex2 = twice.doc!.features[4], fil2 = twice.doc!.features[5] as { edges: { faces: string[] }[] };
  assert.ok(fil2.edges.every(e => e.faces.every(n => n.startsWith(ex2.id + ":"))), JSON.stringify(fil2.edges[0]));
});

test("AT-SC2-2 an edit of a depth is one part.edit line", async () => {
  const before = await handMade();
  const after = copy(before);
  (after.features[1] as { depth: { v: number } }).depth = { v: 30 };
  const rec = recordChange(before, after);
  const lines = rec.code.split("\n").filter(l => l.startsWith("p."));
  assert.deepEqual(lines, [`p.edit("Extrude1", {"depth":{"v":30}});`]);
  const r = await run(rec.code, before);
  close(await volume(r.doc!), await volume(after));
  // An expression replaced by a plain value takes the expression away
  const e1 = copy(before); (e1.features[1] as { depth: unknown }).depth = { v: 25, expr: "25 mm" };
  const r2 = await run(recordChange(e1, before).code, e1);
  assert.deepEqual((r2.doc!.features[1] as { depth: unknown }).depth, { v: 25 });
});

test("AT-SC2-3 suppress and delete are recorded", async () => {
  const before = await handMade();
  const sup = copy(before);
  const r0 = await run(`part.suppress("Extrude1", true);`, sup);
  const rec = recordChange(before, r0.doc!);
  assert.deepEqual(rec.code.split("\n").filter(l => l.startsWith("p.")), [`p.suppress("Extrude1", true);`]);
  const gone = copy(before); gone.features.pop();
  const rec2 = recordChange(before, gone);
  assert.deepEqual(rec2.code.split("\n").filter(l => l.startsWith("p.")), [`p.remove("Fillet1");`]);
  const r = await run(rec2.code, before);
  assert.deepEqual(r.doc!.features.map(f => f.name), ["Sketch1", "Extrude1"]);
  // Removing a feature and what is built on it: last first
  const both = copy(before); both.features.splice(1, 2);
  const r3 = await run(recordChange(before, both).code, before);
  assert.deepEqual(r3.doc!.features.map(f => f.name), ["Sketch1"]);
});

test("a feature added in the middle goes back in its place, variables and roll back too", async () => {
  const before = await handMade();
  const r = await run(`
    part.setVar("H", "12 mm");
    const pl = part.add({ type: "plane", base: { std: "XY" }, mode: "offset", offset: { v: 12, expr: "H" } }, { before: "Fillet1" });
    part.rollTo("Extrude1");
  `, before);
  const rec = recordChange(before, r.doc!);
  const again = await run(rec.code, before);
  assert.deepEqual(again.doc!.features.map(f => f.name), r.doc!.features.map(f => f.name));
  assert.equal(again.doc!.rollback, r.doc!.rollback);
  assert.deepEqual(again.doc!.vars, r.doc!.vars);
});

test("AT-SC2-4 mc.selection() gives the picked faces and edges", async () => {
  const before = await handMade();
  const ex = before.features[1].id;
  const r = await run(`
    const s = mc.selection();
    log(s.faces.length);
    part.fillet(s.edges, 2);
    return s.faces.map(f => f.face);
  `, before, { faces: [`${ex}:end`, `${ex}:start`], edges: [[`${ex}:end`, `${ex}:side:l5`]] });
  assert.deepEqual(JSON.parse(r.value!), [`${ex}:end`, `${ex}:start`]);
  assert.deepEqual((r.doc!.features[3] as { edges: unknown }).edges, [{ faces: [`${ex}:end`, `${ex}:side:l5`] }]);
  const none = await run(`return mc.selection()`, before);
  assert.deepEqual(JSON.parse(none.value!), { faces: [], edges: [] });
});

test("AT-SC2-6 nothing done records nothing", async () => {
  const before = await handMade();
  const rec = recordChange(before, copy(before));
  assert.equal(rec.code, "");
  assert.equal(rec.steps, 0);
  // A part setting a macro cannot set is named, not lost silently
  const mat = copy(before); (mat as { material?: unknown }).material = { name: "Steel", density: 7.85 };
  const r2 = recordChange(before, mat);
  assert.equal(r2.code, "");
  assert.deepEqual(r2.skipped, ["material"]);
  // Where a referenced face is now (noted by the rebuild) is not a change of the user's
  const moved = copy(before);
  const ref = { face: { name: "x:end", hint: [0, 0, 20], g: ["p", 0, 0, 1] } };
  (before.features[0] as unknown as Record<string, unknown>).ref = ref;
  (moved.features[0] as unknown as Record<string, unknown>).ref = { face: { ...ref.face, hint: [0, 0, 30] } };
  assert.equal(recordChange(before, moved).code, "");
});
