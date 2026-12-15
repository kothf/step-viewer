// Deform, push at a point (FR-FT-106), by hand: DF-1..8 on a 100 × 60 × 20 block.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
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

await finish(browser, pg);
