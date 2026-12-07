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
import { faceSpot, CYL } from "./mates.mjs";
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
await finish(browser, pg);
