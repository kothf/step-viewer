// The three drawing commands the bugs-list sweep could not start (Andrey 2026-12-26 "Check them too"): Space dimensions
// on a view with dimensions, Default alignment on a view moved off its line, Alternate position on an assembly drawing.
// Real clicks and drags; window.__sv is only read. ONLY = S,D,A.
import { open, snap, check, finish, idle, makeBlock, openFiles } from "./lib.mjs";
const ONLY = (process.env.ONLY || "S,D,A").split(",");
const near = (a, b, t = 0.05) => Math.abs(a - b) <= t;
const tools = pg => {
  const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
  const at = async (id, fu, fv, dx = 0, dy = 0) => { const p = await pg.evaluate(id => { const p = window.__sv.drw.placement(id); return { x: p.x, y: p.y, s: p.s, box: p.box }; }, id), b = p.box;
    return sp(p.x + (fu - 0.5) * (b[2] - b[0]) * p.s + dx, p.y + (fv - 0.5) * (b[3] - b[1]) * p.s + dy); };
  const click = async xy => { await pg.mouse.move(xy[0] - 3, xy[1] - 2); await pg.mouse.move(...xy); await pg.waitForTimeout(80); await pg.mouse.click(...xy); await pg.waitForTimeout(250); };
  const drag = async (a, b) => { await pg.mouse.move(...a); await pg.mouse.down(); await pg.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await pg.mouse.move(...b, { steps: 4 }); await pg.mouse.up(); await pg.waitForTimeout(300); };
  const st = () => pg.evaluate(() => { const d = window.__sv.drw, u = document.querySelector('#drw [data-a="undo"]'); return { doc: JSON.stringify(d.doc()), sh: JSON.parse(JSON.stringify(d.doc().sheets[0])), undo: u?.title ?? "", off: !!u?.disabled, mode: d.mode(), step: document.querySelector("#drw .drw-st-msg")?.textContent.trim() ?? "",
    toasts: [...document.querySelectorAll("#toasts .toast .msg")].map(e => e.textContent), panel: (document.querySelector("#drw .drw-props")?.innerText ?? "").replace(/\s+/g, " ") }; });
  const cmd = async (tab, a, menu) => { await pg.click(`#drw [data-ctab="${tab}"]`); if (menu) await pg.click(`#drw .drw-cmds [data-a="${menu}"]`); await pg.click(`#drw .drw-cmds [data-a="${a}"], #drw .drw-cmds [data-an="${a}"]`); await pg.waitForTimeout(300); };
  const quiet = () => pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
  const newDrawing = async () => { await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await pg.click('#drw [data-ctab="layout"]'); await pg.click('#drw .drw-cmds [data-a="std3"]'); await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 }); await pg.waitForTimeout(600); };
  const undo = async () => { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(300); };
  return { sp, at, click, drag, st, cmd, quiet, newDrawing, undo };
};
const run = async (id, fn) => { if (!ONLY.includes(id)) return; const { browser, pg } = await open(`drwlast-${id}`); try { await fn(pg, tools(pg)); } catch (e) { check(`${id}-run`, false, "the steps run", String(e.message).slice(0, 400), await snap(pg, "stuck")); } await finish(browser, pg); };

await run("S", async (pg, T) => {
  await makeBlock(pg); await idle(pg); await T.newDrawing();
  const front = (await T.st()).sh.views[0].id;
  // two overall widths at uneven heights above the view, by two clicks and a place each
  for (const h of [17, 22]) { await T.cmd("annot", "dim"); await T.click(await T.at(front, 0, 1)); await T.click(await T.at(front, 1, 1)); await T.click(await T.at(front, 0.5, 1, 0, h)); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); }
  await pg.keyboard.press("Escape"); await T.click(await T.at(front, 0.5, 0.5));
  const a = await T.st(), dims = s => s.sh.annots.filter(x => x.t === "dim"), row = (s, d) => { const v = s.sh.views[0]; return d.pos[1]; };
  const box = await pg.evaluate(id => { const p = window.__sv.drw.placement(id); return { top: p.box[3], s: p.s }; }, front), off = s => dims(s).map(d => +((row(s, d) - box.top) * box.s).toFixed(2)).sort((x, y) => x - y);
  await T.quiet(); await T.cmd("annot", "dspace"); const b = await T.st(), img = await snap(pg, "spaced");
  check("DL-S1", dims(a).length === 2 && near(off(b)[0], 10) && near(off(b)[1], 18) && /Space dimensions/.test(b.undo) && !b.toasts.length, "Space dimensions puts two rows 10 and 18 mm off the view", { before: off(a), after: off(b), undo: b.undo, toasts: b.toasts }, img);
  await T.quiet(); await T.cmd("annot", "dspace"); const c = await T.st();
  await T.undo(); const d = await T.st();
  check("DL-S2", c.toasts.some(x => /already evenly/.test(x)) && c.doc === b.doc && d.doc === a.doc, "again: it says they are spaced already, and one Undo goes back to before the first", { toasts: c.toasts, undoBack: d.doc === a.doc, after: off(d) });
  await pg.keyboard.press("Control+y"); await pg.waitForTimeout(300); const e = await T.st();
  check("DL-S3", e.doc === b.doc, "Redo spaces them again", off(e));
});

await run("D", async (pg, T) => {
  await makeBlock(pg); await idle(pg); await T.newDrawing();
  const s0 = await T.st(), front = s0.sh.views[0], side = s0.sh.views.find(v => v.parent === front.id), v = s => s.sh.views.find(x => x.id === side.id), id = side.id;
  const pick = async () => T.click(await T.at(id, 0.5, 0.5));
  await pick(); await T.cmd("layout", "unalign", "valign"); const a = await T.st();
  const c0 = await T.at(id, 0.5, 0.5); await T.drag(c0, [c0[0] + 35, c0[1] - 45]); const b = await T.st(), img = await snap(pg, "moved-off");
  await pick(); await T.quiet(); await T.cmd("layout", "align", "valign"); const c = await T.st(), i2 = await snap(pg, "back-in-line");
  const f = c.sh.views[0], held = near(v(c).x, f.x, 1e-3) || near(v(c).y, f.y, 1e-3), offLine = !near(v(b).x, f.x, 1) && !near(v(b).y, f.y, 1);
  check("DL-D1", v(a).free === true && offLine && held && !v(c).free && /Default alignment/.test(c.undo) && !c.toasts.length, "a freed view dragged off its line goes back in line with its parent", { from: [side.x, side.y], off: [v(b).x, v(b).y], back: [v(c).x, v(c).y], parent: [f.x, f.y], undo: c.undo, toasts: c.toasts }, i2);
  await T.undo(); const d = await T.st(); check("DL-D2", d.doc === b.doc, "one Undo puts it back where it stood", [v(d).x, v(d).y, v(d).free], img);
  await pick(); await T.quiet(); await T.cmd("layout", "align", "valign"); await pick();
  await pg.click('#drw .drw-cmds [data-a="valign"]'); await pg.click('#drw .drw-cmds [data-a="align"]', { force: true }); await pg.waitForTimeout(300); const e = await T.st();
  check("DL-D3", e.toasts.some(x => /lined up already/.test(x)) && e.doc === c.doc, "on a view already in line it says so and changes nothing", { toasts: e.toasts, same: e.doc === c.doc });
});

await run("A", async (pg, T) => {
  await openFiles(pg, [new URL("../fixtures/ai/two-blocks.mcadasm", import.meta.url).pathname]); await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.viewer.parts.length > 1, null, { timeout: 90000 }); await pg.waitForTimeout(800);
  await T.newDrawing(); const s0 = await T.st(), id = s0.sh.views[0].id; await T.click(await T.at(id, 0.5, 0.5)); await T.quiet();
  const w = s => s.sh.views[0];
  await T.cmd("layout", "altpos"); const a = await T.st(), i1 = await snap(pg, "asks");
  await T.click(await T.at(id, 0.5, 1, 0, 12)); const miss = await T.st(); await T.quiet();
  await T.click(await T.at(id, 0, 0.3)); const b = await T.st(), i2 = await snap(pg, "picked");
  check("DL-A1", a.mode === "altpos" && /component/i.test(a.step) && !a.toasts.length && miss.mode === "altpos" && miss.doc === s0.doc && b.mode === "altpos" && b.step !== a.step && b.step.length > 0, "it asks for a component's edge, a miss keeps asking, then it asks where to", { a: a.step, miss: miss.toasts, b: b.step }, i2);
  await T.click(await T.at(id, 0, 0.3, 0, 25)); await pg.waitForTimeout(2500); const c = await T.st(), i3 = await snap(pg, "placed"), ph = await pg.evaluate(() => document.querySelectorAll("#drw svg [stroke-dasharray]").length);
  const s = await pg.evaluate(id => window.__sv.drw.placement(id).s, id);
  check("DL-A2", w(c).alt?.length === 1 && near(w(c).alt[0].dv * s, 25, 1.5) && near(w(c).alt[0].du, 0, 1.5 / s) && c.mode === "none" && /Alternate position/.test(c.undo) && /Move up/.test(c.panel), "the component is drawn a second time 25 sheet mm higher, and the panel lists the move", { alt: w(c).alt, scale: s, dashed: ph, undo: c.undo, toasts: c.toasts }, i3);
  await T.undo(); const d = await T.st(); check("DL-A3", d.doc === s0.doc, "one Undo takes it away", w(d).alt ?? null);
  await T.click(await T.at(id, 0.5, 0.5)); await T.cmd("layout", "altpos"); await T.click(await T.at(id, 0, 0.3)); await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); const e = await T.st();
  check("DL-A4", e.mode === "none" && e.doc === s0.doc, "Esc after the component leaves nothing behind", { mode: e.mode, same: e.doc === s0.doc });
  await T.quiet(); await T.click(await T.at(id, 0.5, 0.5)); await T.cmd("layout", "altpos"); await T.click(await T.at(id, 0, 0.3)); await T.click(await T.at(id, 0, 0.3)); const g = await T.st();
  check("DL-A5", g.doc === s0.doc, "a second click on the same point makes no copy on top of the component", { alt: w(g).alt ?? null, mode: g.mode, toasts: g.toasts, step: g.step }, await snap(pg, "no-move"));
});
