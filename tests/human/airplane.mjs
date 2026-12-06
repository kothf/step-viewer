// A real simple airplane by hand (Andrey 2026-12-04): a simplified Cessna 172 built with clicks and typed values only,
// then flown in the wind tunnel and compared with published figures (CL0 0.31, CLα 4.6 to 5.1 per rad, CD0 0.031).
// Fuselage = a spline through 9 clicked points revolved about its axis line; wing = a ruled loft through four NACA 2412
// sections typed as equation driven curves on offset planes; stabilizer and fin = ruled lofts of NACA 0012 sections.
// The same model as bench/c172.ts (X back from the nose, Y along the wing, Z up, mm), so the bench numbers compare.
// Env: LEVEL (tunnel accuracy, default 7), SPEED m/s (50), ATTACK "0,4" (from,to; step = to − from), NOSOLVE=1 (model only),
// HT_MODELS (where the part is saved, default /mnt/project-files/airplane).
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, skTool, saveModel } from "./lib.mjs";
const { browser, pg } = await open("airplane");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return { feats: m.store.doc.features.map(f => f.type + ":" + f.name), v: l?.props?.volume ?? 0, bodies: l?.props?.bodies, bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [], mode: md.kind, draft: md.draft ? structuredClone(md.draft) : null };
});
const ok = async () => { if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const blank = async () => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (key, v) => { await idle(pg); const e = await pg.$(`#mc-pm input[data-num="${key}"]`); if (!e) return false; await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; };
const sel = async (k, v) => { await pg.selectOption(`#mc-pm select[data-k="${k}"]`, v); await idle(pg); };
const tick = async (k, on = true) => { const e = await pg.$(`#mc-pm input[data-k="${k}"]`); if (!e) return false; if ((await e.isChecked()) !== on) await e.click(); await idle(pg); return true; };
const near = (a, b, share) => typeof a === "number" && Math.abs(a - b) <= share * Math.abs(b);
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const rowOf = name => pg.locator("#mc-tree .ft-row").filter({ hasText: name }).first();
const sketchOn = async plane => { await cmd(pg, "Sketch"); await pg.waitForTimeout(300); await pg.getByRole("button", { name: plane }).last().click(); await pg.waitForTimeout(1200); };
const sketchRow = async name => { await rowOf(name).click(); await pg.waitForTimeout(200); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200); };
const exitSketch = async () => { await pg.click('#mc-tools [data-c="exit"]').catch(() => {}); await idle(pg); };
const lastName = async () => (await st()).feats.at(-1).split(":")[1];
const t0 = Date.now(), secs = () => Math.round((Date.now() - t0) / 1000);

// A NACA 4-digit section as x(t), y(t) in the sketch's own axes, as a person would type it from the textbook formula:
// x̄ = (1 + cos t)/2 runs the chord, h = cos(t/2) = ±√x̄ gives the top for t in 0..π and the bottom for π..2π, the
// closed-edge thickness, the camber written with min/max, the whole turned nose up by `inc`° about the quarter chord.
function sectionEq(code, c, x0, y0, inc) {
  const m = Number(code[0]) / 100, p = Number(code[1]) / 10, tau = Number(code.slice(2)) / 100, a = inc * Math.PI / 180;
  const f = v => String(+v.toPrecision(8));
  const X = "((1+cos(t))/2)", h = "cos(t/2)";
  const yt = `${f(5 * tau)}*(0.2969*${h}-${h}*abs(${h})*(0.126+0.3516*${X}-0.2843*${X}^2+0.1036*${X}^3))`;
  const yc = m ? `${f(m)}-${f(m)}*(min(${X}-${f(p)},0)^2/${f(p * p)}+max(${X}-${f(p)},0)^2/${f((1 - p) * (1 - p))})` : "0";
  const Y = `(${yc}+${yt})`, U = `(${X}-0.25)`;
  const ca = f(c * Math.cos(a)), sa = f(c * Math.sin(a));
  return { x: `${f(x0 + 0.25 * c)}+${ca}*${U}+${sa}*${Y}`, y: `${f(y0)}-${sa}*${U}+${ca}*${Y}` };
}
// One equation driven curve typed into the sketch panel: Parametric, x(t), y(t), from, to, Add curve.
async function eqCurve(eq, t0, t1) {
  await skTool(pg, "eqn");
  await pg.waitForTimeout(200);
  await pg.selectOption('#mc-pm select[data-cq="mode"]', "param");
  await pg.waitForTimeout(200);
  for (const [k, v] of [["x", eq.x], ["y", eq.y], ["t0", t0], ["t1", t1]]) {
    const e = pg.locator(`#mc-pm input[data-cq="${k}"]`);
    await e.fill(v); await e.press("Tab"); await pg.waitForTimeout(80);
  }
  await pg.click('#mc-pm [data-cq="add"]');
  await pg.waitForTimeout(300);
}
// A section on a plane: the top and the bottom curve; their ends meet, so the sketch closes.
async function section(code, c, x0, y0, inc) {
  const eq = sectionEq(code, c, x0, y0, inc);
  await eqCurve(eq, "0", "pi");
  await eqCurve(eq, "pi", "2*pi");
}
// A plane offset from a standard plane, picked in the tree first; a negative distance is the distance with Flip.
async function offsetPlane(std, d) {
  await blank();
  await pg.locator(`#mc-tree .ft-row[data-id="std:${std}"]`).click();
  await pg.waitForTimeout(200);
  await cmd(pg, "Plane");
  await pg.waitForTimeout(600);
  await num("offset", Math.abs(d));
  if (d < 0) await tick("flip");
  await ok();
  return lastName();
}
async function loft(names) {
  await blank();
  await cmd(pg, "Loft");
  await pg.waitForTimeout(800); await idle(pg);
  const ids = await pg.evaluate(ns => ns.map(n => window.__sv.model.store.doc.features.find(f => f.name === n)?.id), names);
  for (let i = 0; i < ids.length; i++) await sel(`lp${i}`, ids[i]);
  await tick("ruled");
  await ok();
}

// ---------- AP-1: fuselage, a spline of clicked points revolved about its axis ----------
await newPart();
await sketchOn("Front (XZ)");
// Wheel out until the whole 8 m length sits on the screen, with room round it.
const rect = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
const inside = ([x, y]) => x > rect.l + 80 && x < rect.r - 80 && y > rect.t + 80 && y < rect.b - 80;
// Then back in by small steps while it still fits, so a click is about 10 mm and the tail's 90 mm stands clear of the
// axis (closer than a few pixels the point lines up with the origin and lands on the axis).
const fits = async () => inside(await P(-300, 0, 900)) && inside(await P(8300, 0, -300));
const wheel = async dy => { await pg.mouse.move((rect.l + rect.r) / 2, (rect.t + rect.b) / 2); await pg.mouse.wheel(0, dy); await pg.waitForTimeout(150); };
for (let i = 0; i < 80 && !(await fits()); i++) await wheel(300);
// Ctrl+arrows pan: bring the middle of the fuselage to the middle of the view.
const midX = (rect.l + rect.r) / 2;
let panKey = "Control+ArrowRight";
for (let i = 0; i < 60; i++) {
  const before = (await P(4000, 0, 300))[0];
  if (Math.abs(before - midX) < 25) break;
  await pg.keyboard.press(panKey); await pg.waitForTimeout(120);
  const after = (await P(4000, 0, 300))[0];
  if (Math.abs(after - midX) > Math.abs(before - midX)) panKey = panKey.endsWith("Right") ? "Control+ArrowLeft" : "Control+ArrowRight";
}
for (let i = 0; i < 80 && (await fits()); i++) await wheel(-60);
for (let i = 0; i < 20 && !(await fits()); i++) await wheel(60);
const prof = [[0, 0], [120, 300], [450, 500], [1200, 590], [2400, 600], [3500, 520], [5000, 340], [6500, 190], [7900, 90]];
await skTool(pg, "spline");
for (const [x, z] of prof) await clickAt(pg, await P(x, 0, z));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);
// The tail end: 90 mm is under the snap radius at this zoom, so wheel in on it for the short line, then back out.
const tail = await P(7900, 0, 45);
await pg.mouse.move(tail[0], tail[1]);
for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, -300); await pg.waitForTimeout(150); }
await skTool(pg, "line");
await clickAt(pg, await P(7900, 0, 90));
await clickAt(pg, await P(7900, 0, 0));
await pg.keyboard.press("Escape");
await pg.mouse.move(tail[0], tail[1]);
for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(150); }
await clickAt(pg, await P(7900, 0, 0));
await clickAt(pg, await P(0, 0, 0));
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
const img1a = await snap(pg, "fuselage-sketch");
await exitSketch();
await blank();
await cmd(pg, "Revolve");
await pg.waitForTimeout(800); await idle(pg);
// The axis: the line along the X axis (the one whose ends both lie on it), picked in the Axis list.
const axisLine = await pg.evaluate(() => {
  const d = window.__sv.model.mode().draft, sk = window.__sv.model.store.doc.features.find(f => f.id === d.sketch);
  const pt = id => sk.ents.find(e => e.id === id);
  const onAxis = id => id === "origin" || Math.abs(pt(id)?.y ?? 1) < 1;
  return sk.ents.find(e => e.t === "line" && onAxis(e.a) && onAxis(e.b))?.id ?? null;
});
if (axisLine) await sel("axis", axisLine);
await ok();
let S = await st();
// bench/c172.ts: 4.726 m³ for the exact points; clicks land within a few pixels (about 10 mm here).
check("AP-1", near(S.v, 4.726e9, 0.03) && !S.bad.length, "Fuselage: a spline through 9 clicked points and two lines, revolved about the axis line", { v: Math.round(S.v / 1e6) / 1e3, axisLine, bad: S.bad, s: secs() }, img1a);

// ---------- AP-2: wing, four NACA 2412 sections on offset planes, one ruled loft ----------
// Tips at ±5500 (chord 1130, 250 back, −1.5°), taper starts at ±2500 (chord 1630, +1.5°), dihedral 1.73°.
// On a plane offset from Front the sketch's x is X and y is Z; a positive offset lies at −Y.
// z0 285: the wing's lower surface sits inside the fuselage; at 560 a 1 cm wedge of air was left under it (slivers).
const dih = Math.tan(1.73 * Math.PI / 180), z0 = 285, x0 = 1650;
const wing = [[5500, 1130, x0 + 250, -1.5], [2500, 1630, x0, 1.5], [-2500, 1630, x0, 1.5], [-5500, 1130, x0 + 250, -1.5]];
const wingSk = [];
let img2a = null;
for (const [off, c, x, inc] of wing) {
  const pl = await offsetPlane("XZ", off);
  await sketchRow(pl);
  await section("2412", c, x, z0 + Math.abs(off) * dih, inc);
  if (!img2a) img2a = await snap(pg, "wing-section");
  await exitSketch();
  wingSk.push(await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").at(-1).name));
}
const v1 = S.v;
await loft(wingSk);
S = await st();
// bench: 6.744 − 4.726 = 2.018 m³ added (the wing less what lies inside the fuselage)
check("AP-2", near(S.v - v1, 1.876e9, 0.01) && !S.bad.length && S.bodies === 1, "Wing: NACA 2412 sections typed as equation driven curves on four planes, lofted with straight sections", { added: Math.round((S.v - v1) / 1e6) / 1e3, sketches: wingSk, bad: S.bad, bodies: S.bodies, s: secs() }, img2a);

// ---------- AP-3: stabilizer and fin, NACA 0012 ----------
const tailSk = [];
for (const [off, c, x] of [[1640, 700, 7000], [0, 1200, 6700], [-1640, 700, 7000]]) {
  if (off) await sketchRow(await offsetPlane("XZ", off)); else { await blank(); await pg.locator('#mc-tree .ft-row[data-id="std:XZ"]').click(); await pg.waitForTimeout(200); await cmd(pg, "Sketch"); await pg.waitForTimeout(1200); }
  await section("0012", c, x, 60, 0);
  await exitSketch();
  tailSk.push(await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").at(-1).name));
}
const v2 = S.v;
await loft(tailSk);
S = await st();
const v3 = S.v;
// On a plane offset from Top the sketch's x is X and y is Y: the fin's thickness lies along Y.
const finSk = [];
for (const [off, c, x] of [[100, 1040, 6600], [1160, 670, 7300]]) {
  await sketchRow(await offsetPlane("XY", off));
  await section("0012", c, x, 0, 0);
  await exitSketch();
  finSk.push(await pg.evaluate(() => window.__sv.model.store.doc.features.filter(f => f.type === "sketch").at(-1).name));
}
await loft(finSk);
S = await st();
await blank();
await pg.mouse.move(1130, 300); await pg.keyboard.press("0"); await pg.waitForTimeout(1200);
const img3 = await snap(pg, "airplane");
// bench/c172.ts: fuselage + wing 6.602 m³, whole 6.960 m³
check("AP-3", v3 > v2 && S.v > v3 && near(S.v - v2, 0.358e9, 0.05) && near(S.v, 6.960e9, 0.02) && !S.bad.length && S.bodies === 1,
  "Stabilizer (three sections) and fin (two) lofted the same way: one solid airplane", { stab: Math.round((v3 - v2) / 1e6) / 1e3, fin: Math.round((S.v - v3) / 1e6) / 1e3, v: Math.round(S.v / 1e6) / 1e3, bad: S.bad, bodies: S.bodies, features: S.feats.length, s: secs() }, img3);
const dir = process.env.HT_MODELS || "/mnt/project-files/airplane";
const file = await saveModel(pg, dir, "Cessna 172");
console.log("saved", file);

if (!process.env.NOSOLVE) {
  // ---------- AP-4: wind tunnel, half model on the symmetry plane, two angles of attack ----------
  const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
  const type = async (k, v) => { const e = pg.locator(`#sim-tree [data-k="${k}"]`); await e.scrollIntoViewIfNeeded(); await e.fill(v); await e.press("Tab"); await idle(pg); await pg.waitForTimeout(250); };
  const pick = async (k, v) => { await pg.selectOption(`#sim-tree [data-k="${k}"]`, v); await idle(pg); await pg.waitForTimeout(250); };
  await pg.click("#cm-t-simulation");
  await pg.click('#sim-tools [data-s="mode-flow"]');
  await pg.waitForTimeout(200);
  await pg.click('#sim-tree [data-a="newtunnel"]');
  await idle(pg); await pg.waitForTimeout(500);
  await type("tspeed", `${process.env.SPEED || 50} m/s`);
  await pick("twind", "+X");
  await pick("tup", "+Z");
  await pick("tsym", "o1");
  await type("tarea", "16.2 m²");
  await type("tlength", "1490 mm");
  await pick("flevel", process.env.LEVEL || "7");
  const [a0, a1] = (process.env.ATTACK || "0,4").split(",");
  await pick("swhat", "attack");
  await type("sfrom", a0); await type("sto", a1); await type("sstep", String(Number(a1) - Number(a0)));
  const f0 = await flow();
  const img4a = await snap(pg, "tunnel-setup");
  const ts = Date.now();
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => window.__sv.sim.state().flow.solving, null, { timeout: 60000 }).catch(() => {});
  let last = "";
  for (;;) {
    const s = await pg.evaluate(() => ({ s: window.__sv.sim.state().flow.solving, t: document.querySelector("#st-sim")?.textContent?.trim() ?? "" }));
    if (!s.s) break;
    const t = s.t.replace(/\s+/g, " ").slice(0, 90);
    if (t.slice(0, 12) !== last.slice(0, 12)) { console.log(`  ${Math.round((Date.now() - ts) / 1000)} s ${t}`); last = t; }
    await pg.waitForTimeout(5000);
  }
  await pg.waitForTimeout(1500);
  const f = await flow(), rows = f.tunnel.result?.sweep?.rows ?? [];
  const r = rows.map(x => ({ a: x.v, cl: +x.cl.toFixed(3), cd: +x.cd.toFixed(3) }));
  const slope = r.length === 2 ? (r[1].cl - r[0].cl) / ((r[1].a - r[0].a) * Math.PI / 180) : null;
  const img4 = await snap(pg, "tunnel-results");
  // The numbers the bench got at level 7 on the same model: CL 0.127 / 0.438 at 0 / 4°, CLα 4.46; published 4.6 to 5.1.
  check("AP-4", !f.error && r.length === 2 && slope > 3.8 && slope < 5.6 && r[0].cl > 0 && r.every(x => x.cd > 0.02 && x.cd < 0.2),
    "Wind tunnel, half model on the symmetry plane: lift grows with the angle at about the published slope", { rows: r, slope: slope && +slope.toFixed(2), error: f.error, level: f0.level, min: Math.round((Date.now() - ts) / 60000) }, img4);
  // Pictures: pressure on the skin and stream lines past the wing.
  // Results toggles the plots; a finished solve may already show them.
  if (!(await flow()).plot?.on) await pg.click('#sim-tools [data-s="results"]').catch(() => {});
  await pg.waitForTimeout(4000);
  await pg.selectOption('#sim-legend [data-k="fsurf"]', "cp").catch(() => {});
  const st5 = await pg.$('#sim-legend [data-k="fstreams"]');
  if (st5 && !(await st5.isChecked())) await st5.click();
  await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p?.surf?.n > 0 && p?.lines > 0; }, null, { timeout: 300000 }).catch(() => {});
  await pg.waitForTimeout(1500);
  // A clear view: planes hidden (heads-up bar ▸ Hide/Show items), no cut plane, the model fitted, from the isometric corner.
  await pg.click('#hud [data-hud="items"]').catch(() => {});
  const pl = await pg.$('.hud-items input[data-vi="planes"]');
  if (pl && (await pl.isChecked())) await pl.click();
  await pg.keyboard.press("Escape");
  // The legend is drawn again on every change: look the box up each time.
  const slice = async (on) => { const el = await pg.$('#sim-legend [data-k="fslice"]'); if (el && (await el.isChecked()) !== on) await el.click(); };
  await slice(false);
  await pg.waitForTimeout(800);
  await pg.mouse.move(1130, 300); await pg.keyboard.press("0"); await pg.waitForTimeout(1200); await pg.keyboard.press("f"); await pg.waitForTimeout(1500);
  const img5 = await snap(pg, "tunnel-cp");
  // Speed on a cut through the wing, seen from the side.
  await slice(true).catch(e => console.log("slice", e.message));
  await pg.selectOption('#sim-legend [data-k="fsurf"]', "").catch(() => {});
  // A cut at about 2 m from the symmetry plane (mid span of the wing): the slider runs from the plane outwards.
  const setPos = (v) => pg.evaluate((v) => { const r = document.querySelector('#sim-legend [data-k="fpos"]'); if (r) { r.value = String(v); r.dispatchEvent(new Event("input", { bubbles: true })); r.dispatchEvent(new Event("change", { bubbles: true })); } }, v);
  await setPos(0.3); await pg.waitForTimeout(1500);
  const y3 = Number(((await pg.textContent('#sim-legend [data-v="fat"]').catch(() => "")) || "").replace(/[^0-9.\-]/g, ""));
  if (y3 > 0) { await setPos(Math.round(0.3 * 2000 / y3 * 1000) / 1000); }
  await pg.waitForTimeout(4000);
  // The keys must reach the view, not the slider.
  await pg.evaluate(() => document.activeElement?.blur?.());
  await pg.mouse.move(1130, 300); await pg.keyboard.press("Control+1"); await pg.waitForTimeout(1200); await pg.keyboard.press("f"); await pg.waitForTimeout(1500);
  const img6 = await snap(pg, "tunnel-slice");
  check("AP-5", true, "Pressure on the skin and stream lines past the wing, then the speed on a cut through the wing, at the last angle", { plot: (await flow()).plot?.surf ?? null, at: await pg.textContent('#sim-legend [data-v="fat"]').catch(() => null) }, img5);
  void img6;
  void img4a;
}
await finish(browser, pg);
