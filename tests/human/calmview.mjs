// A calmer 3D view (design review items 2 to 8): planes leave once there is a body, one place for a measured value,
// one hint in the panel, the right panel folded to a strip, no tooltip after a click. Real clicks; __sv is only read.
import path from "node:path";
import { open, snap, check, finish, idle, makeBlock, openFiles, cmd, clickAt, screenOf } from "./lib.mjs";

const { browser, pg } = await open("calmview");
const strip = () => pg.evaluate(() => {
  const r = document.querySelector("#right").getBoundingClientRect(), v = document.querySelector("#viewport").getBoundingClientRect();
  const tabs = [...document.querySelectorAll("#rp-tabs button:not([hidden])")].filter(b => b.getClientRects().length);
  return { w: Math.round(r.width), view: Math.round((100 * v.width * v.height) / (innerWidth * innerHeight)), tabs: tabs.length, named: tabs.every(b => b.title), page: !!document.querySelector(".rp.on")?.getClientRects().length };
});
// Standard planes drawn in the view, by what a click would find.
const planes = () => pg.evaluate(() => window.__sv.modeller.planeMeshes.map(m => m.userData.ref.std).filter(Boolean).sort().join());

await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
const empty = await planes();
await pg.keyboard.press("Escape");
await makeBlock(pg);
const body = await planes(), dim = await pg.$$eval("#mc-tree .ft-row[data-id^='std:'].hid", r => r.length);
check("CV-2", empty === "XY,XZ,YZ" && body === "" && dim === 3, "an empty part shows its planes; with a body they leave the view and their tree rows are dimmed", { empty, body, dim }, await snap(pg, "body"));
const s0 = await strip();
check("CV-1", s0.w === 40 && s0.tabs >= 5 && s0.named && !s0.page, "the right panel starts as a strip of page buttons", s0, await snap(pg, "start"));
await pg.hover('#mc-tree .ft-row[data-id="std:XZ"]'); await pg.waitForTimeout(300);
const hov = await pg.evaluate(() => window.__sv.modeller.hoverGroup.children.filter(c => c.userData.planeArt).length);
await pg.click('#mc-tree .ft-row[data-id="std:XZ"] [data-a=eye]'); await idle(pg);
const eye = await planes();
await pg.hover('#mc-tree .ft-row[data-id="std:XZ"]'); await pg.click('#mc-tree .ft-row[data-id="std:XZ"] [data-a=eye]'); await idle(pg);
await clickAt(pg, [900, 780]);
check("CV-3", hov === 1 && eye === "XZ" && (await planes()) === "", "a plane shows while the pointer is on its row, and its eye keeps it on or takes it away", { hov, eye, after: await planes() });

await cmd(pg, "Sketch"); await pg.waitForTimeout(500);
const pickPl = await planes();
await pg.keyboard.press("Escape"); await idle(pg);
await cmd(pg, "Mirror"); await pg.waitForTimeout(400);
const mirPl = await planes();
await pg.click("#mc-pm .pm-cancel"); await idle(pg);
check("CV-4", pickPl === "XY,XZ,YZ" && mirPl === "XY,XZ,YZ", "commands that take a plane bring the planes back", { pickPl, mirPl });

await cmd(pg, "Fillet"); await pg.waitForTimeout(1500);
const hint = await pg.evaluate(() => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), said = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/click/i.test(n.data) && n.parentElement.getClientRects().length && vis(n.parentElement) && !n.parentElement.closest("details:not([open])")) said.push(n.data.trim().slice(0, 70));
  return { said, step: document.querySelector("#mc-pm .pm-step")?.textContent, tip: !!document.querySelector("#cm-tip"), role: document.querySelector("#mc-status").getAttribute("role") };
});
check("CV-5", /Click edges/.test(hint.step) && hint.said.filter(s => /edges, or a face|edges or faces/.test(s)).length === 1 && !hint.tip && hint.role === "status", "Fillet says what to click once, in its panel, and its tooltip is gone", hint, await snap(pg, "fillet"));
await pg.click("#mc-pm .pm-cancel"); await idle(pg);

await clickAt(pg, await screenOf(pg, [50, 0, 20])); await pg.mouse.move(1000, 700); await pg.waitForTimeout(400);
const val = await pg.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), at = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/\b60(\.0+)? ?mm/.test(n.data) && n.parentElement.getClientRects().length) at.push(n.parentElement.closest("[id]")?.id);
  return at;
});
check("CV-6", val.includes("readout") && !val.includes("st-sel") && !val.includes("rp-props") && !val.includes("props"), "a clicked edge's length is on the model and in one card, not in Properties and the status bar", val, await snap(pg, "edge"));

await pg.click("#rt-props"); await pg.waitForTimeout(400);
const s1 = await strip();
await pg.click("#panel-toggle"); await pg.waitForTimeout(400);
const s2 = await strip();
await pg.focus("#rt-props"); await pg.keyboard.press("ArrowDown"); await pg.waitForTimeout(200);
const s3 = await pg.evaluate(() => document.activeElement?.id);
check("CV-7", s1.page && s1.w === 300 && s2.w === 40 && s3 === "rt-section", "a page button opens the panel, the panel button folds it, arrows walk the strip", { s1, s2, s3 }, await snap(pg, "folded"));

await pg.keyboard.press("Escape");
if (await pg.evaluate(() => document.documentElement.dataset.theme !== "dark")) await pg.click("#theme");
await pg.click("#mc-tree .ft-row:has-text('Sketch1')", { button: "right" });
await pg.click("#mc-menu [role=menuitem]:has-text('Edit sketch')"); await pg.waitForTimeout(1200);
const leg = await pg.evaluate(() => [...document.querySelectorAll(".pm-legend li *, .pm-legend li")].filter(e => getComputedStyle(e).display !== "none" && !e.children.length).map(e => e.textContent).join(" "));
check("CV-8", /White: fully defined/.test(leg) && !/Black/.test(leg), "the sketch legend names the colour the dark theme draws", leg, await snap(pg, "dark-sketch"));
await cmd(pg, "Exit sketch"); await idle(pg);

const stat = () => pg.$eval("#st-stats", e => e.textContent);
const partStat = await stat();
await openFiles(pg, [path.resolve("tests/fixtures/ai/two-blocks.mcadasm")]); await pg.waitForTimeout(800);
const asmStat = await stat();
await pg.click("#doc-tabs [data-dt]:first-child"); await idle(pg);
const back = await stat();
check("CV-9", /feature/.test(partStat) && asmStat === "" && /feature/.test(back), "the part's numbers leave the status bar over an assembly and come back with the part", { partStat, asmStat, back });

// Narrow windows stack the panel under the view: nothing is folded away there, whatever the width was before.
const cols = [];
for (const w of [1024, 768, 390, 1440]) {
  await pg.setViewportSize({ width: w, height: 900 }); await pg.waitForTimeout(500);
  cols.push(await pg.evaluate(() => { const v = document.querySelector("#viewport").getBoundingClientRect(), r = document.querySelector("#right").getBoundingClientRect(); return { w: innerWidth, view: Math.round(v.width), right: Math.round(r.width) }; }));
}
check("CV-10", cols[0].right === 40 && cols[1].view === 768 && cols[1].right === 0 && cols[2].view === 390 && cols[3].right === 40, "a narrow window gives the view its full width, panels wait as sheets; wide ones have the strip", cols);
await finish(browser, pg);
