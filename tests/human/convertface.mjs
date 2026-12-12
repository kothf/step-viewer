// Convert entities from a face, by hand (1.936.0): a click on a plate's top face takes its outline and both holes,
// Inner loops off takes the outline only, Select chain takes a loop from one edge, ✕ copies nothing, ✓ or Enter copies
// in one undo step. Reference R1: plate 100 × 60 × 10 with two Ø10 through holes; the converted face extruded 5 mm
// adds 5 × (6000 − 2 × 25π) mm³.
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, cmd } from "./lib.mjs";
const { browser, pg } = await open("convertface");
await makeBlock(pg, 100, 60, 10);
// Two Ø10 holes through the plate, at (±25, 0).
await clickAt(pg, await screenOf(pg, [0, -20, 10]));
await pg.click("#cm-t-features");
await pg.click('#mc-tools [data-c="cut"]');
await pg.waitForTimeout(1500);
await pg.click('#mc-tools [data-c="sk:circle"]');
for (const x of [-25, 25]) {
  await clickAt(pg, await screenOf(pg, [x, 0, 10]));
  await clickAt(pg, await screenOf(pg, [x + 5, 0, 10]));
}
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await pg.waitForTimeout(1500);
await idle(pg);
const dsel = await pg.$('#mc-pm select[data-k="end"]');
if (dsel) await dsel.selectOption("through").catch(() => {});
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const v0 = await pg.evaluate(() => window.__sv.model.last().props.volume);
const plate = 6000 * 10 - 2 * 25 * Math.PI * 10;
check("CF-0", Math.abs(v0 - plate) < 0.5, "the plate with two holes is built by hand", { v0, plate });

// A sketch on the top face, then Convert entities.
await pg.keyboard.press("Escape");
await clickAt(pg, await screenOf(pg, [0, -15, 10]));
await cmd(pg, "Sketch");
await pg.waitForTimeout(1500);
await idle(pg);
await cmd(pg, "Convert");
await pg.waitForTimeout(300);
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor();
  return {
    picks: ed.converting?.items.map(i => i.label) ?? null, count: ed.convertCount().curves,
    curves: ed.sk.ents.filter(e => e.t !== "point").length, text: document.querySelector('#mc-pm [data-v="convcount"]')?.textContent ?? "",
    title: document.querySelector("#mc-pm h3")?.textContent ?? "", tool: ed.tool,
  };
});
const start = await st();
check("CF-1", start.title === "Convert entities" && start.picks?.length === 0 && start.text === "Nothing picked yet", "Convert entities opens its panel with an empty list", start, await snap(pg, "panel"));
await pg.mouse.move(...(await screenOf(pg, [0, -15, 10])));
await pg.waitForTimeout(200);
const hover = await pg.evaluate(() => window.__sv.model.editor().converting?.hover?.label ?? null);
check("CF-2", hover === "Face", "pointing at the face pre-highlights the whole face before the click", { hover }, await snap(pg, "hover-face"));
await clickAt(pg, await screenOf(pg, [0, -15, 10]));
const face = await st();
check("CF-3", face.picks?.join() === "Face" && face.count === 6 && face.curves === 0 && /6/.test(face.text), "a face click takes its outline and both holes (6 curves), shown in green, nothing copied yet", face, await snap(pg, "face-picked"));
await pg.click('#mc-pm [data-a="cinner"]');
await pg.waitForTimeout(150);
const outline = await st();
check("CF-4", outline.count === 4, "Inner loops off: the outline only (4 lines)", outline, await snap(pg, "outline-only"));
await pg.click('#mc-pm [data-a="cinner"]');
// ✕: nothing goes into the sketch.
await pg.click("#mc-cancel");
await pg.waitForTimeout(200);
const cancelled = await st();
check("CF-5", cancelled.curves === 0 && cancelled.tool === "select" && await pg.evaluate(() => document.getElementById("app").classList.contains("sketching")), "✕ copies nothing and leaves the sketch open", cancelled);
// Select chain: one edge click takes its whole loop.
await cmd(pg, "Convert");
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="cchain"]');
await clickAt(pg, await screenOf(pg, [0, -30, 10]));
const chain = await st();
check("CF-6", chain.picks?.join() === "Chain of 4 edges" && chain.count === 4, "Select chain: an edge click takes the 4 edges of its loop", chain, await snap(pg, "chain"));
await pg.click('#mc-pm [data-a="cchain"]');
// The face as well: the 4 edges count once; Enter copies.
await clickAt(pg, await screenOf(pg, [0, -15, 10]));
const both = await st();
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
const made = await pg.evaluate(() => { const sk = window.__sv.model.editor().sk; return { lines: sk.ents.filter(e => e.t === "line").length, circles: sk.ents.filter(e => e.t === "circle").length, ext: sk.rels.filter(r => r.ext).length, sketching: document.getElementById("app").classList.contains("sketching") }; });
check("CF-7", both.count === 6 && made.lines === 4 && made.circles === 2 && made.ext === 6 && made.sketching, "Enter copies the face once (4 lines, 2 circles, each on its edge) and keeps the sketch open", { both, made }, await snap(pg, "copied"));
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(300);
const undone = await st();
await pg.keyboard.press("Control+y");
await pg.waitForTimeout(300);
const redone = await st();
check("CF-8", undone.curves === 0 && redone.curves === 6, "one Ctrl+Z takes all 6 copies back, Ctrl+Y puts them in again", { undone: undone.curves, redone: redone.curves });
// Extrude the converted face 5 mm: the holes stay open.
await cmd(pg, "Extrude");
await pg.waitForTimeout(1000);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("5"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const v1 = await pg.evaluate(() => window.__sv.model.last().props.volume);
const want = plate + (6000 - 2 * 25 * Math.PI) * 5;
check("CF-9", Math.abs(v1 - want) < 0.5, "the converted face extruded 5 mm adds 5 × (6000 − 50π) mm³", { v1, want }, await snap(pg, "extruded"));
await finish(browser, pg);
