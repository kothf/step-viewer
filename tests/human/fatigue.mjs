// Fatigue check by hand: a steel bar 20 × 20 × 200 mm (S235JR, tensile strength 360 MPa) held at one end and pulled with 80 kN: 200 MPa.
// Steel estimate: Se = 0.5 · 360 = 180 MPa, 0.9 · 360 = 324 MPa at 1,000 cycles, so a = 324² / 180 = 583.2 and b = −log10(324 / 180) / 3 = −0.0851.
// Fully reversed 200 MPa: N = (200 / 583.2)^(1 / b) ≈ 290,000 cycles. Zero to full: amplitude and mean 100 MPa, Goodman 100 / (1 − 100 / 360) = 138 MPa < 180: no limit,
// safety factor 1 / (100 / 180 + 100 / 360) = 1.2. EN 1993-1-9 category 71, reversed: range 400 MPa, N = 2e6 · (71 / 400)³ ≈ 11,200.
// The stress is read at the highest point away from the held end's corners, so the test works the same formulas out from the stress the study shows.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("fatigue");
await makeBlock(pg, 20, 20, 200);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 300000 }); await pg.waitForTimeout(400); };
const read = () => pg.evaluate(() => { const q = v => document.querySelector(`#sim-tree [data-v="${v}"]`); const tx = v => q(v)?.textContent ?? null;
  return { verdict: tx("fatverdict"), bad: q("fatverdict")?.classList.contains("sim-prob") ?? null, life: tx("fatlife"), sf: tx("fatsf"), used: tx("fatdamage"), source: tx("fatsource"), limits: tx("fatlimits"), steel: tx("fatsteel"), ec3: tx("fatec3"),
    peak: parseFloat((q("realvm") ?? q("maxvm"))?.textContent ?? ""), wide: document.querySelector("#tab-sim").scrollWidth - document.querySelector("#tab-sim").clientWidth }; });
const set = async (k, v) => { const el = pg.locator(`#sim-tree [data-k="${k}"]`); await el.scrollIntoViewIfNeeded(); if (await el.evaluate(e => e.tagName === "SELECT")) await el.selectOption(v); else { await el.fill(v); await el.press("Tab"); } await pg.waitForTimeout(300); };
const SU = 360, SE = 180, A = (0.9 * SU) ** 2 / SE, B = -Math.log10(0.9 * SU / SE) / 3;
const lifeOf = s => s <= SE ? Infinity : (s / A) ** (1 / B);
const near = (a, b, tol) => Math.abs(a / b - 1) < tol;
const num = s => Number(String(s ?? "").replace(/[^\d.eE+-]/g, ""));

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="new"]');
await idle(pg);
await view(pg, "bottom");
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [0, 0, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view(pg, "iso");
await pg.click('#sim-tools [data-s="force"]');
await clickAt(pg, await screenOf(pg, [0, 0, 200]));
await pg.fill('#sim-pm [data-n="value"]', "-80 kN");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);

// FT-1: the section is there, off; ticking it shows the cycle, the curve and what the steel estimate makes of S235.
const off = await pg.evaluate(() => ({ box: !!document.querySelector('#sim-tree .sim-fat [data-k="fat"]'), on: document.querySelector('#sim-tree .sim-fat [data-k="fat"]')?.checked, fields: document.querySelectorAll("#sim-tree .sim-fat select").length }));
await pg.locator('#sim-tree [data-k="fat"]').scrollIntoViewIfNeeded();
await pg.check('#sim-tree [data-k="fat"]');
await pg.waitForTimeout(300);
const on = await pg.evaluate(() => ({ load: document.querySelector('#sim-tree [data-k="fatload"]')?.value, curve: document.querySelector('#sim-tree [data-k="fatcurve"]')?.value, mean: !!document.querySelector('#sim-tree [data-k="fatmean"]'),
  cycles: document.querySelector('#sim-tree [data-k="fatcycles"]')?.value, kf: document.querySelector('#sim-tree [data-k="fatkf"]')?.value, steel: document.querySelector('#sim-tree [data-v="fatsteel"]')?.textContent }));
check("FT-1", off.box && !off.on && off.fields === 0 && on.load === "reversed" && on.curve === "steel" && !on.mean && on.kf === "1" && /360 MPa/.test(on.steel ?? "") && /180 MPa/.test(on.steel) && /324 MPa/.test(on.steel),
  "Fatigue is off until ticked; then S235 reads endurance limit 180 MPa and 324 MPa at 1,000 cycles", { off, on }, await snap(pg, "section"));

// FT-2: solve: 200 MPa reversed lasts about 290,000 cycles, short of the million asked for.
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r2 = await sim(), f2 = await read();
await pg.locator('#sim-tree [data-v="fatverdict"]').scrollIntoViewIfNeeded();
const want2 = lifeOf(f2.peak);
check("FT-2", !r2.error && near(f2.peak, 200, 0.08) && near(r2.fatigue.life, want2, 0.02) && near(r2.fatigue.life, 290000, 0.6) && f2.bad && /Does not last/.test(f2.verdict ?? "") && near(num(f2.sf), SE / f2.peak, 0.02) && /Shigley/.test(f2.source ?? "") && /estimate/.test(f2.limits ?? "") && f2.wide <= 0,
  `200 MPa fully reversed: about 290,000 cycles (${Math.round(want2)} at the ${f2.peak} MPa shown), under the 1,000,000 needed`, { f2, state: r2.fatigue, want2 }, await snap(pg, "reversed"));

// FT-3: fewer cycles needed without a new solve: 100,000 passes, and the life used is their share.
await set("fatcycles", "100000");
const r3 = await sim(), f3 = await read();
check("FT-3", !r3.stale && !f3.bad && /Lasts the 100,000 cycles/.test(f3.verdict ?? "") && near(num(f3.used), 100 * 1e5 / want2, 0.03) && !r3.running && JSON.stringify(r3.passes) === JSON.stringify(r2.passes),
  "100,000 cycles needed: it lasts them, with no new solve", { f3, stale: r3.stale }, await snap(pg, "cycles"));

// FT-4: zero to full with Goodman: 138 MPa equivalent, under the limit: no limit, safety factor 1.2. Gerber gives more, none more still.
await set("fatcycles", "1000000");
await set("fatload", "zero");
const f4 = await read(), s = f4.peak / 2, g = 1 / (s / SE + s / SU);
await pg.locator('#sim-tree [data-v="fatverdict"]').scrollIntoViewIfNeeded();
const img4 = await snap(pg, "zero-goodman");
await set("fatmean", "gerber");
const f4g = await read(), ger = (-(s / SE) + Math.sqrt((s / SE) ** 2 + 4 * (s / SU) ** 2)) / (2 * (s / SU) ** 2);
await set("fatmean", "none");
const f4n = await read();
check("FT-4", f4.life === "No limit" && near(num(f4.sf), g, 0.02) && near(g, 1.2, 0.08) && /Goodman/.test(f4.source ?? "") && near(num(f4g.sf), ger, 0.02) && near(num(f4n.sf), SE / s, 0.02) && num(f4.sf) < num(f4g.sf) && num(f4g.sf) < num(f4n.sf),
  "zero to full: no limit, safety factor 1.2 by Goodman, more by Gerber, 1.8 uncorrected", { goodman: f4.sf, gerber: f4g.sf, none: f4n.sf, want: [g, ger, SE / s], source: f4.source }, img4);

// FT-5: EN 1993-1-9 category 71, reversed: range 400 MPa, about 11,200 cycles.
await set("fatload", "reversed");
await set("fatcurve", "ec3");
await set("fatcat", "71");
const r5 = await sim(), f5 = await read(), want5 = 2e6 * (71 / (2 * f5.peak)) ** 3;
await pg.locator('#sim-tree [data-v="fatverdict"]').scrollIntoViewIfNeeded();
check("FT-5", near(r5.fatigue.life, want5, 0.02) && near(want5, 11185, 0.3) && f5.bad && /EN 1993-1-9 detail category 71/.test(f5.source ?? "") && /52\.3 MPa/.test(f5.ec3 ?? ""),
  `detail category 71: about 11,200 cycles (${Math.round(want5)} at the stress shown), limit 52.3 MPa range`, { f5, life: r5.fatigue.life, want5 }, await snap(pg, "ec3"));

// FT-6: a typed table; a bad one stays in its field with the reason.
await set("fatcurve", "table");
await set("fattable", "1000 300\n500 200");
const bad = await pg.evaluate(() => ({ msg: document.querySelector('#sim-tree [data-v="fattablebad"]')?.textContent, text: document.querySelector('#sim-tree [data-k="fattable"]')?.value, inv: document.querySelector('#sim-tree [data-k="fattable"]')?.getAttribute("aria-invalid"), toast: document.querySelectorAll(".toast").length }));
const img6 = await snap(pg, "table-bad");
await set("fattable", "1000 400\n1000000 100");
const r6 = await sim(), f6 = await read(), want6 = 10 ** (3 + 3 * Math.log10(400 / f6.peak) / Math.log10(4));
check("FT-6", /rise/.test(bad.msg ?? "") && bad.text === "1000 300\n500 200" && bad.inv === "true" && near(r6.fatigue.life, want6, 0.02) && near(want6, 31623, 0.5) && /typed table/.test(f6.source ?? ""),
  "a table that does not fall is refused in place; 1000→400, 1e6→100 MPa gives about 31,600 cycles at 200 MPa", { bad, life: r6.fatigue.life, want6 }, img6);

// FT-7: the plot: Fatigue safety factor is offered, its lowest value is the section's.
await set("fatcurve", "steel");
await set("fatcycles", "1000000");
await pg.selectOption('#sim-legend [data-k="kind"]', "fsf");
await pg.waitForTimeout(500);
const r7 = await sim(), f7 = await read();
const leg = await pg.evaluate(() => ({ min: document.querySelector('#sim-legend [data-v="min"]')?.textContent, max: document.querySelector('#sim-legend [data-v="max"]')?.textContent, opts: [...document.querySelectorAll('#sim-legend [data-k="kind"] option')].map(o => o.value) }));
check("FT-7", r7.plot.kind === "fsf" && r7.plot.shown && leg.opts.includes("fsf") && num(leg.min) <= num(f7.sf) * 1.01 && num(leg.min) > 0, "the Fatigue safety factor plot is drawn; its lowest value is no higher than the section's", { leg, sf: f7.sf, plot: r7.plot }, await snap(pg, "plot"));

// FT-8: a refused number stays in its field with the reason under it; the report carries the fatigue rows.
await set("fatkf", "0.5");
const b8 = await pg.evaluate(() => ({ msg: document.querySelector('#sim-tree [data-v="fatkfbad"]')?.textContent, val: document.querySelector('#sim-tree [data-k="fatkf"]')?.value, inv: document.querySelector('#sim-tree [data-k="fatkf"]')?.getAttribute("aria-invalid"), focus: document.activeElement?.dataset?.k ?? "" }));
const img8 = await snap(pg, "kf-bad");
await set("fatkf", "2");
const f8 = await read();
await set("fatkf", "1");
const rep = await pg.evaluate(async () => { await window.__sv.sim.report?.("html").catch?.(() => {}); const s = window.__sv.sim.state(); return s.report ?? null; });
check("FT-8", /from 1 to 100/.test(b8.msg ?? "") && b8.val === "0.5" && b8.inv === "true" && near(num(f8.sf), SE / (2 * f8.peak), 0.02) && /Stresses × 2/.test(f8.source ?? "") && (!!rep && /Fatigue\n/.test(rep.texts) && /Cycles to failure/.test(rep.texts)),
  "Stress factor 0.5 is refused in place; 2 halves the safety factor; the report has a Fatigue heading", { b8, sf2: f8.sf, rep: rep ? { blocks: rep.blocks, kind: rep.kind } : null }, img8);

await finish(browser, pg);
