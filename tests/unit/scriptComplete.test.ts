// Completion and signature help in the Macros editor (FR-SC-091, AT-SC5-3): what is offered where.
import { test } from "node:test";
import assert from "node:assert/strict";
import { completeAt, contextAt, paramsOf, signatureAt } from "../../src/script/complete";

/** Completion at the "|" in the text. */
const at = (s: string, force = false) => { const i = s.indexOf("|"); return completeAt(s.replace("|", ""), i, force); };
const names = (s: string, force = false) => at(s, force)?.items.map(x => x.name) ?? null;

test("AT-SC5-3 part. offers extrude", () => {
  assert.ok(names("part.|")!.includes("extrude"));
  assert.equal(names("part.ext|")![0], "extrude");
  assert.equal(at("part.ext|")!.owner, "Part");
  const c = at("mc.part.ex|tra");
  assert.deepEqual([c!.from, c!.to], [8, 13]);
});

test("variables, await, ?? and for…of carry the type", () => {
  assert.equal(at("const p = mc.part ?? mc.newPart('X');\np.|")!.owner, "Part");
  assert.equal(at("const p = mc.newPart();\nconst s = p.sketch('XY');\ns.|")!.owner, "Sketch");
  assert.ok(names("const p = mc.newPart();\nconst s = p.sketch('XY');\ns.|")!.includes("face"), "a sketch is a feature too");
  assert.equal(at("const b = await part.build();\nb.|")!.owner, "BuildInfo");
  assert.equal(at("const b = part.build();\nb.|"), null, "a promise has no members");
  assert.equal(at("for (const f of part.features()) f.|")!.owner, "FeatureInfo");
  assert.equal(at("const fs = part.features();\nfs[0].|")!.owner, "FeatureInfo");
  assert.equal(at("const a = mc.newAsm();\nconst c = a.insert(a.newPart('P'), { at: [0, 0, 0] });\nc.|")!.owner, "Component");
  assert.equal(at("mc.part!.feature('Sketch1').|")!.owner, "Sketch");
  assert.equal(at("mc.part?.|")!.owner, "Part");
  assert.equal(at("let s = part.sketch();\ns = 5;\ns.|"), null, "the last assignment counts");
});

test("nothing in strings, comments, after numbers or unknown objects", () => {
  assert.equal(at("log('part.|')"), null);
  assert.equal(at("// part.|"), null);
  assert.equal(at("/* part.| */"), null);
  assert.equal(at("1.|"), null);
  assert.equal(at("Math.|"), null);
  assert.equal(contextAt("`a ${part.x", 10), "code");
  assert.equal(contextAt("`a ${part.x} b", 13), "string");
});

test("Ctrl+Space with no dot lists the globals and declared names", () => {
  const n = names("const plate = 1;\n|", true)!;
  assert.ok(n.includes("mc") && n.includes("part") && n.includes("log") && n.includes("plate"));
  assert.equal(names("const plate = 1;\npl|")![0], "plate");
});

test("signature help names the call and the argument", () => {
  const s = (t: string) => { const i = t.indexOf("|"); return signatureAt(t.replace("|", ""), i); };
  assert.equal(s("part.extrude(sk, |")!.member.name, "extrude");
  assert.equal(s("part.extrude(sk, |")!.arg, 1);
  assert.equal(s("part.extrude(f(1, 2), { depth: [1, |")!, null);
  assert.equal(s("part.fillet(part.edge(a, |b), 2)")!.member.name, "edge");
  assert.equal(s("log(1, |")!.member.name, "log");
  assert.equal(s("foo(|"), null);
  const ex = s("part.extrude(|")!.member;
  assert.deepEqual(paramsOf(ex), ["sketch: Sketch | string", "depth?: Num | ExtrudeOptions"]);
});
