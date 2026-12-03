// STEP files read in pieces on several cores (src/stepSplit.ts): the pieces read with occt-import-js and joined
// give the tree, names, colours and faces of one read of the whole file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { addItem, joinTrees, removeRefs, splitStep } from "../../src/stepSplit";

const files = join(process.cwd(), "node_modules/occt-import-js/test/testfiles/cax-if");
const params = { linearUnit: "millimeter", linearDeflectionType: "bounding_box_ratio", linearDeflection: 0.0008, angularDeflection: 0.25 };

test("references come out of lists and items go in", () => {
  const s = "#5=SHAPE_REPRESENTATION('',(#1,#2,#3),#9);";
  assert.equal(removeRefs(s, [s.indexOf("#2")]), "#5=SHAPE_REPRESENTATION('',(#1,#3),#9);");
  assert.equal(removeRefs(s, [s.indexOf("#1"), s.indexOf("#2"), s.indexOf("#3")]), "#5=SHAPE_REPRESENTATION('',(),#9);");
  assert.equal(addItem("#5=SHAPE_REPRESENTATION('',(),#9);", 12), "#5=SHAPE_REPRESENTATION('',(#12),#9);");
});

test("a single small part does not split", () => {
  const b = new Uint8Array(readFileSync(join(files, "s1-c5-214/FOOT.stp")));
  const info: { reason?: string } = {};
  assert.equal(splitStep(b, { pieces: 2 }, info), null);
  assert.ok(info.reason);
});

for (const f of ["as1-oc-214.stp", "as1-tu-203.stp", "as1_pe_203.stp"]) {
  test(`assembly ${f} read in two pieces equals one read`, async () => {
    const occt = await createRequire(join(process.cwd(), "x.js"))("occt-import-js")();
    const b = new Uint8Array(readFileSync(join(files, f)));
    const info: { units?: number } = {};
    const pieces = splitStep(b, { pieces: 2, maxShare: 1 }, info);
    assert.ok(pieces, "split");
    assert.equal(pieces.length, 2);
    const res = pieces.map(p => occt.ReadStepFile(p, params));
    for (const r of res) assert.ok(r.success);
    const j = joinTrees(res.map(r => r.root));
    assert.ok(j, "trees join");
    const full = occt.ReadStepFile(b, params);
    assert.deepEqual(j.tree, full.root);
    assert.equal(j.from.length, full.meshes.length);
    j.from.forEach(([q, m], i) => {
      const x = res[q].meshes[m], y = full.meshes[i];
      assert.equal(x.name, y.name);
      assert.equal(x.brep_faces.length, y.brep_faces.length);
      assert.deepEqual(x.color, y.color);
    });
    // both pieces hold geometry
    assert.ok(res.every(r => r.meshes.length > 0));
  });
}
