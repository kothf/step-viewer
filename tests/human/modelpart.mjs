// A model file made into a part (1.932.0). Real clicks on the packaged app, window.__sv only read.
//   MP-1 a STEP file on screen: Save is off and says to use Make part from model
//   MP-2 File ▸ Make part from model: a part with one imported body of the file's volume, the model tab kept
//   MP-3 the part saves as .mcadprt
//   MP-4 an STL file: Make part from model is off and says why
import { writeFileSync, readFileSync } from "node:fs";
import { open, snap, check, openFiles, saveModel, results, OUT, idle } from "./lib.mjs";
const { browser, pg } = await open("modelpart");
const T = "node_modules/occt-import-js/test/testfiles/";
const downloads = [];
pg.on("download", d => downloads.push(d.suggestedFilename()));
const item = async id => {
  if (!(await pg.isVisible("#file-menu"))) { await pg.click("#file-btn"); await pg.waitForSelector("#file-menu [data-f]"); }
  return pg.$eval(`#file-menu [data-f="${id}"]`, b => ({ shown: !!b.offsetParent, off: b.disabled || b.getAttribute("aria-disabled") === "true", why: b.getAttribute("aria-description") || b.title || "" })).catch(() => null);
};
const toasts = () => pg.$$eval("#toasts .toast", t => t.map(x => x.textContent.replace(/\s+/g, " ").trim()));
const step = async (id, fn) => { try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.split("\n")[0] }, await snap(pg, `${id}-err`)); } };

await step("MP-1", async () => {
  await openFiles(pg, [T + "cube-10x10mm/Cube 10x10.stp"]);
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 });
  await idle(pg);
  const save = await item("save"), make = await item("part-model");
  check("MP-1", !!save?.off && /Make part from model/.test(save.why) && !!make?.shown && !make.off, "a STEP file: Save is off and points to Make part from model, which is on", { save, make }, await snap(pg, "MP-1"));
});
await step("MP-2", async () => {
  await pg.click('#file-menu [data-f="part-model"]');
  await pg.waitForFunction(() => window.__sv.modeller.active && /V [\d.]+ mm/.test(document.querySelector('#st-stats')?.textContent ?? ''), null, { timeout: 120000 });
  await idle(pg);
  const st = await pg.evaluate(() => { const s = window.__sv, d = s.modeller.store.doc; return { name: d.name, feats: d.features.map(f => f.type), volume: parseFloat((document.querySelector('#st-stats').textContent.match(/V ([\d.]+) mm/) ?? [])[1]), tabs: [...document.querySelectorAll("#doc-tabs [data-dt]")].map(x => x.textContent.trim()) }; });
  check("MP-2", st.feats.join() === "import" && Math.abs(st.volume - 1000) < 1e-3 && st.tabs.length === 2 && st.name === 'Cube 10x10', "the model became a part with one imported body of 1000 mm³, in its own tab beside the model", { st, toasts: await toasts() }, await snap(pg, "MP-2"));
});
await step("MP-3", async () => {
  const path = await saveModel(pg, `${OUT}/models`, "");
  check("MP-3", /Cube 10x10\.mcadprt$/.test(path) && readFileSync(path).length > 500, "Save writes Cube 10x10.mcadprt", { path, bytes: readFileSync(path).length }, await snap(pg, "MP-3"));
});
await step("MP-4", async () => {
  const stl = T + "cube-10x10mm/Cube 10x10.stl";
  await openFiles(pg, [stl]);
  await pg.waitForTimeout(3000); await idle(pg);
  const make = await item("part-model");
  check("MP-4", !!make?.shown && make.off && /mesh/i.test(make.why), "an STL file: Make part from model is off and says a mesh has no exact faces", { make }, await snap(pg, "MP-4"));
  await pg.keyboard.press("Escape");
});
writeFileSync(`${OUT}/modelpart.json`, JSON.stringify(results, null, 1));
console.log(results.map(r => `${r.ok ? "PASS" : "FAIL"} ${r.id} ${r.what}`).join("\n"));
await browser.close();
process.exit(results.every(r => r.ok) ? 0 : 1);
