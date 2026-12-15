// Large deflection by hand: a steel bar 20 × 20 × 400 mm held at its foot and pushed sideways at the top with 35 kN.
// P L² / E I = 35 000 · 400² / (210 000 · 13 333) = 2: the elastica gives a tip that moves 0.4935 L sideways and drops 0.1606 L,
// so 207.6 mm in all, against 266.7 mm from the plain (linear) solve.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("nlbeam");
await makeBlock(pg, 20, 20, 400);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }); await pg.waitForTimeout(400); };
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const L = 400, LINEAR = 35000 * L ** 3 / (3 * 210000 * 20 ** 4 / 12), LARGE = L * Math.hypot(0.4935, 0.1606);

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
await clickAt(pg, await screenOf(pg, [0, 0, 400]));
await pg.waitForTimeout(300);
const normalBox = pg.locator('#sim-pm input[data-k="normal"]');
if (await normalBox.count() && await normalBox.isChecked()) await normalBox.uncheck();
await pg.waitForTimeout(200);
await pg.click('#sim-pm [data-n="c0"]', { clickCount: 3 }); await pg.keyboard.type("35000");
await pg.click('#sim-pm [data-n="c2"]', { clickCount: 3 }); await pg.keyboard.type("0");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);

// NL-1: the plain solve gives beam theory's 266.7 mm (a bar this slender, within 3 %).
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r1 = await sim();
check("NL-1", !r1.error && Math.abs(r1.maxU / LINEAR - 1) < 0.03 && !r1.large, `the plain solve moves the tip ${LINEAR.toFixed(1)} mm`, { maxU: r1.maxU, error: r1.error }, await snap(pg, "linear"));

// NL-2: Large deflection ticked: the note shows, the results go stale.
await pg.locator('#sim-tree .sim-acc [data-k="large"]').scrollIntoViewIfNeeded();
await pg.check('#sim-tree .sim-acc [data-k="large"]');
await idle(pg);
const r2 = await sim();
const note = await text('#sim-tree [data-v="largenote"]');
check("NL-2", /in steps/.test(note) && r2.stale, "the switch explains itself and marks the old results out of date", { note, stale: r2.stale }, await snap(pg, "switch"));

// NL-3: solved again: the tip moves 207.6 mm (elastica), the results line says the full load was reached.
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r3 = await sim();
const line = await text('#sim-tree [data-v="large"]');
check("NL-3", !r3.error && Math.abs(r3.maxU / LARGE - 1) < 0.03 && r3.large?.reached === 1 && /^Full load in \d+ steps?$/.test(line), `the bar bends to the elastica's ${LARGE.toFixed(1)} mm, not ${LINEAR.toFixed(1)} mm`, { maxU: r3.maxU, large: r3.large, line, s: (Date.now() - t0) / 1000, error: r3.error }, await snap(pg, "large"));
const ph = await pg.evaluate(() => document.querySelector('#sim-legend [data-k="scale"]')?.getAttribute("placeholder") ?? null);
check("NL-3b", r3.balance && r3.balance.off != null && r3.balance.off < 1 && (ph == null || /×1$/.test(ph)), "the support holds the 35 kN pushed in, and the bent shape is drawn at true size", { balance: r3.balance, reactions: r3.reactions?.map(x => x.force), scale: ph });
await pg.locator('#sim-tree [data-v="large"]').scrollIntoViewIfNeeded();
await snap(pg, "results");

// NL-4: in Russian the switch and the line are translated.
await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => ({ sw: document.querySelector('#sim-tree .sim-large')?.textContent, line: document.querySelector('#sim-tree [data-v="large"]')?.textContent }));
check("NL-4", /Большие перемещения/.test(ru.sw ?? "") && /Полная нагрузка/.test(ru.line ?? ""), "the switch and the results line are in Russian", ru, await snap(pg, "russian"));
await finish(browser, pg);
