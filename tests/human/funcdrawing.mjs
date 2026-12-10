// Functional drawing tests (G rows of docs/functional-tests.md): what each drawing command makes, checked against
// values worked out by hand. The part is the drawings exam plate (100 × 60 × 20, a Ø6.6 hole at x 25, a counterbore
// at x −25), made by clicks. Every action is a real click, key or pick; window.__sv is only read.
import { open, snap, check, finish, idle, clickAt, openFiles } from "./lib.mjs";
import { makePlate } from "./drwpart.mjs";
import { existsSync, readFileSync } from "node:fs";
const MODELS = process.env.HT_MODELS || "/mnt/project-files/tests/drw";
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = id => !ONLY || ONLY.some(o => id.startsWith(o));
const { browser, pg } = await open("funcdrawing");
const files = {};
pg.on("download", async d => { const p = await d.path().catch(() => null); if (p) files[d.suggestedFilename()] = readFileSync(p); });
if (existsSync(`${MODELS}/Plate.mcadprt`)) await openFiles(pg, [`${MODELS}/Plate.mcadprt`]);
else await makePlate(pg);
await idle(pg);

const drw = {
  doc: () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.drw.doc()))),
  views: async () => (await drw.doc()).sheets[0].views,
  annots: async () => (await drw.doc()).sheets[0].annots ?? [],
  pl: id => pg.evaluate(id => { const p = window.__sv.drw.placement(id); return p && { x: p.x, y: p.y, s: p.s, box: p.box }; }, id).then(p => p && { ...p, at: (u, v) => [p.x + (u - (p.box[0] + p.box[2]) / 2) * p.s, p.y + (v - (p.box[1] + p.box[3]) / 2) * p.s] }),
  sp: (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]),
  texts: () => pg.evaluate(() => window.__sv.drw.prims().filter(p => p.t === "t").map(p => p.s)),
  ready: () => pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 }),
};
const cmdA = async a => {
  const tab = await pg.evaluate(a => document.querySelector(`#drw .drw-cmds [data-a="${a}"]`)?.closest("[data-cpane]")?.dataset.cpane ?? null, a);
  if (tab) await pg.click(`#drw [data-ctab="${tab}"]`);
  await pg.click(`#drw .drw-cmds [data-a="${a}"]`);
};
const tool = async k => {
  await pg.click('#drw [data-ctab="annot"]');
  const menu = await pg.evaluate(k => { const b = document.querySelector(`#drw .drw-cmds [data-an="${k}"]`); return b?.closest(".drw-menu") ? b.closest(".drw-dd").querySelector("button").dataset.a : null; }, k);
  if (menu) await pg.click(`#drw .drw-cmds [data-a="${menu}"]`);
  await pg.click(`#drw .drw-cmds [data-an="${k}"]`);
};
const click = async ([x, y]) => { await clickAt(pg, await drw.sp(x, y)); await pg.waitForTimeout(250); };
const num = s => { const m = /^[^\d-]*(-?\d+(?:[.,]\d+)?)/.exec(s ?? ""); return m ? Number(m[1].replace(",", ".")) : NaN; };
const newTexts = (a, b) => { const left = [...a]; return b.filter(s => { const i = left.indexOf(s); if (i >= 0) { left.splice(i, 1); return false; } return true; }); };
const near = (a, b, tol = 1e-3) => typeof a === "number" && Math.abs(a - b) <= tol;
const has = (list, v) => list.some(s => near(num(s), v, 0.005));
async function dimBy(picks, place) {
  const t0 = await drw.texts(), n0 = (await drw.annots()).filter(a => a.t === "dim").length;
  await cmdA("dim");
  for (const p of picks) await click(p);
  await click(place);
  await pg.waitForTimeout(400);
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
  const dims = (await drw.annots()).filter(a => a.t === "dim");
  return { made: dims.length - n0, added: newTexts(t0, await drw.texts()), dim: dims.at(-1) };
}

// ---- New drawing, Standard 3 views
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 180000 });
await cmdA("std3");
await drw.ready();
await pg.waitForTimeout(800);
let vs = await drw.views();
const sheet = (await drw.doc()).sheets[0];
const front = vs.find(v => !v.parent), top = vs.find(v => v.parent && v.side?.[1]), side = vs.find(v => v.parent && v.side?.[0]);
const pf = await drw.pl(front.id), pt = top && await drw.pl(top.id), ps = side && await drw.pl(side.id);
const size = b => b && [Math.round((b[2] - b[0]) * 1e4) / 1e4, Math.round((b[3] - b[1]) * 1e4) / 1e4];
let img = await snap(pg, "std3");
if (want("G-std3")) {
  check("G-std3", vs.length === 3 && JSON.stringify(size(pf.box)) === "[100,20]" && JSON.stringify(size(pt?.box)) === "[100,60]" && JSON.stringify(size(ps?.box)) === "[60,20]" && pf.s === pt.s && pf.s === ps.s,
    "Standard 3 views: front 100 × 20, top 100 × 60, side 60 × 20, all at the sheet's scale", { front: size(pf.box), top: size(pt?.box), side: size(ps?.box), s: [pf.s, pt?.s, ps?.s], scale: sheet.scale }, img);
  // Third angle: the top view above the front, the right view on the right; first angle: the other way round.
  const third = sheet.projection === "third", above = pt.y > pf.y, sideRight = ps.x > pf.x;
  // Standard 3 views: third angle = front, top above, right view on the right; first angle = top below, left view on the right.
  check("G-align", near(pt.x, pf.x) && near(ps.y, pf.y) && above === third && sideRight,
    "the projected views line up with the front (same x for the top, same y for the side) and sit on the side the projection method says", { proj: sheet.projection, front: [pf.x, pf.y], top: [pt.x, pt.y], side: [ps.x, ps.y, side.side] }, img);
}

// ---- Dimensions: picks on edges and on hole centres read the model's sizes.
const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
if (want("G-dim")) {
  const [um, vm] = mid(pt.box), [fu, fv] = mid(pf.box);
  const w = await dimBy([pt.at(um + 10, pt.box[3])], pt.at(um + 10, pt.box[3] + 12 / pt.s));
  const h = await dimBy([pt.at(pt.box[2], vm + 5)], pt.at(pt.box[2] + 12 / pt.s, vm + 5));
  const d = await dimBy([pf.at(pf.box[2], fv)], pf.at(pf.box[2] + 12 / pf.s, fv));
  img = await snap(pg, "dims");
  check("G-dim-edges", w.made === 1 && has(w.added, 100) && h.made === 1 && has(h.added, 60) && d.made === 1 && has(d.added, 20),
    "Smart dimension on the top view's long edge reads 100, its short edge 60, the front view's side edge 20", { w: w.added, h: h.added, d: d.added }, img);
  // Two hole centres 50 apart: picking both centre points gives a 50 dimension.
  const c = await dimBy([pt.at(um + 25, vm), pt.at(um - 25, vm)], pt.at(um, vm - 22 / pt.s));
  check("G-dim-centres", c.made === 1 && has(c.added, 50), "a dimension between the two hole centres reads 50", { added: c.added, dim: c.dim?.refs ?? c.dim }, await snap(pg, "dim-centres"));
}

// ---- Hole callout: the plain hole reads Ø6.6 THRU.
if (want("G-hole")) {
  const [um, vm] = mid(pt.box);
  const t0 = await drw.texts();
  await tool("hole");
  await click(pt.at(um + 25 + 3.3, vm));
  await click(pt.at(um + 45, vm + 40));
  await pg.waitForTimeout(500);
  await pg.keyboard.press("Escape");
  const added = newTexts(t0, await drw.texts());
  check("G-hole", added.some(s => /Ø\s*6[.,]6/.test(s)) && added.some(s => /THRU/i.test(s)), "the Hole callout on the plain hole reads Ø6.6 THRU", { added }, await snap(pg, "hole"));
}

// ---- Model items: the block's sketch sizes and its depth come onto the views.
if (want("G-items")) {
  const t0 = await drw.texts();
  await tool("items");
  await pg.waitForTimeout(2500);
  await drw.ready();
  const added = newTexts(t0, await drw.texts());
  // The block's rectangle was drawn by two clicks, so its sketch has no dimensions: only the extrude depth comes.
  check("G-items", has(added, 20) && added.filter(s => !isNaN(num(s))).length === 1, "Model items brings the extrude depth 20 (the rectangle was drawn with no dimensions, so nothing else)", { added }, await snap(pg, "items"));
}

// ---- Detail: a circle round the plain hole makes a view at twice the parent's scale with the same geometry.
if (want("G-detail")) {
  const [um, vm] = mid(pt.box);
  await cmdA("detail");
  await pg.click('#drw [data-det="circle"]');
  await click(pt.at(um + 25, vm));
  await click(pt.at(um + 25 + 10, vm));
  const spot = [pt.x + 130, pt.y];
  const [sx, sy] = await drw.sp(...spot);
  await pg.mouse.move(sx + 4, sy); await pg.mouse.move(sx, sy); await pg.mouse.click(sx, sy);
  await drw.ready();
  await pg.waitForTimeout(600);
  vs = await drw.views();
  const det = vs.find(v => v.kind === "detail"), pd = det && await drw.pl(det.id);
  const circles = await pg.evaluate(() => window.__sv.drw.prims().filter(p => p.t === "a" && p.layer === "VISIBLE").map(p => p.r));
  check("G-detail", !!pd && near(pd.s, 2 * pt.s, 1e-9) && near(det.r, 10, 0.05) && circles.some(r => near(r, 3.3 * pd.s, 1e-4)),
    "Detail (circle r 10 round the hole) is drawn at 2 × the parent's scale and shows the hole as a circle of Ø6.6 × that scale", { s: pd?.s, parent: pt.s, r: det?.r, holeR: 3.3 * (pd?.s ?? 0) }, await snap(pg, "detail"));
}

// ---- Sheet scale 1:2: every view halves, the 100 dimension still reads 100.
if (want("G-scale")) {
  await clickAt(pg, await drw.sp(15, 15));
  await pg.waitForTimeout(400);
  const sel = await pg.$('#drw select[data-s="scale"]');
  if (sel) { await sel.selectOption("1:2"); await pg.waitForTimeout(800); await drw.ready(); }
  const pf2 = await drw.pl(front.id), tx = await drw.texts();
  check("G-scale", !!sel && near(pf2.s, 0.5, 1e-9) && JSON.stringify(size(pf2.box)) === "[100,20]" && (!want("G-dim") || has(tx, 100)),
    "Sheet scale 1:2 draws the views at half size; the dimensions still read the model's 100", { s: pf2.s, box: size(pf2.box) }, await snap(pg, "scale"));
}

// ---- Exports: DXF has the front view's 100 mm edge at the sheet scale; PDF is the sheet's size.
if (want("G-export")) {
  const pf3 = await drw.pl(front.id), L = 100 * pf3.s;
  await pg.click('#drw [data-a="export"]');
  await pg.click('#drw .drw-menu:not([hidden]) [data-x="dxf"]');
  await pg.waitForTimeout(2500);
  const dxfName = Object.keys(files).find(n => n.endsWith(".dxf"));
  const dxf = dxfName ? files[dxfName].toString("latin1") : "";
  const lines = [];
  const g = dxf.split(/\r?\n/).map(s => s.trim());
  for (let i = 0; i < g.length - 1; i += 2) if (g[i] === "0" && g[i + 1] === "LINE") {
    const e = {};
    for (let k = i + 2; k < g.length - 1 && g[k] !== "0"; k += 2) e[g[k]] = Number(g[k + 1]);
    lines.push(e);
  }
  const level = lines.filter(e => near(e["20"], e["21"], 1e-6) && near(Math.abs(e["11"] - e["10"]), L, 1e-3));
  check("G-dxf", level.length >= 1, `the DXF export has a level LINE of the front view's 100 edge at the sheet scale (${L} mm)`, { file: dxfName, lines: lines.length, level: level.length }, null);
  await pg.click('#drw [data-a="export"]');
  await pg.click('#drw .drw-menu:not([hidden]) [data-x="pdf1"]');
  await pg.waitForTimeout(4000);
  const pdfName = Object.keys(files).find(n => n.endsWith(".pdf"));
  const pdf = pdfName ? files[pdfName].toString("latin1") : "";
  const mb = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf);
  const [W, H] = await pg.evaluate(() => { const s = window.__sv.drw.svg(); const m = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(s); return m ? [Number(m[1]), Number(m[2])] : [0, 0]; });
  const pw = mb ? (Number(mb[3]) - Number(mb[1])) * 25.4 / 72 : 0, ph = mb ? (Number(mb[4]) - Number(mb[2])) * 25.4 / 72 : 0;
  check("G-pdf", !!mb && near(pw, W, 0.5) && near(ph, H, 0.5), "the PDF page is the sheet's size", { file: pdfName, page: [pw, ph], sheet: [W, H] }, null);
}

// ---- Following the model: the plate made 30 thick, the front and side views become 30 high and the 20 reads 30.
if (want("G-follow")) {
  const tabs = pg.locator("#doc-tabs .dt-b");
  await tabs.first().click(); await pg.waitForTimeout(800); await idle(pg);
  await pg.locator("#mc-tree .ft-row[data-i]", { hasText: "Extrude" }).first().click({ button: "right" });
  await pg.waitForTimeout(250);
  await pg.locator("#mc-menu button", { hasText: "Edit feature" }).click();
  await pg.waitForFunction(() => window.__sv.modeller.mode.kind === "feature", null, { timeout: 30000 });
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill("30"); await dp.press("Enter");
  await idle(pg);
  if (await pg.evaluate(() => window.__sv.modeller.mode.kind === "feature")) await pg.click("#mc-pm .pm-ok");
  await pg.waitForFunction(() => window.__sv.modeller.mode.kind === "none", null, { timeout: 30000 });
  await idle(pg);
  await tabs.last().click(); await pg.waitForTimeout(1500); await drw.ready(); await pg.waitForTimeout(800);
  const pf4 = await drw.pl(front.id), ps4 = await drw.pl(side.id), tx = await drw.texts();
  check("G-follow", JSON.stringify(size(pf4?.box)) === "[100,30]" && JSON.stringify(size(ps4?.box)) === "[60,30]" && (!want("G-dim") || (has(tx, 30) && !has(tx, 20))),
    "after the extrude depth changes to 30 the front and side views are 30 high and the height dimension reads 30", { front: size(pf4?.box), side: size(ps4?.box), texts: tx.filter(s => /^\d/.test(s)) }, await snap(pg, "follow"));
}
await finish(browser, pg);
