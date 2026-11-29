// Weldments by hand, round 1: structural members on a frame sketch (type/size, corner callouts, Locate profile,
// rotation/mirror, groups, weld gap, merge mitred bodies), edit + undo inside the panel, ✕ keeps the old member.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish } from "./lib.mjs";
import { state, ok, cancel, blank, num, sketchOn, rect, look, near, editRow } from "./smwlib.mjs";
const { browser, pg } = await open("weldments");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.W_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const pick = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = pg.locator(`#mc-pm input[type=checkbox][data-k="${k}"]`); if ((await e.isChecked()) !== on) await e.click(); await idle(pg); };
const draft = () => pg.evaluate(() => structuredClone(window.__sv.model.mode().draft ?? null));
const cutItems = () => pg.evaluate(() => (window.__sv.model.last()?.cutList ?? []).map(c => ({ kind: c.kind, desc: c.desc, len: c.length, qty: c.qty, a1: c.angle1, a2: c.angle2 })));
const bbox = () => pg.evaluate(() => { const d = window.__sv.model.last().data; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.positions.length; i++) { lo[i % 3] = Math.min(lo[i % 3], d.positions[i]); hi[i % 3] = Math.max(hi[i % 3], d.positions[i]); } return { lo: lo.map(x => +x.toFixed(2)), hi: hi.map(x => +x.toFixed(2)) }; });
let S;

/** Wheels the view out (as a person does) until ±r mm fits on the canvas. */
const zoomTo = async r => {
  const box = await pg.evaluate(() => { const b = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; });
  await pg.mouse.move(box[0] + box[2] / 2, box[1] + box[3] / 2);
  for (let i = 0; i < 40; i++) {
    const [a, b] = [await P(-r, -r), await P(r, r)];
    if (Math.min(a[0], b[0]) > box[0] + 20 && Math.max(a[0], b[0]) < box[0] + box[2] - 20 && Math.min(a[1], b[1]) > box[1] + 20 && Math.max(a[1], b[1]) < box[1] + box[3] - 20) return;
    await pg.mouse.wheel(0, 200); await pg.waitForTimeout(120);
  }
};
// A 600 × 400 frame on Top.
const frame = async () => {
  await newPart();
  await sketchOn(pg, "Top (XY)");
  await zoomTo(350);
  await rect(pg, [-300, -200, 0], [300, 200, 0]);
  if (process.env.WDBG) { console.log(await P(-300, -200), await P(300, 200), JSON.stringify(await pg.evaluate(() => window.__sv.model.editor()?.sketch?.ents?.length))); await snap(pg, "dbg-frame"); }
  await ok(pg); await blank(pg);
};

// ---------- W1 / W2: SHS on a rectangle, mitred corners, one body per segment; size change updates the preview ----------
if (want("member")) {
  await frame();
  await cmd(pg, "Structural Member"); await pg.waitForTimeout(600); await idle(pg);
  let d = await draft();
  const segs0 = d?.segs?.length;
  await pick("wsize", "50x50x4"); await pg.waitForTimeout(300); await idle(pg);
  S = await state(pg);
  const v50 = S.v, b50 = S.bodies;
  await pick("wsize", "60x60x5"); await idle(pg);
  S = await state(pg);
  const v60 = S.v;
  check("W2", v60 > v50 * 1.1 && b50 === 4, "member size changed in the panel: the preview follows before ✓", { v50, v60, b50 });
  await pick("wsize", "50x50x4");
  await ok(pg); await blank(pg);
  S = await state(pg);
  // A mitred 600 × 400 frame of SHS 50 on the centre line: outer 650 × 450, each piece's outer length.
  const items = await cutItems();
  check("W1", segs0 === 4 && S.bodies === 4 && !S.bad.length && items.length === 2 && items.every(i => i.qty === 2), "SHS on a 600 × 400 rectangle: 4 segments, mitred, one body each; cut list 2 lengths × 2", { segs0, bodies: S.bodies, items, bad: S.bad }, await snap(pg, "frame"));

  // ---------- W3: corner callout in the view → menu → End butt 1; the corner keeps it when the member's treatment changes ----------
  await editRow(pg, "Structural Member1", true);
  await pg.waitForTimeout(500);
  const calls = await pg.$$("#mc-layer .wld-corner");
  let own = null, kept = null, bodies = null;
  if (calls.length) {
    const key = await calls[0].getAttribute("data-corner");
    await calls[0].click(); await pg.waitForTimeout(300);
    await pg.locator("#mc-menu button", { hasText: "End butt 1" }).first().click();
    await idle(pg);
    own = (await draft())?.corners?.[key];
    await pick("corner", "butt2");
    kept = (await draft())?.corners?.[key];
    const cls = await pg.$eval(`#mc-layer .wld-corner[data-corner="${key}"]`, e => e.className).catch(() => "");
    bodies = (await state(pg)).bodies;
    check("W3", calls.length === 4 && own === "butt1" && kept === "butt1" && cls.includes("own") && bodies === 4, "corner callout in the view: click → End butt 1; it keeps its own treatment when the member's changes", { n: calls.length, own, kept, cls, bodies }, await snap(pg, "corner-callout"));
    await pick("corner", "miter");
  } else check("W3", false, "corner callouts shown while the member is open", { n: 0 }, await snap(pg, "corner-callout"));

  // ---------- W4: Locate profile: click a profile point in the view ----------
  await pg.click('#mc-pm [data-focus="wlocate"]'); await pg.waitForTimeout(800);
  const dots = await pg.$$eval("#mc-layer .wld-pierce", els => els.map(e => ({ k: e.dataset.pierce, cur: e.classList.contains("cur") })));
  const tl = await pg.$('#mc-layer .wld-pierce[data-pierce="tl"]');
  if (tl) { await tl.click(); await idle(pg); }
  d = await draft();
  const img4 = await snap(pg, "locate");
  check("W4", dots.length >= 9 && d?.anchor === "tl" && !(await pg.$("#mc-layer .wld-pierce")), "Locate profile: the profile's points shown, a click puts the top left corner on the path", { dots: dots.map(x => x.k), anchor: d?.anchor }, img4);

  // ---------- W5: rotation angle, mirror ----------
  await pick("anchor", "c");
  S = await state(pg); const vc = S.v;
  await num(pg, "angle", 45);
  S = await state(pg); const bad45 = S.bad, b45 = await bbox(), h45 = b45.hi[2] - b45.lo[2];
  await num(pg, "angle", 0);
  await pick("anchor", "tl");
  await tick("mirror", true);
  const dm = await draft();
  S = await state(pg);
  // SHS 50 turned 45°: the height is the diagonal less what the 8 mm outer corner radii take off (64.08).
  check("W5", near(h45, 50 * Math.SQRT2 - 2 * 8 * (Math.SQRT2 - 1), 0.5) && !bad45.length && dm?.mirror === true && !S.bad.length, "rotation angle 45° changes the mitred bodies; Mirror profile ticks on", { h45, mirror: dm?.mirror, bad: S.bad }, await snap(pg, "rot-mirror"));
  await tick("mirror", false); await pick("anchor", "c");

  // ---------- W8: weld gap at mitred corners ----------
  S = await state(pg); const v0 = S.v;
  await tick("wGap", true);
  await num(pg, "gap", 3);
  S = await state(pg);
  const vg = S.v;
  // 8 mitre cuts, each 1.5 mm back along the mitre normal: the frame loses about 8 × 1.5 × section area (≈ 736 mm²).
  check("W8", vg < v0 && near(v0 - vg, 8 * 1.5 * Math.SQRT2 * 736, 0.35 * 8 * 1.5 * Math.SQRT2 * 736) && S.bodies === 4, "Weld gap 3 at mitred corners: each mitre moved back 1.5 mm", { v0, vg, lost: v0 - vg, bodies: S.bodies }, await snap(pg, "gap"));
  await tick("wGap", false);

  // ---------- W9: merge miter trimmed bodies ----------
  await tick("wMergeMiter", true);
  S = await state(pg);
  check("W9", S.bodies === 1 && !S.bad.length, "Merge miter trimmed bodies: the frame is one body", { bodies: S.bodies, bad: S.bad }, await snap(pg, "merge"));
  await tick("wMergeMiter", false);

  // ---------- W21: undo inside the panel, ✕ keeps the old member ----------
  await pick("wsize", "80x80x5");
  const before = (await draft())?.size;
  await pg.keyboard.press("Control+z"); await idle(pg);
  const after = (await draft())?.size;
  await pick("wsize", "100x100x8");
  await cancel(pg); await blank(pg);
  S = await state(pg);
  const docSize = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "member")?.size);
  check("W21", before === "80x80x5" && after !== "80x80x5" && docSize === "50x50x4" && near(S.v, v0, 1) && S.mode === "none", "undo inside the member panel steps the size back; ✕ keeps the member as it was", { before, after, docSize, v: S.v, v0 }, await snap(pg, "cancel"));

  // ---------- W6: member groups: two segments in a second group with their own position ----------
  await editRow(pg, "Structural Member1", true);
  const ents = (await draft())?.segs?.map(s => s.ent) ?? [];
  if (ents.length) await pick(`wgroup:${ents[0]}`, "new");
  d = await draft();
  const g = d?.groups?.length;
  if (g) await pick("wganchor:0", "b");
  d = await draft();
  S = await state(pg);
  const vgrp = S.v;
  await ok(pg); await blank(pg);
  S = await state(pg);
  check("W6", g === 1 && d?.groups?.[0]?.anchor === "b" && d.groups[0].ents.length === 1 && !S.bad.length && S.bodies === 4, "a second group with its own profile position (Bottom centre)", { groups: d?.groups, bad: S.bad, bodies: S.bodies, vgrp }, await snap(pg, "groups"));
}

await finish(browser, pg);
