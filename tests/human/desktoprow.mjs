// The desktop app's window without a header row (one-row): what the header held sits in the command bar's tab row.
// The page runs with a stand-in for the desktop shell. DR-1..10; HT_OUT, HT_URL as in lib.mjs.
import { BASE, OUT, check, finish, launch } from "./lib.mjs";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
mkdirSync(OUT, { recursive: true });
const here = p => fileURLToPath(new URL(p, import.meta.url));
const CUBE = here("../../node_modules/occt-import-js/test/testfiles/simple-basic-cube/cube.stp");
const ASM = here("../fixtures/ai/two-blocks.mcadasm");
const axeSrc = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

async function openPage(browser, { desktop = true, width = 1440, height = 900, lang = "en", theme = "light" } = {}) {
  const pg = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage();
  pg.errors = [];
  pg.name = "desktoprow";
  pg.on("pageerror", e => pg.errors.push(e.message));
  await pg.addInitScript(o => {
    localStorage.setItem("sv:tips", "off"); localStorage.setItem("sv:lang", o.lang); localStorage.setItem("sv:theme", o.theme);
    if (o.desktop) {
      window.__menus = [];
      window.__TAURI_INTERNALS__ = { transformCallback: () => 0, invoke: async (c, a) => { if (c === "set_menu") window.__menus.push(JSON.stringify(a)); return /launch_files|list_dir|pick_/.test(c) ? [] : null; } };
    }
  }, { desktop, lang, theme });
  await pg.goto(`${BASE}/index.html?debug`);
  await pg.waitForFunction(() => window.__sv);
  await pg.waitForTimeout(600);
  return pg;
}
/** Where things are: boxes, or null for what is not on screen. */
const layout = pg => pg.evaluate(() => {
  const box = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).visibility !== "hidden" ? { x: r.x, y: r.y, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; };
  const tabs = document.querySelector("#cm-tabs");
  return { top: box(".topbar"), cm: box("#cm"), foot: box("#cm .cm-foot"), nav: box("#nav-toggle"), disp: box("#display-btn"), ai: box("#ai-btn"), panel: box("#panel-toggle"), hud: box("#hud"),
    modes: !!document.querySelector("#hud #display-mode"), vp: box("#viewport"), name: box("#doc-name"), clipped: tabs.scrollWidth - tabs.clientWidth, sideways: document.documentElement.scrollWidth - innerWidth };
});
const shot = async (pg, n) => { const f = `${OUT}/desktoprow-${n}.png`; await pg.screenshot({ path: f }); return f; };
const inRow = (l, b) => !!b && !!l.foot && b.y >= l.foot.y - 1 && b.b <= l.foot.b + 1;
const ready = pg => pg.waitForFunction(() => !document.querySelector("#cm").hidden && document.querySelector("#empty").hidden, null, { timeout: 60000 }).then(() => pg.waitForTimeout(2500));
const violations = async pg => {
  await pg.addScriptTag({ path: axeSrc });
  return pg.evaluate(async () => (await window.axe.run(document.querySelector("#cm"), { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 2).map(n => n.target).join(" ")}`));
};
// The page's File menu is not shown in the desktop app, so files go straight to the picker's input.
const openFiles = (pg, paths) => pg.setInputFiles("#file-input", paths);
const newPart = async pg => { await pg.locator("#empty button", { hasText: /New part|Новая деталь/ }).first().click(); await ready(pg); };

const browser = await launch();
let pg = await openPage(browser);
let l = await layout(pg);
check("DR-1", !l.top && !l.cm && l.vp.y === 0, "Start screen: no empty header row", JSON.stringify(l.vp), await shot(pg, "start"));
check("DR-2", (await pg.evaluate(() => window.__menus.join(""))).includes("k:Ctrl+I"), "The native View menu has Assistant");

await newPart(pg);
l = await layout(pg);
check("DR-3", !l.top && l.cm.y === 0 && [l.nav, l.disp, l.ai, l.panel].every(b => inRow(l, b)) && !l.name && l.clipped <= 1 && l.sideways <= 0, "Part: the header's buttons sit in the tab row, no header row, all tabs in view", JSON.stringify(l), await shot(pg, "part"));
const bad = await violations(pg);
check("DR-4", !bad.length, "Tab row passes axe", bad.join("; "));

await pg.click("#display-btn");
const menu = await pg.evaluate(() => { const m = document.querySelector("#display-menu"), r = m.getBoundingClientRect(), b = document.querySelector("#display-btn").getBoundingClientRect(); return { shown: !m.hidden, below: r.top >= b.bottom, inside: r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 }; });
const menuShot = await shot(pg, "display");
await pg.keyboard.press("Escape");
check("DR-5", menu.shown && menu.below && menu.inside, "Display opens below its button, inside the window", JSON.stringify(menu), menuShot);

await pg.click("#nav-toggle"); await pg.waitForTimeout(900); // the right panel starts folded
const wide = (await layout(pg)).vp;
await pg.click("#nav-toggle"); await pg.click("#panel-toggle"); await pg.waitForTimeout(900);
const back = (await layout(pg)).vp;
await pg.click("#ai-btn"); await pg.waitForTimeout(400);
const ai = await pg.evaluate(() => { const e = document.querySelector("#rp-ai"); return !!e && e.getBoundingClientRect().width > 0; });
check("DR-6", wide.w > 1390 && back.w < 1000 && ai, "Panel buttons and Assistant work from the tab row", `${wide.w} / ${back.w} / assistant ${ai}`);

await pg.locator("#cm-tabs button", { hasText: "Sketch" }).first().click();
await pg.locator("#cm-body .mc-b", { hasText: "Sketch" }).first().click();
await pg.waitForTimeout(500);
await pg.locator("#mc-pm button:visible", { hasText: "Top" }).first().click();
await pg.waitForTimeout(1500);
l = await layout(pg);
check("DR-7", await pg.evaluate(() => document.querySelector("#app").classList.contains("sketching")) && l.sideways <= 0 && [l.nav, l.disp, l.ai, l.panel].every(b => inRow(l, b)) && l.panel.r <= 1440, "While sketching the row still holds everything", `tabs clipped ${l.clipped}`, await shot(pg, "sketch"));
check("DR-7e", !pg.errors.length, "No script errors", pg.errors.join("; "));
await pg.context().close();

pg = await openPage(browser);
await openFiles(pg, [CUBE]); await ready(pg);
l = await layout(pg);
await pg.click("#hud [data-hud=style]"); await pg.click("#hud-style [data-mode=wireframe]");
const wire = await pg.evaluate(() => document.querySelector("#display-mode .on").dataset.mode);
check("DR-8", !l.top && l.modes && l.hud && inRow(l, l.disp) && wire === "wireframe", "STEP file: display styles and views float over the model", JSON.stringify(l.hud), await shot(pg, "step"));
await openFiles(pg, [ASM]); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm")); await pg.waitForTimeout(4000);
l = await layout(pg);
check("DR-9", !l.top && [l.nav, l.disp, l.ai, l.panel].every(b => inRow(l, b)) && l.clipped <= 1, "Assembly: one row", JSON.stringify(l.foot), await shot(pg, "asm"));
await pg.context().close();

for (const [width, height, lang, theme] of [[2560, 1400, "en", "light"], [1280, 800, "ru", "dark"], [1024, 700, "ru", "light"], [800, 560, "en", "light"]]) {
  pg = await openPage(browser, { width, height, lang, theme });
  await newPart(pg);
  l = await layout(pg);
  check(`DR-10-${width}`, !l.top && inRow(l, l.disp) && inRow(l, l.ai) && l.ai.r <= width && l.sideways <= 0 && (width < 1000 || l.clipped <= 1), `${width} px, ${lang}, ${theme}: the row fits`, `tabs clipped ${l.clipped}`, await shot(pg, `${width}-${lang}`));
  await pg.context().close();
}

pg = await openPage(browser, { desktop: false });
await openFiles(pg, [CUBE]); await ready(pg);
l = await layout(pg);
check("DR-11", l.top?.h >= 46 && !l.modes && l.name && !inRow(l, l.disp), "In a browser the header stays as it was", JSON.stringify(l.top), await shot(pg, "browser"));
await finish(browser, pg);
