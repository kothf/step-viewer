// J1 of docs/desktop-tests.md: 30 minutes of mixed work in the installed app; the WebKit process's memory is noted
// after each round (all documents closed), and must not keep growing. MIN = minutes (default 30).
import { App, sleep, x, row, report } from "./lib.mjs";
import fs from "node:fs";
const MIN = +(process.env.MIN || 30);
const FX = "/tmp/dt/fx", W = "/tmp/dt/long";
fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true });
const sh = (c) => { try { return x(c + " 2>&1"); } catch (e) { return String(e.stdout ?? e.message); } };
const rss = () => sh("ps -C WebKitWebProcess -o rss=").split("\n").map(Number).filter(Boolean).reduce((s, v) => s + v, 0) / 1024;
const a = await App.start();
await a.wait(`document.readyState === "complete" && !!document.querySelector("#app")`, 30000); await sleep(3000);
const files = ["cube.stp", "as1.stp", "plate.mcadprt", "two-blocks.mcadasm", "Plate.mcaddrw", "cube.stl", "cube.igs"];
const samples = []; const t0 = Date.now(); let round = 0, errs = 0;
const closeAll = async () => { for (let i = 0; i < 12; i++) { const n = await a.js(`return document.querySelectorAll("#doc-tabs [data-dt]").length`); if (!n) break; await a.js(`window.__mcDesktopMenu("f:close")`); await sleep(700); await a.js(`document.querySelector("#confirm[open] [data-a=ok]")?.click()`); await sleep(500); } };
while (Date.now() - t0 < MIN * 60000) {
  round++;
  for (const f of files) {
    await a.js(`window.__mcDesktopOpen([${JSON.stringify(`${FX}/${f}`)}])`); await sleep(5000);
    if (f.endsWith(".mcadprt")) { await a.js(`document.querySelector("#cm-t-features")?.click()`); await sleep(200); await a.js(`document.querySelector('#mc-tools [data-c="plane"]')?.click()`); await sleep(1500); await a.js(`(document.querySelector("#mc-ok") ?? document.querySelector("#mc-pm .pm-ok"))?.click()`); await sleep(2500); }
    const bad = await a.js(`return [...document.querySelectorAll(".toast.error")].map(t => t.textContent).join(" | ")`); if (bad) { errs++; console.log("error toast", bad); }
  }
  await closeAll(); await sleep(4000);
  const m = rss(), min = ((Date.now() - t0) / 60000).toFixed(1);
  samples.push([+min, Math.round(m)]); console.log(`round ${round} at ${min} min: WebKit ${m.toFixed(0)} MB`);
}
await a.quit();
// growth: the last third of the rounds against the first third (after the first, which warms caches)
const k = Math.max(1, Math.floor(samples.length / 3));
const early = samples.slice(1, 1 + k).map((s) => s[1]), late = samples.slice(-k).map((s) => s[1]);
const avg = (v) => v.reduce((s, x) => s + x, 0) / Math.max(1, v.length);
const grow = avg(late) - avg(early);
row("J1", samples.length >= 3 && grow < 0.25 * avg(early) && errs === 0, `${samples.length} rounds over ${MIN} min (7 files opened, a part changed, all closed per round); WebKit after each round ${samples.map((s) => s[1]).join(", ")} MB; growth from the early to the late rounds ${grow.toFixed(0)} MB; error toasts ${errs}`);
report("long.md", "Installed app: long session (J1)");
