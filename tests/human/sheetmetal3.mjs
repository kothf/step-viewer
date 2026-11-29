// Sheet metal by hand, round 3: rip + insert bends, convert to sheet metal, tab and slot, flat pattern drawing view.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { state, ok, blank, num, sketchOn, rect, look, near } from "./smwlib.mjs";
const { browser, pg } = await open("sheetmetal3");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.SM_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
let S;

// ---------- S28: shelled box, rip the 4 corners, insert bends: all four walls kept ----------
if (want("insert")) {
  await makeBlock(pg, 100, 60, 40);
  await blank(pg);
  await cmd(pg, "Shell"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(30, -18, 40)); await idle(pg);
  await num(pg, "thickness", 2);
  await ok(pg); await blank(pg);
  const Vs = (await state(pg)).v;
  await look(pg, [1, -0.8, 0.5]);
  await cmd(pg, "Rip"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(50, -30, 20)); await idle(pg);
  await look(pg, [-1, -0.8, 0.5]);
  await clickAt(pg, await P(-50, -30, 20)); await idle(pg);
  await look(pg, [-1, 0.8, 0.5]);
  await clickAt(pg, await P(-50, 30, 20)); await idle(pg);
  await look(pg, [1, 0.8, 0.5]);
  await clickAt(pg, await P(50, 30, 20)); await idle(pg);
  S = await state(pg);
  const nRip = S.draft?.edges?.length;
  await ok(pg); await blank(pg);
  S = await state(pg);
  const Vr = S.v;
  check("S28a", nRip === 4 && !S.bad.length && Vr < Vs, "Rip: the four outside corner edges picked in the view", { nRip, Vs, Vr, bad: S.bad });
  await look(pg, [0.4, -0.6, -1]);
  await cmd(pg, "Insert Bends"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(10, 5, 0)); await idle(pg);
  S = await state(pg);
  const f0 = S.draft?.face?.name;
  await ok(pg);
  S = await state(pg);
  const img = await snap(pg, "insert-bends");
  check("S28", f0 && !S.bad.length && S.bends === 4 && S.bodies === 1 && S.v > 0.9 * Vr, "Insert Bends with the bottom fixed: 4 bends, all four walls kept", { f0, bends: S.bends, bodies: S.bodies, v: S.v, Vr, bad: S.bad, warn: S.warn }, img);
  await cmd(pg, "Flatten"); await idle(pg);
  S = await state(pg);
  check("S28b", !S.bad.length && S.bodies === 1, "the inserted-bends box flattens", { v: S.v, bad: S.bad }, await snap(pg, "insert-flat"));
  await cmd(pg, "Flatten"); await idle(pg);
  await blank(pg);
}

// ---------- S27: convert a solid box: bottom fixed, its 4 edges bend ----------
if (want("convert")) {
  await makeBlock(pg, 100, 60, 30);
  await blank(pg);
  await look(pg, [0.4, -0.6, -1]);
  await cmd(pg, "Convert to Sheet Metal"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(10, 5, 0)); await idle(pg);
  for (const p of [[0, -30, 0], [50, 0, 0], [0, 30, 0], [-50, 0, 0]]) { await clickAt(pg, await P(...p)); await idle(pg); }
  S = await state(pg);
  const c0 = { face: S.draft?.face?.name, edges: S.draft?.edges?.length };
  await num(pg, "thickness", 1.5);
  const img = await snap(pg, "convert");
  await ok(pg);
  S = await state(pg);
  check("S27", c0.face && c0.edges === 4 && !S.bad.length && S.bends === 4 && S.bodies === 1, "Convert to Sheet Metal: bottom face fixed, its 4 edges clicked = an open box with 4 bends", { c0, bends: S.bends, bodies: S.bodies, v: S.v, bad: S.bad }, img);
  await blank(pg);

  // ---------- S31: drawing of the converted box with a flat pattern view and its bend lines ----------
  if (want("drawing")) {
    await pg.click("#new-more");
    await pg.click("#new-drawing");
    await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
    await pg.waitForSelector('#drw [data-pal="flat"]', { timeout: 30000 }).catch(() => {});
    const tile = await pg.$('#drw [data-pal="flat"]');
    if (tile) {
      await tile.click();
      const [cx, cy] = await pg.evaluate(() => window.__sv.drw.sheetPt(150, 150));
      await pg.mouse.click(cx, cy);
      await pg.waitForTimeout(500);
      await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 120000 }).catch(() => {});
    }
    const d = await pg.evaluate(() => {
      const prims = window.__sv.drw.prims(), v = window.__sv.drw.doc().sheets[0].views;
      return { views: v.map(x => x.config), center: prims.filter(p => p.layer === "CENTER").length, notes: prims.filter(p => p.t === "t" && /^(UP|DOWN) /.test(p.s)).length };
    });
    const errs = await pg.$$eval(".toast.error, .toast.err", els => els.map(e => e.textContent));
    const imgD = await snap(pg, "flat-view");
    check("S31", !!tile && d.views.includes("@flat") && d.notes === 4 && !errs.length, "drawing: the Flat pattern tile places a flat view with 4 bend lines and their notes", { tile: !!tile, ...d, errs }, imgD);
    // Bend table on that view.
    await pg.click('#drw [data-ctab="annot"]').catch(() => {});
    const at = await pg.evaluate(() => { const b = document.querySelector('#drw .drw-cmds [data-an="btable"]'); return b ? { menu: b.closest(".drw-dd")?.querySelector("button")?.dataset.a ?? null } : null; });
    if (at) {
      if (at.menu) await pg.click(`#drw .drw-cmds [data-a="${at.menu}"]`);
      await pg.click('#drw .drw-cmds [data-an="btable"]');
      const [vx, vy] = await pg.evaluate(() => { const v = window.__sv.drw.doc().sheets[0].views[0], p = window.__sv.drw.placement(v.id); return window.__sv.drw.sheetPt(p.x, p.y); });
      await pg.mouse.click(vx, vy); await pg.waitForTimeout(300);
      const [tx, ty] = await pg.evaluate(() => window.__sv.drw.sheetPt(300, 180));
      await pg.mouse.click(tx, ty); await pg.waitForTimeout(800);
    }
    const bt = await pg.evaluate(() => (window.__sv.drw.doc().sheets[0].annots ?? []).filter(a => a.t === "btable").length);
    const tags = await pg.evaluate(() => window.__sv.drw.prims().filter(p => p.t === "t" && /^[A-Z]$/.test(p.s)).length);
    check("S31b", bt === 1 && tags >= 4, "Bend table on the flat view: the bend lines get tags", { bt, tags }, await snap(pg, "bend-table"));
    await pg.click('#drw [data-a="back"]').catch(() => {});
    await pg.waitForTimeout(800);
  }
}

// ---------- S22: tab and slot: plate's right edge into a wall standing beside it ----------
if (want("tabslot")) {
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
  await sketchOn(pg, "Top (XY)");
  await rect(pg, [-60, -40, 0], [60, 40, 0]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(400);
  await num(pg, "thickness", 2);
  await ok(pg); await blank(pg);
  await sketchOn(pg, "Top (XY)");
  await rect(pg, [60, -40, 0], [66, 40, 0]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Extrude"); await pg.waitForTimeout(600);
  await num(pg, "depth", 30);
  const merge = await pg.$('#mc-pm input[data-k="merge"]');
  if (merge && await merge.isChecked()) { await merge.uncheck(); await idle(pg); }
  await ok(pg); await blank(pg);
  S = await state(pg);
  const V0 = S.v, b0 = S.bodies;
  await look(pg, [-1, -0.5, 0.6]);
  await cmd(pg, "Tab and Slot"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(60, 0, 2)); await idle(pg);
  await clickAt(pg, await P(60, 10, 20)); await idle(pg);
  S = await state(pg);
  const t0 = { edge: !!S.draft?.edge?.faces?.length, face: S.draft?.face?.name, bad: S.bad };
  const img = await snap(pg, "tab-slot");
  await ok(pg);
  S = await state(pg);
  check("S22", b0 === 2 && t0.edge && t0.face && !S.bad.length && S.v !== V0, "Tab and Slot: plate edge, then the wall's face: tabs on the plate, slots in the wall", { b0, t0, v: S.v, V0, bodies: S.bodies, bad: S.bad, warn: S.warn }, img);
  await blank(pg);
}

await finish(browser, pg);
