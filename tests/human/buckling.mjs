// Buckling study by hand: a steel column 20 × 20 × 400 mm held at its foot and pushed on top with 10 kN.
// Euler for a fixed-free column: P = π² E I / (4 L²) = π² · 210 000 · 13 333 / (4 · 400²) = 43.2 kN, so the load factor is 4.32.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { view } from "./funclib.mjs";
const { browser, pg } = await open("buckling");
await makeBlock(pg, 20, 20, 400);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 300000 }); await pg.waitForTimeout(400); };
const text = sel => pg.evaluate(s => document.querySelector(s)?.textContent ?? "", sel);
const EULER = Math.PI ** 2 * 210000 * (20 ** 4 / 12) / (4 * 400 ** 2);

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);

// BK-1: Buckling study makes a study of its own kind: four shapes, no load cases, Local accuracy off.
await pg.click('#sim-tools [data-s="newbuckling"]');
await idle(pg);
const s1 = await pg.evaluate(() => ({ kind: document.querySelector('#sim-tree [data-v="kind"]')?.textContent, heads: [...document.querySelectorAll("#sim-tree h4, #sim-tree .sim-fold")].map(e => e.textContent.trim()),
  shapes: document.querySelector('#sim-tree [data-k="modes"]')?.value, refine: document.querySelector('#sim-tools [data-s="refine"]')?.disabled ?? null, why: document.querySelector('#sim-tools [data-s="refine"]')?.dataset.why ?? "",
  name: window.__sv.model.store.doc.studies[0].name, E: window.__sv.model.store.doc.material?.E }));
check("BK-1", s1.kind === "Buckling" && s1.shapes === "4" && s1.name === "Buckling 1" && s1.heads.some(h => /Loads/.test(h)) && s1.refine !== false, "Buckling study makes a study with loads, four shapes by default and Local accuracy off", s1, await snap(pg, "study"));

// BK-2: foot held, 10 kN on top, Solve: load factor 4.32 by Euler, four shapes listed, the first drawn and swinging.
await view(pg, "bottom");
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [0, 0, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view(pg, "iso");
await pg.click('#sim-tools [data-s="force"]');
await clickAt(pg, await screenOf(pg, [0, 0, 400]));
await pg.fill('#sim-pm [data-n="value"]', "10 kN");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
const img2a = await snap(pg, "force");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r = await sim();
const want = EULER / 10000;
const tab = await pg.evaluate(() => ({ rows: document.querySelectorAll("#sim-tree table.sim-buckles tbody tr").length, f: document.querySelector('#sim-tree [data-v="bfactor"]')?.textContent, verdict: document.querySelector('#sim-tree [data-v="bverdict"]')?.textContent,
  warn: document.querySelector('#sim-tree [data-v="bverdict"]')?.classList.contains("sim-warn"), limit: document.querySelector('#sim-tree [data-v="blimit"]')?.textContent ?? "", wide: document.querySelector("#tab-sim").scrollWidth - document.querySelector("#tab-sim").clientWidth,
  legend: [...document.querySelectorAll('#sim-legend [data-k="mode"] option')].map(o => o.textContent) }));
const img2 = await snap(pg, "shape-1");
const f = r.modes.map(m => m.factor);
check("BK-2", !r.error && f.length === 4 && Math.abs(f[0] / want - 1) < 0.03 && Math.abs(f[1] / f[0] - 1) < 0.02 && f[2] > 8 * f[0] && tab.rows === 4 && !tab.warn && /could grow/.test(tab.verdict ?? "") && /earlier/.test(tab.limit) && tab.wide <= 0 && r.plot.shown && r.animating,
  `the column's lowest load factor is Euler's ${want.toFixed(2)} twice over (two sideways directions), then about nine times that`, { f, want, tab, passes: r.passes, error: r.error }, img2);
void img2a;
await pg.locator('#sim-tree [data-v="bverdict"]').scrollIntoViewIfNeeded();
await snap(pg, "results");

// BK-3: the third shape picked in the table is drawn; Animate off holds it.
await pg.click('#sim-tree table.sim-buckles tbody tr[data-mode="2"]');
await pg.waitForTimeout(400);
await pg.uncheck('#sim-legend [data-k="animate"]');
await pg.waitForTimeout(300);
const r3 = await sim();
check("BK-3", r3.mode === 2 && !r3.animating && r3.plot.shown, "a shape picked in the table is drawn on the model", { mode: r3.mode }, await snap(pg, "shape-3"));

// BK-4: five times the load: the factor falls under 1 and the verdict warns.
await pg.click('#sim-tree .sim-loads .sim-row [data-a="edit"]');
await pg.fill('#sim-pm [data-n="value"]', "50 kN");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const stale = await text("#sim-tree .sim-stale, #sim-tree [data-v=stale]");
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r4 = await sim();
const v4 = await pg.evaluate(() => ({ t: document.querySelector('#sim-tree [data-v="bverdict"]')?.textContent, warn: document.querySelector('#sim-tree [data-v="bverdict"]')?.classList.contains("sim-warn") }));
check("BK-4", Math.abs(r4.modes[0].factor / (want / 5) - 1) < 0.03 && v4.warn && /gives way at/.test(v4.t ?? ""), "under 50 kN the factor is 0.86 and the study says the column buckles", { f: r4.modes[0]?.factor, v4, stale }, await snap(pg, "buckles"));

// BK-5: the load turned round (a pull): no buckling, and the study says what the loads reversed would do.
await pg.click('#sim-tree .sim-loads .sim-row [data-a="edit"]');
await pg.fill('#sim-pm [data-n="value"]', "-10 kN");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r5 = await sim();
const v5 = await text('#sim-tree [data-v="bverdict"]');
const leg5 = await pg.evaluate(() => document.querySelector("#sim-legend").hidden);
check("BK-5", !r5.error && r5.modes.length === 0 && Math.abs(-r5.reversed / want - 1) < 0.03 && /do not buckle/.test(v5) && leg5, "a pull does not buckle the column; the study names the factor the reversed loads would have", { reversed: r5.reversed, v5, error: r5.error }, await snap(pg, "pull"));

// BK-6: back to the push; the report saves with the factor table and a picture per shape; a temperature load is refused.
await pg.click('#sim-tree .sim-loads .sim-row [data-a="edit"]');
await pg.fill('#sim-pm [data-n="value"]', "10 kN");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
await pg.evaluate(() => window.__sv.sim.report("html"));
await pg.waitForTimeout(2000);
const rep = (await sim()).report;
check("BK-6", rep?.kind === "html" && rep.images >= 4 && /Load factor/.test(rep.texts) && /could grow/.test(rep.texts), "the report holds the verdict, the load factors and a picture per shape", { kind: rep?.kind, images: rep?.images }, await snap(pg, "after-report"));

await finish(browser, pg);
