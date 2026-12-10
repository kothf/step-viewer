// Clearing selection boxes in feature panels (Andrey 2026-12-10: the Features box of a circular pattern held
// "Hole1" with no way to empty it). Real clicks and keys; window.__sv only read. Ids BC-1..BC-8.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("boxclear");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => { const md = window.__sv.model.mode(); return { mode: md.kind, draft: md.draft ? structuredClone(md.draft) : null, focus: md.focus }; });
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const cancel = async () => { if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const menu = () => pg.$$eval("#mc-menu:not([hidden]) button, #mc-menu:not([hidden]) [role=menuitem]", els => els.map(e => e.textContent.trim()).filter(Boolean));

await makeBlock(pg, 100, 60, 20);
await blank();
await cmd(pg, "Hole");
await pg.waitForTimeout(500);
await clickAt(pg, await P(30, 0, 20)); await idle(pg);
await clickAt(pg, await P(30, 0, 20)); await idle(pg);
if ((await st()).mode === "sketch") await ok();
await ok();
await blank();
const hole = await pg.evaluate(() => window.__sv.model.store.doc.features.at(-1).id);
await pg.locator(`#mc-tree .ft-row[data-id="${hole}"]`).click();
await cmd(pg, "Circular pattern");
await pg.waitForTimeout(600);
let S = await st();
const seeds = '#mc-pm .pm-box[data-focus="seeds"]';
const x1 = await pg.$(`${seeds} + .pm-boxx`);
const img1 = await snap(pg, "features-box");
check("BC-1", S.draft?.features?.length === 1 && x1 && await x1.isVisible(), "the Features box holding Hole1 shows a × to clear it", { features: S.draft?.features, x: !!x1 }, img1);
const xbox = await x1.boundingBox();
check("BC-1b", xbox && xbox.width >= 24 && xbox.height >= 24, "the × is at least 24 px", xbox);

// Right-click: our menu, never the browser's.
await pg.locator(seeds).click({ button: "right" });
await pg.waitForTimeout(200);
const items = await menu();
const img2 = await snap(pg, "box-menu");
check("BC-2", items.some(t => /Clear selections/.test(t)) && items.some(t => /Pick with this box/.test(t)), "right-click on the box shows Clear selections and Pick with this box", { items }, img2);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(150);

// × clears, the box keeps focus, the preview drops the copies.
await pg.click(`${seeds} + .pm-boxx`);
await idle(pg);
S = await st();
const focused = await pg.evaluate(() => document.activeElement?.matches('.pm-box[data-focus="seeds"]'));
const img3 = await snap(pg, "cleared");
check("BC-3", S.draft?.features?.length === 0 && focused && S.focus === "seeds", "× empties the Features box, the box has focus and picks next", { features: S.draft?.features, focused, focus: S.focus }, img3);

// Undo inside the command brings it back; Delete on the focused box clears it again.
await pg.keyboard.press("Control+z");
await idle(pg);
S = await st();
const back = S.draft?.features?.length;
await pg.locator(seeds).focus();
await pg.keyboard.press("Delete");
await idle(pg);
S = await st();
check("BC-4", back === 1 && S.draft?.features?.length === 0, "Ctrl+Z inside the command brings Hole1 back; Delete on the focused box clears it", { back, after: S.draft?.features?.length });

// Pick it again from the tree: the box fills.
if (await pg.isVisible(".mc-treefly-h") && !(await pg.isVisible(`#mc-tree .ft-row[data-id="${hole}"]`))) await pg.click(".mc-treefly-h");
await pg.locator(`#mc-tree .ft-row[data-id="${hole}"]`).click().catch(() => {});
await idle(pg);
S = await st();
check("BC-5", S.draft?.features?.length === 1, "after clearing, a click on Hole1 in the tree fills the box again", { features: S.draft?.features });

// Axis box: clear it too (with the menu from the keyboard).
await pg.locator('#mc-pm .pm-box[data-clearable="dir"]').click(); await idle(pg);
await clickAt(pg, await P(0, -30, 20)); await idle(pg);
const dir = '#mc-pm .pm-box[data-clearable="dir"]';
S = await st();
const hadAxis = !!S.draft?.axis;
await pg.locator(dir).focus().catch(() => {});
await pg.keyboard.press("Shift+F10");
await pg.waitForTimeout(200);
const kItems = await menu();
if (kItems.some(t => /Clear selections/.test(t))) await pg.locator("#mc-menu button", { hasText: "Clear selections" }).first().click();
await idle(pg);
S = await st();
check("BC-6", hadAxis && !S.draft?.axis && kItems.length > 0, "Shift+F10 on the axis box opens its menu; Clear selections empties it", { hadAxis, axis: S.draft?.axis ?? null, kItems });
await cancel();
await blank();

// Shell with two faces to remove: Remove one from the right-click menu.
await cmd(pg, "Shell");
await pg.waitForTimeout(500);
await clickAt(pg, await P(-20, 10, 20)); await idle(pg);
await clickAt(pg, await P(-20, -30, 10)); await idle(pg);
S = await st();
let removed = { n0: S.draft?.faces?.length };
if (removed.n0 >= 2) {
  const box = await pg.$('#mc-pm .pm-box[data-clearable="faces"]');
  if (box) {
    await box.click({ button: "right" });
    await pg.waitForTimeout(200);
    removed.its = await menu();
    await pg.locator("#mc-menu button", { hasText: "Remove" }).first().click();
    await idle(pg);
    removed.n1 = (await st()).draft?.faces?.length;
  }
  removed.mode = (await st()).mode;
}
const img7 = await snap(pg, "fillet-remove");
check("BC-7", removed.n0 >= 2 && (removed.n1 === removed.n0 - 1 ) && removed.mode === "feature", "Shell with two faces: Remove one from the box's right-click menu", removed, img7);
await cancel();
await blank();

// Sweep: every command with a selection box, pick a face and an edge, then clear every box: no page errors.
const cmds = ["Chamfer", "Shell", "Draft", "Mirror", "Linear pattern", "Delete Face", "Move Face", "Dome", "Extrude", "Plane"];
const swept = [];
for (const c of cmds) {
  try { await cmd(pg, c); } catch { swept.push([c, "no command"]); continue; }
  await pg.waitForTimeout(500);
  if ((await st()).mode !== "feature") { swept.push([c, (await st()).mode]); await cancel(); await pg.keyboard.press("Escape"); await blank(); continue; }
  await clickAt(pg, await P(10, 5, 20)); await idle(pg);
  await clickAt(pg, await P(50, 10, 10)); await idle(pg);
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const x = await pg.$("#mc-pm .pm-boxx");
    if (!x) break;
    await x.click(); await idle(pg); n++;
  }
  swept.push([c, n]);
  await cancel();
  await blank();
}
check("BC-8", !pg.errors.length && swept.some(s => typeof s[1] === "number" && s[1] > 0), "picking then clearing every box of other commands leaves no error", { swept, errors: pg.errors.slice(0, 3) });
await finish(browser, pg);
