// Surfaces by hand: planar, extruded, revolved, lofted and swept surfaces, offset, knit into a solid, thicken,
// trim, extend, fill, untrim, replace face and delete face to a surface. Test ids follow
// /mnt/project-files/tests/extrude-sketch-surface-tests.md (U).
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock, skTool } from "./lib.mjs";
const { browser, pg } = await open("surface");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const tool = t => skTool(pg, t);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode(), d = window.__sv.viewer.parts[0]?.data;
  const sheet = l ? l.faceNames.length - (l.sheetFaces ?? 0) : 0;
  const faces = d?.faces ?? [];
  const sArea = faces.filter((_, i) => i >= sheet).reduce((a, f) => a + f.area, 0);
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume ?? 0, bodies: l?.props?.bodies, sheetFaces: l?.sheetFaces ?? 0, sArea, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [], mode: md.kind, focus: md.focus, draft: md.draft ? structuredClone(md.draft) : null };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (key, v) => {
  await idle(pg);
  const e = await pg.$(`#mc-pm input[data-num="${key}"]`);
  if (!e) return false;
  await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true;
};
const sel = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = await pg.$(`#mc-pm input[data-k="${k}"]`); if (!e) return false; if ((await e.isChecked()) !== on) await e.click(); await idle(pg); return true; };
const near = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;
const err = () => pg.$$eval("#mc-pm .pm-err", els => els.map(e => e.textContent.trim()));
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const sketchOn = async plane => {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: plane }).last().click();
  await pg.waitForTimeout(1200);
};
const exitSketch = async () => { await pg.click('#mc-tools [data-c="exit"]').catch(() => {}); await idle(pg); };
const sketchFace = async pt => { await clickAt(pg, pt); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200); };
const rect = async (a, b) => { await tool("rect"); await clickAt(pg, await screenOf(pg, a)); await clickAt(pg, await screenOf(pg, b)); await pg.keyboard.press("Escape"); };
const line = async (a, b) => { await tool("line"); await clickAt(pg, await screenOf(pg, a)); await clickAt(pg, await screenOf(pg, b)); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); };
const lastSketchId = () => pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").at(-1)?.id);
let S;

// ---------- U1, U8: planar surface, thicken ----------
await newPart();
await sketchOn("Top (XY)");
await rect([-30, -20, 0], [30, 20, 0]);
await cmd(pg, "Planar Surface");
await pg.waitForTimeout(600); await idle(pg);
await ok();
S = await st();
check("U1", near(S.sArea, 2400, 1) && S.v < 1e-6 && !S.bad.length, "Planar surface from a closed rectangle: a 60 × 40 sheet, no volume", { area: S.sArea, v: S.v, sheetFaces: S.sheetFaces, bad: S.bad }, await snap(pg, "planar"));
await blank();
await cmd(pg, "Thicken");
await pg.waitForTimeout(500);
await clickAt(pg, await P(5, 5, 0));
await idle(pg);
await num("thickness", 5);
await ok();
S = await st();
check("U8", near(S.v, 12000, 2) && !S.bad.length, "Thicken the sheet 5 mm: a 60 × 40 × 5 solid", { v: S.v, bad: S.bad }, await snap(pg, "thicken"));
await blank();

// ---------- U2, U10: extruded surface from an open arc, extend ----------
await newPart();
await sketchOn("Front (XZ)");
await tool("arc3");
await clickAt(pg, await P(-20, 0, 0));
await clickAt(pg, await P(20, 0, 0));
await clickAt(pg, await P(0, 0, 10));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await cmd(pg, "Extruded Surface");
await pg.waitForTimeout(600); await idle(pg);
await num("depth", 30);
await ok();
S = await st();
const arcLen = 25 * 2 * Math.asin(20 / 25);
check("U2", near(S.sArea, arcLen * 30, 15) && S.v < 1e-6 && !S.bad.length, "Extruded surface from an open 3-point arc (R25): a curved sheet 30 deep", { area: S.sArea, want: Math.round(arcLen * 30), bad: S.bad }, await snap(pg, "extsurf"));
const a2 = S.sArea;
await blank();
// The sheet is seen edge on from the sketch's normal view: isometric first.
if (await pg.isVisible('#views [data-view="iso"]')) await pg.click('#views [data-view="iso"]'); else { await pg.mouse.click(8, 450); await pg.keyboard.press("0"); } await pg.waitForTimeout(700);
await cmd(pg, "Extend Surface");
await pg.waitForTimeout(500);
// A point on the arc sheet: the top of the arc, half way along the depth (the sketch normal is -Y or +Y).
const ySide = await pg.evaluate(() => { const d = window.__sv.viewer.parts[0].data; return (d.bboxMin[1] + d.bboxMax[1]) / 2; });
await clickAt(pg, await P(0, ySide, 10));
await idle(pg);
await num("distance", 5);
await ok();
S = await st();
check("U10", S.sArea > a2 + 300 && !S.bad.length, "Extend surface 5 mm past every edge: the sheet grows", { before: Math.round(a2), after: Math.round(S.sArea), bad: S.bad }, await snap(pg, "extend"));
await blank();

// ---------- U3, U9: revolved surface, trim by a plane ----------
await newPart();
await sketchOn("Front (XZ)");
await line([20, 0, 0], [20, 0, 30]);
await tool("cline");
await clickAt(pg, await P(0, 0, -5));
await clickAt(pg, await P(0, 0, 40));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await cmd(pg, "Revolved Surface");
await pg.waitForTimeout(600); await idle(pg);
{
  const ax = await pg.$$eval('#mc-pm select[data-k="rsaxis"] option', els => els.map(e => [e.value, e.textContent.trim()]));
  const cl = ax.find(a => /construction/.test(a[1]));
  if (cl) await sel("rsaxis", cl[0]);
}
await ok();
S = await st();
check("U3", near(S.sArea, 2 * Math.PI * 20 * 30, 10) && !S.bad.length, "Revolved surface: an open line turned 360° about a centerline is a tube sheet", { area: S.sArea, want: Math.round(2 * Math.PI * 20 * 30), bad: S.bad }, await snap(pg, "revsurf"));
const a3 = S.sArea;
await blank();
await cmd(pg, "Trim Surface");
await pg.waitForTimeout(500);
await clickAt(pg, await P(0, -20, 15));
await idle(pg);
S = await st();
const tf1 = S.focus;
// The Front plane beside the tube (x = 25 is outside its radius).
await clickAt(pg, await P(26, 0, 22));
await idle(pg);
S = await st();
const tf2 = { focus: S.focus, tool: S.draft?.tool };
await clickAt(pg, await P(0, -20, 15));
await idle(pg);
await ok();
S = await st();
check("U9", near(S.sArea, a3 / 2, 10) && !S.bad.length, "Trim surface with the Front plane, keeping the picked half", { area: S.sArea, want: Math.round(a3 / 2), steps: [tf1, tf2], bad: S.bad }, await snap(pg, "trim"));
await blank();

// ---------- U4: lofted surface between two open lines ----------
await newPart();
await sketchOn("Top (XY)");
await line([-20, 10, 0], [20, 10, 0]);
await exitSketch();
await sketchOn("Front (XZ)");
await line([-20, 0, 30], [20, 0, 30]);
await exitSketch();
await cmd(pg, "Lofted Surface");
await pg.waitForTimeout(600); await idle(pg);
S = await st();
const lp = S.draft?.profiles?.length ?? 0;
if (lp < 2) {
  const ids = await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").map(f => f.id));
  for (let i = 0; i < 2; i++) if (await pg.$(`#mc-pm select[data-k="lp${i}"]`)) await sel(`lp${i}`, ids[i]);
}
await ok();
S = await st();
check("U4", near(S.sArea, 40 * Math.hypot(10, 30), 10) && !S.bad.length, "Lofted surface between a line on Top and a line on Front: a flat strip", { area: S.sArea, want: Math.round(40 * Math.hypot(10, 30)), profiles: lp, bad: S.bad }, await snap(pg, "loftsurf"));
await blank();

// ---------- U5: swept surface ----------
await newPart();
await sketchOn("Top (XY)");
await line([-10, 0, 0], [10, 0, 0]);
await exitSketch();
await sketchOn("Right (YZ)");
await line([0, 0, 0], [0, 0, 30]);
await exitSketch();
const prof = await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch")[0].id);
await pg.click(`#mc-tree .ft-row[data-id="${prof}"]`);
await cmd(pg, "Swept Surface");
await pg.waitForTimeout(600); await idle(pg);
S = await st();
const sw = { profile: S.draft?.profile === prof, path: S.draft?.path };
await ok();
S = await st();
check("U5", near(S.sArea, 600, 5) && !S.bad.length, "Swept surface: a 20 mm line moved 30 mm up a path line", { area: S.sArea, picked: sw, bad: S.bad }, await snap(pg, "sweepsurf"));
await blank();

// ---------- U6, U14: offset surface of a solid face, delete face to a surface ----------
await makeBlock(pg);
await blank();
await cmd(pg, "Offset Surface");
await pg.waitForTimeout(500);
await clickAt(pg, await P(20, 10, 20));
await idle(pg);
await num("distance", 10);
await ok();
S = await st();
check("U6", near(S.sArea, 6000, 2) && near(S.v, 120000, 5) && !S.bad.length, "Offset surface of the top face 10 mm: a 100 × 60 sheet beside the block", { area: S.sArea, v: S.v, bad: S.bad }, await snap(pg, "offsurf"));
await pg.keyboard.press("Control+z"); await idle(pg);
await blank();
await cmd(pg, "Delete Face");
await pg.waitForTimeout(500);
await clickAt(pg, await P(20, 10, 20));
await idle(pg);
await sel("dfmode", "delete");
await ok();
S = await st();
check("U14", S.v < 1e-6 && near(S.sArea, 18400 - 6000, 5) && !S.bad.length, "Delete face (leave a surface): the block becomes an open box sheet without its top", { area: S.sArea, v: S.v, bad: S.bad }, await snap(pg, "delface"));

// ---------- U11, U7: filled surface, knit into a solid ----------
await newPart();
await sketchOn("Top (XY)");
await rect([-20, -15, 0], [20, 15, 0]);
await exitSketch();
const sk1 = await lastSketchId();
await pg.click(`#mc-tree .ft-row[data-id="${sk1}"]`);
await cmd(pg, "Extruded Surface");
await pg.waitForTimeout(600); await idle(pg);
await num("depth", 20);
await ok();
await blank();
await pg.click(`#mc-tree .ft-row[data-id="${sk1}"]`);
await cmd(pg, "Planar Surface");
await pg.waitForTimeout(600); await idle(pg);
if ((await st()).draft?.sketch !== sk1) await sel("sketch", sk1);
await ok();
S = await st();
const walls = S.sArea;
await blank();
await cmd(pg, "Filled Surface");
await pg.waitForTimeout(500);
// A wall near its top edge: the patch fills the opening nearest the click.
await clickAt(pg, await P(0, -15, 18));
await idle(pg);
await tick("merge", false);
await ok();
S = await st();
check("U11", near(S.sArea - walls, 1200, 5) && !S.bad.length, "Filled surface across the top opening of four walls: a 40 × 30 patch", { added: Math.round(S.sArea - walls), bad: S.bad }, await snap(pg, "fillsurf"));
await blank();
await cmd(pg, "Knit Surface");
await pg.waitForTimeout(500);
await clickAt(pg, await P(0, -15, 10));
await clickAt(pg, await P(0, 0, 20));
// The floor is under the patch: turn the view to look from below (drag up on empty space), then click it.
await pg.mouse.move(700, 700); await pg.mouse.down(); await pg.mouse.move(700, 450, { steps: 12 }); await pg.mouse.up();
await pg.waitForTimeout(400);
await clickAt(pg, await P(5, 3, 0));
await idle(pg);
S = await st();
const kn = S.draft?.surfaces?.length;
await tick("solid", true);
await ok();
S = await st();
check("U7", near(S.v, 24000, 5) && !S.bad.length, "Knit the walls, floor and patch with Create solid: a 40 × 30 × 20 solid", { v: S.v, picked: kn, sheets: S.sArea, bad: S.bad }, await snap(pg, "knit"));

// ---------- U12: untrim (fill holes) ----------
await newPart();
await sketchOn("Top (XY)");
await rect([-30, -20, 0], [30, 20, 0]);
await tool("circle");
await clickAt(pg, await P(0, 0, 0)); await clickAt(pg, await P(8, 0, 0));
await pg.keyboard.press("Escape");
await cmd(pg, "Planar Surface");
await pg.waitForTimeout(600); await idle(pg);
await ok();
S = await st();
const holed = S.sArea;
await blank();
await cmd(pg, "Untrim Surface");
await pg.waitForTimeout(500);
await clickAt(pg, await P(20, 10, 0));
await idle(pg);
await sel("untrimMode", "holes");
await ok();
S = await st();
check("U12", near(holed, 2400 - Math.PI * 64, 2) && near(S.sArea, 2400, 2) && !S.bad.length, "Untrim surface (fill holes): the round hole of a planar sheet closes", { before: holed, after: S.sArea, bad: S.bad }, await snap(pg, "untrim"));

// ---------- U13: replace face ----------
await makeBlock(pg);
await blank();
await sketchOn("Front (XZ)");
await tool("arc3");
await clickAt(pg, await P(-60, 0, 25));
await clickAt(pg, await P(60, 0, 25));
await clickAt(pg, await P(0, 0, 32));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await cmd(pg, "Extruded Surface");
await pg.waitForTimeout(600); await idle(pg);
await num("depth", 80);
await tick("mid", true);
await ok();
S = await st();
const v13 = S.v;
await blank();
if (await pg.isVisible('#views [data-view="iso"]')) await pg.click('#views [data-view="iso"]'); else { await pg.mouse.click(8, 450); await pg.keyboard.press("0"); } await pg.waitForTimeout(700);
await cmd(pg, "Replace Face");
await pg.waitForTimeout(500);
await clickAt(pg, await P(30, 20, 20));
await idle(pg);
await clickAt(pg, await P(0, 0, 32));
await idle(pg);
S = await st();
const rf = { faces: S.draft?.faces?.length, surface: !!S.draft?.surface };
await ok();
S = await st();
check("U13", S.v > v13 + 100 * 60 * 5 && !S.bad.length, "Replace face: the block's top grows up to a curved surface", { before: v13, after: S.v, picked: rf, bad: S.bad }, await snap(pg, "replace"));

await finish(browser, pg);
