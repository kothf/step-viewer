// Modelled thread on a shaft with a shoulder (Andrey 2026-12-08: it showed "Kernel error: 19032712"): the thread
// runs from the free end up to the shoulder, the groove has the M10 × 1.5 volume, and no kernel number is on screen.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, skTool } from "./lib.mjs";
import { editRow } from "./smwlib.mjs";
const { browser, pg } = await open("threadshaft");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last();
  return { v: l?.props?.volume, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message), thread: m.store.doc.features.find(f => f.type === "thread") ?? null, text: document.querySelector("#tab-features").textContent };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const disc = async (r, depth) => {
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300); await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
  await skTool(pg, "circle");
  await clickAt(pg, await P(0, 0, 0)); await clickAt(pg, await P(r, 0, 0)); await pg.keyboard.press("Escape");
  await pg.click("#mc-ok"); await idle(pg);
  await cmd(pg, "Extrude"); await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill(String(depth)); await dp.press("Enter"); await idle(pg);
  await ok();
  await pg.keyboard.press("Escape");
};
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
await disc(5, 60);
await disc(7, 3);
await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
let S = await st();
const v0 = S.v;
check("TS1", Math.abs(v0 - (Math.PI * 25 * 57 + Math.PI * 49 * 3)) < 5 && !S.bad?.length, "a 60 mm shaft Ø 10 with a Ø 14 shoulder at one end", { v: v0, bad: S.bad });
// Thread: the rim of the free end, M10, up to the end of the cylinder, modelled.
await cmd(pg, "Cosmetic thread"); await pg.waitForTimeout(600);
const eye = await pg.evaluate(() => { const c = window.__sv.viewer.camera, t = window.__sv.viewer.controls.target; return Math.atan2(c.position.y - t.y, c.position.x - t.x); });
await clickAt(pg, await P(5 * Math.cos(eye), 5 * Math.sin(eye), 60));
await idle(pg);
const picked = await pg.evaluate(() => !!window.__sv.model.mode().draft?.edge);
await pg.check('#mc-pm input[data-k="modelled"]');
await pg.waitForTimeout(300);
const img1 = await snap(pg, "thread-panel");
const draft = await pg.evaluate(() => structuredClone(window.__sv.model.mode().draft));
check("TS2", picked && draft?.modelled && draft?.upToEnd !== false, "the free end's rim is picked and Modelled (helical) thread is on", { draft }, img1);
await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden, null, { timeout: 180000 });
const t0 = Date.now();
await ok();
await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden && window.__sv.model.last().statuses.length === 5, null, { timeout: 180000 });
const took = (Date.now() - t0) / 1000;
S = await st();
const img2 = await snap(pg, "threaded");
const P_ = S.thread?.pitch ?? 1.5, removed = v0 - S.v;
check("TS3", !S.bad?.length && removed > 7.54 * 57 * 0.9 && removed < 7.54 * 57 * 1.1, "the groove is cut from the free end up to the shoulder (about 7.54 mm³ per mm of M10 × 1.5)", { removed, want: 7.54 * 57, pitch: P_, size: S.thread?.size, bad: S.bad }, img2);
check("TS4", !/Kernel error|\d{6,}/.test(S.text), "no kernel error number in the Features tab", { text: S.text.slice(0, 200) });
// 1.919: the 38 turns are built from repeated cells (it took 11 to 12 s of kernel time for 100 mm before; here the whole rebuild is timed).
check("TS5", took < 20, "the 57 mm thread is rebuilt in a few seconds", { seconds: took });
// End chamfer as on a real screw: tick the box, the size field appears with 1 mm for a 1.5 pitch, OK cuts a cone at the free end only.
const v1 = S.v;
await editRow(pg, "Thread");
await pg.waitForSelector('#mc-pm input[data-k="threadChamfer"]');
const before = await pg.evaluate(() => !!document.querySelector('#mc-pm input[data-num="chamfer"]'));
await pg.check('#mc-pm input[data-k="threadChamfer"]');
await pg.waitForSelector('#mc-pm input[data-num="chamfer"]');
const size = await pg.evaluate(() => parseFloat(document.querySelector('#mc-pm input[data-num="chamfer"]').value));
const img3 = await snap(pg, "chamfer-panel");
check("TS6", !before && Math.abs(size - 1) < 1e-6, "Chamfer the thread ends shows a size field, 1 mm for the 1.5 mm pitch", { before, size }, img3);
await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden, null, { timeout: 180000 });
await ok();
await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden && window.__sv.model.last().statuses.length === 5 && window.__sv.model.store.doc.features.at(-1).chamfer, null, { timeout: 180000 });
await idle(pg);
S = await st();
await pg.keyboard.press("Escape");
const img4 = await snap(pg, "chamfered");
check("TS7", !S.bad?.length && v1 - S.v > 5 && v1 - S.v < 14.7, "the free end gets a 45° chamfer (a ring of up to 14.7 mm³), the shoulder end none", { more: v1 - S.v, bad: S.bad }, img4);
// A chamfer larger than the thread's radius is refused with a plain message.
await editRow(pg, "Thread");
const cf = await pg.waitForSelector('#mc-pm input[data-num="chamfer"]');
await cf.fill("6"); await cf.press("Tab");
await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden, null, { timeout: 180000 });
await idle(pg); await pg.waitForTimeout(800);
const refused = await pg.evaluate(() => ({ panel: document.querySelector("#mc-pm").textContent, errors: document.querySelector("#mc-errors")?.textContent ?? "", toasts: [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ") }));
const img5 = await snap(pg, "chamfer-too-large");
check("TS8", /too large/.test(refused.panel + refused.errors + refused.toasts) && !/\d{6,}/.test(refused.panel + refused.errors + refused.toasts), "a 6 mm chamfer on M10 says it is too large for the thread", refused, img5);
await pg.keyboard.press("Escape");
await finish(browser, pg);
