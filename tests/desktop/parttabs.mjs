// Open part and Open sub-assembly in tabs of their own (1.1033.0) in the installed app: real clicks and keys, real
// files. DIR = a folder made by tests/fixtures/desktop-machine.ts. Run under tests/desktop/rig.sh.
import fs from "node:fs";
import { App, sleep, page, pointer, shot, row, report, key } from "./lib.mjs";
const DIR = process.env.DIR || "/tmp/dt/machine";
const a = await App.start([]);
await sleep(2000);
// ?debug so window.__sv can be read
await a.js(`location.href = location.origin + "/?debug"`); await sleep(3000);
await a.wait(`!!window.__mcDesktopOpen && !!window.__sv`);
await a.js(`window.__mcDesktopOpen(arguments[0])`, [`${DIR}/Machine.mcadasm`]);
const pg = page(a);
await a.wait(`!!document.querySelector("#app.asm #asm-tree .ft-row") && window.__sv && !window.__sv.asm.building && window.__sv.viewer.parts.length === 3`, 90000);
await sleep(1500);
const tabs = () => a.js(`return [...document.querySelectorAll("#doc-tabs .dt")].map(d => d.querySelector(".dt-l").textContent + (d.classList.contains("on") ? "*" : "") + (d.querySelector(".dt-dirty") ? "!" : ""))`);
const mid = (sel, text) => a.js(`const e = [...document.querySelectorAll(arguments[0])].find(x => x.textContent.includes(arguments[1])); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + Math.min(60, r.width / 2), r.y + r.height / 2]`, sel, text);
const press = async (sel, text, button = 0) => { const p = await mid(sel, text); if (!p) throw new Error(`no ${sel} ${text}`); await pointer(a, p[0], p[1], button); await sleep(600); };
const menu = async (name, item) => { await press("#asm-tree .ft-row", name, 2); await press("#asm-menu button", item); };
const asm = () => a.wait(`!!document.querySelector("#app.asm") && !window.__sv.asm.building && window.__sv.viewer.parts.length > 0`, 60000).then(() => sleep(800));
const part = async () => { await a.wait(`!!document.querySelector("#app.model") && !!document.querySelector("#mc-ret")`, 60000); await pg.idle(); };
const hs = () => a.js(`return window.__sv.viewer.parts.map(p => Math.round(p.data.bboxMax[2] - p.data.bboxMin[2]))`);
const depth = async v => {
  const p = await mid('#mc-tree .ft-row:not([data-id^="body:"])', "Extrude1");
  await a.js(`const e = document.elementFromPoint(arguments[0], arguments[1]).closest(".ft-row"); e.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }))`, ...p);
  await pg.waitForSelector('#mc-pm input[data-num="depth"]');
  await sleep(1500);
  await pg.fill('#mc-pm input[data-num="depth"]', v); await pg.press("Enter"); await pg.idle();
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await pg.idle();
};
const m0 = fs.statSync(`${DIR}/Bar.mcadprt`).mtimeMs;
// first, while no right-click was made: the driver leaves the right button down, and a second button gives no pointerdown
{
  const p = await a.js(`const v = window.__sv.viewer, i = v.parts.findIndex(p => /Bar/.test(p.data.name)), d = v.parts[i].data, q = v.toWorld(v.parts[i], [(d.bboxMin[0] + d.bboxMax[0]) / 2, (d.bboxMin[1] + d.bboxMax[1]) / 2, d.bboxMax[2]]).project(v.camera), r = v.renderer.domElement.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height]`);
  await pointer(a, p[0], p[1]); await sleep(800);
  const bar = await a.js(`return [...document.querySelectorAll("#asm-cbar button")].map(b => b.title)`); shot("PT-0");
  await press("#asm-cbar button", "Open part"); await part();
  row("PT-0", /^Open part: Bar/.test(bar[0]) && (await tabs()).some(x => x.startsWith("Bar.mcadprt*")), `a click on Bar in the view: ${bar.join(", ")}; its Open: ${(await tabs()).join(", ")}`);
}
await press("#doc-tabs [data-dt]", "Machine"); await asm();
await menu("Post", "Open part"); await part();
row("PT-1", (await tabs()).join() === "Machine.mcadasm,Bar.mcadprt,Post.mcadprt*", `Open part: ${(await tabs()).join(", ")}`); shot("PT-1");
await press("#doc-tabs [data-dt]", "Machine"); await asm();
await menu("Bar", "Open part"); await part(); await depth(35);
await press("#doc-tabs [data-dt]", "Machine"); await asm();
row("PT-2", (await hs()).includes(35), `Bar in the sub-assembly made 35 high: ${await hs()}`); shot("PT-2");
await menu("Frame", "Open sub-assembly"); await asm(); await a.wait(`!!document.querySelector("#asm-ret")`);
row("PT-3", (await tabs()).length === 4 && (await hs()).join() === "20,35", `Open sub-assembly: ${(await tabs()).join(", ")}; heights ${await hs()}`); shot("PT-3");
await pg.click("#asm-ret [data-a=ret]"); await asm();
key("ctrl+s"); await sleep(6000);
const t4 = await tabs(), m1 = fs.statSync(`${DIR}/Bar.mcadprt`).mtimeMs;
row("PT-4", m1 > m0 && !t4.some(x => x.includes("!")), `Ctrl+S on the assembly wrote Bar.mcadprt ${m1 > m0}; tabs ${t4.join(", ")}`); shot("PT-4");
await press("#doc-tabs [data-dt]", "Bar"); await part(); await depth(15);
await a.js(`return 0`);
{ const p = await a.js(`const r = [...document.querySelectorAll("#doc-tabs .dt")].find(d => d.textContent.includes("Bar")).querySelector("[data-dtx]").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`); await pointer(a, p[0], p[1]); await sleep(800); }
await asm();
const q = await a.js(`return document.querySelectorAll("dialog[open]").length`);
row("PT-5", !q && (await hs()).includes(15) && !(await tabs()).some(x => x.startsWith("Bar")), `closed with edits: questions ${q}, heights ${await hs()}, tabs ${(await tabs()).join(", ")}`); shot("PT-5");
{
  const n = (await tabs()).length;
  fs.copyFileSync("node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp", `${DIR}/Cube.stp`);
  await a.js(`window.__mcDesktopOpen(arguments[0])`, [`${DIR}/Cube.stp`, `${DIR}/Base.mcadprt`]); await sleep(8000);
  const t6 = await tabs();
  row("PT-6", t6.length === n + 2 && t6.some(x => x.startsWith("Cube.stp")) && t6.some(x => x.startsWith("Base.mcadprt*")), `a STEP file and a part opened together: ${t6.join(", ")}`); shot("PT-6");
}
await a.quit(); report("parttabs.md", "Part tabs in the installed app");
