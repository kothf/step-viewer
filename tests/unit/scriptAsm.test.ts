// Assembly macros (docs/FRS-scripting.md SC4a, AT-SC4-1..4): mc.asm on the working copy, solved by the assembly solver.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh } from "../../src/topology";
import { newPart } from "../../src/model/doc";
import type { PartDoc } from "../../src/model/types";
import type { AsmDoc } from "../../src/asm/types";
import { partRefs } from "../../src/asm/refGeo";
import { solve } from "../../src/asm/solver";
import type { Geo } from "../../src/asm/solver";
import { runMacro } from "../../src/script/run";
import { checkAsm } from "../../src/script/api";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

const host: ScriptHost = { async build() { throw new Error("no builds here"); } };
async function run(code: string, start: PartDoc | AsmDoc | null = null) {
  const logs: string[] = [];
  const r = await runMacro(code, start, host, (k, t) => logs.push(`${k}: ${t}`));
  return { ...r, logs };
}

const PIN = `
  const a = mc.newAsm("Pin joint");
  const plate = a.newPart("Plate");
  let s = plate.sketch("XY");
  const sides = s.rect(0, 0, 100, 60);
  const base = plate.extrude(s, 20);
  const hs = plate.sketch(base.face("top"));
  const hole = hs.circle(0, 0, 4);
  const cut = plate.cut(hs);
  const pin = a.newPart("Pin");
  s = pin.sketch("XY");
  const rim = s.circle(0, 0, 4);
  const body = pin.extrude(s, 30);
  const P = a.insert(plate);
  const Q = a.insert(pin, { at: [200, 0, 0] });
  a.mate("concentric", P.ref(cut.face(hole)), Q.ref(body.face(rim)));
  a.mate("coincident", P.ref(base.face("top")), Q.ref(body.face("bottom")));
`;

let m: Modeller | null = null;
/** Solves an assembly the way the app does after its first build: each part's faces read from its mesh. */
async function solved(d: AsmDoc) {
  m ??= new Modeller(await occ());
  const geos = new Map<string, Map<string, Geo>>();
  for (const [k, e] of Object.entries(d.parts)) {
    const r = m.evaluate(e.doc as PartDoc);
    assert.ok(r.body, `${e.name} builds`);
    const data = analyzeMesh(m.mesh(r.body, e.name, [0.7, 0.7, 0.7]) as never);
    geos.set(k, partRefs(data, r.body.names, p => p, v => v));
  }
  return solve({ doc: d, geo: (p, f) => geos.get(p)?.get(f) ?? null, size: 100 });
}

test("AT-SC4-1 pin joint: the pin sits in the hole on the plate", async () => {
  const r = await run(PIN);
  assert.ok(r.ok, r.error);
  assert.ok(r.asm && r.asmNew);
  assert.equal(r.doc, undefined, "no part document comes out of an assembly macro");
  const d = r.asm!;
  checkAsm(d);
  assert.deepEqual(d.components.map(c => c.name), ["Plate<1>", "Pin<1>"]);
  assert.equal(d.components[0].fixed, true);
  assert.equal(d.mates.length, 2);
  assert.equal(d.components[1].tf[3], 200);
  const s = await solved(d);
  assert.ok(s.ok, `solve: ${s.bad} ${s.missing}`);
  const tf = s.tfs[d.components[1].id];
  const o = [tf[3], tf[7], tf[11]];
  assert.ok(Math.hypot(o[0], o[1], o[2] - 20) < 1e-3, `pin origin ${o}`);
});

test("AT-SC4-2 linear pattern of three pins and the BOM", async () => {
  const r = await run(`${PIN}
    a.pattern(Q, { dir: P.ref(base.face(sides[1])), count: 3, spacing: 30 });
    return a.bom();
  `);
  assert.ok(r.ok, r.error);
  assert.equal(r.asm!.patterns?.length, 1);
  assert.deepEqual(JSON.parse(r.value!), [{ item: 1, name: "Plate", qty: 1 }, { item: 2, name: "Pin", qty: 3 }]);
});

test("AT-SC4-3 move and remove in an open assembly: one summary, the mate goes with the component", async () => {
  const first = await run(PIN);
  const start = first.asm!;
  const r = await run(`
    const a = mc.asm;
    a.move("Plate<1>", { at: [0, 0, 5] });
    a.remove("Pin<1>");
    return [a.components().length, a.mates().length, a.parts().length];
  `, start);
  assert.ok(r.ok, r.error);
  assert.equal(r.value, "[1,0,1]");
  assert.deepEqual(r.asmSummary, { added: 0, changed: 1, removed: 1 });
  assert.equal(r.asmNew, false);
  assert.equal(start.components.length, 2, "the start document is untouched");
});

test("AT-SC4-4 clear errors", async () => {
  const first = await run(PIN);
  const cases: [string, RegExp][] = [
    [`mc.newPart("X")`, /An assembly is open/],
    [`const a = mc.asm; a.mate("glue", a.component("Plate<1>").ref("x:end"), a.component("Pin<1>").ref("x:end"));`, /no face|Mate type/],
    [`const a = mc.asm; a.mate("weld", "a", "b");`, /Mate type "weld"/],
    [`const a = mc.asm; a.insert("Nope");`, /no part "Nope"/],
    [`const a = mc.asm; a.mate("distance", a.component("Plate<1>").ref("x:end"), a.component("Pin<1>").ref("x:end"));`, /./],
  ];
  for (const [code, re] of cases) {
    const r = await run(code, first.asm!);
    assert.equal(r.ok, false, code);
    assert.match(r.error ?? "", re, code);
    assert.equal(r.asm, undefined);
  }
  // With a part open there is no assembly: mc.asm is null, like mc.part with nothing open.
  const none = await run(`return mc.asm === null`, newPart("T"));
  assert.equal(none.value, "true");
});

test("the Pin joint example builds, solves and lists its parts", async () => {
  const { EXAMPLES } = await import("../../src/script/macros");
  const ex = EXAMPLES.find(e => e.id === "pinjoint")!;
  const r = await run(ex.code);
  assert.ok(r.ok, r.error);
  assert.ok(r.logs.some(l => l.includes('"qty":3')), r.logs.join("\n"));
  const d = r.asm!;
  const s = await solved(d);
  assert.ok(s.ok, `solve: ${s.bad} ${s.missing}`);
  const tf = s.tfs[d.components[1].id];
  assert.ok(Math.hypot(tf[3] + 30, tf[7], tf[11] - 20) < 1e-3, `pin origin ${[tf[3], tf[7], tf[11]]}`);
});
