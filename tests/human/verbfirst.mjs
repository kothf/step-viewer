// The command first, then the picks, and the other way round, in a sketch (Andrey 2026-12-24: "can it be vise versa
// also?" and "find similar small things that can frustrate"). A sketch on Top: a vertical construction line at x = 0 and
// a circle at (20, 0). Rows VF-0..9.
import { open, snap, check, finish, clickAt, screenOf, cmd, idle } from "./lib.mjs";
const { browser, pg } = await open("verbfirst");
const wait = ms => pg.waitForTimeout(ms);
await pg.click("#empty-new"); await wait(800);
await cmd(pg, "Sketch"); await wait(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await wait(1500); await idle(pg);
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor(), E = ed.sk.ents;
  return { mode: window.__sv.modeller.mode.kind, tool: ed.tool, pattern: ed.pattern?.kind ?? null, count: ed.pattern ? ed.patternCount() : null, dyn: !!ed.dynMirror, sel: ed.selection.size,
    lines: E.filter(e => e.t === "line").length, circles: E.filter(e => e.t === "circle").length, dims: ed.sk.dims.length, dim: ed.dimDraft?.dim?.t ?? null,
    status: document.getElementById("mc-status")?.textContent ?? "", hint: document.getElementById("st-hint")?.textContent ?? "" };
});
const at = async (x, y) => screenOf(pg, [x, y, 0]);
const click = async (x, y, o) => { await clickAt(pg, await at(x, y), o); await wait(200); };
const undo = async () => { await pg.mouse.move(400, 500); await pg.keyboard.press("Control+z"); await wait(400); };
await cmd(pg, "Centerline"); await click(0, -25); await click(0, 25); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await cmd(pg, "Circle"); await click(20, 5); await click(26, 5); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await wait(200);
await click(-30, -20);
const s0 = await st();
check("VF-0", s0.lines === 1 && s0.circles === 1 && s0.hint === "", "a line and a circle drawn; the status bar no longer talks about measuring in a sketch", s0);

// Mirror with nothing selected: circle, Enter, line, Enter.
await cmd(pg, "Mirror"); await wait(200);
const a = await st();
await click(26, 5);
const a1 = await st();
await pg.keyboard.press("Enter"); await wait(200);
const a2 = await st();
await click(0, 15);
const shot = await snap(pg, "mirror-ready"), a3 = await st();
await pg.keyboard.press("Enter"); await wait(400);
const a4 = await st();
check("VF-1", a.pattern === "mirror" && a1.count === 1 && /Enter goes on/.test(a1.status) && /line to mirror/.test(a2.status), "Mirror starts with nothing selected; the circle is taken with a plain click, Enter asks for the line", { a, a1, a2 });
check("VF-2", a3.pattern === "mirror" && a4.pattern === null && a4.circles === 2 && a4.mode === "sketch", "with the line picked, Enter mirrors the circle and the sketch stays open", { a3, a4 }, shot);
await undo();
// The old order.
await click(26, 5); await click(0, 15, { modifiers: ["Control"] }); await cmd(pg, "Mirror"); await wait(300);
const b = await st();
check("VF-3", b.circles === 2 && b.pattern === null, "selected first, then Mirror: done at once as before", b);
await undo(); await click(-30, -20);
// ✓ with nothing picked says what is missing.
await cmd(pg, "Mirror"); await pg.click("#mc-ok"); await wait(200);
const c = await st(), said = await pg.locator(".toast").last().innerText().catch(() => "");
await pg.keyboard.press("Escape"); await wait(200);
const c2 = await st();
check("VF-4", c.pattern === "mirror" && /entities to mirror/.test(said) && c2.pattern === null && c2.mode === "sketch", "✓ with nothing picked says what is missing and keeps the panel; Esc closes it", { c, said, c2 });
for (const [row, label, kind] of [["VF-5", "Linear pattern", "linear"], ["VF-6", "Move", "move"]]) {
  await click(-30, -20);
  await cmd(pg, label); await wait(200);
  const p = await st();
  await click(26, 5);
  const p1 = await st(), i = await snap(pg, kind);
  await pg.keyboard.press("Enter"); await wait(400);
  const p2 = await st();
  check(row, p.pattern === kind && p.count === 0 && p1.count === 1 && p2.pattern === null && p2.mode === "sketch" && (kind === "move" || p2.circles === 3), `${label} starts with nothing selected, takes the circle by a click, Enter applies it`, { p, p1, p2 }, i);
  await undo();
}
await click(-30, -20);
await cmd(pg, "Dynamic mirror"); await wait(200);
const d = await st();
await click(0, 15);
const d1 = await st();
check("VF-7", d.pattern === "mirror" && d1.dyn && d1.pattern === null, "Dynamic mirror asks for the line and turns on with the click on it", { d, d1 }, await snap(pg, "dynamic"));
await cmd(pg, "Dynamic mirror"); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await wait(200);
await click(26, 5);
await cmd(pg, "Smart dimension"); await pg.mouse.move(...(await at(35, 15))); await wait(200);
const e = await st(), i9 = await snap(pg, "dim");
await click(35, 15); await pg.keyboard.press("Enter"); await wait(300);
const e1 = await st();
check("VF-8", e.dim === "diameter" && e1.dims === 1, "the circle selected first, then Dimension: its diameter follows the cursor and one click places it", { e, e1 }, i9);
// Selected, D, then the same circle clicked again: still one pick, the next click places the value.
await undo(); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await wait(200);
await click(26, 5); await cmd(pg, "Smart dimension"); await click(26, 5);
const g = await st();
await click(35, 15); await pg.keyboard.press("Enter"); await wait(300);
const g1 = await st();
check("VF-9", g.dims === 0 && g.dim === "diameter" && g1.dims === 1, "clicking the selected item again does not place the dimension on it", { g, g1 });
await finish(browser, pg);
