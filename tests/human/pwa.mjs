// Offline start and updates of the installed app (service worker), human-style.
// Serves two packaged builds from one address and swaps them, as a deploy does:
//   OLD = folder of an older dist/step-viewer, NEW = the build under test (default dist/step-viewer).
// node tests/human/pwa.mjs   (HT_BROWSER = chromium | firefox | webkit, HT_OUT = report folder)
import { createServer } from "node:http";
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, extname } from "node:path";
import { launch, BROWSER, check, results, makeBlock } from "./lib.mjs";

const OUT = process.env.HT_OUT || "/mnt/project-files/test-round-dec/pwa";
mkdirSync(OUT, { recursive: true });
const OLD = process.env.OLD, NEW = process.env.NEW || "dist/step-viewer";
const STEP = process.env.STEP || "node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp";
if (!OLD) throw new Error("OLD = folder of an older build");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf", ".txt": "text/plain" };
let root = OLD;
const missed = [];
let down = false;
const server = createServer((req, res) => {
  if (down) { req.socket.destroy(); return; }
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  const f = join(root, p);
  if (!existsSync(f) || statSync(f).isDirectory()) { missed.push(p); res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(readFileSync(f));
}).listen(8124);
const URL0 = "http://localhost:8124/index.html?sw&debug";
const version = dir => JSON.parse(readFileSync(join(dir, "..", "..", "package.json"), "utf8")).version;
const verOf = dir => readFileSync(join(dir, "VERSION"), "utf8").trim();

// Playwright's WebKit fails a reload under setOffline with a service worker ("internal error"): there the
// server drops every connection instead, which is what a lost network looks like to the page.
const offline = on => BROWSER === "webkit" ? (down = on, Promise.resolve()) : ctx.setOffline(on);
const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const pg = await ctx.newPage();
const errors = [];
pg.on("pageerror", e => errors.push(e.message));
const shot = async label => pg.screenshot({ path: `${OUT}/${BROWSER}-${label}.png` });
const shown = () => pg.evaluate(() => document.querySelector("#app-version")?.textContent);
const toasts = () => pg.evaluate(() => [...document.querySelectorAll("#toasts .toast .msg")].map(e => e.textContent));
const swState = () => pg.evaluate(async () => {
  const r = await navigator.serviceWorker.getRegistration();
  return { controlled: !!navigator.serviceWorker.controller, active: r?.active?.state ?? null, url: r?.active?.scriptURL ?? null, caches: await caches.keys() };
});
const waitActive = () => pg.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === "activated", null, { timeout: 180000, polling: 500 });
async function openStep() {
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.evaluate(() => (document.querySelector("#file-input") || document.querySelector("input[type=file]")).click())]);
  await fc.setFiles(STEP);
  await pg.waitForFunction(() => window.__sv?.viewer?.parts?.length > 0, null, { timeout: 60000 }).catch(() => {});
  return pg.evaluate(() => window.__sv?.viewer?.parts?.length ?? 0);
}

const vOld = verOf(OLD), vNew = verOf(NEW);
console.log(`old ${vOld}, new ${vNew}, ${BROWSER}`);

// P1 first visit: the worker installs and says the app now starts offline
await pg.goto(URL0);
await waitActive();
await pg.waitForTimeout(800);
let s = await swState(), t = await toasts();
check("P1", s.active === "activated" && t.some(m => /offline/.test(m)), "first visit installs the offline copy and says so", { s, t });
await shot("p1-first");

// P2 offline start, opening a STEP file
await pg.reload(); await pg.waitForFunction(() => window.__sv);
// the page asks the worker to keep the modelling kernel too (50 MB from a local server: seconds)
const kept = await pg.waitForFunction(() => caches.match(new URL("occt/opencascade.full.wasm", location.href).href).then(Boolean), null, { timeout: 120000, polling: 1000 }).then(() => true, () => false);
await offline(true);
await pg.reload(); await pg.waitForFunction(() => window.__sv, null, { timeout: 60000 });
const n = await openStep();
check("P2", (await shown()) === `v${vOld}` && n > 0, "starts offline and opens a STEP file", { v: await shown(), parts: n });
await shot("p2-offline");

// P3 offline modelling: a block by hand. The full kernel is cached the first time it loads (the spare
// kernel worker loads it two seconds after start), so it works offline after one visit online.
await pg.evaluate(() => localStorage.setItem("sv:tips", "off"));
const wasmCached = await pg.evaluate(async () => !!(await caches.match(new URL("occt/opencascade.full.wasm", location.href).href)));
let p3err = null;
try { await makeBlock(pg, 40, 30, 10); } catch (e) { p3err = String(e).slice(0, 200); }
const p3 = await pg.evaluate(() => ({ stats: document.querySelector("#st-stats")?.textContent, busy: document.querySelector("#mc-busy")?.textContent }));
check("P3", /V\s*[\d,.]+/.test(p3.stats ?? ""), "models a block offline", { wasmCached, p3, p3err, toasts: await toasts(), errors: errors.slice(-3) });
await shot("p3-offline-model");
await offline(false);

// P4 deploy: the server now has only the new build; the open tab is still the old one
root = NEW; missed.length = 0;
const p2 = await ctx.newPage();
await p2.goto(URL0);
await p2.waitForFunction(() => window.__sv, null, { timeout: 60000 });
await p2.waitForFunction(v => document.querySelector("#app-version")?.textContent === v, `v${vNew}`, { timeout: 60000 }).catch(() => {});
await p2.waitForFunction(async v => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL.includes(v), vNew, { timeout: 180000, polling: 500 }).catch(() => {});
const newTab = await p2.evaluate(() => document.querySelector("#app-version")?.textContent);
check("P4", newTab === `v${vNew}`, "a new tab after the deploy shows the new version", { newTab, sw: await p2.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.scriptURL) });
await pg.waitForTimeout(1500);

// P5 the old tab keeps working: things it loads only when used (PDF writer, drawing worker, kernel)
const before = errors.length;
const p5 = await pg.evaluate(async () => {
  const out = {};
  const urls = performance.getEntriesByType("resource").map(e => e.name);
  out.loaded = urls.length;
  return out;
});
// open a drawing of the open model (loads the drawing worker and its chunks)
const drw = await pg.evaluate(async () => {
  try { const b = document.querySelector("#file-btn"); b?.click(); await new Promise(r => setTimeout(r, 300));
    const it = document.querySelector('#file-menu [data-f="new-drawing"]'); it?.click(); return !!it; }
  catch (e) { return String(e); }
});
await pg.waitForTimeout(8000);
const oldMissed = [...missed];
const oldToasts = await toasts();
check("P5", !oldMissed.length && errors.length === before, "the tab still on the old version keeps loading what it needs after the deploy", { drawing: drw, missed: oldMissed.slice(0, 8), errors: errors.slice(before, before + 4), toasts: oldToasts, p5, sw: await swState() });
await shot("p5-old-tab");

// P6 the old tab is told about the new version
const upd = await pg.evaluate(() => { const e = document.querySelector("#st-update"); return e && !e.hidden ? e.textContent : null; });
check("P6", !!upd && upd.includes(vNew), "the old tab's status bar says the new version is ready, with Reload", { upd });
await shot("p6-update-line");

// P7 reload of the old tab gives the new version
await pg.reload(); await pg.waitForFunction(() => window.__sv, null, { timeout: 60000 });
check("P7", (await shown()) === `v${vNew}`, "reloading the old tab gives the new version", { v: await shown(), sw: await swState() });

// P8 the new version starts offline; with one window left the old copy goes
await p2.close();
await pg.reload(); await pg.waitForFunction(() => window.__sv, null, { timeout: 60000 });
await offline(true);
await pg.reload(); await pg.waitForFunction(() => window.__sv, null, { timeout: 60000 });
s = await swState();
check("P8", (await shown()) === `v${vNew}` && s.caches.filter(k => k.startsWith("mobiuscad-")).length >= 1 && !s.caches.some(k => k.includes(vOld)), "the new version starts offline and the old copy is gone", { v: await shown(), s });
await shot("p8-new-offline");
await offline(false);

writeFileSync(`${OUT}/${BROWSER}-results.json`, JSON.stringify(results, null, 1));
await browser.close(); server.close();
