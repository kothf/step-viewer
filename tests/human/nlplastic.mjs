// Plasticity by hand: a steel bar 20 × 20 × 200 mm (S235, E 210 GPa) held at its foot and pulled at the top with 120 kN = 300 MPa.
// With a slope of E/10 past yield the bar stretches 200 · (235 / 210 000 + 65 / 21 000) = 0.843 mm, against 0.286 mm from the plain solve.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("nlplastic");
await makeBlock(pg, 20, 20, 200);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }); await pg.waitForTimeout(400); };
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const L = 200, E = 210000, SY = 235, S = 300, LINEAR = S * L / E, PLASTIC = L * (SY / E + (S - SY) / (E / 10));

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
await clickAt(pg, await screenOf(pg, [0, 0, L]));
await pg.waitForTimeout(300);
const normalBox = pg.locator('#sim-pm input[data-k="normal"]');
if (await normalBox.count() && await normalBox.isChecked()) await normalBox.uncheck();
await pg.waitForTimeout(200);
await pg.click('#sim-pm [data-n="c0"]', { clickCount: 3 }); await pg.keyboard.type("0");
await pg.click('#sim-pm [data-n="c2"]', { clickCount: 3 }); await pg.keyboard.type("120000");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);

await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r0 = await sim();
check("PL-0", !r0.error && Math.abs(r0.maxU / LINEAR - 1) < 0.03 && !r0.plastic, `the plain solve stretches the bar ${LINEAR.toFixed(3)} mm`, { maxU: r0.maxU, error: r0.error });

// PL-1: Plasticity ticked: the note and the yield strength it uses show, the results go stale.
await pg.locator('#sim-tree .sim-acc [data-k="plastic"]').scrollIntoViewIfNeeded();
await pg.check('#sim-tree .sim-acc [data-k="plastic"]');
await idle(pg);
const r1 = await sim();
const note = await text('#sim-tree [data-v="plasticnote"]'), syLine = await text('#sim-tree [data-v="plasticsy"]');
check("PL-1", /yield strength/.test(note) && /235 MPa/.test(syLine) && r1.stale, "the switch explains itself, names the yield strength used and marks the old results out of date", { note, syLine, stale: r1.stale }, await snap(pg, "switch"));

// PL-2: a negative slope is refused under the field, nothing stored.
await pg.fill('#sim-tree [data-k="etan"]', "-1");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
const bad = await pg.evaluate(() => ({ msg: document.querySelector('#sim-tree [data-v="etanbad"]')?.textContent, inv: document.querySelector('#sim-tree [data-k="etan"]')?.getAttribute("aria-invalid"), t: window.__sv.model.store.doc.studies.at(-1).settings.tangent ?? null }));
check("PL-2", /0 MPa or more/.test(bad.msg ?? "") && bad.inv === "true" && bad.t === null, "a negative slope is refused in place", bad, await snap(pg, "refused"));

// PL-3: slope E/10, solved: the bar stretches 0.843 mm; the results say how much yielded.
await pg.fill('#sim-tree [data-k="etan"]', "21000");
await pg.keyboard.press("Tab");
await idle(pg);
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r3 = await sim();
const line = await text('#sim-tree [data-v="plastic"]'), peq = await text('#sim-tree [data-v="peq"]');
check("PL-3", !r3.error && Math.abs(r3.maxU / PLASTIC - 1) < 0.03 && r3.plastic?.reached === 1 && r3.plastic.yielded > 0.9 && /material yielded/.test(line) && /%/.test(peq),
  `the bar stretches ${PLASTIC.toFixed(3)} mm past yield, not ${LINEAR.toFixed(3)} mm`, { maxU: r3.maxU, plastic: r3.plastic, line, peq, s: (Date.now() - t0) / 1000, error: r3.error }, await snap(pg, "plastic"));
await pg.locator('#sim-tree [data-v="plastic"]').scrollIntoViewIfNeeded();
await snap(pg, "results");

// PL-5 (11c-1): the legend's slider walks the loading; the first step moves far less and says it is not full load.
if (!(await sim()).plot.shown) await pg.click('#sim-tools [data-s="results"]');
await pg.waitForSelector('#sim-legend [data-k="time"]');
await pg.locator('#sim-legend [data-k="time"]').fill("0");
await pg.waitForTimeout(400);
const s5 = await sim(), lab5 = await text('#sim-legend [data-v="ttime"]'), note5 = await pg.evaluate(() => !document.querySelector('#sim-legend [data-v="stepnote"]')?.hidden);
check("PL-5", s5.nl?.frame === 0 && s5.maxU < r3.maxU / 3 && /% of the load/.test(lab5) && note5, "the slider shows the first load step, its share of the load and that reactions stay at full load",
  { frame: s5.nl?.frame, n: s5.nl?.n, u: [s5.maxU, r3.maxU], lab5, note5 }, await snap(pg, "first-step"));

// PL-6: Play runs to the end; the last step is full load again and the note goes.
await pg.click('#sim-legend [data-a="tplay"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.nl && !s.nl.playing && s.nl.frame === s.nl.n - 1; }, null, { timeout: 60000 });
const s6 = await sim(), note6 = await pg.evaluate(() => !document.querySelector('#sim-legend [data-v="stepnote"]')?.hidden);
check("PL-6", Math.abs(s6.maxU / r3.maxU - 1) < 1e-9 && !note6, "playing the loading ends at full load", { u: [s6.maxU, r3.maxU], note6 }, await snap(pg, "played"));

// PL-7: Over the load: the curve bends where yield starts, at 235 / 300 = 78 % of the load; CSV of the steps downloads.
await pg.locator('#sim-tree .sim-overload').scrollIntoViewIfNeeded();
const y7 = await text('#sim-tree [data-v="nlyield"]'), pct = Number((y7.match(/([\d.]+) %/) ?? [])[1]);
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 10000 }).catch(() => null), pg.click('#sim-tree [data-a="nlcsv"]')]);
const name7 = dl?.suggestedFilename() ?? "";
check("PL-7", Math.abs(pct - 78.3) < 4 && /load-steps\.csv$/.test(name7) && !!(await pg.$('#sim-tree .sim-overload svg')), "the chart, the yield point near 78 % and the CSV of the steps",
  { y7, pct, name7 }, await snap(pg, "over-the-load"));

// PL-4: in Russian the switch and the line are translated.
await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => ({ sw: document.querySelector('#sim-tree .sim-plastic')?.textContent, line: document.querySelector('#sim-tree [data-v="plastic"]')?.textContent, over: document.querySelector('#sim-tree .sim-overload h4')?.textContent }));
check("PL-4", /Пластичность/.test(ru.sw ?? "") && /Текучесть/.test(ru.line ?? "") && /нагружения/.test(ru.over ?? ""), "the switch and the results line are in Russian", ru, await snap(pg, "russian"));
await finish(browser, pg);
