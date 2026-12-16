// Deform (FR-FT-106), by hand: push at a point DF-1..8, along a curve DF-9, with a tool body DF-10..12, freeform control points DF-13..16, on 100 × 60 × 20 blocks.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock, skTool } from "./lib.mjs";
const { browser, pg } = await open("deform");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume, box: l?.props?.box, bad: l?.statuses.filter(s => !s.ok).map(s => s.message), mode: md.kind, focus: md.focus, draft: md.draft ? structuredClone(md.draft) : null };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (key, v) => {
  await idle(pg);
  const e = await pg.$(`#mc-pm input[data-num="${key}"]`);
  if (!e) return false;
  await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true;
};
const near = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;
const toasts = () => pg.$$eval(".toast", els => els.map(e => e.textContent));
const ring = () => pg.evaluate(() => { let r = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.deformRing) r = o.userData.deformRing; }); return r; });
let S;

await makeBlock(pg, 100, 60, 20);
await blank();
const V0 = (await st()).v;
const bump = (d, R) => d * Math.PI * R * R / 4;

// DF-1: Deform with nothing picked asks for the point; a click on the top sets face and point.
await cmd(pg, "Deform");
await pg.waitForTimeout(500);
S = await st();
const f0 = { mode: S.mode, focus: S.focus, hint: await pg.textContent("#st-hint").catch(() => "") };
await clickAt(pg, await P(10, 5, 20)); await idle(pg);
S = await st();
const at = S.draft?.at;
check("DF-1", f0.mode === "feature" && f0.focus === "faces" && /:end$/.test(S.draft?.face?.name ?? "") && at && near(at[0], 10, 1.5) && near(at[1], 5, 1.5) && near(at[2], 20, 0.01),
  "Deform from the Bodies menu with nothing picked: the Face box has the focus, a click on the top sets the face and the point", { f0, face: S.draft?.face, at });

// DF-2: typed distance and radius: the volume grows by d·π·R²/4, ring and arrow drawn.
await num("distance", 3); await num("radius", 25);
S = await st();
const arrow = await pg.evaluate(() => !!window.__sv.modeller.arrows.find(a => a.key === "distance"));
const r2 = await ring();
const img2 = await snap(pg, "deform-push");
check("DF-2", near(S.v, V0 + bump(3, 25), 0.02 * bump(3, 25)) && !S.bad.length && r2 === 25 && arrow,
  "distance 3 and radius 25 push the top up with a live preview: + 3·π·25²/4, orange ring at the radius, drag arrow", { v: S.v, want: V0 + bump(3, 25), ring: r2, arrow, bad: S.bad }, img2);

// DF-3: Reverse direction makes the same dent.
await pg.check('#mc-pm input[data-k="flip"]'); await idle(pg);
S = await st();
const img3 = await snap(pg, "deform-dent");
check("DF-3", near(S.v, V0 - bump(3, 25), 0.02 * bump(3, 25)) && !S.bad.length, "Reverse direction dents the top by the same volume", { v: S.v, want: V0 - bump(3, 25) }, img3);
await pg.uncheck('#mc-pm input[data-k="flip"]'); await idle(pg);

// DF-4: direction X slides the top along itself: the volume stays.
await pg.selectOption('#mc-pm select[data-k="ddir"]', "x"); await idle(pg);
S = await st();
const vx = S.v;
await pg.selectOption('#mc-pm select[data-k="ddir"]', "normal"); await idle(pg);
check("DF-4", near(vx, V0, 0.005 * bump(3, 25)) && !S.bad.length, "Direction X moves the top along itself: the volume does not change", { v: vx, V0 });

// DF-5: too far for the radius: a plain error, ✓ does not add it.
await num("distance", 20);
S = await st();
const fold = S.bad.join(" ");
await num("distance", 3);
check("DF-5", /fold over itself/.test(fold), "distance 20 in radius 25 is refused with the fold message", { fold });

// DF-6: Faces to hold: the top is refused; the front face held with a wider radius takes some of the bump away.
await num("radius", 40);
const free40 = (await st()).v - V0;
await pg.click('#mc-pm [data-focus="hold"]'); await pg.waitForTimeout(200);
await clickAt(pg, await P(-20, -10, 20)); await idle(pg);
const refused = (await toasts()).join(" | ");
S = await st();
const holdTop = S.draft?.hold?.length ?? 0;
await clickAt(pg, await P(0, -30, 10)); await idle(pg);
S = await st();
const held = S.draft?.hold?.map(h => h.name);
const heldV = S.v - V0;
const img6 = await snap(pg, "deform-hold");
check("DF-6", /cannot be held/.test(refused) && holdTop === 0 && held?.length === 1 && heldV > 0.2 * free40 && heldV < free40 - 1 && !S.bad.length,
  "a click on the pushed top in Faces to hold is refused; the front face held keeps its edge, so less is pushed than without", { refused, held, heldV, free40, bad: S.bad }, img6);

// DF-7: ✓ adds Deform1 as one Undo step.
await ok();
S = await st();
const name = S.feats.at(-1);
await pg.keyboard.press("Control+z"); await idle(pg);
const undone = (await st()).feats.length;
await pg.keyboard.press("Control+y"); await idle(pg);
check("DF-7", name === "deform:Deform1" && undone === S.feats.length - 1 && (await st()).feats.at(-1) === name, "✓ adds Deform1; Ctrl+Z takes it off in one step, Ctrl+Y puts it back", { name, undone });

// DF-8: Esc backs out of a new Deform without adding anything; a top face picked first fills the box.
await blank();
await clickAt(pg, await P(25, 15, 20)); await idle(pg);
await cmd(pg, "Deform");
await pg.waitForTimeout(500);
S = await st();
const pre = { face: S.draft?.face?.name, focus: S.focus };
await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
S = await st();
check("DF-8", pre.face && pre.focus !== "faces" && S.mode === "none" && S.feats.length === 3, "a face picked before Deform fills its box; Esc leaves without adding a feature", { pre, mode: S.mode, n: S.feats.length });

// DF-9: Along a curve: a 3-point arc sketched on the front face, the top front edge moved onto it.
await makeBlock(pg, 100, 60, 20);
await blank();
const C0 = (await st()).v;
await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
await clickAt(pg, await P(0, -30, 8)); await pg.waitForTimeout(1200);
if (await pg.isVisible("#mc-treefly:not(.closed) .mc-treefly-h")) { await pg.click("#mc-treefly .mc-treefly-h"); await pg.waitForTimeout(200); }
await skTool(pg, "arc3");
for (const q of [[-50, -30, 20], [50, -30, 20], [0, -30, 23]]) await clickAt(pg, await P(...q));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="exit"]'); await idle(pg); await pg.waitForTimeout(400);
await blank();
const sketchName = (await st()).feats.at(-1);
await cmd(pg, "Deform"); await pg.waitForTimeout(500);
await pg.selectOption('#mc-pm select[data-k="defkind"]', "curve"); await idle(pg);
S = await st();
const cf = { focus: S.focus, kind: S.draft?.kind };
await clickAt(pg, await P(-20, -30, 20)); await idle(pg);
S = await st();
const fromN = S.draft?.from?.length ?? 0;
const opt = await pg.$$eval('#mc-pm select[data-k="dto"] option', os => os.map(o => [o.value, o.textContent]));
const sv = opt.find(o => o[0].startsWith("s:") && sketchName.endsWith(":" + o[1]))?.[0];
if (sv) { await pg.selectOption('#mc-pm select[data-k="dto"]', sv); await idle(pg); }
await num("radius", 30);
S = await st();
const imgC = await snap(pg, "deform-curve");
const grown = S.v - C0;
check("DF-9", cf.kind === "curve" && cf.focus === "dfrom" && fromN === 1 && !!sv && grown > 50 && grown < 2 * 100 * 30 && !S.bad.length,
  "Type Along a curve asks for edges; a click on the top front edge takes it, the sketch arc as target lifts the front of the top: the volume grows", { cf, fromN, opt, sketchName, grown, bad: S.bad }, imgC);
await ok();
S = await st();
check("DF-9b", S.feats.at(-1) === "deform:Deform1" && !S.bad.length, "✓ adds the curve Deform with no errors", { feats: S.feats, bad: S.bad });

// DF-10: Push with a body: a round tool body (Merge result off) sunk 3 mm into the top, pushed into the top.
await makeBlock(pg, 100, 60, 20);
await blank();
const B0 = (await st()).v;
await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
await clickAt(pg, await P(20, 10, 20)); await pg.waitForTimeout(1200);
if (await pg.isVisible("#mc-treefly:not(.closed) .mc-treefly-h")) { await pg.click("#mc-treefly .mc-treefly-h"); await pg.waitForTimeout(200); }
await pg.click('#mc-tools [data-c="sk:circle"]');
await clickAt(pg, await P(0, 0, 20)); await clickAt(pg, await P(10, 0, 20));
await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800);
await pg.uncheck('#mc-pm input[data-k="merge"]').catch(() => {}); await idle(pg);
await num("depth", 5);
await pg.check('#mc-pm input[data-k="dir2"]').catch(() => {}); await idle(pg);
await num("depth2", 3);
await ok();
S = await st();
const toolV = S.v - B0;
await blank();
await cmd(pg, "Deform"); await pg.waitForTimeout(500);
await pg.selectOption('#mc-pm select[data-k="defkind"]', "push"); await idle(pg);
const pf = (await st()).focus;
await clickAt(pg, await P(-30, -15, 20)); await idle(pg);
S = await st();
const pface = S.draft?.face?.name, pfocus = S.focus;
await clickAt(pg, await P(0, 0, 25)); await idle(pg);
S = await st();
const ptool = S.draft?.tool?.name;
await num("radius", 30);
S = await st();
const imgP = await snap(pg, "deform-pushbody");
const lost = B0 + toolV - S.v;
check("DF-10", pf === "faces" && /:end$/.test(pface ?? "") && pfocus === "dtool" && !!ptool && lost > toolV && !S.bad.length,
  "Type Push with a body: the top first, then the round tool; the top is pushed in round it and the tool is used up", { pf, pface, pfocus, ptool, toolV, lost, bad: S.bad }, imgP);
await pg.check('#mc-pm input[data-k="keep"]'); await idle(pg);
S = await st();
const kept = S.v - (B0 + toolV - lost);
check("DF-11", near(kept, toolV, 0.05 * toolV) && !S.bad.length, "Keep the tool body leaves the tool in place beside the dented block", { kept, toolV });
await ok();
S = await st();
check("DF-12", S.feats.at(-1)?.startsWith("deform:") && !S.bad.length, "✓ adds the push Deform with no errors", { feats: S.feats, bad: S.bad });

// DF-13: Freeform: a click on the top shows its 5 × 5 control points (border ones grey).
await makeBlock(pg, 100, 60, 20);
await blank();
const F0 = (await st()).v;
await cmd(pg, "Deform"); await pg.waitForTimeout(500);
await pg.selectOption('#mc-pm select[data-k="defkind"]', "freeform"); await idle(pg);
await clickAt(pg, await P(10, 5, 20)); await idle(pg);
S = await st();
const pts = await pg.evaluate(() => ({ all: document.querySelectorAll(".mc-handle.ff-pt").length, edge: document.querySelectorAll(".mc-handle.ff-pt.edge").length, hint: document.querySelector('#mc-pm [data-v="ffnone"]')?.textContent ?? "" }));
const img13 = await snap(pg, "freeform-points");
check("DF-13", /:end$/.test(S.draft?.face?.name ?? "") && pts.all === 25 && pts.edge === 16 && /Click a point/.test(pts.hint) && near(S.v, F0, 1e-3),
  "Type Freeform, a click on the top: its 5 × 5 control points appear, the border ones grey, nothing moves yet", { face: S.draft?.face, pts, v: S.v - F0 }, img13);

// DF-14: the middle point picked and typed 5 mm along the normal: the top rises round it, edges stay.
await pg.click('.mc-handle.ff-pt[data-ff="2,2"]'); await idle(pg);
const fe = await pg.$('#mc-pm input[data-k="ffn"]');
await fe.fill("5"); await fe.press("Tab"); await idle(pg);
S = await st();
const up = S.v - F0;
const img14 = await snap(pg, "freeform-raised");
check("DF-14", up > 1000 && up < 5 * 6000 && !S.bad.length && near(S.box?.max?.[2] ?? S.box?.[1]?.[2], 25, 0.6) && S.draft?.moves?.length === 1,
  "The middle point typed 5 mm along the normal: the top bulges about 5 mm there and less towards the edges", { up, box: S.box, moves: S.draft?.moves }, img14);

// DF-15: dragging the point's arrow up moves it further.
const ap = await pg.evaluate(() => { const a = window.__sv.modeller.arrows.find(x => x.key === "ffn"); if (!a) return null; const p = a.obj.position.clone().addScaledVector(a.dir, a.scale * 1.2); return [p.x, p.y, p.z]; });
let dragged = null;
if (ap) {
  const s0 = await screenOf(pg, ap);
  await pg.mouse.move(s0[0], s0[1]); await pg.mouse.down();
  for (let k = 1; k <= 6; k++) { await pg.mouse.move(s0[0], s0[1] - 8 * k); await pg.waitForTimeout(60); }
  await pg.mouse.up(); await idle(pg);
  S = await st();
  dragged = { v: S.v - F0, d: S.draft?.moves?.[0]?.d };
}
check("DF-15", !!ap && dragged && dragged.v > up && (dragged.d?.[2] ?? 0) > 5, "Dragging the point's arrow up raises it further", { ap, dragged, up });

// DF-16: Reset all points flattens the top again; then 3 mm and ✓ adds the feature.
await pg.click('#mc-pm [data-ffa="reset"]'); await idle(pg);
S = await st();
const flat = S.v - F0;
// the point stays picked after Reset (a second click on it would let it go)
if (!(await pg.$('.mc-handle.ff-pt.cur[data-ff="2,2"]'))) { await pg.click('.mc-handle.ff-pt[data-ff="2,2"]'); await idle(pg); }
const fe2 = await pg.$('#mc-pm input[data-k="ffn"]');
await fe2.fill("3"); await fe2.press("Tab"); await idle(pg);
await ok();
S = await st();
check("DF-16", near(flat, 0, 1e-3) && S.feats.at(-1)?.startsWith("deform:") && !S.bad.length && S.v - F0 > 500,
  "Reset all points puts the top back; a 3 mm point and ✓ add the Freeform Deform", { flat, feats: S.feats, bad: S.bad, v: S.v - F0 });

await finish(browser, pg);
