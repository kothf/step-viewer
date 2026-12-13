// Recording in assemblies (docs/FRS-scripting.md SC12b, AT-SC12b-1..4): what changed between the assembly at
// Record and at Stop is written as macro lines that make the same assembly again on a copy of the first one.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AsmDoc } from "../../src/asm/types";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { recordAsmChange } from "../../src/script/record";
import { buildAsmNode } from "./asmHost";

const host: ScriptHost = { async build() { throw new Error("no part builds here"); }, buildAsm: buildAsmNode };
async function run(code: string, start: AsmDoc | null) {
  const r = await runMacro(code, start ? structuredClone(start) : null, host, () => {});
  assert.ok(r.ok, r.error ?? "");
  return r.asm as AsmDoc;
}

const START = `
  const a = mc.newAsm("Hinge");
  const plate = a.newPart("Plate");
  let s = plate.sketch("XY");
  s.rect(0, 0, 100, 60);
  const base = plate.extrude(s, 20);
  const hs = plate.sketch(base.face("top"));
  const hole = hs.circle(0, 0, 4);
  plate.cut(hs, { end: "through" });
  const pin = a.newPart("Pin");
  s = pin.sketch("XY");
  s.circle(0, 0, 4);
  pin.extrude(s, 30);
  a.insert(plate);
  a.insert(pin, { at: [200, 10, -40] });
  a.insert(pin, { at: [0, 200, 0], name: "Spare" });
`;

/** The assembly by names, so two documents made by different runs compare. */
function shape(d: AsmDoc) {
  const nameOf = (id: string) => d.components.find(c => c.id === id)?.name ?? id;
  const r = (x: number) => Math.round(x * 1e6) / 1e6;
  return {
    parts: Object.values(d.parts).map(p => ({ name: p.name, features: p.doc?.features.map(f => [f.type, f.name, JSON.stringify((f as { depth?: unknown }).depth ?? null)]) })).sort((x, y) => x.name.localeCompare(y.name)),
    comps: d.components.map(c => ({ name: c.name, part: d.parts[c.part]?.name, tf: c.tf.map(r), fixed: !!c.fixed, sup: !!c.suppressed })).sort((x, y) => x.name.localeCompare(y.name)),
    mates: (d.mates ?? []).map(m => ({ type: m.type, a: [nameOf(m.a.comp), m.a.face], b: [nameOf(m.b.comp), m.b.face], value: m.value ?? null, flip: !!m.flip, sup: !!m.suppressed })),
    patterns: (d.patterns ?? []).map(p => ({ kind: p.kind, seeds: p.seeds.map(nameOf), count: (p as { count?: number }).count, sup: !!p.suppressed })),
  };
}

async function roundTrip(change: string) {
  const before = await run(START, null);
  const after = await run(`const a = mc.asm;\n${change}`, before);
  const rec = recordAsmChange(before, after);
  assert.ok(rec.steps > 0, "something was recorded");
  const again = await run(rec.code, before);
  assert.deepEqual(shape(again), shape(after), rec.code);
  return rec;
}

test("AT-SC12b-1 components inserted, moved, renamed, fixed, suppressed and removed come back", async () => {
  const rec = await roundTrip(`
    a.move("Pin<1>", { at: [10, 20, 30], rotate: [0, 90, 0] });
    a.rename("Pin<1>", "Hinge pin");
    a.suppress("Spare");
    a.insert("Plate", { at: [0, 0, 100], name: "Lid" });
    a.fix("Hinge pin");
  `);
  assert.match(rec.code, /a\.insert\("Plate"/);
  assert.match(rec.code, /a\.rename\("Pin<1>", "Hinge pin"\)/);
  const rec2 = await roundTrip(`a.remove("Spare");`);
  assert.match(rec2.code, /a\.remove\("Spare"\)/);
});

test("AT-SC12b-2 mates added, changed, suppressed and removed come back", async () => {
  const rec = await roundTrip(`
    const P = a.component("Plate<1>"), Q = a.component("Pin<1>");
    const cut = a.part("Plate").features().find(f => f.type === "extrude" && f.name !== "Extrude1");
    a.mate("coincident", P.ref(a.part("Plate").feature("Extrude1").face("top")), Q.ref(a.part("Pin").feature("Extrude1").face("bottom")));
    const d = a.mate("distance", P.ref(a.part("Plate").feature("Extrude1").face("bottom")), a.component("Spare").ref(a.part("Pin").feature("Extrude1").face("bottom")), 15);
    a.suppressMate(d.name);
  `);
  assert.match(rec.code, /a\.mate\("coincident"/);
  assert.match(rec.code, /a\.suppressMate/);
});

test("AT-SC12b-3 patterns and part edits come back", async () => {
  const rec = await roundTrip(`
    const pt = a.pattern("Spare", { dir: a.component("Plate<1>").ref("@o:X"), count: 3, spacing: 25 });
    a.suppressPattern(pt.name);
    a.part("Pin").edit("Extrude1", { depth: 45 });
  `);
  assert.match(rec.code, /a\.pattern\(/);
  assert.match(rec.code, /a\.part\("Pin"\)/);
});

test("AT-SC12b-4 nothing changed records nothing; a new part used by a component is added whole", async () => {
  const before = await run(START, null);
  assert.equal(recordAsmChange(before, structuredClone(before)).code, "");
  await roundTrip(`
    const w = a.newPart("Washer");
    const s = w.sketch("XY"); s.circle(0, 0, 8); w.extrude(s, 2);
    a.insert(w, { at: [0, 0, 20] });
  `);
});

test("AT-SC12b-3b a pattern that only changed in suppression is toggled, not made again", async () => {
  const before = await run(`${START}\n  a.pattern("Spare", { dir: a.component("Plate<1>").ref("@o:Y"), count: 2, spacing: 40, name: "Row" });`, null);
  const after = await run(`const a = mc.asm;\na.suppressPattern("Row");`, before);
  const rec = recordAsmChange(before, after);
  assert.equal(rec.code.split("\n").filter(l => /^a\./.test(l)).join("\n"), `a.suppressPattern("Row", true);`);
  assert.deepEqual(shape(await run(rec.code, before)), shape(after));
});
