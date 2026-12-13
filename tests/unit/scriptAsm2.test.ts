// Assembly macros, round two (docs/FRS-scripting.md SC12a, AT-SC12-1..5): asm.build() solves and weighs,
// asm.interference(), asm.replace() and sub-assemblies, with parts built by a Modeller as on the page.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { AsmDoc } from "../../src/asm/types";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { buildAsmNode } from "./asmHost";

const host: ScriptHost = { async build() { throw new Error("no part builds here"); }, buildAsm: buildAsmNode };
async function run(code: string) {
  const logs: string[] = [];
  const r = await runMacro(code, null, host, (k, t) => logs.push(`${k}: ${t}`));
  // A run's return value comes back as its JSON text.
  return { ...r, logs, value: typeof r.value === "string" ? JSON.parse(r.value) : r.value };
}

// A 100 × 60 × 20 steel plate with a Ø8 hole through it, and a Ø8 × 30 steel pin standing in the hole's mouth.
const PIN = `
  const a = mc.newAsm("Pin joint");
  const plate = a.newPart("Plate");
  plate.material = "Steel (carbon)";
  let s = plate.sketch("XY");
  const sides = s.rect(0, 0, 100, 60);
  const base = plate.extrude(s, 20);
  const hs = plate.sketch(base.face("top"));
  const hole = hs.circle(0, 0, 4);
  const cut = plate.cut(hs, { end: "through" });
  const pin = a.newPart("Pin");
  pin.material = "Steel (carbon)";
  s = pin.sketch("XY");
  const rim = s.circle(0, 0, 4);
  const body = pin.extrude(s, 30);
  const P = a.insert(plate);
  const Q = a.insert(pin, { at: [200, 10, -40] });
  a.mate("concentric", P.ref(cut.face(hole)), Q.ref(body.face(rim)));
  a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));
`;
const near = (a: number, b: number, tol: number, what: string) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} against ${b}`);

type Info = import("../../src/script/asmBuild").AsmBuildInfo;
const V_PLATE = 120000 - 16 * Math.PI * 20, V_PIN = 16 * Math.PI * 30, RHO = 7.85e-6; // kg/mm³

test("AT-SC12-1 build() solves the mates and weighs the assembly", async () => {
  const r = await run(`${PIN}
    const b = await a.build();
    return { b, kept: a.components()[1].at };`);
  assert.ok(r.ok, r.error ?? "");
  const { b, kept } = r.value as { b: Info; kept: number[] };
  assert.equal(b.ok, true);
  assert.deepEqual(b.problems, []);
  assert.equal(b.free, 1, "the pin may still turn about its axis");
  const q = b.components[1];
  near(q.at[0], 0, 1e-5, "pin x"); near(q.at[1], 0, 1e-5, "pin y"); near(q.at[2], 20, 1e-5, "pin z");
  near(kept[2], 20, 1e-5, "the solved place is kept on the component");
  assert.equal(b.instances, 2);
  near(b.volume, V_PLATE + V_PIN, 0.05, "volume");
  near(b.mass!, (V_PLATE + V_PIN) * RHO, 1e-6, "mass");
  near(b.com![2], (V_PLATE * 10 + V_PIN * 35) / (V_PLATE + V_PIN), 1e-4, "centre of mass z");
  // About the vertical axis: the plate's m(a² + b²)/12 less the hole's m r²/2 plus the pin's.
  const izz = (120000 * RHO) * (100 * 100 + 60 * 60) / 12 - (V_PLATE === 0 ? 0 : 16 * Math.PI * 20 * RHO * 8) + V_PIN * RHO * 8;
  near(b.inertia!.atCom.zz, izz, 0.01, "Izz at the centre of mass");
  near(b.box!.max[2], 50, 1e-5, "top of the pin");
});

test("AT-SC12-2 a conflicting mate and a part with no material are reported, not thrown", async () => {
  const r = await run(`${PIN}
    a.mate("distance", P.ref(base.face("top")), Q.ref(body.face("bottom")), 5);
    pin.material = null;
    return await a.build();`);
  assert.ok(r.ok, r.error ?? "");
  const b = r.value as Info;
  assert.equal(b.ok, false);
  assert.ok(b.problems.some(p => p.why === "conflict"), JSON.stringify(b.problems));
  assert.equal(b.mass, null);
  assert.deepEqual(b.unweighed, ["Pin"]);
  assert.equal(b.inertia, null);
});

test("AT-SC12-3 interference() lists overlapping components by name with the shared volume", async () => {
  const r = await run(`${PIN}
    a.insert(pin, { at: [30, 0, 0], fixed: true });
    return await a.interference();`);
  assert.ok(r.ok, r.error ?? "");
  const o = r.value as { a: string; b: string; volume: number }[];
  assert.equal(o.length, 1, JSON.stringify(o));
  assert.deepEqual([o[0].a, o[0].b].sort(), ["Pin<2>", "Plate<1>"]);
  near(o[0].volume, 16 * Math.PI * 20, 0.5, "pin inside the plate");
});

test("AT-SC12-4 replace() swaps the part and drops mates on faces the new part lacks", async () => {
  const r = await run(`${PIN}
    const peg = a.newPart("Peg");
    const ps = peg.sketch("XY");
    ps.rect(0, 0, 8, 8);
    peg.extrude(ps, 30);
    const res = a.replace(Q, peg);
    return { lost: res.lost, parts: a.parts().map(p => p.name), mates: a.mates().map(m => m.name), comp: a.component(Q.name).part };`);
  assert.ok(r.ok, r.error ?? "");
  const v = r.value as { lost: string[]; parts: string[]; mates: string[]; comp: string };
  assert.equal(v.comp, "Peg");
  assert.deepEqual(v.lost.length, 2, JSON.stringify(v.lost));
  assert.deepEqual(v.mates, []);
  assert.deepEqual(v.parts.sort(), ["Peg", "Plate"], "the pin, now unused, is gone");
  const keep = await run(`${PIN}
    const pin2 = a.newPart("Pin2");
    pin2.add(pin.json().features[0]); pin2.add(pin.json().features[1]);
    return a.replace(Q, pin2).lost;`);
  assert.ok(keep.ok, keep.error ?? "");
  assert.deepEqual(keep.value, [], "a copy with the same feature ids keeps its mates");
});

test("AT-SC12-5 a sub-assembly inserted twice moves as one and counts its parts", async () => {
  const r = await run(`
    const a = mc.newAsm("Rack");
    const shelf = a.newPart("Shelf");
    shelf.material = "Steel (carbon)";
    const ss = shelf.sketch("XY"); ss.rect(0, 0, 200, 100);
    shelf.extrude(ss, 10);
    const unit = a.newSub("Leg set");
    const leg = unit.newPart("Leg");
    leg.material = "Steel (carbon)";
    const ls = leg.sketch("XY"); ls.rect(0, 0, 10, 10);
    leg.extrude(ls, 50);
    unit.insert(leg);
    unit.insert(leg, { at: [180, 0, 0], fixed: true });
    a.insert(shelf, { at: [0, 0, 50] });
    a.insert(unit, { at: [-90, 0, 0], fixed: true });
    a.insert(unit, { at: [-90, 80, 0], fixed: true });
    const b = await a.build();
    return { b, parts: a.parts(), legs: a.sub("Leg set").components().length };`);
  assert.ok(r.ok, r.error ?? "");
  const v = r.value as { b: Info; parts: { name: string; sub: boolean }[]; legs: number };
  assert.equal(v.legs, 2);
  assert.ok(v.parts.some(p => p.name === "Leg set" && p.sub));
  assert.equal(v.b.instances, 5, "the shelf and four legs");
  const vol = 200 * 100 * 10 + 4 * 10 * 10 * 50;
  near(v.b.volume, vol, 0.01, "volume");
  near(v.b.mass!, vol * RHO, 1e-6, "mass");
  near(v.b.com![2], (200000 * 55 + 20000 * 25) / vol, 1e-4, "centre of mass z");
  near(v.b.box!.min[0], -100, 1e-6, "box: the shelf");
  near(v.b.box!.max[1], 85, 1e-6, "box: the second leg set");
});

test("AT-SC12-5b a sub-assembly cannot be mated as a whole", async () => {
  const r = await run(`
    const a = mc.newAsm("A");
    const p = a.newPart("Plate"); const s = p.sketch("XY"); s.rect(0, 0, 10, 10); const f = p.extrude(s, 5);
    const u = a.newSub("U");
    a.insert(p);
    const c = a.insert(u);
    c.ref(f.face("top"));`);
  assert.equal(r.ok, false);
  assert.match(r.error ?? "", /sub-assembly/);
});
