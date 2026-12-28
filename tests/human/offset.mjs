// Offset entities by hand (Andrey 2026-12-28: "its not comfortable to pick lines"): pick near a curve, the whole chain
// lights up, the preview stays while the cursor goes to the wanted side, a second click makes it. Rows OF-1..16.
// OF_LANG=ru runs the wording rows in Russian.
import { open, snap, check, finish, makeBlock, idle, clickAt, dblAt, screenOf, cmd } from "./lib.mjs";
const { browser, pg } = await open("offset");
const near = (a, b, e = 0.01) => Math.abs(a - b) <= e;
await makeBlock(pg, 200, 140, 10);
await pg.keyboard.press("Escape");
await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1500); await idle(pg);
const P = (x, y) => screenOf(pg, [x, y, 0]);
const move = async (x, y, dx = 0, dy = 0) => { const [a, b] = await P(x, y); await pg.mouse.move(a + dx - 4, b + dy); await pg.mouse.move(a + dx, b + dy); await pg.waitForTimeout(80); };
const click = async (x, y, dx = 0, dy = 0) => { const [a, b] = await P(x, y); await clickAt(pg, [a + dx, b + dy]); };
const tool = async k => { await pg.keyboard.press(k); await pg.waitForTimeout(120); };
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor(), o = ed.offsetting, sk = ed.sk, Q = id => { const p = sk.ents.find(e => e.id === id); return [p.x, p.y]; };
  const pv = ed.offsetPreview.flat();
  return {
    tool: ed.tool, picked: o?.ids.size ?? 0, over: o?.over.size ?? 0, why: o?.why ?? "",
    pv: pv.length ? [Math.min(...pv.map(p => p[0])), Math.max(...pv.map(p => p[0])), Math.min(...pv.map(p => p[1])), Math.max(...pv.map(p => p[1]))].map(v => Math.round(v * 100) / 100) : null,
    lines: sk.ents.filter(e => e.t === "line" && !e.ref).map(e => [...Q(e.a), ...Q(e.b)].map(v => Math.round(v * 100) / 100)), cons: sk.ents.filter(e => e.t === "line" && e.cons && !e.ref).length,
    circles: sk.ents.filter(e => e.t === "circle" && !e.ref).map(e => Math.round(e.r * 100) / 100), dims: sk.dims.length,
    rows: [...document.querySelectorAll("#mc-pm [data-off] span")].map(e => e.textContent), status: document.getElementById("mc-status")?.textContent ?? "",
  };
});
const box = l => [Math.min(...l.flatMap(e => [e[0], e[2]])), Math.max(...l.flatMap(e => [e[0], e[2]])), Math.min(...l.flatMap(e => [e[1], e[3]])), Math.max(...l.flatMap(e => [e[1], e[3]]))];
const is = (a, b) => !!a && a.length === b.length && a.every((v, i) => near(v, b[i], 0.05));

// A rectangle 80 × 50 at (-60, -25) and a circle R12 at (60, 20).
await tool("r"); await click(-60, -25); await click(20, 25); await pg.keyboard.press("Escape");
await tool("c"); await click(60, 20); await click(72, 20); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await tool("o");
const s0 = await st();
await move(-20, 25, 0, 14);
let s = await st();
check("OF-1", s.over === 4 && is(s.pv, [-55, 15, -20, 20]), "14 px beside a side: the whole rectangle lights up and the inset previews", s, await snap(pg, "hover"));
await click(-20, 25, 0, 14);
s = await st();
check("OF-2", s.picked === 4 && s.rows.length === 1 && /4/.test(s.rows[0]) && s.lines.length === s0.lines.length, "a click there picks the closed chain and makes nothing yet", s);
await move(-20, 0); const a = await st(); const im = await snap(pg, "inside");
await move(-20, 45); const b = await st();
check("OF-3", is(a.pv, [-55, 15, -20, 20]) && is(b.pv, [-65, 25, -30, 30]), "the preview stays far from the lines and follows the side", { in: a.pv, out: b.pv }, im);
await click(-20, 45);
s = await st();
check("OF-4", s.lines.length === 8 && is(box(s.lines), [-65, 25, -30, 30]) && s.dims === s0.dims + 1 && s.tool === "offset" && !s.picked, "a click on the side makes the outer rectangle, with one dimension; the tool waits for the next curve", { box: box(s.lines), dims: s.dims, tool: s.tool }, await snap(pg, "placed"));
await pg.keyboard.press("Control+z"); await idle(pg);
s = await st();
check("OF-5", s.lines.length === 4, "one Ctrl+Z takes the offset back", { n: s.lines.length });

// Panel: Select chain off = one line; the cursor rests inside, then goes to the panel across the other sides.
await pg.click('#mc-pm [data-a="ochain"]');
await click(-20, 25); await move(-20, 5); await pg.waitForTimeout(350);
const q0 = await st();
await pg.hover('#mc-pm [data-a="orev"]', { }); await pg.waitForTimeout(150);
const q1 = await st();
check("OF-6", q0.picked === 1 && is(q0.pv, [-60, 20, 20, 20]) && is(q1.pv, q0.pv), "Select chain off picks one line; going to the panel keeps the side the cursor rested on", { q0: q0.pv, q1: q1.pv }, await snap(pg, "panel"));
await pg.click('#mc-pm [data-a="orev"]'); await pg.waitForTimeout(100);
const q2 = await st();
await move(-20, 5); const q3 = await st();
check("OF-7", is(q2.pv, [-60, 20, 30, 30]) && is(q3.pv, q2.pv), "Reverse swaps the side, and the cursor no longer changes it", { q2: q2.pv, q3: q3.pv });
await pg.keyboard.type("8"); await pg.waitForTimeout(100);
const q4 = await st();
await pg.keyboard.press("Enter"); await pg.waitForTimeout(250);
s = await st();
check("OF-8", is(q4.pv, [-60, 20, 33, 33]) && s.tool === "select" && s.lines.some(l => is(l, [-60, 33, 20, 33]) || is(l, [20, 33, -60, 33])), "8 typed over the sketch is the distance, Enter makes the copy and goes back to Select", { pv: q4.pv, tool: s.tool, last: s.lines.at(-1) });
await pg.mouse.move(700, 850); await pg.keyboard.press("Control+z"); await idle(pg);

// Esc one layer at a time, a second click drops a pick; Select chain on again.
await tool("o"); await pg.click('#mc-pm [data-a="ochain"]');
await click(-60, 0); const e1 = await st();
await click(-60, 0, 1); await pg.waitForTimeout(100); const e2 = await st();
await pg.waitForTimeout(450); await click(-60, 0); await click(72, 20); const e3 = await st();
await pg.keyboard.press("Escape"); const e4 = await st();
await pg.keyboard.press("Escape"); const e5 = await st();
check("OF-9", e1.picked === 4 && e3.picked === 5 && e3.rows.length === 2 && e4.picked === 0 && e4.tool === "offset" && e5.tool === "select", "several runs are picked together; Esc lets go of them, then leaves the tool", { e1: e1.picked, e2: e2.picked, e3: e3.rows, e4: e4.tool, e5: e5.tool });
await tool("o");
await click(-60, 0); await pg.waitForTimeout(500); await click(-60, 0);
s = await st();
check("OF-10", s.picked === 0 && s.lines.length === 4, "a click on a picked curve leaves it out again", s);
// Double-click = offset at once.
await pg.waitForTimeout(500);
{ const [x, y] = await P(72, 20); await dblAt(pg, [x + 5, y]); }
s = await st();
check("OF-11", s.circles.length === 2 && near(s.circles[1], 20), "a double-click just outside a circle offsets it at once, outwards by the 8 mm typed before", { r: s.circles, picked: s.picked });
await pg.keyboard.press("Control+z"); await idle(pg);
// Too large: the reason stands in the panel and nothing is made.
await click(72, 20); await move(60, 20);
await pg.keyboard.type("15"); await pg.waitForTimeout(120);
const w = await pg.evaluate(() => { const e = document.querySelector("#mc-pm [data-v=offwhy]"); return { shown: !e.hidden, text: e.textContent }; });
s = await st();
check("OF-12", w.shown && /radius/.test(w.text) && s.pv === null, "an offset larger than the radius says so under the distance", { w, status: s.status }, await snap(pg, "too-large"));
await pg.fill('#mc-pm [data-a="od"]', "5"); await pg.keyboard.press("Escape"); await pg.mouse.move(700, 850); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
// Preselection: two sides picked with Select (Ctrl), then O: just those two, joined at their corner.
await click(-20, 25);
await clickAt(pg, await P(20, 5), { modifiers: ["Control"] });
await tool("o"); await move(-20, 0);
s = await st();
check("OF-13", s.picked === 2 && s.rows.length === 1 && is(s.pv, [-60, 15, -25, 20]), "curves selected before Offset are all kept, joined at their corner", s, await snap(pg, "preselected"));
await click(-20, 0); s = await st();
check("OF-13b", s.lines.length === 6, "and one click on the side makes the copy", { n: s.lines.length });
await pg.keyboard.press("Control+z"); await idle(pg); await pg.keyboard.press("Escape");
// A construction line (it stopped the tool with an error before).
await click(20, 5); await tool("q"); await pg.keyboard.press("Escape"); await tool("o");
await click(20, 5); await click(35, 5);
s = await st();
check("OF-14", s.cons === 2 && s.lines.some(l => near(l[0], 25) && near(l[2], 25)), "a construction line is offset alone, as construction", { cons: s.cons, last: s.lines.at(-1) });
await pg.keyboard.press("Control+z"); await idle(pg);
// A model edge: the block's right edge, picked in the open Offset.
await move(100, 30); const m0 = await st();
await click(100, 30); const m1 = await st(); await click(85, 30); await pg.waitForTimeout(200);
s = await st();
check("OF-15", m1.picked >= 1 && s.lines.some(l => near(l[0], 95) && near(l[2], 95)), "an edge of the model is offset like a sketch line", { hint: m0.status, picked: m1.picked, last: s.lines.at(-1) }, await snap(pg, "model-edge"));
await pg.keyboard.press("Control+z"); await idle(pg);
// Right-click over the sketch offers the finish and the way out.
await click(-60, 0); { const [x, y] = await P(-20, 0); await pg.mouse.move(x, y); await pg.mouse.click(x, y, { button: "right" }); }
await pg.waitForTimeout(200);
const menu = await pg.$$eval("#mc-menu button", b => b.map(x => x.textContent.trim()));
await snap(pg, "menu");
const n0 = (await st()).lines.length;
await pg.locator("#mc-menu button", { hasText: "Make the offset" }).click(); await pg.waitForTimeout(250);
s = await st();
check("OF-16", ["Make the offset", "Reverse", "Cancel"].every(x => menu.some(m => m.endsWith(x))) && s.lines.length > n0, "right-click: Make the offset, Reverse, Cancel", { menu, n0, n: s.lines.length });
await pg.keyboard.press("Control+z"); await idle(pg);
// Select chain in the right-click menu, with the panel's Select chain off: the chain under the cursor is picked.
await tool("o"); await pg.click('#mc-pm [data-a="ochain"]');
{ const [x, y] = await P(-60, 0); await pg.mouse.move(x, y); await pg.mouse.click(x, y, { button: "right" }); }
await pg.waitForTimeout(200);
await pg.locator("#mc-menu button", { hasText: "Select chain" }).click(); await pg.waitForTimeout(200);
s = await st();
check("OF-17", s.tool === "offset" && s.picked === 3, "right-click a line, Select chain: its chain is picked for the offset", { picked: s.picked, rows: s.rows });
await pg.keyboard.press("Escape"); await pg.click('#mc-pm [data-a="ochain"]'); await pg.keyboard.press("Escape");
// The block's top face picked with Select, then Offset: its outline goes in by the distance.
await click(80, -50); await tool("o"); await move(80, -40);
s = await st();
check("OF-18", s.picked === 4 && s.rows.length === 1 && is(s.pv, [-95, 95, -65, 65]), "a model face picked, then Offset: its whole outline is previewed", { picked: s.picked, rows: s.rows, pv: s.pv, hint: s.status }, await snap(pg, "face"));
await click(80, -40); s = await st();
check("OF-18b", s.lines.some(l => near(Math.abs(l[0]), 95) && near(Math.abs(l[2]), 95)), "and a click inside makes it", { last: s.lines.at(-1) });
// Arrow keys step the distance like every number field, with the preview following.
await click(-60, 0); await move(-20, 0); await pg.focus('#mc-pm [data-a="od"]'); const k0 = await st(); await pg.keyboard.press("ArrowUp"); await pg.waitForTimeout(150);
const k1 = await st();
check("OF-19", !!k1.pv && !is(k1.pv, k0.pv), "arrow up in Distance steps it and the preview follows", { was: k0.pv, now: k1.pv, v: await pg.inputValue('#mc-pm [data-a="od"]') });
await finish(browser, pg);
