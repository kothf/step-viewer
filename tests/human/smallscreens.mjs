// Tablets and phones (design review item 18): panels are sheets that slide up, one row of main tools, the tab names and
// the rest in menus. Real clicks at a phone's and a tablet's size; __sv is only read.
import { open, snap, check, finish, idle, makeBlock, clickAt, screenOf } from "./lib.mjs";
const { browser, pg } = await open("small");
await makeBlock(pg); await idle(pg);
const lay = () => pg.evaluate(() => {
  const r = s => { const e = document.querySelector(s), b = e?.getBoundingClientRect(); return e && b.width && b.height && getComputedStyle(e).visibility !== "hidden" ? { x: Math.round(b.left), y: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) } : null; };
  const small = [...document.querySelectorAll("#cm button, #m-nav button, .topbar button")].filter(b => { const c = b.getBoundingClientRect(); return c.width && c.height && (c.width < 24 || c.height < 24); }).map(b => b.id || b.dataset.c || b.className);
  return { top: r(".topbar"), cm: r("#cm"), vp: r("#viewport"), left: r("#tree-panel"), right: r("#right"), nav: r("#m-nav"), hud: r("#hud"), cube: r("#navcube"), wide: document.documentElement.scrollWidth - innerWidth, small };
});
const CUBE = [new URL("../../node_modules/occt-import-js/test/testfiles/cax-if/as1-oc-214.stp", import.meta.url).pathname];
const over = (a, b) => a && b && a.x < b.r && b.x < a.r && a.y < b.b && b.y < a.b;
for (const [n, w, h] of [["tablet", 820, 1180], ["phone", 390, 844]]) {
  await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(700);
  const l0 = await lay();
  check(`SS-1-${n}`, l0.wide <= 0 && l0.top.b <= 47 && l0.cm.b - l0.cm.y <= 62 && !l0.left && !l0.right && (l0.vp.b - l0.vp.y) / h > 0.6 && !over(l0.hud, l0.cube) && !l0.small.length, "the view takes the window: one header row, one row of tools, no open panel, the view bar clear of the cube", l0, await snap(pg, `${n}-view`));
  await pg.click('#m-nav [data-msheet="left"]'); await pg.waitForTimeout(400); const l1 = await lay();
  await pg.click('#m-nav [data-msheet="right"]'); await pg.waitForTimeout(400); const l2 = await lay(), im = await snap(pg, `${n}-props`);
  await pg.click('#m-nav [data-msheet="ai"]'); await pg.waitForTimeout(400); const ai = await pg.isVisible("#ai-q");
  await pg.click('#m-nav [data-msheet=""]'); await pg.waitForTimeout(300); const l3 = await lay();
  check(`SS-2-${n}`, l1.left && !l1.right && l1.vp.b <= l1.left.y + 1 && l2.right && !l2.left && ai && !l3.left && !l3.right, "Tree, Properties and Assistant slide up one at a time under the model, View puts them away", { left: l1.left, right: l2.right, ai }, im);
  await pg.click("#cm-tabs button.on"); await pg.waitForTimeout(200); const tabs = await pg.$$eval("#cm-tabs button", b => b.filter(x => x.offsetHeight > 30).length), im2 = await snap(pg, `${n}-tabs`);
  await pg.click("#cm-t-evaluate"); await pg.waitForTimeout(300); const shut = await pg.$$eval("#cm-tabs button", b => b.filter(x => x.offsetHeight).length), ev = await pg.isVisible('#tools [data-tool="distance"]');
  await pg.click("#cm-tabs button.on"); await pg.click("#cm-t-features"); await pg.waitForTimeout(300);
  check(`SS-3-${n}`, tabs >= 6 && shut === 1 && ev, "the tab's name opens the other tabs as a menu", { tabs, shut, ev }, im2);
  await pg.click('#mc-tools [data-c="fillet"]'); await idle(pg); await pg.waitForTimeout(300); const l4 = await lay(), pm = await pg.isVisible("#mc-pm .pm-ok");
  await clickAt(pg, await screenOf(pg, [50, 30, 10])); await idle(pg); const n1 = await pg.$eval("#mc-pm", e => e.textContent.match(/(\d+) edge/)?.[1]);
  const im3 = await snap(pg, `${n}-fillet`);
  await pg.click("#mc-pm .pm-cancel"); await pg.waitForTimeout(400); const l5 = await lay();
  check(`SS-4-${n}`, l4.left && pm && +n1 >= 1 && !l5.left, "a command brings its panel up, takes a click on the model above it, and puts the panel away again", { left: l4.left, n1, after: l5.left }, im3);
}
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-drawing"]'); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await pg.waitForTimeout(800);
const d0 = await pg.evaluate(() => ({ side: document.querySelector("#drw .drw-side").offsetHeight, wide: document.documentElement.scrollWidth - innerWidth, paper: document.querySelector("#drw .drw-paper").getBoundingClientRect().width }));
await pg.click("#nav-toggle"); await pg.waitForTimeout(400); const d1 = await pg.$eval("#drw .drw-side", e => e.offsetHeight);
check("SS-5", d0.side === 0 && d0.wide <= 0 && d0.paper > 250 && d1 > 200, "a drawing shows its sheet first on a phone, its panel slides up from the header's button", { d0, d1 }, await snap(pg, "phone-drawing"));
await pg.click('#drw [data-a="back"]'); await pg.waitForTimeout(500);
await pg.setInputFiles("#file-input", CUBE); await pg.waitForTimeout(3000);
const s6 = await lay();
check("SS-6", s6.wide <= 0 && s6.hud && !(await pg.isVisible(".topbar #display-mode")), "an opened model file has the view bar over the model, not cut off in the header", s6, await snap(pg, "phone-step"));
await finish(browser, pg);
