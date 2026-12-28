// The analysis screens as a person meets them (/mnt/project-files/tests/analysis-round2-tests.md, section C): the keyboard while
// an item's panel is open, wording, cut-off text, a narrow window, the dark look, Russian. ONLY=C1,C3 runs some rows.
import { open, snap, idle, check, finish, clickAt, screenOf, simCmd, makeBlock } from "./lib.mjs";
const only = (process.env.ONLY ?? "").split(",").filter(Boolean), want = id => !only.length || only.includes(id);
const { browser, pg } = await open("analysisux");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const cam = () => pg.evaluate(() => window.__sv.viewer.camera.position.toArray().map(v => +v.toFixed(2)));
const txt = s => pg.evaluate(q => document.querySelector(q)?.textContent.trim().replace(/\s+/g, " ") ?? null, s);
const solved = async () => { await pg.waitForTimeout(300); await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 280000 }); await pg.waitForTimeout(500); };
/** Text cut off in the study's panels and legend: a select, input or label narrower than what it holds. */
const cut = root => pg.evaluate(root => {
  const out = [], cv = document.createElement("canvas").getContext("2d");
  for (const e of document.querySelectorAll(`${root} select, ${root} input[type=text], ${root} button, ${root} span, ${root} b, ${root} td, ${root} th`)) {
    if (!e.offsetParent || e.closest("[hidden]") || e.classList.contains("sr-only")) continue;
    const st = getComputedStyle(e);
    if (e.tagName === "SELECT" || e.tagName === "INPUT") {
      cv.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      const t = e.tagName === "SELECT" ? e.selectedOptions[0]?.textContent ?? "" : e.value || e.placeholder;
      const room = e.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - (e.tagName === "SELECT" ? 16 : 0);
      if (cv.measureText(t).width > room + 1) out.push(`${e.dataset.k ?? e.dataset.n ?? e.dataset.q ?? e.tagName}: ${t}`);
    } else if (st.overflow !== "visible" && e.scrollWidth > e.clientWidth + 1) out.push(e.textContent.trim());
  }
  return [...new Set(out)];
}, root);
const wide = () => pg.evaluate(() => { const e = document.querySelector("#tab-sim"); return e.scrollWidth - e.clientWidth; });

await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape"); await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
await pg.click("#cm-t-simulation");
await simCmd(pg, "mat"); await pg.waitForSelector("#mat-dlg[open]"); await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300); await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg);

// C1: with a panel open and no field in use the view's keys work, and a typed number goes to the first value
await simCmd(pg, "fixed"); await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(300);
const c0 = await cam(); await pg.keyboard.press("ArrowLeft"); await pg.waitForTimeout(700); const c1 = await cam();
await pg.keyboard.press("Space"); await pg.waitForTimeout(300); const pick = await pg.isVisible(".nav-pick");
if (pick) { await pg.click('.nav-pick [data-nv="iso"]'); await pg.waitForTimeout(900); }
await pg.keyboard.press("Enter"); await idle(pg);
const okd = !(await pg.isVisible("#sim-pm .pm-ok"));
await simCmd(pg, "force"); await clickAt(pg, await screenOf(pg, [0, 0, 20])); await pg.waitForTimeout(300);
await pg.keyboard.type("1500"); const typed = await pg.evaluate(() => document.querySelector('#sim-pm [data-n="value"]')?.value);
const panel = await txt("#sim-pm"), shotPanel = await snap(pg, "force-panel");
await pg.keyboard.press("Enter"); await idle(pg);
if (want("C1")) check("C1", JSON.stringify(c0) !== JSON.stringify(c1) && pick && okd && typed === "1500" && /1500 N/.test(await txt("#sim-tree .sim-loads")), "with a study item open the arrows turn the view, Space opens the view picker, a typed number goes into the value and Enter accepts", { turned: c0 !== c1, pick, okd, typed });
if (want("C2")) check("C2", (panel.match(/Force/g) ?? []).length <= 3, "the Force panel names the load once in its title, once in its name and once at the value", { panel });

// C3: results at the usual size: nothing cut off, the legend's scale field shows its value, checkboxes one under another
await pg.click('#sim-tools [data-s="solve"]'); await solved();
const cuts = [...await cut("#sim-tree"), ...await cut("#sim-legend")], peak = await txt("#sim-probes .sim-peak");
const lines = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-acc .chk")].map(e => Math.round(e.getBoundingClientRect().top)));
if (want("C3")) check("C3", !cuts.length && new Set(lines).size === lines.length && (await wide()) <= 0 && /^(Max|⚠)/.test(peak ?? ""), "after a solve no label, choice or value in the study or its legend is cut off, and the highest value is labelled Max", { cuts, lines, peak, wide: await wide() }, await snap(pg, "results"));

// C4: a pull is told apart from a push in the study tree
await pg.click('#sim-tree .sim-loads .sim-name'); await pg.waitForTimeout(300); await pg.check('#sim-pm [data-k="flip"]'); await pg.click("#sim-pm .pm-ok"); await idle(pg);
if (want("C4")) check("C4", /1500 N, pull/.test(await txt("#sim-tree .sim-loads")), "a reversed force says pull in the tree", { row: await txt("#sim-tree .sim-loads") });

// C5: narrow windows
for (const [w, h] of [[1280, 720], [1024, 700]]) {
  await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(500);
  const bar = await pg.evaluate(() => { const b = document.querySelector("#cm-body"), s = document.querySelector('#sim-tools [data-s="solve"]').getBoundingClientRect(); return { over: b.scrollWidth - b.clientWidth, solve: s.right <= innerWidth && s.width > 0 }; });
  const c = [...await cut("#sim-tree"), ...await cut("#sim-legend")];
  if (want("C5")) check(`C5-${w}`, bar.solve && !c.length && (await wide()) <= 0, `at ${w} px Solve is in reach and nothing in the study is cut off`, { bar, c }, await snap(pg, `w${w}`));
}
await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(300);

// C6: Russian and dark: a thermal study with every panel
await pg.click("#lang-btn"); await pg.waitForTimeout(500); await pg.click("#theme"); await pg.waitForTimeout(500);
const ru = [];
for (const [mode, list] of [["structural", ["hinge", "torque", "bearing", "centrifugal", "remote", "hydro", "temperature", "pressure", "moment", "elastic", "disp", "connector", "mass", "refine"]], ["thermal", ["heat", "vheat", "hflux", "temp", "conv", "fan", "rad", "radx", "chassis", "insul"]]]) {
  await pg.click(`#sim-tools [data-s="mode-${mode}"]`); await pg.waitForTimeout(300);
  for (const s of list.slice(0, Number(process.env.FEW ?? 99))) {
    await simCmd(pg, s); await pg.waitForTimeout(250);
    // (a long name scrolls in its own field)
    const c = (await cut("#sim-pm")).filter(x => !x.startsWith("name:")), en = await pg.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector("#sim-pm"), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode, t = n.textContent.trim(); if (t && /[A-Za-z]{4,}/.test(t) && !n.parentElement.closest("[translate=no]")) out.push(t); } return out; });
    if (c.length || en.length || (await wide()) > 0) ru.push({ s, cut: c, en, wide: await wide(), by: await pg.evaluate(() => { const T = document.querySelector("#tab-sim"), r = T.getBoundingClientRect(); return [...T.querySelectorAll("*")].filter(e => e.offsetParent && !e.firstElementChild && e.getBoundingClientRect().right > r.right + 1).map(e => e.textContent.slice(0, 50)); }) });
    await snap(pg, `ru-${s}`);
    await pg.click("#sim-pm .pm-cancel"); await pg.waitForTimeout(150);
  }
}
if (want("C6")) check("C6", !ru.length, "in Russian every study panel is translated and fits its column", ru, await snap(pg, "ru-dark"));
await finish(browser, pg);
