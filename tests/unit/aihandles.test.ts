// Handles on the result under review (docs/FRS-ai.md 7, AIV1): where each variable's arrow goes and how far it moves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import type { PartDoc } from "../../src/model/types";
import { runMacro } from "../../src/script/run";
import { buildInfo } from "../../src/script/buildInfo";
import type { ScriptHost } from "../../src/script/api";
import { measureHandles, literalLength, lengthText, withVar, handleVars, probeStep, newProblem, niceStep, dragValue, type Built } from "../../src/ai/visual/probe";

import { occ } from "./occ";

const BRACKET = `const p = mc.part ?? mc.newPart("Bracket");
p.setVar("W", "60 mm");
p.setVar("D", "40 mm");
p.setVar("H", "30 mm");
p.setVar("T", "4 mm");
const s = p.sketch("XY");
s.rect(0, 0, "W", "D");
const base = p.extrude(s, "T");
const u = p.sketch("XY");
u.rect(0, 18, "W", 4);
p.extrude(u, "H");
const h = p.sketch(base.face("top"));
h.circle(-15, -5, 2.75);
h.circle(15, -5, 2.75);
p.cut(h);`;

const PLATE = `const p = mc.part ?? mc.newPart("Plate");
p.setVar("Dh", "10 mm");
const s = p.sketch("XY");
s.rect(0, 0, 40, 40);
const b = p.extrude(s, 4);
const h = p.sketch(b.face("top"));
h.circle(0, 0, "Dh/2");
p.cut(h);`;

let modeller: Modeller | null = null;
async function evalDoc(doc: PartDoc) {
  modeller ??= new Modeller(await occ());
  const r = modeller.evaluate(doc);
  const data = r.body ? analyzeMesh(modeller.mesh(r.body, doc.name, [0.7, 0.7, 0.7]) as never) as PartData : null;
  return { r, data };
}
const host: ScriptHost = {
  async build(doc: PartDoc) {
    const { r, data } = await evalDoc(doc);
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: r.body?.names ?? [], props: r.body ? modeller!.props(r.body) : null });
  },
};
async function built(doc: PartDoc): Promise<Built | null> {
  const { r, data } = await evalDoc(doc);
  if (!data || !r.body) return null;
  const problems = doc.features.flatMap(f => { const s = r.statuses[f.id]; return s && !s.ok ? [`${f.name}: ${s.message ?? s.code ?? "failed"}`] : []; });
  return { set: { data, names: r.body.names }, problems };
}
async function make(code: string) {
  const r = await runMacro(code, null, host, () => {});
  assert.ok(r.ok, r.error);
  return r.doc!;
}
const near = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const volume = async (doc: PartDoc) => (await host.build(doc)).volume!;

test("AT-AIV1-1 bracket handles: face, direction and rate", async () => {
  const doc = await make(BRACKET);
  const names = handleVars(doc.vars ?? []).map(v => v.name);
  assert.deepEqual(names, ["W", "D", "H", "T"]);
  const m = await measureHandles(doc, names, built);
  const by = Object.fromEntries(m.map(x => [x.name, x.mover]));
  const H = by.H!, T = by.T!, W = by.W!, D = by.D!;
  assert.equal(H.kind, "plane"); near(Math.abs(H.rate), 1, 1e-6); near(Math.abs(H.dir![2]), 1, 1e-9);
  assert.equal(T.kind, "plane"); near(Math.abs(T.rate), 1, 1e-6); near(Math.abs(T.dir![2]), 1, 1e-9);
  assert.equal(W.kind, "plane"); near(Math.abs(W.rate), 0.5, 1e-6); near(Math.abs(W.dir![0]), 1, 1e-9);
  assert.equal(D.kind, "plane"); near(Math.abs(D.rate), 0.5, 1e-6); near(Math.abs(D.dir![1]), 1, 1e-9);
  // The arrow points the way the face goes as the value grows.
  for (const x of [H, T, W, D]) assert.ok(x.rate !== 0);
});

test("AT-AIV1-2/3 dragging H by 10 mm and W one step up", async () => {
  const doc = await make(BRACKET);
  near(await volume(withVar(doc, "H", 40)), 18049.934, 1e-3);
  assert.equal(dragValue(30, 10, 1, niceStep(30 / 20)), 40);
  // W: the label's ↑ adds 1 mm (one unit).
  near(await volume(withVar(doc, "W", 61)), 15913.934, 1e-3);
});

test("AT-AIV1-4 hole diameter: a round handle at rate 0.5", async () => {
  const doc = await make(PLATE);
  const [m] = await measureHandles(doc, ["Dh"], built);
  assert.equal(m.mover?.kind, "radius");
  near(m.mover!.rate, 0.5, 1e-6);
  // 1 mm out on the rim = 2 mm on the diameter.
  assert.equal(dragValue(10, 1, 0.5, 1), 12);
  near(await volume(withVar(doc, "Dh", 12)), 5947.611, 1e-3);
});

test("AT-AIV1-5 a probe that fails is tried the other way; a new problem is spotted", async () => {
  assert.equal(newProblem(["A: x"], ["A: x"]), "");
  assert.equal(newProblem(["A: x"], ["A: x", "Fillet1: too big"]), "Fillet1: too big");
  // A value whose larger probe would make no sense still finds its mover by going smaller.
  const doc = await make(BRACKET);
  let calls = 0;
  const failLarger = async (d: PartDoc) => {
    calls++;
    const v = literalLength(d.vars!.find(x => x.name === "H")!.expr)!.mm;
    const b = await built(d);
    return v > 30 && b ? { ...b, problems: ["Extrude2: fails"] } : b;
  };
  const [m] = await measureHandles(doc, ["H"], failLarger);
  near(Math.abs(m.mover!.rate), 1, 1e-6);
  assert.equal(calls, 3);
});

test("helpers", () => {
  assert.deepEqual(literalLength("30"), { mm: 30, unit: "mm", bare: true });
  near(literalLength("1.5 in")!.mm, 38.1, 1e-9); assert.equal(literalLength("1.5 in")!.unit, "in");
  assert.equal(literalLength("W/2"), null);
  assert.equal(lengthText(38.1 + 25.4, "in", false), "2.5 in");
  assert.equal(lengthText(40, "mm", true), "40");
  assert.deepEqual(handleVars([{ name: "A", expr: "W/2", kind: "length" }, { name: "B", expr: "5 mm", kind: "length" }, { name: "N", expr: "4", kind: "number" }]).map(v => v.name), ["B"]);
  assert.equal(probeStep(30), 3); assert.equal(probeStep(1), 0.5); assert.equal(probeStep(500), 10);
  assert.equal(niceStep(1.5), 1); assert.equal(niceStep(0.3), 0.2); assert.equal(niceStep(7), 5);
  assert.equal(dragValue(10, -20, 1, 1), 1, "never below one step");
});
