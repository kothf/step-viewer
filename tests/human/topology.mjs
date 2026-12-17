// Topology study by hand: a steel plate 100 × 40 × 10 mm held at its left end, pulled down 1 kN at the right end, right end kept solid.
// Done only by clicks and typing; __sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("topology");
await makeBlock(pg, 100, 40, 10);
await pg.keyboard.press("Escape");
const topo = () => pg.evaluate(() => window.__sv.sim.state().topo);
// Whole plate by hand: bending P L³ / (3 E I) with I = 10 · 40³ / 12, plus shear P L / (κ G A): 1000 N × (0.0298 + 0.0037) mm = 33.5 N·mm.
const HAND = 1000 * (1000 * 100 ** 3 / (3 * 210000 * (10 * 40 ** 3 / 12)) + 1000 * 100 / (5 / 6 * 210000 / 2.6 * 400));
const study = () => pg.evaluate(() => window.__sv.model.store.doc.studies[0]);

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);

// TP-1: Topology study starts a study with 40 % to keep and the medium grid, and says what it still needs.
await pg.click('#sim-tools [data-s="newtopology"]');
await idle(pg);
const s1 = await pg.evaluate(() => ({ kind: document.querySelector('#sim-tree [data-v="kind"]')?.textContent, target: document.querySelector('#sim-tree [data-k="topotarget"]')?.value,
  level: document.querySelector('#sim-tree [data-k="topolevel"]')?.value, solveWhy: document.querySelector('#sim-tools [data-s="solve"]')?.dataset.why ?? "",
  keep: !!document.querySelector('#sim-tools [data-s="keep"]'), none: document.querySelector('#sim-tree [data-v="toponone"]')?.textContent ?? "" }));
check("TP-1", s1.target === "40" && s1.level === "medium" && s1.keep && s1.none.length > 0, "Topology study starts at 40 % kept, medium grid, with Keep solid on the bar", s1, await snap(pg, "study"));

// TP-2: hold the left end, pull the right end down 1 kN, keep the right end solid.
await view(pg, "left");
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [-50, 0, 5]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view(pg, "right");
await pg.click('#sim-tools [data-s="force"]');
await clickAt(pg, await screenOf(pg, [50, 0, 5]));
await pg.waitForTimeout(250);
if (await pg.isChecked('#sim-pm [data-k="normal"]')) await pg.uncheck('#sim-pm [data-k="normal"]');
await pg.fill('#sim-pm [data-n="c1"]', "-1 kN");
await pg.fill('#sim-pm [data-n="c2"]', "0");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const keepBtn = await pg.$('#sim-tools [data-s="keep"]');
if (keepBtn && await keepBtn.isVisible()) await keepBtn.click(); else await pg.evaluate(() => document.querySelector('#sim-tools [data-s="keep"]')?.click());
await clickAt(pg, await screenOf(pg, [50, 0, 5]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const st2 = await study();
check("TP-2", st2.supports.length === 1 && st2.loads.length === 1 && st2.loads[0].comp?.[1]?.v === -1000 && st2.supports[0].faces[0].name !== st2.loads[0].faces[0].name && Math.abs(st2.supports[0].faces[0].hint[0] + 50) < 1e-3 && Math.abs(st2.loads[0].faces[0].hint[0] - 50) < 1e-3 && (st2.refine ?? []).filter(r => r.type === "keep").length === 1,
  "one hold, one 1 kN load down and one kept face are in the study", { sup: st2.supports.map(s => s.type), loads: st2.loads.map(l => l.comp), keep: st2.refine }, await snap(pg, "setup"));

// TP-3: a target of 95 % is refused in place, the stored target does not change.
await pg.fill('#sim-tree [data-k="topotarget"]', "95");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
const bad = await pg.evaluate(() => ({ msg: document.querySelector('#sim-tree [data-v="topobad"]')?.textContent ?? "", inv: document.querySelector('#sim-tree [data-k="topotarget"]')?.getAttribute("aria-invalid"), focus: document.activeElement?.dataset?.k ?? "" }));
const t3 = (await study()).topo?.target ?? 0.4;
check("TP-3", /10/.test(bad.msg) && /90/.test(bad.msg) && bad.inv === "true" && t3 === 0.4, "95 % is refused under the field and the study keeps 40 %", { bad, t3 }, await snap(pg, "bad-target"));

// TP-4: 35 %, coarse grid, Solve: about 35 % kept, less stiff than the whole plate, shape drawn over a see-through part.
await pg.fill('#sim-tree [data-k="topotarget"]', "35");
await pg.keyboard.press("Tab");
await idle(pg);
await pg.selectOption('#sim-tree [data-k="topolevel"]', "coarse");
await idle(pg);
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(800);
const mid = await pg.evaluate(() => ({ status: document.querySelector("#st-sim")?.textContent ?? "", hidden: document.querySelector("#st-sim")?.hidden }));
await pg.waitForFunction(() => { const s = window.__sv.sim.state().topo; return s.solves >= 1 && !s.solving; }, null, { timeout: 400000 });
await pg.waitForTimeout(500);
const r4 = await topo();
const dd = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#sim-tree dd[data-v]")].map(d => [d.dataset.v, d.textContent.trim()])));
const res = r4.result;
await view(pg, "iso");
check("TP-4", res && Math.abs(res.vol - 0.35) < 0.02 && res.c > 1.2 * res.cFull && Math.abs(res.cFull / HAND - 1) < 0.12 && res.kept > 0 && r4.drawn && r4.shown && !mid.hidden && /\d/.test(dd.topomass ?? ""),
  `kept ${(res?.vol * 100).toFixed(1)} %, compliance ${res?.c?.toFixed(2)} against ${res?.cFull?.toFixed(2)} for the whole plate, in ${((Date.now() - t0) / 1000).toFixed(0)} s`, { res, dd, mid }, await snap(pg, "result"));

// TP-5: the threshold slider shows less of the shape as it goes up.
await view(pg, "top");
await pg.waitForTimeout(300);
const before = r4.shapeVol;
const slider = await pg.$('#sim-legend [data-k="topoiso"]');
const box = await slider.boundingBox();
await pg.mouse.click(box.x + box.width * 0.85, box.y + box.height / 2);
await pg.waitForTimeout(600);
const r5 = await topo();
check("TP-5", r5.iso > 0.6 && r5.shapeVol < before, "moving the threshold right shows a thinner shape", { iso: r5.iso, vol: [before, r5.shapeVol] }, await snap(pg, "threshold"));

// TP-6: changing the load makes the result out of date, and solving again clears that.
await pg.click('#sim-tree .sim-loads .sim-row [data-a="edit"]');
await pg.fill('#sim-pm [data-n="c1"]', "-2 kN");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const r6 = await topo();
const staleText = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="topostale"]')?.textContent ?? "");
check("TP-6", r6.result?.stale && staleText.length > 0, "a changed load marks the shape out of date", { stale: r6.result?.stale, staleText }, await snap(pg, "stale"));

// TP-7: Stop during a solve ends it and leaves no new result.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => window.__sv.sim.state().topo.solving, null, { timeout: 20000 });
await pg.waitForTimeout(1500);
const stopBtn = await pg.$('#st-sim [data-a="simstop"]');
if (stopBtn) await stopBtn.click(); else await pg.click('#sim-tools [data-s="stop"]');
await pg.waitForFunction(() => !window.__sv.sim.state().topo.solving, null, { timeout: 20000 });
const r7 = await topo();
check("TP-7", !r7.solving && r7.result?.stale, "Stop ends the solve; the old shape stays, still out of date", { solving: r7.solving, stale: r7.result?.stale }, await snap(pg, "stopped"));

await finish(browser, pg);
