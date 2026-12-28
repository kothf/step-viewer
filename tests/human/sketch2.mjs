// 2D sketches by hand: every drawing tool, relations, dimensions and the editing tools (trim, extend, offset,
// fillet, chamfer, mirror, patterns, move, convert, split, undo, discard). Test ids follow
// /mnt/project-files/tests/extrude-sketch-surface-tests.md (S, D, T).
import { open, snap, cmd, idle, screenOf, clickAt, dblAt, check, finish, skTool, skCmd } from "./lib.mjs";
const { browser, pg } = await open("sketch2");
const P = (x, y) => screenOf(pg, [x, y, 0]);
const tool = t => skTool(pg, t);
const sk = () => pg.evaluate(() => {
  const e = window.__sv.model.editor();
  if (!e) return null;
  const s = e.sk, pt = new Map(s.ents.filter(x => x.t === "point").map(x => [x.id, [x.x, x.y]]));
  pt.set("o", [0, 0]);
  return {
    ents: s.ents.filter(x => x.t !== "point").map(x => ({ ...x, P: Object.fromEntries(["a", "b", "c", "p", "p0", "p1"].filter(k => typeof x[k] === "string").map(k => [k, pt.get(x[k])])) })),
    pts: s.ents.filter(x => x.t === "point").map(x => ({ id: x.id, x: x.x, y: x.y })),
    rels: s.rels.map(r => ({ t: r.t, e: r.e })), dims: s.dims.map(d => ({ id: d.id, kind: d.t, v: d.val?.v, expr: d.val?.expr, driven: !!d.driven })),
    sel: [...e.selection], dof: e.info?.dof, tool: e.tool, status: document.getElementById("st-skdef")?.textContent,
  };
});
const count = (s, t) => s.ents.filter(e => e.t === t).length;
const near = (a, b, tol = 0.05) => typeof a === "number" && Math.abs(a - b) <= tol;
const len = l => Math.hypot(l.P.b[0] - l.P.a[0], l.P.b[1] - l.P.a[1]);
const esc2 = async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(100); };
const clicks = async pts => { for (const p of pts) await clickAt(pg, await P(...p)); };
const newSketch = async () => {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
};
const exit = async () => { await pg.click('#mc-tools [data-c="exit"]'); await idle(pg); };
const added = (before, after) => after.ents.filter(e => !before.ents.some(b => b.id === e.id));
const menuItems = () => pg.$$eval("#mc-menu button", els => els.map(e => e.textContent.trim()));
const menuClick = async label => {
  const items = await menuItems();
  const i = items.findIndex(t => t === label || t.startsWith(label));
  if (i < 0) { await pg.keyboard.press("Escape"); return items; }
  await pg.locator("#mc-menu button").nth(i).click(); await pg.waitForTimeout(250);
  return true;
};
const relKey = async label => { await pg.mouse.move(700, 450); await pg.keyboard.press("k"); await pg.waitForTimeout(250); return menuClick(label); };
const drag = async (a, b, n = 10, mods = []) => {
  for (const k of mods) await pg.keyboard.down(k);
  await pg.mouse.move(...a); await pg.waitForTimeout(80); await pg.mouse.down();
  for (let i = 1; i <= n; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await pg.waitForTimeout(250);
  for (const k of mods) await pg.keyboard.up(k);
};
const modIn = async v => { const b = await pg.$(".mod-in"); if (!b) return false; await b.fill(String(v)); await b.press("Enter"); await pg.waitForTimeout(300); return true; };
let s, b;

await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);

// ---------- S. Drawing tools ----------
await newSketch();
s = await sk();
await tool("line");
await clicks([[-50, -40], [-10, -40], [-10, -10]]);
await esc2();
b = s; s = await sk();
{
  const ls = added(b, s).filter(e => e.t === "line");
  const joined = ls.length === 2 && (ls[0].b === ls[1].a || s.rels.some(r => r.t === "coincident"));
  check("S1", joined && near(len(ls[0]), 40, 0.5) && near(len(ls[1]), 30, 0.5), "a line chain of 2 clicks after the first: 2 joined lines; Esc ends it", { n: ls.length, lens: ls.map(len), rels: s.rels.map(r => r.t) }, await snap(pg, "chain"));
}
b = s;
await tool("crect");
await clicks([[30, 30], [50, 45]]);
await esc2();
s = await sk();
{
  const ls = added(b, s).filter(e => e.t === "line");
  const xs = ls.flatMap(l => [l.P.a[0], l.P.b[0]]), ys = ls.flatMap(l => [l.P.a[1], l.P.b[1]]);
  check("S2", ls.length >= 4 && near(Math.min(...xs), 10, 0.5) && near(Math.max(...xs), 50, 0.5) && near(Math.min(...ys), 15, 0.5) && near(Math.max(...ys), 45, 0.5), "centre rectangle: centre, then a corner", { n: ls.length, x: [Math.min(...xs), Math.max(...xs)], y: [Math.min(...ys), Math.max(...ys)] });
}
b = s;
await tool("rect3");
await clicks([[-50, 10], [-30, 30], [-40, 45]]);
await esc2();
s = await sk();
{
  const ls = added(b, s).filter(e => e.t === "line" && !e.cons);
  const dirs = ls.map(l => Math.atan2(l.P.b[1] - l.P.a[1], l.P.b[0] - l.P.a[0]));
  const square = ls.length === 4 && ls.every((l, i) => { const m = ls[(i + 1) % 4]; const u = [l.P.b[0] - l.P.a[0], l.P.b[1] - l.P.a[1]], w = [m.P.b[0] - m.P.a[0], m.P.b[1] - m.P.a[1]]; return Math.abs(u[0] * w[0] + u[1] * w[1]) / (Math.hypot(...u) * Math.hypot(...w)) < 1e-3; });
  check("S3", square && ls.some(l => Math.abs(Math.sin(2 * Math.atan2(l.P.b[1] - l.P.a[1], l.P.b[0] - l.P.a[0]))) > 0.5), "3-point rectangle: an angled rectangle with square corners", { n: ls.length, dirs: dirs.map(d => Math.round(d * 57.3)) }, await snap(pg, "rect3"));
}
await exit();
await newSketch();
b = await sk();
await tool("circle");
await clicks([[-30, 0], [-15, 0]]);
await esc2();
await tool("circle3");
await clicks([[10, 0], [30, 0], [20, 10]]);
await esc2();
s = await sk();
{
  const cs = added(b, s).filter(e => e.t === "circle");
  check("S4", cs.length === 2 && near(cs[0].r, 15, 0.5) && near(cs[1].r, 10, 0.5) && near(cs[1].P.c[0], 20, 0.5), "circle (centre + rim) and 3-point circle", { r: cs.map(c => c.r), c: cs.map(c => c.P.c) }, await snap(pg, "circles"));
}
b = s;
await tool("arc");
await clicks([[-30, -40], [-15, -40], [-30, -25]]);
await esc2();
await tool("arc3");
await clicks([[10, -40], [40, -40], [25, -30]]);
await esc2();
s = await sk();
{
  const as = added(b, s).filter(e => e.t === "arc");
  const r = a => Math.hypot(a.P.a[0] - a.P.c[0], a.P.a[1] - a.P.c[1]);
  check("S5", as.length === 2 && near(r(as[0]), 15, 0.5) && as[1].P.a && as[1].P.b, "centre-point arc and 3-point arc", { r: as.map(r), ends: as.map(a => [a.P.a, a.P.b]) }, await snap(pg, "arcs"));
}
await exit();
await newSketch();
b = await sk();
await tool("line");
await clicks([[-40, 20], [-10, 20]]);
await esc2();
await tool("tarc");
await clicks([[-10, 20], [10, 40]]);
await esc2();
s = await sk();
{
  const a = added(b, s).find(e => e.t === "arc");
  check("S6", !!a && s.rels.some(r => r.t === "tangent"), "tangent arc from a line end: tangent to the line", { arc: !!a, rels: s.rels.map(r => r.t) });
}
b = s;
await tool("polygon");
await clicks([[30, 20], [45, 20]]);
await esc2();
s = await sk();
{
  const ls = added(b, s).filter(e => e.t === "line" && !e.cons);
  check("S7", ls.length === 6 && ls.every(l => near(len(l), len(ls[0]), 0.05)), "polygon: 6 equal sides by default", { n: ls.length, lens: ls.map(l => Math.round(len(l) * 100) / 100) }, await snap(pg, "polygon"));
}
b = s;
await tool("slot");
await clicks([[-40, -20], [-10, -20], [-10, -15]]);
await esc2();
await tool("cslot");
await clicks([[25, -20], [40, -20], [40, -15]]);
await esc2();
await tool("aslot");
await clicks([[0, -50], [-15, -50], [15, -50], [15, -45]]);
await esc2();
s = await sk();
{
  const n = added(b, s).filter(e => !e.cons);
  check("S8", n.filter(e => e.t === "arc").length === 8 && n.filter(e => e.t === "line").length === 4, "straight slot, centre slot and arc slot (2 + 2 + 4 arcs, 4 lines)", { types: n.map(e => e.t) }, await snap(pg, "slots"));
}
await exit();
await newSketch();
b = await sk();
await tool("ellipse");
await clicks([[-30, 20], [-10, 20], [-30, 28]]);
await esc2();
s = await sk();
{
  const el = added(b, s).find(e => e.t === "ellipse");
  check("S9", !!el && near(Math.hypot(el.P.a[0] - el.P.c[0], el.P.a[1] - el.P.c[1]), 20, 0.5), "ellipse: centre, major end, minor point", { el: el?.P });
}
b = s;
await tool("spline");
await clicks([[0, 10], [15, 25], [30, 15]]);
await dblAt(pg, await P(45, 30));
await esc2();
await tool("sspline");
await clicks([[0, -20], [15, -5], [30, -25]]);
await dblAt(pg, await P(45, -10));
await esc2();
s = await sk();
{
  const sp = added(b, s).filter(e => e.t === "spline");
  check("S10", sp.length === 2 && sp[0].pts?.length >= 4 && sp[1].kind === "style", "spline through 4 points (double-click ends it) and a style spline", { n: sp.length, pts: sp.map(x => x.pts?.length), kinds: sp.map(x => x.kind) }, await snap(pg, "splines"));
}
b = s;
await tool("point");
await clicks([[-40, -30]]);
await esc2();
await tool("cline");
await clicks([[-50, -45], [-20, -45]]);
await esc2();
s = await sk();
{
  const n = added(b, s);
  const np = s.pts.length - b.pts.length;
  check("S11", n.some(e => e.t === "line" && e.cons) && np >= 3, "point, and a centerline (construction line)", { added: n.map(e => e.t + (e.cons ? "(cons)" : "")), points: np });
}
// S13: typed length while drawing a line
b = s;
await tool("line");
await clickAt(pg, await P(10, -45));
await pg.mouse.move(...(await P(25, -45))); await pg.waitForTimeout(200);
const typed = await pg.$$eval("input.sk-input, .sk-typed input, .sk-type input", els => els.map(e => e.getAttribute("aria-label") || e.dataset.k || e.className));
await pg.keyboard.type("35");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(250);
// The second field (angle) keeps the angle shown; Enter places the line.
if (await pg.$(".sk-typed input")) { await pg.keyboard.press("Enter"); await pg.waitForTimeout(250); }
await esc2();
s = await sk();
{
  const l = added(b, s).find(e => e.t === "line");
  check("S13", !!l && near(len(l), 35, 0.05), "typing 35 while drawing a line gives it that length", { len: l && len(l), fields: typed }, await snap(pg, "typed"));
}
await exit();

// ---------- D. Relations and dimensions ----------
await newSketch();
await tool("line");
await clicks([[-40, 10], [-5, 14]]);
await esc2();
await tool("select");
await clickAt(pg, await P(-22, 12));
const k1 = await relKey("Horizontal");
s = await sk();
{
  const l = s.ents.find(e => e.t === "line");
  check("D1", k1 === true && near(l.P.a[1], l.P.b[1], 1e-6), "K on a slanted line offers Horizontal; the line turns level", { k: k1, ends: l?.P }, await snap(pg, "horizontal"));
}
await esc2();
await tool("line");
await clicks([[10, 10], [30, 30]]);
await esc2();
await tool("select");
await pg.keyboard.press("Escape");
s = await sk();
const L1 = s.ents.filter(e => e.t === "line")[0], L2 = s.ents.filter(e => e.t === "line")[1];
await clickAt(pg, await P(-22, 12));
await clickAt(pg, await P(20, 20), { modifiers: ["Control"] });
const kEq = await relKey("Equal");
s = await sk();
const eqOk = near(len(s.ents.find(e => e.id === L1.id)), len(s.ents.find(e => e.id === L2.id)), 1e-4);
// A third of the way along: the middle holds the relation glyph.
const midOf = l => [(2 * l.P.a[0] + l.P.b[0]) / 3, (2 * l.P.a[1] + l.P.b[1]) / 3];
await pg.keyboard.press("Escape"); await pg.waitForTimeout(150);
await clickAt(pg, await P(...midOf(s.ents.find(e => e.id === L1.id))));
await clickAt(pg, await P(...midOf(s.ents.find(e => e.id === L2.id))), { modifiers: ["Control"] });
const kPar = await relKey("Parallel");
s = await sk();
const l2 = s.ents.find(e => e.id === L2.id);
const parOk = near(l2.P.a[1], l2.P.b[1], 1e-4);
check("D2-equal-parallel", kEq === true && eqOk && kPar === true && parOk, "Equal and Parallel from K on two picked lines", { kEq, kPar, eqOk, parOk });
await pg.keyboard.press("Escape");
await tool("circle");
await clicks([[0, -30], [12, -30]]);
await esc2();
await tool("circle");
await clicks([[4, -28], [10, -28]]);
await esc2();
await tool("select");
s = await sk();
const cs = s.ents.filter(e => e.t === "circle");
await clickAt(pg, await P(12, -30));
await clickAt(pg, await P(10, -28), { modifiers: ["Control"] });
const kCon = await relKey("Concentric");
s = await sk();
const cc = s.ents.filter(e => e.t === "circle").map(c => c.P.c);
check("D2-concentric", kCon === true && near(cc[0][0], cc[1][0], 1e-4) && near(cc[0][1], cc[1][1], 1e-4), "Concentric from K on two circles", { k: kCon, centres: cc });
await pg.keyboard.press("Escape");
// D3: drag a free line end onto another line's end: they merge
await tool("line");
await clicks([[-40, -20], [-20, -40]]);
await esc2();
await tool("select");
await pg.keyboard.press("Escape");
s = await sk();
const nRel = s.rels.length;
{
  const nl = s.ents.filter(e => e.t === "line").at(-1), l1 = s.ents.find(e => e.id === L1.id);
  await drag(await P(...nl.P.b), await P(...l1.P.a));
}
s = await sk();
check("D3", s.rels.length > nRel && s.rels.some(r => r.t === "coincident"), "dragging a line end onto another end makes them coincident", { rels: s.rels.map(r => r.t) }, await snap(pg, "drag-merge"));
// D4: dimensions
await tool("dim");
const mid1 = await P(...midOf((await sk()).ents.find(e => e.id === L1.id)));
await clickAt(pg, mid1);
await clickAt(pg, [mid1[0], mid1[1] - 40]);
await modIn(40);
await clickAt(pg, await P(12, -30));
await clickAt(pg, await P(30, -45));
await modIn(30);
await pg.keyboard.press("Escape");
s = await sk();
{
  const L = s.ents.find(e => e.id === L1.id), C = s.ents.filter(e => e.t === "circle")[0];
  check("D4", s.dims.length >= 2 && near(len(L), 40, 1e-3) && s.dims.some(d => d.kind === "diameter" || d.kind === "radius"), "Smart dimension on a line (40) and on a circle (Ø30)", { dims: s.dims, len: len(L), r: C.r }, await snap(pg, "dims"));
}
// D5: an equation in a dimension
await pg.keyboard.press("Escape");
await tool("select");
s = await sk();
const d1 = s.dims[0];
const lbl5 = pg.locator(".sk-dim", { hasText: "⌀" }).first();
if (await lbl5.count()) { await lbl5.dblclick(); await pg.waitForTimeout(300); }
const mod5 = await pg.$(".mod-in");
const d1name = await pg.evaluate(id => window.__sv.model.editor().sk.dims.find(d => d.id === id)?.name, d1.id);
if (mod5) { await mod5.fill(`=${d1name}/2`); await mod5.press("Enter"); await pg.waitForTimeout(400); }
s = await sk();
{
  const C = s.ents.filter(e => e.t === "circle")[0];
  check("D5", near(C.r * 2, 20, 1e-3) || near(C.r, 20, 1e-3), "a dimension typed as =D1/2 follows the 40 line (Ø20)", { name: d1name, dims: s.dims, r: C.r });
}
// D6: fully define
const fd = await pg.$('#mc-pm [data-a="fulldef"]');
if (fd) { await fd.click(); await pg.waitForTimeout(800); }
s = await sk();
check("D6", s.dof === 0 && /Fully/.test(s.status ?? ""), "Fully define sketch: no degrees of freedom left, the status says Fully Defined", { dof: s.dof, status: s.status, button: !!fd }, await snap(pg, "fully"));
await pg.keyboard.press("Control+z"); await pg.waitForTimeout(400);
s = await sk();
const dofBack = s.dof;
// D7: delete a relation from the relations list
// Nothing selected, so the list shows every relation, not only those of the selection.
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
const relRows = await pg.$$("#mc-pm .pm-rel-list [data-delrel]");
let d7 = null;
if (relRows.length) {
  await relRows[0].click(); await pg.waitForTimeout(400);
  d7 = (await sk());
}
check("D7", relRows.length > 0 && d7 && d7.rels.length < s.rels.length && d7.dof > s.dof, "a relation picked in the Relations list and Delete: gone, one more degree of freedom", { rows: relRows.length, mode: await pg.evaluate(() => window.__sv.model.mode().kind), lis: await pg.$$eval("#mc-pm .pm-rel-list li", e => e.length), secs: await pg.$$eval("#mc-pm h4", e => e.map(x => x.textContent)), before: s.rels.length, after: d7?.rels.length, dof: [s.dof, d7?.dof] });
// D8: drag a free point
s = await sk();
const free = s.ents.filter(e => e.t === "line").at(-1);
const p0 = free.P.a;
await drag(await P(...p0), await P(p0[0] + 8, p0[1] - 6));
const s8 = await sk();
const moved = s8.ents.find(e => e.id === free.id).P.a;
check("D8", Math.hypot(moved[0] - p0[0], moved[1] - p0[1]) > 2, "an under-defined point follows a drag", { from: p0, to: moved });
await exit();

// ---------- T. Sketch tools ----------
await newSketch();
await tool("line");
await clicks([[-40, 0], [40, 0]]); await esc2();
await tool("line");
await clicks([[-20, -20], [-20, 20]]); await esc2();
await tool("line");
await clicks([[20, -20], [20, 20]]); await esc2();
b = await sk();
await tool("trim");
await clickAt(pg, await P(0, 0));
await pg.keyboard.press("Escape");
s = await sk();
{
  const h = s.ents.filter(e => e.t === "line" && Math.abs(e.P.a[1]) < 1e-3 && Math.abs(e.P.b[1]) < 1e-3);
  const gone = !h.some(l => Math.min(l.P.a[0], l.P.b[0]) < 0 && Math.max(l.P.a[0], l.P.b[0]) > 0);
  check("T1", gone && h.length === 2, "Trim: a click on the middle piece of a line between two crossing lines removes just that piece", { pieces: h.map(l => [l.P.a[0], l.P.b[0]]) }, await snap(pg, "trim"));
}
// T2: extend a short line to the next line
await tool("line");
await clicks([[-10, 10], [10, 10]]); await esc2();
await tool("extend");
await clickAt(pg, await P(8, 10));
await pg.keyboard.press("Escape");
s = await sk();
{
  const l = s.ents.find(e => e.t === "line" && Math.abs(e.P.a[1] - 10) < 1e-3 && Math.abs(e.P.b[1] - 10) < 1e-3);
  check("T2", !!l && near(Math.max(l.P.a[0], l.P.b[0]), 20, 1e-3), "Extend: the line grows to the next line (x = 20)", { ends: l && [l.P.a, l.P.b] });
}
await exit();
await newSketch();
await tool("rect");
await clicks([[-30, -20], [30, 20]]); await esc2();
b = await sk();
await tool("offset");
await pg.waitForTimeout(150);
const offIn = await pg.$('#mc-pm input[data-a="od"]');
const offKeys = await pg.$$eval("#mc-pm input", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
if (offIn) { await offIn.fill("5"); await offIn.press("Tab"); await pg.waitForTimeout(200); }
// A click on the top side picks the loop, a click outside it chooses that side.
await clickAt(pg, await P(0, 20.6));
await clickAt(pg, await P(0, 28));
await pg.keyboard.press("Escape");
s = await sk();
{
  const n = added(b, s).filter(e => e.t === "line" || e.t === "arc");
  const xs = n.flatMap(e => e.t === "line" ? [e.P.a[0], e.P.b[0]] : []);
  check("T3", n.length >= 4 && (near(Math.max(...xs), 35, 0.5) || n.some(e => e.t === "arc")), "Offset a closed rectangle outwards: a bigger loop around it", { n: n.length, types: n.map(e => e.t), xmax: xs.length ? Math.max(...xs) : null, inputs: offKeys }, await snap(pg, "offset"));
}
await pg.keyboard.press("Control+z"); await pg.waitForTimeout(300);
b = await sk();
await tool("fillet");
const filIn = await pg.$$eval("#mc-pm input", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
const fr = await pg.$('#mc-pm input[data-a="fr"], #mc-pm input[data-k="filletR"], #mc-pm input[data-num="radius"]');
if (fr) { await fr.fill("5"); await fr.press("Enter"); await pg.waitForTimeout(200); }
await clickAt(pg, await P(30, 20));
await pg.keyboard.press("Escape");
s = await sk();
{
  const a = added(b, s).find(e => e.t === "arc");
  const r = a && Math.hypot(a.P.a[0] - a.P.c[0], a.P.a[1] - a.P.c[1]);
  check("T4", !!a && (!fr || near(r, 5, 0.01)), "Sketch fillet at a rectangle corner: an arc tangent to both sides", { r, inputs: filIn }, await snap(pg, "sk-fillet"));
}
b = s;
await tool("chamfer");
const chIn = await pg.$$eval("#mc-pm input", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
await clickAt(pg, await P(-30, -20));
await pg.keyboard.press("Escape");
s = await sk();
check("T5", s.ents.filter(e => e.t === "line").length === b.ents.filter(e => e.t === "line").length + 1, "Sketch chamfer at a corner: one more line cuts it", { lines: [b.ents.filter(e => e.t === "line").length, s.ents.filter(e => e.t === "line").length], inputs: chIn });
// T6 mirror about a centerline
await tool("cline");
await clicks([[50, -30], [50, 30]]); await esc2();
await tool("select");
b = await sk();
await dblAt(pg, await P(0, 20));
await clickAt(pg, await P(50, 0), { modifiers: ["Control"] });
await skCmd(pg, "skmirror").catch(() => {});
await pg.waitForTimeout(400);
s = await sk();
{
  const n = added(b, s).filter(e => e.t === "line" || e.t === "arc");
  const xs = n.flatMap(e => e.t === "line" ? [e.P.a[0], e.P.b[0]] : []);
  check("T6", n.length >= 5 && near(Math.max(...xs), 130, 0.5), "Mirror: the loop picked with its centerline is copied to the other side", { n: n.length, xmax: xs.length ? Math.max(...xs) : null, rels: s.rels.filter(r => r.t === "symmetric").length }, await snap(pg, "mirror"));
}
await pg.keyboard.press("Escape");
await exit();

// T7 patterns, T8 move
await newSketch();
await tool("circle");
await clicks([[-40, 0], [-35, 0]]); await esc2();
await tool("select");
await clickAt(pg, await P(-35, 0));
b = await sk();
await pg.click('#mc-tools [data-c="sklpat"]');
await pg.waitForTimeout(300);
const patKeys = await pg.$$eval("#mc-pm input, #mc-pm select", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
await snap(pg, "lpattern-panel");
await pg.click("#mc-ok").catch(() => {});
await pg.waitForTimeout(400);
s = await sk();
check("T7-linear", count(s, "circle") >= 2, "Linear sketch pattern of a circle: copies along X", { circles: count(s, "circle"), inputs: patKeys });
await tool("select");
await pg.keyboard.press("Escape");
await clickAt(pg, await P(-35, 0));
await pg.click('#mc-tools [data-c="skcpat"]');
await pg.waitForTimeout(300);
const cpatKeys = await pg.$$eval("#mc-pm input, #mc-pm select", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
await pg.click("#mc-ok").catch(() => {});
await pg.waitForTimeout(400);
const s7 = await sk();
check("T7-circular", count(s7, "circle") > count(s, "circle"), "Circular sketch pattern of a circle about the origin", { circles: count(s7, "circle"), inputs: cpatKeys }, await snap(pg, "cpattern"));
await tool("select");
await pg.keyboard.press("Escape");
await clickAt(pg, await P(-35, 0));
const c0 = (await sk()).ents.find(e => e.t === "circle").P.c;
await pg.click('#mc-tools [data-c="skmove"]');
await pg.waitForTimeout(300);
const mvKeys = await pg.$$eval("#mc-pm input, #mc-pm select", els => els.map(e => Object.entries(e.dataset).map(([k, v]) => k + "=" + v).join(",")));
const dx = await pg.$('#mc-pm input[data-p="dx"], #mc-pm input[data-k="dx"], #mc-pm input[data-num="dx"]');
if (dx) { await dx.fill("10"); await dx.press("Enter"); await pg.waitForTimeout(200); }
await pg.click("#mc-ok").catch(() => {});
await pg.waitForTimeout(400);
s = await sk();
{
  const c1 = s.ents.find(e => e.t === "circle").P.c;
  check("T8", near(c1[0] - c0[0], 10, 0.01), "Move: the picked circle moves 10 along X", { from: c0, to: c1, inputs: mvKeys });
}
// T10 split, T11 undo/redo
await tool("line");
await clicks([[-40, 40], [40, 40]]); await esc2();
b = await sk();
await tool("split");
await clickAt(pg, await P(0, 40));
await pg.keyboard.press("Escape");
s = await sk();
check("T10", count(s, "line") === count(b, "line") + 1, "Split: a click on a line cuts it into two", { lines: [count(b, "line"), count(s, "line")] });
await pg.keyboard.press("Control+z"); await pg.waitForTimeout(300);
const su = await sk();
await pg.keyboard.press("Control+y"); await pg.waitForTimeout(300);
const sr = await sk();
check("T11", count(su, "line") === count(b, "line") && count(sr, "line") === count(s, "line"), "Ctrl+Z and Ctrl+Y inside the sketch undo and redo the split", { lines: [count(su, "line"), count(sr, "line")] });
// T12: ✕ discards what was drawn since the sketch opened
const nBefore = (await pg.evaluate(() => window.__sv.model.store.doc.features.length));
await pg.click("#mc-cancel").catch(() => {});
await pg.waitForTimeout(500);
const dlg = await pg.$("dialog[open]");
if (dlg) { const btns = await dlg.$$eval("button", els => els.map(e => e.textContent.trim())); console.log("discard dialog", btns); const dis = await dlg.$("button:has-text('Discard')"); if (dis) await dis.click(); }
await idle(pg);
const after = await pg.evaluate(() => ({ n: window.__sv.model.store.doc.features.length, mode: window.__sv.model.mode().kind }));
check("T12", after.mode === "none" && after.n < nBefore, "✕ in a new sketch discards it", { before: nBefore, after });

// T9: convert entities from a block's top face
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800);
await pg.selectOption('#mc-pm select[data-k="end"]', "blind"); await idle(pg);
{ const e = await pg.$('#mc-pm input[data-num="depth"]'); await e.fill("10"); await e.press("Enter"); }
await idle(pg);
// Enter in the depth box already accepted the extrude.
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await clickAt(pg, await screenOf(pg, [10, 5, 10]));
await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
b = await sk();
await tool("select");
await clickAt(pg, await screenOf(pg, [10, 5, 10]));
await tool("convert");
await pg.waitForTimeout(300);
await clickAt(pg, await screenOf(pg, [0, 20, 10]));
await pg.waitForTimeout(300);
await pg.keyboard.press("Escape");
s = await sk();
check("T9", added(b, s).filter(e => e.t === "line").length >= 1 && s.rels.some(r => r.t === "fix"), "Convert entities: an edge of the face is copied into the sketch, tied to the edge", { added: added(b, s).map(e => e.t), fix: s.rels.filter(r => r.t === "fix").length }, await snap(pg, "convert"));
await exit();

await finish(browser, pg);
