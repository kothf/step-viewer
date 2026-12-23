// Drawings after model changes (1.1018.0): dimensions placed by hand on a drawing of the Plate keep their model edges
// when the base sketch is drawn again (new face names), when a hole is deleted and made again in the same place and
// when the block gets taller. Rows DF-1..DF-6, all through the interface.
import { open, snap, check, finish, idle, clickAt, screenOf, cmd, makeBlock } from "./lib.mjs";
import { holeAt } from "./drwpart.mjs";
const { browser, pg } = await open("drwfollow");
await makeBlock(pg, 100, 60, 20);
await holeAt(pg, 25, 0);
await idle(pg);

const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
const pl = i => pg.evaluate(i => { const v = window.__sv.drw.doc().sheets[0].views[i], p = window.__sv.drw.placement(v.id); return { id: v.id, x: p.x, y: p.y, s: p.s }; }, i);
const annots = () => pg.evaluate(() => (window.__sv.drw.doc().sheets[0].annots ?? []).map(a => JSON.parse(JSON.stringify(a))));
const texts = () => pg.evaluate(() => window.__sv.drw.prims().filter(p => p.t === "t" && p.layer === "ANNOT").map(p => p.s));
const dangle = () => pg.evaluate(() => document.querySelectorAll("#drw .drw-dangle").length);
const toasts = () => pg.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map(e => e.dataset.msg ?? e.textContent).join(" | "));
const clearToasts = () => pg.evaluate(() => { for (const t of document.querySelectorAll("#toasts .toast")) t.remove(); });
const ready = () => pg.waitForFunction(() => window.__sv.drw.ready() && !document.querySelector(".drw.stale"), null, { timeout: 180000 });
const keys = async () => (await annots()).filter(a => a.t === "dim").map(a => a.refs.map(r => r.e).join(";"));
const toModel = async () => { await pg.click('#drw [data-a="back"]'); await pg.waitForTimeout(800); await idle(pg); };
const toDrawing = async () => { await clearToasts(); await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForTimeout(600); await ready(); await pg.waitForTimeout(800); };
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const menuPick = async (name, label) => {
  if (await pg.isVisible("#t-features")) await pg.click("#t-features");
  const id = await pg.evaluate(n => window.__sv.model.store.doc.features.find(f => f.name === n || f.name.startsWith(n))?.id, name);
  await pg.locator(`#mc-tree .ft-row[data-id="${id}"]`).click({ button: "right" });
  await pg.waitForTimeout(200);
  const items = await pg.$$eval("#mc-menu button", els => els.map(e => e.textContent.trim()));
  const rows = await pg.$$eval("#mc-tree .ft-row", els => els.map(e => e.textContent.trim()));
  if (!items.some(t => t.includes(label))) console.log("menu", name, items, rows, await pg.evaluate(() => document.querySelector("#app").className));
  await pg.locator("#mc-menu button", { hasText: label }).first().click();
  await pg.waitForTimeout(600);
};

// DF-1: a drawing with three views, 100 on the front view's top edge and the hole's diameter on the top view.
await pg.click("#new-more"); await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
await pg.click('#drw [data-ctab="layout"]');
await pg.click('#drw .drw-cmds [data-a="std3"]');
await ready(); await pg.waitForTimeout(800);
const front = await pl(0), top = await pl(1);
await pg.click('#drw [data-ctab="annot"]');
await pg.click('#drw .drw-cmds [data-a="dim"]');
await clickAt(pg, await sp(front.x + 20 * front.s, front.y + 10 * front.s)); await pg.waitForTimeout(250);
await clickAt(pg, await sp(front.x, front.y + 10 * front.s + 14)); await pg.waitForTimeout(400);
// The hole sits at (25, 0) of the 100 × 60 top view: its rim on the right.
await clickAt(pg, await sp(top.x + (25 + 3.3) * top.s, top.y)); await pg.waitForTimeout(250);
await clickAt(pg, await sp(top.x + 45 * top.s, top.y + 40 * top.s)); await pg.waitForTimeout(400);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
const k0 = await keys(), t0 = await texts();
check("DF-1", k0.length === 2 && t0.includes("100") && t0.some(s => s.startsWith("Ø6.6")) && await dangle() === 0, "two dimensions on the drawing: 100 on the top edge and the hole's diameter", { k0, t0 }, await snap(pg, "dims-placed"));

// DF-2: back to the part, Edit sketch, select the whole rectangle with a box, Delete, draw it again: new face names.
await toModel();
await menuPick("Extrude1", "Edit sketch");
const a = await screenOf(pg, [-70, -45, 0]), b = await screenOf(pg, [70, 45, 0]);
await pg.mouse.move(...a); await pg.mouse.down();
for (let k = 1; k <= 8; k++) await pg.mouse.move(a[0] + (b[0] - a[0]) * k / 8, a[1] + (b[1] - a[1]) * k / 8);
await pg.mouse.up(); await pg.waitForTimeout(300);
await pg.keyboard.press("Delete"); await pg.waitForTimeout(400);
const emptied = await pg.evaluate(() => window.__sv.model.editor?.sketch?.ents?.filter(e => e.t === "line").length ?? -1);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-50, -30, 0]));
await clickAt(pg, await screenOf(pg, [50, 30, 0]));
await pg.keyboard.press("Escape");
await ok(); await idle(pg);
const bad = await pg.evaluate(() => (window.__sv.model.last()?.statuses ?? []).filter(s => s.status === "error").length);
await toDrawing();
const k1 = await keys(), t1 = await texts(), msg1 = await toasts();
check("DF-2", k1.length === 2 && k1[0] !== k0[0] && t1.includes("100") && await dangle() === 0 && /found their model edges again: 1 \(Dimension\)/.test(msg1),
  "the base sketch drawn again: the 100 takes the new top edge, nothing hangs, a toast says so", { emptied, bad, k0, k1, t1, msg1 }, await snap(pg, "sketch-redrawn"));

// DF-3: delete the hole and make it again in the same place: the diameter follows the new hole.
await toModel();
await menuPick("Hole", "Delete");
if (await pg.isVisible("#confirm")) await pg.click("#confirm [data-a=ok]").catch(() => {});
await idle(pg);
await holeAt(pg, 25, 0);
await toDrawing();
const k2 = await keys(), t2 = await texts(), msg2 = await toasts();
check("DF-3", k2.length === 2 && k2[1] !== k1[1] && t2.some(s => s.startsWith("Ø6.6")) && await dangle() === 0 && /found their model edges again/.test(msg2),
  "the hole deleted and made again: the diameter takes the new hole", { k1, k2, t2, msg2 }, await snap(pg, "hole-again"));

// DF-4: a plain change (block 20 → 30 tall) keeps the names: no toast, the dimensions stay where they were.
await toModel();
await menuPick("Extrude1", "Edit feature");
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("30"); await dp.press("Enter"); await idle(pg); await ok();
await toDrawing();
const k3 = await keys(), msg3 = await toasts();
const depth = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "extrude")?.depth?.v);
check("DF-4", depth === 30 && JSON.stringify(k3) === JSON.stringify(k2) && !/found their model edges again/.test(msg3) && await dangle() === 0,
  "the block made taller: same edges, no toast", { depth, k2, k3, msg3 }, await snap(pg, "taller"));

// DF-6: drawing hangs when an edge is really gone: delete the hole, the diameter shows the warning.
await toModel();
await menuPick("Hole", "Delete");
if (await pg.isVisible("#confirm")) await pg.click("#confirm [data-a=ok]").catch(() => {});
await idle(pg);
await toDrawing();
const d6 = await dangle(), t6 = await texts();
check("DF-6", d6 >= 1 && t6.includes("100"), "the hole deleted for good: its diameter is marked as hanging, the 100 stays", { d6, t6 }, await snap(pg, "hole-gone"));
// DF-5: a follow is no undo step: Ctrl+Z right after the drawing opened leaves the followed edges as they are.
await clickAt(pg, await sp(20, 20)); await pg.waitForTimeout(300);
await pg.keyboard.press("Control+z"); await pg.waitForTimeout(600);
const k5 = await keys();
check("DF-5", JSON.stringify(k5) === JSON.stringify(k3), "Ctrl+Z does not put the old edge names back", { k3, k5 }, await snap(pg, "undo"));
await finish(browser, pg);
