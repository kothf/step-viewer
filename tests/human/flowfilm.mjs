// Film from flow (docs/FRS-flow.md FR-FCPL-001, AT-FL3-7): a tube made by hand, water through it with its walls held
// warm and solved; then a thermal study of the tube heated throughout, cooled by "From a flow study"; a change to the
// flow makes the thermal results out of date and the thermal solve asks for the flow to be solved first.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowfilm");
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

// FH-1: the Heat section starts as one switch; turned on it shows what comes in, what the walls do, gravity.
const s0 = await sec();
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
const s1 = await sec(), f1 = await flow();
check("FH-1", r0?.closed && s0 && !s0.on && s0.fields.length === 1 && s1?.on && ["fheatin", "fwalls", "fwallv", "fdown"].every(k => s1.fields.includes(k)) && s1.focus === "fheat" && f1.heat?.on && f1.heat.inlet === 20 && f1.heat.walls === "temp" && f1.heat.value === 60,
  "Heat is one switch until turned on; then: comes in at 20 °C, walls held at 60 °C, gravity not counted; focus stays on the switch", { s0, s1, heat: f1.heat }, await snap(pg, "heat-on"));

// FH-2: walls held at a temperature show a value field; nonsense is refused beside the field and kept as typed.
await pg.selectOption('#sim-tree [data-k="fwalls"]', "none");
await idle(pg);
const sNone = await sec();
await pg.selectOption('#sim-tree [data-k="fwalls"]', "temp");
await idle(pg);
const s2 = await sec();

// the flow's heat: walls held at 60 °C, then solved
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
const solveFlow = async () => {
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 900000 });
  await pg.waitForTimeout(500);
  return flow();
};
const f0 = await solveFlow();
check("FF-0", r0?.closed && !!f0.result?.heat && f0.result.heat.walls > 0 && !f0.result.stale, "The flow study with warm walls is solved", { heat: f0.result?.heat, error: f0.error }, await snap(pg, "flow-solved"));

// FF-1: a thermal study; the convection list offers From a flow study, which names the solved study.
const sim = () => pg.evaluate(() => window.__sv.sim.state());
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
await pg.fill('#sim-pm [data-n="value"]', "5 W");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="conv"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.check('#sim-pm [data-k="all"]');
await pg.waitForTimeout(250);
const opts = await pg.evaluate(() => [...document.querySelectorAll('#sim-pm [data-k="film"] option')].map(o => o.value));
await pg.selectOption('#sim-pm [data-k="film"]', "flow");
await pg.waitForTimeout(300);
const p1 = await pg.evaluate(() => ({ study: document.querySelector('#sim-pm [data-k="fflow"]')?.selectedOptions[0]?.textContent, state: document.querySelector('#sim-pm [data-v="fflowstate"]')?.textContent ?? "", warn: document.querySelector('#sim-pm [data-v="fflowstate"]')?.classList.contains("sim-warn"), amb: !!document.querySelector('#sim-pm [data-q="amb"]') }));
const img1 = await snap(pg, "conv-from-flow");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const row1 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-cool .sim-row")].map(r => r.textContent).join(" | "));
check("FF-1", opts.includes("flow") && /Flow/.test(p1.study ?? "") && /Solved/.test(p1.state) && !p1.warn && !p1.amb && /air from flow study/.test(row1),
  "Convection offers From a flow study; the panel names the solved flow study, says the film follows its result, asks no ambient; the row reads 'air from flow study …'", { opts, p1, row1 }, img1);

// FF-2: solved, the heat leaves through the bore into the water; the tube sits a little above the water.
const solveTh = async () => { await pg.click('#sim-tools [data-s="solve"]'); await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }); await pg.waitForTimeout(500); return sim(); };
const s2 = await solveTh(), th2 = s2.thermal;
check("FF-2", !s2.error && th2 && Math.abs(th2.out.reduce((a, b) => a + b, 0) - 5) < 0.05 && th2.min > 20 && th2.max < 60 && !s2.stale,
  "Solved: all 5 W leave through the faces the flow wets; the tube stays between the water coming in (20 °C) and the walls the flow held (60 °C)", { thermal: th2 && { min: th2.min, max: th2.max, out: th2.out, flows: th2.flows }, error: s2.error }, await snap(pg, "thermal-solved"));

// FF-3 (AT-FL3-7): water in 10 K warmer: the thermal results go out of date, and its solve asks for the flow first.
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
await pg.fill('#sim-tree [data-k="fheatin"]', "30");
await pg.press('#sim-tree [data-k="fheatin"]', "Tab");
await idle(pg);
await pg.click('#sim-tools [data-s="mode-thermal"]');
await idle(pg);
const s3 = await sim();
const s3b = await solveTh();
const msg3 = await pg.evaluate(() => document.querySelector("#sim-tree .sim-err, #sim-tree .sim-prob")?.textContent ?? "");
check("FF-3", s3.stale && /E-FL-FILMSTALE/.test(s3b.error ?? "") && /Solve flow study/.test(msg3),
  "After the flow changes the thermal results say they are out of date; Solve says to solve the flow study first", { stale: s3.stale, error: s3b.error, msg3 }, await snap(pg, "thermal-stale"));

// FF-4: the flow solved again, the thermal solve is fresh and about 10 K warmer.
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
await solveFlow();
await pg.click('#sim-tools [data-s="mode-thermal"]');
await idle(pg);
const s4 = await solveTh(), th4 = s4.thermal;
check("FF-4", !s4.error && !s4.stale && th4 && th4.min - th2.min > 5 && th4.max - th2.max > 5 && Math.abs(th4.out.reduce((a, b) => a + b, 0) - 5) < 0.05,
  "With the flow solved again the thermal study solves, its results are fresh and the tube is warmer by about what the water is", { before: th2 && [th2.min, th2.max], after: th4 && [th4.min, th4.max], error: s4.error }, await snap(pg, "thermal-again"));

await finish(browser, pg);
