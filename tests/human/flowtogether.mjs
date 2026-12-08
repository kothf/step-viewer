// Solve together (docs/FRS-flow.md FR-FCPL-002): a tube made by hand with water through it; a thermal study of the tube
// heated throughout and cooled by the film "From a flow study", and the flow's walls "From a thermal study". The thermal
// study's Solve runs the two in turn until the hottest point settles.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowtogether");
const R = 15, r = 10, L = 80;

await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
for (const q of [R, r]) {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [0, 0, 0]));
  await clickAt(pg, await screenOf(pg, [q, 0, 0]));
  await pg.keyboard.press("Escape");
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

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const region = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await flow()).region; };
const sec = () => pg.evaluate(() => { const s = document.querySelector("#sim-tree .sim-fheat"); return s ? { text: s.textContent, on: s.querySelector('[data-k="fheat"]')?.checked, fields: [...s.querySelectorAll("[data-k]")].map(e => e.dataset.k), focus: document.activeElement?.dataset?.k ?? "" } : null; });

// the study: 2 L/min of water in at the top, out to the atmosphere at the bottom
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
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const r0 = await region();
const sim = () => pg.evaluate(() => window.__sv.sim.state());
// the flow's heat on; walls stay insulated until a thermal study exists
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
const noOpt = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-k="fwalls"] option')].map(o => o.value));

// the thermal study: 20 W in the whole tube, convection on all open surfaces with the film from the flow study
await pg.click('#sim-tools [data-s="mode-thermal"]');
await idle(pg);
if ((await sim()).kind !== "thermal") { await pg.click('#sim-tools [data-s="newthermal"]'); await idle(pg); }
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="heat"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.check('#sim-pm [data-k="body"]');
await pg.fill('#sim-pm [data-n="value"]', "20 W");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="conv"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.check('#sim-pm [data-k="all"]');
await pg.waitForTimeout(250);
await pg.selectOption('#sim-pm [data-k="film"]', "flow");
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await idle(pg);

// FT-1: back in the flow study the walls offer From a thermal study, which picks the thermal study and says what Solve does
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fwalls"]').scrollIntoView({ block: "center" }));
await pg.selectOption('#sim-tree [data-k="fwalls"]', "thermal");
await idle(pg);
const p1 = await pg.evaluate(() => ({ opts: [...document.querySelectorAll('#sim-tree [data-k="fwalls"] option')].map(o => o.value), from: document.querySelector('#sim-tree [data-k="fwfrom"]')?.selectedOptions[0]?.textContent ?? "", help: document.querySelector('#sim-tree [data-v="fwfromhelp"]')?.textContent ?? "", same: !!document.querySelector('#sim-tree .sim-fheat')?.textContent.includes("The same on every wall"), value: !!document.querySelector('#sim-tree [data-k="fwallv"]'), focus: document.activeElement?.dataset?.k ?? "" }));
check("FT-1", !noOpt.includes("thermal") && p1.opts.includes("thermal") && /Thermal/.test(p1.from) && /runs both in turn/.test(p1.help) && !p1.same && !p1.value,
  "Walls offer From a thermal study only once one exists; picked, it names the thermal study, says its Solve runs both in turn, and asks no wall value", { noOpt, p1 }, await snap(pg, "walls-from-thermal"));

// FT-2: the flow's own Solve opens the thermal study it is paired with and runs both in turn from there
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.kind === "thermal" && s.together && !s.running && (s.together.settled || s.together.tops.length >= 8); }, null, { timeout: 1200000 });
await pg.waitForTimeout(400);
const s2 = await sim();
check("FT-2", s2.kind === "thermal" && s2.together?.settled && s2.together.tops.length >= 2 && !s2.error, "The flow's Solve opens the thermal study it is paired with and runs the two in turn until they settle", { kind: s2.kind, together: s2.together, error: s2.error }, await snap(pg, "flow-solves-together"));

// FT-3: the thermal study's Solve runs rounds of both until the hottest point settles; status names the round
await pg.click('#sim-tools [data-s="mode-thermal"]');
await idle(pg);
const leads = new Set();
await pg.click('#sim-tools [data-s="solve"]');
const t0 = Date.now();
while (Date.now() - t0 < 1200000) {
  const s = await pg.evaluate(() => ({ text: document.querySelector("#st-sim .st-sim-t")?.textContent ?? "", g: window.__sv.sim.state().together, running: window.__sv.sim.state().running, flowSolving: window.__sv.sim.state().flow?.solving }));
  const m = /Round \d+/.exec(s.text); if (m) leads.add(m[0]);
  if (s.g && (s.g.settled || s.g.tops.length >= 8) && !s.running) break;
  await pg.waitForTimeout(400);
}
await pg.waitForTimeout(800);
const s3 = await sim();
const g = s3.together;
check("FT-3", !s3.error && g && g.settled && g.tops.length >= 2 && g.tops.length <= 8 && leads.size >= 2 && /settled/.test(g.note) && Math.abs(s3.thermal.out.reduce((a, b) => a + b, 0) - 20) < 0.2 && s3.thermal.min > 20,
  "Solve runs the flow and the thermal study in rounds (the status says which), stops once the hottest point settles, all 20 W leave into the water and the results say how many rounds it took",
  { together: g, leads: [...leads], thermal: s3.thermal && { min: s3.thermal.min, max: s3.thermal.max, out: s3.thermal.out }, error: s3.error }, await snap(pg, "together-solved"));

// FT-3b: the heat through the film, counted by the faces and by the flow study, is shown in the results
await pg.evaluate(() => document.querySelector('#sim-tree [data-v="airheat"]')?.scrollIntoView({ block: "center" }));
const air = await pg.evaluate(() => ({ rows: window.__sv.sim.state().airHeat, text: document.querySelector('#sim-tree [data-v="airheat"]')?.textContent ?? "", warn: document.querySelector('#sim-tree [data-v="airheatoff"]')?.textContent ?? "" }));
check("FT-3b", air.rows.length === 1 && Math.abs(air.rows[0].given - 20) < 0.2 && air.rows[0].flow != null && /20/.test(air.text) && (air.rows[0].warn ? air.warn.length > 0 : air.warn === ""),
  "The results say how much heat the faces give the fluid and what the flow study counts; a gap past 5 % is a warning", air, await snap(pg, "together-air-heat"));

// FT-4: the flow study is fresh after it and its walls are near the tube's temperatures
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
const f4 = (await sim()).flow;
check("FT-4", f4.result && !f4.result.stale && f4.result.heat && Math.abs(f4.result.heat.walls - 20) < 4 && f4.result.heat.tmax > 20 && f4.result.heat.tmax <= s3.thermal.max + 0.5,
  "The flow study shows fresh results whose walls give the water about the 20 W the tube makes, at temperatures no hotter than the tube", { heat: f4.result?.heat, stale: f4.result?.stale }, await snap(pg, "flow-after"));

await finish(browser, pg);
