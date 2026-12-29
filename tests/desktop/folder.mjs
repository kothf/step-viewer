// File ▸ Open folder… and the Files panel in the installed app (FL-1..FL-7), with the native folder dialog and real files.
// APP = the binary, FX not needed; rig.sh runs the display and the driver first.
import { execSync } from "node:child_process";
import fs from "node:fs";
import { App, sleep, x, key, shot, row, report, page } from "./lib.mjs";

const ROOT = new URL("../..", import.meta.url).pathname, W = "/tmp/dt/Folder test";
fs.rmSync(W, { recursive: true, force: true });
fs.mkdirSync(`${W}/models`, { recursive: true });
fs.copyFileSync(`${ROOT}tests/fixtures/patterns/tapped-disc.mcadprt`, `${W}/disc.mcadprt`);
fs.copyFileSync(`${ROOT}tests/fixtures/ai/two-blocks.mcadasm`, `${W}/blocks.mcadasm`);
fs.copyFileSync(`${ROOT}node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp`, `${W}/models/cube.stp`);
fs.writeFileSync(`${W}/notes.docx`, "x");
const wins = () => { try { return x("xdotool search --onlyvisible --name '.' getwindowname %@ 2>/dev/null").split("\n").filter(n => n && !/MöbiusCAD|openbox|^$/i.test(n)); } catch { return []; } };
const until = async (f, ms = 10000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(200); } return false; };
const files = pg => pg.evaluate(() => ({ shown: !document.querySelector("#files").hidden, name: document.querySelector(".fl-rn")?.textContent, rows: [...document.querySelectorAll(".fl-row")].map(r => r.dataset.path), foot: document.querySelector(".fl-foot").textContent, msg: document.querySelector(".fl-msg")?.textContent ?? "", open: [...document.querySelectorAll(".fl-row.is-open")].map(r => r.dataset.path), tabs: [...document.querySelectorAll("#doc-tabs .dt-l")].map(e => e.textContent) }));
const at = (pg, p) => pg.evaluate(p => { const r = [...document.querySelectorAll(".fl-row")].find(e => e.dataset.path === p)?.querySelector(".fl-n").getBoundingClientRect(); return r ? [r.x + 20, r.y + r.height / 2] : null; }, p);
const dbl = async (pg, p) => { const [cx, cy] = await at(pg, p); await pg.clickAt([cx, cy]); await pg.press("Enter"); };

let a = await App.start(), pg = page(a);
await a.wait(`document.documentElement.hasAttribute("data-started")`, 40000);
await sleep(1500);
const menu = await a.js(`return (window.__mcMenuSent || []).flatMap(m => m.items.map(i => [m.label, i.id, i.label]))`);
row("FL-1", menu.some(i => i[1] === "f:open-folder") && menu.some(i => i[1] === "c:#files-btn"), JSON.stringify(menu.filter(i => /folder|files/i.test(i[1] ?? ""))));

await a.js(`window.__mcDesktopMenu("f:open-folder")`);
const dlg = await until(() => wins().length > 0);
shot("FL-2-dialog");
execSync("xclip -selection clipboard", { input: W, stdio: ["pipe", "ignore", "ignore"], env: { ...process.env, DISPLAY: ":99" } });
await sleep(600); key("ctrl+l"); await sleep(400); key("ctrl+a"); key("ctrl+v"); await sleep(700); key("Delete"); await sleep(300); key("Return"); // GTK completes the path with the first subfolder
if (!(await until(() => !wins().length, 3000))) { shot("FL-2-dialog2"); key("alt+o"); }
await sleep(1500); // the folder of the run before may be on screen already
await until(async () => (await files(pg)).rows.length > 0);
let s = await files(pg);
row("FL-2", dlg && s.shown && s.name === "Folder test" && s.rows.filter(r => !r.includes("/")).join() === "models,blocks.mcadasm,disc.mcadprt" && /1/.test(s.foot), JSON.stringify(s));

if (!(await at(pg, "models/cube.stp"))) { await pg.clickAt(await at(pg, "models")); await sleep(400); } // unfolded still from a run before
await dbl(pg, "models/cube.stp"); await until(async () => (await files(pg)).open.includes("models/cube.stp"), 60000); await sleep(1500);
await dbl(pg, "disc.mcadprt"); await until(async () => (await files(pg)).open.includes("disc.mcadprt"), 60000); await sleep(3000);
s = await files(pg); shot("FL-3-open");
row("FL-3", s.tabs.join() === "cube.stp,disc.mcadprt" && s.open.length === 2, JSON.stringify({ tabs: s.tabs, open: s.open }));

// saved back in place; a file made outside shows when the window comes back
const m0 = fs.statSync(`${W}/disc.mcadprt`).mtimeMs;
await pg.click('#mc-tree .ft-row[data-id="h1"]'); key("F2"); await sleep(400); key("ctrl+a"); key("T"); key("Return"); await sleep(1000);
await a.js(`window.__mcDesktopMenu("f:save")`); await until(() => fs.statSync(`${W}/disc.mcadprt`).mtimeMs > m0, 8000);
row("FL-4", fs.statSync(`${W}/disc.mcadprt`).mtimeMs > m0 && !wins().length, "Save writes back into the folder, no dialog");
fs.copyFileSync(`${W}/models/cube.stp`, `${W}/later.stp`); await sleep(2200);
await a.js(`window.dispatchEvent(new Event("focus"))`); await sleep(600);
row("FL-5", (await files(pg)).rows.includes("later.stp"), "a file made by another program shows");

// the panel's buttons sit in the command bar's row and in a drawing's; × and the native View menu
await pg.click(".fl-x"); const shut = !(await files(pg)).shown;
await a.js(`window.__mcDesktopMenu("c:#files-btn")`); await sleep(300); const back = (await files(pg)).shown;
const inRow = await pg.evaluate(() => { const b = document.querySelector("#files-btn").getBoundingClientRect(), f = document.querySelector("#cm .cm-foot").getBoundingClientRect(); return b.width > 0 && b.top >= f.top - 1 && b.bottom <= f.bottom + 1; });
await a.js(`window.__mcDesktopMenu("f:new-drawing")`); await until(() => pg.isVisible(".drw-side"), 60000); await sleep(2500);
const drw = await pg.evaluate(() => { const f = document.querySelector("#files").getBoundingClientRect(), d = document.querySelector(".drw-side").getBoundingClientRect(), b = document.querySelector("#files-btn").getBoundingClientRect(); return { beside: Math.abs(f.right - d.left) < 2, button: b.width > 0 && !!document.querySelector(".drw-cfoot #files-btn") }; });
shot("FL-6-drawing");
const mid = sel => pg.evaluate(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, sel);
await pg.clickAt(await mid(".drw-side .panel-x")); await sleep(300); const side = !(await pg.isVisible(".drw-side")); await pg.clickAt(await mid("#nav-toggle")); await sleep(300);
row("FL-6", shut && back && inRow && drw.beside && drw.button && side && await pg.isVisible(".drw-side"), JSON.stringify({ shut, back, inRow, drw, side }));
await a.quit(); await sleep(1500);

// the next start: the same folder, unfolded as it was; then a folder that is gone
a = await App.start(); pg = page(a);
await a.wait(`document.documentElement.hasAttribute("data-started")`, 40000);
await until(async () => (await files(pg)).rows.length > 0, 8000);
s = await files(pg); shot("FL-7-again");
await a.quit(); await sleep(1500);
fs.renameSync(W, `${W} moved`);
a = await App.start(); pg = page(a);
await a.wait(`document.documentElement.hasAttribute("data-started")`, 40000); await sleep(2500);
const g = await files(pg); shot("FL-7-gone");
row("FL-7", s.name === "Folder test" && s.rows.includes("models/cube.stp") && !g.rows.length && g.msg.length > 20, JSON.stringify({ again: s.rows, gone: g.msg }));
fs.rmSync(`${W} moved`, { recursive: true, force: true });
await a.quit();
report("folder-report.md", "Files panel in the installed app");
