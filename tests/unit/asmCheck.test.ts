// AI10 Check my assembly (docs/FRS-ai.md AT-AI10-1..3): rules over components, mates and the solver's answer,
// and the kernel's overlaps joined by top-level component.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkAssembly, clashPairs, summary, type AsmCheckFacts, type CheckComp, type CheckMate } from "../../src/ai/asmCheck";
import { Assembler } from "../../src/kernel/assembly";
import type { AsmDoc } from "../../src/asm/types";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { buildAsmNode } from "./asmHost";
import { occ } from "./occ";

const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const at = (x: number, y = 0, z = 0) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const comp = (id: string, o: Partial<CheckComp> = {}): CheckComp => ({ id, name: `${id}<1>`, part: id, fixed: false, suppressed: false, tf: I, ...o });
const mate = (id: string, a: string, b: string, o: Partial<CheckMate> = {}): CheckMate =>
  ({ id, name: id, type: "coincident", refs: [`${a}|f1`, `${b}|f2`], comps: [a, b], suppressed: false, ...o });
const kinds = (f: AsmCheckFacts) => checkAssembly(f).map(x => `${x.kind}:${x.mate ?? x.comp}`);

test("AT-AI10-1 an unmated component, then nothing fixed first", () => {
  const f: AsmCheckFacts = { comps: [comp("A", { fixed: true }), comp("B", { tf: at(60) })], mates: [], solved: null };
  assert.deepEqual(kinds(f), ["nomates:B"]);
  const s = summary(f);
  assert.equal(s.state, "Under defined");
  assert.equal(s.free, 6);
  f.comps[0].fixed = false;
  const all = checkAssembly(f);
  assert.equal(all[0].kind, "nofix");
  assert.equal(all[0].level, "critical");
  assert.equal(all[0].comp, "A");
  assert.deepEqual(all.slice(1).map(x => x.kind), ["nomates", "nomates"]);
  // A suppressed component is left out.
  f.comps[1].suppressed = true;
  assert.deepEqual(kinds(f), ["nofix:A", "nomates:A"]);
});

test("AT-AI10-2 the same mate twice, whichever way round, and ways left to move", () => {
  const m1 = mate("Coincident1", "A", "B"), m2 = mate("Coincident2", "B", "A", { refs: ["B|f2", "A|f1"], comps: ["B", "A"] });
  const f: AsmCheckFacts = { comps: [comp("A", { fixed: true }), comp("B")], mates: [m1, m2], solved: { ok: true, bad: [], missing: [], dof: { A: 0, B: 3 }, free: 3 } };
  const out = checkAssembly(f);
  assert.deepEqual(out.map(x => x.kind), ["dup", "free"]);
  assert.equal(out[0].mate, "Coincident2");
  assert.equal(out[0].other, "Coincident1");
  assert.equal(out[1].n, 3);
  assert.equal(summary(f).state, "Under defined");
  // Another type on the same faces is not a copy; a suppressed copy is not listed.
  m2.type = "parallel";
  assert.deepEqual(kinds(f), ["free:B"]);
  m2.type = "coincident"; m2.suppressed = true;
  assert.deepEqual(kinds(f), ["free:B"]);
  f.solved!.dof.B = 0;
  assert.equal(summary(f).state, "Fully defined");
  assert.deepEqual(kinds(f), []);
});

test("mates that fail, lost faces, mates between fixed parts and stacked copies", () => {
  const f: AsmCheckFacts = {
    comps: [comp("A", { fixed: true }), comp("B", { fixed: true, tf: at(50) }), comp("C", { part: "A" }), comp("D", { part: "A", tf: at(1e-6) })],
    mates: [mate("M1", "A", "B"), mate("M2", "A", "C"), mate("M3", "A", "D", { refs: ["A|f1", "D|f9"] })],
    solved: { ok: false, bad: ["M2"], missing: ["M3"], dof: { A: 0, B: 0, C: 0, D: 0 }, free: 0 },
  };
  const out = checkAssembly(f);
  assert.deepEqual(out.map(x => `${x.kind}:${x.mate ?? x.comp}`), ["bad:M2", "missing:M3", "fixedpair:M1", "stacked:C", "stacked:D"]);
  assert.deepEqual(out.filter(x => x.level === "critical").length, 2);
  assert.equal(out[3].other, "A<1>");
  assert.equal(summary(f).state, "Over defined");
});

test("clashPairs joins children by top-level component and sorts by volume", () => {
  const top = (id: string) => id.split("/")[0];
  const out = clashPairs([
    { a: "S/x", b: "B", volume: 10, position: [0, 0, 0, 2, 0, 0, 0, 2, 0] },
    { a: "B", b: "S/y", volume: 30, position: [] },
    { a: "S/x", b: "S/y", volume: 5, position: [] },
    { a: "A", b: "B", volume: 100, position: [3, 3, 3] },
  ], top);
  assert.deepEqual(out.map(c => `${c.a}|${c.b}|${c.volume}`), ["A|B|100", "B|S|40"]);
  assert.deepEqual(out[1].at, [2 / 3, 2 / 3, 0]);
});

test("AT-AI10-3 a block moved 5 mm into another overlaps by 1,000 mm³", async () => {
  const host: ScriptHost = { async build() { throw new Error("no part builds"); }, buildAsm: buildAsmNode };
  const r = await runMacro(`
    const a = mc.newAsm("Blocks");
    const p = a.newPart("Block");
    const s = p.sketch("XY");
    s.rect(20, 10, 40, 20);
    p.extrude(s, 10);
    a.insert(p);
    a.insert(p, { at: [35, 0, 0] });
    return a.json();`, null, host, () => {});
  assert.ok(r.ok, r.error ?? "");
  const doc = (typeof r.value === "string" ? JSON.parse(r.value) : r.value) as AsmDoc;
  const asm = new Assembler(await occ());
  const { placed } = asm.evaluate(doc, 1);
  const pairs = clashPairs(asm.interference(placed), id => id);
  assert.equal(pairs.length, 1);
  assert.ok(Math.abs(pairs[0].volume - 1000) < 10, String(pairs[0].volume));
  assert.ok(pairs[0].at && Math.abs(pairs[0].at[0] - 37.5) < 2.5, JSON.stringify(pairs[0].at));
});
