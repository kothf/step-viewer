// AI9 Tidy up my model (docs/FRS-ai.md AT-AI9-1..3): default names, undefined sketches, repeated sizes, unused items.
import { test } from "node:test";
import assert from "node:assert/strict";
import { isDefaultName } from "../../src/model/doc";
import { applyAll, applyDefine, applyLink, applyRename, findIntent, nameRequest, nextVarName, safeName, suggestNames, varNameProblem } from "../../src/ai/intent";
import { Modeller } from "../../src/kernel/model";
import type { PartDoc, SketchFeature } from "../../src/model/types";
import { refreshExprs } from "../../src/model/params";
import { solve } from "../../src/sketch/solver";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { buildInfo } from "../../src/script/buildInfo";
import { analyzeMesh, type PartData } from "../../src/topology";
import { occ } from "./occ";

let modeller: Modeller | null = null;
const evalDoc = async (doc: PartDoc) => { modeller ??= new Modeller(await occ()); return modeller.evaluate(doc); };
const host: ScriptHost = {
  async build(doc: PartDoc) {
    const r = await evalDoc(doc);
    const data = r.body ? analyzeMesh(modeller!.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) as PartData : null;
    return buildInfo(doc, { statuses: r.statuses, data: data as never, faceNames: r.body?.names ?? [], props: r.body ? modeller!.props(r.body) : null });
  },
};
const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, 10);
p.fillet(base.edges("top"), 3);
const h = p.sketch(base.face("top")); h.circle(30, 20, 5);
p.cut(h, 10);`;
const plate = async () => {
  const made = await runMacro(PLATE, null, host, () => {});
  assert.ok(made.ok && made.doc, made.error);
  return made.doc as PartDoc;
};
const copy = (d: PartDoc) => JSON.parse(JSON.stringify(d)) as PartDoc;
const volume = async (d: PartDoc) => { const r = await evalDoc(d); return modeller!.props(r.body!).volume; };

test("default names are told from typed ones", () => {
  assert.ok(isDefaultName("Extrude1") && isDefaultName("Cut12") && isDefaultName("Revolve cut2") && isDefaultName("Sketch3"));
  assert.ok(!isDefaultName("Extrude") && !isDefaultName("Base plate") && !isDefaultName("Extrude1a"));
  assert.equal(safeName("Sketch Boss 10 mm"), "Sketch_Boss_10mm");
  assert.equal(safeName("Эскиз Отверстие Ø10 ×4"), "Эскиз_Отверстие_10_4");
});

test("AT-AI9-1 names from what the features do; sketches named after their feature", async () => {
  const doc = await plate();
  const byName = (n: string) => doc.features.find(f => f.name === n)!;
  assert.deepEqual(doc.features.map(f => f.name), ["Sketch1", "Extrude1", "Fillet1", "Sketch2", "Cut1"]);
  const s = suggestNames(doc);
  assert.equal(s.get(byName("Extrude1").id), "Boss 10 mm");
  assert.equal(s.get(byName("Fillet1").id), "Fillet R3");
  assert.equal(s.get(byName("Cut1").id), "Cut 10 mm deep");
  assert.equal(s.get(byName("Sketch1").id), "Sketch_Boss_10mm");
  assert.equal(s.get(byName("Sketch2").id), "Sketch_Cut_10mm_deep");
  const x = findIntent(doc);
  const def = x.find(f => f.kind === "define" && f.name === "Sketch1");
  assert.ok(def && def.kind === "define" && def.dof > 0, JSON.stringify(x));
  // Rename is one change; a sketch's dimension names follow.
  const d = copy(doc);
  assert.ok(applyRename(d, byName("Fillet1").id, "Fillet R3"));
  assert.equal(d.features[2].name, "Fillet R3");
  assert.equal(findIntent(d).some(f => f.kind === "name" && f.id === byName("Fillet1").id), false);
  // A typed name is never offered again; a collision gets a number.
  const d2 = copy(doc); d2.features[1].name = "Boss 10 mm";
  assert.equal(suggestNames(d2).get(byName("Cut1").id), "Cut 10 mm deep");
  d2.features[1].name = "Extrude1"; d2.features[2].name = "Boss 10 mm";
  assert.equal(suggestNames(d2).get(byName("Extrude1").id), "Boss 10 mm (2)");
});

test("AT-AI9-2 a repeated size links to one variable and the part stays the same", async () => {
  const doc = await plate();
  const v0 = await volume(doc);
  const rep = findIntent(doc).find(f => f.kind === "repeat" && Math.abs(f.value - 10) < 1e-9);
  assert.ok(rep && rep.kind === "repeat", "10 mm repeated");
  assert.deepEqual(rep.places.map(p => p.label), ["depth of Extrude1", "depth of Cut1"]);
  assert.equal(varNameProblem(doc, "1abc"), "Start with a letter; use letters, digits and _");
  assert.equal(varNameProblem(doc, ""), "Type a name");
  assert.equal(varNameProblem(doc, "Thickness"), "");
  assert.equal(nextVarName(doc), "Size1");
  const d = copy(doc);
  applyLink(d, rep, "Thickness");
  assert.equal(varNameProblem(d, "thickness"), "A variable has this name");
  assert.deepEqual(d.vars, [{ name: "Thickness", expr: "10", kind: "length" }]);
  assert.equal((d.features[1] as { depth: { expr?: string } }).depth.expr, "Thickness");
  assert.equal(refreshExprs(d).length, 0);
  assert.ok(Math.abs((await volume(d)) - v0) < 1e-6 * v0);
  assert.equal(findIntent(d).some(f => f.kind === "repeat" && Math.abs(f.value - 10) < 1e-9), false);
  // Changing the variable moves both.
  d.vars![0].expr = "8"; refreshExprs(d);
  assert.equal((d.features[1] as { depth: { v: number } }).depth.v, 8);
  assert.equal((d.features[4] as { depth: { v: number } }).depth.v, 8);
});

test("AT-AI9-3 Clean up all: renames, fully defines, drops the empty sketch and folder", async () => {
  const doc = await plate();
  const d0 = copy(doc);
  d0.features.push({ id: "skE", type: "sketch", name: "Sketch3", plane: { std: "XY" }, ents: [], rels: [], dims: [] } as SketchFeature);
  d0.folders = [{ id: "g1", name: "Folder1", ids: ["gone"] }];
  const x = findIntent(d0);
  assert.ok(x.some(f => f.kind === "empty" && f.id === "skE"));
  assert.ok(x.some(f => f.kind === "folder" && f.id === "g1"));
  const d = copy(d0);
  const done = applyAll(d, x);
  assert.equal(done.deleted, 1); assert.equal(done.folders, 1); assert.ok(done.renamed >= 5, JSON.stringify(done)); assert.ok(done.defined >= 1);
  assert.equal(d.features.length, 5);
  assert.deepEqual(d.folders, []);
  const sk1 = d.features[0] as SketchFeature;
  assert.equal(sk1.name, "Sketch_Boss_10mm");
  assert.equal(solve(JSON.parse(JSON.stringify(sk1))).dof, 0);
  assert.equal(refreshExprs(d).length, 0);
  assert.ok(Math.abs((await volume(d)) - (await volume(doc))) < 1e-6 * (await volume(doc)));
  const after = findIntent(d);
  assert.equal(after.filter(f => f.kind === "name" || f.kind === "empty" || f.kind === "folder" || (f.kind === "define" && f.id === sk1.id)).length, 0, JSON.stringify(after));
  assert.ok(after.some(f => f.kind === "repeat"), "repeats are left to the user");
  // Fully define alone adds dimensions to an undefined sketch, nothing to a defined one.
  const d3 = copy(doc);
  assert.ok(applyDefine(d3, doc.features[0].id) > 0);
  assert.equal(applyDefine(d3, doc.features[0].id), 0);
});

test("unused sketches and the request for the model", async () => {
  const doc = await plate();
  const d = copy(doc);
  d.features.splice(2, 0, { id: "skU", type: "sketch", name: "Sketch9", plane: { std: "XY" }, ents: [{ id: "p1", t: "point", x: 0, y: 0 }, { id: "p2", t: "point", x: 5, y: 0 }, { id: "l", t: "line", a: "p1", b: "p2" }], rels: [], dims: [] } as unknown as SketchFeature);
  assert.ok(findIntent(d).some(f => f.kind === "unused" && f.id === "skU"));
  // The last feature is being worked on: never called unused.
  const d2 = copy(doc); d2.features.push({ ...d.features[2], id: "skL", name: "Sketch8" } as SketchFeature);
  assert.equal(findIntent(d2).some(f => f.kind === "unused" && f.id === "skL"), false);
  const req = nameRequest(doc, findIntent(doc));
  assert.match(req, /Extrude1 \(Boss 10 mm\)/);
  assert.match(req, /Fillet1 \(Fillet R3\)/);
});
