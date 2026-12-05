// Flow analysis, the wind tunnel stepped in time (docs/FRS-flow.md FL4, FR-FSOL-030, FR-FRES-020): a block made by
// hand, a wind tunnel study, the Time section (switch, flow time, refused values, a sweep at the same time), one solve
// in time, the swing of the forces and their chart, the CSV, the time slider under the plots, Play and a GIF.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunneltime");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const txt = v => pg.evaluate(v => document.querySelector(`#sim-tree [data-v="${v}"]`)?.textContent ?? null, v);
const field = k => pg.evaluate(k => {
  const e = document.querySelector(`#sim-tree [data-k="${k}"]`);
  if (!e) return null;
  const by = e.getAttribute("aria-describedby");
  return { value: e.value, checked: e.checked, bad: e.getAttribute("aria-invalid") === "true", msg: by ? document.getElementById(by)?.textContent ?? "" : "" };
}, k);
const type = async (k, v) => { const e = pg.locator(`#sim-tree [data-k="${k}"]`); await e.scrollIntoViewIfNeeded(); await e.fill(v); await e.press("Tab"); await idle(pg); await pg.waitForTimeout(250); };
const pick = async (k, v) => { await pg.selectOption(`#sim-tree [data-k="${k}"]`, v); await idle(pg); await pg.waitForTimeout(250); };
const solveBtn = () => pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="solve"]'); return { dis: b.disabled, why: b.dataset.why ?? "" }; });

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
await pick("flevel", process.env.LEVEL || "1");

// TT-1: a Time section with one switch, off.
await pg.locator("#sim-tree .sim-ftime").scrollIntoViewIfNeeded();
const s1 = await pg.evaluate(() => { const s = document.querySelector("#sim-tree .sim-ftime"); return s ? { box: s.querySelector('[data-k="ttime"]')?.checked, inputs: s.querySelectorAll('input[type="text"]').length, text: s.innerText } : null; });
check("TT-1", s1 && s1.box === false && s1.inputs === 0, "The Study tab has a Time section with Step the flow in time, off", s1, await snap(pg, "time-off"));

// TT-2: switched on, the flow time is filled in (60 model lengths of wind) and the note gives the steps.
await pg.locator('#sim-tree [data-k="ttime"]').check();
await idle(pg); await pg.waitForTimeout(300);
const f2 = await flow(), end2 = await field("tend"), note2 = await txt("tsteps0");
check("TT-2", Math.abs(f2.tunnel.time?.end - 0.6) < 1e-9 && /600 ms|0\.6/.test(end2?.value ?? "") && /steps/.test(note2 ?? "") && /60/.test(note2 ?? ""),
  "Switching it on fills 0.6 s (the wind passes the 100 mm block 60 times at 10 m/s) and says how many steps that is", { time: f2.tunnel.time, end2, note2 }, await snap(pg, "time-on"));

// TT-3: words and a negative time stay in the field with what to type; 200 ms is taken as typed.
await type("tend", "soon");
const b3 = await field("tend");
await type("tend", "-1");
const b3b = await field("tend");
await type("tend", "200 ms");
const f3 = await flow(), ok3 = await field("tend");
check("TT-3", b3.bad && b3.value === "soon" && /2 s/.test(b3.msg) && b3b.bad && !ok3.bad && ok3.value === "200 ms" && Math.abs(f3.tunnel.time.end - 0.2) < 1e-9,
  "\"soon\" and -1 are refused in place with an example; 200 ms is kept as typed and stored as 0.2 s", { b3, b3b, ok3, time: f3.tunnel.time }, await snap(pg, "time-bad"));

// TT-4: a sweep and a run in time do not go together: said in the section and on Solve.
await pick("swhat", "speed");
const p4 = await txt("ttsweep"), sv4 = await solveBtn();
await pick("swhat", "");
const sv4b = await solveBtn();
check("TT-4", /sweep/.test(p4 ?? "") && sv4.dis && /sweep/.test(sv4.why) && !sv4b.dis, "With a sweep on, the Time section and the Solve button say the two do not go together; without it Solve is on again", { p4, sv4, sv4b });

// TT-5: Solve steps the flow: the status line counts time and steps; the results say how it swings and draw a chart.
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
let timeSeen = "";
for (let i = 0; i < 20000; i++) {
  const st = await pg.evaluate(() => ({ s: window.__sv.sim.state().flow.solving, t: document.querySelector("#st-sim")?.textContent ?? "" }));
  if (/step \d+ of \d+/.test(st.t)) timeSeen = st.t;
  if (!st.s && i > 5) break;
  await pg.waitForTimeout(100);
}
await pg.waitForTimeout(1500);
const f5 = await flow(), tr = f5.tunnel.result?.time;
const chart = await pg.evaluate(() => { const s = document.querySelector("#sim-tree svg.sim-timechart"); return s ? { lines: s.querySelectorAll("polyline").length, now: !!s.querySelector("line.now"), band: !!s.querySelector("rect.band"), label: s.getAttribute("aria-label") } : null; });
await pg.locator("#sim-tree svg.sim-timechart").scrollIntoViewIfNeeded().catch(() => {});
check("TT-5", !f5.error && !!tr && tr.times.length > 20 && !!timeSeen && /200 ms/.test(await txt("ttmean") ?? "") && !!(await txt("tst")) && !!(await txt("tcdrange")) && /\d/.test(await txt("tsteps") ?? "") && chart?.lines >= 2 && chart.now && chart.band,
  "One Solve steps the flow (the status line counts time and steps); the results say means over the second half, the Strouhal number or that the lift does not swing, the swings of Cd and Cl, the steps, and draw Cd and Cl over time", { secs: (Date.now() - t0) / 1000, error: f5.error, timeSeen, st: await txt("tst"), cd: await txt("tcdrange"), cl: await txt("tclrange"), steps: await txt("tsteps"), chart, n: tr?.times.length, frames: tr?.frames.length }, await snap(pg, "time-results"));

// TT-6: the forces over time as CSV.
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 10000 }).catch(() => null), pg.click('#sim-tree [data-a="ttcsv"]')]);
let csv = "";
if (dl) { const s = await dl.createReadStream(); for await (const c of s) csv += c; }
const lines = csv.trim().split("\n");
check("TT-6", !!dl && /forces-over-time\.csv$/.test(dl.suggestedFilename()) && lines[0] === "time_s,Cd,Cl,Cs" && lines.length === (tr?.times.length ?? 0) + 1, "Save the forces over time as CSV gives a line per reading", { name: dl?.suggestedFilename(), head: lines.slice(0, 3), n: lines.length });

// TT-7: the legend has a time slider; moving it to the start shows that picture and moves the chart's mark.
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice"); }, null, { timeout: 60000 }).catch(() => {});
const x0 = await pg.evaluate(() => document.querySelector("#sim-tree svg.sim-timechart line.now")?.getAttribute("x1"));
const out0 = await pg.evaluate(() => document.querySelector('#sim-legend [data-v="fframet"]')?.textContent);
await pg.locator('#sim-legend [data-k="fframe"]').fill("0");
await pg.waitForFunction(() => window.__sv.sim.state().flow.time.sliceF === 0, null, { timeout: 30000 }).catch(() => {});
const t7 = (await flow()).time, out7 = await pg.evaluate(() => document.querySelector('#sim-legend [data-v="fframet"]')?.textContent);
const x7 = await pg.evaluate(() => document.querySelector("#sim-tree svg.sim-timechart line.now")?.getAttribute("x1"));
check("TT-7", t7.shownFrame === 0 && t7.sliceF === 0 && out7 !== out0 && Number(x7) < Number(x0), "Dragging the time slider to the start shows the first picture, its time beside the slider, and the chart's mark moves back", { t7, out0, out7, x0, x7 }, await snap(pg, "time-first"));

// TT-8: Play steps through the pictures; Pause stops.
await pg.click('#sim-legend [data-a="fplay"]');
await pg.waitForTimeout(2500);
const t8 = (await flow()).time, pressed = await pg.evaluate(() => document.querySelector('#sim-legend [data-a="fplay"]')?.getAttribute("aria-pressed"));
await pg.click('#sim-legend [data-a="fplay"]');
await pg.waitForTimeout(300);
const t8b = (await flow()).time;
check("TT-8", pressed === "true" && t8.playing && t8.shownFrame !== 0 && !t8b.playing, "Play moves through the pictures (the button is pressed); pressing it again stops", { t8, pressed, t8b }, await snap(pg, "time-play"));

// TT-9: Save as GIF makes one animated picture of the run.
const [gif] = await Promise.all([pg.waitForEvent("download", { timeout: 240000 }).catch(() => null), pg.click('#sim-legend [data-a="fgif"]')]);
let bytes = 0;
if (gif) { const s = await gif.createReadStream(); for await (const c of s) bytes += c.length; }
check("TT-9", !!gif && /flow\.gif$/.test(gif.suggestedFilename()) && bytes > 5000, "Save as GIF gives an animated GIF of the run", { name: gif?.suggestedFilename(), bytes, time: (await flow()).time }, await snap(pg, "time-gif"));

// TT-10: switching it off makes the results out of date; the Time section in Russian.
await pg.locator('#sim-tree [data-k="ttime"]').uncheck();
await idle(pg); await pg.waitForTimeout(300);
const stale = await txt("flowstale");
await pg.locator('#sim-tree [data-k="ttime"]').check();
await idle(pg); await pg.waitForTimeout(300);
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => document.querySelector("#sim-tree .sim-ftime")?.innerText ?? "");
check("TT-10", !!stale && !/[A-Za-z]{4,}/.test(ru) && /[а-я]/i.test(ru), "Off again makes the results out of date; in Russian the Time section has no English left", { stale, ru }, await snap(pg, "time-ru"));

await finish(browser, pg);
