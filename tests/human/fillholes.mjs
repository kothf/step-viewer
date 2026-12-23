// Matching holes (FR-ASM-031) by hand: a plate with three equal holes, a pin mated into one of them with real
// clicks. The offer must wait until the pin is held (axis + depth), show previews in the other two holes,
// let a preview be clicked off, add the rest as one undo step, and keep quiet after No (Esc).
import { open, snap, idle, clickAt, check, finish, screenOf, cmd } from "./lib.mjs";
import { makePart, faceSpot, doc, CYL, TOP } from "./mates.mjs";

/** Plate 120 × 40 × 10 with three Ø20 holes at x = −40, 0, 40, all made in one sketch and one extrude. */
async function plate3(pg) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-60, -20, 0]));
  await clickAt(pg, await screenOf(pg, [60, 20, 0]));
  await pg.keyboard.press("Escape");
  for (const x of [-40, 0, 40]) {
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, [x, 0, 0]));
    await clickAt(pg, await screenOf(pg, [x + 10, 0, 0]));
    await pg.keyboard.press("Escape");
  }
  await pg.click('#mc-tools [data-c="extrude"]');
  await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill("10"); await dp.press("Enter");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
}

const bar = pg => pg.evaluate(() => {
  const b = document.getElementById("asm-fillbar");
  if (!b || b.hidden || !b.offsetParent) return null;
  return { text: b.querySelector(".fb-t")?.textContent, hint: b.querySelector(".fb-h")?.textContent, add: b.querySelector("[data-fb=add]")?.textContent, focusIn: b.contains(document.activeElement) };
});
/** A screen point over preview i (found with the controller's own hit test, as the pointer would). */
const ghostSpot = (pg, i) => pg.evaluate(i => {
  const a = window.__sv.asm, r = window.__sv.viewer.renderer.domElement.getBoundingClientRect();
  for (let n = 16; n <= 96; n *= 2)
    for (let u = 1; u < n; u++) for (let v = 1; v < n; v++) {
      const x = r.left + (u / n) * r.width, y = r.top + (v / n) * r.height;
      if (a.fillAt(x, y) === i) return [x, y];
    }
  return null;
}, i);

const { browser, pg } = await open("fillholes");
await makePart(pg, { r: 10, depth: 30 });   // pin Ø20 × 30
await plate3(pg);
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await clickAt(pg, [vp[0] - 260, vp[1] - 140]);
await pg.waitForTimeout(1500);
await idle(pg);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f");
await pg.waitForTimeout(900);
const d0 = await doc(pg);
check("FH-0", d0.comps.length === 2, "a fixed plate with three holes and a floating pin", d0.comps.map(c => c.name), await snap(pg, "setup"));

// FH-1: Concentric alone does not offer anything: the pin could still slide out of the hole.
await pg.click('#asm-tools [data-ac="mate"]');
await pg.waitForTimeout(400);
await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, CYL)); await pg.waitForTimeout(800);
await pg.click('#asm-matebar [data-mb="ok"]');
await pg.waitForTimeout(1200); await idle(pg);
const b1 = await bar(pg);
check("FH-1", !b1 && (await doc(pg)).mates.length === 1, "after the axis mate alone no offer shows", b1, await snap(pg, "concentric-only"));

// FH-2: Coincident pin top on plate top: now the pin is held, and the bar offers the two other holes.
const pt = await faceSpot(pg, 1, TOP), lt = await faceSpot(pg, 0, TOP);
await clickAt(pg, pt); await pg.waitForTimeout(300);
await clickAt(pg, lt); await pg.waitForTimeout(700);
if (await pg.evaluate(() => document.querySelector("#asm-matebar .on")?.dataset.mbt) !== "coincident") await pg.click('#asm-matebar [data-mbt="coincident"]').catch(() => {});
await pg.keyboard.press("Enter");
await pg.waitForTimeout(1500); await idle(pg);
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await pg.waitForTimeout(800);
const b2 = await bar(pg);
check("FH-2", b2 && /^2 more matching holes/.test(b2.text) && b2.add === "Add 2" && !b2.focusIn, "after the depth mate the bar offers 2 more matching holes, without taking the keyboard", b2, await snap(pg, "offer"));

// FH-3: click one preview: that hole is left out.
const g = await ghostSpot(pg, 1);
if (g) { await clickAt(pg, g); await pg.waitForTimeout(500); }
const b3 = await bar(pg);
check("FH-3", g && b3?.add === "Add 1", "clicking a preview leaves that hole out (Add 1)", { g, b3 }, await snap(pg, "one-off"));
// …and clicking it again puts it back.
if (g) { await clickAt(pg, g); await pg.waitForTimeout(500); }
const b3b = await bar(pg);
check("FH-3b", b3b?.add === "Add 2", "clicking it again puts the hole back (Add 2)", b3b);

// FH-4: Add: two more pins, each with its two mates, all at once; one Ctrl+Z takes them away.
await pg.click('#asm-fillbar [data-fb="add"]');
await pg.waitForTimeout(1500); await idle(pg);
const d4 = await doc(pg);
const xs = d4.comps.filter(c => !c.fixed).map(c => Math.round(c.tf[3])).sort((a, b) => a - b);
check("FH-4", d4.comps.length === 4 && d4.mates.length === 6 && !(await bar(pg)) && new Set(xs).size === 3, "Add puts a pin in each other hole with its mates, the bar goes", { comps: d4.comps.map(c => c.name), xs, mates: d4.mates.length }, await snap(pg, "added"));
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(1500); await idle(pg);
const d5 = await doc(pg);
check("FH-5", d5.comps.length === 2 && d5.mates.length === 2, "one Ctrl+Z removes everything Add made", { comps: d5.comps.length, mates: d5.mates.length }, await snap(pg, "undone"));

// FH-6: a new depth mate offers again; Esc says No, and the same pin is not offered again.
await pg.click('#asm-tree .ft-mate >> nth=1', { button: "right" });
await pg.waitForTimeout(300);
const del = pg.locator(".mc-menu button:visible, #mc-menu button:visible", { hasText: /^Delete/ }).first();
if (await del.count()) { await del.click(); await pg.waitForTimeout(1200); await idle(pg); }
await pg.click('#asm-tools [data-ac="mate"]');
await pg.waitForTimeout(400);
await clickAt(pg, await faceSpot(pg, 1, TOP)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, TOP)); await pg.waitForTimeout(700);
if (await pg.evaluate(() => document.querySelector("#asm-matebar .on")?.dataset.mbt) !== "coincident") await pg.click('#asm-matebar [data-mbt="coincident"]').catch(() => {});
await pg.keyboard.press("Enter");
await pg.waitForTimeout(1500); await idle(pg);
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await pg.waitForTimeout(800);
const b6 = await bar(pg);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(500);
const b6b = await bar(pg);
check("FH-6", b6 && !b6b, "the offer comes back after a new depth mate, and Esc closes it", { b6, b6b }, await snap(pg, "esc"));
await finish(browser, pg);
