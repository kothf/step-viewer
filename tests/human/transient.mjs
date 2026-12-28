// Transient thermal studies by hand: the test list /mnt/project-files/tests/transient-thermal-tests.md (ids S*, R*, V*).
// A steel block, 10 W in it, fan-cooled on its top face: set up, refused inputs, stop, results over time, CSV against
// the chart, cool-down from a hot start, power profiles, undo, stale results, report and results kept in the file.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, saveModel, openFiles } from "./lib.mjs";
import { readFileSync } from "node:fs";
const { browser, pg } = await open("transient");
const dir = (process.env.HT_OUT || "/mnt/project-files/gap-tests") + "/models";
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 }); await pg.waitForTimeout(500); };
const solve = async () => { await pg.click('#sim-tools [data-s="solve"]'); await solved(); };
const top = async () => clickAt(pg, await screenOf(pg, [-30, 0, 20]));
const side = async () => clickAt(pg, await screenOf(pg, [20, -10, 10]));
// a person drags the slider and lets go: input while dragging, change on release
const seek = async k => { await pg.$eval('#sim-legend input[data-k="time"]', (e, k) => { e.value = String(k); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); }, k); await pg.waitForTimeout(100); };
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const typeIn = async (sel, v) => { await pg.fill(sel, v); await pg.press(sel, "Tab"); await idle(pg); };
const tr = () => pg.evaluate(() => window.__sv.model.store.doc.studies?.[0]?.settings.transient ?? null);
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast, .mc-toast, #toasts *")].map(e => e.textContent.trim()).filter(Boolean));

// S1: thermal mode, Over time.
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(200);
const s1dis = await pg.$eval('#sim-tools [data-s="transient"]', e => e.disabled);
if (s1dis) { await pg.click('#sim-tools [data-s="newthermal"]'); await idle(pg); }
await pg.click('#sim-tools [data-s="transient"]');
await idle(pg);
const s1 = await pg.evaluate(() => ({ end: !!document.querySelector('#sim-tree [data-k="tend"]'), out: !!document.querySelector('#sim-tree [data-k="tout"]'), t0: !!document.querySelector('#sim-tree [data-k="tstart"]'), kind: document.querySelector('#sim-tree [data-v="kind"]')?.textContent ?? "" }));
check("S1", !s1dis && s1.end && s1.out && s1.t0 && /Transient/.test(s1.kind), "Over time works with no study yet and turns it transient: end time, results interval and start temperature, kind Transient thermal", { ...s1, s1dis }, await snap(pg, "s1-time"));

// S2: no material yet: one message says so, in the Material section, whose box opens the picker (the Time section does not repeat it).
const s2 = await pg.evaluate(() => { const probs = [...document.querySelectorAll("#sim-tree .sim-prob, #sim-tree [data-v=matneed]")].filter(e => /material/i.test(e.textContent ?? "")); return { probs: probs.map(e => e.textContent), rcp: !!document.querySelector('#sim-tree [data-v="rcp"]'), box: document.querySelector('#sim-tree .sim-mat [data-a="mat"]')?.textContent ?? "" }; });
check("S2", s2.probs.length === 1 && !s2.rcp && /No material/.test(s2.box), "with no material one message says what is missing, next to the box that picks one", s2, await snap(pg, "s2-nocp"));
await pg.click('#sim-tree .sim-mat [data-a="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForFunction(() => { const li = [...document.querySelectorAll("#mat-dlg .mat-list li")]; return li.length > 0 && li.every(x => /S235/.test(x.textContent ?? "")); }, null, { timeout: 10000 });
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);

// S8: Solve on change is greyed for a warm-up, with the reason.
const s8 = await pg.evaluate(() => { const e = document.querySelector('#sim-tree input[data-k="auto"]'); return { dis: !!e?.disabled, title: e?.closest("label")?.title ?? "" }; });
check("S8", s8.dis && /Solve/.test(s8.title), "Solve on change is greyed in a transient study and says a warm-up solves on Solve only", s8);

// heater and fan cooling
await pg.click('#sim-tools [data-s="heat"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.check('#sim-pm [data-k="body"]');
await pg.fill('#sim-pm [data-n="value"]', "10 W");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="conv"]');
await top();
await pg.waitForTimeout(250);
await pg.selectOption('#sim-pm [data-k="film"]', "40");
await pg.click("#sim-pm .pm-ok");
await idle(pg);

// S3: refused times; results interval past the end still gives start and end.
await typeIn('#sim-tree [data-k="tend"]', "0");
const s3a = { tr: await tr(), field: await pg.inputValue('#sim-tree [data-k="tend"]') };
await typeIn('#sim-tree [data-k="tend"]', "-5");
const s3b = { tr: await tr(), field: await pg.inputValue('#sim-tree [data-k="tend"]') };
await typeIn('#sim-tree [data-k="tend"]', "1800");
await typeIn('#sim-tree [data-k="tout"]', "5000");
await solve();
const s3c = await sim();
check("S3", s3a.tr.end === 3600 && s3a.field === "3600" && s3b.tr.end === 3600 && s3b.field === "3600" && !s3c.error && s3c.transient?.times.length === 2 && s3c.transient.times[1] === 1800,
  "end time 0 or below is refused and the field goes back; results every 5000 s of an 1800 s run gives the start and the end", { s3a, s3b, error: s3c.error, times: s3c.transient?.times }, await snap(pg, "s3-two-frames"));
await typeIn('#sim-tree [data-k="tout"]', "60");

// R1: progress while stepping, Stop keeps nothing half made.
await pg.evaluate(() => {
  const el = document.querySelector("#st-sim"), seen = (window.__r1 = []);
  const note = () => { if (el.hidden) return; const t = el.querySelector(".st-sim-t")?.textContent ?? "", v = Number(el.querySelector(".st-sim-bar")?.getAttribute("aria-valuenow")); if (t) seen.push({ t, v }); };
  new MutationObserver(note).observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
});
await pg.click('#sim-tools [data-s="solve"]');
let r1p = null;
try { await pg.waitForFunction(() => { const e = document.querySelector("#st-sim"); return e && !e.hidden && /time/i.test(e.textContent); }, null, { timeout: 30000, polling: 20 }); r1p = await text("#st-sim"); } catch { r1p = null; }
const r1shot = await snap(pg, "r1-progress");
const r1seen = await pg.evaluate(() => window.__r1);
if (!r1p) r1p = r1seen.map(x => x.t).find(x => /time/i.test(x)) ?? null;
const r1back = r1seen.some((x, i) => i > 0 && Number.isFinite(x.v) && Number.isFinite(r1seen[i - 1].v) && x.v < r1seen[i - 1].v - 0.5);
const r1lower = r1seen.some(x => /^[a-z]/.test(x.t));
// a warm-up runs at most 2 steady passes first: every "Pass n of m" names the same m, at most 2
const r1ms = new Set(r1seen.map(x => x.t.match(/Pass \d+ of (\d+)/)?.[1]).filter(Boolean).map(Number));
const r1count = [...r1ms].every(m => m <= 2) && r1ms.size <= 1;
if (await pg.isVisible('#st-sim button[data-a="simstop"]')) await pg.click('#st-sim button[data-a="simstop"]');
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 60000 });
await pg.waitForTimeout(400);
const r1 = await sim();
check("R1", !!r1p && /Stepping in time/.test(r1p) && !r1back && !r1lower && r1count && (r1.error ? !r1.done : true), "the status line says Stepping in time with a bar that never goes back, the steady passes before it are counted once (at most 2); Stop ends it", { progress: r1p, passCounts: [...r1ms], back: r1back, lower: r1lower, texts: [...new Set(r1seen.map(x => x.t))], error: r1.error, done: r1.done, frames: r1.transient?.times.length }, r1shot);
await solve();
const base = await sim(), T = base.transient;
const steps = await text('#sim-tree [data-v="tsteps"]');
check("R2", !base.error && T && T.times.length === 31 && T.steps > 0 && /\d/.test(steps), "the run reports its time steps; 31 output times for 30 min every 60 s", { error: base.error, n: T?.times.length, steps: T?.steps, shown: steps });

console.log("R2 run", JSON.stringify({ cap: T?.capacity, max: T?.max.slice(0, 12), steps: T?.steps }));
// V1/V3: slider; one colour scale.
await seek(0);
await pg.waitForTimeout(300);
const r0 = (await sim()).plot.range;
await seek(10);
await pg.waitForTimeout(300);
const v1 = await sim(), tt = await text('#sim-legend [data-v="ttime"]'), leg = await text("#sim-legend");
check("V1", v1.transient.time === 600 && /10 min/.test(tt) && Math.abs(v1.transient.shown - T.max[10]) < 1e-6, "the slider shows 10 min and its hottest temperature", { tt, shown: v1.transient.shown, max10: T.max[10] }, await snap(pg, "v1-slider"));
check("V3", JSON.stringify(r0) === JSON.stringify(v1.plot.range) && /°C/.test(leg), "the colour scale stays the same over the run", { r0, r10: v1.plot.range });

// V4: heat put in, taken away, stored at the shown time.
const v4 = await pg.evaluate(() => ["heatin", "heatout", "stored"].map(k => parseFloat(document.querySelector(`#sim-tree [data-v="${k}"]`)?.textContent ?? "NaN")));
check("V4", Math.abs(v4[0] - 10) < 1e-6 && v4[1] > 0 && v4[1] < 10 && Math.abs(v4[2] - (v4[0] - v4[1])) < 0.01 * 10, "heat put in, taken away and stored at 10 min: stored = in − out", { v4, put: T.put[10], out: T.out[10] });

// V5/V6: chart with the shown time; a probe placed after solving.
const ch0 = await pg.evaluate(() => { const s = document.querySelector("#sim-tree svg.sim-tchart"); return { lines: s?.querySelectorAll("polyline").length ?? 0, now: s?.querySelector("line.now")?.getAttribute("x1") ?? null }; });
await seek(20);
await pg.waitForTimeout(300);
const ch1 = await pg.evaluate(() => document.querySelector("#sim-tree svg.sim-tchart line.now")?.getAttribute("x1") ?? null);
check("V5", ch0.lines >= 1 && ch0.now && ch1 && Number(ch1) > Number(ch0.now), "the chart draws the hottest point over time and moves its time line with the slider", { ch0, ch1 }, await snap(pg, "v5-chart"));
await pg.click('#sim-legend [data-a="probe"]');
await side();
await pg.waitForTimeout(400);
await pg.click('#sim-legend [data-a="probe"]');
const v6 = await sim();
const lines6 = await pg.evaluate(() => document.querySelector("#sim-tree svg.sim-tchart")?.querySelectorAll("polyline").length ?? 0);
check("V6", v6.transient.probes.length === 1 && v6.transient.probes[0].length === 31 && lines6 >= 2, "a probe placed after solving gets a value at every output time and a line on the chart", { probe: v6.transient.probes[0]?.length, lines6 });

// V7: time to reach, and a temperature never reached.
await typeIn('#sim-tree [data-k="reach"]', "60");
const reach60 = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-v="treach"]')].map(e => e.textContent));
await typeIn('#sim-tree [data-k="reach"]', "500");
const reach500 = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-v="treach"]')].map(e => e.textContent));
check("V7", reach60.length >= 2 && reach60.every(s => /\d/.test(s)) && reach500.length >= 1 && reach500.every(s => /not|never/i.test(s)), "Time to reach 60 °C gives a time for the hottest point and the probe; 500 °C says it is not reached", { reach60, reach500 }, await snap(pg, "v7-reach"));
await typeIn('#sim-tree [data-k="reach"]', "60");

// V8: steady value.
const v8 = await text('#sim-tree [data-v="tsteady"]');
check("V8", parseFloat(v8) > T.max[30] && Math.abs(parseFloat(v8) - T.steady) < 0.5, "the steady temperature at full power is shown beside the end value", { v8, steady: T.steady, end: T.max[30] });

// V9: CSV agrees with the chart, probe and slider.
const dl = pg.waitForEvent("download", { timeout: 30000 });
await pg.click('#sim-tree [data-a="tcsv"]');
if (await pg.isVisible("#name-dlg[open]")) await pg.keyboard.press("Enter");
const d9 = await dl, f9 = `${dir}/transient.csv`;
await d9.saveAs(f9);
const rows = readFileSync(f9, "utf8").trim().split("\n"), head = rows[0], body = rows.slice(1).map(r => r.split(",").map(Number));
const p9 = (await sim()).transient.probes[0];
const ok9 = body.length === 31 && body.every((r, i) => Math.abs(r[0] - T.times[i]) < 1e-6 && Math.abs(r[1] - T.max[i]) < 1e-3 * Math.abs(T.max[i]) && Math.abs(r[2] - p9[i]) < 1e-3 * Math.abs(p9[i]));
check("V9", ok9 && /Time, s/.test(head) && /Hottest/.test(head), "the CSV has a row per output time; hottest and probe columns equal the chart and the slider", { head, n: body.length, row10: body[10], max10: T.max[10] });

// V2: play, pause, speed.
await seek(0);
await pg.click('#sim-legend [data-a="tplay"]');
await pg.waitForTimeout(600);
const playing = (await sim()).transient.playing;
await pg.click('#sim-legend [data-a="tplay"]');
await pg.waitForTimeout(200);
const held = (await sim()).transient.frame;
await pg.waitForTimeout(700);
const held2 = (await sim()).transient.frame;
const spd = await pg.$('#sim-legend select[data-k="speed"]');
if (spd) await spd.selectOption({ index: 0 });
const speed = (await sim()).transient.speed;
check("V2", playing && held === held2 && held > 0 && !!spd, "Play runs the warm-up, Pause holds the frame, speed can be changed", { playing, held, held2, speed });

// V11: Rise and Heat flux follow the slider.
const kinds = await pg.$$eval('#sim-legend select[data-k="kind"] option', o => o.map(x => x.value));
let v11 = { kinds };
if (kinds.includes("rise")) {
  await pg.selectOption('#sim-legend select[data-k="kind"]', "rise");
  await seek(30); await pg.waitForTimeout(300);
  const a = (await sim()).plot.range;
  await seek(5); await pg.waitForTimeout(300);
  const fr = (await sim()).transient.frame;
  v11 = { ...v11, a, fr };
  await pg.selectOption('#sim-legend select[data-k="kind"]', "flux");
  await seek(30); await pg.waitForTimeout(300);
  v11.flux = (await sim()).plot;
  await pg.selectOption('#sim-legend select[data-k="kind"]', "temp");
}
check("V11", kinds.includes("rise") && kinds.includes("flux") && v11.fr === 5 && v11.flux?.kind === "flux" && v11.flux?.shown, "Rise and Heat flux plots follow the time slider", v11, await snap(pg, "v11-flux"));

// V12: report with the time settings and the chart.
await pg.click('#sim-tools [data-s="report"]');
await pg.waitForTimeout(300);
if (await pg.isVisible('dialog.choose-dlg [data-choose="html"]')) {
  const dlr = pg.waitForEvent("download", { timeout: 60000 }).catch(() => null);
  await pg.click('dialog.choose-dlg [data-choose="html"]');
  const d = await dlr; if (d) await d.saveAs(`${dir}/transient-report.html`);
}
await pg.waitForTimeout(1500);
const rep = (await sim()).report;
const repText = rep?.texts ?? "";
check("V12", !!rep && /End time/.test(repText) && /Results every/.test(repText) && /Start temperature/.test(repText) && rep.series >= 1, "the report holds the time settings and the temperature-over-time chart", { kind: rep?.kind, blocks: rep?.blocks, series: rep?.series });

// R3: changing the end time greys the results.
await typeIn('#sim-tree [data-k="tend"]', "1200");
const r3 = await sim();
check("R3", r3.stale, "after the end time is changed the results are marked out of date", { stale: r3.stale }, await snap(pg, "r3-stale"));
await typeIn('#sim-tree [data-k="tend"]', "1800");

// S4: a hot start cools down.
await typeIn('#sim-tree [data-k="tstart"]', "300");
await solve();
const s4 = (await sim()).transient;
check("S4", s4 && Math.abs(s4.max[0] - 300) < 1 && s4.max[30] < 300 && s4.max[30] > 150, "a start temperature of 300 °C: the block starts at 300 °C and cools towards the 150 °C steady value", { first: s4?.max[0], end: s4?.max[30] }, await snap(pg, "s4-cooldown"));
await typeIn('#sim-tree [data-k="tstart"]', "");

// S5/S6: profiles; a bad table and a bad expression are refused with a message.
await pg.click('#sim-tree .sim-heat button.sim-name[data-a="edit"]');
await pg.waitForSelector("#sim-pm .pm-ok");
const opts = await pg.$$eval('#sim-pm select[data-k="profile"] option', o => o.map(x => x.value));
await pg.selectOption('#sim-pm [data-k="profile"]', "table");
await pg.waitForTimeout(200);
await pg.fill('#sim-pm [data-k="ptable"]', "0 0\n60 1\n30 0.5");
await pg.press('#sim-pm [data-k="ptable"]', "Tab");
await pg.waitForTimeout(300);
const badT = await pg.evaluate(() => ({ inv: document.querySelector('#sim-pm [data-k="ptable"]')?.getAttribute("aria-invalid"), msg: [...document.querySelectorAll("#sim-pm .sim-bad, #sim-pm [role=alert]")].filter(e => !e.hidden).map(e => e.textContent) }));
const toastT = await toasts();
await pg.selectOption('#sim-pm [data-k="profile"]', "expr");
await pg.waitForTimeout(200);
await pg.fill('#sim-pm [data-k="pexpr"]', "sin(");
await pg.press('#sim-pm [data-k="pexpr"]', "Tab");
await pg.waitForTimeout(300);
const badE = await pg.evaluate(() => ({ inv: document.querySelector('#sim-pm [data-k="pexpr"]')?.getAttribute("aria-invalid") }));
const toastE = await toasts();
await pg.selectOption('#sim-pm [data-k="profile"]', "table");
await pg.waitForTimeout(200);
await pg.fill('#sim-pm [data-k="ptable"]', "0 0\n600 1");
await pg.press('#sim-pm [data-k="ptable"]', "Tab");
await pg.waitForTimeout(200);
const shot56 = await snap(pg, "s5-table");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const meta = await text("#sim-tree .sim-heat .sim-meta");
const prof = await pg.evaluate(() => window.__sv.model.store.doc.studies[0].loads[0].profile);
check("S5", ["", "step", "duty", "table", "expr"].every(v => opts.includes(v)) && prof?.kind === "table" && prof.pts.length === 2 && /table/.test(meta), "a heat load offers constant, step, duty cycle, table and expression; the tree row says table", { opts, prof, meta }, shot56);
check("S6", badT.inv === "true" && badT.msg.length > 0 && badE.inv === "true" && toastE.length > 0, "a table whose times go back and an expression that cannot be read are refused with a message", { badT, toastT, badE, toastE });
await solve();
const s5r = (await sim()).transient;
check("R2b", s5r && s5r.max[1] - 25 < (s5r.max[30] - 25) * 0.1, "with the heater ramped up over 10 min the block hardly warms in the first minute", { m1: s5r?.max[1], end: s5r?.max[30] });

// S7: off and back with Undo.
await pg.uncheck('#sim-tree input[data-k="transient"]');
await idle(pg);
const off = { tr: await tr(), kind: await text('#sim-tree [data-v="kind"]') };
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+z");
await idle(pg);
const back = { tr: await tr(), kind: await text('#sim-tree [data-v="kind"]') };
check("S7", off.tr === null && /^Thermal/.test(off.kind) && back.tr?.end === 1800 && /Transient/.test(back.kind), "unticking Over time makes the study steady, Ctrl+Z brings the time settings back", { off, back });

// V10: GIF.
await solve();
await pg.click('#sim-legend [data-a="gif"]');
await pg.waitForFunction(() => window.__sv.sim.state().gifs > 0, null, { timeout: 120000 });
const g = await sim();
check("V10", g.gif && g.gif.frames === 31, "the GIF has a frame per output time", { gif: g.gif });

// R4: saved with the part and read back on open.
const file = await saveModel(pg, dir, "transient-block");
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await openFiles(pg, [file]);
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(800);
const r4 = await sim();
check("R4", r4.transient && r4.transient.times.length === 31 && !r4.stale && (r4.fromFile || r4.cached), "the results over time are saved with the part and come back when it is opened", { has: !!r4.transient, fromFile: r4.fromFile, cached: r4.cached, stale: r4.stale }, await snap(pg, "r4-reopened"));

// V13: Russian.
await pg.click("#lang-btn");
const ru = await pg.evaluate(() => [...document.querySelectorAll("#tab-sim *, #sim-tools *, #sim-legend *")].filter(e => !e.children.length && !e.closest("[translate=no]")).map(e => e.textContent.trim()).filter(x => /[A-Za-z]{4}/.test(x)));
const ruShot = await snap(pg, "v13-ru");
await pg.click("#lang-btn");
check("V13", ru.length === 0, "the transient study, its results and the legend are all in Russian", { ru }, ruShot);

await finish(browser, pg);
