// The 3D icons: every command button, tab and tree row shows a drawn 3D icon, on the light and the dark
// theme, in parts, sketches, assemblies and drawings. Real clicks; __sv is only read. Rows IC-1..IC-9.
import path from "node:path";
import { open, snap, check, finish, idle, makeBlock, openFiles, cmd, clickAt, screenOf } from "./lib.mjs";

/** Shown elements of `sel` with no 3D icon, or one that draws nothing (its picture is missing from the page's sprite). */
const bare = (pg, sel) => pg.evaluate(sel => {
  const els = [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length);
  const drawn = s => {
    const u = s.querySelector("use");
    if (s.getBoundingClientRect().width < 13) return false;
    return u ? !!document.querySelector(u.getAttribute("href"))?.childElementCount : s.childElementCount > 0;
  };
  const name = e => e.dataset.c ?? e.dataset.s ?? e.dataset.ac ?? e.dataset.id ?? (e.textContent.trim() || e.title);
  return { n: els.length, bare: els.filter(e => ![...e.querySelectorAll("svg.i3")].some(drawn)).map(name) };
}, sel);
const ok = (...rs) => rs.every(r => r.n > 0 && !r.bare.length);
const BAR = ".cm-pane:not([hidden]) .mc-b, .cm-pane:not([hidden]) #tools button, .cm-quick .mc-b";

const { browser, pg } = await open("icons3d");
await idle(pg);
const start = await bare(pg, "#empty .empty-act");
check("IC-1", ok(start), "the start screen's commands have 3D icons", start, await snap(pg, "start"));

await makeBlock(pg);
const tabs = [];
for (const b of await pg.$$("#cm .cm-tabs button")) {
  if (!(await b.isVisible())) continue;
  await b.click();
  await pg.waitForTimeout(250);
  const name = (await b.textContent()).trim();
  tabs.push({ name, ...await bare(pg, BAR) });
  await snap(pg, "part-" + name.replace(/\W+/g, ""));
}
check("IC-2", ok(...tabs), "every command on every tab of a part has a 3D icon", tabs);
await pg.click("#t-features");
const tree = await bare(pg, "#mc-tree .ft-row:not(.ft-folder):not(.ft-bodies)");
const side = await bare(pg, ".side-tabs button:not([hidden]), .rp-tabs button:not([hidden]), #hud button:not(#views-more)");
check("IC-3", ok(tree, side), "tree rows, side tabs and the view bar have 3D icons", { tree, side });

await cmd(pg, "Fillet");
await pg.waitForTimeout(400);
const okc = await pg.evaluate(() => [...document.querySelectorAll("#mc-pm .pm-ok, #mc-pm .pm-cancel, #mc-confirm button")]
  .map(b => [getComputedStyle(b).backgroundImage.slice(0, 24), b.getAttribute("aria-label")]));
check("IC-4", okc.length === 4 && okc.every(([b, l]) => b.startsWith('url("data:image/svg') && l), "✓ and ✕ of a command are 3D icons and keep their names", okc, await snap(pg, "panel"));
await pg.click("#mc-pm .pm-cancel");

await pg.click("#theme");
await pg.waitForTimeout(300);
await pg.click("#mc-tree .ft-row:has-text('Sketch1')", { button: "right" });
await pg.waitForTimeout(300);
await pg.click("#mc-menu [role=menuitem]:has-text('Edit sketch')");
await pg.waitForTimeout(1500);
const sk = await bare(pg, BAR);
check("IC-5", ok(sk), "sketch tools have 3D icons on the dark theme", sk, await snap(pg, "dark-sketch"));
await cmd(pg, "Exit sketch");
await idle(pg);

await openFiles(pg, [path.resolve("tests/fixtures/ai/board-box.mcadasm")]);
await idle(pg);
await pg.waitForTimeout(800);
const asmBar = await bare(pg, BAR), asmTree = await bare(pg, "#asm-tree .ft-row");
check("IC-6", ok(asmBar, asmTree), "assembly commands and tree rows have 3D icons", { asmBar, asmTree }, await snap(pg, "dark-asm"));

await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
const drw = [];
for (const k of ["layout", "annot", "sketch"]) {
  await pg.click('#drw [data-ctab="' + k + '"]');
  await pg.waitForTimeout(200);
  drw.push({ k, ...await bare(pg, "#drw .drw-cb") });
  await snap(pg, "dark-drw-" + k);
}
check("IC-7", ok(...drw), "drawing commands on all three tabs have 3D icons", drw);
const twice = await pg.evaluate(() => { const ids = [...document.querySelectorAll("#i3-sprite symbol")].map(s => s.id); return ids.length - new Set(ids).size; });
check("IC-8", twice === 0, "each picture is in the page once", twice);
// Any text on screen that is the code of a picture (IC-9: a click on a part showed it from 1.1036.0 to 1.1041.0).
const code = pg => pg.evaluate(() => {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (/<svg|<use |<i3/.test(n.data) && n.parentElement.getClientRects().length) out.push(n.data.slice(0, 40));
  return out;
});
await finish(browser, pg);

const { browser: b2, pg: p2 } = await open("icons3d-path");
await makeBlock(p2);
for (const [id, what, sel, at] of [["IC-9a", "face", "#mc-crumbs", [0, 0, 20]], ["IC-9b", "edge", "#mc-crumbs", [50, 0, 20]]]) {
  await clickAt(p2, await screenOf(p2, at));
  await p2.waitForTimeout(400);
  const path = await bare(p2, `${sel} .mc-crumb`), raw = await code(p2);
  check(id, ok(path) && !raw.length, `a click on a part's ${what} shows its path with pictures and no code`, { path, raw }, await snap(p2, "path-" + what));
  await p2.keyboard.press("Escape");
}
await openFiles(p2, [path.resolve("tests/fixtures/ai/two-blocks.mcadasm")]);
await p2.waitForTimeout(800);
await clickAt(p2, [700, 440]);
await p2.waitForTimeout(400);
const asmPath = await bare(p2, "#asm-crumbs .mc-crumb"), asmRaw = await code(p2);
check("IC-9c", ok(asmPath) && !asmRaw.length, "a click on a component shows its path with pictures and no code", { asmPath, asmRaw }, await snap(p2, "path-asm"));
await finish(b2, p2);
