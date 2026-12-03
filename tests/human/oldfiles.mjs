// Makes files with an older release (December test round, item 5): HT_URL = that release served, OLD_OUT = folder.
// A block with a hole by hand, saved as a part; with DRAWING=1 also a drawing of it (Standard 3 views when the
// release has the button, else what New drawing places).
import { open, idle, cmd, saveModel, clickAt, screenOf } from "./lib.mjs";
const OUT = process.env.OLD_OUT || "/tmp/oldfiles";
const { browser, pg } = await open("old");
const ver = await pg.evaluate(() => fetch("VERSION").then(r => r.text())).then(s => s.trim());
// the block as lib.mjs makeBlock does, but releases before 1.451 had no Extrude on the Sketch tab
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-50, -30, 0]));
await clickAt(pg, await screenOf(pg, [50, 30, 0]));
await pg.keyboard.press("Escape");
if (await pg.isVisible('#mc-tools [data-c="extrude"]')) await pg.click('#mc-tools [data-c="extrude"]');
else { await pg.click("#mc-ok"); await idle(pg); await cmd(pg, "Extrude"); }
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("20"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
// a round cut through the block: sketch on its top face, circle, Extruded Cut through all
await cmd(pg, "Sketch");
await pg.waitForTimeout(400);
await clickAt(pg, await screenOf(pg, [20, 10, 20]));
await pg.waitForTimeout(1200);
await pg.click('#mc-tools [data-c="sk:circle"]').catch(() => {});
await clickAt(pg, await screenOf(pg, [20, 10, 20]));
await clickAt(pg, await screenOf(pg, [28, 10, 20]));
await pg.keyboard.press("Escape");
if (!(await pg.isVisible('#mc-tools [data-c="cut"]'))) { await pg.click("#mc-ok"); await idle(pg); }
await cmd(pg, "Extruded Cut").catch(() => cmd(pg, "Cut"));
await pg.waitForTimeout(800);
const end = await pg.$('#mc-pm select[data-k="end"]');
if (end) await end.selectOption("through").catch(() => {});
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const vol = await pg.evaluate(() => window.__sv.model?.last?.props?.volume ?? window.__sv.viewer.parts.reduce((a, p) => a + (p.data.volume || 0), 0));
const part = await saveModel(pg, OUT, `block-${ver}`);
console.log(JSON.stringify({ ver, part, vol, errors: pg.errors.slice(0, 5) }));
if (process.env.DRAWING) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-drawing"]');
  await pg.waitForTimeout(4000);
  if (await pg.isVisible('[data-a="std3"]')) await pg.click('[data-a="std3"]');
  await pg.waitForTimeout(12000);
  const views = await pg.evaluate(() => document.querySelectorAll(".drw-view").length);
  const drw = await saveModel(pg, OUT, `block-${ver}`);
  console.log(JSON.stringify({ drw, views }));
}
await browser.close();
