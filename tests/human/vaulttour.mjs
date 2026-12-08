// Exploratory UX tour of the vault: every screen opened by hand, then axe, screen facts and copy checks on it.
// Writes tour.json beside the screenshots; the findings feed /mnt/project-files/tests/vault-ux-tests.md.
import { writeFileSync } from "node:fs";
import { open, snap, makeBlock, idle, OUT } from "./lib.mjs";
import { axeOf, screenFacts, stutterOf, activeOf, dialogCheck } from "./appuxlib.mjs";
const { browser, pg } = await open("vtour");
const out = [];
async function look(id, sel, extra = {}) {
  const img = await snap(pg, id);
  const r = { id, img, axe: await axeOf(pg, sel), facts: await screenFacts(pg, sel), stutter: await stutterOf(pg, sel), focus: await activeOf(pg), ...extra };
  out.push(r);
  console.log(JSON.stringify(r).slice(0, 1500));
  return r;
}
const vmenu = async id => {
  if (await pg.isVisible("#vault-menu")) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); }
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
  await pg.waitForTimeout(600);
};
const closeDlg = async () => { for (const d of await pg.$$("dialog[open]")) await d.evaluate(d => d.close()); await pg.waitForTimeout(200); };
const tryDo = async (id, fn) => { try { await fn(); } catch (e) { out.push({ id, error: e.message.split("\n")[0] }); console.log("ERR", id, e.message.split("\n")[0]); await closeDlg(); } };

// 1. No vault: the menu and the explorer's empty state.
await tryDo("menu-none", async () => {
  await pg.click("#vault-btn"); await pg.waitForTimeout(300);
  await look("menu-none", "#vault-menu", { keys: await pg.evaluate(() => document.activeElement?.textContent?.trim()) });
  await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("Escape");
  out.push({ id: "menu-esc", focus: await activeOf(pg) });
});
await tryDo("explorer-none", async () => { await vmenu("explorer"); await pg.waitForTimeout(500); await look("explorer-none", "#vault-ex"); });
// 2. New vault: the name field.
await tryDo("new", async () => {
  await vmenu("new-ws");
  await look("new-name", "#vault-panel");
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(400);
  await look("new-empty-name", "#vault-panel", { toasts: await pg.$$eval("#toasts > *", t => t.map(x => x.textContent)) });
  await pg.keyboard.type("Shop"); await pg.keyboard.press("Enter");
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  await pg.waitForTimeout(600);
  await look("panel-empty", "#vault-panel");
});
await tryDo("menu-open", async () => { await pg.click("#vault-btn"); await pg.waitForTimeout(300); await look("menu-open", "#vault-menu"); await pg.keyboard.press("Escape"); });
await tryDo("explorer-empty", async () => { await vmenu("explorer"); await pg.waitForTimeout(500); await look("explorer-empty", "#vault-ex"); });
// 3. A part, saved to the vault.
await makeBlock(pg, 60, 40, 10);
await tryDo("save", async () => {
  await vmenu("save"); await pg.waitForTimeout(1500);
  await look("saved-panel", "#vault-panel", { doc: await pg.$eval("#doc", d => d.textContent), chip: await pg.$eval("#doc-vault", d => d.textContent).catch(() => null) });
});
await tryDo("checkin", async () => {
  const r = await dialogCheck(pg, () => vmenu("ci"), "#vault-dlg", "#vault-btn");
  out.push({ id: "checkin-dialog", ...r });
  await vmenu("ci"); await pg.waitForSelector("#vault-dlg[open]");
  await look("checkin", "#vault-dlg");
  await pg.keyboard.type("First"); await pg.click('#vault-dlg button[value="ok"]'); await pg.waitForTimeout(1500);
  await look("checked-in", "body", { toasts: await pg.$$eval("#toasts > *", t => t.map(x => x.textContent)), ro: await pg.$eval("#mc-ro", d => d.hidden ? null : d.textContent).catch(() => null) });
});
await tryDo("history", async () => { await vmenu("hist"); await pg.waitForSelector("#vault-dlg[open]"); await look("history", "#vault-dlg"); await closeDlg(); });
await tryDo("more", async () => {
  await vmenu("panel"); await pg.waitForTimeout(400);
  await look("panel-file", "#vault-panel");
  await pg.click('#vault-panel [data-a="more"]'); await pg.waitForTimeout(300);
  await look("more-menu", "#v-menu");
  const keys = await pg.$$eval("#v-menu [data-v]", b => b.map(x => x.dataset.v));
  await pg.keyboard.press("Escape");
  for (const k of keys) {
    if (["export", "logout", "verify", "user"].includes(k)) continue;
    await tryDo(`more-${k}`, async () => {
      await pg.click('#vault-panel [data-a="more"]'); await pg.waitForTimeout(200);
      await pg.click(`#v-menu [data-v="${k}"]`); await pg.waitForTimeout(700);
      if (await pg.$("#vault-dlg[open]")) { await look(`dlg-${k}`, "#vault-dlg"); await closeDlg(); }
      else await look(`after-${k}`, "body");
    });
  }
});
// 4. Row menu and transition dialog in the panel.
await tryDo("rowmenu", async () => {
  await vmenu("panel"); await pg.waitForTimeout(400);
  const row = await pg.$("#vault-panel .v-row, #vault-panel [data-id]");
  await row.click({ button: "right" }); await pg.waitForTimeout(300);
  await look("row-menu", "#v-menu");
  const tr = await pg.$$eval("#v-menu [role=menuitem]", b => b.map(x => x.textContent.trim()));
  out.push({ id: "row-items", tr });
  const sub = await pg.$('#v-menu [role=menuitem]:has-text("Submit")');
  if (sub) { await sub.click(); await pg.waitForSelector("#vault-dlg[open]"); await look("transition", "#vault-dlg"); await closeDlg(); }
  else await pg.keyboard.press("Escape");
});
// 5. Explorer with a file: search with no hits, select, tabs.
await tryDo("explorer", async () => {
  await vmenu("explorer"); await pg.waitForSelector("#vault-ex .vx-row");
  await pg.click("#vault-ex .vx-row"); await pg.waitForTimeout(500);
  await look("explorer-file", "#vault-ex");
  for (const tab of ["versions", "contains", "used", "bom"]) {
    await tryDo(`tab-${tab}`, async () => { await pg.click(`#vault-ex [data-tab="${tab}"]`); await pg.waitForTimeout(400); await look(`tab-${tab}`, "#vault-ex .vx-detail"); });
  }
  await pg.fill("#vault-ex .vx-q", "zzzz"); await pg.waitForTimeout(600);
  await look("search-none", "#vault-ex");
  await pg.fill("#vault-ex .vx-q", ""); await pg.waitForTimeout(400);
  await pg.click('#vault-ex [data-x="filters"]'); await pg.waitForTimeout(300);
  await look("filters", "#vault-ex");
  await pg.click('#vault-ex [data-x="filters"]');
  await pg.click('#vault-ex [data-dir="@bin"]'); await pg.waitForTimeout(400);
  await look("bin-empty", "#vault-ex");
  await closeDlg();
  await pg.click('#vault-ex [data-dir=""]'); await pg.waitForTimeout(300);
  await pg.click("#vault-ex .vx-row", { button: "right" }); await pg.waitForTimeout(300);
  await look("ex-rowmenu", ".mc-menu:visible, #v-menu");
  await pg.keyboard.press("Escape");
  const nf = await pg.$('#vault-ex [data-x="newdir"], #vault-ex [data-x="folder"]');
  if (nf) { await nf.click(); await pg.waitForTimeout(400); await look("newfolder", "body"); await pg.keyboard.type("Parts"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(500); await look("newfolder-done", "#vault-ex"); }
  out.push({ id: "toolbar", x: await pg.$$eval("#vault-ex [data-x]", b => b.map(x => [x.dataset.x, x.textContent.trim(), x.disabled, x.title])) });
  await pg.click("#vault-ex .vx-row"); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("Delete"); await pg.waitForTimeout(500);
  await look("delete-key", "body", { toasts: await pg.$$eval("#toasts > *", t => t.map(x => x.textContent)) });
  await closeDlg();
});
for (const w of [1024, 800]) await tryDo(`w${w}`, async () => { await pg.setViewportSize({ width: w, height: 760 }); await pg.waitForTimeout(500); await look(`explorer-${w}`, "#vault-ex"); });
await pg.setViewportSize({ width: 1440, height: 900 });
writeFileSync(`${OUT}/tour.json`, JSON.stringify(out, null, 1));
console.log("errors", pg.errors.slice(0, 5));
await browser.close();
