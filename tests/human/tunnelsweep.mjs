// Flow analysis, sweeps in the wind tunnel (docs/FRS-flow.md FR-FTUN-006, AT-FL2-7): a block made by hand, a wind
// tunnel study, the Sweep section (what to vary, from, to, step), the reasons a sweep cannot run, one solve that makes
// all the runs, the table and chart of the coefficients, the CSV.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunnelsweep");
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
  return { value: e.value, dis: e.disabled, bad: e.getAttribute("aria-invalid") === "true", msg: by ? document.getElementById(by)?.textContent ?? "" : "" };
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

// SW-1: the Sweep section is there, set to one run, with no from/to/step fields.
const s1 = await pg.evaluate(() => { const s = document.querySelector("#sim-tree .sim-sweep"); return s ? { what: s.querySelector('[data-k="swhat"]')?.value, opts: [...s.querySelectorAll('[data-k="swhat"] option')].map(o => o.textContent), fields: s.querySelectorAll("input").length } : null; });
await pg.locator("#sim-tree .sim-sweep").scrollIntoViewIfNeeded();
check("SW-1", s1 && s1.what === "" && s1.opts.length === 4 && s1.fields === 0, "The Study tab ends with a Sweep section: vary nothing, the angle of attack, the side-slip angle or the wind speed", s1, await snap(pg, "sweep-none"));

// SW-2: Angle of attack: from 0 to 10 by 2.5 is filled in and the note lists the five runs.
await pick("swhat", "attack");
const f2 = await flow(), runs2 = await txt("sruns");
check("SW-2", f2.tunnel.sweep?.what === "attack" && f2.tunnel.sweep.to === 10 && /5/.test(runs2 ?? "") && /2\.5/.test(runs2 ?? "") && !(await solveBtn()).dis,
  "Picking the angle of attack fills 0 to 10° by 2.5° and says: 5 runs, with the values", { sweep: f2.tunnel.sweep, runs2 }, await snap(pg, "sweep-attack"));

// SW-3: a step of 0, words, too many runs, an angle past the limit: each is said in place and Solve says why it is off.
await type("sstep", "0");
const b3 = await field("sstep");
await type("sstep", "small");
const b3b = await field("sstep");
await type("sstep", "0.1");
const p3 = await txt("sprob"), sv3 = await solveBtn(), img3 = await snap(pg, "sweep-many");
await type("sstep", "2.5");
await type("sto", "60");
const p3r = await txt("sprob");
await type("sto", "10");
const ok3 = await txt("sruns");
check("SW-3", b3.bad && b3.value === "0" && !!b3.msg && b3b.bad && /25/.test(p3 ?? "") && sv3.dis && /25/.test(sv3.why) && /45/.test(p3r ?? "") && !!ok3,
  "A step of 0 or a word stays in its field with what to type; 101 runs and 60° are refused in the section and on the Solve button with the limit", { b3, b3b, p3, sv3, p3r, ok3 }, img3);

// SW-4: over a ground the angle of attack cannot be swept: the section says so and what to sweep instead.
await pick("tground", "fixed");
const p4 = await txt("sprob"), sv4 = await solveBtn(), img4 = await snap(pg, "sweep-ground");
await pg.keyboard.press("Control+z");
await idle(pg);
await pg.waitForTimeout(300);
const back4 = await txt("sruns");
check("SW-4", /ground/i.test(p4 ?? "") && sv4.dis && !!back4, "With a ground the sweep of the angle of attack is refused with the reason; Ctrl+Z brings the free air and the sweep back", { p4, sv4, back4 }, img4);

// SW-5: Solve makes the five runs in one go: the status line counts them, then a table, a chart and the last run's results.
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
const seen = new Set();
for (let i = 0; i < 4000; i++) {
  const st = await pg.evaluate(() => ({ s: window.__sv.sim.state().flow.solving, t: document.querySelector("#st-sim")?.textContent ?? "" }));
  const m = /Run (\d) of 5/.exec(st.t);
  if (m) seen.add(m[1]);
  if (!st.s && i > 5) break;
  await pg.waitForTimeout(50);
}
await pg.waitForTimeout(1200);
const f5 = await flow(), r5 = f5.tunnel.result, sw = r5?.sweep;
const table = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-sweeptable tr[data-sw]")].map(r => [...r.children].map(c => c.textContent.trim())));
const chart = await pg.evaluate(() => { const s = document.querySelector("#sim-tree svg.sim-sweepchart"); return s ? { lines: s.querySelectorAll("polyline").length, dots: s.querySelectorAll("circle").length, label: s.getAttribute("aria-label"), w: s.getBoundingClientRect().width } : null; });
await pg.locator("#sim-tree table.sim-sweeptable").scrollIntoViewIfNeeded();
const cls = sw?.rows.map(r => r.cl) ?? [];
check("SW-5", !f5.error && sw?.rows.length === 5 && seen.size >= 2 && table.length === 5 && table[0].length === 5 && chart?.lines === 4 && chart.dots === 20 && cls[4] > cls[0] + 0.1 && cls.every((v, i) => i === 0 || v > cls[i - 1]) && /10/.test(await txt("swlast") ?? "") && /10/.test(await txt("tangle") ?? ""),
  "One Solve runs 0, 2.5, 5, 7.5 and 10°; the lift coefficient climbs with the angle; a table and a chart of Cd, Cl, Cs, Cm; the tables below are of the last run", { secs: (Date.now() - t0) / 1000, seen: [...seen], error: f5.error, rows: sw?.rows.map(r => ({ v: r.v, cd: +r.cd.toFixed(3), cl: +r.cl.toFixed(3) })), table, chart, last: await txt("swlast") }, await snap(pg, "sweep-results"));

// SW-6: the curve as CSV.
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 10000 }).catch(() => null), pg.click('#sim-tree [data-a="sweepcsv"]')]);
let csv = "";
if (dl) { const s = await dl.createReadStream(); for await (const c of s) csv += c; }
const lines = csv.trim().split("\n");
check("SW-6", !!dl && /sweep\.csv$/.test(dl.suggestedFilename()) && lines.length === 6 && /^angle_of_attack_deg,Cd,Cl/.test(lines[0]) && lines[5].startsWith("10,"), "Save the curve as CSV gives a file with a header and one line per run", { name: dl?.suggestedFilename(), lines });

// SW-7: the plots are drawn for the last run.
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 60000 }).catch(() => {});
const p7 = (await flow()).plot;
check("SW-7", p7.shown.includes("slice") && p7.shown.includes("streams"), "The cut plane and streamlines show the last run", { shown: p7.shown, lines: p7.lines }, await snap(pg, "sweep-plots"));

// SW-8: a changed step makes the results stale; a speed sweep takes its place with its own defaults and unit.
await type("sstep", "5");
const stale = await txt("flowstale");
await pick("swhat", "speed");
const f8 = await flow(), runs8 = await txt("sruns");
check("SW-8", !!stale && f8.tunnel.sweep?.what === "speed" && /m\/s/.test(runs8 ?? ""), "Another step marks the results out of date; switching to the wind speed fills 5 to 25 m/s by 5", { stale, sweep: f8.tunnel.sweep, runs8 }, await snap(pg, "sweep-speed"));

// SW-9: a speed sweep of two runs solves and the drag grows about with the square of the speed.
await type("sto", "10");
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await pg.waitForTimeout(1000);
const f9 = await flow(), rows9 = f9.tunnel.result?.sweep?.rows ?? [];
const ratio = rows9.length === 2 ? rows9[1].drag / rows9[0].drag : 0;
check("SW-9", !f9.error && rows9.length === 2 && ratio > 3 && ratio < 5 && f9.tunnel.speed === 10, "5 and 10 m/s: twice the speed gives about four times the drag; the study's own speed is untouched", { error: f9.error, rows: rows9.map(r => ({ v: r.v, drag: r.drag, cd: r.cd })), ratio, speed: f9.tunnel.speed }, await snap(pg, "sweep-speed-results"));

// SW-10: back to one run: the section folds to the one choice and the results are out of date.
await pick("swhat", "");
const f10 = await flow(), n10 = await pg.evaluate(() => document.querySelectorAll("#sim-tree .sim-sweep input").length);
check("SW-10", !f10.tunnel.sweep && n10 === 0 && !!(await txt("flowstale")), "Vary: nothing takes the sweep away again", { sweep: f10.tunnel.sweep ?? null, n10 });

// SW-11: Russian.
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(400);
await pick("swhat", "slip");
const ru = await pg.evaluate(() => document.querySelector("#sim-tree .sim-sweep")?.innerText ?? "");
check("SW-11", !/[A-Za-z]{4,}/.test(ru.replace(/m\/s/g, "")) && /[а-я]/i.test(ru), "In Russian the Sweep section has no English left", { ru }, await snap(pg, "sweep-ru"));

await finish(browser, pg);
