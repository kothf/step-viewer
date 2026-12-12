// AI assistant AI2a checks (docs/FRS-ai.md): picked faces and edges go with the request and reach mc.selection().
import { test } from "node:test";
import assert from "node:assert/strict";
import { pickFacts, pickText, pickSelection, pickCount, tokenEstimate, NO_PICK } from "../../src/ai/pick";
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
  const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) as PartData : null;
  return { r, data, names: r.body?.names ?? [] };
};
const host: ScriptHost = {
  async build(doc: PartDoc) {
    const { r, data, names } = await built(doc);
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: names, props: r.body ? modeller!.props(r.body) : null });
  },
};
const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY");
s.rect(0, 0, 60, 40);
const base = p.extrude(s, 10);`;

test("AT-AI2-1 a picked edge goes with the request and the fillet lands on it", async () => {
  const made = await runMacro(PLATE, null, host, () => {});
  assert.ok(made.ok && made.doc, made.error);
  const doc = made.doc as PartDoc;
  const { data, names } = await built(doc);
  assert.ok(data);
  const i = data!.edges.findIndex(e => e.type === "line" && Math.abs(e.length - 10) < 1e-6);
  assert.ok(i >= 0, "a vertical edge");
  const owner = (n: string) => doc.features.find(f => f.id === n.split(":")[0])?.name ?? null;
  const pick = pickFacts(data, names, [], [data!.edges[i], data!.edges[i]], owner);
  assert.equal(pickCount(pick), 1, "deduped");
  const e = pick.edges[0];
  assert.equal(e.kind, "line");
  assert.equal(e.length, 10);
  assert.ok(e.dir && Math.abs(Math.abs(e.dir[2]) - 1) < 1e-6);
  const text = pickText(pick);
  for (const n of e.faces) assert.ok(text.includes(n), n);
  assert.ok(text.includes("mc.selection()"));
  // The stand-in model's answer, run as the assistant runs it.
  const r = await runMacro("const p = mc.part;\np.fillet(mc.selection().edges, 3);", doc, host, () => {}, "dev", pickSelection(pick));
  assert.ok(r.ok && r.doc, r.error);
  const b = await host.build(r.doc as PartDoc);
  assert.ok(b.ok, JSON.stringify(b.errors));
  const want = 24000 - 10 * (9 - 9 * Math.PI / 4);
  assert.ok(Math.abs(b.volume - want) <= want * 1e-6, `${b.volume} ≠ ${want}`);
});

test("faces carry kind, feature, normal; round faces their axis and radius", async () => {
  const made = await runMacro(PLATE + `\nconst h = p.sketch(base.face("top"));\nh.circle(0, 0, 5);\np.cut(h);`, null, host, () => {});
  assert.ok(made.ok, made.error);
  const doc = made.doc as PartDoc;
  const { data, names } = await built(doc);
  const owner = (n: string) => doc.features.find(f => f.id === n.split(":")[0])?.name ?? null;
  const top = data!.faces.findIndex(f => f.type === "plane" && f.normal && f.normal[2] > 0.99);
  const bore = data!.faces.findIndex(f => f.type === "cylinder");
  const p = pickFacts(data, names, [top, bore], [], owner);
  assert.equal(p.faces.length, 2);
  assert.equal(p.faces[0].kind, "plane");
  assert.equal(p.faces[0].feature, "Extrude1");
  assert.ok(!p.faces[0].axis);
  assert.equal(p.faces[1].kind, "cylinder");
  assert.equal(p.faces[1].radius, 5);
  assert.equal(p.faces[1].feature, "Cut1");
  assert.deepEqual(pickSelection(p).faces, [names[top], names[bore]]);
});

test("nothing picked: no prompt text; tokens round to 100", () => {
  assert.equal(pickText(NO_PICK), "");
  assert.equal(pickFacts(null, [], [0], [], () => null).faces.length, 0);
  assert.equal(tokenEstimate(10), 100);
  assert.equal(tokenEstimate(4000), 1000);
  assert.equal(tokenEstimate(4250), 1100);
});
