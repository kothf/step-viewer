// Drawings and circuit boards in the program's own frame (design review item 22) and the one panel pattern (item 21):
// the header stays over a drawing and names it, its File, New and Vault work there, the side panel folds; the board has a
// command bar; groups of a panel fold on their headings and stay folded. Real clicks; __sv is only read.
import { readdirSync } from "node:fs";
import { open, snap, check, finish, idle, makeBlock, openFiles, cmd } from "./lib.mjs";
const { browser, pg } = await open("oneframe");
const txt = s => pg.$eval(s, e => e.textContent.trim()), vis = s => pg.isVisible(s);
await makeBlock(pg); await idle(pg);
await cmd(pg, "Fillet"); await idle(pg);
const groups = () => pg.$$eval("#mc-pm fieldset.pm-group", g => g.map(x => `${x.querySelector("legend").textContent.trim()}${x.classList.contains("folded") ? "-" : ""}`));
const g0 = await groups(); await pg.click('#mc-pm .pm-fold:has-text("Setback parameters")'); const g1 = await groups(), hid = await pg.$$eval("#mc-pm .folded > :not(legend)", e => e.every(x => !x.offsetHeight));
await pg.selectOption('#mc-pm select[data-k="fprofile"]', "conic"); await idle(pg); const g2 = await groups();
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await idle(pg); await cmd(pg, "Fillet"); await idle(pg); const g3 = await groups();
await pg.focus('#mc-pm .pm-fold:has-text("Setback parameters")'); await pg.keyboard.press("Enter"); const g4 = await groups(), open4 = await vis("#mc-pm");
check("OF-1", g0.every(x => !x.endsWith("-")) && [g1, g2, g3].every(g => g.includes("Setback parameters-")) && hid && open4 && g4.includes("Setback parameters"), "a group folds on its heading, stays folded over redraws and the next time, and opens again with Enter", { g0, g1, g2, g3, g4 }, await snap(pg, "groups"));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await idle(pg);
const partName = await txt("#doc-name");
await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await pg.waitForTimeout(800);
const head = async () => ({ name: await txt("#doc-name"), top: await vis("#file-btn") && await vis("#new-part") && await vis("#vault-btn") && await vis("#help-btn"), gone: !(await vis("#display-btn")) && !(await vis("#ai-btn")) && !(await vis("#panel-toggle")), over: await pg.evaluate(() => Math.round(document.querySelector("#drw").getBoundingClientRect().top - document.querySelector(".topbar").getBoundingClientRect().bottom)) });
const h0 = await head();
check("OF-2", /\.mcaddrw/.test(h0.name) && h0.top && h0.gone && Math.abs(h0.over) <= 1, "the header stays over a drawing, names it and leaves out what belongs to the 3D view", h0, await snap(pg, "drawing"));
await pg.click("#file-btn"); await pg.waitForTimeout(200);
const fm = await pg.evaluate(() => { const m = document.querySelector("#file-menu"), r = m.getBoundingClientRect(), e = document.elementFromPoint(r.left + 40, r.top + 40); return { on: !m.hidden && m.contains(e), save: [...m.querySelectorAll("button")].some(b => /Save/.test(b.textContent) && !b.disabled && b.getAttribute("aria-disabled") !== "true") }; });
await pg.keyboard.press("Escape"); await pg.click("#vault-btn"); await pg.waitForTimeout(200);
const vm = await pg.evaluate(() => { const m = document.querySelector("#vault-menu"), r = m.getBoundingClientRect(); return !m.hidden && m.contains(document.elementFromPoint(r.left + 40, r.top + r.height / 2)); }); await pg.keyboard.press("Escape");
await pg.click("#new-more"); await pg.waitForTimeout(150); const nm = await pg.evaluate(() => { const m = document.querySelector("#new-menu"), r = m.getBoundingClientRect(); return !m.hidden && m.contains(document.elementFromPoint(r.left + 40, r.top + 20)); }); await pg.keyboard.press("Escape");
check("OF-3", fm.on && fm.save && vm && nm, "File, New and Vault open over the drawing", { fm, vm, nm });
await pg.click("#nav-toggle"); const s1 = await vis("#drw .drw-side"), e1 = await pg.getAttribute("#nav-toggle", "aria-expanded"); await pg.keyboard.press("Control+BracketLeft"); await pg.waitForTimeout(150); const s2 = await vis("#drw .drw-side");
check("OF-4", !s1 && e1 === "false" && s2, "the panel button and Ctrl+[ fold the drawing's side panel", { s1, e1, s2 });
await pg.click('#drw [data-a="back"]'); await pg.waitForTimeout(600);
check("OF-5", await txt("#doc-name") === partName && await vis("#display-btn"), "Model brings the part's name and its header buttons back", { now: await txt("#doc-name"), partName });
const FX = new URL("../fixtures/pcb", import.meta.url).pathname;
await openFiles(pg, readdirSync(FX).map(f => `${FX}/${f}`)); await pg.waitForSelector("#app.gerber"); await pg.waitForTimeout(900);
const b0 = await pg.evaluate(() => ({ labels: [...document.querySelectorAll("#g-cm .cm-pane button")].filter(b => b.offsetWidth).map(b => b.textContent.trim()), icons: [...document.querySelectorAll("#g-cm .cm-pane button")].every(b => b.querySelector("svg.i3")), stale: document.querySelector("#st-coord").textContent + document.querySelector("#st-snap").textContent, wide: document.documentElement.scrollWidth - innerWidth }));
await pg.click('[data-gtool="clearance"]'); await pg.click('[data-gdim="3d"]'); await pg.waitForTimeout(500); const on = await pg.$$eval("#g-cm button.on", b => b.map(x => x.textContent.trim()));
check("OF-6", b0.labels.length === 12 && b0.icons && !b0.stale && b0.wide <= 0 && on.includes("Clearance") && on.includes("3D"), "a board has the same command bar, with a picture and a name on every command", { b0, on }, await snap(pg, "board"));
for (const [w, h] of [[1024, 768], [390, 844]]) {
  await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(500);
  const l = await pg.evaluate(() => { const r = s => { const e = document.querySelector(s).getBoundingClientRect(); return [Math.round(e.top), Math.round(e.bottom), Math.round(e.width)]; }; return { bar: r("#g-cm"), vp: r("#viewport"), wide: document.documentElement.scrollWidth - innerWidth }; });
  check(`OF-7-${w}`, l.wide <= 0 && l.vp[0] >= l.bar[1] - 1 && l.vp[2] > 300, `the board keeps its bar over the view at ${w} px`, l, await snap(pg, `board-${w}`));
}
if (await vis("#nav-toggle")) await pg.click("#nav-toggle");
await finish(browser, pg);
