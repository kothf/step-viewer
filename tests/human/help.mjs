// Help window (1.878.0). Real clicks and keys on the packaged app; the Help DOM is only read.
// HL-1 F1 on the start screen opens Welcome; HL-2 topic tree by keyboard; HL-3 search, a result opens its topic,
// Esc in the box clears it; HL-4 Back; HL-5 a picture and a moving demo load and play/pause; HL-6 zoom;
// HL-7 Try it opens Settings at its page; HL-8 F1 with a model open opens Moving the view, again = where it was left;
// HL-9 Russian; HL-10 axe on the window; HL-11 narrow window: topics behind the ☰ button;
// HL-13 a command page has its demo; its Try it with nothing open starts a part and opens the command;
// HL-14 assembly Try it: says to start an assembly over a part, to insert components first, and opens the Toolbox;
// HL-15 drawing Try it: says to start a drawing, to place a view first, places Standard 3 views; F1 with a drawing tool
// running opens that tool's page; HL-16 the vault and materials pages have their pictures and the vault's Try it opens the Vault menu;
// HL-17 analysis pages have pictures, See also stays in Help, the flow page's Try it starts a flow study;
// HL-18 macro pages: Try it opens Macros, F1 there opens its page.
import { open, snap, check, finish, openFiles, idle } from "./lib.mjs";
import { axeOf, stutterOf } from "./appuxlib.mjs";
import { resolve } from "node:path";

const { browser, pg } = await open("help");
const page = () => pg.evaluate(() => ({ id: document.querySelector("#help article.hp-page")?.id ?? null, title: document.querySelector("#help article.hp-page h2")?.textContent ?? null, focus: document.activeElement?.id || document.activeElement?.tagName }));
/** Opens a topic from the tree, opening its group first when it is folded. */
const topic = async id => {
  const hidden = await pg.evaluate(id => !!document.querySelector(`#help .hp-nav a[data-topic="${id}"]`)?.closest("ul[hidden]"), id);
  if (hidden) await pg.evaluate(id => document.querySelector(`#help .hp-nav a[data-topic="${id}"]`).closest("ul").previousElementSibling.click(), id);
  await pg.click(`#help .hp-nav a[data-topic="${id}"]`);
  await pg.waitForTimeout(150);
};
const ready = () => pg.waitForSelector("#help #help-q", { timeout: 15000 });

await pg.keyboard.press("F1");
await ready();
const p1 = await page();
check("HL-1", p1.id === "hp-welcome" && p1.focus === "help-q", "F1 on the start screen opens Welcome with the cursor in the search box", p1, await snap(pg, "welcome"));

// HL-2: Tab to the tree, open a group with Enter, go to a topic.
await pg.focus('#help .hp-gh[aria-controls="hpg-view"]');
const exp0 = await pg.getAttribute('#help .hp-gh[aria-controls="hpg-view"]', "aria-expanded");
await pg.keyboard.press("Enter");
const exp1 = await pg.getAttribute('#help .hp-gh[aria-controls="hpg-view"]', "aria-expanded");
await pg.keyboard.press("Tab");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(200);
const p2 = await page();
check("HL-2", exp0 !== exp1 && p2.id === "hp-navigate", "a group opens with Enter and its first topic opens from the keyboard", { exp0, exp1, p2 });

// HL-3: search.
await pg.fill("#help-q", "hatch");
await pg.waitForTimeout(300);
const s = await pg.evaluate(() => ({ n: document.querySelectorAll("#help-found [data-go]").length, said: document.querySelector("#help-n").textContent, marks: document.querySelectorAll("#help-found mark").length }));
await snap(pg, "search");
await pg.click("#help-found [data-go]");
await pg.waitForTimeout(300);
const p3 = await page();
const marked = await pg.evaluate(() => document.querySelectorAll("#help article.hp-page mark").length);
await pg.fill("#help-q", "zzqx");
await pg.waitForTimeout(200);
const none = await pg.evaluate(() => document.querySelector("#help-found")?.textContent ?? "");
await pg.focus("#help-q");
await pg.keyboard.press("Escape");
const esc = await pg.evaluate(() => ({ q: document.querySelector("#help-q").value, open: document.querySelector("#help").open }));
check("HL-3", s.n > 0 && /\d/.test(s.said) && s.marks > 0 && p3.id && marked > 0 && /nothing|no topic/i.test(none) && esc.q === "" && esc.open, "search finds and marks the words, a result opens its topic, no match says so, Esc in the box only clears it", { s, p3, marked, none: none.slice(0, 80), esc });

// HL-4: Back.
await topic("smart-measure");
const before = (await page()).id;
await pg.click("#help .hp-next");
await pg.waitForTimeout(150);
await pg.keyboard.press("Alt+ArrowLeft");
await pg.waitForTimeout(150);
const p4 = await page();
check("HL-4", before === "hp-smart-measure" && p4.id === "hp-smart-measure", "Next then Alt+← comes back to the page before", { before, p4 });

// HL-5: pictures load; the moving demo plays and can be paused.
await pg.waitForFunction(() => [...document.querySelectorAll("#help .hf img")].some(i => i.complete && i.naturalWidth > 0), null, { timeout: 10000 }).catch(() => {});
const f = await pg.evaluate(() => {
  const imgs = [...document.querySelectorAll("#help .hf img")];
  return { n: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length, anim: imgs.some(i => /\.anim\.webp/.test(i.currentSrc || i.src)), alt: imgs.every(i => i.alt !== undefined), play: document.querySelector("#help .hf-play")?.textContent };
});
await pg.click("#help .hf-play").catch(() => {});
const paused = await pg.evaluate(() => ({ still: [...document.querySelectorAll("#help .hf img")].some(i => !/\.anim\.webp/.test(i.currentSrc || i.src)), btn: document.querySelector("#help .hf-play")?.textContent }));
check("HL-5", f.n > 0 && f.loaded === f.n && f.anim && paused.still, "the page's pictures load, the demo plays when shown and Pause stops it", { f, paused }, await snap(pg, "figure"));

// HL-6: zoom.
await pg.click("#help .hf-zoom").catch(() => {});
await pg.waitForTimeout(200);
const z1 = await pg.evaluate(() => !document.querySelector("#help .hp-zoom").hidden);
await snap(pg, "zoom");
await pg.keyboard.press("Escape");
const z2 = await pg.evaluate(() => ({ zoom: !document.querySelector("#help .hp-zoom").hidden, open: document.querySelector("#help").open, focus: document.activeElement?.className }));
check("HL-6", z1 && !z2.zoom && z2.open && /hf-zoom/.test(z2.focus), "a picture opens large, Esc closes it (Help stays open) and focus goes back to it", { z1, z2 });

// HL-7: Try it.
await topic("measure-results");
await pg.click('#help .hp-try[data-try="settings:units"]');
await pg.waitForTimeout(400);
const t = await pg.evaluate(() => ({ help: document.querySelector("#help").open, prefs: document.querySelector("#prefs-dlg")?.open, page: document.querySelector('#prefs-dlg [role=tab][aria-selected="true"]')?.id }));
check("HL-7", !t.help && t.prefs && t.page === "pt-units", "Try it closes Help and opens Settings at Units", t, await snap(pg, "tryit"));
await pg.keyboard.press("Escape");

// HL-13: a command's Try it. With nothing open it still works: it starts a part first.
await pg.evaluate(() => document.querySelector("#prefs-dlg")?.open && document.querySelector("#prefs-dlg").close());
await pg.click("#help-btn");
await pg.waitForFunction(() => document.querySelector("#help").open);
await pg.fill("#help-q", "extrude");
await pg.waitForTimeout(300);
await pg.evaluate(() => [...document.querySelectorAll("#help-found [data-go]")].find(a => /Extrude and cut/.test(a.textContent))?.click());
await pg.waitForTimeout(300);
const why = await pg.evaluate(() => { const b = document.querySelector('#help .hp-try[data-try="cmd:extrude"]'); return { there: !!b, off: b?.getAttribute("aria-disabled"), figs: document.querySelectorAll("#help .hf").length }; });
await pg.click('#help .hp-try[data-try="cmd:extrude"]');
await pg.waitForTimeout(800);
const m13 = await pg.evaluate(() => ({ help: document.querySelector("#help").open, part: window.__sv.modeller.active, mode: window.__sv.model.mode().kind }));
check("HL-13", why.there && why.off !== "true" && why.figs > 0 && !m13.help && m13.part && m13.mode !== "none", "Extrude's page has its demo and Try it; Try it with nothing open closes Help, starts a part and opens Extrude", { why, m13 }, await snap(pg, "trycmd"));
await pg.keyboard.press("Escape");
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);

// HL-14: assembly pages' Try it buttons follow what is open.
const tryState = a => pg.evaluate(a => { const b = document.querySelector(`#help .hp-try[data-try="${a}"]`); return b ? { off: b.getAttribute("aria-disabled") === "true", why: b.title, figs: document.querySelectorAll("#help .hf").length } : null; }, a);
await pg.keyboard.press("F1"); await ready();
await topic("mates");
const t0 = await tryState("asm:mate");
await pg.keyboard.press("Escape");
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(600);
await pg.click("#help-btn"); await ready();
await topic("mates");
const t1 = await tryState("asm:mate");
await topic("toolbox");
const t2 = await tryState("asm:fastener");
await pg.click('#help .hp-try[data-try="asm:fastener"]');
await pg.waitForTimeout(800);
const tb = await pg.evaluate(() => ({ help: document.querySelector("#help").open, cats: document.querySelectorAll("#asm-pm [data-cat]").length }));
check("HL-14", t0?.off && /assembly/i.test(t0.why) && t1?.off && /two components/.test(t1.why) && t1.figs > 0 && t2 && !t2.off && t2.figs > 1 && !tb.help && tb.cats > 5,
  "over a part, Mate's Try it says to start an assembly; in an empty assembly, to insert two components; Toolbox's Try it opens the Toolbox", { t0, t1, t2, tb }, await snap(pg, "tryasm"));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);

// HL-8: context with a model open.
await openFiles(pg, [resolve("node_modules/occt-import-js/test/testfiles/cax-if/as1-tu-203.stp")]);
await idle(pg);
await pg.keyboard.press("F1");
await ready();
await pg.waitForTimeout(200);
const c1 = await page();
await pg.click("#help .hp-next");
await pg.keyboard.press("Escape");
await pg.click("#help-btn");
await pg.waitForTimeout(200);
const c2 = await page();
const tryOk = await pg.evaluate(() => [...document.querySelectorAll("#help .hp-try")].map(b => [b.dataset.try, b.getAttribute("aria-disabled")]));
check("HL-8", c1.id === "hp-navigate" && c2.id !== "hp-navigate", "F1 with a model opens Moving the view; opened again in the same place it keeps the page left", { c1, c2, tryOk });
await pg.keyboard.press("Escape");

// HL-15: drawing pages' Try it buttons and F1 inside a drawing.
await pg.keyboard.press("F1"); await ready();
await topic("drawing-views");
const d0 = await tryState("drw:section");
await pg.keyboard.press("Escape");
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-drawing"]');
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
await pg.waitForTimeout(800);
await pg.keyboard.press("F1"); await ready();
const d1p = await page();
await topic("drawing-views");
const d1 = await tryState("drw:section");
await topic("drawings");
const d2 = await tryState("drw:std3");
await pg.click('#help .hp-try[data-try="drw:std3"]');
await pg.waitForFunction(() => window.__sv.drw.doc()?.sheets[0].views.length >= 3, null, { timeout: 120000 });
await pg.waitForTimeout(800);
await pg.keyboard.press("F1"); await ready();
await topic("drawing-dims");
await pg.click('#help .hp-try[data-try="drw:dim"]');
await pg.waitForTimeout(500);
await pg.keyboard.press("F1"); await ready(); await pg.waitForTimeout(200);
const d3 = await page();
check("HL-15", d0?.off && /drawing/i.test(d0.why) && d1p.id === "hp-drawings" && d1?.off && /view/i.test(d1.why) && d2 && !d2.off && d3.id === "hp-drawing-dims",
  "over a model, a drawing Try it says to start a drawing; in an empty drawing Help opens on Drawings and Section says to place a view; Standard 3 views places them; F1 with Dimension running opens Dimensions", { d0, d1p, d1, d2, d3 }, await snap(pg, "trydrw"));
await pg.keyboard.press("Escape");
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
await pg.click('#drw [data-a="back"]');
await pg.waitForFunction(() => !document.querySelector("#app").classList.contains("drawing"));
await pg.waitForTimeout(500);

// HL-16: vault and materials pages.
await pg.keyboard.press("F1"); await ready();
await topic("materials");
const mf = await pg.evaluate(() => document.querySelectorAll("#help .hf").length);
await topic("vault");
const vf = await pg.evaluate(() => document.querySelectorAll("#help .hf").length);
await pg.click('#help .hp-try[data-try="file:vault"]');
await pg.waitForTimeout(500);
const vm = await pg.evaluate(() => ({ help: document.querySelector("#help").open, menu: !!document.querySelector("#vault-menu")?.getClientRects().length }));
check("HL-16", mf > 0 && vf > 0 && !vm.help && vm.menu, "the materials and vault pages have pictures; the vault's Try it closes Help and opens the Vault menu", { mf, vf, vm }, await snap(pg, "tryvault"));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);

// HL-17: analysis pages: pictures, See also links stay in Help, Try it starts a flow study.
await pg.keyboard.press("F1"); await ready();
const af = {};
for (const id of ["structural", "thermal", "flow", "tunnel", "thermal-maps"]) { await topic(id); af[id] = await pg.evaluate(() => document.querySelectorAll("#help .hf").length); }
await topic("flow");
await pg.click('#help article.hp-page .hp-also a[data-topic="tunnel"], #help article.hp-page a[data-topic="tunnel"]');
await pg.waitForTimeout(300);
const linked = await page();
await topic("flow");
const f0 = await tryState("sim:newflow");
let ft = f0;
if (f0?.off) {
  // nothing 3D is live after the drawing: the button says so; a new part makes it work
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await pg.waitForTimeout(1500);
  await pg.keyboard.press("F1"); await ready(); await topic("flow");
  ft = await tryState("sim:newflow");
}
await pg.click('#help .hp-try[data-try="sim:newflow"]');
await pg.waitForFunction(() => window.__sv.sim.state()?.kind === "flow", null, { timeout: 15000 }).catch(() => {});
const fs = await pg.evaluate(() => ({ help: document.querySelector("#help").open, kind: window.__sv.sim.state()?.kind, mode: window.__sv.sim.state()?.barMode }));
check("HL-17", Object.values(af).every(n => n > 0) && linked.id === "hp-tunnel" && ft && !ft.off && !fs.help && fs.kind === "flow",
  "the analysis pages have pictures; a See also link opens its topic in Help; the flow page's Try it starts a flow study", { af, linked, f0, ft, fs }, await snap(pg, "tryflow"));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);


// HL-18: macro pages: Try it opens the Macros window, F1 there opens the Macros page, the reference has its tables.
await pg.keyboard.press("F1"); await ready();
await topic("macro-api");
const apiRows = await pg.evaluate(() => document.querySelectorAll("#help table.hp-api tr").length);
await topic("macros");
await pg.click('#help .hp-try[data-try="file:macros"]');
await pg.waitForSelector("#mac-dlg[open]", { timeout: 5000 }).catch(() => {});
const mo = await pg.evaluate(() => ({ help: document.querySelector("#help").open, mac: !!document.querySelector("#mac-dlg")?.open }));
await pg.keyboard.press("F1"); await ready();
const mp = await page();
check("HL-18", apiRows > 20 && !mo.help && mo.mac && mp.id === "hp-macros", "the macro reference lists the API; Try it opens the Macros window; F1 there opens the Macros page", { apiRows, mo, mp }, await snap(pg, "macros"));
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
await pg.evaluate(() => document.querySelector("#mac-dlg [data-a=close]")?.click());
await pg.waitForTimeout(300);

// HL-10: axe.
await pg.click("#help-btn");
await ready();
const ax = await axeOf(pg, "#help");
check("HL-10", ax.length === 0, "Help window: no serious or critical axe finding", ax.length ? ax : undefined);
// HL-12: no stutter in the window chrome and the page shown.
const st = await stutterOf(pg, "#help");
check("HL-12", st.length === 0, "Help window: no word repeated in elements close together", st.length ? st.slice(0, 4).map(x => `${x.w}: ${x.lines.join(" | ").slice(0, 160)}`) : undefined);
await pg.keyboard.press("Escape");

// HL-9: Russian.
await pg.evaluate(() => document.querySelector('[data-lang="ru"], #lang-btn')?.click());
await pg.waitForTimeout(300);
const ruLang = await pg.evaluate(() => document.documentElement.lang);
if (ruLang !== "ru") { await pg.goto(pg.url().replace(/index\.html.*$/, "index.html?debug&lang=ru")); await pg.waitForFunction(() => window.__sv); }
await pg.keyboard.press("F1");
await ready();
const ru = await pg.evaluate(() => ({ title: document.querySelector("#help-title").textContent, h: document.querySelector("#help article.hp-page h2")?.textContent, ph: document.querySelector("#help-q").placeholder, groups: [...document.querySelectorAll("#help .hp-nav .hp-g > :first-child")].map(e => e.textContent.trim()) }));
check("HL-9", ru.title === "Справка" && /[А-я]/.test(ru.h ?? "") && /[А-я]/.test(ru.ph) && ru.groups.every(g => /[А-я]/.test(g)), "Help in Russian: title, page, search box and the topic tree", ru, await snap(pg, "ru"));
await pg.keyboard.press("Escape");

// HL-11: narrow.
await pg.setViewportSize({ width: 600, height: 800 });
await pg.keyboard.press("F1");
await ready();
const n0 = await pg.evaluate(() => ({ nav: getComputedStyle(document.querySelector("#help .hp-nav")).display !== "none" && document.querySelector("#help .hp-nav").getBoundingClientRect().width > 50, btn: !!document.querySelector("#help .hp-navbtn")?.offsetParent, hs: document.querySelector("#help").scrollWidth > document.querySelector("#help").clientWidth + 2 }));
await pg.click("#help .hp-navbtn");
await pg.waitForTimeout(200);
const n1 = await pg.evaluate(() => ({ open: document.querySelector("#help .hp-navbtn").getAttribute("aria-expanded") }));
await snap(pg, "narrow");
check("HL-11", !n0.nav && n0.btn && !n0.hs && n1.open === "true", "on a narrow window the topics hide behind ☰ and open from it, no sideways scroll", { n0, n1 });

await finish(browser, pg);
