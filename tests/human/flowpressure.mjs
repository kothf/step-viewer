// Pressure from flow (docs/FRS-flow.md FR-FCPL-010): a tube made by hand, 2 L/min of water through it into a
// pressure opening at 1 bar, solved; then a structural study of the tube with the load "Pressure from flow" naming
// that flow study. Solved, the bore carries about 1 bar, so the wall's stress is about Lamé's for a 1 bar tube;
// a change to the flow makes the structural results out of date and its solve asks for the flow first.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, simCmd } from "./lib.mjs";
const { browser, pg } = await open("flowpressure");
const R = 15, r = 10, L = 80, P = 1e5;

await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
{ const o = await screenOf(pg, [0, 0, 0]); await pg.mouse.move(o[0], o[1]); for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -240); await pg.waitForTimeout(120); } await pg.waitForTimeout(600); }
for (const q of [R, r]) {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [0, 0, 0]));
  await clickAt(pg, await screenOf(pg, [q, 0, 0]));
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
}
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill(String(L)); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const sim = () => pg.evaluate(() => window.__sv.sim.state());
const flow = async () => (await sim()).flow;
const region = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await flow()).region; };

// the flow: 2 L/min in at the top, out at the bottom into 1 bar
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-k="oval"]', "2 L/min");
await pg.press('#sim-pm [data-k="oval"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(900);
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
await pg.mouse.move(botRim[0], botRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-k="oval"]', "1 bar");
await pg.press('#sim-pm [data-k="oval"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const r0 = await region();
const solveFlow = async () => {
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 900000 });
  await pg.waitForTimeout(500);
  return flow();
};
const f0 = await solveFlow();
const pOut = f0.result?.openings?.map(o => o.p) ?? [];
check("FP-0", r0?.closed && !!f0.result && !f0.result.stale && pOut.every(p => Math.abs(p - P) < 0.01 * P),
  "The flow into 1 bar is solved and both openings read about 1 bar", { pOut, error: f0.error }, await snap(pg, "flow-solved"));

// FP-1: a static study, steel, the bottom end held, the top end sliding; the Loads menu offers Pressure from flow,
// whose panel names the solved flow study and says the pressure follows its result.
await pg.click('#sim-tools [data-s="mode-structural"]');
await idle(pg);
if ((await sim()).kind !== "static") { await pg.click('#sim-tools [data-s="new"]'); await idle(pg); }
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
// the bottom end is hidden from the usual view: look from below for it, then back
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(900);
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
await pg.click('#sim-tools [data-s="sliding"]');
await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, L]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await simCmd(pg, "flowp");
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.waitForTimeout(300);
const p1 = await pg.evaluate(() => ({ study: document.querySelector('#sim-pm [data-k="pfrom"]')?.selectedOptions[0]?.textContent ?? "", state: document.querySelector('#sim-pm [data-v="pfromstate"]')?.textContent ?? "", warn: document.querySelector('#sim-pm [data-v="pfromstate"]')?.classList.contains("sim-warn"), faces: !!document.querySelector("#sim-pm .sim-faces") }));
const img1 = await snap(pg, "pressure-panel");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
// the holds are on the two end faces (a pick on the outer wall would stop the tube swelling)
const held = (await sim()).items.filter(i => i.type === "fixed" || i.type === "sliding").map(i => i.at[0]?.[2]);
const row1 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-loads .sim-row")].map(r => r.textContent).join(" | "));
check("FP-1", held.length === 2 && Math.abs(held[0]) < 0.01 && Math.abs(held[1] - L) < 0.01 && /Flow/.test(p1.study) && /Solved/.test(p1.state) && !p1.warn && !p1.faces && /from Flow/.test(row1),
  "Loads offers Pressure from flow; its panel names the solved flow study and asks for no faces; the row reads 'from <flow study>'", { p1, row1, held }, img1);

// FP-2: solved, the stress in the wall is about Lamé's for 1 bar inside (hoop 0.26 MPa at the bore, von Mises about 0.3).
const solve = async () => { await pg.click('#sim-tools [data-s="solve"]'); await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 900000 }); await pg.waitForTimeout(500); return sim(); };
const s2 = await solve();
const lame = P * (R * R + r * r) / (R * R - r * r) / 1e6;
check("FP-2", !s2.error && s2.maxVm > 0.8 * lame && s2.maxVm < 3 * lame && !s2.stale,
  "Solved: the tube's stress is of the size Lamé gives for 1 bar inside (hoop at the bore " + lame.toFixed(2) + " MPa)", { maxVm: s2.maxVm, maxU: s2.maxU, items: s2.items?.map(i => [i.type, i.at]), flowp: s2.flowp, applied: s2.balance, error: s2.error }, await snap(pg, "static-solved"));

// FP-3: 4 L/min instead: the structural results go out of date and Solve asks for the flow study first.
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
await pg.click('#sim-tree .sim-openings .sim-row [data-a="oedit"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-k="oval"]', "4 L/min");
await pg.press('#sim-pm [data-k="oval"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="mode-structural"]');
await idle(pg);
const s3 = await sim();
const s3b = await solve();
const msg3 = await pg.evaluate(() => document.querySelector("#sim-tree .sim-err, #sim-tree .sim-prob")?.textContent ?? "");
check("FP-3", s3.stale && /E-FL-PSTALE/.test(s3b.error ?? "") && /Solve flow study/i.test(msg3),
  "After the flow changes the structural results say they are out of date; Solve says to solve the flow study first", { stale: s3.stale, error: s3b.error, msg3 }, await snap(pg, "static-stale"));

await finish(browser, pg);
