// The start page and the sketch bar (design review items 15 and 11): the whole window, large pictures of recent
// documents, side panels only when asked for; named sketch tools, the rest in named menus. Real clicks.
import path from "node:path";
import { open, snap, check, finish, idle, makeBlock, openFiles, clickAt, screenOf, cmd } from "./lib.mjs";
const { browser, pg } = await open("startpage");
const look = () => pg.evaluate(() => { const vis = q => { const e = document.querySelector(q); return !!e && !!e.getClientRects().length && e.getBoundingClientRect().width > 0; }, r = document.querySelector("#viewport").getBoundingClientRect(); return { home: document.querySelector("#app").classList.contains("home"), left: vis("#tree-panel"), right: vis("#right"), w: Math.round(r.width), styles: vis("#display-mode"), opens: [...document.querySelectorAll("button")].filter(b => b.getClientRects().length && /^Open/.test(b.innerText.trim())).length }; });
const a = await look();
check("SP-1", a.home && !a.left && !a.right && a.w === 1440 && !a.styles && a.opens === 1, "the start page takes the whole window and has one Open button", a, await snap(pg, "first"));
await pg.click("#ai-btn"); await pg.waitForTimeout(400); const b = await look();
await pg.click("#ai-btn"); await pg.keyboard.press("Control+]"); await pg.waitForTimeout(300); const b2 = await look();
check("SP-2", b.right && !b2.right, "the Assistant still opens beside it, and Ctrl+] folds the panel again", { b, b2 });
await openFiles(pg, [path.resolve("tests/fixtures/ai/board-box.mcadasm")]); await pg.waitForTimeout(4500);
const c = await look();
await openFiles(pg, [path.resolve("node_modules/occt-import-js/test/testfiles/cax-if/as1_pe_203.stp")]); await pg.waitForTimeout(6000);
await pg.reload(); await pg.waitForFunction(() => window.__sv); await pg.waitForTimeout(800);
const recs = await pg.$$eval("#empty-recent [data-recent]", els => els.map(e => ({ t: e.querySelector(".nm").textContent, img: !!e.querySelector("img")?.naturalWidth, h: Math.round(e.querySelector(".pic").getBoundingClientRect().height) })));
check("SP-3", !c.home && c.left && recs.length === 2 && recs.every(r => r.img && r.h > 100), "recent documents come with large pictures; an open document has its panels", { c, recs }, await snap(pg, "recent"));
await pg.click("#theme"); await snap(pg, "dark"); await pg.click("#theme");
await pg.setViewportSize({ width: 390, height: 800 }); await pg.waitForTimeout(400);
const ph = await pg.evaluate(() => ({ side: document.documentElement.scrollWidth - innerWidth, w: Math.round(document.querySelector("#viewport").getBoundingClientRect().width) }));
check("SP-4", ph.side <= 0 && ph.w === 390, "it fits a phone", ph, await snap(pg, "phone"));
await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(300);
await pg.click("#empty-recent [data-recent='1']"); await pg.waitForFunction(() => window.__sv.viewer.parts.length >= 5, null, { timeout: 60000 }); await idle(pg);
check("SP-5", !(await look()).home, "a click on a picture opens it", await look());

await makeBlock(pg);
await cmd(pg, "Sketch"); await pg.waitForTimeout(300); await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
const bar = await pg.evaluate(() => ({ folded: document.querySelector("#cm").classList.contains("cm-icons"), names: [...document.querySelectorAll("#mc-tools .mc-b .mc-l")].filter(e => e.getClientRects().length).map(e => e.textContent.replace("▾", "").trim()), bare: [...document.querySelectorAll("#mc-tools .mc-b")].filter(b => !b.querySelector(".mc-l")?.getClientRects().length).length }));
check("SB-1", !bar.folded && bar.bare === 0 && ["Line", "Rectangle", "Circle", "Arc", "Dimension", "Trim"].every(n => bar.names.includes(n)), "every sketch button has its name at 1440 px", bar, await snap(pg, "sketch-bar"));
const menus = {};
for (const k of ["skmirror", "skmove", "skins"]) { await pg.click(`#mc-tools [data-fly="${k}"]`); await pg.waitForTimeout(150); menus[k] = await pg.$$eval("#mc-menu button", b => b.map(x => x.textContent.trim())); if (k === "skmove") await snap(pg, "move-menu"); await pg.keyboard.press("Escape"); }
check("SB-2", menus.skmirror.length === 4 && menus.skmove.length === 4 && menus.skins.length === 4, "Mirror, Move and Insert hold the rest by name", menus);
await pg.click('#mc-tools [data-c="sk:rect"]'); await clickAt(pg, await screenOf(pg, [-20, -10, 0])); await clickAt(pg, await screenOf(pg, [10, 10, 0])); await pg.keyboard.press("Escape");
await pg.keyboard.press("Control+a"); await pg.click('#mc-tools [data-fly="skmove"]'); await pg.click("#mc-menu button:has-text('Rotate')"); await pg.waitForTimeout(400);
const rot = await pg.evaluate(() => ({ panel: document.querySelector("#mc-pm h3")?.textContent, btn: document.querySelector('#mc-tools [data-c="skrot"] .mc-l')?.textContent }));
check("SB-3", /Rotate/.test(rot.panel ?? "") && rot.btn === "Rotate", "a pick from the menu starts the command and stays on the button", rot);
await pg.setViewportSize({ width: 1100, height: 800 }); await pg.waitForTimeout(500);
const slim = await pg.evaluate(() => { const b = document.querySelector("#cm-body"); return { folded: document.querySelector("#cm").classList.contains("cm-icons"), over: b.scrollWidth - b.clientWidth }; });
check("SB-4", slim.over <= 1, "a narrower window folds the names, nothing is cut off", slim);
await finish(browser, pg);
