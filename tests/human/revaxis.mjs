// Revolve about a line of another sketch (Andrey 2026-12-03): the sketches stay shown while the Revolve is open,
// a line of another sketch can be clicked in the view as the axis, and the Axis list offers it.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, skTool } from "./lib.mjs";
const { browser, pg } = await open("revaxis");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message), mode: md.kind, draft: md.draft ? structuredClone(md.draft) : null };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const sketchOn = async plane => { await cmd(pg, "Sketch"); await pg.waitForTimeout(300); await pg.getByRole("button", { name: plane }).last().click(); await pg.waitForTimeout(1200); };
const exitSketch = async () => { await pg.click("#mc-ok"); await idle(pg); };
const near = (a, b, tol = 1) => typeof a === "number" && Math.abs(a - b) <= tol;
const ringV = (a, b, h) => Math.PI * (b * b - a * a) * h;

await newPart();
await sketchOn("Front (XZ)");
await skTool(pg, "rect");
await clickAt(pg, await P(20, 0, 0)); await clickAt(pg, await P(30, 0, 40)); await pg.keyboard.press("Escape");
await exitSketch();
await sketchOn("Front (XZ)");
await skTool(pg, "line");
await clickAt(pg, await P(0, 0, -10)); await clickAt(pg, await P(0, 0, 50));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await exitSketch();
// The profile picked in the tree, then Revolve.
const id1 = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.name === "Sketch1").id);
await pg.locator(`#mc-tree .ft-row[data-id="${id1}"]`).click();
await cmd(pg, "Revolve"); await pg.waitForTimeout(800); await idle(pg);
const img1 = await snap(pg, "revolve-open");
let S = await st();
const opts = await pg.$$eval('#mc-pm select[data-k="axis"] option', els => els.map(e => e.textContent.trim()));
const id2 = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.name === "Sketch2").id);
check("RA1", S.draft?.axisRef?.sk?.sketch === id2 && opts.some(o => o.startsWith("Sketch2")), "the line drawn alone in Sketch2 is the axis at once, and the Axis list offers it", { axisRef: S.draft?.axisRef, opts }, img1);
// Another axis from the list, then back by clicking Sketch2's line in the view.
const firstOwn = await pg.$eval('#mc-pm select[data-k="axis"] option', e => e.value);
await pg.selectOption('#mc-pm select[data-k="axis"]', firstOwn); await idle(pg);
S = await st();
const listed = S.draft?.axis === firstOwn && !S.draft?.axisRef;
await clickAt(pg, await P(0, 0, 30));
await idle(pg);
S = await st();
const img2 = await snap(pg, "axis-picked");
check("RA2", listed && S.draft?.axisRef?.sk?.sketch === id2, "a click on the other sketch's line makes it the axis", { axisRef: S.draft?.axisRef, axis: S.draft?.axis }, img2);
await ok();
S = await st();
check("RA3", near(S.v, ringV(20, 30, 40), 20) && !S.bad?.length, "the revolve turns the profile about the other sketch's line", { v: S.v, want: Math.round(ringV(20, 30, 40)), bad: S.bad });
// Edit it again: both sketches are drawn, and a click on the profile curve does not lose the axis.
const rid = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "revolve").id);
await pg.locator(`#mc-tree .ft-row[data-id="${rid}"]`).dblclick(); await pg.waitForTimeout(600); await idle(pg);
const img4 = await snap(pg, "edit-again");
S = await st();
check("RA4", S.mode === "feature" && S.draft?.axisRef?.sk?.sketch === id2 && S.draft?.sketch === id1, "editing the revolve keeps its profile and the other sketch's axis", { mode: S.mode, axisRef: S.draft?.axisRef }, img4);
await pg.keyboard.press("Escape"); await idle(pg);
// A profile sketch clicked in the view while an Extrude is open becomes its profile.
await sketchOn("Top (XY)");
await skTool(pg, "circle");
await clickAt(pg, await P(0, 0, 0)); await clickAt(pg, await P(10, 0, 0)); await pg.keyboard.press("Escape");
await exitSketch();
await cmd(pg, "Extrude"); await pg.waitForTimeout(800); await idle(pg);
const id3 = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.name === "Sketch3").id);
S = await st();
const was = S.draft?.sketch;
// Sketch1 is used by the revolve (hidden): pick the profile in the list first, then click Sketch3's circle in the view.
await pg.selectOption('#mc-pm select[data-k="sketch"]', id1).catch(() => {}); await idle(pg);
await clickAt(pg, await P(-10, 0, 0)); await idle(pg);
S = await st();
const img5 = await snap(pg, "extrude-pick");
check("RA5", S.draft?.sketch === id3, "clicking a sketch's curve in the view while an Extrude is open makes it the profile", { was, now: S.draft?.sketch, id3 }, img5);
await pg.keyboard.press("Escape"); await idle(pg);
// Andrey's case (1.807.0): a circle, then a line on its own in Sketch2 from the centre outwards. Revolve with nothing
// picked keeps the circle as the profile, the line as the axis, and turns a ball (the axis is construction).
await newPart();
await sketchOn("Top (XY)");
await skTool(pg, "circle");
await clickAt(pg, await P(0, 0, 0)); await clickAt(pg, await P(10, 0, 0)); await pg.keyboard.press("Escape");
await exitSketch();
await sketchOn("Top (XY)");
await skTool(pg, "line");
await clickAt(pg, await P(0, 0, 0)); await clickAt(pg, await P(-7, 7, 0));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await exitSketch();
await pg.keyboard.press("Escape");
await cmd(pg, "Revolve"); await pg.waitForTimeout(800); await idle(pg);
S = await st();
const ids = await pg.evaluate(() => Object.fromEntries(window.__sv.model.store.doc.features.map(f => [f.name, f.id])));
const prof = await pg.$$eval('#mc-pm select[data-k="sketch"] option', els => els.map(e => e.value));
const img6 = await snap(pg, "ball-open");
check("RA6", S.draft?.sketch === ids.Sketch1 && S.draft?.axisRef?.sk?.sketch === ids.Sketch2 && !prof.includes(ids.Sketch2), "the line sketch is the axis, never the profile, and the Profile list leaves it out", { sketch: S.draft?.sketch, axisRef: S.draft?.axisRef, prof }, img6);
await ok();
S = await st();
const img7 = await snap(pg, "ball");
check("RA7", near(S.v, (4 / 3) * Math.PI * 1000, 30) && !S.bad?.length, "a circle about a line through it gives a ball", { v: S.v, want: Math.round((4 / 3) * Math.PI * 1000), bad: S.bad }, img7);
await finish(browser, pg);
