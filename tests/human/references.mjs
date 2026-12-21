// References in assemblies by hand (test list /mnt/project-files/tests/references-tests.md, rows R-H):
// a plate with a hole and a pin, mated by clicks; then the plate's sketch circle is deleted and drawn again in
// Open part, which gives the hole wall a new name. Back in the assembly the mates must hold and say so.
import { open, snap, idle, clickAt, check, finish, screenOf, skTool } from "./lib.mjs";
import { plateAndPin, faceSpot, CYL, TOP } from "./mates.mjs";

const { browser, pg } = await open("references");
const asmDoc = () => pg.evaluate(() => { const d = window.__sv.asm.doc; return { tfs: d.components.map(c => c.tf), mates: d.mates.map(m => ({ name: m.name, a: m.a.face, b: m.b.face, g: !!(m.a.g && m.b.g) })) }; });
const badMates = () => pg.evaluate(() => [...document.querySelectorAll("#asm-tree .ft-mate.bad")].map(r => r.textContent.trim()));
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent.trim()));
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };

async function mate(a, b, type) {
  await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
  await clickAt(pg, a); await pg.waitForTimeout(300);
  await clickAt(pg, b); await pg.waitForTimeout(800);
  if ((await pg.evaluate(() => document.querySelector("#asm-matebar .on")?.dataset.mbt)) !== type) await pg.click(`#asm-matebar [data-mbt="${type}"]`).catch(() => {});
  await pg.waitForTimeout(300);
  await pg.click('#asm-matebar [data-mb="ok"]');
  await pg.waitForTimeout(1200); await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(400);
}
async function openPart(name) {
  await pg.locator("#asm-tree .ft-row").filter({ hasText: name }).first().click({ button: "right" });
  await pg.waitForTimeout(250);
  await pg.locator("#mc-menu button, .mc-menu button, #asm-menu button").filter({ hasText: /^Open part$/ }).first().click();
  await pg.waitForFunction(() => window.__sv.modeller.active && window.__sv.modeller.returnTo, null, { timeout: 30000 });
  await idle(pg);
  if (await pg.$("#t-features")) await pg.click("#t-features").catch(() => {});
}
async function back() {
  await pg.click('#mc-ret [data-a="ret"]');
  await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 30000 });
  await pg.waitForTimeout(2500); await idle(pg);
}
const pinOff = tfs => ({ axis: Math.hypot(tfs[1][3] - 25, tfs[1][7]), top: tfs[1][11] + 60 * tfs[1][10] - 20 });

// R-H1/R-H2: parts by clicks, mates by clicking their faces.
await plateAndPin(pg);
await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, CYL), "concentric");
await mate(await faceSpot(pg, 1, TOP), await faceSpot(pg, 0, TOP), "coincident");
const d0 = await asmDoc(), o0 = pinOff(d0.tfs);
check("R-H2", d0.mates.length === 2 && d0.mates.every(m => m.g) && o0.axis < 1e-3 && Math.abs(o0.top) < 1e-3,
  "two mates by clicks: the pin in the hole, flush; each reference remembers where its face is", { mates: d0.mates, o0 }, await snap(pg, "mated"));

// R-H3: Open part on the plate, the circle deleted and drawn again (a new curve id renames the hole wall).
await openPart("Part2");
const row = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.name === "Extrude1")?.id);
await pg.locator(`#mc-tree .ft-row[data-id="${row}"]`).click({ button: "right" });
await pg.waitForTimeout(200);
await pg.locator("#mc-menu button").filter({ hasText: /^Edit sketch/ }).first().click();
await pg.waitForTimeout(1000);
const before = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t === "circle").map(e => e.id));
await skTool(pg, "select");
await clickAt(pg, await screenOf(pg, [25, -10, 0])); await pg.waitForTimeout(200);
await pg.keyboard.press("Delete"); await pg.waitForTimeout(300);
await skTool(pg, "circle");
await clickAt(pg, await screenOf(pg, [25, 0, 0]));
await clickAt(pg, await screenOf(pg, [35, 0, 0]));
await pg.keyboard.press("Escape");
const after = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t === "circle").map(e => e.id));
await snap(pg, "circle-redrawn");
await ok(); await idle(pg);
await back();
const d1 = await asmDoc(), o1 = pinOff(d1.tfs), bad1 = await badMates(), t1 = await toasts();
check("R-H3", before.length === 1 && after.length === 1 && before[0] !== after[0] && d0.mates[0].b !== d1.mates[0].b && !bad1.length
  && o1.axis < 0.05 && Math.abs(o1.top) < 1e-3 && t1.some(t => /Mates found their faces again/.test(t)),
  "circle deleted and drawn again: the hole wall has a new name; back in the assembly the concentric mate takes it, nothing red, a toast says so",
  { before, after, was: d0.mates[0].b, now: d1.mates[0].b, o1, bad1, t1 }, await snap(pg, "after-redraw"));

// R-H4: a size change in the part (plate 20 → 30 thick): the pin follows the top, no mate error.
await openPart("Part2");
await pg.locator('#mc-tree .ft-row:not([data-id^="body:"])').filter({ hasText: "Extrude1" }).first().dblclick();
const dp = await pg.waitForSelector('#mc-pm input[data-num="depth"]', { timeout: 10000 });
await dp.fill("30"); await dp.press("Enter"); await idle(pg);
await ok();
await back();
const d2 = await asmDoc(), bad2 = await badMates(), top2 = d2.tfs[1][11] + 60 * d2.tfs[1][10];
check("R-H4", !bad2.length && Math.abs(top2 - 30) < 1e-3 && !pg.errors.length, "plate made 30 thick: the pin stays flush with the new top, no mate red",
  { top2, bad2, errors: pg.errors.slice(0, 3) }, await snap(pg, "thicker"));

await finish(browser, pg);
