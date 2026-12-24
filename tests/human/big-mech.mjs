// Big end-to-end test, project 2 (mechanics): a steel L-bracket made by hand, a shaft in its bore, an assembly with
// mates, a motion study, a drawing, then a static and a modal study of the bracket. Every step is a click, a drag or a
// typed value; window.__sv is only read.
// Reference numbers (set before the run):
//  - bracket volume = base 120×80×10 + upright 10×80×100 − bore Ø20×10 − 2 holes Ø10×10 = 96000 + 80000 − 3141.6 − 1570.8 = 171288 mm³
//  - static: base bottom fixed, 1000 N along +X on the upright's top face (lever 100 mm above the base):
//    cantilever δ = F L³ / (3 E I), I = 80·10³/12 = 6667 mm⁴, E = 210 GPa → 0.238 mm; root bending stress 75 MPa
//    (plus a stress raiser in the inside corner). Pass: 0.20 ≤ δ ≤ 0.32 mm, reaction = 1000 N ± 1 %.
//  - modal, same support: f1 = 1.875² / (2π) · √(E I / (ρ A L⁴)) = 835 Hz (A = 800 mm², ρ = 7850). Pass: 700…950 Hz.
//  - motion: a 60 rpm motor on the shaft's concentric mate turns it 360° in 1 s.
// STOP = part|static|modal|asm|motion|drawing
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, simCmd, saveModel } from "./lib.mjs";
import { faceSpot, makePart, doc } from "./mates.mjs";
const STOP = process.env.STOP || "";
const OUTDIR = process.env.HT_OUT;
const { browser, pg } = await open("mech", process.env.Q || "");
const st = () => pg.evaluate(() => { const m = window.__sv.model, l = m.last(); return { v: l?.props?.volume ?? null, feats: m.store?.doc.features.map(f => f.type) ?? [], bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [] }; });
const ok = async () => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const num = async (k, v) => { const i = await pg.$(`#mc-pm input[data-num="${k}"]`); await i.fill(String(v)); await i.press("Enter"); await idle(pg); };
const view = async k => { await pg.mouse.move(700, 450); await pg.keyboard.press(k); await pg.waitForTimeout(900); };
const exitStop = async s => { if (STOP === s) { await finish(browser, pg); process.exit(0); } };

/** A sketch on the face under `at` (or the Top plane), `draw` adds curves, then extrude/cut with `then`. */
async function onFace(at, draw, then) {
  if (at) { await clickAt(pg, await screenOf(pg, at)); await pg.waitForTimeout(300); }
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  if (!at) await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  await draw();
  await pg.keyboard.press("Escape");
  await then();
  await ok();
  await pg.keyboard.press("Escape");
}
const rect = async (a, b) => { await pg.click('#mc-tools [data-c="sk:rect"]'); await clickAt(pg, await screenOf(pg, a)); await clickAt(pg, await screenOf(pg, b)); await pg.keyboard.press("Escape"); };
const circle = async (c, r, axis = [1, 0, 0]) => { await pg.click('#mc-tools [data-c="sk:circle"]'); await clickAt(pg, await screenOf(pg, c)); await clickAt(pg, await screenOf(pg, c.map((v, k) => v + r * axis[k]))); await pg.keyboard.press("Escape"); };
const extrude = d => async () => { await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800); await num("depth", d); };
const cutThrough = async () => { await pg.click('#mc-tools [data-c="cut"]'); await pg.waitForTimeout(800); await pg.selectOption('#mc-pm select[data-k="end"]', "through"); await idle(pg); };

// ---- M-1 the bracket
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await onFace(null, async () => {
  await pg.mouse.move(700, 480); for (let i = 0; i < 2; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(150); }
  await pg.waitForTimeout(500);
  await rect([-60, -40, 0], [60, 40, 0]);
}, extrude(10));
await view("Control+7");
// the upright on the base's top face
await onFace([20, 0, 10], async () => rect([-60, -40, 10], [-50, 40, 10]), extrude(100));
// the bore for the shaft through the upright, from its outside face
await view("Control+3");
await onFace([-60, 25, 30], async () => circle([-60, 0, 70], 10, [0, 1, 0]), cutThrough);
// two mounting holes through the base
await view("Control+7");
await onFace([30, 0, 10], async () => { await circle([20, 25, 10], 5); await circle([20, -25, 10], 5); }, cutThrough);
await view("Control+7");
const m1 = await st();
const want = 96000 + 80000 - Math.PI * 100 * 10 - 2 * Math.PI * 25 * 10;
check("M-1", m1.bad.length === 0 && Math.abs(m1.v / want - 1) < 0.002, "L-bracket by hand: base, upright on its face, Ø20 bore and two Ø10 holes cut through", { ...m1, want }, await snap(pg, "bracket"));
const bracketFile = OUTDIR ? await saveModel(pg, OUTDIR, "Bracket").catch(e => String(e)) : null;
await exitStop("part");

// ---- M-2 static study
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await simCmd(pg, "new");
await idle(pg);
const E = await pg.evaluate(() => window.__sv.model.store.doc.material?.E);
await view("Control+7");
// the bottom face from below
await pg.mouse.move(700, 450); await pg.keyboard.press("Control+6"); await pg.waitForTimeout(900);
await simCmd(pg, "fixed");
await clickAt(pg, await screenOf(pg, [40, 0, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view("Control+7");
await simCmd(pg, "force");
await clickAt(pg, await screenOf(pg, [-55, 10, 110]));
await pg.waitForTimeout(300);
const normalBox = pg.locator('#sim-pm input[data-k="normal"]');
if (await normalBox.count() && await normalBox.isChecked()) await normalBox.uncheck();
await pg.waitForTimeout(200);
await pg.click('#sim-pm [data-n="c0"]', { clickCount: 3 }); await pg.keyboard.type("1000");
await pg.click('#sim-pm [data-n="c2"]', { clickCount: 3 }); await pg.keyboard.type("0");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(250);
const loadSet = await pg.evaluate(() => document.querySelector("#sim-pm .sim-faces")?.textContent);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
if (process.env.PASSES) {
  await pg.selectOption('#sim-tree select[data-k="passes"]', process.env.PASSES); await idle(pg);
  await pg.click('#sim-tree input[data-k="tol"]', { clickCount: 3 }); await pg.keyboard.type(process.env.TOL ?? "0.2"); await pg.keyboard.press("Tab"); await idle(pg);
}
await simCmd(pg, "solve");
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const r2 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, maxU: s.maxU, maxVm: s.maxVm, passes: s.passes.map(p => [p.p, p.dofs, +(p.change ?? 0).toFixed(3), Math.round(p.ms)]), reaction: s.reactions?.[0]?.force, errors: s.errors, hot: s.hot?.slice?.(0, 3) }; });
const dTheory = 1000 * 100 ** 3 / (3 * E * 1000 * (80 * 1000 / 12));
const rx = r2.reaction ? Math.hypot(...r2.reaction) : null;
check("M-2", !r2.error && r2.maxU >= 0.20 && r2.maxU <= 0.32 && rx && Math.abs(rx / 1000 - 1) < 0.01 && !r2.hot?.some(h => h.singular && Math.abs(h.at[2] - 70) < 15),
  "Static: base fixed, 1000 N along X on the upright's top: deflection against cantilever theory, reaction balances the load, the bore's edge (a finite stress raiser) is not called singular",
  { ...r2, E, dTheory, rx, loadSet }, await snap(pg, "static"));
await exitStop("static");

// ---- M-3 modal study of the same bracket
await simCmd(pg, "newmodal");
await idle(pg);
await pg.mouse.move(700, 450); await pg.keyboard.press("Control+6"); await pg.waitForTimeout(900);
await simCmd(pg, "fixed");
await clickAt(pg, await screenOf(pg, [40, 0, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await view("Control+7");
await simCmd(pg, "solve");
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const r3 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, kind: s.kind, modes: s.modes?.slice?.(0, 6), mass: s.mass }; });
const f1 = (r3.modes ?? []).map(m => m.hz ?? m).filter(x => x > 1)[0];
check("M-3", !r3.error && f1 >= 700 && f1 <= 950, "Modal: the first bending frequency of the upright against the cantilever's 835 Hz", { ...r3, f1 }, await snap(pg, "modal"));
await exitStop("modal");

// ---- M-4 the drawing of the bracket: Standard 3 views, a section through the bore, the base's width dimensioned
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 180000 });
const drw = {
  views: () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.drw.doc().sheets[0].views))),
  annots: () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.drw.doc().sheets[0].annots ?? []))),
  pl: id => pg.evaluate(id => { const p = window.__sv.drw.placement(id); return p && { x: p.x, y: p.y, s: p.s, box: p.box }; }, id).then(p => p && { ...p, at: (u, v) => [p.x + (u - (p.box[0] + p.box[2]) / 2) * p.s, p.y + (v - (p.box[1] + p.box[3]) / 2) * p.s] }),
  sp: (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]),
  texts: () => pg.evaluate(() => window.__sv.drw.prims().filter(p => p.t === "t").map(p => p.s)),
  ready: () => pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 300000 }),
};
const cmdA = async a => {
  const tab = await pg.evaluate(a => document.querySelector(`#drw .drw-cmds [data-a="${a}"]`)?.closest("[data-cpane]")?.dataset.cpane ?? null, a);
  if (tab) await pg.click(`#drw [data-ctab="${tab}"]`);
  await pg.click(`#drw .drw-cmds [data-a="${a}"]`);
};
await cmdA("std3");
await drw.ready();
await pg.waitForTimeout(800);
const vs = await drw.views();
const top = vs.find(v => v.side && v.side[1] === -1), front = vs.find(v => !v.parent) ?? vs[0];
const pt = await drw.pl(top.id);
// a horizontal cutting line through the top view at y = 0 (through the bore), placed below the top view
await cmdA("section"); await pg.waitForTimeout(150); await pg.click('#drw .drw-cmds [data-cut="h"]');
await pg.waitForTimeout(200);
await clickAt(pg, await drw.sp(...pt.at(30, (pt.box[1] + pt.box[3]) / 2)));
await pg.waitForTimeout(600);
const place = [pt.x, pt.y - 80];
await pg.mouse.move(...(await drw.sp(place[0], place[1] + 5))); await pg.waitForTimeout(300);
await pg.mouse.move(...(await drw.sp(...place))); await pg.waitForTimeout(2000);
await clickAt(pg, await drw.sp(...place));
await drw.ready();
await pg.waitForTimeout(800);
// Smart dimension on the front view's bottom edge, placed under it
const pf = await drw.pl(front.id);
await pg.click('#drw [data-ctab="annot"]');
await pg.click('#drw .drw-cmds [data-a="dim"]');
await clickAt(pg, await drw.sp(...pf.at(pf.box[0] + 0.7 * (pf.box[2] - pf.box[0]), pf.box[1])));
await pg.waitForTimeout(300);
await clickAt(pg, await drw.sp(pf.x, pf.y - (pf.box[3] - pf.box[1]) / 2 * pf.s - 12));
await pg.waitForTimeout(600);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(800);
const v4 = await drw.views(), a4 = await drw.annots(), t4 = await drw.texts();
const sec = v4.find(v => v.kind === "section");
check("M-4", v4.length >= 4 && !!sec && t4.some(s => /SECTION\s*A\s*-\s*A/i.test(s)) && a4.some(a => a.t === "dim") && t4.some(s => /^120(\.0+)?$/.test(s.trim())),
  "Drawing: Standard 3 views, section A-A through the bore placed by clicks, the base's 120 mm dimensioned with Smart dimension",
  { views: v4.map(v => [v.id, v.kind ?? v.orient, v.letter ?? ""]), dims: a4.filter(a => a.t === "dim").length, texts: t4.filter(s => /\d/.test(s)).slice(0, 20) }, await snap(pg, "drawing"));
if (OUTDIR) await pg.evaluate(() => window.__sv.drw.doc()).then(() => {});
await pg.click('#drw [data-a="back"]').catch(() => {});
await pg.waitForTimeout(1500);
await idle(pg);
await exitStop("drawing");

// ---- M-5 the assembly: a Ø20 × 80 shaft in the bore, concentric and flush with the upright's outside face
await makePart(pg, { r: 10, depth: 80 });
await pg.locator("#doc-tabs [data-dt]").filter({ hasText: "Bracket" }).first().click();
await pg.waitForTimeout(1500); await idle(pg);
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.click("#cm-t-assembly").catch(() => {});
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForTimeout(300);
await pg.locator('#asm-menu [data-doc*="Part"]').first().click();
await pg.waitForTimeout(800);
const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
await clickAt(pg, [vp[0] + 250, vp[1] - 150]);
await pg.waitForTimeout(1500); await idle(pg);
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
const BORE = "f => (f.type === 'cylinder' || f.surface === 'cylinder') && Math.abs(f.radius - 10) < 0.2";
const OUTX = "f => f.type === 'plane' && f.normal[0] < -0.99";
// face normals of assembly parts are in world axes: after the concentric mate the shaft's start end looks along −X
const END = "f => f.type === 'plane' && f.normal[0] < -0.99";
await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
const s1 = await faceSpot(pg, 1, BORE), b1 = await faceSpot(pg, 0, BORE);
if (s1 && b1) { await clickAt(pg, s1); await pg.waitForTimeout(300); await clickAt(pg, b1); await pg.waitForTimeout(700); await pg.keyboard.press("Enter"); await pg.waitForTimeout(1500); await idle(pg); }
// the shaft's end flush with the upright's outside face (x = −60), seen from that side (Ctrl+3 = Left)
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("Control+3"); await pg.waitForTimeout(1200);
const s2 = await faceSpot(pg, 1, END), b2 = await faceSpot(pg, 0, OUTX);
if (s2 && b2) {
  await clickAt(pg, s2); await pg.waitForTimeout(300); await clickAt(pg, b2); await pg.waitForTimeout(700);
  if ((await pg.evaluate(() => document.querySelector("#asm-matebar .on")?.dataset.mbt)) !== "coincident") await pg.click('#asm-matebar [data-mbt="coincident"]').catch(() => {});
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(1500); await idle(pg);
}
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await pg.waitForTimeout(500);
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
const d5 = await doc(pg);
// the shaft's axis (its part Z) along X through (y 0, z 70); its end at x = −60
const shaft = d5.comps[1]?.tf ?? [];
const axis = [shaft[2], shaft[6], shaft[10]], o = [shaft[3], shaft[7], shaft[11]];
const onAxis = Math.abs(Math.abs(axis[0]) - 1) < 1e-3 && Math.abs(o[1]) < 1e-3 && Math.abs(o[2] - 70) < 1e-3;
const flush = Math.abs(o[0] + 60) < 1e-3 || Math.abs(o[0] + 60 + 80 * axis[0]) < 1e-3;
check("M-5", d5.mates.length === 2 && onAxis && flush, "Assembly: the shaft in the bore by a concentric mate, its end flush with the upright's outside face",
  { mates: d5.mates.map(m => m.type), axis, o, spots: [!!s1, !!b1, !!s2, !!b2] }, await snap(pg, "assembly"));

// ---- M-6 screws from the Toolbox in the base's two holes (ISO 4762 M8 × 16, a click on each hole's rim from above)
const built = n => pg.waitForFunction(k => !window.__sv.asm.building && document.querySelector("#asm-busy").hidden && window.__sv.viewer.parts.length === k, n, { timeout: 180000 }).catch(() => {});
await pg.click('#asm-tools [data-ac="fastener"]');
await pg.waitForTimeout(500);
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("Control+5"); await pg.waitForTimeout(1200);
await pg.fill('#asm-pm [data-f="q"]', "4762"); await pg.waitForTimeout(500);
await pg.click('#asm-pm [data-kind="iso4762"]'); await pg.waitForTimeout(300);
await pg.click('#asm-pm [data-size="M8"]').catch(() => {}); await pg.waitForTimeout(300);
await pg.selectOption('#asm-pm [data-f="length"]', "16").catch(() => {}); await pg.waitForTimeout(300);
for (const [k, y] of [[3, 25], [4, -25]]) { await clickAt(pg, await screenOf(pg, [25, y, 10])); await built(k); await pg.waitForTimeout(1200); }
await pg.keyboard.press("Escape");
await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
const c6 = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ name: c.name, at: [c.tf[3], c.tf[7], c.tf[11]].map(x => Math.round(x * 100) / 100) })));
const screws = c6.filter(c => /4762/.test(c.name));
check("M-6", screws.length === 2 && screws.every(c => /M8/.test(c.name) && Math.abs(c.at[0] - 20) < 0.01 && Math.abs(Math.abs(c.at[1]) - 25) < 0.01 && Math.abs(c.at[2] - 10) < 0.01),
  "Toolbox: two M8 socket head screws seated in the base's holes by a click on each rim", c6, await snap(pg, "screws"));
if (OUTDIR) await saveModel(pg, OUTDIR, "Bracket assembly").catch(e => console.log("save", String(e)));
await exitStop("asm");

// ---- M-7 motion: a 60 rpm motor on the shaft's concentric mate turns it 360° in 1 s
const shown = () => pg.evaluate(() => { const g = window.__sv.viewer.parts[1].group; g.updateMatrixWorld(true); const e = g.matrixWorld.elements; return { e: [e[0], e[1], e[2], e[4], e[5], e[6]], x: e[12], y: e[13], z: e[14] }; });
const rest = await shown();
await pg.click('#asm-tools [data-ac="motion"]');
await pg.waitForTimeout(800);
await pg.fill('#motion input[data-mo="duration"]', "1"); await pg.press('#motion input[data-mo="duration"]', "Enter"); await pg.waitForTimeout(400);
const conc = d5.mates.find(m => m.type === "concentric")?.id;
await pg.selectOption('#motion select[data-mo="add"]', `motor:${conc}`); await pg.waitForTimeout(600);
const sp = pg.locator('#motion input[data-p="speed"]');
if (await sp.count()) { await sp.fill("60"); await sp.press("Enter"); await pg.waitForTimeout(500); }
// at a quarter of the study the shaft has turned 90° about its axis; at the end it is back where it started
{ const r = await pg.locator('#motion [data-ruler]').boundingBox(); await pg.mouse.click(r.x + r.width * 0.25, r.y + r.height / 2); }
await pg.waitForTimeout(2000);
const q = await shown(), tAt = await pg.evaluate(() => window.__sv.motion?.time ?? parseFloat(document.querySelector('#motion [data-mo="time"]').textContent));
await pg.click('#motion [data-mo="end"]'); await pg.waitForTimeout(2500);
const end = await shown();
// the turn about X (the shaft's axis): angle between the shaft's local Y axis before and after
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[3] * b[3] + a[4] * b[4] + a[5] * b[5])))) * 180 / Math.PI;
const tq = ang(rest.e, q.e), te = ang(rest.e, end.e);
check("M-7", tAt > 0.1 && tAt < 0.4 && Math.abs(tq - 360 * tAt) < 2 && te < 2 && Math.hypot(end.x - rest.x, end.y - rest.y, end.z - rest.z) < 1e-3,
  "Motion: a 60 rpm motor on the concentric mate: 360°/s at a quarter of the study (ruler click), a full turn (back to the start) at 1 s, the shaft stays in the bore", { tAt, tq, te, rest, q, end }, await snap(pg, "motion"));
await finish(browser, pg);
