// Every menu item has an icon (1.1013.0): File, New, the views ▾ menu, the right-click menus on the model
// and in the Features tree, the Vault menu and every ▾ menu of the drawing command bar, in English and in
// Russian. Every action is a real click or key; __sv is only read. Rows MI-1..MI-8.
import { open, snap, check, finish, idle, makeBlock, screenOf } from "./lib.mjs";

/** The items of the menu shown now (or of `sel`) without a drawn icon. */
const bare = (pg, sel) => pg.evaluate(sel => {
  const menus = sel ? [...document.querySelectorAll(sel)] : [...document.querySelectorAll("[role=menu]")].filter(m => !m.hidden && m.getClientRects().length);
  const items = menus.flatMap(m => [...m.querySelectorAll("[role=menuitem], [role=menuitemradio]")]).filter(b => !b.hidden);
  return { n: items.length, bare: items.filter(b => b.getAttribute("role") === "menuitem" && !b.querySelector("svg")).map(b => b.textContent.trim()) };
}, sel);
const ok = r => r.n > 0 && r.bare.length === 0;

const { browser, pg } = await open("menuicons");
await idle(pg);

// MI-1: File menu, with its recent documents once a part was made.
await makeBlock(pg);
await pg.click("#file-btn");
await pg.waitForSelector("#file-menu:not([hidden])");
const f = await bare(pg);
check("MI-1", ok(f), "every File menu item has an icon", f, await snap(pg, "file"));
await pg.keyboard.press("Escape");

// MI-2: New ▾.
await pg.click("#new-more");
const n = await bare(pg);
check("MI-2", ok(n), "every New ▾ item has an icon", n, await snap(pg, "new"));
await pg.keyboard.press("Escape");
if (await pg.isVisible("#new-menu")) await pg.click("#new-more");

// MI-3: the views ▾ menu beside Fit.
if (await pg.isVisible("#views-more")) {
  await pg.click("#views-more");
  const v = await bare(pg, "#views-menu");
  check("MI-3", ok(v), "every item of the views ▾ menu has an icon", v, await snap(pg, "views"));
  await pg.keyboard.press("Escape");
}

// MI-4: right-click on a face of the block, and on a Features tree row.
const xy = await screenOf(pg, [0, 0, 20]);
await pg.mouse.move(xy[0], xy[1]);
await pg.mouse.down({ button: "right" });
await pg.mouse.up({ button: "right" });
await pg.waitForTimeout(400);
const g = await bare(pg, "#mc-menu");
check("MI-4", ok(g), "every item of the right-click menu on a face has an icon", g, await snap(pg, "face-menu"));
await pg.keyboard.press("Escape");
await pg.click("#mc-tree .ft-row:has-text('Extrude')", { button: "right" });
await pg.waitForTimeout(400);
const tr = await bare(pg, "#mc-menu");
check("MI-5", ok(tr), "every item of the Features tree row menu has an icon", tr, await snap(pg, "tree-menu"));
await pg.keyboard.press("Escape");

// MI-6: the Vault menu.
await pg.click("#vault-btn");
await pg.waitForSelector("#vault-menu:not([hidden])");
const vm = await bare(pg, "#vault-menu");
check("MI-6", ok(vm), "every Vault menu item has an icon", vm, await snap(pg, "vault"));
await pg.keyboard.press("Escape");

// MI-7: every ▾ menu of the drawing command bar (shown or not), and the Section menu opened as in the photo.
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
const all = await bare(pg, "#drw .drw-menu");
await pg.click('#drw [data-ctab="layout"]');
await pg.click('#drw .drw-cmds [data-a="section"]');
await pg.waitForTimeout(300);
const sec = await bare(pg);
check("MI-7", ok(all) && ok(sec), "every item of every drawing ▾ menu has an icon, Section ▾ among them", { all, sec }, await snap(pg, "drw-section"));
await pg.keyboard.press("Escape");

// MI-8: the same in Russian (labels come back to English to pick the icon).
await pg.evaluate(() => document.querySelector("#drw [data-a=back]")?.click());
await idle(pg);
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
await pg.click("#file-btn");
await pg.waitForSelector("#file-menu:not([hidden])");
await pg.waitForTimeout(200);
const fr = await bare(pg);
await pg.keyboard.press("Escape");
const xy2 = await screenOf(pg, [0, 0, 20]);
await pg.mouse.move(xy2[0], xy2[1]);
await pg.mouse.down({ button: "right" });
await pg.mouse.up({ button: "right" });
await pg.waitForTimeout(400);
const gr = await bare(pg, "#mc-menu");
const same = await pg.evaluate(() => [...document.querySelectorAll("#mc-menu [role=menuitem] .mc-i svg")].map(s => s.innerHTML));
check("MI-8", ok(fr) && ok(gr) && new Set(same).size > 2, "in Russian every item still has an icon, and not all the same one", { fr, gr, kinds: new Set(same).size }, await snap(pg, "ru-face-menu"));
await pg.keyboard.press("Escape");
await pg.click("#lang-btn");

await finish(browser, pg);
