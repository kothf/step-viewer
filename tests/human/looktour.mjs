// Pictures of every kind of screen in one run (design review items 19, 21, 22): part, sketch, feature panel, study, step
// file, assembly, drawing, circuit board, settings, vault. THEME=dark, ONLY=part,drawing,… , W/H = window size.
import { readdirSync } from "node:fs";
import { open, snap as snap0, finish, idle, makeBlock, clickAt, screenOf, openFiles, cmd } from "./lib.mjs";
const want = k => !process.env.ONLY || process.env.ONLY.split(",").includes(k), fx = p => new URL(`../fixtures/${p}`, import.meta.url).pathname;
const { browser, pg } = await open("look");
// The steps run at 1440 × 900; each picture is taken at the size asked for.
const W = +(process.env.W ?? 1440), H = +(process.env.H ?? 900);
const snap = async (pg, name) => { await pg.setViewportSize({ width: W, height: H }); await pg.waitForTimeout(W < 1000 ? 600 : 50); await snap0(pg, name); await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(W < 1000 ? 400 : 0); };
if (process.env.THEME === "dark") await pg.click("#theme");
const step = async (k, f) => { if (want(k)) try { await f(); } catch (e) { console.log(`${k}: ${String(e).slice(0, 200)}`); } };
await step("start", () => snap(pg, "start"));
await step("settings", async () => { await pg.click("#settings-btn"); await pg.waitForTimeout(400); await pg.click("#pt-sketch"); await snap(pg, "settings"); await pg.keyboard.press("Escape"); });
await step("step", async () => { await openFiles(pg, [new URL("../../node_modules/occt-import-js/test/testfiles/cax-if/as1-oc-214.stp", import.meta.url).pathname]); await pg.waitForTimeout(3000); await pg.click("#rt-props").catch(() => {}); await snap(pg, "stepfile"); });
await makeBlock(pg); await idle(pg);
await step("part", async () => {
  await snap(pg, "part");
  await cmd(pg, "Fillet"); await idle(pg); await snap(pg, "fillet"); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  await cmd(pg, "Extrude").catch(() => {}); await idle(pg); await snap(pg, "extrude"); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await idle(pg);
});
await step("study", async () => {
  await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300); await pg.click('[data-s="new"]'); await pg.waitForTimeout(500);
  await pg.click('#sim-tools [data-s="force"]'); await clickAt(pg, await screenOf(pg, [0, 0, 20])); await snap(pg, "force"); await pg.click("#sim-pm .pm-ok"); await pg.waitForTimeout(400); await snap(pg, "study");
  await pg.click("#cm-t-features");
});
await step("ai", async () => { await pg.click("#ai-btn"); await pg.waitForTimeout(500); await snap(pg, "assistant"); });
await step("drawing", async () => {
  await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await pg.waitForTimeout(1500);
  await pg.click('#drw [data-a="std3"]'); await pg.waitForTimeout(5000); await snap(pg, "drawing");
  await pg.locator("#drw .drw-tree [role=treeitem]").nth(1).click(); await pg.waitForTimeout(400); await snap(pg, "drawing-view");
  await pg.click('#drw [data-a="back"]'); await pg.waitForTimeout(500);
});
await step("vault", async () => { await pg.click("#vault-btn"); await pg.waitForTimeout(400); await snap(pg, "vaultmenu"); await pg.keyboard.press("Escape"); });
await step("pcb", async () => { await openFiles(pg, readdirSync(fx("pcb")).map(f => `${fx("pcb")}/${f}`)); await pg.waitForSelector("#app.gerber"); await pg.waitForTimeout(1200); await snap(pg, "pcb"); });
await finish(browser, pg);
