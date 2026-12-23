// Cable routes by hand (FRS-mechanisms RT2, tests AT-RT2-…): two plates with holes in an assembly, a bundle of seven
// cables between the holes through a clip on a plate, the plate moved, the BOM, the cut list with an allowance, a
// bend that is too tight, a clip taken out, a lost end.
import { open, snap, idle, clickAt, check, finish } from "./lib.mjs";
import { makePart, faceSpot, TOP } from "./mates.mjs";

const routes = pg => pg.evaluate(() => {
  const a = window.__sv.asm, d = a.doc, out = [];
  for (const c of d.components) {
    const pd = d.parts[c.part]?.doc, f = pd?.features.find(x => x.type === "route"), sk = pd?.features.find(x => x.type === "sketch3d");
    if (f) out.push({ id: c.id, name: c.name, part: d.parts[c.part].name, kind: f.kind, size: f.size, cables: f.cables, allow: f.allow, minBend: f.minBend, ends: f.ends.map(e => ({ at: e.at, comp: e.comp, lost: !!e.lost })), via: (f.via ?? []).map(e => ({ at: e.at, dir: e.dir, comp: e.comp, lost: !!e.lost })), pts: sk.pts.map(p => p.p), seg: sk.segs[0]?.t });
  }
  return out;
});
const clips = pg => pg.evaluate(() => { const d = window.__sv.asm.doc; return d.components.filter(c => d.parts[c.part]?.doc.id?.startsWith("clip:")).map(c => ({ id: c.id, name: c.name, at: [c.tf[3], c.tf[7], c.tf[11]], fixed: !!c.fixed })); });
const panel = pg => pg.evaluate(() => {
  const pm = document.querySelector("#asm-pm"), v = k => pm.querySelector(`[data-v=${k}]`)?.textContent ?? null;
  return { title: pm.querySelector("h3")?.textContent, ends: [...pm.querySelectorAll("[data-re='0'],[data-re='1']")].map(b => b.textContent), focus: pm.querySelector("[data-re][aria-pressed=true]")?.dataset.re, clips: [...pm.querySelectorAll(".rte-clips li")].map(l => l.firstElementChild.textContent), bundle: v("cbundle"), mixed: v("cmixed"), len: v("rlen"), cut: v("rcutlen"), minr: v("cminr"), err: v("rerr"), tight: v("ctight"), small: v("csmall"), wait: v("rwait") };
});
const preview = pg => pg.evaluate(() => { const o = []; window.__sv.viewer.scene.traverse(x => { if (x.userData.route) o.push(x.userData.route); }); return o; });
const statuses = pg => pg.evaluate(() => window.__sv.asm.statuses?.filter(s => !s.ok).map(s => s.message) ?? []);
const okPanel = async pg => { await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1500); await idle(pg); };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
const mm = s => Number(String(s ?? "").replace(/[^\d.]/g, ""));
const type = async (pg, sel, v) => { const i = pg.locator(`#asm-pm ${sel}`); await i.fill(String(v)); await i.press("Tab"); await pg.waitForTimeout(500); };
const menu = async (pg, row, item) => { await pg.click(`#asm-tree .ft-comp >> nth=${row}`, { button: "right" }); await pg.waitForTimeout(300); await pg.getByText(item, { exact: true }).last().click(); await pg.waitForTimeout(600); };
const rowOf = (pg, name) => pg.$$eval("#asm-tree .ft-comp", (rows, name) => rows.findIndex(r => r.textContent.includes(name)), name);

const { browser, pg } = await open("cable");
await makePart(pg, { w: 100, h: 60, r: 10 });            // plate 100 × 60 × 20 with a Ø20 hole
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await clickAt(pg, [vp[0] + 300, vp[1] - 160]);
await pg.waitForTimeout(1500); await idle(pg);
await pg.keyboard.press("Escape");
const moveTo = async (x, y, z) => {
  await menu(pg, 1, "Move component");
  for (const [k, v] of [["x", x], ["y", y], ["z", z]]) { const i = pg.locator(`#asm-pm input[data-pose="${k}"]`); await i.fill(String(v)); await i.press("Tab"); await pg.waitForTimeout(700); }
  await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(500);
};
await moveTo(180, 0, 0);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f"); await pg.waitForTimeout(900);

const rimSpot = (pg, i) => pg.evaluate(i => {
  const v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect(), part = v.parts[i], cam = v.camera;
  for (const e of part.data.edges) {
    if (e.type !== "circle" && e.type !== "arc") continue;
    const n = e.pts.length / 3;
    for (let k = 2; k + 2 < n; k++) {
      const w = v.toWorld(part, [e.pts[k * 3], e.pts[k * 3 + 1], e.pts[k * 3 + 2]]), s = w.clone().project(cam);
      if (Math.abs(s.x) > 0.9 || Math.abs(s.y) > 0.9) continue;
      const h = v.pickMeshes({ x: s.x, y: s.y });
      if (!h || h.point.distanceTo(w) > 0.02 * v.modelSize) continue;
      return [r.left + ((s.x + 1) / 2) * r.width, r.top + ((1 - s.y) / 2) * r.height];
    }
  }
  return null;
}, i);

// CB-1: Route ▸ Cable, the rim of each hole: both ends named, the box for clips takes over, the path and lengths show.
{
  await pg.click('#asm-tools [data-ac="route"]'); await pg.waitForTimeout(300);
  await pg.getByText("Cable", { exact: true }).last().click(); await pg.waitForTimeout(500);
  const p0 = await panel(pg);
  const a = await rimSpot(pg, 0), b = await rimSpot(pg, 1);
  await clickAt(pg, a); await pg.waitForTimeout(500);
  const p1 = await panel(pg);
  await clickAt(pg, b); await pg.waitForTimeout(700);
  const p2 = await panel(pg), pv = await preview(pg), img = await snap(pg, "cable-ends");
  check("CB-1", p0.title === "Cable route" && !!p0.wait && p0.focus === "0" && p1.focus === "1" && !!p1.ends[0] && !!p2.ends[1] && p2.focus === "clip" && mm(p2.len) > 100 && !p2.err && pv.includes("path") && pv.includes("start") && pv.includes("end"), "Route ▸ Cable: two hole rims picked one after the other, then the Clips box is active; the path is previewed with its length", { p0, p1, p2, pv }, img);
}

// CB-2: seven cables of 4 mm: the bundle is 12 mm (AT-RT2-2); a second diameter makes it an estimate.
{
  await type(pg, 'input[data-c="od"][data-i="0"]', 4);
  await type(pg, 'input[data-c="qty"][data-i="0"]', 7);
  const p1 = await panel(pg);
  await pg.click('#asm-pm [data-a="cadd"]'); await pg.waitForTimeout(300);
  await type(pg, 'input[data-c="od"][data-i="1"]', 2);
  const p2 = await panel(pg), img = await snap(pg, "cable-bundle");
  await pg.click('#asm-pm [data-crm="1"]'); await pg.waitForTimeout(300);
  const p3 = await panel(pg);
  check("CB-2", p1.bundle === "12 mm" && !p1.mixed && /^≈ /.test(p2.bundle) && !!p2.mixed && p3.bundle === "12 mm", "7 cables of 4 mm make a 12 mm bundle; with a 2 mm cable added the diameter is marked as an estimate; removing it brings 12 mm back", { b1: p1.bundle, b2: p2.bundle, mixed: p2.mixed, b3: p3.bundle }, img);
}

// CB-3: a click on the top of the second plate: a clip in the list, the path through it, Turn turns it a quarter.
let clipAt;
{
  const before = await panel(pg);
  const s = await pg.evaluate(() => { const v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect(), p = new v.camera.position.constructor(150, 0, 20).project(v.camera); return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height]; });
  await clickAt(pg, s); await pg.waitForTimeout(600);
  const p1 = await panel(pg), pv = await preview(pg), img = await snap(pg, "cable-clip");
  const d1 = await pg.evaluate(() => window.__sv.asm.cabling.clips[0]);
  await pg.click('#asm-pm [data-cturn="0"]'); await pg.waitForTimeout(400);
  const d2 = await pg.evaluate(() => window.__sv.asm.cabling.clips[0]);
  await pg.click('#asm-pm [data-cturn="0"]'); await pg.waitForTimeout(400);
  clipAt = d1.at;
  const dot = d1.dir[0] * d2.dir[0] + d1.dir[1] * d2.dir[1] + d1.dir[2] * d2.dir[2];
  check("CB-3", p1.clips.length === 1 && pv.includes("clip") && mm(p1.len) !== mm(before.len) && near(d1.open, 12.6) && near(d1.at[2], 20 + 12.6 / 2 + 3.2, 0.01) && Math.abs(dot) < 1e-6, "a click on the plate's top adds a clip for the 12 mm bundle (opening 12.6 mm) standing on the face; the path now runs through it; Turn turns it a quarter", { clips: p1.clips, len: [before.len, p1.len], d1, turned: d2.dir }, img);
}

// CB-4: ✓: the clip and the cable are components; the cable builds and its path passes the middle of the clip.
{
  await okPanel(pg);
  const r = (await routes(pg))[0], cl = await clips(pg), bad = await statuses(pg), img = await snap(pg, "cable-made");
  const through = r && r.pts.some(p => Math.hypot(p[0] - clipAt[0], p[1] - clipAt[1], p[2] - clipAt[2]) < 1e-6);
  check("CB-4", !!r && r.kind === "cable" && r.part === "Cable1" && near(r.size.od, 12) && r.cables[0].qty === 7 && r.seg === "spline" && cl.length === 1 && cl[0].fixed && r.via[0]?.comp === cl[0].id && through && !bad.length, "✓ adds the clip (fixed on the plate) and Cable1; the cable is built as one swept body through the clip's opening", { r, cl, bad }, img);
}

// CB-5: the second plate moved 20 mm sideways: the cable's end goes with it, the clip stays, the cable rebuilds.
{
  const before = (await routes(pg))[0];
  await moveTo(180, 20, 0);
  const after = (await routes(pg))[0], bad = await statuses(pg), img = await snap(pg, "cable-followed");
  check("CB-5", near(after.ends[1].at[1] - before.ends[1].at[1], 20) && near(after.via[0].at[1], before.via[0].at[1]) && !bad.length, "moving the plate 20 mm sideways moves the cable's end with it; the clip keeps its place (it is a fixed component) and the cable rebuilds", { end: [before.ends[1].at, after.ends[1].at], via: after.via[0].at, bad }, img);
  await moveTo(180, 0, 0);
}

// CB-6: an allowance of 10 %: the cut length in the panel, the BOM row and the cut list with its CSV (AT-RT2-3).
{
  const row = await rowOf(pg, "Cable1");
  await menu(pg, row, "Edit cable…");
  const p0 = await panel(pg);
  await type(pg, 'input[data-c="allow"]', 10);
  const p1 = await panel(pg), img = await snap(pg, "cable-allowance");
  await okPanel(pg);
  await pg.click('#asm-tools [data-ac="bom"]'); await pg.waitForTimeout(500);
  const rows = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent)));
  const img2 = await snap(pg, "cable-bom");
  await pg.click('#asm-bom [data-a="close"]');
  await menu(pg, await rowOf(pg, "Cable1"), "Cut list…");
  const cut = await pg.$$eval("#rte-cut-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent)));
  const total = await pg.textContent("#rte-cut [data-v=rctotal]"), img3 = await snap(pg, "cable-cut-list");
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click('#rte-cut [data-a="csv"]')]);
  const csv = await (await import("node:fs/promises")).readFile(await dl.path(), "utf8");
  await pg.click('#rte-cut [data-a="close"]');
  const bomRow = rows.find(r => /^Cable, Ø 4, \d+ mm$/.test(r[1]));
  check("CB-6", p0.title === "Edit cable" && near(mm(p1.cut), mm(p1.len) * 1.1, 0.11) && !!bomRow && cut.length === 1 && cut[0][1] === "Cable" && cut[0][4] === "7" && near(mm(cut[0][3]), mm(p1.cut), 0.11) && /allowance 10 %/.test(total) && /Cable/.test(csv), "with a 10 % allowance the cut length is the path × 1.1; the BOM lists the cable by diameter with its total length; Cut list… gives seven pieces of that length, and the CSV holds the same", { len: p1.len, cutLen: p1.cut, rows, cut, total, csv }, img3 ?? img2 ?? img);
}

// CB-7: the bend into the low clip is tighter than 6 × the bundle: a warning that names both radii and a red mark;
// a smaller typed radius clears it; ✓ takes the cable with the warning (AT-RT2-4).
{
  await menu(pg, await rowOf(pg, "Cable1"), "Edit cable…");
  const p0 = await panel(pg), pv = await preview(pg), img = await snap(pg, "cable-tight");
  await type(pg, 'input[data-c="minbend"]', 5);
  const p1 = await panel(pg), pv1 = await preview(pg);
  await type(pg, 'input[data-c="minbend"]', "");
  const p2 = await panel(pg);
  await okPanel(pg);
  const bad = await statuses(pg), r = (await routes(pg))[0];
  check("CB-7", /below the smallest radius of 72 mm/.test(p0.tight ?? "") && mm(p0.minr) < 72 && pv.includes("tight") && !p0.err && !p1.tight && !pv1.includes("tight") && !!p2.tight && !bad.length && !!r, "the bend into the clip is tighter than 6 × the 12 mm bundle: a warning names both radii and the place is marked red; a typed smallest radius of 5 mm clears it; emptied, the warning is back and ✓ still takes the cable", { minr: p0.minr, tight: p0.tight, pv, bad }, img);
}

// CB-8: the clip taken out of the cable: its component goes too, the cable runs straight between the ends; undo.
{
  const before = (await routes(pg))[0];
  await menu(pg, await rowOf(pg, "Cable1"), "Edit cable…");
  await pg.click('#asm-pm [data-clrm="0"]'); await pg.waitForTimeout(400);
  const p1 = await panel(pg);
  await okPanel(pg);
  const after = (await routes(pg))[0], cl = await clips(pg), bad = await statuses(pg), img = await snap(pg, "cable-no-clip");
  await pg.keyboard.press("Control+z"); await pg.waitForTimeout(1500); await idle(pg);
  const back = (await routes(pg))[0], cl2 = await clips(pg);
  check("CB-8", p1.clips.length === 0 && after.via.length === 0 && cl.length === 0 && !bad.length && back.via.length === 1 && cl2.length === 1 && near(back.pts.length, before.pts.length), "Remove on the clip's row takes the cable out of it and ✓ removes the clip no cable uses; Undo brings both back", { after: after.pts.length, cl, back: back.via, cl2 }, img);
}

// CB-9: the second plate deleted: the cable keeps its shape and its row warns; undo brings the plate back.
{
  const before = (await routes(pg))[0];
  await pg.click('#asm-tree .ft-comp >> nth=1'); await pg.waitForTimeout(200);
  await pg.keyboard.press("Delete"); await pg.waitForTimeout(600);
  const ask = pg.locator("dialog[open] [data-a=ok]");
  if (await ask.count()) await ask.click();
  await pg.waitForTimeout(1500); await idle(pg);
  const after = (await routes(pg))[0], marks = await pg.$$eval('#asm-tree [data-v="rlost"]', e => e.map(x => x.title)), img = await snap(pg, "cable-lost-end");
  check("CB-9", !!after && after.ends[1].lost && marks.length === 1 && near(after.ends[1].at[2], before.ends[1].at[2]), "with the plate deleted the cable keeps its shape and its row shows a warning that says what to do", { end: after?.ends[1], marks }, img);
}
check("errors", pg.errors.length === 0, "no errors in the console", pg.errors.slice(0, 5));
await finish(browser, pg);
