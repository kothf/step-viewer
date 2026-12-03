// Large models (December test round, item 6): open time and memory of the packaged app.
// Files: tests/fixtures/big/make-big.ts (big-many.step = 2000 solids, big-plate.step = one plate with 2500 counterbored
// holes) in BIG (default /mnt/project-files/test-round-dec/large) and the Leuenberger engine assembly + drawing in LEU.
// Memory = resident size of every browser process together (sampled every 250 ms; peak and settled), plus the page's
// JS heap. ONLY = many,plate,engine,drawing,leak.
import { execSync } from "node:child_process";
import { open, snap, check, idle, openFiles, results, OUT } from "./lib.mjs";
import { writeFileSync } from "node:fs";

const BIG = process.env.BIG || "/mnt/project-files/test-round-dec/large";
const LEU = process.env.LEU || "/mnt/project-files/leuenberger";
const want = k => !process.env.ONLY || process.env.ONLY.split(",").includes(k);
const rssMB = () => {
  // headless shell processes of this run (only one browser runs at a time here)
  const out = execSync("ps -eo rss=,comm= | grep -Ei 'chrom|headless' || true").toString();
  return Math.round(out.split("\n").reduce((s, l) => s + (parseInt(l) || 0), 0) / 1024);
};
function sampler() {
  let peak = rssMB();
  const id = setInterval(() => { peak = Math.max(peak, rssMB()); }, 250);
  return () => { clearInterval(id); return peak; };
}
const { browser, pg } = await open("large");
const cdp = await pg.context().newCDPSession(pg);
await cdp.send("Performance.enable");
const heapMB = async () => {
  const m = (await cdp.send("Performance.getMetrics")).metrics.find(x => x.name === "JSHeapUsedSize");
  return Math.round(m.value / 1048576);
};
const close = async () => {
  for (let i = 0; i < 4; i++) {
    if (!(await pg.evaluate(() => window.__sv.docs().tabs.length || window.__sv.viewer.parts.length))) break;
    await pg.keyboard.press("Escape");
    await pg.click("#file-btn");
    await pg.click('#file-menu [data-f="close-all"]');
    await pg.waitForTimeout(1000);
  }
};
/** Opens files through File ▸ Open and times the first picture and the exact geometry. */
async function timedOpen(paths, label, { exact = true, timeout = 600000 } = {}) {
  await close();
  await pg.waitForTimeout(3000);
  const base = rssMB();
  const stop = sampler();
  const t0 = Date.now();
  await pg.click("#file-btn");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
  await fc.setFiles(paths);
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0 && document.querySelector("#empty").hidden, null, { timeout });
  const first = (Date.now() - t0) / 1000;
  let exactAt = null;
  if (exact) {
    await pg.waitForFunction(() => ["ready", "partial", "error"].includes(document.querySelector("#st-kernel")?.dataset.state ?? ""), null, { timeout }).catch(() => {});
    exactAt = (Date.now() - t0) / 1000;
  }
  await idle(pg);
  const done = (Date.now() - t0) / 1000;
  await pg.waitForTimeout(2000);
  const peak = stop(), settled = rssMB(), heap = await heapMB();
  const info = await pg.evaluate(() => ({
    parts: window.__sv.viewer.parts.length,
    faces: window.__sv.viewer.parts.reduce((s, p) => s + (p.data.faces?.length ?? 0), 0),
    kernel: document.querySelector("#st-kernel")?.dataset.state,
    stats: document.querySelector("#st-stats")?.textContent,
  }));
  const r = { label, first, exact: exactAt, done, base, peak, settled, heap, ...info, errors: pg.errors.slice(-3) };
  console.log(JSON.stringify(r));
  return r;
}
/** Frames a second while the view turns (software GL, so a floor, not what a GPU gives). */
async function fps() {
  const box = await pg.locator("#viewport canvas").first().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await pg.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; window.__raf = requestAnimationFrame(f); }; f(); });
  const t0 = Date.now();
  await pg.mouse.move(cx, cy); await pg.mouse.down();
  for (let i = 0; i < 30; i++) { await pg.mouse.move(cx + 6 * i, cy + 2 * i); await pg.waitForTimeout(30); }
  await pg.mouse.up();
  const n = await pg.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__frames; });
  return +(n / ((Date.now() - t0) / 1000)).toFixed(1);
}
/** Smart measure on the middle of the view: a click gives a readout (seconds until it shows, or null). */
async function measures() {
  const box = await pg.locator("#viewport canvas").first().boundingBox();
  await pg.mouse.move(box.x + box.width / 2 - 4, box.y + box.height / 2 - 3);
  await pg.waitForTimeout(500);
  const t0 = Date.now();
  await pg.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const ok = await pg.waitForFunction(() => window.__sv.state.live, null, { timeout: 30000 }).then(() => true, () => false);
  return ok ? { s: (Date.now() - t0) / 1000, text: await pg.evaluate(() => { const m = window.__sv.state.live; return `${m.data.title}: ${m.value}`; }) } : null;
}
const rows = [];

if (want("many")) {
  const r = await timedOpen([`${BIG}/big-many.step`], "big-many.step (108 MB, 2000 solids)");
  r.fps = await fps(); r.measure = await measures();
  rows.push(r);
  check("L1", r.parts === 2000 && r.kernel === "ready" && r.measure && !r.errors.length, "2000 solids open with exact geometry, turn and measure", r, await snap(pg, "many"));
  const w = await timedOpen([`${BIG}/big-many.step`], "big-many.step again (disk cache)");
  rows.push(w);
  check("L2", w.parts === 2000 && w.first < r.first, "the same file opens faster the second time", { cold: r.first, warm: w.first }, await snap(pg, "many-warm"));
}
if (want("plate")) {
  const r = await timedOpen([`${BIG}/big-plate.step`], "big-plate.step (21 MB, one solid, 2500 holes)");
  r.fps = await fps(); r.measure = await measures();
  rows.push(r);
  check("L3", r.parts === 1 && r.kernel === "ready" && r.measure && !r.errors.length, "a plate with 2500 counterbored holes opens with exact geometry, turns and measures", r, await snap(pg, "plate"));
}
if (want("engine")) {
  const r = await timedOpen([`${LEU}/leuenberger-engine.mcadasm`], "Leuenberger engine (37 parts)", { exact: false });
  r.fps = await fps();
  rows.push(r);
  check("L4", r.parts > 30 && !r.errors.length, "the engine assembly opens and builds", r, await snap(pg, "engine"));
  const w = await timedOpen([`${LEU}/leuenberger-engine.mcadasm`], "Leuenberger engine again (disk cache)", { exact: false });
  rows.push(w);
  check("L5", w.parts === r.parts && w.done < r.done, "the engine opens faster the second time", { cold: r.done, warm: w.done }, await snap(pg, "engine-warm"));
}
if (want("drawing")) {
  await close();
  await pg.waitForTimeout(3000);
  const stop = sampler(), t0 = Date.now();
  await pg.click("#file-btn");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
  await fc.setFiles([`${LEU}/drawings/leuenberger-engine.mcaddrw`]);
  await pg.waitForFunction(() => document.querySelectorAll(".drw-view").length, null, { timeout: 600000 });
  const first = (Date.now() - t0) / 1000;
  // views land one by one: done when none is a preview any more
  const exact = await pg.waitForFunction(() => document.querySelectorAll(".drw-view").length && !document.querySelector(".drw-view.drw-preview"), null, { timeout: 600000 }).then(() => true, () => false);
  const r = { label: "Engine drawing (sheet 1)", first, all: (Date.now() - t0) / 1000, exact, views: await pg.evaluate(() => document.querySelectorAll(".drw-view").length), peak: stop(), settled: rssMB(), errors: pg.errors.slice(-3) };
  rows.push(r);
  console.log(JSON.stringify(r));
  check("L6", r.views >= 4 && exact && !r.errors.length, "the engine drawing opens with all its views exact", r, await snap(pg, "drawing"));
}
if (want("leak")) {
  // a big file read cold (a fresh page, so no disk cache), then closed: the memory should come back
  await pg.goto(pg.url().replace(/[?&]nocache/, "") + "&nocache");
  await pg.waitForFunction(() => window.__sv);
  await pg.waitForTimeout(5000);
  const before = rssMB();
  const r = await timedOpen([`${BIG}/big-plate.step`], "big-plate.step, then closed");
  await close();
  await cdp.send("HeapProfiler.collectGarbage").catch(() => {});
  await pg.waitForTimeout(40000); // helper kernels stop after 30 s idle
  const after = rssMB();
  const l = { label: "open the plate and close it", before, open: r.settled, after, kept: after - before };
  rows.push(l);
  console.log(JSON.stringify(l));
  check("L7", l.kept < 600, "closing a big file gives most of its memory back", l);
}
writeFileSync(`${OUT}/large.json`, JSON.stringify({ rows, results }, null, 1));
await browser.close();
