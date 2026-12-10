// Extrude, cut and revolve by hand: every end condition, direction 2, draft, thin, start offset, selected
// contours, separate bodies, edits, undo, and revolve options. Test ids follow
// /mnt/project-files/tests/extrude-sketch-surface-tests.md.
import { open, snap, cmd, idle, screenOf, clickAt, dblAt, check, finish, makeBlock, skTool } from "./lib.mjs";
const { browser, pg } = await open("extrude");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode(), d = window.__sv.viewer.parts[0]?.data;
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume, bodies: l?.props?.bodies, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message), mode: md.kind, focus: md.focus, draft: md.draft ? structuredClone(md.draft) : null, lo: d?.bboxMin, hi: d?.bboxMax };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const cancel = async () => { if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (key, v) => {
  await idle(pg);
  for (let k = 0; k < 3; k++) {
    const e = await pg.$(`#mc-pm input[data-num="${key}"], #mc-pm input[data-int="${key}"]`);
    if (!e) return false;
    try { await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; } catch { await pg.waitForTimeout(300); }
  }
  return false;
};
const sel = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = await pg.$(`#mc-pm input[data-k="${k}"]`); if (!e) return false; if ((await e.isChecked()) !== on) await e.click(); await idle(pg); return true; };
const near = (a, b, tol = 1) => typeof a === "number" && Math.abs(a - b) <= tol;
const r1 = v => Math.round(v * 10) / 10;
const box = S => S.lo && S.hi ? [...S.lo.map(r1), ...S.hi.map(r1)] : null;
const toasts = () => pg.$$eval(".toast", els => els.map(e => e.textContent.trim()));
const err = () => pg.$$eval("#mc-pm .pm-err", els => els.map(e => e.textContent.trim()));
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const sketchOn = async plane => {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: plane }).last().click();
  await pg.waitForTimeout(1200);
};
const sketchFace = async pt => { await clickAt(pg, pt); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200); };
const tool = t => skTool(pg, t);
const rect = async (a, b) => { await tool("rect"); await clickAt(pg, await screenOf(pg, a)); await clickAt(pg, await screenOf(pg, b)); await pg.keyboard.press("Escape"); };
const circle = async (c, e) => { await tool("circle"); await clickAt(pg, await screenOf(pg, c)); await clickAt(pg, await screenOf(pg, e)); await pg.keyboard.press("Escape"); };
const feature = async c => { await pg.click(`#mc-tools [data-c="${c}"]`).catch(() => cmd(pg, c === "extrude" ? "Extrude" : c === "cut" ? "Cut" : "Revolve")); await pg.waitForTimeout(800); await idle(pg); };
const arrowAt = (key, f = 0.8) => pg.evaluate(([k, f]) => {
  const sv = window.__sv, a = sv.modeller.arrows.find(x => !k || x.key === k);
  if (!a) return null;
  a.obj.updateMatrixWorld(true);
  const p = a.obj.position.clone().addScaledVector(a.dir, a.scale * f).project(sv.viewer.camera);
  const r = sv.viewer.renderer.domElement.getBoundingClientRect();
  return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
}, [key, f]);
const drag = async (a, b, n = 10) => {
  await pg.mouse.move(...a); await pg.waitForTimeout(80); await pg.mouse.down();
  for (let i = 1; i <= n; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); await pg.waitForTimeout(40); }
  await pg.mouse.up(); await idle(pg);
};
const rowOf = name => pg.locator("#mc-tree .ft-row", { hasText: name }).first();
const menuPick = async (name, label) => {
  const id = await pg.evaluate(n => window.__sv.model.store.doc.features.find(f => f.name === n)?.id, name);
  await pg.locator(`#mc-tree .ft-row[data-id="${id}"]`).click({ button: "right" });
  await pg.waitForTimeout(200);
  const items = await pg.$$eval("#mc-menu button", els => els.map(e => e.textContent.trim()));
  const i = items.findIndex(t => t === label || t.startsWith(label));
  if (i < 0) { await pg.keyboard.press("Escape"); return items; }
  await pg.locator("#mc-menu button").nth(i).click();
  await pg.waitForTimeout(600); await idle(pg);
  return true;
};
let S;
const V0 = 100 * 60 * 20;

// ---------- E1: blind extrude, arrow drag ----------
await newPart();
await sketchOn("Top (XY)");
await rect([-50, -30, 0], [50, 30, 0]);
await feature("extrude");
await num("depth", 20);
const a1 = await arrowAt("depth");
let d1 = (await st()).draft?.depth?.v;
if (a1) {
  const tip = await arrowAt("depth", 3);
  await drag(a1, [a1[0] + (tip[0] - a1[0]) * 1.2, a1[1] + (tip[1] - a1[1]) * 1.2]);
  d1 = (await st()).draft?.depth?.v;
}
const callout = await pg.$$eval(".mc-vcall, .mc-callout, .mc-dim", els => els.map(e => e.textContent.trim()).filter(Boolean));
const imgE1 = await snap(pg, "extrude-drag");
check("E1", !!a1 && d1 > 20.5, "dragging the orange depth arrow makes the extrude deeper, live", { arrow: !!a1, depth: d1, callout }, imgE1);
await num("depth", 20);

// E2 mid plane
await sel("end", "mid");
S = await st();
await ok();
S = await st();
check("E2", near(S.v, V0) && near(S.lo?.[2], -10, 0.05) && near(S.hi?.[2], 10, 0.05), "Mid plane: the block is centred on the sketch plane", { v: S.v, box: box(S) });

// E3 reverse direction (edit)
await menuPick(S.feats.find(f => f.startsWith("extrude")).split(":")[1], "Edit feature");
await sel("end", "blind");
await tick("flip");
await ok();
S = await st();
check("E3", near(S.v, V0) && near(S.lo?.[2], -20, 0.05) && near(S.hi?.[2], 0, 0.05), "Reverse direction: the block lies below the sketch plane", { box: box(S) });

// E4 direction 2
await menuPick(S.feats.find(f => f.startsWith("extrude")).split(":")[1], "Edit feature");
await tick("flip", false);
await tick("dir2");
await num("depth2", 7);
await ok();
S = await st();
check("E4", near(S.v, 100 * 60 * 27) && near(S.lo?.[2], -7, 0.05) && near(S.hi?.[2], 20, 0.05), "Direction 2: 20 up and 7 down in one body", { v: S.v, box: box(S), bodies: S.bodies });

// E5 draft 5° inward, direction 2 off
await menuPick(S.feats.find(f => f.startsWith("extrude")).split(":")[1], "Edit feature");
await tick("dir2", false);
await tick("draftOn");
await num("draft.angle", 5);
await ok();
S = await st();
{
  const t = 20 * Math.tan(5 * Math.PI / 180), a = 100, b = 60, a2 = a - 2 * t, b2 = b - 2 * t;
  const want = 20 / 3 * (a * b + a2 * b2 + Math.sqrt(a * b * a2 * b2));
  check("E5", near(S.v, want, 30) && !S.bad.length, "Draft 5° inward: a frustum of the right volume", { v: S.v, want: Math.round(want) });
}

// E6 thin from the closed rectangle
await menuPick(S.feats.find(f => f.startsWith("extrude")).split(":")[1], "Edit feature");
await tick("draftOn", false);
await tick("thinOn");
await num("thin.t", 2);
await ok();
S = await st();
{
  const want = (100 * 60 - 96 * 56) * 20;
  const imgE6 = await snap(pg, "thin-tube");
  check("E6", near(S.v, want, 5) && !S.bad.length, "Thin feature on a rectangle, 2 mm inside: a tube", { v: S.v, want }, imgE6);
}
await blank();

/** A w × h × d block on Top made by hand, with the end condition set to Blind (the panel remembers the last one). */
const block = async (w = 100, h = 60, d = 20) => {
  await newPart();
  await sketchOn("Top (XY)");
  await rect([-w / 2, -h / 2, 0], [w / 2, h / 2, 0]);
  await feature("extrude");
  await sel("end", "blind");
  await tick("flip", false);
  await num("depth", d);
  await ok();
};
const sketchRow = async name => { await rowOf(name).click(); await pg.waitForTimeout(200); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200); };
const lastName = async () => (await st()).feats.at(-1).split(":")[1];

// ---------- E14, E20, E16: cuts ----------
await block();
await blank();
await sketchFace(await P(20, 10, 20));
await rect([-20, -10, 20], [0, 10, 20]);
await feature("cut");
await sel("end", "blind");
await num("depth", 5);
const imgE14p = await snap(pg, "cut-preview");
await ok();
S = await st();
check("E14", near(S.v, V0 - 20 * 20 * 5) && !S.bad.length, "Cut blind 5 mm from a sketch on the top face", { v: S.v, bad: S.bad }, imgE14p);
const cut1 = await lastName();
await menuPick(cut1, "Edit feature");
await sel("end", "through");
await ok();
S = await st();
check("E20", near(S.v, V0 - 20 * 20 * 20) && !S.bad.length, "Edit the cut: Blind → Through all goes right through", { v: S.v });
await menuPick(cut1, "Edit feature");
await tick("outside");
await ok();
S = await st();
check("E16", near(S.v, 20 * 20 * 20, 2) && !S.bad.length, "Flip side to cut keeps only what is inside the profile", { v: S.v, bad: S.bad });
await blank();
const n22 = S.feats.length;
await pg.keyboard.press("Control+z"); await idle(pg);
const S22a = await st();
await pg.keyboard.press("Control+y"); await idle(pg);
const S22b = await st();
check("E22", near(S22a.v, V0 - 8000, 2) && near(S22b.v, 8000, 2) && S22b.feats.length === n22, "Ctrl+Z takes the last edit back (cut through again), Ctrl+Y redoes it", { undo: S22a.v, redo: S22b.v });
await pg.keyboard.press("Control+z"); await idle(pg);

// E15: Through all - both from a sketch on Front, through the middle of the block
await blank();
await sketchOn("Front (XZ)");
await circle([30, 0, 10], [35, 0, 10]);
await feature("cut");
await sel("end", "through2");
await ok();
S = await st();
check("E15", near(S.v, V0 - 8000 - Math.PI * 25 * 60, 15) && !S.bad.length, "Through all - both: a hole right through, both ways from the sketch plane in the middle", { v: S.v, want: Math.round(V0 - 8000 - Math.PI * 25 * 60), bad: S.bad });
const vE15 = S.v;
await blank();

// ---------- E8 to E12: up to … from a plane 40 above the base ----------
await cmd(pg, "Plane");
await pg.waitForTimeout(600);
await num("offset", 40);
await ok();
const plane1 = await lastName();
await blank();
await sketchRow(plane1);
await circle([-30, 0, 40], [-22, 0, 40]);
await feature("extrude");
await tick("flip");
await sel("end", "next");
const imgE8 = await snap(pg, "up-to-next");
await ok();
S = await st();
const cylA = Math.PI * 64;
check("E8", near(S.v, vE15 + cylA * 20, 5) && !S.bad.length && S.bodies === 1, "Up to next: a boss from a plane above stops on the block's top face", { v: S.v, want: Math.round(vE15 + cylA * 20), bad: S.bad, bodies: S.bodies }, imgE8);
const boss = await lastName();
await menuPick(boss, "Edit feature");
await sel("end", "offset");
await clickAt(pg, await P(30, 20, 20));
await idle(pg);
const f10 = (await st()).draft;
await num("upToOffset", 5);
await ok();
S = await st();
check("E10", near(S.v, vE15 + cylA * 15, 5) && !S.bad.length && S.bodies === 2, "Offset from surface: stops 5 mm short of the picked top face (a separate body)", { v: S.v, want: Math.round(vE15 + cylA * 15), upTo: f10?.upTo?.name, bad: S.bad, bodies: S.bodies });
await menuPick(boss, "Edit feature");
await sel("end", "upto");
const fo9 = (await st()).focus;
await clickAt(pg, await P(30, 20, 20));
await idle(pg);
await ok();
S = await st();
check("E9", near(S.v, vE15 + cylA * 20, 5) && !S.bad.length, "Up to face: stops on the picked top face", { v: S.v, focus: fo9, bad: S.bad });
await menuPick(boss, "Edit feature");
await sel("end", "vertex");
await clickAt(pg, await P(50, -30, 0));
await idle(pg);
const f11 = (await st()).draft;
await ok();
S = await st();
check("E11", near(S.v, vE15 + cylA * 20, 5) && !S.bad.length && near(S.lo?.[2], 0, 0.05), "Up to vertex: down to the height of the picked bottom corner (through the block)", { v: S.v, vertex: f11?.upToVertex, bad: S.bad });
await menuPick(boss, "Edit feature");
await sel("end", "body");
await clickAt(pg, await P(30, 20, 20));
await idle(pg);
await ok();
S = await st();
check("E12", near(S.v, vE15 + cylA * 20, 5) && !S.bad.length, "Up to body: stops on the block", { v: S.v, bad: S.bad });
await blank();

// E13: start offset 10, depth 15, beside the block (a body of its own)
const vB13 = S.v;
await sketchOn("Top (XY)");
await circle([62, 0, 0], [67, 0, 0]);
await feature("extrude");
await sel("end", "blind");
await sel("start", "offset");
await num("startOffset", 10);
await num("depth", 15);
await ok();
S = await st();
check("E13", near(S.v, vB13 + Math.PI * 25 * 15, 3) && S.bodies === 2 && near(S.hi?.[2], 40, 0.05), "Start from Offset 10: a pin from z = 10 to 25 beside the block", { v: S.v, want: Math.round(vB13 + Math.PI * 25 * 15), bodies: S.bodies, box: box(S) });
await blank();

// E18: merge result off on a boss standing on the top face
const nb = S.bodies;
await sketchFace(await P(30, 20, 20));
await rect([10, 10, 20], [40, 25, 20]);
await feature("extrude");
await sel("end", "blind");
await num("depth", 6);
await tick("merge", false);
await ok();
S = await st();
const bodyRows = await pg.$$eval("#mc-tree .ft-row[data-id^='body:']", els => els.length);
check("E18", S.bodies === nb + 1 && bodyRows >= nb + 1, "Merge result off: the boss is a new body, listed in the Bodies folder", { bodies: S.bodies, rows: bodyRows });
await blank();

// ---------- E17, E21, E19: selected contours, open profile, sketch dimension ----------
await newPart();
await sketchOn("Top (XY)");
await circle([0, 0, 0], [20, 0, 0]);
await circle([25, 0, 0], [45, 0, 0]);
await feature("extrude");
S = await st();
const ctFocus = S.focus;
const ct0 = await err();
// The union of the two circles is a plain profile; Selected Contours picks one region of it.
await pg.click('#mc-pm [data-focus="contours"]');
await idle(pg);
await clickAt(pg, await P(12.5, 0, 0));
await idle(pg);
await sel("end", "blind");
await num("depth", 10);
const imgE17 = await snap(pg, "contours");
await ok();
S = await st();
{
  // lens of two r = 20 circles 25 apart
  const r = 20, d = 25, lens = 2 * r * r * Math.acos(d / (2 * r)) - (d / 2) * Math.sqrt(4 * r * r - d * d);
  check("E17", near(S.v, lens * 10, 5) && !S.bad.length, "Selected contours: two overlapping circles, a click in the lens extrudes only the lens", { v: S.v, want: Math.round(lens * 10), focus: ctFocus, msg: ct0, bad: S.bad }, imgE17);
}
await blank();

await sketchOn("Front (XZ)");
await tool("line");
await clickAt(pg, await P(0, 0, 15));
await clickAt(pg, await P(30, 0, 15));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await feature("extrude");
const e21 = await err();
const t21 = await toasts();
const imgE21 = await snap(pg, "open-profile");
S = await st();
check("E21", e21.length > 0 || t21.length > 0 || !!S.draft?.thin, "Extrude of a lone open line starts with Thin on (or says why it cannot)", { panel: e21, toasts: t21, thin: S.draft?.thin }, imgE21);
// E7: the same open line becomes a wall with Thin
await tick("thinOn");
await num("thin.t", 2);
await num("depth", 10);
await ok();
S = await st();
console.log("E7 raw", JSON.stringify({ v: S.v, bad: S.bad, feats: S.feats }));
check("E7", !S.bad.length && S.bodies >= 2 && near(S.v, 3262.19 + 600, 2), "Thin from an open line: a 30 × 2 × 10 wall", { v: S.v, bodies: S.bodies, bad: S.bad });
await blank();

// E19: a dimension in the sketch drives the body
await newPart();
await sketchOn("Top (XY)");
await rect([-40, -20, 0], [40, 20, 0]);
await tool("dim");
const topE = await P(0, 20, 0);
await clickAt(pg, topE);
await clickAt(pg, [topE[0], topE[1] - 50]);
await pg.waitForTimeout(300);
let mb = await pg.$(".mod-in");
if (mb) { await mb.fill("80"); await mb.press("Enter"); await pg.waitForTimeout(300); }
await pg.keyboard.press("Escape");
await feature("extrude");
await sel("end", "blind");
await num("depth", 10);
await ok();
const v19a = (await st()).v;
await menuPick(await (async () => (await st()).feats.find(f => f.startsWith("sketch")).split(":")[1])(), "Edit sketch");
await pg.waitForTimeout(800);
const lbl = await pg.$(".sk-dim");
if (lbl) { await lbl.dblclick(); await pg.waitForTimeout(300); }
mb = await pg.$(".mod-in");
if (mb) { await mb.fill("60"); await mb.press("Enter"); await pg.waitForTimeout(300); }
await ok();
S = await st();
// One driving dimension and nothing fixed: the sketch keeps its shape and scales about the origin (1.849.0), so 80 × 40 → 60 × 30.
check("E19", near(v19a, 80 * 40 * 10, 2) && near(S.v, 60 * 30 * 10, 2), "Changing the sketch's only dimension 80 → 60 rebuilds the extrude, the rectangle scaled whole", { before: v19a, after: S.v, mode: S.mode, lbl: !!lbl });
await blank();

// ---------- R. Revolve ----------
const ringV = (a, b, h, frac = 1) => Math.PI * (b * b - a * a) * h * frac;
await newPart();
await sketchOn("Front (XZ)");
await tool("cline");
await clickAt(pg, await P(0, 0, -10));
await clickAt(pg, await P(0, 0, 50));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await rect([20, 0, 0], [30, 0, 40]);
await feature("revolve");
S = await st();
const axisOpts = await pg.$$eval('#mc-pm select[data-k="axis"] option', els => els.map(e => e.textContent.trim()));
const imgR1 = await snap(pg, "revolve-preview");
await ok();
S = await st();
check("R1", near(S.v, ringV(20, 30, 40), 20) && !S.bad.length, "Revolve a rectangle 360° about a centerline: a ring", { v: S.v, want: Math.round(ringV(20, 30, 40)), axisOpts, bad: S.bad }, imgR1);
const rev = await lastName();
await menuPick(rev, "Edit feature");
await num("angle", 90);
const h2 = await arrowAt(null);
const ang0 = (await st()).draft?.angle?.v;
let ang1 = ang0;
if (h2) { await drag(h2, [h2[0] + 40, h2[1] + 30]); ang1 = (await st()).draft?.angle?.v; }
const imgR2 = await snap(pg, "revolve-handle");
check("R2-drag", !!h2 && Math.abs(ang1 - ang0) > 0.05, "dragging the orange handle changes the revolve angle live", { ang0, ang1, handle: !!h2 }, imgR2);
await num("angle", 90);
await ok();
S = await st();
check("R2", near(S.v, ringV(20, 30, 40, 0.25), 10), "Angle 90°: a quarter ring", { v: S.v });
await menuPick(rev, "Edit feature");
await sel("rvEnd", "mid");
await ok();
S = await st();
check("R3", near(S.v, ringV(20, 30, 40, 0.25), 10) && near(S.lo?.[1], -S.hi?.[1], 0.1), "Mid plane: the quarter ring is split evenly about the sketch plane", { v: S.v, box: box(S) });
await menuPick(rev, "Edit feature");
await sel("rvEnd", "blind");
await tick("dir2");
await num("angle2", 45);
await ok();
S = await st();
check("R4", near(S.v, ringV(20, 30, 40, 3 / 8), 10), "Direction 2: 90° one way and 45° the other", { v: S.v, want: Math.round(ringV(20, 30, 40, 3 / 8)) });
await menuPick(rev, "Edit feature");
await tick("dir2", false);
await num("angle", 360);
const lineIds = await pg.$$eval('#mc-pm select[data-k="axis"] option', els => els.map(e => e.value));
await sel("axis", lineIds[1]);
S = await st();
await ok();
S = await st();
check("R7", !S.bad.length && S.v > ringV(20, 30, 40) * 0.1 && !near(S.v, ringV(20, 30, 40), 20), "picking another line as the axis in the panel turns the profile about it", { v: S.v, axis: lineIds[1], bad: S.bad });
await menuPick(rev, "Edit feature");
await sel("axis", lineIds[0]);
await ok();
await blank();

// R5: a groove cut by revolving
const vR5 = (await st()).v;
await sketchOn("Front (XZ)");
await tool("cline");
await clickAt(pg, await P(0, 0, -10));
await clickAt(pg, await P(0, 0, 50));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await rect([25, 0, 15], [35, 0, 25]);
await feature("revolve");
await sel("op", "cut");
await ok();
S = await st();
check("R5", near(S.v, vR5 - ringV(25, 30, 10), 10) && !S.bad.length, "Revolved cut: a groove round the ring", { v: S.v, want: Math.round(vR5 - ringV(25, 30, 10)), bad: S.bad });
await blank();

// R8: a profile crossing its axis
await newPart();
await sketchOn("Front (XZ)");
await tool("cline");
await clickAt(pg, await P(25, 0, -10));
await clickAt(pg, await P(25, 0, 50));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await rect([20, 0, 0], [30, 0, 40]);
await feature("revolve");
const e8 = await err();
const imgR8 = await snap(pg, "revolve-cross");
S = await st();
// Since 1.807.0 the profile is cut along the axis and both halves revolve: each half (5 wide, 40 high) sweeps the same cylinder r 5.
await ok();
S = await st();
check("R8", !e8.length && !S.bad.length && near(S.v, Math.PI * 25 * 40, 1), "a profile crossing the axis revolves both halves: one cylinder r 5 × 40", { panel: e8, bad: S.bad, v: S.v }, imgR8);
await cancel();
await blank();

// R6: thin revolve of an open line
await sketchOn("Front (XZ)");
await tool("line");
await clickAt(pg, await P(40, 0, 0));
await clickAt(pg, await P(40, 0, 30));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await tool("cline");
await clickAt(pg, await P(0, 0, -10));
await clickAt(pg, await P(0, 0, 50));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await feature("revolve");
await tick("thinOn");
await sel("thinMode", "mid");
await num("thin.t", 2);
const ax = await pg.$$eval('#mc-pm select[data-k="axis"] option', els => els.map(e => [e.value, e.textContent.trim()]));
const cl = ax.find(a => /construction/.test(a[1]));
if (cl) await sel("axis", cl[0]);
await ok();
S = await st();
check("R6", near(S.v, ringV(39, 41, 30), 10) && !S.bad.length, "Thin revolve of an open line about a centerline: a thin tube", { v: S.v, want: Math.round(ringV(39, 41, 30)), ax, bad: S.bad });

await finish(browser, pg);
