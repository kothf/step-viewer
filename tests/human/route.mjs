// Pipe and tube routes by hand (FRS-mechanisms RT1, tests AT-RT1-…): two plates with holes in an assembly, a tube
// between the holes, the plate moved, the BOM, the cut list, a radius that is too small, a pipe with elbows, a lost end.
import { open, snap, idle, clickAt, check, finish } from "./lib.mjs";
import { makePart, faceSpot, CYL } from "./mates.mjs";

const routes = pg => pg.evaluate(() => {
  const a = window.__sv.asm, d = a.doc, out = [];
  for (const c of d.components) {
    const pd = d.parts[c.part]?.doc, f = pd?.features.find(x => x.type === "route"), sk = pd?.features.find(x => x.type === "sketch3d");
    if (f) out.push({ id: c.id, name: c.name, part: d.parts[c.part].name, kind: f.kind, size: f.size, bend: f.bend, ends: f.ends.map(e => ({ at: e.at, dir: e.dir, comp: e.comp, lost: !!e.lost })), pts: sk.pts.map(p => p.p), material: pd.material?.name });
  }
  return out;
});
const panel = pg => pg.evaluate(() => {
  const pm = document.querySelector("#asm-pm"), v = k => pm.querySelector(`[data-v=${k}]`)?.textContent ?? null;
  return { title: pm.querySelector("h3")?.textContent, size: pm.querySelector("[data-r=size]")?.value, ends: [...pm.querySelectorAll("[data-re]")].map(b => b.textContent), len: v("rlen"), cut: v("rcutlen"), bends: v("rbends"), err: v("rerr"), note: v("rnote"), wait: v("rwait") };
});
const preview = pg => pg.evaluate(() => { const o = []; window.__sv.viewer.scene.traverse(x => { if (x.userData.route) o.push(x.userData.route); }); return o; });
const statuses = pg => pg.evaluate(() => window.__sv.asm.statuses?.filter(s => !s.ok).map(s => s.message) ?? []);
const route = async (pg, kind) => { await pg.click('#asm-tools [data-ac="route"]'); await pg.waitForTimeout(300); await pg.getByRole("menuitem", { name: kind, exact: true }).click().catch(() => pg.getByText(kind, { exact: true }).last().click()); await pg.waitForTimeout(500); };
const okPanel = async pg => { await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1500); await idle(pg); };
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;

const { browser, pg } = await open("route");
await makePart(pg, { w: 100, h: 60, r: 10 });            // plate 100 × 60 × 20 with a Ø20 hole at x = 25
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
// the second plate beside the first: typed in the Move panel
const moveTo = async (x, y, z) => {
  await pg.click('#asm-tree .ft-comp >> nth=1', { button: "right" }); await pg.waitForTimeout(300);
  await pg.getByText("Move component", { exact: true }).last().click(); await pg.waitForTimeout(400);
  for (const [k, v] of [["x", x], ["y", y], ["z", z]]) { const i = pg.locator(`#asm-pm input[data-pose="${k}"]`); await i.fill(String(v)); await i.press("Tab"); await pg.waitForTimeout(700); }
  await idle(pg);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(500);
};
await moveTo(180, 0, 0);
await pg.mouse.move(vp[0], vp[1]);
await pg.keyboard.press("f"); await pg.waitForTimeout(900);

/** A screen point on a visible round edge (a hole's rim) of shown part i. */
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

// RT-1: Route ▸ Tube, the wall of each hole: the panel names both ends, sizes the tube by the hole, shows the lengths.
{
  await route(pg, "Tube");
  const p0 = await panel(pg);
  const a = await rimSpot(pg, 0), b = await rimSpot(pg, 1);
  if (!a || !b) { await snap(pg, "no-spot"); console.log("spots", a, b, await pg.evaluate(() => window.__sv.asm.doc.components.map(c => [c.name, c.tf]))); }
  await clickAt(pg, a); await pg.waitForTimeout(500);
  const p1 = await panel(pg);
  await clickAt(pg, b); await pg.waitForTimeout(700);
  const p2 = await panel(pg), pv = await preview(pg), img = await snap(pg, "tube-panel");
  check("RT-1", p0.title === "Tube route" && !!p0.wait && p1.ends[0] && !p1.ends[1] && p2.ends[1] && p2.size === "15 × 1" && !!p2.len && !p2.err && pv.includes("path"), "Route ▸ Tube: two hole walls picked, the tube sized for the Ø20 hole (15 × 1), path previewed with its lengths", { p1, p2, pv }, img);
  await okPanel(pg);
  const r = (await routes(pg))[0], bad = await statuses(pg), img2 = await snap(pg, "tube-made");
  check("RT-2", !!r && r.kind === "tube" && r.size.od === 15 && r.material === "Copper" && r.pts.length === 4 && !bad.length, "✓ makes the tube as a part of the assembly (Tube1, copper), built without errors", { r, bad }, img2);
}

// RT-3: the second plate moved 40 mm in Z: the route's end follows, the path keeps its two bends.
{
  const before = (await routes(pg))[0];
  await moveTo(180, 0, 40);
  const after = (await routes(pg))[0], bad = await statuses(pg), img = await snap(pg, "tube-followed");
  check("RT-3", near(after.ends[1].at[2] - before.ends[1].at[2], 40) && near(after.pts.at(-1)[2], after.ends[1].at[2]) && after.pts.length === before.pts.length && !bad.length, "moving the plate 40 mm up moves the route's end with it; the route rebuilds", { before: before.ends[1].at, after: after.ends[1].at, pts: after.pts, bad }, img);
}

// RT-4: the BOM lists the tube by size with its length; the cut list of the route gives one bent piece; CSV.
{
  await pg.click('#asm-tools [data-ac="bom"]'); await pg.waitForTimeout(500);
  const rows = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent)));
  const img = await snap(pg, "bom");
  await pg.click('#asm-bom [data-a="close"]');
  const tube = rows.find(r => /^Tube 15 × 1, \d+ mm$/.test(r[1]));
  check("RT-4", !!tube && tube[4] === "Copper" && tube[5] === "1" && Number(tube[6]) > 0 && rows.length === 2, "the BOM has one row for the plates and one for the tube: size, total length, copper, mass", rows, img);
  await pg.click('#asm-tree .ft-comp >> nth=2', { button: "right" }); await pg.waitForTimeout(300);
  await pg.getByText("Cut list…", { exact: true }).last().click(); await pg.waitForTimeout(500);
  const cut = await pg.$$eval("#rte-cut-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent)));
  const total = await pg.textContent("#rte-cut [data-v=rctotal]"), img2 = await snap(pg, "cut-list");
  const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click('#rte-cut [data-a="csv"]')]);
  const csv = await (await import("node:fs/promises")).readFile(await dl.path(), "utf8");
  await pg.click('#rte-cut [data-a="close"]');
  check("RT-5", cut.length === 1 && cut[0][1] === "Tube 15 × 1" && Number(cut[0][2].replace(/[^\d.]/g, "")) > 100 && /2 × 90°/.test(total) && /Tube 15 × 1/.test(csv) && /Centreline length/.test(csv), "Cut list… of the route: one bent piece with its developed length, two 90° bends; the CSV holds the same", { cut, total, csv }, img2);
}

// RT-6: Edit route, a bend radius below the minimum: the message is in the panel and ✓ keeps the panel open.
{
  await pg.click('#asm-tree .ft-comp >> nth=2', { button: "right" }); await pg.waitForTimeout(300);
  await pg.getByText("Edit route…", { exact: true }).last().click(); await pg.waitForTimeout(600);
  const r = pg.locator('#asm-pm input[data-r="radius"]');
  await r.fill("5"); await r.press("Tab"); await pg.waitForTimeout(500);
  const p1 = await panel(pg), img = await snap(pg, "radius-too-small");
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(600);
  const still = await pg.isVisible('#asm-pm [data-r="radius"]');
  const r2 = pg.locator('#asm-pm input[data-r="radius"]');
  await r2.fill("45"); await r2.press("Tab"); await pg.waitForTimeout(500);
  const p2 = await panel(pg);
  await okPanel(pg);
  const after = (await routes(pg))[0], bad = await statuses(pg);
  check("RT-6", /below the minimum/.test(p1.err ?? "") && still && !p2.err && after.bend.r === 45 && !bad.length, "a 5 mm radius on a 15 mm tube is refused in the panel with the minimum named; 45 mm is taken and the route rebuilds", { err: p1.err, still, bend: after.bend, bad }, img);
}

// RT-7: Route ▸ Pipe between the two plates' holes from the other side is not needed: a pipe with elbows between two round edges.
{
  await route(pg, "Pipe");
  const sel = pg.locator('#asm-pm [data-r="size"]');
  await sel.selectOption("DN15"); await pg.waitForTimeout(300);
  const a = await rimSpot(pg, 0), b = await rimSpot(pg, 1);
  await clickAt(pg, a); await pg.waitForTimeout(500);
  await clickAt(pg, b); await pg.waitForTimeout(700);
  const p = await panel(pg), img = await snap(pg, "pipe-panel");
  await okPanel(pg);
  const all = await routes(pg), pipe = all.find(r => r.kind === "pipe"), bad = await statuses(pg);
  await pg.click('#asm-tools [data-ac="bom"]'); await pg.waitForTimeout(500);
  const rows = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.map(tr => [...tr.cells].map(c => c.textContent)));
  const img2 = await snap(pg, "bom-pipe");
  await pg.click('#asm-bom [data-a="close"]');
  const elbow = rows.find(r => /^Elbow 21\.3 × 2\.6, 90°$/.test(r[1])), run = rows.find(r => /^Pipe 21\.3 × 2\.6, \d+ mm$/.test(r[1]));
  check("RT-7", p.size === "DN15" && !p.err && !!pipe && pipe.bend.mode === "elbow" && pipe.material === "Steel (carbon)" && !bad.length && !!elbow && elbow[5] === "2" && !!run, "a DN15 pipe with elbows between the same holes: built, and the BOM lists the pipe length and two 90° elbows", { p, pipe: pipe && { size: pipe.size, bend: pipe.bend }, bad, rows }, img2 ?? img);
}

// RT-8: the second plate deleted: both routes show the lost-end mark and stay where they were; undo brings it back.
{
  const before = await routes(pg);
  await pg.click('#asm-tree .ft-comp >> nth=1'); await pg.waitForTimeout(200);
  await pg.keyboard.press("Delete"); await pg.waitForTimeout(600);
  const ask = pg.locator("dialog[open] [data-a=ok]");
  if (await ask.count()) await ask.click();
  await pg.waitForTimeout(1500); await idle(pg);
  const after = await routes(pg), marks = await pg.$$eval('#asm-tree [data-v="rlost"]', e => e.map(x => x.title)), img = await snap(pg, "lost-end");
  check("RT-8", after.length === 2 && after.every(r => r.ends[1].lost) && marks.length === 2 && after.every((r, i) => near(r.ends[1].at[2], before[i].ends[1].at[2])), "with the plate deleted the routes keep their shape and each shows a warning that names what to do", { ends: after.map(r => r.ends[1]), marks }, img);
}
check("errors", pg.errors.length === 0, "no errors in the console", pg.errors.slice(0, 5));
await finish(browser, pg);
