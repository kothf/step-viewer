// Simulation UI/UX walkthrough as a newcomer: empty states, the bar, the study panel, solving, results,
// out-of-date results, errors, and the panel at narrower widths. Screenshots only; checks are light.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, simCmd } from "./lib.mjs";
const { browser, pg } = await open("simux");
await makeBlock(pg, 120, 20, 10);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const box = await pg.evaluate(() => { const g = window.__sv.viewer.parts[0].mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; });
const cy = (box[1] + box[4]) / 2, cz = (box[2] + box[5]) / 2;
const text = sel => pg.evaluate(s => document.querySelector(s)?.innerText ?? "", sel);

// U-1: the Simulation tab before any study
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(400);
await snap(pg, "empty-structural");
console.log("TREE-EMPTY", await text("#sim-tree"));
console.log("BAR", await text("#sim-tools"));
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(300);
await snap(pg, "empty-thermal");
console.log("BAR-THERMAL", await text("#sim-tools"));
await pg.click('#sim-tools [data-s="mode-structural"]');

// U-2: a static study with nothing in it
await pg.click('#sim-tools [data-s="new"]');
await idle(pg);
await snap(pg, "new-static");
console.log("TREE-NEW", await text("#sim-tree"));
// Solve straight away: what does a newcomer hear?
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await snap(pg, "solve-empty");
console.log("TREE-SOLVE-EMPTY", await text("#sim-tree"));

// material, support, load
if (!(await pg.isVisible("#mat-dlg[open]"))) await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "6061");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="fixed"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await snap(pg, "fixed-panel");
console.log("PM-FIXED", await text("#sim-pm"));
await clickAt(pg, await screenOf(pg, [box[3], cy, cz]));
await snap(pg, "fixed-picked");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="force"]');
await pg.waitForSelector("#sim-pm .pm-ok");
console.log("PM-FORCE", await text("#sim-pm"));
await snap(pg, "force-panel");
await clickAt(pg, await screenOf(pg, [box[0] + 20, cy, box[5]]));
await pg.fill('#sim-pm [data-n="value"]', "50");
await pg.keyboard.press("Tab");
await snap(pg, "force-filled");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await snap(pg, "ready");
console.log("TREE-READY", await text("#sim-tree"));
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await snap(pg, "solving");
console.log("STATUS-SOLVING", await text("#st-sim"));
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 300000 });
await pg.waitForTimeout(600);
await snap(pg, "solved");
console.log("TREE-SOLVED", await text("#sim-tree"));
console.log("LEGEND", await text("#sim-legend"));
// scroll the results into view
await pg.evaluate(() => document.querySelector("#sim-tree .sim-res")?.scrollIntoView());
await snap(pg, "solved-results");
// out of date: change the force
await pg.click('#sim-tree .sim-loads [data-a="edit"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-n="value"]', "80");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await snap(pg, "stale");
console.log("TREE-STALE", await text("#sim-tree .sim-res"));
console.log("LEGEND-STALE", await text("#sim-legend"));

// narrow widths
for (const w of [1280, 1024]) {
  await pg.setViewportSize({ width: w, height: 800 });
  await pg.waitForTimeout(600);
  await snap(pg, `w${w}`);
  const over = await pg.evaluate(() => { const b = document.querySelector("#sim-tools"); return b ? b.scrollWidth - b.clientWidth : 0; });
  console.log("BAR-OVERFLOW", w, over);
}
await pg.setViewportSize({ width: 1440, height: 900 });

// modal
await pg.click('#sim-tools [data-s="newmodal"]');
await idle(pg);
await snap(pg, "new-modal");
console.log("TREE-MODAL", await text("#sim-tree"));

// thermal part
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(400);
await snap(pg, "thermal-switch");
console.log("TREE-THERMAL-SWITCH", await text("#sim-tree"));
const st = await sim();
console.log("STATE", JSON.stringify({ kind: st.kind, barMode: st.barMode }));
if (await pg.isVisible('#sim-tools [data-s="newthermal"]')) { await pg.click('#sim-tools [data-s="newthermal"]'); await idle(pg); }
await snap(pg, "thermal-new");
console.log("TREE-THERMAL", await text("#sim-tree"));
if (await pg.isVisible('#sim-tree [data-a="surround"]')) { await pg.click('#sim-tree [data-a="surround"]'); await idle(pg); }
await snap(pg, "thermal-surround");
console.log("TREE-THERMAL-SURR", await text("#sim-tree"));
await pg.click('#sim-tools [data-s="heat"]');
await pg.waitForSelector("#sim-pm .pm-ok");
console.log("PM-HEAT", await text("#sim-pm"));
await snap(pg, "heat-panel");
await clickAt(pg, await screenOf(pg, [box[0] + 20, cy, box[5]]));
await pg.fill('#sim-pm [data-n="value"]', "5").catch(() => {});
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(800);
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 300000 });
await pg.waitForTimeout(600);
await snap(pg, "thermal-solved");
console.log("TREE-THERMAL-SOLVED", await text("#sim-tree"));
console.log("LEGEND-T", await text("#sim-legend"));
console.log("SUMMARY", await text("#sim-summary"));
// click empty space
await clickAt(pg, [300, 820]);
await snap(pg, "thermal-emptyclick");
// keyboard: Tab through the study panel
await pg.focus("#sim-tree");
const order = [];
for (let i = 0; i < 25; i++) { await pg.keyboard.press("Tab"); order.push(await pg.evaluate(() => { const a = document.activeElement; return `${a?.tagName}.${a?.className}|${(a?.getAttribute("aria-label") || a?.textContent || "").slice(0, 30)}`; })); }
console.log("TAB", order.join("\n  "));
await finish(browser, pg);
