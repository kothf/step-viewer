// Settings ▸ View and selection (1.912.0), by hand: projection, tangent edges, view cube, smooth view changes,
// lasso and pick distance; the view's own toggles (P/O keys, Display menu, heads-up lasso) and Settings
// agree both ways; a reload keeps them; Reset page; the Russian page; axe.
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf, stutterOf } from "./appuxlib.mjs";
const { browser, pg } = await open("viewprefs");
const settings = async () => { await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); await pg.click("#pt-view"); await pg.waitForTimeout(300); };
const field = k => `#pp-view [data-p="${k}"]`;
const state = () => pg.evaluate(() => ({
  proj: document.querySelector("#projection button.on")?.dataset.proj,
  ortho: window.__sv.viewer.camera === window.__sv.viewer.ortho,
  cube: !document.querySelector("#navcube").hidden,
  tangent: window.__sv.viewer.tangentEdges, tangentBox: document.querySelector("#tangent-edges").checked,
  anim: window.__sv.viewer.animateViews, radius: window.__sv.snapper.radiusPx,
  lasso: document.querySelector('#hud-more [data-hud="lasso"]')?.getAttribute("aria-pressed"),
}));

await makeBlock(pg, 80, 50, 20);
await idle(pg);
const before = await state();

// VP-1: the page shows the current values; changing them and OK acts on the view at once.
await settings();
const shown1 = await pg.evaluate(() => [...document.querySelectorAll("#pp-view [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value]));
const img0 = await snap(pg, "view-page");
const axe1 = await axeOf(pg, "#prefs-dlg");
const stutter1 = await stutterOf(pg, "#pp-view");
await pg.selectOption(field("projection"), "perspective");
await pg.uncheck(field("tangentEdges"));
await pg.uncheck(field("navCube"));
await pg.uncheck(field("animateView"));
await pg.check(field("lasso"));
await pg.fill(field("pickRadius"), "25");
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.waitForTimeout(400);
const after1 = await state();
const img1 = await snap(pg, "changed");
check("VP-1", before.ortho && before.cube && before.tangent && Object.fromEntries(shown1).projection === "orthographic"
  && after1.proj === "perspective" && !after1.ortho && !after1.cube && !after1.tangent && !after1.tangentBox && !after1.anim && after1.radius === 25 && after1.lasso === "true",
  "Settings ▸ View and selection shows the view as it is; OK switches to perspective, hides tangent edges and the view cube, stops smooth moves, turns the lasso on and widens the pick distance", { before, shown1, after1 }, img1);

// VP-2: a reload keeps every choice.
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await pg.waitForTimeout(800);
const after2 = await state();
await settings();
const shown2 = Object.fromEntries(await pg.evaluate(() => [...document.querySelectorAll("#pp-view [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])));
await pg.click('#prefs-dlg [data-a="cancel"]');
check("VP-2", after2.proj === "perspective" && !after2.cube && !after2.tangent && !after2.anim && after2.radius === 25
  && shown2.projection === "perspective" && shown2.navCube === false && shown2.lasso === true && shown2.pickRadius === "25",
  "after a reload the view comes back as set, and Settings shows the same values", { after2, shown2 });

// VP-3: the view's own toggles write the same settings: O key, Display ▸ Tangent edges, the lasso button.
await makeBlock(pg, 60, 40, 10);
await idle(pg);
await pg.mouse.move(400, 400);
await pg.keyboard.press("o");
await pg.click("#display-btn");
await pg.check("#tangent-edges");
await pg.keyboard.press("Escape");
if (await pg.isVisible('#hud [data-hud="more"]')) await pg.click('#hud [data-hud="more"]');
const lassoBtn = await pg.$('#hud-more [data-hud="lasso"]');
if (lassoBtn) await lassoBtn.click();
await settings();
const shown3 = Object.fromEntries(await pg.evaluate(() => [...document.querySelectorAll("#pp-view [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])));
const img3 = await snap(pg, "toggles-agree");
check("VP-3", shown3.projection === "orthographic" && shown3.tangentEdges === true && shown3.lasso === false,
  "the O key, Display ▸ Tangent edges and the lasso button change what Settings shows", { shown3, lassoBtn: !!lassoBtn }, img3);

// VP-4: Reset page shows the defaults; OK stores them.
await pg.click('#prefs-dlg [data-a="reset"]');
const shown4 = Object.fromEntries(await pg.evaluate(() => [...document.querySelectorAll("#pp-view [data-p]")].map(e => [e.dataset.p, e.type === "checkbox" ? e.checked : e.value])));
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.waitForTimeout(300);
const after4 = await state();
check("VP-4", shown4.navCube === true && shown4.animateView === true && shown4.pickRadius === "15" && after4.cube && after4.anim && after4.radius === 15,
  "Reset page puts the view cube, smooth moves and the pick distance back; OK applies them", { shown4, after4 });

// VP-5: a pick distance out of range is kept within 5..40 px.
await settings();
await pg.fill(field("pickRadius"), "200");
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.waitForTimeout(300);
const r5 = (await state()).radius;
check("VP-5", r5 === 40, "a pick distance of 200 px is stored as the largest allowed, 40 px", { r5 });

// VP-6: Russian page, no English of its own; axe and stutter on the page.
await pg.evaluate(() => localStorage.setItem("sv:lang", "ru"));
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await settings();
const ru = await pg.$eval("#pp-view", e => e.innerText);
const img6 = await snap(pg, "russian");
const english = ru.split("\n").filter(l => /[A-Za-z]{4,}/.test(l) && !/STEP|IGES|BREP/.test(l));
check("VP-6", !english.length && !axe1.length && !stutter1.length, "Russian page fully translated; axe and the stutter check find nothing", { english, axe1, stutter1 }, img6);
await pg.evaluate(() => localStorage.setItem("sv:lang", "en"));
await finish(browser, pg);
