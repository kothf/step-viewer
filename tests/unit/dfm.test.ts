// AI3 manufacturability checks (docs/FRS-ai.md AT-AI3-1..5): kernel checks on built parts, no model and no key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { audit, findingText, PRESETS, type Finding, type Process } from "../../src/ai/dfm";
import { castOf } from "../../src/ai/dfmCast";
import { Modeller } from "../../src/kernel/model";
import { analyzeMesh, type PartData } from "../../src/topology";
import type { Feature, PartDoc, SketchFeature, SkEnt } from "../../src/model/types";
import type { SmBaseFeature, SmFlangeFeature } from "../../src/sheetmetal/types";
import { buildInfo } from "../../src/script/buildInfo";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import { occ } from "./occ";

let modeller: Modeller | null = null;
const built = async (doc: PartDoc) => {
  modeller ??= new Modeller(await occ());
  const r = modeller.evaluate(doc);
  assert.deepEqual(r.statuses.filter(s => !s.ok), []);
  const data = analyzeMesh(modeller.mesh(r.body!, doc.name, [0.7, 0.7, 0.7]) as never) as PartData;
  return { r, data, names: r.body?.names ?? [] };
};
const host: ScriptHost = {
  async build(doc: PartDoc) {
    const { r, data, names } = await built(doc);
    return buildInfo(doc, { statuses: r.statuses, data, faceNames: names, props: r.body ? modeller!.props(r.body) : null });
  },
};
const part = async (code: string) => {
  const made = await runMacro(code, null, host, () => {});
  assert.ok(made.ok && made.doc, made.error);
  return built(made.doc as PartDoc);
};
const check = (data: PartData, process: Process, up: [number, number, number] = [0, 0, 1], over: Partial<typeof PRESETS.fdm> = {}, extra = {}) =>
  audit({ data, process, limits: { ...PRESETS[process], ...over }, up, cast: castOf(data), ...extra });
const text = (f: Finding) => { const t = findingText(f); return t.key.replace(/\{(\w+)\}/g, (_m, k) => t.params[k]); };
const kinds = (fs: Finding[], k: string) => fs.filter(f => f.kind === k);

const PLATE = `const p = mc.newPart("Plate");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const base = p.extrude(s, 4);`;

test("AT-AI3-1 a thin fin is one critical wall finding; the plate alone has none", async () => {
  const plain = await part(PLATE);
  assert.deepEqual(check(plain.data, "fdm"), []);
  const fin = await part(PLATE + `\nconst f = p.sketch(base.face("top")); f.rect(0, 0, 0.6, 20); p.extrude(f, 30);`);
  const fs = check(fin.data, "fdm");
  const w = kinds(fs, "wall");
  assert.equal(w.length, 1, fs.map(text).join("; "));
  assert.equal(w[0].level, "critical");
  assert.equal(text(w[0]), "Wall 0.60 mm, at least 0.80 mm");
  // Both big sides of the fin are in the finding.
  const big = fin.data.faces.filter(f => f.type === "plane" && Math.abs(f.area - 600) < 1e-3).map(f => f.id);
  assert.equal(big.length, 2);
  for (const id of big) assert.ok(w[0].faces.includes(id));
});

const BLOCK = (h: number, pw: number, pd: number, depth: number) => `const p = mc.newPart("Block");
const s = p.sketch("XY"); s.rect(0, 0, 60, 40);
const block = p.extrude(s, ${h});
const k = p.sketch(block.face("top")); k.rect(0, 0, ${pw}, ${pd});
const pocket = p.cut(k, ${depth});`;

test("AT-AI3-2 inside corners against the tool radius", async () => {
  const sharp = check((await part(BLOCK(20, 30, 20, 10))).data, "cnc");
  assert.equal(kinds(sharp, "corner").length, 4, sharp.map(text).join("; "));
  assert.ok(kinds(sharp, "corner").every(f => f.level === "critical"));
  assert.equal(text(kinds(sharp, "corner")[0]), "Sharp inside corner: the tool leaves at least R 3.00 mm");
  assert.equal(kinds(sharp, "pocket").length, 0);
  const r2 = check((await part(BLOCK(20, 30, 20, 10) + `\np.fillet(pocket.edges("sides"), 2);`)).data, "cnc");
  assert.equal(kinds(r2, "corner").length, 0, r2.map(text).join("; "));
  assert.equal(kinds(r2, "radius").length, 4, r2.map(text).join("; "));
  assert.ok(kinds(r2, "radius").every(f => f.level === "warning" && text(f) === "Corner radius 2.00 mm, at least 3.00 mm"));
  const r4 = check((await part(BLOCK(20, 30, 20, 10) + `\np.fillet(pocket.edges("sides"), 4);`)).data, "cnc");
  assert.equal(kinds(r4, "corner").length + kinds(r4, "radius").length, 0, r4.map(text).join("; "));
});

const TEE = (pts: [number, number][]) => `const p = mc.newPart("Tee");
const s = p.sketch("XY"); s.polyline(${JSON.stringify(pts)}, true);
p.extrude(s, 10);`;

test("AT-AI3-3 overhangs from the build direction; the bed is not one", async () => {
  // Built along +Y: the post stands on y = 0.
  const tee = await part(TEE([[-5, 0], [5, 0], [5, 20], [15, 20], [15, 25], [-15, 25], [-15, 20], [-5, 20]]));
  const fs = check(tee.data, "fdm", [0, 1, 0]);
  const o = kinds(fs, "overhang");
  assert.equal(o.length, 2, fs.map(text).join("; "));
  assert.ok(o.every(f => f.level === "warning" && text(f) === "Overhang 90°, at most 45° from vertical"));
  const bed = tee.data.faces.find(f => f.type === "plane" && f.normal && f.normal[1] < -0.99 && Math.abs(f.centroid[1]) < 1e-6)!;
  assert.ok(bed && !o.some(f => f.faces.includes(bed.id)));
  const ok = await part(TEE([[-5, 0], [5, 0], [5, 20], [15, 30], [15, 35], [-15, 35], [-15, 30], [-5, 20]]));
  const fs2 = check(ok.data, "fdm", [0, 1, 0]);
  assert.equal(kinds(fs2, "overhang").length, 0, fs2.map(text).join("; "));
});

test("AT-AI3-4 deep narrow pockets against the depth limit", async () => {
  const deep = kinds(check((await part(BLOCK(60, 30, 10, 50))).data, "cnc"), "pocket");
  assert.equal(deep.length, 1);
  assert.equal(deep[0].level, "warning");
  assert.equal(text(deep[0]), "Pocket 50.00 mm deep, 10.00 mm wide: 5.0 × the width, at most 4.0 ×");
  const mid = kinds(check((await part(BLOCK(60, 30, 10, 35))).data, "cnc"), "pocket");
  assert.equal(mid.length, 1);
  assert.equal(mid[0].level, "advice");
});

const rect = (id: string, x0: number, y0: number, x1: number, y1: number): SketchFeature => {
  const P = (k: string, x: number, y: number): SkEnt => ({ id: `${id}p${k}`, t: "point", x, y });
  return {
    id, type: "sketch", name: id, plane: { std: "XY" }, rels: [], dims: [], ents: [
      P("1", x0, y0), P("2", x1, y0), P("3", x1, y1), P("4", x0, y1),
      { id: `${id}l1`, t: "line", a: `${id}p1`, b: `${id}p2` }, { id: `${id}l2`, t: "line", a: `${id}p2`, b: `${id}p3` },
      { id: `${id}l3`, t: "line", a: `${id}p3`, b: `${id}p4` }, { id: `${id}l4`, t: "line", a: `${id}p4`, b: `${id}p1` },
    ],
  };
};
const sheetDoc = (r: number): PartDoc => {
  const base: SmBaseFeature = { id: "b", type: "smbase", name: "Base-Flange1", sketch: "s", thickness: { v: 2 }, radius: { v: r }, depth: { v: 40 }, k: 0.5 };
  const fl: SmFlangeFeature = { id: "f", type: "smflange", name: "Edge-Flange1", edges: [{ faces: ["b:p0:top", "b:p0:sl1"] }], length: { v: 30 }, angle: { v: Math.PI / 2 } };
  const features: Feature[] = [rect("s", 0, 0, 100, 50), base, fl];
  return { schema: 1, kind: "part", id: "d", name: "t", units: { length: "mm", decimals: 2 }, props: {}, features, rollback: null };
};

test("AT-AI3-5 bend radius against the thickness", async () => {
  for (const r of [1, 2]) {
    const { r: rb, data, names } = await built(sheetDoc(r));
    const st = rb.sheet!;
    const fs = check(data, "sheet", [0, 0, 1], {}, { sheet: { T: st.T, bends: st.bends }, names });
    if (r === 2) { assert.deepEqual(fs, []); continue; }
    assert.equal(fs.length, 1, fs.map(text).join("; "));
    assert.equal(text(fs[0]), "Bend radius 1.00 mm, at least 2.00 mm");
    assert.ok(fs[0].faces.length >= 2, "the bend's faces light up");
    for (const i of fs[0].faces) assert.ok(names[i].startsWith(st.bends[0].id + ":"), names[i]);
  }
});
