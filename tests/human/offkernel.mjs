// Offline with the modelling kernel never kept: the message says why modelling cannot start.
import { createServer } from "node:http"; import { readFileSync, existsSync, statSync } from "node:fs"; import { join, extname } from "node:path";
import { launch, makeBlock, check } from "./lib.mjs";
const ROOT = process.env.NEW || "dist/step-viewer";
const T = { ".js": "text/javascript", ".css": "text/css", ".wasm": "application/wasm", ".html": "text/html", ".json": "application/json" };
const srv = createServer((q, r) => { let p = new URL(q.url, "http://x").pathname; if (p.endsWith("/")) p += "index.html"; const f = join(ROOT, p); if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "Content-Type": T[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f)); }).listen(8127);
const b = await launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } }); const pg = await ctx.newPage();
await pg.goto("http://localhost:8127/index.html?sw&debug&nospare");
await pg.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === "activated", null, { timeout: 120000, polling: 500 });
await pg.evaluate(() => localStorage.setItem("sv:tips", "off"));
await pg.reload(); await pg.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
await pg.waitForTimeout(8000); // the kernel message caches the wasm first
await ctx.setOffline(true);
// as a browser that never kept it: drop the kernel from the offline copy
await pg.evaluate(async () => { for (const k of await caches.keys()) { const c = await caches.open(k); await c.delete(new URL("occt/opencascade.full.wasm", location.href).href); } });
await pg.reload(); await pg.waitForFunction(() => window.__sv, null, { timeout: 60000 });
await makeBlock(pg, 40, 30, 10).catch(() => {});
await pg.waitForTimeout(3000);
const t = await pg.evaluate(() => [...document.querySelectorAll("#toasts .toast .msg")].map(e => e.textContent));
check("P9", t.some(m => /downloaded the first time/.test(m)), "offline without the kept kernel, the message says to connect once", { t });
await pg.screenshot({ path: "/mnt/project-files/test-round-dec/pwa/offline-kernel.png" });
await b.close(); srv.close();
