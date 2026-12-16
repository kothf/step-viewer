// Mesh to solid (1.987.0, FR-MESH-001..003). Real clicks on the packaged app, window.__sv only read.
//   MS-1 Cube 10x10.stl → File ▸ Make part from model: a solid part of 1000 mm³, one import feature, a success toast
//   MS-2 a cube STL with a missing triangle, a flipped one and a repeated one: still 1000 mm³, the toast names the fixes
//   MS-3 the part saves as .mcadprt and opens again with the same volume
//   MS-4 an open sheet (one square): a part that is a surface, the toast says it is not closed
//   MS-5 a block with a round hole as a 64-gon: one exact cylinder, 7 faces, the exact volume, the toast says so
//   MS-6 the same hole as a 16-gon (coarse): still one exact cylinder of the hole's radius
//   MS-7 a rod with a half ball on its end: one plane, one exact cylinder and one exact sphere, volume within 1 %
import { writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { holeBlock, holeBlockVolume, ballRod, ballRodVolume } from "../fixtures/mesh/holeBlock.mjs";
import { open, snap, check, openFiles, saveModel, results, OUT, idle } from "./lib.mjs";
const { browser, pg } = await open("meshsolid");
const T = "node_modules/occt-import-js/test/testfiles/";
mkdirSync(`${OUT}/models`, { recursive: true });

// binary STL from triangles [[a, b, c], …] of [x, y, z]
const stl = (file, tris) => {
  const b = Buffer.alloc(84 + 50 * tris.length);
  b.write("meshsolid test", 0); b.writeUInt32LE(tris.length, 80);
  tris.forEach((t, i) => { let o = 84 + 50 * i + 12; for (const p of t) for (const v of p) { b.writeFloatLE(v, o); o += 4; } });
  writeFileSync(file, b); return file;
};
const cube = s => {
  const v = (x, y, z) => [x * s, y * s, z * s], q = (a, b, c, d) => [[a, b, c], [a, c, d]];
  return [
    ...q(v(0,0,0), v(0,1,0), v(1,1,0), v(1,0,0)), ...q(v(0,0,1), v(1,0,1), v(1,1,1), v(0,1,1)),
    ...q(v(0,0,0), v(1,0,0), v(1,0,1), v(0,0,1)), ...q(v(0,1,0), v(0,1,1), v(1,1,1), v(1,1,0)),
    ...q(v(0,0,0), v(0,0,1), v(0,1,1), v(0,1,0)), ...q(v(1,0,0), v(1,1,0), v(1,1,1), v(1,0,1)),
  ];
};
const toasts = () => pg.$$eval("#toasts .toast", t => t.map(x => x.textContent.replace(/\s+/g, " ").trim()));
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.split("\n")[0] }, await snap(pg, `${id}-err`)); } };
const volume = () => pg.evaluate(() => parseFloat((document.querySelector('#st-stats')?.textContent.match(/V ([\d.]+) mm/) ?? [])[1]));
const makePart = async () => {
  await pg.click("#file-btn"); await pg.waitForSelector('#file-menu [data-f="part-model"]');
  await pg.click('#file-menu [data-f="part-model"]');
  await pg.waitForFunction(() => window.__sv.modeller.active && (window.__sv.modeller.store?.doc?.features ?? []).some(f => f.type === "import"), null, { timeout: 120000 });
  await idle(pg); await pg.waitForTimeout(500);
};
const openMesh = async file => {
  await openFiles(pg, [file]);
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0 && !window.__sv.modeller.active, null, { timeout: 60000 });
  await idle(pg);
};

await step("MS-1", async () => {
  await openMesh(T + "cube-10x10mm/Cube 10x10.stl");
  await makePart();
  await pg.waitForFunction(() => /V [\d.]+ mm/.test(document.querySelector('#st-stats')?.textContent ?? ''), null, { timeout: 60000 });
  const v = await volume(), feats = await pg.evaluate(() => window.__sv.modeller.store.doc.features.map(f => f.type)), ts = await toasts();
  check("MS-1", Math.abs(v - 1000) < 1e-2 && feats.join() === "import" && ts.some(t => /solid part with 6 faces/.test(t)), "a clean cube STL becomes a solid part of 1000 mm³ with 6 faces", { v, feats, ts }, await snap(pg, "MS-1"));
});
await step("MS-2", async () => {
  const tris = cube(10);
  tris.splice(3, 1);                              // a hole
  tris[5] = [tris[5][0], tris[5][2], tris[5][1]]; // a flipped triangle
  tris.push(tris[0]);                             // a repeated one
  await openMesh(stl(`${OUT}/models/Broken cube.stl`, tris));
  await makePart();
  await pg.waitForFunction(() => /V [\d.]+ mm/.test(document.querySelector('#st-stats')?.textContent ?? ''), null, { timeout: 60000 });
  const v = await volume(), ts = await toasts(), last = ts.find(t => /Broken cube/.test(t)) ?? "";
  check("MS-2", Math.abs(v - 1000) < 1e-2 && /hole filled/.test(last) && /turned to face out/.test(last) && /repeated triangle dropped/.test(last), "a broken cube still becomes 1000 mm³ and the toast names the hole, the turned and the repeated triangle", { v, ts }, await snap(pg, "MS-2"));
});
await step("MS-3", async () => {
  const path = await saveModel(pg, `${OUT}/models`, "");
  await openFiles(pg, [path]);
  await pg.waitForFunction(() => /V [\d.]+ mm/.test(document.querySelector('#st-stats')?.textContent ?? ''), null, { timeout: 120000 });
  await idle(pg);
  const v = await volume();
  check("MS-3", /\.mcadprt$/.test(path) && readFileSync(path).length > 300 && Math.abs(v - 1000) < 1e-2, "the part saves and opens again at 1000 mm³", { path, v }, await snap(pg, "MS-3"));
});
await step("MS-4", async () => {
  await openMesh(stl(`${OUT}/models/Sheet.stl`, [[[0,0,0],[10,0,0],[10,10,0]], [[0,0,0],[10,10,0],[0,10,0]]]));
  await makePart();
  await pg.waitForTimeout(1500);
  const ts = await toasts(), feats = await pg.evaluate(() => window.__sv.modeller.store.doc.features.map(f => f.type));
  check("MS-4", feats.join() === "import" && ts.some(t => /Sheet is now a part, but the mesh is not closed/.test(t)), "an open sheet becomes a part with a surface and the toast says the mesh is not closed", { feats, ts }, await snap(pg, "MS-4"));
});

for (const [id, n] of [["MS-5", 64], ["MS-6", 16]]) await step(id, async () => {
  await openMesh(stl(`${OUT}/models/Hole block ${n}.stl`, holeBlock(n)));
  await makePart();
  const v = await volume(), ts = await toasts(), last = ts.find(t => /Hole block \d+ is now a solid part/.test(t)) ?? "";
  const want = holeBlockVolume();
  check(id, Math.abs(v - want) < 0.5 && /7 faces/.test(last) && /made exact: 1 cylinder/.test(last), `a block with a ${n}-gon hole comes back with one exact cylinder, 7 faces and ${want.toFixed(1)} mm³`, { v, want, last }, await snap(pg, id));
});
await step("MS-7", async () => {
  await openMesh(stl(`${OUT}/models/Ball rod.stl`, ballRod()));
  await makePart();
  const v = await volume(), ts = await toasts(), last = ts.find(t => /Ball rod is now a solid part/.test(t)) ?? "";
  // the facets cut inside the true round, so the true volume is a little more than the mesh's
  const want = ballRodVolume();
  check("MS-7", Math.abs(v / want - 1) < 0.01 && /3 faces/.test(last) && /made exact: 1 cylinder, 1 sphere/.test(last), "a rod with a ball end comes back as 3 exact faces: plane, cylinder and sphere", { v, want, last }, await snap(pg, "MS-7"));
});
writeFileSync(`${OUT}/meshsolid.json`, JSON.stringify(results, null, 1));
console.log(results.map(r => `${r.ok ? "PASS" : "FAIL"} ${r.id} ${r.what}`).join("\n"));
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
