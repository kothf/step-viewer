// Heat in the flow (docs/FRS-flow.md FL3): a tube made by hand, water through it, the Heat section of the Study tab:
// the temperature the water comes in at, walls held warm, bad values refused at the field, the solve, the heat the
// walls give against what the flow carries out, the Temperature plot.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowheat");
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
await pg.fill('#sim-tree [data-k="fwallv"]', "warm");
await pg.press('#sim-tree [data-k="fwallv"]', "Tab");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(() => { const i = document.querySelector('#sim-tree [data-k="fwallv"]'); const m = document.querySelector('#sim-tree [data-v="fbad"][data-for="fwallv"]'); return { value: i?.value, invalid: i?.getAttribute("aria-invalid"), msg: m?.textContent ?? "" }; });
const img2 = await snap(pg, "heat-bad");
await pg.fill('#sim-tree [data-k="fwallv"]', "60");
await pg.press('#sim-tree [data-k="fwallv"]', "Tab");
await idle(pg);
const f2 = await flow(), good = await pg.evaluate(() => ({ invalid: document.querySelector('#sim-tree [data-k="fwallv"]')?.getAttribute("aria-invalid"), msg: document.querySelector('#sim-tree [data-v="fbad"][data-for="fwallv"]')?.textContent ?? "" }));
check("FH-2", !sNone.fields.includes("fwallv") && sNone.focus === "fwalls" && s2.fields.includes("fwallv") && bad.value === "warm" && bad.invalid === "true" && /°C/.test(bad.msg) && f2.heat.walls === "temp" && f2.heat.value === 60 && good.invalid !== "true" && !good.msg,
  "Walls that pass no heat have no value field; held at a temperature: 'warm' is refused at the field with what to type; 60 is taken", { fields: s2.fields, bad, heat: f2.heat, good }, img2);

// FH-3: a temperature with a unit is converted; undo puts the old one back.
await pg.fill('#sim-tree [data-k="fheatin"]', "86 F");
await pg.press('#sim-tree [data-k="fheatin"]', "Tab");
await idle(pg);
const f3 = await flow();
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+z");
await idle(pg);
const f3b = await flow();
check("FH-3", Math.abs(f3.heat.inlet - 30) < 1e-6 && f3b.heat.inlet === 20, "86 F comes in as 30 °C; undo: 20 °C again", { typed: f3.heat.inlet, undone: f3b.heat.inlet });

// FH-4: the solve gives the heat the walls pass to the water and the fluid's temperatures; both ends of the balance agree.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const f4 = await flow(), h4 = f4.result?.heat;
const t4 = await pg.evaluate(() => ({ w: document.querySelector('#sim-tree [data-v="fheatw"]')?.textContent, range: document.querySelector('#sim-tree [data-v="ftrange"]')?.textContent, wt: document.querySelector('#sim-tree [data-v="fheatw"]')?.title ?? document.querySelector('#sim-tree [data-v="fheatw"]')?.parentElement?.title ?? "" }));
// developed laminar pipe at a wall temperature would give Nu 3.66; a short entry length gives more. Bounds: carried heat below what 40 K would give, above 0.
const full = 998 * 4182 * (2e-3 / 60) * 40;
check("FH-4", !!h4 && h4.walls > 0.02 * full && h4.walls < full && Math.abs(h4.walls - h4.carried) < 0.05 * h4.walls && h4.tmin >= 20 - 0.01 && h4.tmax <= 60 + 0.01 && h4.tmean > 20 && /W/.test(t4.w ?? "") && /°C/.test(t4.range ?? ""),
  "Solved: the walls give the water heat (a share of what warming it all to 60 °C would take), the flow carries the same out within 5 %, temperatures stay between 20 and 60 °C", { heat: h4, full, t4, iterations: f4.result?.iterations, converged: f4.result?.converged, error: f4.error }, await snap(pg, "heat-results"));

// FH-5: the plot shows Temperature in °C between the inlet's and the walls'; Speed is still there.
const p5 = await pg.evaluate(() => { const l = document.getElementById("sim-legend"); const k = l?.querySelector('[data-k="fkind"]'); return { kind: k?.value, opts: [...(k?.options ?? [])].map(o => o.value), min: l?.querySelector('[data-v="min"]')?.textContent, max: l?.querySelector('[data-v="max"]')?.textContent, text: l?.textContent ?? "" }; });
await pg.waitForFunction(() => window.__sv.sim.state().flow.plot.shown.includes("slice"), null, { timeout: 60000 });
const img5 = await snap(pg, "heat-plot");
await pg.selectOption('#sim-legend [data-k="fkind"]', "speed");
await pg.waitForTimeout(800);
const p5b = await pg.evaluate(() => ({ kind: document.querySelector('#sim-legend [data-k="fkind"]')?.value, text: document.getElementById("sim-legend")?.textContent ?? "" }));
check("FH-5", p5.kind === "t" && p5.opts.includes("t") && /°C/.test(p5.text) && Number(p5.min) >= 19.9 && Number(p5.max) <= 60.1 && Number(p5.max) > Number(p5.min) && p5b.kind === "speed" && /m\/s/.test(p5b.text),
  "The cut plane is coloured by temperature in °C, 20 to 60; Speed can be picked again", { p5, p5b }, img5);

// FH-6: turning Heat off makes the results out of date and takes Temperature off the list after the next solve's absence.
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.uncheck('#sim-tree [data-k="fheat"]');
await idle(pg);
const f6 = await flow(), s6 = await sec(), note6 = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="flowstale"]')?.textContent ?? "");
check("FH-6", !f6.heat.on && s6.fields.length === 1 && f6.result?.stale && /Out of date/.test(note6), "Heat turned off: the section folds to its switch and the results say they are out of date", { heat: f6.heat, fields: s6.fields, note6 }, await snap(pg, "heat-off"));

await finish(browser, pg);
