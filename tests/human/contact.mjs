// Contact between components by hand (FRS-verification V2, FR-CON-010): two bars, one lying on the other, both
// held at the same end. Pressed down, the upper bar bears on the lower one only where it presses; pulled up it
// lifts off and passes nothing. The Connections row says how much of the face touches.
import { open, snap, screenOf, clickAt, check, finish, makeBlock, idle } from "./lib.mjs";
const { browser, pg } = await open("contact");
await makeBlock(pg, 100, 20, 20);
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

// the second bar lies on the first: typed in the Move panel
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
check("CT-1", placed.length === 2 && Math.abs(lo[1] - hi[0]) < 1e-6, "one bar lies on the other", placed, await snap(pg, "two-bars"));

const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }); await pg.waitForTimeout(500); };
const x1 = Math.max(...placed.map(b => b[1][0])), x0 = Math.min(...placed.map(b => b[0][0])), ym = (placed[0][0][1] + placed[0][1][1]) / 2, zt = hi[1];
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await pg.click('#sim-tools [data-s="new"]');
await pg.waitForTimeout(500);
// both bars held at the same end
await pg.click('#sim-tools [data-s="fixed"]');
await clickAt(pg, await screenOf(pg, [x1, ym, lo[1] / 2]));
await pg.waitForTimeout(250);
await clickAt(pg, await screenOf(pg, [x1, ym, (hi[0] + zt) / 2]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(400);
// pressed down on top, near the free end
await pg.click('#sim-tools [data-s="force"]');
await clickAt(pg, await screenOf(pg, [x0 + 20, ym, zt]));
await pg.waitForTimeout(250);
const normal = await pg.$('#sim-pm input[data-k="flip"]');
if (!normal) { const z = await pg.$('#sim-pm input[data-n="c2"]'); await z.fill("-1000"); await z.press("Tab"); }
else { const v = await pg.$('#sim-pm input[data-n="value"]'); await v.fill("1000"); await v.press("Tab"); }
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(400);
await pg.selectOption('#sim-tree [data-k="passes"]', "2");
await pg.waitForTimeout(300);
await pg.click('#sim-tree [data-a="findlinks"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.finding && s.found; }, null, { timeout: 120000 });
await pg.waitForTimeout(400);
const options = await pg.$$eval('#sim-tree select[data-k="link"] option', os => os.map(o => o.textContent));
await pg.selectOption('#sim-tree select[data-k="link"]', "contact");
await pg.waitForTimeout(400);
const s0 = await sim();
const note = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="contactnote"]')?.textContent ?? "");
check("CT-2", options.includes("Contact") && s0.links.length === 1 && s0.links[0].type === "contact" && /not glued/.test(note), "Connections offers Contact; picked, the pair is a contact and a note says what it does", { options, links: s0.links, note }, await snap(pg, "contact-picked"));

await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r1 = await sim();
const share1 = await pg.evaluate(() => document.querySelector('#sim-tree .sim-contacts [data-v="cclosed"]')?.textContent ?? "");
const c1 = r1.contacts[0] ?? {};
check("CT-3", !r1.error && r1.contactSettled && c1.type === "contact" && c1.closed > 1 && /touching/.test(share1) && Math.abs(c1.force?.[2] ?? 0) > 100 && Math.abs(c1.force?.[2] ?? 0) < 1000,
  "pressed down, the upper bar bears on the lower one and passes part of the load; the row says how much of the face touches", { error: r1.error, steps: r1.contactSteps, c1, share1 }, await snap(pg, "pressed"));

// the same load turned round: the upper bar lifts off and passes nothing
await pg.click('#sim-tree .sim-loads .sim-row [data-a="edit"]');
await pg.waitForTimeout(400);
if (normal) await pg.check('#sim-pm input[data-k="flip"]');
else { const z = await pg.$('#sim-pm input[data-n="c2"]'); await z.fill("1000"); await z.press("Tab"); }
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(400);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r2 = await sim();
const share2 = await pg.evaluate(() => document.querySelector('#sim-tree .sim-contacts [data-v="cclosed"]')?.textContent ?? "");
const c2 = r2.contacts[0] ?? {};
check("CT-4", !r2.error && r2.contactSettled && (c2.closed ?? 0) < 1 && Math.hypot(...(c2.force ?? [0, 0, 0])) < 5 && c2.opening > 0 && /^0 %/.test(share2),
  "pulled up, the upper bar lifts off: nothing touches and no force passes", { error: r2.error, c2, share2 }, await snap(pg, "lifted"));

// bonded, the same pull goes through the joint
await pg.selectOption('#sim-tree select[data-k="link"]', "bonded");
await pg.waitForTimeout(400);
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const r3 = await sim();
check("CT-5", !r3.error && r3.contacts[0]?.type === "bonded" && Math.hypot(...(r3.contacts[0]?.force ?? [0, 0, 0])) > 100, "set back to Bonded, the pull passes through the joint", { error: r3.error, c: r3.contacts[0] }, await snap(pg, "bonded"));
await finish(browser, pg);
