// Contact in dynamic motion studies by hand (docs/FRS-mechanisms.md DY2): a block dropped 40 mm onto an equal fixed
// block. Contact from the dynamics bar, material pairs, typed restitution and friction, Calculate, the landing, the
// contact force, the touching points, a bounce, the Russian interface.
import { open, snap, clickAt, check, finish, makeBlock, idle } from "./lib.mjs";

const { browser, pg } = await open("dyncontact");
const errs = [];
pg.on("pageerror", e => errs.push(String(e)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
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
// The second block 40 mm above the first, typed in the Move panel.
const rows = await pg.$$("#asm-tree .ft-row[data-id]");
const comps = [];
for (const r of rows) if (/Block|Part|<\d+>/.test(await r.innerText())) comps.push(r);
await comps[comps.length - 1].click();
await pg.waitForTimeout(300);
await pg.click('#asm-tools [data-ac="move"]');
await pg.waitForSelector('#asm-pm input[data-pose="x"]');
for (const [k, v] of [["x", "0"], ["y", "0"], ["z", "60"], ["rx", "0"], ["ry", "0"], ["rz", "0"]]) {
  const i = await pg.$(`#asm-pm input[data-pose="${k}"]`);
  await i.fill(v); await i.press("Enter");
  await pg.waitForTimeout(500);
}
if (await pg.isVisible("#asm-pm [data-a=ok]")) await pg.click("#asm-pm [data-a=ok]");
await pg.waitForTimeout(1500);
await idle(pg);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f");
await pg.waitForTimeout(900);
const zOf = () => pg.evaluate(() => { const g = window.__sv.viewer.parts[1].group; g.updateMatrixWorld(true); return g.matrixWorld.elements[14]; });
const boxes = await pg.evaluate(() => window.__sv.viewer.parts.map(p => [p.data.bboxMin[2], p.data.bboxMax[2]].map(v => Math.round(v * 100) / 100)));
check("DC-1", boxes.length === 2 && Math.abs(boxes[1][0] - boxes[0][1] - 40) < 1e-6, "one block 40 mm above the other", boxes, await snap(pg, "blocks"));

await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);
await pg.selectOption('#motion select[data-mo="type"]', "dynamics"); await pg.waitForTimeout(500);
await pg.fill('#motion input[data-mo="duration"]', "0.5");
await pg.press('#motion input[data-mo="duration"]', "Enter");
await pg.waitForTimeout(300);
const dyn = () => pg.evaluate(() => window.__sv.motion.dyn.state());

// DC-2: Contact on the bar adds a contact set with a material pair and says how many pairs it checks.
await pg.click('#motion [data-dyn="add:contact"]'); await pg.waitForTimeout(500);
const panel = await pg.evaluate(() => ({
  mat: document.querySelector('#motion select[data-di="mat"]')?.selectedOptions[0]?.textContent,
  e: document.querySelector('#motion input[data-di="e"]')?.value,
  pairs: document.querySelector('#motion [data-dyn="pairs"]')?.textContent,
  all: document.querySelector('#motion input[data-di="all"]')?.checked,
  item: window.__sv.motion.study.dyn.items[0],
}));
check("DC-2", panel.item?.kind === "contact" && panel.mat === "Steel on steel" && panel.e === "0.6" && /: 1\./.test(panel.pairs ?? "") && panel.all,
  "Contact adds a contact set (steel on steel, all components, one pair checked)", panel, await snap(pg, "contact-panel"));

// DC-3: a kinetic friction above the static one is refused at the field.
const muk = pg.locator('#motion input[data-di="muk"]');
await muk.fill("2"); await muk.press("Enter"); await pg.waitForTimeout(300);
const refused = await pg.evaluate(() => { const i = document.querySelector('#motion input[data-di="muk"]'); return { inv: i?.getAttribute("aria-invalid"), msg: i?.title, muk: window.__sv.motion.study.dyn.items[0].muk }; });
check("DC-3", refused.inv === "true" && /above static/.test(refused.msg ?? "") && refused.muk === 0.57, "kinetic friction above static friction is refused with a reason", refused);
// Rubber on concrete from the list fills the values.
await pg.selectOption('#motion select[data-di="mat"]', "rubber"); await pg.waitForTimeout(400);
const rubber = await pg.evaluate(() => window.__sv.motion.study.dyn.items[0]);
// Restitution 0: the block lands and stays.
const e = pg.locator('#motion input[data-di="e"]');
await e.fill("0"); await e.press("Enter"); await pg.waitForTimeout(400);
const typed = await pg.evaluate(() => ({ item: window.__sv.motion.study.dyn.items[0], mat: document.querySelector('#motion select[data-di="mat"]')?.value }));
check("DC-4", rubber.e === 0.3 && rubber.mus === 1 && rubber.muk === 0.8 && typed.item.e === 0 && typed.item.mat === undefined && typed.mat === "",
  "a material pair fills restitution and friction; a typed value switches the list to Typed values", { rubber, typed });

// DC-5: the mass of the falling block, then Calculate.
await pg.click('#motion [data-dyn="summary"]'); await pg.waitForTimeout(300);
await pg.evaluate(() => { const d = document.querySelector("#motion details.mo-dyn-mass"); if (d) d.open = true; });
const massIn = pg.locator('#motion input[data-dyn="mass"]').last();
await massIn.fill("1"); await massIn.press("Enter"); await pg.waitForTimeout(400);
const calc = async () => {
  await pg.click('#motion [data-dyn="calc"]');
  await pg.waitForFunction(() => { const s = window.__sv.motion.dyn.state(); return s.state && s.state !== "running"; }, null, { timeout: 180000 }).catch(() => {});
  return dyn();
};
const t0 = Date.now(), s5 = await calc();
await pg.click('#motion [data-mo="end"]'); await pg.waitForTimeout(800);
const zEnd = await zOf();
check("DC-5", s5.state === "done" && Math.abs(zEnd + 40) < 0.2, "Calculate: the block falls and comes to rest on the other one", { state: s5.state, frames: s5.frames, zEnd, ms: Date.now() - t0 }, await snap(pg, "landed"));

// DC-6: the contact force at the end carries the block's weight; the touching points show.
const series = await pg.evaluate(() => [...document.querySelectorAll('#motion select[data-dyn="series"] option')].map(o => [o.value, o.textContent]));
const cf = series.find(s => /contact force/.test(s[1]));
if (cf) { await pg.selectOption('#motion select[data-dyn="series"]', cf[0]); await pg.waitForTimeout(400); }
const vals = cf ? await pg.evaluate(k => window.__sv.motion.dyn.values(k), cf[0]) : [];
const touch = await pg.evaluate(() => window.__sv.viewer.scene.children.some(x => x.isGroup && x.children.some(o => o.userData.dynTouch > 0)));
const last = vals[vals.length - 1];
check("DC-6", !!cf && Math.abs(last / 9.80665 - 1) < 0.03 && touch, "the Plot list offers the contact force (the weight, 9.8 N, at rest) and the touching points are drawn", { cf, last, touch }, await snap(pg, "contact-force"));

// DC-7: restitution 0.6 makes the block bounce; the results count the impacts.
await pg.click(`#motion .mo-name[data-dyn-item="${typed.item.id}"]`); await pg.waitForTimeout(300);
const e2 = pg.locator('#motion input[data-di="e"]');
await e2.fill("0.6"); await e2.press("Enter"); await pg.waitForTimeout(400);
await pg.click('#motion [data-dyn="summary"]'); await pg.waitForTimeout(300);
const s7 = await calc();
const zs = [];
for (let k = 0; k <= 50; k++) { await pg.evaluate(t => window.__sv.motion.seek(t), (k / 50) * 0.5); zs.push(await zOf()); }
const low = zs.findIndex((z, i) => i > 0 && i + 1 < zs.length && z <= zs[i - 1] && z < zs[i + 1]);
const up = low > 0 ? Math.max(...zs.slice(low)) + 40 : 0; // the group moves: −40 mm = resting on the other block
const line = await pg.$eval('#motion [data-dyn="contacts"]', el => el.textContent).catch(() => null);
check("DC-7", s7.state === "done" && s7.meta?.impacts >= 1 && up > 0.6 * 40 * 0.6 * 0.6 && up < 1.05 * 40 * 0.6 * 0.6 && Math.min(...zs) > -40.5 && /Impacts/.test(line ?? ""), "with restitution 0.6 the block bounces back up and the results count the impacts", { impacts: s7.meta?.impacts, up, line, zs: zs.map(z => Math.round(z * 10) / 10) }, await snap(pg, "bounce"));

// DC-8: the Russian interface: no English left in the contact panel and the results.
await pg.click("#lang-btn"); await pg.waitForTimeout(500);
const english = async () => pg.evaluate(() => {
  const m = document.querySelector("#motion"), out = [];
  const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { if (n.parentElement.closest('[translate="no"], svg')) continue; const t = n.textContent.trim().replace(/^Contact \d+(: )?/, ""); /* the item's own name, typed in English */ if (/[A-Za-z]{3,}/.test(t) && !/^(CSV|GIF|(\d+ )?fps|px|PTFE.*)$/.test(t)) out.push(t); }
  return out;
});
const ruRes = await english();
await pg.click(`#motion .mo-name[data-dyn-item="${typed.item.id}"]`); await pg.waitForTimeout(400);
const ruItem = await english();
check("DC-8", ruRes.length === 0 && ruItem.length === 0, "no English left in the contact panel and the results in Russian", { ruRes, ruItem }, await snap(pg, "ru"));
await pg.click("#lang-btn"); await pg.waitForTimeout(300);
check("DC-9", errs.length === 0, "no errors in the console", errs);
await finish(browser, pg);
