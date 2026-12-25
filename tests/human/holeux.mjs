// The Hole command in every order of steps: command or face first, a sketch of points before it, type before or after
// the positions, no point placed, cancel, undo, editing. Real clicks; __sv is only read.
import { open, snap, check, finish, idle, makeBlock, cmd, clickAt, screenOf } from "./lib.mjs";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const S = async (id, fn) => {
  if (ONLY.length && !ONLY.includes(id)) return;
  const { browser, pg } = await open(`holeux-${id}`);
  await makeBlock(pg);
  const T = (x, y, z = 20) => screenOf(pg, [x, y, z]);
  const st = async () => {
    await pg.waitForTimeout(500); await idle(pg);
    return pg.evaluate(() => {
      const mc = window.__sv.modeller, m = mc.mode, d = mc.store.doc, txt = q => [...document.querySelectorAll(q)].filter(e => e.getClientRects().length).map(e => e.textContent.trim());
      return { mode: m.kind === "sketch" ? "positions" : m.kind === "feature" ? m.draft.type : "none", n: m.draft?.pts?.length ?? null, title: txt("#mc-pm h3")[0] ?? null, step: txt("#mc-pm .pm-step")[0] ?? null, err: txt("#mc-pm .pm-err")[0] ?? null,
        tabs: txt("#mc-pm .pm-htabs button"), on: txt("#mc-pm .pm-htabs [aria-selected=true]")[0] ?? null, toasts: txt("#toasts > *"), feats: d.features.map(f => f.name).join(), holes: Math.round((120000 - (mc.last?.props?.volume ?? 0)) / 68.4) / 10,
        planes: mc.planeMeshes.map(p => p.userData.ref.std).filter(Boolean).length, undo: mc.store.undoLabel, tree: [...document.querySelectorAll("#mc-tree .ft-row[data-i]")].map(r => (r.classList.contains("child") ? "  " : "") + r.querySelector(".ft-name").textContent) };
    });
  };
  try { await fn(pg, st, T); } catch (e) { check(`${id}-run`, false, "the steps run", e.message.slice(0, 300), await snap(pg, "stuck")); }
  await finish(browser, pg);
};
const points = async (pg, T, tool = "sk:point") => {
  await clickAt(pg, await T(20, 10)); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
  await pg.click(`#mc-tools [data-c="${tool}"]`);
  await clickAt(pg, await T(20, 10)); if (tool !== "sk:point") await clickAt(pg, await T(26, 10));
  await clickAt(pg, await T(-20, -10)); if (tool !== "sk:point") await clickAt(pg, await T(-14, -10));
  await pg.keyboard.press("Escape"); await pg.click("#mc-ok"); await idle(pg);
};
const tree = async pg => { if (!(await pg.locator("#mc-tree").isVisible())) await pg.click(".mc-treefly-h"); await pg.waitForTimeout(200); };

await S("A", async (pg, st, T) => {
  await cmd(pg, "Hole"); const a = await st();
  await clickAt(pg, await T(20, 10)); await clickAt(pg, await T(-25, -15)); const b = await st(), img = await snap(pg, "positions");
  await pg.click("#mc-ok"); const c = await st();
  check("HX-A1", /Click the flat face/.test(a.step) && !a.err && b.mode === "positions" && b.title === "Hole" && b.on === "Positions (2)" && b.tabs[0] === "Type" && !b.toasts.length && b.planes === 0, "command first: a click on the face starts the positions, still under the title Hole with both tabs, no message over the view", { a: a.step, b }, img);
  check("HX-A2", c.mode === "none" && c.holes === 2 && c.undo === "Add Hole1", "one ✓ makes the holes", c, await snap(pg, "made"));
  check("HX-A3", c.tree.join("|").includes("Hole1|  Sketch2"), "the position sketch is listed under its hole", c.tree);
  await pg.keyboard.press("Control+z"); const u = await st(); await pg.keyboard.press("Control+y"); const r = await st();
  check("HX-A4", u.holes === 0 && !/Sketch2/.test(u.feats) && r.holes === 2, "one Undo takes hole and points away, Redo brings them back", { u: u.feats, r: r.feats });
  await pg.dblclick("#mc-tree .ft-row:has-text('Hole1')"); const e = await st(); const im2 = await snap(pg, "edit");
  await pg.click('#mc-pm [data-htab="pos"]'); await pg.click('#mc-pm [data-k="hpos"]'); await pg.waitForTimeout(800);
  await clickAt(pg, await T(0, 15)); await pg.keyboard.press("Enter"); const f = await st();
  check("HX-A5", /2 holes at the points of Sketch2/.test(e.step) && e.planes === 0 && f.mode === "none" && f.holes === 3 && f.undo === "Edit Hole1", "editing says where the holes are; a third point and Enter finish the edit in one step", { e: e.step, f: [f.mode, f.holes, f.undo] }, im2);
});
await S("B", async (pg, st, T) => {
  await clickAt(pg, await T(20, 10)); await cmd(pg, "Hole"); const a = await st(), img = await snap(pg, "open");
  await clickAt(pg, await T(-20, 5)); const b = await st();
  await pg.click('#mc-pm [data-hsk="type"]'); const c = await st();
  await pg.selectOption('#mc-pm select[data-k="kind"]', "cbore"); const d = await st();
  await pg.click("#mc-ok"); const e = await st();
  check("HX-B1", /Click on the face where each hole goes/.test(a.step) && a.planes === 0 && b.on === "Positions (1)", "face first: the panel asks for the places at once", { a: a.step, b: b.on }, img);
  check("HX-B2", c.mode === "hole" && c.on === "Type" && c.n === 1 && /1 hole at the points/.test(c.step) && d.holes > 1 && e.mode === "none" && e.holes > 1, "Type goes back to the settings with the place kept; the type changes and ✓ makes it", { c: [c.on, c.n, c.step], d: d.holes, e: e.mode }, await snap(pg, "cbore"));
});
await S("C", async (pg, st, T) => {
  await points(pg, T); await pg.keyboard.press("Escape");
  await cmd(pg, "Hole"); const a = await st(), img = await snap(pg, "auto-sketch");
  await pg.click("#mc-ok"); const b = await st();
  check("HX-C1", a.n === 2 && a.holes === 2 && /2 holes at the points of Sketch2/.test(a.step) && b.mode === "none" && b.holes === 2 && !/Sketch3/.test(b.feats), "points sketched just before are taken by themselves", { a: [a.n, a.step], b: b.feats }, img);
});
await S("D", async (pg, st, T) => {
  // another feature after the point sketch, so it is not taken by itself
  await points(pg, T); await pg.keyboard.press("Escape");
  await cmd(pg, "Fillet"); await clickAt(pg, await screenOf(pg, [50, 30, 10])); await idle(pg); await pg.click("#mc-ok"); await idle(pg);
  await cmd(pg, "Hole"); const a = await st();
  await clickAt(pg, await T(20, 10)); const b = await st(), img = await snap(pg, "clicked-point");
  await pg.click("#mc-ok"); const c = await st();
  check("HX-D1", a.n === 0 && b.mode === "hole" && b.n === 2 && /Sketch2/.test(b.step) && c.mode === "none" && !/Sketch3/.test(c.feats), "a click on a sketched point takes that sketch, no second sketch is made", { a: a.n, b: [b.mode, b.n, b.step], c: c.feats }, img);
});
await S("E", async (pg, st, T) => {
  await points(pg, T, "sk:circle"); await pg.click("#mc-tree .ft-row:has-text('Sketch2')");
  await cmd(pg, "Hole"); const a = await st();
  check("HX-E1", a.toasts.some(x => /Sketch2 has no points for holes/.test(x)) && /Click the flat face/.test(a.step), "a selected sketch with no points says why it is not used", { toasts: a.toasts, step: a.step }, await snap(pg, "no-points"));
});
await S("F", async (pg, st, T) => {
  await cmd(pg, "Hole"); await pg.click("#mc-ok"); const a = await st();
  await clickAt(pg, await T(20, 10)); await pg.waitForTimeout(600); await pg.keyboard.press("Escape"); await clickAt(pg, await T(20, 10)); await pg.keyboard.press("Delete"); const b = await st();
  await pg.click("#mc-ok"); const c = await st(), img = await snap(pg, "nothing-placed");
  await pg.click("#mc-tools [data-c='sk:point']"); await clickAt(pg, await T(0, 0)); const d = await st();
  check("HX-F1", !!a.err && a.mode === "hole" && b.on === "Positions" && c.mode === "positions" && /Click on the face to place the holes/.test(c.err ?? "") && !d.err && d.on === "Positions (1)", "✓ with nothing placed says what is missing and stays; a point clears it", { a: a.err, c: c.err, d: [d.err, d.on] }, img);
  await pg.click("#mc-cancel"); await pg.waitForTimeout(400);
  const q = await pg.evaluate(() => document.querySelector("#confirm[open]")?.innerText ?? ""); await pg.click("#confirm [data-a=ok]"); const e = await st();
  check("HX-F2", /this hole/.test(q) && e.mode === "none" && !/Sketch2|Hole/.test(e.feats) && e.holes === 0, "✕ asks once and leaves the whole command, with no sketch left behind", { q, feats: e.feats, undo: e.undo });
});
await S("G", async (pg, st, T) => {
  await cmd(pg, "Hole"); await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(700);
  await pg.click('#mc-pm [data-hsk="type"]'); await idle(pg);
  await clickAt(pg, await T(-20, 10)); const a = await st(), img = await snap(pg, "two-faces");
  await pg.click("#mc-ok"); const b = await st();
  check("HX-G1", a.mode === "hole" && a.tabs[1] === "Positions (2)" && b.mode === "none", "a hole on a second face goes in square to it", { a: a.tabs, b: b.feats }, img);
  await pg.click("#lang-btn"); await pg.waitForTimeout(500); await cmd(pg, "Отверстие"); const r = await st(); await clickAt(pg, await T(0, 0)); const r2 = await st();
  const left = [r.step, r2.step, ...r2.tabs, r2.title].join(" ").match(/[A-Za-z]{3,}/g);
  check("HX-G2", !left && r2.mode === "positions", "the same in Russian", { r: r.step, r2: [r2.step, r2.tabs] }, await snap(pg, "russian"));
});
