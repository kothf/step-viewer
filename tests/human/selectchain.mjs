// Select chain from the sketch's right-click menu (Andrey 2026-12-28: "inside the sketch, there should be select chain
// option by right click"). Every click is a real one. Rows SC-1..12; HT_LANG=ru runs them with the Russian interface.
//   node tests/human/selectchain.mjs
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, dblAt, cmd, skCmd } from "./lib.mjs";
import { line, rect, circle, sketchOn } from "./funclib.mjs";
const ru = process.env.HT_LANG === "ru";
const LABEL = ru ? "Выбрать цепочку" : "Select chain";
const { browser, pg } = await open(ru ? "selectchain-ru" : "selectchain");
await makeBlock(pg, 100, 60, 10);
await pg.keyboard.press("Escape");
await sketchOn(pg, [0, 0, 10]);
// off the plate, at the sketch's height: an open chain, a line with a construction leg, a lone circle
const Z = 10, S = (x, y) => screenOf(pg, [x, y, Z]);
const st = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor(), of = id => ed.sk.ents.find(e => e.id === id);
  return { tool: ed.tool, n: ed.selection.size, kinds: [...ed.selection].map(id => of(id)?.t + (of(id)?.cons ? "*" : "")).sort().join(),
    picks: ed.modelPicks.map(i => i.kind + i.loops[0].length).join(), conv: ed.converting?.items.map(i => i.kind + i.loops[0].length).join() ?? "", pattern: ed.pattern?.kind ?? "",
    toast: [...document.querySelectorAll(".toast")].map(t => t.textContent).join("|") };
});
const esc = async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const menu = () => pg.$$eval("#mc-menu:not([hidden]) button", b => b.map(x => x.textContent.trim()));
const right = async (x, y) => { await clickAt(pg, await S(x, y), { button: "right" }); return menu(); };
const chain = async () => { await pg.locator("#mc-menu button").filter({ hasText: LABEL }).first().click(); await pg.waitForTimeout(250); return st(); };
const shut = async () => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(100); };

await pg.mouse.move(500, 500); await pg.keyboard.press("f"); await pg.waitForTimeout(700);
await line(pg, [-40, 40, Z], [-10, 48, Z], [10, 40, Z], [35, 52, Z]);
await circle(pg, [60, 20, Z], [66, 20, Z]);
await rect(pg, [58, -5, Z], [75, -22, Z]);
await esc();
if (ru) { await pg.click("#lang-btn").catch(() => {}); await pg.waitForTimeout(500); if (!(await pg.evaluate(() => document.documentElement.lang === "ru"))) console.log("language button did not switch"); }

let m = await right(-25, 44);
const shot = await snap(pg, "menu");
let s = await chain();
check("SC-1", m[0] === LABEL && s.kinds === "line,line,line", "right-click on one line: Select chain is the first row and takes the 3 joined lines", { m, s }, await snap(pg, "chain")); void shot;
await esc();
m = await right(-10, 48); s = await chain();
check("SC-2", s.kinds === "line,line,line", "right-click on a corner takes the same chain", s);
await esc();
// two sides picked with Ctrl, one from each shape
await clickAt(pg, await S(-25, 44)); await clickAt(pg, await S(66, -5), { modifiers: ["Control"] });
m = await right(66, -5); s = await chain();
check("SC-3", s.n === 7, "with a line of each shape selected, both whole chains are selected", s);
await esc();
await pg.click('#mc-tools [data-c="sk:line"]');
m = await right(66, -5); s = await chain();
check("SC-4", s.tool === "select" && s.n === 4, "with the Line tool on, the same row goes back to Select and takes the rectangle", { m, s });
await esc();
m = await right(66, 20);
check("SC-5", m.length > 0 && !m.includes(LABEL), "a circle has no ends: no Select chain", m); await shut(); await esc();
await rect(pg, [82, 20, Z], [92, 10, Z]); await esc();
await clickAt(pg, await S(82, 15)); await pg.keyboard.press("Delete"); await clickAt(pg, await S(92, 15)); await pg.keyboard.press("Delete"); await pg.waitForTimeout(200);
await right(87, 20); s = await chain();
check("SC-6", s.n === 1 && s.toast.includes(ru ? "ничего не присоединено" : "Nothing more is joined"), "a lone line says that nothing more is joined to it", s, await snap(pg, "lone"));
await esc();
await dblAt(pg, await S(66, -5)); s = await st();
check("SC-7", s.n === 4, "a double-click still takes the chain", s);
await esc();
// model edges: the plate's top outline
m = await right(-20, -30); s = await chain();
check("SC-8", s.picks === "chain4" && s.tool === "select", "right-click on a model edge picks the 4 edges round the face", { m, s }, await snap(pg, "model"));
const before = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t === "line" && !e.ref).length);
await skCmd(pg, "sk:convert").catch(() => cmd(pg, ru ? "Преобразование объектов" : "Convert entities")); await pg.waitForTimeout(400);
const after = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t === "line" && !e.ref).length);
check("SC-9", after === before + 4, "Convert entities then copies those 4 edges at once", { before, after });
await pg.mouse.move(500, 500); await pg.keyboard.press("Control+z"); await pg.waitForTimeout(400); await esc();
await pg.click('#mc-tools [data-c="sk:convert"]'); await pg.waitForTimeout(200);
m = await right(-20, -30); s = await chain();
check("SC-10", s.conv === "chain4", "inside Convert entities the same right-click adds the chain to the list", { m, s }, await snap(pg, "convert"));
await pg.click("#mc-pm [data-a=pcancel]"); await esc();
// inside Mirror
await skCmd(pg, "skmirror"); await pg.waitForTimeout(300);
m = await right(66, -5);
const shotM = await snap(pg, "mirror-menu");
s = await chain();
check("SC-11", s.pattern === "mirror" && s.n === 4 && m[0] === LABEL && m.length === 3, "in Mirror the row adds the whole chain to the entities to mirror, beside OK and Cancel", { m, s }, shotM);
await right(66, -5); await pg.locator("#mc-menu button").last().click(); await pg.waitForTimeout(200); s = await st();
check("SC-12", s.pattern === "", "Cancel in that menu closes Mirror", s);
await finish(browser, pg);
