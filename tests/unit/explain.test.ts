// AI7 Explain my model (docs/FRS-ai.md AT-AI7-1..3): failures grouped by first cause, causes from kernel codes, outline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { causeOf, explainFailures, explainMessage, outline } from "../../src/ai/explain";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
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
const make = async (code: string) => {
  const made = await runMacro(code, null, host, () => {});
  assert.ok(made.ok && made.doc, made.error);
  return made.doc as PartDoc;
};
const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, 10);
p.fillet(base.edges("top"), 3);
const h = p.sketch(base.face("top")); h.circle(30, 20, 5);
p.cut(h);`;

test("AT-AI7-1 a zero depth is one root; the features after it are knock-ons", async () => {
  const doc = await make(PLATE);
  const ok = await evalDoc(doc);
  assert.deepEqual(ok.statuses.filter(s => !s.ok), []);
  const x0 = explainFailures(doc, ok.statuses);
  assert.equal(x0.failed, 0);
  assert.equal(x0.roots.length, 0);
  const ext = doc.features.find(f => f.type === "extrude")!;
  (ext as { depth: { v: number } }).depth = { v: 0 };
  const r = await evalDoc(doc);
  const x = explainFailures(doc, r.statuses);
  console.log("codes:", r.statuses.filter(s => !s.ok).map(s => `${s.id} ${s.code}`).join(", "));
  assert.equal(x.roots.length, 1, JSON.stringify(x.roots));
  assert.equal(x.roots[0].id, ext.id);
  assert.equal(x.roots[0].cause, "value");
  assert.equal(x.roots[0].knock.length, x.failed - 1);
  assert.ok(x.failed >= 3);
});

test("AT-AI7-2 a fillet too big for the block reads as too big", async () => {
  const doc = await make(`const p = mc.newPart("Block");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const b = p.extrude(s, 10);
p.fillet(b.edges("top"), 25);`);
  const r = await evalDoc(doc);
  const bad = r.statuses.filter(s => !s.ok);
  console.log("fillet code:", bad.map(s => s.code).join(", "));
  const x = explainFailures(doc, r.statuses);
  assert.equal(x.roots.length, 1);
  assert.equal(x.roots[0].type, "fillet");
  assert.equal(x.roots[0].cause, "toobig");
});

test("AT-AI7-3 the outline has one sentence per feature, with sizes", async () => {
  const doc = await make(PLATE);
  const r = await evalDoc(doc);
  const ls = outline(doc, r.statuses);
  assert.equal(ls.length, doc.features.length);
  assert.ok(ls.every(l => l.state === "ok"));
  const ext = ls.find(l => l.key.includes("extrudes"))!;
  assert.equal(ext.params.d, 10);
  const fil = ls.find(l => l.key.includes("rounds"))!;
  assert.equal(fil.params.r, 3);
  assert.ok(ls.some(l => l.key.includes("cuts {sketch} through all")));
  const msg = explainMessage(["a", "b"], [], [], "Russian");
  assert.ok(msg.includes("Everything builds.") && msg.endsWith("Answer in Russian."));
});

test("causes from code families", () => {
  assert.equal(causeOf("E-FT-PARENT"), "parent");
  assert.equal(causeOf("E-FT-NOBODY"), "nobody");
  assert.equal(causeOf("E-FT-PROFILE"), "profile");
  assert.equal(causeOf("E-KRN"), "kernel");
  assert.equal(causeOf("E-XYZ-QQ"), "other");
});
