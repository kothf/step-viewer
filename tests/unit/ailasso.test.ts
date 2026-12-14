// Lasso round an area (docs/FRS-ai.md 7.12, AIV6): screen spots inside a loop, the region they make, the prompt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { regionMark, regionFeatures, lassoSpots, loopArea, marksText, markSize, LASSO_MIN_AREA, REGION_FACES, type RegionHit } from "../../src/ai/visual/marks";
import { pickSelection, pickText } from "../../src/ai/pick";
import { runMacro } from "../../src/script/run";
import type { ScriptHost } from "../../src/script/api";
import type { PartDoc } from "../../src/model/types";

const square = (x: number, y: number, s: number) => [x, y, x + s, y, x + s, y + s, x, y + s];

test("AT-AIV6-1 a loop's area and the spots inside it", () => {
  assert.equal(loopArea(square(10, 10, 100)), 10000);
  assert.equal(loopArea(square(10, 10, 100).reverse()), 10000, "either way round");
  assert.ok(loopArea(square(0, 0, 10)) < LASSO_MIN_AREA, "a dot is a slip");
  const spots = lassoSpots(square(0, 0, 100), 400);
  assert.ok(spots.length / 2 >= 350 && spots.length / 2 <= 420, `about 400 spots, got ${spots.length / 2}`);
  for (let i = 0; i < spots.length; i += 2) assert.ok(spots[i] > 0 && spots[i] < 100 && spots[i + 1] > 0 && spots[i + 1] < 100);
  // A triangle keeps only spots inside it.
  const tri = [0, 0, 100, 0, 0, 100];
  const ts = lassoSpots(tri, 1000);
  for (let i = 0; i < ts.length; i += 2) assert.ok(ts[i] + ts[i + 1] < 100);
  assert.deepEqual(lassoSpots([0, 0, 10, 10]), [], "two points are no loop");
  assert.ok(lassoSpots(square(0, 0, 2000)).length / 2 <= 4400, "a big loop is capped");
});

test("AT-AIV6-2 the region: faces by share, middle, box, flat only on one flat face", () => {
  assert.equal(regionMark(1, []), null);
  const hits: RegionHit[] = [
    ...Array.from({ length: 6 }, (_, i) => ({ face: "f1:top", feature: "Base", flat: true, p: [i, 0, 4] as [number, number, number] })),
    ...Array.from({ length: 3 }, (_, i) => ({ face: "f3:round:0", feature: "Fillet1", flat: false, p: [0, i, 10] as [number, number, number] })),
    { face: "f2:front", feature: "Upright", flat: true, p: [0, 16, 20] },
  ];
  const m = regionMark(2, hits)!;
  assert.equal(m.kind, "region");
  assert.equal(m.n, 2);
  assert.equal(m.face, "f1:top");
  assert.equal(m.feature, "Base");
  assert.equal(m.flat, false);
  assert.deepEqual(m.faces, [{ face: "f1:top", feature: "Base", share: 0.6 }, { face: "f3:round:0", feature: "Fillet1", share: 0.3 }, { face: "f2:front", feature: "Upright", share: 0.1 }]);
  assert.deepEqual(m.box, [[0, 0, 4], [5, 16, 20]]);
  assert.equal(m.points.length, 1);
  assert.deepEqual(regionFeatures(m), ["Base", "Fillet1", "Upright"]);
  assert.equal(markSize(m), "");
  const one = regionMark(1, hits.slice(0, 6))!;
  assert.equal(one.flat, true, "every spot on one flat face");
  const many = regionMark(1, Array.from({ length: 40 }, (_, i) => ({ face: `f${i}`, feature: null, flat: true, p: [0, 0, 0] as [number, number, number] })))!;
  assert.equal(many.faces!.length, REGION_FACES);
  assert.deepEqual(regionFeatures(many).slice(0, 2), ["f0", "f1"], "a face with no feature goes by its name");
});

test("AT-AIV6-3 a region goes into the request and mc.marks()", async () => {
  const m = regionMark(1, [{ face: "f1:top", feature: "Base", flat: true, p: [1, 2, 4] }, { face: "f2:front", feature: "Upright", flat: true, p: [3, 16, 9] }])!;
  assert.match(marksText([m]), /region mark/);
  const text = pickText({ faces: [], edges: [], marks: [m] } as never);
  assert.ok(text.includes('"kind":"region"') && text.includes('"share":0.5'), text);
  const doc = { version: 1, name: "P", features: [], units: { length: "mm", angle: "deg" } } as unknown as PartDoc;
  const host: ScriptHost = { build: async () => ({ ok: true }) } as never;
  const logs: string[] = [];
  const r = await runMacro("const m = mc.marks()[0]; log(m.kind + ' ' + m.faces.map(f => f.face).join(','));", doc, host, (_k, t) => logs.push(t), "dev", pickSelection({ faces: [], edges: [], marks: [m] } as never));
  assert.ok(r.ok, r.error?.message);
  assert.deepEqual(logs, ["region f1:top,f2:front"]);
});
