// Pick first, then the command, in a sketch of a part edited in its assembly (Andrey 2026-12-24: picking a face in a
// sketch did nothing). ASM = an .mcadasm (default fan-cover.mcadasm), PART = the row's name, FACE/OTHER = points on the
// part's own face and on another component's face, both in the part's coordinates; SK = a point on the face to sketch on,
// LOOK = see|solid (how the assembly around the part is drawn).
//   PC-1 own face picked with Select; the panel's × drops it   PC-2 Convert entities copies it
//   PC-3 another component's face is picked and named          PC-4 Convert entities copies it, held to that component
//   PC-5 the command first, then the other component's face, then ✓: the same curves
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles, clickAt, screenOf, cmd } from "./lib.mjs";
const P = (k, d) => (process.env[k] ? JSON.parse(process.env[k]) : d);
const { browser, pg } = await open("preselctx");
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor(), E = ed.sk.ents;
  return { tool: ed.tool, picks: ed.modelPicks.map(i => i.label), curves: E.filter(e => e.t !== "point" && !e.ref).length, ctx: ed.sk.rels.filter(r => r.ext?.ctx).length, status: document.getElementById("mc-status")?.textContent ?? "" };
});
const wait = ms => pg.waitForTimeout(ms);
const undo = async () => { await pg.mouse.move(400, 600); await pg.keyboard.press("Control+z"); await wait(400); };
const own = P("FACE", [10, 10, 3]), other = P("OTHER", [25.5, -53.24, -5.79]);
await openFiles(pg, [resolve(process.env.ASM || "tests/fixtures/ai/fan-cover.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 90000 });
await idle(pg);
await pg.locator("#asm-tree .ft-row").filter({ hasText: new RegExp(process.env.PART || "\\) Cover") }).first().click({ button: "right" });
await pg.locator(".mc-menu button").filter({ hasText: "Edit in context" }).first().click();
await pg.waitForFunction(() => document.querySelector("#mc-ret .mc-ctxlook"), null, { timeout: 90000 });
await idle(pg);
await pg.click(`#mc-ret input[name="mc-ctxlook"][value="${process.env.LOOK || "solid"}"]`);
await cmd(pg, "Sketch"); await wait(300);
await clickAt(pg, await screenOf(pg, P("SK", own)));
await wait(1500); await idle(pg);
const T = P("TILT", [60, -50]);
await pg.mouse.move(700, 620); await pg.mouse.down({ button: "middle" });
for (let i = 1; i <= 5; i++) { await pg.mouse.move(700 + T[0] * i / 5, 620 + T[1] * i / 5); await wait(40); }
await pg.mouse.up({ button: "middle" }); await wait(500);

await clickAt(pg, await screenOf(pg, own)); await wait(300);
const a = await st(), i1 = await snap(pg, "own-picked");
await pg.locator("#mc-pm [data-pickx]").first().click().catch(() => {}); await wait(200);
const a2 = await st();
check("PC-1", a.picks.length === 1 && a2.picks.length === 0, "a click on the part's own face picks it; × in the panel drops it", { a, a2 }, i1);
await clickAt(pg, await screenOf(pg, own)); await cmd(pg, "Convert entities"); await wait(500);
const b = await st();
check("PC-2", b.curves > 0 && b.tool === "select", "Convert entities copies the picked face at once", b, await snap(pg, "own-converted"));
await undo();
await clickAt(pg, await screenOf(pg, other)); await wait(300);
const c = await st();
check("PC-3", c.picks.length === 1 && c.curves === 0, "a click on another component's face picks it", c, await snap(pg, "other-picked"));
await cmd(pg, "Convert entities"); await wait(500);
const d = await st();
check("PC-4", d.curves > 0 && d.ctx > 0, "Convert entities copies the other component's face, held to it", d, await snap(pg, "other-converted"));
await undo(); await pg.keyboard.press("Escape");
await cmd(pg, "Convert entities"); await wait(300);
await clickAt(pg, await screenOf(pg, other)); await wait(300);
await pg.keyboard.press("Enter"); await wait(500);
const e = await st();
check("PC-5", e.curves === d.curves && e.ctx === d.ctx, "the command first, then the face, gives the same curves", e);
await finish(browser, pg);
