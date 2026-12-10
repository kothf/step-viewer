// Clearing selection boxes outside part feature panels (slice 2 of Andrey's 2026-12-10 ask): study items,
// assembly mates and component patterns. Real clicks and keys; window.__sv only read. Ids BX-1..BX-8.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, simCmd } from "./lib.mjs";
import { plateAndPin, faceSpot, CYL } from "./mates.mjs";
let { browser, pg } = await open("boxclear2");
const menu = () => pg.$$eval("#mc-menu:not([hidden]) button", els => els.map(e => e.textContent.trim()).filter(Boolean));
const END = [50, 0, 10], TOP = [0, 0, 20];

// Study items: a Fixed support with two faces.
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await simCmd(pg, "fixed");
await pg.waitForTimeout(400);
await clickAt(pg, await screenOf(pg, END)); await pg.waitForTimeout(250);
await clickAt(pg, await screenOf(pg, TOP)); await pg.waitForTimeout(250);
const faces = "#sim-pm .sim-faces";
const count = () => pg.evaluate(f => document.querySelector(f)?.textContent ?? null, faces);
const x1 = await pg.$(`${faces} + .pm-boxx`);
check("BX-1", (await count()) === "2 faces" && x1 && await x1.isVisible(), "the support's faces box shows a × once it holds faces", { faces: await count(), x: !!x1 }, await snap(pg, "sim-faces"));
await pg.locator(faces).click({ button: "right" });
await pg.waitForTimeout(200);
const items = await menu();
check("BX-2", items.some(t => /Clear selections/.test(t)) && items.filter(t => /^Remove Face \d from the list/.test(t)).length === 2, "right-click on the faces box: Clear selections and one Remove row per face", { items }, await snap(pg, "sim-menu"));
await pg.locator("#mc-menu button", { hasText: "Remove Face 1" }).first().click();
await idle(pg);
const one = await count();
await pg.locator(faces).focus();
await pg.keyboard.press("Delete");
await idle(pg);
const none = await count();
const focused = await pg.evaluate(f => document.activeElement?.matches(f), faces);
check("BX-3", one === "1 face" && /no face|click/i.test(none ?? "") && focused, "Remove takes one face out; Delete empties the box and it keeps the focus", { one, none, focused }, await snap(pg, "sim-cleared"));
const oldClear = await pg.$('#sim-pm [data-k="clear"]');
check("BX-4", !oldClear, "the separate Clear button under the box is gone (the box itself clears)", { oldClear: !!oldClear });
await finish(browser, pg).catch(() => {});

// Mates: both boxes clear; clearing the first moves the second up.
({ browser, pg } = await open("boxclear2-asm"));
await plateAndPin(pg);
await pg.click('#asm-tools [data-ac="mate"]');
await pg.waitForTimeout(400);
await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, CYL)); await pg.waitForTimeout(800);
const boxes = () => pg.evaluate(() => ({ a: document.querySelector('#asm-pm .pm-box[data-a="sa"]')?.textContent.trim(), b: document.querySelector('#asm-pm .pm-box[data-a="sb"]')?.textContent.trim(), xs: document.querySelectorAll("#asm-pm .pm-boxx").length }));
const m0 = await boxes();
check("BX-5", m0.a && m0.b && m0.xs >= 2, "both mate selections show a ×", m0, await snap(pg, "mate-boxes"));
await pg.click('#asm-pm .pm-box[data-a="sa"] + .pm-boxx');
await idle(pg);
const m1 = await boxes();
check("BX-6", m1.a === m0.b && (!m1.b || /^Click/.test(m1.b)), "× on the first selection drops it and the second moves up", { before: m0, after: m1 }, await snap(pg, "mate-cleared"));
await pg.locator('#asm-pm .pm-box[data-a="sa"]').focus();
await pg.keyboard.press("Shift+F10");
await pg.waitForTimeout(200);
const mItems = await menu();
check("BX-7", mItems.some(t => /Clear selections/.test(t)) && !mItems.some(t => /Pick with this box/.test(t)), "Shift+F10 on a mate box opens our menu (picks there go in order, so no Pick row)", { mItems });
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);
const stillMate = await pg.evaluate(() => document.querySelector("#asm-pm")?.dataset.id ?? null);
check("BX-8", !!(await pg.isVisible("#asm-pm")) && !(await pg.isVisible("#mc-menu")), "Esc closes the menu, the mate panel stays open", { stillMate });
await finish(browser, pg);
