// First sketch right after start-up: picking a standard plane turns the view at once, before the
// kernel has started, and drawing works straight away (Andrey 2026-12-05).
import { open, cmd, check, finish, screenOf, clickAt, idle } from "./lib.mjs";
const { browser, pg } = await open("firstsketch");
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await pg.waitForTimeout(300);
await cmd(pg, "Sketch");
await pg.waitForTimeout(200);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
const tc = Date.now();
const turned = await pg.waitForFunction(() => {
  const v = window.__sv.viewer, d = new (v.camera.position.constructor)(); v.camera.getWorldDirection(d);
  return Math.abs(d.z) > 0.999 && !v.animating;
}, null, { timeout: 60000, polling: 20 }).then(() => Date.now() - tc);
check("FS-1", turned < 800, "view turns to the plane at once after start-up", { ms: turned });
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-30, -20, 0]));
await clickAt(pg, await screenOf(pg, [30, 20, 0]));
await pg.keyboard.press("Escape");
await idle(pg);
const lines = await pg.evaluate(() => window.__sv.modeller.store.doc.features.find(f => f.type === "sketch").ents.filter(e => e.t === "line").length);
check("FS-2", lines === 4, "a rectangle drawn right away is kept", { lines });
await finish(browser, pg);
