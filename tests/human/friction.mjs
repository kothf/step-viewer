// Friction between components by hand (FRS-verification V3, FR-FC-001/002): two blocks 40 × 40 × 20, one on the
// other, the lower one held at its end face. The upper one is pressed down by 1 kN and pushed sideways: 100 N sticks
// (μ 0.2 holds up to 200 N), 400 N slides off and the app says why, μ 0.5 holds it again. The Contact state plot
// shows the faces stuck.
import { open, snap, screenOf, clickAt, check, finish, makeBlock, idle } from "./lib.mjs";
const { browser, pg } = await open("friction");
await makeBlock(pg, 40, 40, 20);
await pg.keyboard.press("Escape");
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await clickAt(pg, [vp[0] + 220, vp[1] - 120]);
await pg.waitForTimeout(1500);

// the second block sits on the first: typed in the Move panel
const rows = await pg.$$("#asm-tree .ft-row[data-id]");
const comps = [];
for (const r of rows) if (/Block|Part|<\d+>/.test(await r.innerText())) comps.push(r);
await comps[comps.length - 1].click();
await pg.waitForTimeout(300);
await pg.click('#asm-tools [data-ac="move"]');
await pg.waitForSelector('#asm-pm input[data-pose="x"]');
for (const [k, v] of [["x", "0"], ["y", "0"], ["z", "20"], ["rx", "0"], ["ry", "0"], ["rz", "0"]]) {
  const i = await pg.$(`#asm-pm input[data-pose="${k}"]`);
  await i.fill(v); await i.press("Enter");
  await pg.waitForTimeout(500);
}
if (await pg.isVisible("#asm-pm [data-a=ok]")) await pg.click("#asm-pm [data-a=ok]");
await pg.waitForTimeout(1500);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f");
await pg.waitForTimeout(900);
const placed = await pg.evaluate(() => window.__sv.viewer.parts.map(p => [p.data.bboxMin.map(v => Math.round(v * 100) / 100), p.data.bboxMax.map(v => Math.round(v * 100) / 100)]));
const [lo, hi] = [placed.map(b => b[0][2]).sort((a, b) => a - b), placed.map(b => b[1][2]).sort((a, b) => a - b)];
check("FR-1", placed.length === 2 && Math.abs(lo[1] - hi[0]) < 1e-6, "one block sits on the other", placed, await snap(pg, "two-blocks"));

const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }); await pg.waitForTimeout(500); };
const x1 = Math.max(...placed.map(b => b[1][0])), xm = (placed[0][0][0] + placed[0][1][0]) / 2, ym = (placed[0][0][1] + placed[0][1][1]) / 2, zt = hi[1];
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await pg.click('#sim-tools [data-s="new"]');
await pg.waitForTimeout(500);
// the lower block held at its end face
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [x1, ym, lo[1] / 2]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(400);
// a load along the normal of one face of the upper block
const normalLoad = async (p, n) => {
  await pg.click('#sim-tools [data-s="force"]');
  await clickAt(pg, await screenOf(pg, p));
  await pg.waitForTimeout(250);
  const v = await pg.$('#sim-pm input[data-n="value"]');
  await v.fill(String(n)); await v.press("Tab");
  await pg.waitForTimeout(300);
  await pg.click("#sim-pm .pm-ok");
  await pg.waitForTimeout(400);
};
await normalLoad([xm, ym, zt], 1000);
await normalLoad([x1, ym, (hi[0] + zt) / 2], 100);
await pg.selectOption('#sim-tree [data-k="passes"]', "2");
await pg.waitForTimeout(300);
await pg.click('#sim-tree [data-a="findlinks"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.finding && s.found; }, null, { timeout: 120000 });
await pg.waitForTimeout(400);
await pg.selectOption('#sim-tree select[data-k="link"]', "contact");
await pg.waitForTimeout(400);
const mu0 = await pg.$eval('#sim-tree input[data-k="cmu"]', e => e.value).catch(() => null);
const hint = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="cmunote"]')?.textContent ?? "");
check("FR-2", mu0 === "0.2" && /0\.15/.test(hint), "Contact picked, a Friction μ field shows 0.2 with the usual values beside it", { mu0, hint }, await snap(pg, "mu-field"));

await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r1 = await sim();
const c1 = r1.contacts[0] ?? {};
const slip1 = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="cslip"]')?.textContent ?? "");
check("FR-3", !r1.error && r1.contactSettled && c1.mu === 0.2 && c1.stick > 0 && /\d+ % stuck/.test(slip1),
  "pushed by 100 N under 1 kN, the block holds: the lower block bends, so part of the face slips and the row says how much is stuck", { error: r1.error, steps: r1.contactSteps, c1, slip1 }, await snap(pg, "sticks"));

// the Contact state plot
if (!(await pg.$('#sim-legend select[data-k="kind"]'))) { await pg.click('#sim-tools [data-s="results"]').catch(() => {}); await pg.waitForTimeout(500); }
const kinds = await pg.$$eval('#sim-legend select[data-k="kind"] option', os => os.map(o => o.value));
if (kinds.includes("cstate")) { await pg.selectOption('#sim-legend select[data-k="kind"]', "cstate"); await pg.waitForTimeout(800); }
const key = await pg.$$eval('#sim-legend [data-v="ckey"] li', ls => ls.map(l => l.textContent)).catch(() => []);
check("FR-4", kinds.includes("cstate") && key.join("|") === "Apart|Stuck|Slipping|Not in contact", "the legend offers Contact state, with a key of what each colour means", { kinds, key }, await snap(pg, "contact-state"));

// pushed harder than friction can hold: nothing else holds the block sideways
const pushRow = (await pg.$$('#sim-tree .sim-loads .sim-row [data-a="edit"]'))[1];
await pushRow.click();
await pg.waitForTimeout(400);
const v2 = await pg.$('#sim-pm input[data-n="value"]');
await v2.fill("400"); await v2.press("Tab");
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(400);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r2 = await sim();
const err2 = await pg.evaluate(() => document.querySelector("#sim-tree .sim-prob, #sim-tree .sim-err, #sim-tree [data-v=error]")?.textContent ?? "");
check("FR-5", /friction cannot hold/.test(String(r2.error) + err2), "pushed by 400 N, friction cannot hold the block and the study says so, with what to do", { error: r2.error, err2, settled: r2.contactSettled, steps: r2.contactSteps, c2: r2.contacts?.[0] }, await snap(pg, "slides"));

// more friction holds it again
await pg.fill('#sim-tree input[data-k="cmu"]', "0.5");
await pg.press('#sim-tree input[data-k="cmu"]', "Tab");
await pg.waitForTimeout(500);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r3 = await sim();
const c3 = r3.contacts[0] ?? {};
check("FR-6", !r3.error && c3.mu === 0.5 && c3.stick > 0, "with μ 0.5 the 400 N push sticks again", { error: r3.error, c3 }, await snap(pg, "mu-05"));

// a friction below 0 is refused at the field
await pg.fill('#sim-tree input[data-k="cmu"]', "-1");
await pg.press('#sim-tree input[data-k="cmu"]', "Tab");
await pg.waitForTimeout(400);
const bad = await pg.evaluate(() => { const i = document.querySelector('#sim-tree input[data-k="cmu"]'); return { inv: i?.getAttribute("aria-invalid"), note: document.querySelector('#sim-tree [data-v="cmunote"]')?.textContent ?? "" }; });
const r4 = await sim();
check("FR-7", bad.inv === "true" && /from 0/.test(bad.note) && (r4.links[0]?.mu ?? 0) === 0.5, "μ −1 is refused under the field and the study keeps 0.5", { bad, links: r4.links }, await snap(pg, "mu-bad"));
await finish(browser, pg);
