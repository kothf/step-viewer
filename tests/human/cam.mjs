// Cam follower and profile centre by hand (FRS-mechanisms MM2, tests AT-MM2-…): each made with real clicks in the
// Mate panel of the packaged app.
import { open, snap, idle, clickAt, check, finish } from "./lib.mjs";
import { plateAndPin, faceSpot, CYL, TOP } from "./mates.mjs";

const draft = pg => pg.evaluate(() => { const m = window.__sv.asm.mating; return m && { type: m.type, a: m.a?.face, b: m.b?.face, value: m.value, flip: m.flip, lockRot: m.lockRot, problem: m.problem }; });
const offered = pg => pg.evaluate(() => [...document.querySelectorAll("#asm-pm [data-mt]")].filter(b => !b.disabled).map(b => b.dataset.mt));
const mates = pg => pg.evaluate(() => (window.__sv.asm.doc.mates ?? []).map(m => ({ type: m.type, a: m.a.face, b: m.b.face, value: m.value, flip: m.flip, lockRot: m.lockRot })));

async function mate(pg, a, b, type, before) {
  await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
  await clickAt(pg, a); await pg.waitForTimeout(400);
  await clickAt(pg, b); await pg.waitForTimeout(700);
  const types = await offered(pg);
  if (!types.includes(type)) { await pg.click('#asm-pm [data-a="cancel"]').catch(() => {}); return { on: false, types }; }
  await pg.click(`#asm-pm [data-mt="${type}"]`); await pg.waitForTimeout(500);
  if (before) await before();
  const d = await draft(pg);
  const text = await pg.evaluate(() => document.querySelector("#asm-pm")?.innerText ?? "");
  const img = await snap(pg, `mate-${type}`);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  if (await pg.isVisible('#asm-pm [data-a="ok"]')) { await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500); }
  return { on: true, types, d, text, img };
}
async function undo(pg, vp) {
  await pg.mouse.move(vp[0], vp[1] + 180);
  await pg.keyboard.press("Control+z"); await pg.waitForTimeout(900); await idle(pg);
}

const { browser, pg } = await open("cam");
const vp = await plateAndPin(pg);

// CAM-1: the pin's cylinder (the cam) and the plate's hole (a follower axis): Cam follower, stored as a cam profile.
{
  const pc = await faceSpot(pg, 1, CYL), hc = await faceSpot(pg, 0, CYL);
  const r = pc && hc ? await mate(pg, pc, hc, "cam") : { on: false };
  const m = (await mates(pg)).at(-1);
  check("CAM-1", r.on && m?.type === "cam" && /^@c:/.test(m.a + m.b) && !r.d?.problem && /Cam profile/.test(r.text ?? ""),
    "Cam follower is offered for a cylinder and an axis, and keeps the cylinder as a cam profile", { types: r.types, draft: r.d, mate: m }, r.img);
  if (m?.type === "cam") await undo(pg, vp);
}

// CAM-2: the pin's top face and the plate's top face: Profile centre with a 5 mm offset and Lock rotation.
{
  const pt = await faceSpot(pg, 1, TOP), lt = await faceSpot(pg, 0, TOP);
  const r = pt && lt ? await mate(pg, pt, lt, "pcentre", async () => {
    const v = pg.locator("#asm-pm [data-mv]");
    if (await v.count()) { await v.fill("5"); await v.press("Tab"); await pg.waitForTimeout(500); }
    const lock = pg.locator('#asm-pm [data-a="lockrot"]');
    if (await lock.count() && !(await lock.isChecked())) { await lock.check(); await pg.waitForTimeout(500); }
  }) : { on: false };
  const m = (await mates(pg)).at(-1);
  const bad = await pg.evaluate(() => window.__sv.asm.solveBad?.() ?? []);
  check("CAM-2", r.on && m?.type === "pcentre" && Math.abs(Math.abs(m.value ?? 0) - 5) < 1e-6 && m.lockRot === true && !bad.length,
    "Profile centre centres two faces, keeps the typed offset and locks the rotation", { types: r.types, draft: r.d, mate: m, bad }, r.img);
}

check("CAM-0", pg.errors.length === 0, "no errors in the console", pg.errors.slice(0, 5));
await finish(browser, pg);
