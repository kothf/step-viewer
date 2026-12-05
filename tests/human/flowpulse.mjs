// A pulsing inlet in a flow study (docs/FRS-flow.md AT-FL4-3, FR-FSOL-020): a tube made by hand, water, an inlet whose
// flow swings as a sine, the Time section, a run in time, the table of the last whole swings, the chart, the CSV, play.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowpulse");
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
const panel = () => pg.evaluate(() => { const p = document.getElementById("sim-pm"); const g = k => p?.querySelector(`[data-k="${k}"]`); return { kind: g("okind")?.value, pulse: g("opulse")?.value ?? null, opts: [...(g("opulse")?.options ?? [])].map(o => o.textContent), amp: g("opamp")?.value ?? null, per: g("opper")?.value ?? null, expr: g("opexpr")?.value ?? null, bad: p?.querySelector('[data-v="pulsebad"]')?.textContent ?? "", note: p?.querySelector('[data-v="pulsenote"]')?.textContent ?? "", invalid: (g("opamp") ?? g("opexpr"))?.getAttribute("aria-invalid") ?? null }; });
const type = async (k, v) => { await pg.fill(`#sim-pm [data-k="${k}"]`, v); await pg.press(`#sim-pm [data-k="${k}"]`, "Tab"); await pg.waitForTimeout(250); };
const tree = () => pg.evaluate(() => { const q = s => document.querySelector(`#sim-tree [data-v="${s}"]`)?.textContent ?? ""; return { on: document.querySelector('#sim-tree [data-k="ftime"]')?.checked ?? null, end: document.querySelector('#sim-tree [data-k="fend"]')?.value ?? null, pulses: q("fpulses"), heat: q("ftheat"), why: document.querySelector('#sim-tools [data-s="solve"]')?.dataset.why ?? "" }; });

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);

// FP-1: an inlet at the top: the panel's Over time group starts at Stays the same and says a steady solve takes the value.
await pg.click('#sim-tools [data-s="inflow"]');
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await type("oval", "2 L/min");
const p1 = await panel();
check("FP-1", p1.pulse === "" && p1.opts.length === 3 && p1.note === "",
  "An inlet's panel has Over time: the value stays the same, swings as a sine or follows an expression (it starts at Stays the same, with no note)", p1, await snap(pg, "pulse-none"));

// FP-2: a sine: swing 50 % and period 0.4 s; a swing over 100 % is refused at its field and kept.
await pg.selectOption('#sim-pm [data-k="opulse"]', "sine");
await pg.waitForSelector('#sim-pm [data-k="opamp"]');
await type("opamp", "150");
const p2a = await panel();
const img2 = await snap(pg, "pulse-badswing");
await type("opamp", "50");
await type("opper", "0.4 s");
const p2b = await panel();
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const o2 = (await flow()).openings[0];
check("FP-2", p2a.amp === "150" && p2a.invalid === "true" && /per cent/.test(p2a.bad) && !p2b.bad && o2?.pulse?.kind === "sine" && Math.abs(o2.pulse.amp - 0.5) < 1e-9 && Math.abs(o2.pulse.period - 0.4) < 1e-9,
  "Sine wave asks for a swing and a period; 150 % is refused at the field and stays; 50 % and 0.4 s are taken", { p2a, p2b, pulse: o2?.pulse }, img2);

// the other end: an outlet at 0 Pa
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
await region();

// FP-3: the Time section: off, it names the pulsing inlet; on, it fills three periods; with Heat on, Solve says why not.
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="ftime"]')?.scrollIntoView({ block: "center" }));
const t3a = await tree();
await pg.check('#sim-tree [data-k="ftime"]');
await idle(pg);
const t3b = await tree();
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
const t3c = await tree();
const img3 = await snap(pg, "time-heat");
await pg.uncheck('#sim-tree [data-k="fheat"]');
await idle(pg);
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row")].map(li => li.textContent.replace(/\s+/g, " ").trim()));
check("FP-3", t3a.on === false && t3a.end === null && /Inlet/.test(t3b.pulses) && t3b.on && /1\.2/.test(t3b.end) && /no temperature/.test(t3c.heat + t3c.why) && rows.some(x => /changes in time/.test(x)),
  "The Time section starts off; Step the flow in time fills three periods (1.2 s) and names the inlet that changes; with Heat on, the section and Solve say a run in time has no temperature; the row says changes in time", { t3a, t3b, t3c, rows }, img3);

// FP-4: the run: the table of the last whole swings: mean 2 L/min, swinging from about 1 to 3 L/min at 0.4 s.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && ((f.result && !f.result.stale) || f.error); }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const f4 = await flow(), tm = f4.result?.time;
const cells = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-ftimetable tbody tr")].map(tr => ({ name: tr.querySelector("th")?.textContent, q: tr.querySelector('[data-v="ftq"]')?.textContent, swing: tr.querySelector('[data-v="ftswing"]')?.textContent, per: tr.querySelector('[data-v="ftper"]')?.textContent })));
const chart = await pg.evaluate(() => !!document.querySelector("#sim-tree svg.sim-timechart"));
const Q = 2e-3 / 60, q0 = tm ? tm.qMean[0] : NaN, sw = tm ? (tm.qMax[0] - tm.qMin[0]) / 2 : NaN;
check("FP-4", !!tm && Math.abs(q0 / Q - 1) < 0.02 && Math.abs(sw / (0.5 * Q) - 1) < 0.05 && Math.abs(tm.period[0] / 0.4 - 1) < 0.02 && cells.length === 2 && /2(\.0)? L\/min/.test(cells[0].q) && /400 ms/.test(cells[0].per) && /1 L\/min to 3 L\/min/.test(cells[1].swing) && chart,
  "Solved in time: the inlet's mean flow is 2 L/min, it swings half of it either way with a period of 0.4 s; the table and the chart show it", { q0: q0 * 6e4, sw: sw * 6e4, period: tm?.period, steps: tm?.steps, cells, chart, error: f4.error }, await snap(pg, "time-results"));

// FP-5: the CSV and the time slider: the file has a row per output time; the slider moves the shown picture.
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click('#sim-tree [data-a="fqcsv"]')]);
const csv = await (await import("node:fs/promises")).readFile(await dl.path(), "utf8");
const lines = csv.trim().split("\n");
await pg.waitForSelector('#sim-legend [data-k="fframe"]');
await pg.fill('#sim-legend [data-k="fframe"]', "3");
await pg.dispatchEvent('#sim-legend [data-k="fframe"]', "input");
await pg.waitForTimeout(800);
const f5 = await flow();
check("FP-5", /flow-over-time\.csv$/.test(dl.suggestedFilename()) && /^time_s,.*L\/min.*Pa/.test(lines[0]) && lines.length === (tm?.times.length ?? 0) + 1 && f5.time.frames > 10 && f5.time.shownFrame === 3,
  "Save the flows over time as CSV gives a row per output time with each opening's flow and pressure; the legend's slider shows an earlier picture", { name: dl.suggestedFilename(), head: lines[0], rows: lines.length - 1, frames: f5.time.frames, shown: f5.time.shownFrame }, await snap(pg, "time-slider"));

// FP-6: an expression instead of the sine: a bad one refused at its field; the run in time goes out of date.
await pg.evaluate(() => document.querySelector("#sim-tree .sim-openings .sim-row [data-a=oedit]").scrollIntoView({ block: "center" }));
await pg.click("#sim-tree .sim-openings .sim-row [data-a=oedit]");
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.selectOption('#sim-pm [data-k="opulse"]', "expr");
await pg.waitForSelector('#sim-pm [data-k="opexpr"]');
await type("opexpr", "1 + sin(");
const p6a = await panel();
await type("opexpr", "1 + 0.3*sin(2*pi*t/0.4)");
const p6b = await panel();
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const f6 = await flow();
check("FP-6", p6a.invalid === "true" && p6a.bad.length > 5 && !p6b.bad && f6.openings[0].pulse?.kind === "expr" && f6.result?.stale,
  "Expression of t: a broken one is refused at its field; 1 + 0.3*sin(2*pi*t/0.4) is taken and the results go out of date", { p6a, p6b, pulse: f6.openings[0].pulse, stale: f6.result?.stale }, await snap(pg, "pulse-expr"));

await finish(browser, pg);
