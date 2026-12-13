// AI8 Check my study (docs/FRS-ai.md AT-AI8-1..3): what a study lacks before it is solved and what its results say.
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkStudy, readResults, SETUP_NOTE, type StudyFacts } from "../../src/ai/studyCheck";
import { newStudy, type Study } from "../../src/sim/types";
import type { MatRef } from "../../src/tools/materials";

const S235: MatRef = { name: "Steel S235JR", density: 7.85, E: 210000, nu: 0.3, sy: 235, su: 360 } as MatRef;
const face = (n: string) => ({ names: [n], hint: [0, 0, 0] }) as never;
const facts = (study: Study, over: Partial<StudyFacts> = {}): StudyFacts => ({ study, asm: false, mat: S235, size: 102, names: {}, solving: false, results: null, ...over });
const keys = (f: StudyFacts) => checkStudy(f).map(x => x.key);

function plate(): Study {
  const st = newStudy([], "static");
  st.supports.push({ id: "s1", type: "fixed", faces: [face("end")] } as never);
  st.loads.push({ id: "l1", type: "force", faces: [face("tip")], comp: [{ v: 0 }, { v: 0 }, { v: -100 }] } as never);
  return st;
}

test("AT-AI8-1: a set-up plate has nothing to fix; its results hold, then go stale", () => {
  const st = plate();
  const before = checkStudy(facts(st));
  assert.deepEqual(before.map(x => x.key), ["unsolved"]);
  assert.equal(before[0].fix, "solve");
  // 100 N on a 100 × 20 × 5 cantilever: σ = 6FL/(bh²) = 120 MPa, SF = 235 / 120 ≈ 1.96
  const r = { stale: false, maxVm: 121, realVm: 120, sf: 235 / 120, maxU: 0.38, error: 1.2 };
  const after = checkStudy(facts(st, { results: r }));
  const holds = after.find(x => x.key === "holds")!;
  assert.equal(holds.level, "ok");
  assert.equal(holds.params!.sf, 1.96);
  assert.ok(!after.some(x => x.level === "bad" || x.level === "warn"));
  const stale = checkStudy(facts(st, { results: { ...r, stale: true } }));
  assert.equal(stale[0].key, "stale");
  assert.equal(stale[0].fix, "solve");
});

test("AT-AI8-2: no material, an edge load and no support", () => {
  const st = newStudy([], "static");
  st.loads.push({ id: "l1", type: "force", on: "edges", faces: [], edges: [{ faces: ["a", "b"], hint: [0, 0, 0] }], comp: [{ v: 0 }, { v: 0 }, { v: -10 }] } as never);
  const out = checkStudy(facts(st, { mat: null }));
  const k = out.map(x => x.key);
  assert.ok(k.includes("mat") && k.includes("support") && k.includes("sing:l1"), k.join());
  assert.equal(out.find(x => x.key === "mat")!.fix, "mat");
  assert.equal(out.find(x => x.key === "support")!.fix, "fixed");
  // nothing to solve while a problem is left
  assert.equal(out.find(x => x.key === "unsolved")!.fix, undefined);
  // the worst first
  assert.equal(out[0].level, "bad");
});

test("AT-AI8-3: sliding only, gravity with no density, a film of 1e6", () => {
  const st = newStudy([], "static");
  st.supports.push({ id: "s1", type: "sliding", faces: [face("bottom")] } as never);
  st.loads.push({ id: "l1", type: "gravity", faces: [], comp: [{ v: 0 }, { v: 0 }, { v: -9810 }] } as never);
  const k = keys(facts(st, { mat: { ...S235, density: 0 } }));
  assert.ok(k.includes("sliding") && k.includes("dens:l1"), k.join());
  const th = newStudy([], "thermal");
  th.supports.push({ id: "s1", type: "conv", faces: [face("top")], h: 1e6, ambient: 25 } as never);
  const kt = keys(facts(th, { mat: { ...S235, k: 50 } as MatRef }));
  assert.ok(kt.includes("film:s1") && kt.includes("heat"), kt.join());
});

test("items with nothing picked, the heat's way out, thermal conductivity", () => {
  const th = newStudy([], "thermal");
  th.loads.push({ id: "l1", type: "hflux", faces: [], value: { v: 1000 } } as never);
  const out = checkStudy(facts(th));
  const k = out.map(x => x.key);
  assert.ok(k.includes("matk") && k.includes("pick:l1") && k.includes("out"), k.join());
  assert.equal(out.find(x => x.key === "out")!.fix, "surround");
  assert.equal(out.find(x => x.key === "pick:l1")!.fix, "edit:l1");
  // convection on all open surfaces needs no picks
  th.supports.push({ id: "s1", type: "conv", faces: [], all: true, h: 10, ambient: 25 } as never);
  assert.ok(!keys(facts(th, { mat: { ...S235, k: 50 } as MatRef })).includes("pick:s1"));
});

test("result verdicts: fails, thin, singular, large move, high error, modal, buckling, thermal", () => {
  const k = (r: object, kind: Study["kind"] = "static") => readResults(kind, { stale: false, ...r }, 100).map(x => `${x.level}:${x.key}`);
  assert.deepEqual(k({ sf: 0.8, maxU: 0.1 }), ["bad:fails"]);
  assert.deepEqual(k({ sf: 1.2, singular: true, realVm: 150, maxU: 2, error: 9 }), ["warn:thin", "warn:singular", "warn:bigmove", "warn:error"]);
  assert.deepEqual(k({ sf: null, maxVm: 40 }), ["info:nosf"]);
  assert.deepEqual(k({ f1: 812, rigid: 6 }, "modal"), ["ok:f1", "info:rigid"]);
  assert.deepEqual(k({ factor: 0.7 }, "buckling"), ["bad:buckles"]);
  assert.deepEqual(k({ factor: 3 }, "buckling"), ["ok:nobuckle"]);
  assert.deepEqual(k({ tmax: 85, tmin: 30 }, "thermal"), ["ok:temps"]);
});

test("suppressed items are left out; flow studies are not checked here; the setup note never solves", () => {
  const st = plate();
  st.suppressed = ["s1"];
  const k = keys(facts(st));
  assert.ok(k.includes("support") && k.includes("off"), k.join());
  assert.deepEqual(checkStudy(facts(newStudy([], "flow"))), []);
  assert.match(SETUP_NOTE, /newStudy/);
  assert.doesNotMatch(SETUP_NOTE, /part\.solve\(/);
});
