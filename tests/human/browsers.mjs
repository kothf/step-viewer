// The main flows in another engine (HT_BROWSER = firefox | webkit; chromium works too), by hand:
// start, open a STEP file, Smart measure, model a block, a drawing with Standard 3 views and its PDF,
// save the part and open it again, the PCB view. Checks only what does not depend on where a pixel lands
// (Firefox and WebKit round mouse positions to whole pixels, Chromium does not).
// Firefox needs a display: xvfb-run -a env LIBGL_ALWAYS_SOFTWARE=1 HT_BROWSER=firefox node tests/human/browsers.mjs
import { readdirSync } from "node:fs";
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, openFiles, saveModel, OUT, BROWSER } from "./lib.mjs";
const STEP = "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp";
const PCB = "tests/fixtures/pcb";
const { browser, pg } = await open(`browsers-${BROWSER}`);

// B1 start
const env = await pg.evaluate(() => ({ ua: navigator.userAgent, gl2: !!document.createElement("canvas").getContext("webgl2"), isolated: self.crossOriginIsolated, sab: typeof SharedArrayBuffer, opfs: !!navigator.storage?.getDirectory, fsa: typeof window.showSaveFilePicker }));
check("B1", env.gl2 && !pg.errors.length, "the app starts with WebGL 2 and no page errors", { ...env, errors: pg.errors.slice(0, 3) }, await snap(pg, "start"));

// B2 open a STEP file; exact geometry arrives
await openFiles(pg, [STEP]);
await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 60000 });
await pg.waitForFunction(() => window.__sv.viewer.parts[0]?.data?.faces?.some(f => f.exact), null, { timeout: 120000 }).catch(() => {});
const b2 = await pg.evaluate(() => { const p = window.__sv.viewer.parts[0]; return { parts: window.__sv.viewer.parts.length, faces: p.data.faces.length, exact: p.data.faces.filter(f => f.exact).length, kernel: document.querySelector("#st-kernel")?.textContent }; });
check("B2", b2.parts > 0 && /exact/i.test(b2.kernel ?? ""), "opens a STEP file and gets exact geometry", b2, await snap(pg, "step"));

// B3 Smart measure: one click on the middle of a top edge gives the box size along it
const box = await pg.evaluate(() => { const v = window.__sv.viewer, b = new (v.camera.position.constructor)(), lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const p of v.parts) { const a = p.data.positions ?? p.data.pos; if (!a) continue; for (let i = 0; i < a.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a[i + k]); hi[k] = Math.max(hi[k], a[i + k]); } }
  void b; return { lo, hi }; });
await pg.keyboard.press("0"); await pg.waitForTimeout(800);
const mid = [(box.lo[0] + box.hi[0]) / 2, box.lo[1], box.hi[2]];
await clickAt(pg, await screenOf(pg, mid));
await pg.waitForTimeout(400);
const b3 = await pg.evaluate(() => { const m = window.__sv.state.live; return m ? { title: m.data.title, value: m.value } : null; });
const want = box.hi[0] - box.lo[0];
check("B3", b3?.title === "Edge length" && Math.abs(b3.value - want) < 1e-3, "Smart measure: one click on an edge gives its exact length", { b3, want }, await snap(pg, "measure"));
await pg.keyboard.press("Escape");

// B4 model a block: the kernel runs in this engine
await makeBlock(pg, 100, 60, 20);
const b4 = await pg.evaluate(() => { const r = window.__sv.model.last?.() ?? null; return { vol: r?.props?.volume ?? r?.volume ?? null, bodies: window.__sv.viewer.parts.length, status: document.querySelector("#st-stats")?.textContent }; });
check("B4", /V\s*[\d,.]+/.test(b4.status ?? "") || (b4.vol ?? 0) > 0, "a new part: sketch, rectangle and extrude make a body", b4, await snap(pg, "block"));

// B5 a drawing with Standard 3 views
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
const cmdA = async a => {
  const tab = await pg.evaluate(a => document.querySelector(`#drw .drw-cmds [data-a="${a}"]`)?.closest("[data-cpane]")?.dataset.cpane ?? null, a);
  if (tab) await pg.click(`#drw [data-ctab="${tab}"]`);
  await pg.click(`#drw .drw-cmds [data-a="${a}"]`);
};
await cmdA("std3");
await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 }).catch(() => {});
const b5 = await pg.evaluate(() => ({ views: window.__sv.drw.doc().sheets[0].views.length, drawn: document.querySelectorAll("#drw .drw-view:not(.drw-preview)").length, ready: window.__sv.drw.ready() }));
check("B5", b5.views === 3 && b5.ready, "a drawing gets Standard 3 views with their lines", b5, await snap(pg, "drawing"));

// B6 the drawing as PDF
let b6 = null;
try {
  const dl = pg.waitForEvent("download", { timeout: 90000 });
  await pg.click('#drw [data-a="export"]').catch(() => {});
  await pg.waitForTimeout(300);
  const pdf = await pg.$('#drw [data-x="pdf"], #drw [data-exp="pdf"], #drw [data-a="pdf"]');
  if (pdf) await pdf.click();
  const d = await dl;
  b6 = { name: d.suggestedFilename() };
  await d.saveAs(`${OUT}/${BROWSER}-${b6.name}`);
} catch (e) { b6 = { err: String(e).slice(0, 160) }; }
check("B6", /\.pdf$/i.test(b6?.name ?? ""), "the drawing exports as PDF", b6);
await pg.click('#drw [data-a="back"]').catch(() => {});
await pg.waitForTimeout(1500);

// B7 save the part and open it again
let b7 = null;
try {
  const f = await saveModel(pg, `${OUT}/${BROWSER}-files`, "Block");
  await openFiles(pg, [f]);
  b7 = { f, feats: await pg.evaluate(() => window.__sv.model.store.doc.features.length) };
} catch (e) { b7 = { err: String(e).slice(0, 160) }; }
check("B7", (b7?.feats ?? 0) >= 2, "the part saves as .mcadprt and opens again", b7, await snap(pg, "reopened"));

// B8 the PCB view
await openFiles(pg, readdirSync(PCB).filter(n => n.startsWith("board-")).map(n => `${PCB}/${n}`));
await pg.waitForTimeout(1500);
const b8 = await pg.evaluate(() => ({ gerber: document.querySelector("#app")?.classList.contains("gerber"), layers: document.querySelectorAll("#g-layers [data-layer], #g-layers li, .g-layer").length }));
check("B8", b8.gerber, "Gerber and drill files open in the PCB view", b8, await snap(pg, "pcb"));

await finish(browser, pg);
