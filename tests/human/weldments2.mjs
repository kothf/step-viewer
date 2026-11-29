// Weldments by hand, round 2: Trim/Extend (face, two boundary bodies, end miter), end cap + thickness arrow,
// gusset + leg arrows, fillet beads (both sides, unequal, intermittent, symbols).
import { open, snap, cmd, idle, screenOf, clickAt, check, finish } from "./lib.mjs";
import { state, ok, blank, num, sketchOn, polyline, rect, look, arrows, drag, near, editRow } from "./smwlib.mjs";
const { browser, pg } = await open("weldments2");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.W_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
const pick = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = pg.locator(`#mc-pm input[type=checkbox][data-k="${k}"]`); if ((await e.isChecked()) !== on) await e.click(); await idle(pg); };
const draft = () => pg.evaluate(() => structuredClone(window.__sv.model.mode().draft ?? null));
const cutItems = () => pg.evaluate(() => (window.__sv.model.last()?.cutList ?? []).map(c => ({ kind: c.kind, desc: c.desc, len: c.length && +c.length.toFixed(2), qty: c.qty, a1: c.angle1, a2: c.angle2, plate: c.plate })));
const zoomTo = async r => {
  const box = await pg.evaluate(() => { const b = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
  await pg.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2);
  for (let i = 0; i < 40; i++) {
    const [a, b] = [await P(-r, -r), await P(r, r)];
    if (Math.min(a[0], b[0]) > box[0] + 20 && Math.max(a[0], b[0]) < box[0] + box[2] - 20 && Math.min(a[1], b[1]) > box[1] + 20 && Math.max(a[1], b[1]) < box[1] + box[3] - 20) return;
    await pg.mouse.wheel(0, 200); await pg.waitForTimeout(120);
  }
};
let S;

// The part: a 600 × 400 SHS 50 frame on Top, two cross rails (sketch 2), and an L of two members (sketch 3) beside it.
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
await sketchOn(pg, "Top (XY)");
await zoomTo(850);
await rect(pg, [-300, -200, 0], [300, 200, 0]);
await ok(pg); await blank(pg);
await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
await pick("wsize", "50x50x4");
await ok(pg); await blank(pg);
await sketchOn(pg, "Top (XY)");
await zoomTo(850);
await polyline(pg, [[0, -200, 0], [0, 200, 0]]);
await polyline(pg, [[150, -200, 0], [150, 200, 0]]);
await ok(pg); await blank(pg);
await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
await pick("wsize", "50x50x4");
await ok(pg); await blank(pg);
S = await state(pg);
const base = { bodies: S.bodies, v: S.v };
check("W-setup", S.bodies === 6 && !S.bad.length, "frame + two cross rails: 6 bodies", { ...base, bad: S.bad, feats: S.feats }, await snap(pg, "setup"));
const lenOf = async x => pg.evaluate(x => {
  // Length along Y of the body whose box sits around x (cross rails run along Y).
  const l = window.__sv.model.last(); const d = l.data; let lo = 1e9, hi = -1e9;
  for (let i = 0; i < d.positions.length; i += 3) if (Math.abs(d.positions[i] - x) < 26) { lo = Math.min(lo, d.positions[i + 1]); hi = Math.max(hi, d.positions[i + 1]); }
  return [lo, hi];
}, x).then(([lo, hi]) => { if (process.env.WDBG) console.log("len", x, lo, hi); return +(hi - lo).toFixed(2); });
const endsOf = x => pg.evaluate(x => {
  const d = window.__sv.model.last().data; let lo = 1e9, hi = -1e9;
  for (let i = 0; i < d.positions.length; i += 3) if (Math.abs(d.positions[i] - x) < 26) { lo = Math.min(lo, d.positions[i + 1]); hi = Math.max(hi, d.positions[i + 1]); }
  return [+lo.toFixed(2), +hi.toFixed(2)];
}, x);

// ---------- W10: Trim/Extend to a face: the x = 150 rail stops at the front rail's inside face ----------
if (want("face")) {
  // The rails' ends snapped onto the frame's edges while sketching (as they do for a person): read them first.
  const was = await endsOf(150);
  await look(pg, [0.3, 1, 0.8]);
  await cmd(pg, "Trim/Extend"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(150, 0, 25)); await idle(pg);
  const d1 = await draft();
  await pg.click('#mc-pm [data-focus="wbound"]');
  await clickAt(pg, await P(80, -175, 0)); await idle(pg);
  const d2 = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  const now = await endsOf(150);
  check("W10", d1?.bodies?.length === 1 && !!d2?.boundary && !S.bad.length && near(now[0], -175, 0.05) && near(now[1], was[1], 0.05), "Trim/Extend to a face: the rail at x = 150 stops at the front rail's inside face (y = -175), its other end stays", { bodies: d1?.bodies, boundary: d2?.boundary, was, now, bad: S.bad }, await snap(pg, "trim-face"));
}

// ---------- W11: Trim/Extend Body with two boundary bodies: the x = 0 rail stops at both long rails ----------
if (want("body")) {
  await look(pg, [0.3, -0.6, 1]);
  await cmd(pg, "Trim/Extend"); await pg.waitForTimeout(500);
  await pick("wkind", "body");
  await pg.click('#mc-pm [data-focus="wbodies"]').catch(() => {});
  await clickAt(pg, await P(0, 0, 25)); await idle(pg);
  await pg.click('#mc-pm [data-focus="wbound"]').catch(() => {});
  await clickAt(pg, await P(-150, -200, 25)); await idle(pg);
  await clickAt(pg, await P(-150, 200, 25)); await idle(pg);
  const d = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  const l0 = await lenOf(0);
  // Body trim follows the boundary's shape: the end hugs the long rails' 8 mm outer corner radii (350 + 2 × 8).
  check("W11", d?.bodies?.length === 1 && !!d?.boundary && d?.more?.length === 1 && !S.bad.length && near(l0, 366, 0.5), "Trim/Extend Body with both long rails picked: the middle rail stops at both, its ends following their rounded corners", { bodies: d?.bodies, boundary: d?.boundary, more: d?.more, l0, bad: S.bad }, await snap(pg, "trim-body"));
  await editRow(pg, "Trim/Extend2", true);
  await pick("wplanar", "1");
  await ok(pg); await blank(pg);
  S = await state(pg);
  const lp = await lenOf(0);
  check("W11b", near(lp, 350, 0.5) && !S.bad.length, "the same trim as Planar trim: square ends at the rails' faces (350)", { lp, bad: S.bad }, await snap(pg, "trim-planar"));
}

// ---------- The L beside the frame: two members of one sketch, joined by Trim/Extend End miter ----------
const memberAt = async (x, y) => pg.evaluate(([x, y]) => {
  const l = window.__sv.model.last(); return (l.cutList ?? []).filter(c => c.kind === "member").map(c => ({ len: +c.length.toFixed(2), a1: c.angle1, a2: c.angle2 }));
}, [x, y]);
if (want("miter") || want("cap") || want("gusset") || want("bead")) {
  await sketchOn(pg, "Top (XY)");
  await zoomTo(850);
  await polyline(pg, [[450, -200, 0], [450, 150, 0]]);
  await polyline(pg, [[500, 200, 0], [800, 200, 0]]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  await pick("wsize", "50x50x4");
  await ok(pg); await blank(pg);
  S = await state(pg);
  const n0 = S.bodies;
  // W12: End miter: click the upright, then the other member.
  await look(pg, [0.3, -0.3, 1]);
  await cmd(pg, "Trim/Extend"); await pg.waitForTimeout(500);
  await pick("wkind", "mitre");
  await clickAt(pg, await P(450, 0, 25)); await idle(pg);
  const dA = await draft();
  await clickAt(pg, await P(650, 200, 25)); await idle(pg);
  const dB = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  const items = (await cutItems()).filter(c => c.kind === "member");
  const mit = items.filter(c => c.a1 === 45 || c.a2 === 45);
  const [ax, ay] = await endsOf(450);
  check("W12", dA?.bodies?.length === 1 && !!dB?.boundary && !S.bad.length && S.bodies === n0 && near(ay, 225, 0.05), "Trim/Extend End miter: the upright and the other member both run to the corner and meet on a 45° cut", { boundary: !!dB?.boundary, ends: [ax, ay], items, bad: S.bad }, await snap(pg, "end-miter"));
}

// ---------- W14: end cap on the upright's open end; the thickness arrow drags ----------
if (want("cap") || want("gusset") || want("bead")) {
  S = await state(pg); const v0 = S.v;
  await look(pg, [0.4, -1, 0.5]);
  await cmd(pg, "End Cap"); await pg.waitForTimeout(500);
  // A click into the tube's hole lands on the inner wall: refused, nothing picked.
  await clickAt(pg, await P(450, -200, 0)); await idle(pg);
  const inner = (await draft())?.faces?.length ?? 0;
  // The end face itself: the tube's top wall, 2 mm in from the outside.
  await clickAt(pg, await P(450, -200, 23)); await idle(pg);
  const d = await draft();
  S = await state(pg); const v5 = S.v;
  const A = await arrows(pg, 6);
  const th = A.find(a => a.key === "thickness");
  const img = await snap(pg, "endcap-arrow");
  if (th) await drag(pg, th.from, th.to);
  const dragged = (await draft())?.thickness?.v;
  await ok(pg); await blank(pg);
  S = await state(pg);
  const capItem = (await cutItems()).find(c => c.kind === "plate");
  check("W14", inner === 0 && d?.faces?.length === 1 && near(v5 - v0, 50 * 50 * 5, 50 * 50 * 5 * 0.1) && th && dragged > 7 && dragged < 16 && !S.bad.length, "End cap on the open end (outward, 5 mm, 50 × 50); the thickness arrow drags it", { inner, faces: d?.faces?.length, name: d?.faces?.[0]?.name, added: v5 - v0, arrows: A.map(a => a.key), dragged, capItem, bad: S.bad }, img);
}

// ---------- W15: gusset in the L's inside corner; the leg arrows drag ----------
if (want("gusset") || want("bead")) {
  await look(pg, [1, -1, 0.9]);
  await cmd(pg, "Gusset"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(475, 100, 0)); await idle(pg);
  await clickAt(pg, await P(560, 175, 0)); await idle(pg);
  const d = await draft();
  S = await state(pg);
  const A = await arrows(pg, 20);
  const img = await snap(pg, "gusset-arrows");
  const a1 = A.find(a => a.key === "d1");
  if (a1) await drag(pg, a1.from, a1.to);
  const d1 = (await draft())?.d1?.v;
  await ok(pg); await blank(pg);
  S = await state(pg);
  check("W15", !!d?.face1 && !!d?.face2 && A.some(a => a.key === "d1") && A.some(a => a.key === "d2") && d1 > 60 && d1 < 85 && !S.bad.length, "Gusset between the two inside faces; leg arrows d1/d2 shown, d1 dragged from 50", { face1: !!d?.face1, face2: !!d?.face2, arrows: A.map(a => a.key), d1, bad: S.bad }, img);
}

// ---------- W16 / W17: fillet beads: gusset to upright, both sides, unequal legs, weld symbol; intermittent staggered ----------
if (want("bead")) {
  await look(pg, [1, -1, 0.9]);
  S = await state(pg); const v0 = S.v;
  await cmd(pg, "Fillet Bead"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(490, 165, 2.5)); await idle(pg);
  await pg.click('#mc-pm [data-focus="wf2"]').catch(() => {});
  await clickAt(pg, await P(475, 100, 10)); await idle(pg);
  const d = await draft();
  S = await state(pg); const vb = S.v;
  await tick("wBoth", true);
  S = await state(pg); const vboth = S.v;
  await tick("wEqual", false);
  await num(pg, "size2", 6);
  S = await state(pg); const vun = S.v;
  await tick("wAround", true);
  await ok(pg); await blank(pg);
  S = await state(pg);
  const sym = await pg.$$eval("#mc-layer .wld-sym", els => els.map(e => e.textContent));
  const img = await snap(pg, "bead");
  check("W16", d?.faces1?.length === 1 && d?.faces2?.length === 1 && vb > v0 && vboth > vb * 1.0 + (vb - v0) * 0.5 && vun > vboth && !S.bad.length && sym.length >= 1, "Fillet bead gusset ↔ upright: both sides adds the underside, 4 × 6 legs grow it, weld symbol shown", { v0, vb, vboth, vun, sym, bad: S.bad }, img);
  // W17: intermittent staggered on the same bead.
  await editRow(pg, "Fillet Bead1", true);
  await tick("wInter", true);
  await num(pg, "inter.len", 10); await num(pg, "inter.pitch", 20);
  await tick("wStagger", true);
  S = await state(pg); const vi = S.v;
  const di = await draft();
  await ok(pg); await blank(pg);
  S = await state(pg);
  const bead = (await cutItems()).find(c => c.kind === "bead");
  check("W17", di?.inter?.len?.v === 10 && di?.inter?.stagger && vi < vun && vi > v0 && !S.bad.length, "intermittent staggered bead (10 every 20): less weld than continuous", { inter: di?.inter, vi, vun, bead, bad: S.bad }, await snap(pg, "bead-inter"));
}

await finish(browser, pg);
