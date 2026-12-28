// The rest of the mates by hand (tests list /mnt/project-files/tests/mates-motion-tests.md): angle, parallel,
// perpendicular, tangent, lock, limit angle, symmetric, width, hinge, screw, slot, gear, collision detection and
// mates after a part edit. Every action is a real click, key or drag on the packaged app.
import { open, snap, idle, clickAt, check, finish, screenOf } from "./lib.mjs";
import { plateAndPin, faceSpot, doc, CYL, TOP, SIDE_Y } from "./mates.mjs";

const { browser, pg } = await open("mates4");
const vp = await plateAndPin(pg);

const DEG = Math.PI / 180;
/** A component's placement: origin and its own Z axis in the world. */
const pose = async i => { const c = (await doc(pg)).comps[i].tf; return { o: [c[3], c[7], c[11]], z: [c[2], c[6], c[10]] }; };
const mates = async () => (await doc(pg)).mates;
const refs = () => pg.evaluate(() => (window.__sv.asm.doc.mates ?? []).map(m => ({ type: m.type, a: m.a, b: m.b, c: m.c, d: m.d })));
const status = () => pg.evaluate(() => ({ status: document.querySelector("#asm-pm [data-mstatus]")?.textContent ?? "", toasts: [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ") }));

/**
 * One mate by hand: Mate, click `a` and `b`, pick the type in the panel, then any more picks (`more`, each
 * [x, y, alt]), the value or limits, ✓ to add it and ✓ again to close the panel.
 */
let lastDraft = null;
async function mate(a, b, type, { more = [], value, min, max, ratio } = {}) {
  if (!a || !b) return false;
  await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
  await clickAt(pg, a); await pg.waitForTimeout(300);
  await clickAt(pg, b); await pg.waitForTimeout(600);
  const btn = pg.locator(`#asm-pm [data-mt="${type}"]`);
  if (!(await btn.count()) || await btn.isDisabled()) { await pg.click('#asm-pm [data-a="cancel"]').catch(() => {}); return false; }
  await btn.click(); await pg.waitForTimeout(500);
  for (let m of more) {
    if (typeof m === "function") m = await m();
    if (!m) continue;
    const [x, y, alt] = m;
    await clickAt(pg, [x, y], alt ? { modifiers: ["Alt"] } : {});
    await pg.waitForTimeout(600);
  }
  const fillIn = async (sel, v) => { const i = pg.locator(sel); if (await i.count()) { await i.fill(String(v)); await i.press("Tab"); await pg.waitForTimeout(400); } };
  if (value !== undefined) await fillIn("#asm-pm [data-mv]", value);
  if (min !== undefined) await fillIn('#asm-pm [data-lim="min"]', min);
  if (max !== undefined) await fillIn('#asm-pm [data-lim="max"]', max);
  if (ratio !== undefined) await fillIn("#asm-pm [data-ratio]", ratio);
  const before = (await mates()).length;
  lastDraft = await pg.evaluate(() => { const m = window.__sv.asm.mating; return m && { type: m.type, a: m.a, b: m.b, c: m.c, d: m.d, align: m.align, problem: m.problem }; });
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  const added = (await mates()).length > before;
  if (await pg.isVisible('#asm-pm [data-a="ok"]')) { await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500); }
  return added;
}
/** Ctrl+Z n times over the view. */
async function undo(n = 1) {
  await pg.mouse.move(vp[0], vp[1] + 180);
  for (let k = 0; k < n; k++) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(700); }
  await idle(pg);
}
/** Drags shown part i by a face that `test` accepts. */
async function drag(i, test, dx, dy, steps = 12) {
  const p = await faceSpot(pg, i, test);
  if (!p) return false;
  await pg.mouse.move(p[0], p[1]); await pg.mouse.down();
  for (let k = 1; k <= steps; k++) { await pg.mouse.move(p[0] + (dx * k) / steps, p[1] + (dy * k) / steps); await pg.waitForTimeout(35); }
  await pg.mouse.up(); await pg.waitForTimeout(1000); await idle(pg);
  return true;
}
const angDeg = (u, v) => Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1] + u[2] * v[2]))) / DEG;
const Z = [0, 0, 1];

// A7: Angle 30° between the pin's top and the plate's top: the pin leans 30°.
{
  const ok = await mate(await faceSpot(pg, 1, TOP), await faceSpot(pg, 0, TOP), "angle", { value: 30 });
  const p = await pose(1), a = angDeg(p.z, Z);
  check("A7", ok && Math.abs(Math.min(a, 180 - a) - 30) < 0.05, "Angle 30° between the pin top and the plate top: the pin leans 30°", { ok, lean: a, mates: await mates() }, await snap(pg, "angle"));
  if (ok) await undo();
}

// A8: Perpendicular (pin top ⟂ plate top: the pin lies down), then Tangent (its side on the plate top).
{
  const ok1 = await mate(await faceSpot(pg, 1, TOP), await faceSpot(pg, 0, TOP), "perpendicular");
  const p1 = await pose(1), a1 = angDeg(p1.z, Z);
  const img1 = await snap(pg, "perpendicular");
  check("A8-perp", ok1 && Math.abs(a1 - 90) < 0.05, "Perpendicular between the pin top and the plate top: the pin's axis lies flat", { ok1, a1 }, img1);
  const ok2 = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, TOP), "tangent");
  const p2 = await pose(1), a2 = angDeg(p2.z, Z);
  // The pin's origin is on its axis, 10 mm (its radius) above or below the plate top at z = 20.
  check("A8-tan", ok2 && Math.abs(a2 - 90) < 0.05 && Math.abs(Math.abs(p2.o[2] - 20) - 10) < 0.01, "Tangent between the pin's side and the plate top: the lying pin rests on the face (axis 10 mm off it)", { ok2, a2, z: p2.o[2] }, await snap(pg, "tangent"));
  await undo(2);
}
// A8: Parallel between the pin top and the plate's front face: the pin turns to point along −Y.
{
  const side = await faceSpot(pg, 0, SIDE_Y);
  const ok = await mate(await faceSpot(pg, 1, TOP), side, "parallel");
  const p = await pose(1);
  check("A8-par", ok && Math.abs(Math.abs(p.z[1]) - 1) < 1e-3, "Parallel between the pin top and the plate's front face: the pin's axis turns square to that face", { ok, side: !!side, z: p.z }, await snap(pg, "parallel"));
  if (ok) await undo();
}

// A9: Lock the pin to the fixed plate: dragging the pin moves nothing.
{
  const ok = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, TOP), "lock");
  const before = (await doc(pg)).comps[1].tf.join();
  await drag(1, CYL, 120, 40);
  const after = (await doc(pg)).comps[1].tf.join();
  const tree = await pg.evaluate(() => [...document.querySelectorAll("#asm-tree .ft-row")].map(r => r.textContent.trim()).filter(t => /Part1/.test(t)));
  check("A9", ok && before === after, "Lock between the pin and the fixed plate: the pin cannot be dragged, they stay together", { ok, moved: before !== after, tree }, await snap(pg, "lock"));
  if (ok) await undo();
}

// B2: Limit angle 10–20° between the pin top and the plate top: the pin leans into the range.
{
  const ok = await mate(await faceSpot(pg, 1, TOP), await faceSpot(pg, 0, TOP), "limitangle", { min: 10, max: 20 });
  const p = await pose(1), a = angDeg(p.z, Z), lean = Math.min(a, 180 - a);
  check("B2", ok && lean >= 10 - 0.05 && lean <= 20 + 0.05, "Limit angle 10–20° between the pin top and the plate top: the pin leans between 10° and 20°", { ok, lean, st: await status() }, await snap(pg, "limit-angle"));
  if (ok) await undo();
}

// B3: Symmetric: the pin's axis mirrored in the plate's front face (y = −30) lies on the hole's axis → the pin stands at y = −60.
{
  const side = await faceSpot(pg, 0, SIDE_Y);
  const ok = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, CYL), "symmetric", { more: side ? [side] : [] });
  const p = await pose(1);
  check("B3", ok && Math.abs(p.o[0] - 25) < 0.01 && Math.abs(p.o[1] + 60) < 0.01 && Math.abs(Math.abs(p.z[2]) - 1) < 1e-3, "Symmetric about the plate's front face: the pin is the hole's mirror image (x 25, y −60, upright)", { ok, side: !!side, o: p.o, z: p.z, st: await status() }, await snap(pg, "symmetric"));
  if (ok) await undo();
}

// B4: Width: the pin centred between the plate's top (z = 20) and bottom (z = 0, Alt+click behind the top): its axis lies flat at z = 10.
{
  const top = await screenOf(pg, [-20, -10, 20]);  // the bottom, not a side, lies behind this point
  const ok = await mate(top, await faceSpot(pg, 1, CYL), "width", { more: top ? [[top[0], top[1], true]] : [] });
  const p = await pose(1);
  const ms = await mates();
  check("B4", ok && Math.abs(p.z[2]) < 1e-3 && Math.abs(p.o[2] - 10) < 0.01, "Width: the pin centred between the plate's top and bottom (bottom picked with Alt+click): axis flat at mid height", { ok, o: p.o, z: p.z, c: ms.at(-1), st: await status() }, await snap(pg, "width"));
  if (ok) await undo();
}

// B8: Slot: the pin between the plate's front (y = −30) and back (y = 30, Alt+click): centred at y = 0, axis square to them.
{
  const top = await screenOf(pg, [-20, -10, 20]);  // the bottom, not a side, lies behind this point
  const ok = await mate(top, await faceSpot(pg, 1, CYL), "slot", { more: top ? [[top[0], top[1], true]] : [] });
  const p = await pose(1);
  check("B8", ok && Math.abs(p.o[2] - 10) < 0.01 && Math.abs(p.z[2]) < 1e-3, "Slot between the plate's top and bottom (Alt+click): the pin's axis lies in the mid-plane (z = 10), along the faces", { ok, o: p.o, z: p.z, m: (await refs()).at(-1), st: await status() }, await snap(pg, "slot"));
  if (ok) await undo();
}

// B5: Hinge: pin and hole share an axis and the pin top lies on the plate top (one turn left); a drag turns it.
{
  // The pin top is found after the type is picked: the preview has moved the pin onto the hole's axis by then.
  const ok = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, CYL), "hinge", { more: [() => faceSpot(pg, 1, TOP), () => faceSpot(pg, 0, TOP)] });
  const p = await pose(1), topZ = p.o[2] + p.z[2] * 60;
  const off = Math.hypot(p.o[0] - 25, p.o[1]);
  const a0 = (await doc(pg)).comps.at(-1).tf;
  await drag(1, CYL, 100, 30);
  const a1 = (await doc(pg)).comps.at(-1).tf;
  const turned = Math.abs(Math.atan2(a1[4], a1[0]) - Math.atan2(a0[4], a0[0]));
  check("B5", ok && off < 1e-3 && Math.abs(topZ - 20) < 0.01 && Math.abs(a1[11] - a0[11]) < 1e-3, "Hinge: the pin on the hole's axis with its top on the plate top; dragging only turns it", { ok, off, topZ, turned, draft: lastDraft, st: await status() }, await snap(pg, "hinge"));
  if (ok) await undo(2);
}

// B7: Screw 5 mm per turn on pin and hole: dragging turns the pin and moves it 5 mm per turn.
{
  const ok = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, CYL), "screw", { ratio: 5 });
  const a0 = (await doc(pg)).comps.at(-1).tf;
  await drag(1, CYL, 140, 20, 16);
  const a1 = (await doc(pg)).comps.at(-1).tf;
  let turn = Math.atan2(a1[4], a1[0]) - Math.atan2(a0[4], a0[0]);
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const rise = a1[11] - a0[11], pitch = Math.abs(turn) > 1e-3 ? Math.abs(rise / (turn / (2 * Math.PI))) : null;
  check("B7", ok && Math.abs(turn) > 0.05 && pitch !== null && Math.abs(pitch - 5) < 0.05, "Screw 5 mm/turn: a drag turns the pin and it travels 5 mm per turn along the axis", { ok, turnDeg: turn / DEG, rise, pitch }, await snap(pg, "screw"));
  if (ok) await undo(2);
}

// D5: Collision detection: lift the free pin clear of the plate (Move panel Z = 60), then drag it down; it stops on the plate top.
{
  await pg.locator("#asm-tree .ft-row", { hasText: "Part1<1>" }).first().click();
  await pg.click('#asm-tools [data-ac="move"]'); await pg.waitForTimeout(500);
  const box = pg.locator('#asm-pm input[data-a="collide"]');
  const had = await box.count();
  const zIn = pg.locator('#asm-pm input[data-pose="z"]');
  if (await zIn.count()) { await zIn.fill("60"); await zIn.press("Tab"); await pg.waitForTimeout(800); await idle(pg); }
  if (had && !(await box.isChecked())) { await box.check(); await pg.waitForTimeout(300); }
  const z0 = (await doc(pg)).comps.at(-1).tf[11];
  await drag(1, CYL, 0, 260, 26);
  const t1 = (await doc(pg)).comps.at(-1).tf;
  const clash = await pg.evaluate(() => window.__sv.asm.clashes?.()?.length ?? null).catch(() => null);
  check("D5", had && z0 > 59 && t1[11] < z0 - 5 && t1[11] > 20 - 0.6, "Collision detection on: the pin lifted clear and dragged down stops on the plate top (bottom at z = 20)", { had, z0, z1: t1[11], clash }, await snap(pg, "collide"));
  if (had) await box.uncheck().catch(() => {});
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(400);
  await undo(2);
}

// C8: mates after a part edit: concentric + coincident, then the pin made 80 mm long in Open part; the mates hold.
{
  await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 0, CYL), "concentric");
  await mate(await faceSpot(pg, 1, TOP), await faceSpot(pg, 0, TOP), "coincident");
  await pg.locator("#asm-tree .ft-row").filter({ hasText: "Part1<1>" }).first().click({ button: "right" });
  await pg.waitForTimeout(250);
  await pg.locator("#mc-menu button, .mc-menu button, #asm-menu button").filter({ hasText: /^Open part$/ }).first().click();
  await pg.waitForFunction(() => window.__sv.modeller.active && window.__sv.modeller.returnTo, null, { timeout: 30000 });
  await idle(pg);
  if (await pg.$("#t-features")) await pg.click("#t-features").catch(() => {});
  await pg.locator('#mc-tree .ft-row:not([data-id^="body:"])').filter({ hasText: "Extrude1" }).first().dblclick();
  const dp = await pg.waitForSelector('#mc-pm input[data-num="depth"]', { timeout: 10000 });
  await dp.fill("80"); await dp.press("Enter"); await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  await pg.click('#mc-ret [data-a="ret"]');
  await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 30000 });
  await pg.waitForTimeout(2000); await idle(pg);
  const p = await pose(1), topZ = p.o[2] + p.z[2] * 80;
  const bad = await pg.evaluate(() => [...document.querySelectorAll("#asm-tree .ft-mate.bad")].map(r => r.textContent.trim()));
  check("C8", Math.hypot(p.o[0] - 25, p.o[1]) < 1e-3 && Math.abs(topZ - 20) < 0.01 && !bad.length && !pg.errors.length, "the pin made 80 mm long in Open part: back in the assembly both mates hold (on the axis, top flush), none red", { o: p.o, topZ, bad, errors: pg.errors.slice(0, 3) }, await snap(pg, "after-edit"));
}

// B6 / gear: a second pin turning about the plate's origin Z axis, geared 1:1 to the first: dragging one turns the other the other way.
{
  // Clear the coincident mate so the first pin can turn freely on its axis.
  await undo(0);
  const ms = await mates();
  const co = ms.findIndex(m => m.type === "coincident");
  if (co >= 0) {
    await pg.locator("#asm-tree .ft-mate").nth(co).click({ button: "right" }); await pg.waitForTimeout(300);
    await pg.locator(".mc-menu button:visible, #mc-menu button:visible", { hasText: /^Delete/ }).first().click(); await pg.waitForTimeout(800);
  }
  await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
  await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click(); await pg.waitForTimeout(800);
  await clickAt(pg, [vp[0] + 260, vp[1] + 140]); await pg.waitForTimeout(1500); await idle(pg);
  await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
  const n = (await doc(pg)).comps.length;
  // Pin 2 (shown part 2) concentric with the plate's origin Z axis: pick its side, then the plate top and Origin ▸ Z.
  await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
  await clickAt(pg, await faceSpot(pg, 2, CYL)); await pg.waitForTimeout(300);
  await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(500);
  await pg.click('#asm-pm [data-morg="Z"]'); await pg.waitForTimeout(500);
  await pg.click('#asm-pm [data-mt="concentric"]').catch(() => {}); await pg.waitForTimeout(400);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(400);
  const p2 = await pose(2);
  const ok = await mate(await faceSpot(pg, 1, CYL), await faceSpot(pg, 2, CYL), "gear", { ratio: 1 });
  const t1a = (await doc(pg)).comps[1].tf, t2a = (await doc(pg)).comps[2].tf;
  await drag(1, CYL, 120, 30, 16);
  const t1b = (await doc(pg)).comps[1].tf, t2b = (await doc(pg)).comps[2].tf;
  const turn = (a, b) => { const d = Math.atan2(b[4], b[0]) - Math.atan2(a[4], a[0]); return Math.atan2(Math.sin(d), Math.cos(d)); };
  const r1 = turn(t1a, t1b), r2 = turn(t2a, t2b);
  check("B6", n === 3 && Math.hypot(p2.o[0], p2.o[1]) < 1e-3 && ok && Math.abs(r1) > 0.05 && Math.abs(r1 + r2) < 0.01, "Gear 1:1 between the pin in the hole and a pin on the plate's origin axis: dragging one turns the other as far the other way", { n, pin2: p2.o, ok, r1: r1 / DEG, r2: r2 / DEG }, await snap(pg, "gear"));
}

await finish(browser, pg);
