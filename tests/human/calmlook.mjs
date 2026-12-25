// Design review, second batch: colours by material, ground shadow, the short view bar, no early red errors, the folding
// sketch legend, a quiet status bar, sizes without empty zeros, shipped fonts. Real clicks; __sv is only read.
import path from "node:path";
import { open, snap, check, finish, idle, makeBlock, openFiles, cmd, clickAt } from "./lib.mjs";

const { browser, pg } = await open("calmlook");
const ENGINE = process.env.ENGINE; // an assembly file with many parts, for the picture

const fonts = await pg.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === "loaded").map(f => f.family.replace(/"/g, "")); });
check("CL-1", fonts.includes("Inter"), "the interface font comes with the app", fonts);

await openFiles(pg, [ENGINE ?? path.resolve("tests/fixtures/ai/board-box.mcadasm")]);
await pg.waitForFunction(() => window.__sv.viewer.parts.length > 1, null, { timeout: 200000 }); await pg.waitForTimeout(ENGINE ? 15000 : 1500); await idle(pg);
const look = () => pg.evaluate(() => { const v = window.__sv.viewer; return { cols: [...new Set(v.parts.map(p => p.baseColor.getHexString()))], data: [...new Set(v.parts.map(p => p.data.color.join()))].length, parts: v.parts.length, ground: v.ground.visible, made: v.ground.made }; });
const l1 = await look();
check("CL-2", l1.cols.length > 1 && l1.ground, "parts without a colour have different soft tones, with a shadow on the ground", { ...l1, cols: l1.cols.length }, await snap(pg, "assembly"));
await pg.click("#display-btn"); await pg.click("#auto-colors"); await pg.click("#ground-shadow"); await pg.waitForTimeout(300);
const l2 = await look();
await pg.click("#auto-colors"); await pg.click("#ground-shadow"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
const l3 = await look();
check("CL-3", l2.cols.length === l2.data && !l2.ground && l3.cols.join() === l1.cols.join() && l3.ground, "Display turns both off and on again, with the same tones", { off: l2.cols.length, on: l3.cols.length });

const bar = await pg.evaluate(() => { const h = document.querySelector("#hud"); return { n: h.querySelectorAll("button").length, words: [...h.querySelectorAll(".hud-l")].filter(e => e.getClientRects().length).map(e => e.textContent) }; });
await pg.click('#hud [data-hud="style"]'); await pg.waitForTimeout(150);
const styles = await pg.$$eval("#hud-style button", b => b.map(x => x.textContent.trim()));
const im1 = await snap(pg, "style-menu");
await pg.click('#hud-style [data-mode="wireframe"]'); await pg.waitForTimeout(200);
const wire = await pg.evaluate(() => ({ mode: window.__sv.viewer.mode, open: !document.querySelector("#hud-style").hidden, tip: document.querySelector('#hud [data-hud="style"]').title, ground: window.__sv.viewer.ground.visible, focus: document.activeElement.dataset.hud }));
await pg.keyboard.press("1");
check("CL-4", bar.n === 5 && bar.words.join() === "Fit,Views,Section,Style,More" && styles.length === 5 && wire.mode === "wireframe" && !wire.open && /Wireframe/.test(wire.tip) && !wire.ground && wire.focus === "style", "five named buttons; the style menu names five styles, picks one and closes", { bar, styles, wire }, im1);
await pg.click('#hud [data-hud="views"]'); await pg.waitForTimeout(150);
const im2 = await snap(pg, "views-menu");
const views = await pg.$$eval("#hud-views button", b => b.filter(x => x.getClientRects().length).map(x => x.textContent.trim()));
await pg.click('#hud-views [data-view="top"]'); await pg.waitForTimeout(600);
const dir = await pg.evaluate(() => window.__sv.viewer.viewDir().toArray().map(Math.round));
await pg.click('#hud [data-hud="more"]'); await pg.waitForTimeout(150);
const more = await pg.evaluate(() => document.querySelector("#hud-more").innerText.split("\n").map(s => s.trim()).filter(Boolean));
const im3 = await snap(pg, "more-menu");
await pg.keyboard.press("Escape");
const shut = await pg.evaluate(() => document.querySelector("#hud-more").hidden && document.activeElement.dataset.hud);
await pg.keyboard.press("0");
check("CL-5", views.length === 8 && dir.join() === "0,0,-1" && more.includes("Perspective") && more.includes("Zoom to area") && shut === "more", "Views holds the standard views; More holds the rest and Esc closes it", { views, dir, more, shut }, im3 ?? im2);

const st = await pg.evaluate(() => ["#st-stats", "#st-fps"].map(s => !!document.querySelector(s).getClientRects().length));
await makeBlock(pg);
const st2 = await pg.evaluate(() => ["#st-stats", "#st-fps", "#st-hint", "#st-units"].map(s => !!document.querySelector(s).getClientRects().length));
await pg.keyboard.press("Control+,"); await pg.click("#pt-performance"); await pg.click('[data-p="statusNumbers"]'); await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForTimeout(1200);
const st3 = await pg.evaluate(() => ["#st-stats", "#st-fps"].map(s => !!document.querySelector(s).getClientRects().length));
await pg.keyboard.press("Control+,"); await pg.click("#pt-performance"); await pg.click('[data-p="statusNumbers"]'); await pg.click('#prefs-dlg [data-a="ok"]');
check("CL-6", !st.some(Boolean) && st2.join() === "false,false,true,true" && st3.every(Boolean), "the status bar keeps the hint and the units; counts and speed only when Settings asks", { st, st2, st3 });

await cmd(pg, "Hole"); await pg.waitForTimeout(1200);
const step = () => pg.evaluate(() => ({ err: document.querySelector("#mc-pm .pm-err")?.textContent ?? null, step: document.querySelector("#mc-pm .pm-step")?.textContent }));
const h1 = await step(), im4 = await snap(pg, "hole");
await pg.click("#mc-pm .pm-ok"); await pg.waitForTimeout(400);
const h2 = await step(), im5 = await snap(pg, "hole-tried");
await pg.click("#mc-pm .pm-cancel"); await idle(pg);
check("CL-7", !h1.err && /Click the flat face/.test(h1.step) && /Pick a flat face/.test(h2.err ?? ""), "Hole opens asking for a face in plain text; it is an error only after ✓", { h1, h2 }, im4 ?? im5);
await pg.click("#cm-t-simulation"); await pg.waitForTimeout(400); await pg.click('[data-s="new"]'); await pg.waitForTimeout(700);
const s1 = await pg.$$eval("#sim-tree .sim-prob, #sim-tree .sim-warn", e => e.map(x => x.textContent)), im6 = await snap(pg, "study");
await pg.click('[data-s="solve"]').catch(() => {}); await pg.waitForTimeout(700); await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
const s2 = await pg.$$eval("#sim-tree .sim-prob", e => e.map(x => x.textContent));
check("CL-8", s1.length === 0 && s2.length >= 1, "a new study has no red text until Solve", { s1, s2 }, im6);

await pg.click("#cm-t-features"); await pg.click("#t-features");
const legend = () => pg.evaluate(() => { const d = document.querySelector(".pm-colours"); return d && { open: d.open, h: Math.round(d.getBoundingClientRect().height) }; });
const edit = async () => { await pg.click("#mc-tree .ft-row:has-text('Sketch1')", { button: "right" }); await pg.click("#mc-menu [role=menuitem]:has-text('Edit sketch')"); await pg.waitForTimeout(1000); };
await edit(); const g1 = await legend(), im7 = await snap(pg, "legend-folded");
await pg.click(".pm-colours > summary"); await pg.waitForTimeout(200);
const g2 = await legend(); await cmd(pg, "Exit sketch"); await idle(pg); await edit(); const g3 = await legend();
const noGround = await pg.evaluate(() => !window.__sv.viewer.ground.visible);
await cmd(pg, "Exit sketch"); await idle(pg);
check("CL-9", g1 && !g1.open && g1.h < 26 && g2.open && g3.open && noGround, "the colour legend is one line after the first sketch, and stays open when opened", { g1, g2, g3, noGround }, im7);

await openFiles(pg, [path.resolve("node_modules/occt-import-js/test/testfiles/cax-if/as1_pe_203.stp")]); await pg.waitForTimeout(2500);
await pg.click("#rt-props"); await pg.waitForTimeout(400);
const p1 = await pg.evaluate(() => ({ text: document.querySelector("#props").innerText, open: document.querySelector("#props .file-details")?.open, proto: /Protocol/.test(document.querySelector("#props .file-details")?.textContent ?? "") }));
check("CL-10", /Overall size/i.test(p1.text) && !/\.\d*0(\s|$)/m.test(p1.text) && p1.open === false && p1.proto && !/Protocol/i.test(p1.text), "Properties: sizes without empty zeros, the STEP header folded under File details", p1, await snap(pg, "step-props"));

await pg.click("#lang-btn"); await pg.waitForTimeout(800); await pg.click("#doc-tabs [data-dt]:nth-child(2)").catch(() => {}); await idle(pg); await pg.click('#hud [data-hud="more"]').catch(() => {}); await pg.waitForTimeout(300);
const ru = await pg.evaluate(() => document.querySelector("#hud").innerText.replace(/\s+/g, " ") + " | " + document.querySelector("#hud-more").innerText.replace(/\s+/g, " "));
const left = ru.replace(/Alt\+Z/g, "").match(/[A-Za-z]{3,}/g);
check("CL-11", !left && /Ещё/.test(ru), "the view bar and its menus are in Russian", ru, await snap(pg, "russian"));
await finish(browser, pg);
