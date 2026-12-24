// Transient thermal studies of assemblies by hand (test list /mnt/project-files/tests/transient-thermal-tests.md rows
// A1, A2): two blocks end to end, the heated one steel, the other given copper in the study; over 10 minutes the copper
// block lags behind and each block gets its own curve. Then the copper is swapped for a plastic with no specific heat,
// and the message names that block.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, simCmd } from "./lib.mjs";
const { browser, pg } = await open("transientasm");
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
const pickMat = async q => {
  await pg.waitForSelector("#mat-dlg[open]");
  await pg.fill("#mat-q", q);
  await pg.waitForFunction(q => { const li = document.querySelector("#mat-dlg .mat-list li"); return li && li.textContent.includes(q); }, q);
  await pg.click("#mat-dlg .mat-list li");
  await pg.click('#mat-dlg [data-a="ok"]');
  await idle(pg);
};
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pickMat("S235");
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await clickAt(pg, [vp[0] + 220, vp[1] - 120]);
await pg.waitForTimeout(1500);
const rows = await pg.$$("#asm-tree .ft-row[data-id]");
const comps = [];
for (const r of rows) if (/Block|Part|<\d+>/.test(await r.innerText())) comps.push(r);
await comps[comps.length - 1].click();
await pg.waitForTimeout(300);
await pg.click('#asm-tools [data-ac="move"]');
await pg.waitForSelector('#asm-pm input[data-pose="x"]');
for (const [k, v] of [["x", "100.05"], ["y", "0"], ["z", "0"], ["rx", "0"], ["ry", "0"], ["rz", "0"]]) {
  const i = await pg.$(`#asm-pm input[data-pose="${k}"]`);
  await i.fill(v); await i.press("Enter");
  await pg.waitForTimeout(500);
}
if (await pg.isVisible("#asm-pm [data-a=ok]")) await pg.click("#asm-pm [data-a=ok]");
await pg.waitForTimeout(1500);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f");
await pg.waitForTimeout(900);
const placed = await pg.evaluate(() => window.__sv.viewer.parts.map(p => [p.data.bboxMin, p.data.bboxMax]));
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 }); await pg.waitForTimeout(500); };
const x1 = placed[1][1][0], x0 = placed[0][0][0], zt = placed[0][1][2], ym = (placed[0][0][1] + placed[0][1][1]) / 2;
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(200);
// the far end of the second block is held at 20 °C
await simCmd(pg, "temp");
await clickAt(pg, await screenOf(pg, [x1, ym, zt / 2]));
await pg.waitForTimeout(250);
await pg.fill('#sim-pm [data-q="temp"]', "20");
await pg.press('#sim-pm [data-q="temp"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
// 4 W made throughout the first block
await simCmd(pg, "heat");
await clickAt(pg, await screenOf(pg, [(x0 + placed[0][1][0]) / 2, ym, zt]));
await pg.waitForTimeout(250);
await pg.check('#sim-pm [data-k="body"]');
await pg.fill('#sim-pm [data-n="value"]', "4");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);

// the second block (the far one) gets copper in this study only
const list = await pg.evaluate(() => window.__sv.sim.state().compList);
const far = list[list.length - 1].id, farName = list[list.length - 1].name;
await pg.click(`#sim-tree [data-a="compmat"][data-c="${far}"]`);
await pickMat("Copper");
const mats = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-a="compmat"]')].map(b => b.textContent));

await simCmd(pg, "transient");
await idle(pg);
await pg.fill('#sim-tree [data-k="tend"]', "600");
await pg.press('#sim-tree [data-k="tend"]', "Tab");
await idle(pg);
await pg.fill('#sim-tree [data-k="tout"]', "60");
await pg.press('#sim-tree [data-k="tout"]', "Tab");
await idle(pg);
// the blocks start at the held end's 20 °C, so the copper block only warms
await pg.fill('#sim-tree [data-k="tstart"]', "20");
await pg.press('#sim-tree [data-k="tstart"]', "Tab");
await idle(pg);
await simCmd(pg, "solve");
await solved();
const s1 = await sim(), c = s1.transient?.comps ?? [];
const chart = await pg.evaluate(() => ({ lines: document.querySelectorAll("#sim-tree svg.sim-tchart polyline").length, legend: [...document.querySelectorAll("#sim-tree .sim-legline span")].map(e => e.textContent) }));
await pg.locator("#sim-tree svg.sim-tchart").scrollIntoViewIfNeeded().catch(() => {});
const hot = c[0], cold = c[1];
const lags = !!hot && !!cold && hot.v.slice(1).every((v, i) => v > cold.v[i + 1]) && cold.v.at(-1) > cold.v[0] + 0.05;
check("A1", !s1.error && mats.some(m => /Copper/.test(m)) && mats.some(m => /S235/.test(m)) && c.length === 2 && lags && chart.lines === 3 && chart.legend.length === 3,
  "steel block heated, copper block beside it: over 10 minutes the copper block stays cooler at every result time but warms up, and the chart draws each block's curve plus the hottest point",
  { error: s1.error, mats, comps: c.map(x => ({ name: x.name, v: x.v.map(v => +v.toFixed(2)) })), chart }, await snap(pg, "a1-chart"));

// A2: copper swapped for PC/ABS (no specific heat in the library): Solve names the far block
await pg.click(`#sim-tree [data-a="compmat"][data-c="${far}"]`);
await pickMat("PC/ABS");
await simCmd(pg, "solve");
await solved();
const s2 = await sim();
const shown = await pg.evaluate(() => [...document.querySelectorAll(".toast, #sim-tree .sim-err, #sim-tree [role=alert]")].map(e => e.textContent).join(" | "));
check("A2", !!s2.error && /specific heat/.test(String(s2.error) + shown) && shown.includes(farName),
  "a component whose study material has no specific heat is named in the message", { error: s2.error, shown, farName }, await snap(pg, "a2-message"));

await finish(browser, pg);
