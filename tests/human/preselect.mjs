// Pick first, then the command, in a sketch (Andrey 2026-12-24: "i want to pick a face/edge and than press convert
// entities"), and the old order still works. Block 100 × 60 × 10 on Top (XY), a sketch on Top (XY) under it, an
// isometric view. Rows PS-1p, PS-1..11.
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, cmd } from "./lib.mjs";
const { browser, pg } = await open("preselect");
await makeBlock(pg, 100, 60, 10);
await pg.keyboard.press("Escape");
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1500);
await idle(pg);
await pg.mouse.move(400, 400); await pg.keyboard.press("0");
await pg.waitForTimeout(1200);
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor();
  return {
    tool: ed.tool, picks: ed.modelPicks.map(i => i.label),
    lines: ed.sk.ents.filter(e => e.t === "line" && !e.ref).length,
    arcs: ed.sk.ents.filter(e => e.t === "arc").length,
    refs: ed.sk.ents.filter(e => e.ref).length,
    status: document.getElementById("mc-status")?.textContent ?? "",
  };
});
const undo = async () => { await pg.mouse.move(400, 400); await pg.keyboard.press("Control+z"); await pg.waitForTimeout(400); };
const top = await screenOf(pg, [10, -10, 10]);

// PS-1: a face clicked with Select is picked, lit, and the status bar says what the next command does with it.
await clickAt(pg, top);
await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
const a = await st();
const listed = await pg.locator("#mc-pm [data-pick]").allInnerTexts();
check("PS-1p", listed.length === 1 && /Selected: 1/i.test(await pg.locator("#mc-pm").innerText()), "the panel lists the picked face and counts it as selected", { listed });
check("PS-1", a.tool === "select" && a.picks.join() === "Face" && /picked/.test(a.status), "Select + click on a face picks it and the status bar names Convert entities", a, await snap(pg, "face-picked"));
// PS-2: Convert entities then copies its outline at once, in one undo step.
await cmd(pg, "Convert entities");
await pg.waitForTimeout(400);
const b = await st();
check("PS-2", b.lines === 4 && b.picks.length === 0 && b.tool === "select", "pressing Convert entities copies the face's 4 edges at once", b, await snap(pg, "face-converted"));
await undo();
const b2 = await st();
check("PS-3", b2.lines === 0, "one Ctrl+Z takes the whole conversion back", b2);
// PS-4: Esc drops the picks.
await clickAt(pg, top);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
const c = await st();
check("PS-4", c.picks.length === 0, "Esc drops the face picked", c);
// PS-5: Ctrl adds a second face; Convert copies both (a side face's outline too).
await clickAt(pg, top);
await clickAt(pg, await screenOf(pg, [10, -30, 5]), { modifiers: ["Control"] });
await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
const d0 = await st();
await cmd(pg, "Convert entities"); await pg.waitForTimeout(400);
const d = await st();
check("PS-5", d0.picks.length === 2 && d.lines === 4, "Ctrl+click adds a second face and Convert entities copies both without doubled lines (the side face's two long edges land on one of the top face's 4)", { d0, d }, await snap(pg, "two-faces"));
await undo();
// PS-7: the old order still works: Convert entities, click the face, Enter.
await cmd(pg, "Convert entities"); await pg.waitForTimeout(300);
await clickAt(pg, top);
await pg.keyboard.press("Enter"); await pg.waitForTimeout(400);
const f = await st();
check("PS-7", f.lines === 4, "command first, then the face and Enter, still copies the 4 edges", f);
await undo();
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
// PS-8: a sketch corner picked, then Sketch fillet rounds it.
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [70, -20, 0]));
await clickAt(pg, await screenOf(pg, [110, -60, 0]));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
await clickAt(pg, await screenOf(pg, [110, -60, 0]));
await pg.waitForTimeout(200);
const g0 = await pg.evaluate(() => [...window.__sv.model.editor().selection]);
await cmd(pg, "Sketch fillet"); await pg.waitForTimeout(400);
const g = await st();
check("PS-8", g0.length === 1 && g.arcs === 1, "a corner point picked, then Sketch fillet, rounds that corner", { g0, g }, await snap(pg, "fillet"));
await undo();
await clickAt(pg, await screenOf(pg, [110, -60, 0])); await pg.waitForTimeout(200);
await cmd(pg, "Sketch chamfer"); await pg.waitForTimeout(400);
const h = await st();
check("PS-9", h.lines === 5 && h.arcs === 0, "the same corner picked, then Sketch chamfer, cuts it", h, await snap(pg, "chamfer"));
await undo();
// PS-10: a model edge picked, then Convert entities copies that edge.
const n0 = (await st()).lines;
await clickAt(pg, await screenOf(pg, [20, -30, 10])); await pg.mouse.move(5, 5); await pg.waitForTimeout(300);
const i0 = await st();
await cmd(pg, "Convert entities"); await pg.waitForTimeout(400);
const i = await st();
check("PS-10", i.lines === n0 + 1 && i.tool === "select", "a model edge picked, then Convert entities, copies that one edge", { n0, i0, i }, await snap(pg, "edge"));
// PS-11: the converted line picked, then Offset: the next click only chooses the side.
await clickAt(pg, await screenOf(pg, [90, -20, 0])); await pg.waitForTimeout(200);
const j0 = await pg.evaluate(() => [...window.__sv.model.editor().selection]);
await cmd(pg, "Offset entities"); await pg.waitForTimeout(300);
await clickAt(pg, await screenOf(pg, [90, -12, 0])); await pg.waitForTimeout(400);
const j = await st();
check("PS-11", j0.length === 1 && j.lines > i.lines, "a sketch line picked, then Offset, then one click for the side, makes the copy", { j0, j }, await snap(pg, "offset"));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
// PS-6: Intersection curve takes a picked face: a sketch on Front (XZ) cuts the top face z = 10 in one line.
await pg.click('#mc-tools [data-c="exit"]'); await idle(pg); await pg.waitForTimeout(600);
await pg.keyboard.press("Escape");
await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Front (XZ)" }).last().click();
await pg.waitForTimeout(1500); await idle(pg);
await pg.mouse.move(400, 400); await pg.keyboard.press("0"); await pg.waitForTimeout(1200);
await clickAt(pg, await screenOf(pg, [10, -10, 10]));
await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
const e0 = await st();
await cmd(pg, "Intersection curve"); await pg.waitForTimeout(400);
const e = await st();
check("PS-6", e0.picks.length === 1 && e.lines === 1, "picking the top face and pressing Intersection curve adds the line where it meets the sketch plane", { e0, e }, await snap(pg, "intersect"));
await finish(browser, pg);
