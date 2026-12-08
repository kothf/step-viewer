// Big test, the honest closed case (Andrey, 2026-12-08): the heater supply board (fixture `psu-reg`) inside an
// aluminium case with no holes. First the old way (every face cooled by room air), then the air inside the case as its
// own flow region (Air inside, natural convection) solved together with the board. Every step is a click or a typed value.
// Reference numbers (set before the run): heat 10.2 W; outside area of the case 0.0758 m²; with outside
// h ≈ 5 to 10 W/(m²·K) (convection + radiation by the case's emissivity) the case sits 13 to 27 K over the 30 °C room;
// the air inside is warmer than the case and cooler than the hottest part; the outside faces shed all 10.2 W (± 5 %);
// the air's net wall heat is zero (± 10 % of 10.2 W); air speed 0.02 to 0.6 m/s (√(gβΔT·H) ≈ 0.3 m/s); the parts run
// hotter than the old closed-case number (91 °C), since their air is no longer the room's.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, openFiles, simCmd, saveModel } from "./lib.mjs";
import { readFileSync } from "node:fs";
const DIR = process.env.BOARDS || "/mnt/project-files/thermal-boards";
const STOP = process.env.STOP || "";
const FAN = process.env.FAN || "NF-A8";
const OUT = process.env.HT_OUT || "/mnt/project-files/big-test/closed";
const { browser, pg } = await open("closed", process.env.Q || "");

// The board 90 × 70 at the origin, heatsink HS1 behind it up to z 40. The case in its own axes: 140 × 110 × 90 mm
// outside, 2 mm walls, placed at (45, 35, −12): 10 mm of air under the board, 36 mm over the heatsink.
const W = 140, H = 110, D = 90, T = 2, AT = [45, 35, -12];
const FAN_Z = 45, FAN_R = 38; // Ø76 hole on the −X wall, mid height
const SLOT = { y: 40, z0: 60, z1: 80 }; // 80 × 20 mm slot high on the +X wall

const st = () => pg.evaluate(() => { const m = window.__sv.model, l = m.last(); return { v: l?.props?.volume ?? null, feats: m.store?.doc.features.map(f => f.type) ?? [], bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [] }; });
const ok = async () => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const num = async (k, v) => { const i = await pg.$(`#mc-pm input[data-num="${k}"]`); await i.fill(String(v)); await i.press("Enter"); await idle(pg); };

// the box: a rectangle on Top (the view zoomed out first, as a person does for a big part) extruded upwards
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.mouse.move(700, 480);
for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(150); }
await pg.waitForTimeout(600);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-W / 2, -H / 2, 0]));
await clickAt(pg, await screenOf(pg, [W / 2, H / 2, 0]));
await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
await num("depth", D);
await ok();
await pg.keyboard.press("Escape");
await cmd(pg, "Shell");
await pg.waitForTimeout(500);
await num("thickness", T);
await ok();
await pg.keyboard.press("Escape");

// a cut through one wall: pick the outside face, sketch on it, draw, cut 5 mm into the material
async function wallCut(view, face, draw) {
  await pg.mouse.move(700, 450);
  await pg.keyboard.press(view);
  await pg.waitForTimeout(900);
  await clickAt(pg, await screenOf(pg, face));
  await pg.waitForTimeout(300);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(1200);
  await draw();
  await pg.keyboard.press("Escape");
  if (process.env.DBG) console.log(await snap(pg, "dbg-sketch"), await pg.evaluate(() => window.__sv.model.mode().kind));
  await pg.click('#mc-tools [data-c="cut"]');
  await pg.waitForTimeout(800);
  await pg.selectOption('#mc-pm select[data-k="end"]', "blind");
  await idle(pg);
  await num("depth", 5);
  await ok();
  await pg.keyboard.press("Escape");
}
// aluminium from the library
await pg.locator('#mc-tree [data-id="material"]').first().dblclick();
await pg.waitForTimeout(400);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(400);
await pg.fill("#mat-q", "6061");
await pg.waitForTimeout(300);
await pg.locator("#mat-dlg .mat-list li[data-i]").first().click();
await pg.waitForTimeout(200);
if (await pg.isVisible('#mat-dlg [data-a="ok"]')) await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+7");
await pg.waitForTimeout(900);

const c1 = await st();
const mat = await pg.evaluate(() => window.__sv.model.store.doc.material?.name ?? "");
const want = W * H * D - (W - 2 * T) * (H - 2 * T) * (D - 2 * T);
check("C-1", c1.bad.length === 0 && c1.feats.filter(f => f === "extrude").length === 1 && c1.feats.includes("shell") && Math.abs(c1.v / want - 1) < 0.01 && /6061/.test(mat),
  "The case by hand: a box shelled closed (2 mm, no holes), aluminium 6061",
  { ...c1, want, mat }, await snap(pg, "case"));
await saveModel(pg, OUT, "Case").catch(e => console.log("save", String(e)));
if (STOP === "case") { await finish(browser, pg); process.exit(0); }

// The board with its thermal package, Simulate: an assembly of its bodies and a thermal study with the package's heat.
const t0 = Date.now();
await openFiles(pg, [`${DIR}/psu-reg.step`, `${DIR}/psu-reg-thermal.zip`]);
await pg.waitForFunction(() => window.__sv.thermal.state()?.drawn, null, { timeout: 180000 });
await idle(pg);
await pg.click('#th-tools [data-th="simulate"]');
await pg.waitForFunction(() => window.__sv.asm.doc?.components.length > 5 && !window.__sv.asm.building && document.querySelector("#asm-busy").hidden, null, { timeout: 300000 });
await pg.waitForTimeout(1500);
const n0 = await pg.evaluate(() => window.__sv.asm.doc.components.length);
const thName = (await pg.evaluate(() => window.__sv.sim.state())).studyName;

// Insert component: the case open in its tab; then Move component with the place typed
await pg.click("#cm-t-assembly").catch(() => {});
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForSelector("#asm-menu");
const items = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent));
console.log("insert items", JSON.stringify(items));
await pg.locator("#asm-menu button", { hasText: /Open document: (Case|Part1)/ }).first().click();
await pg.waitForFunction(() => (n0) => window.__sv.asm.doc?.components.length === n0 + 1 && !window.__sv.asm.building, n0, { timeout: 300000 });
await idle(pg);
await pg.click('#asm-tools [data-ac="move"]');
await pg.waitForSelector("#asm-pm input[data-pose]");
for (const [k, v] of [["x", AT[0]], ["y", AT[1]], ["z", AT[2]]]) {
  await pg.fill(`#asm-pm input[data-pose="${k}"]`, String(v));
  await pg.press(`#asm-pm input[data-pose="${k}"]`, "Enter");
  await pg.waitForTimeout(300);
}
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await pg.waitForFunction(() => !window.__sv.asm.building, null, { timeout: 300000 });
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+7");
await pg.waitForTimeout(1200);
const a2 = await pg.evaluate(() => { const d = window.__sv.asm.doc, c = d.components.at(-1); return { n: d.components.length, name: c.name, tf: c.tf }; });
check("C-3", a2.n === n0 + 1 && /^Case/.test(a2.name) && Math.abs(a2.tf[3] - AT[0]) < 1e-6 && Math.abs(a2.tf[7] - AT[1]) < 1e-6 && Math.abs(a2.tf[11] - AT[2]) < 1e-6,
  "The board's package simulated into an assembly of its bodies; Insert component offers the case open in its tab, and Move component puts it round the board by typed X, Y, Z",
  { ...a2, n0, items, thName, s: (Date.now() - t0) / 1000 }, await snap(pg, "assembly"));
if (STOP === "asm") { await finish(browser, pg); process.exit(0); }

// Thermal: the study Simulate made now holds the case too (its material has k). First as it stands: still air inside a
// closed case gets no air of its own, so this is "the case's faces cool by natural convection and radiation" — the hot
// end. Then the forced-air estimate: Convection on all open faces turned to a fan's flow through the case's section.
const SECTION = ((H - 2 * T) * (D - 2 * T)) / 100; // cm², the air passes along X through the inside section
async function solveThermal() {
  await simCmd(pg, "solve");
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 1200000 });
  await pg.waitForTimeout(800);
  return pg.evaluate(() => { const s = window.__sv.sim.state(), th = s.thermal; return { error: s.error, max: th?.max, applied: th?.applied, out: th?.out?.reduce((a, b) => a + b, 0), comps: th?.comps.map(c => ({ name: c.name, max: c.max, power: c.power })), parts: th?.parts, passes: s.passes.length, ms: s.passes.reduce((a, p) => a + p.ms, 0) }; });
}
const tube = r => (r.comps ?? []).filter(c => /^U1/.test(c.name)).map(c => ({ name: c.name, max: c.max }));
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
const nat = await solveThermal();
const natTubes = tube(nat);
check("C-4", !nat.error && Math.abs(nat.out / nat.applied - 1) < 0.05 && natTubes.length > 0 && Math.abs(nat.applied - 10.2) < 0.3,
  "Thermal study of the board in the closed case (10.2 W from the package), natural convection and radiation from the outside faces: heat balances",
  { ...nat, tubes: natTubes }, await snap(pg, "thermal-closed"));
const xc = await pg.evaluate(() => { const c = document.querySelector('#sim-tree [data-v="xcase"]'), n = document.querySelector('#sim-tree [data-v="xcasenote"]'), r = c?.closest("tr"); return { row: c?.textContent ?? null, note: n?.textContent ?? null, heat: r?.querySelector('[data-v="xheat"]')?.textContent ?? null }; });
const caseC = (nat.comps ?? []).find(c => /^Case/.test(c.name));
check("C-4b", !!xc.row && !!xc.note && caseC && caseC.max - 30 > 2 && caseC.max - 30 < 35,
  "Radiation inside the case: the shut-in faces exchange with the case's walls (named in the results, with the note about the air inside), and the case warms above the room",
  { ...xc, caseMax: caseC?.max }, await snap(pg, "thermal-exchange"));



if (STOP === "thermal") { await finish(browser, pg); process.exit(0); }

// The air inside: From thermal study, Air inside, a click on the case's wall
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(600);
await pg.click('#sim-tools [data-s="fromthermal"]');
await pg.waitForTimeout(1500);
const fs = () => pg.evaluate(() => window.__sv.sim.state().flow);
await simCmd(pg, "air");
await pg.waitForTimeout(300);
await clickAt(pg, await screenOf(pg, [AT[0] + W / 2, AT[1] - H / 4, AT[2] + D / 2]));
await pg.waitForFunction(() => { const r = window.__sv.sim.state().flow.region; return r && r.state === "done"; }, null, { timeout: 600000 });
await pg.waitForTimeout(1500);
if (process.env.LEVEL) { await pg.selectOption('#sim-tree select[data-k="flevel"]', process.env.LEVEL); await pg.waitForTimeout(800); await pg.waitForFunction(() => { const r = window.__sv.sim.state().flow.region; return r && r.state === "done"; }, null, { timeout: 600000 }); }
const f4 = await fs();
const regline = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="region"]')?.textContent ?? "");
const cavity = (W - 2 * T) * (H - 2 * T) * (D - 2 * T) * 1e-9;
check("C-5", !!f4.inside && f4.region?.closed && f4.region.volume > 0.6 * cavity && f4.region.volume < cavity && f4.heat?.on && f4.heat.walls === "thermal",
  "Flow from the thermal study, Air inside clicked on the case's wall: the air of the closed case is found (the cavity less the board and its parts), heat on with gravity, walls from the thermal study",
  { inside: f4.inside, region: f4.region, cavity, regline, heat: f4.heat, ready: f4.ready }, await snap(pg, "air-setup"));
if (STOP === "setup") { await finish(browser, pg); process.exit(0); }

const t5 = Date.now();
await simCmd(pg, "solve");
await pg.waitForTimeout(2000);
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && !s.flow.solving; }, null, { timeout: 7200000, polling: 2000 });
await pg.waitForTimeout(1500);
console.log("FILM", JSON.stringify(await pg.evaluate(() => window.__sv.sim.state().filmStats ?? null)));
console.log("AIRHEAT", JSON.stringify(await pg.evaluate(() => ({ rows: window.__sv.sim.state().airHeat, text: [...document.querySelectorAll("#sim-tree [data-v=airheat], #sim-tree [data-v=airheatoff]")].map(e => e.textContent) }))));
const s5 = await pg.evaluate(() => { const s = window.__sv.sim.state(), th = s.thermal; return { name: s.studyName, together: s.together, error: s.error, max: th?.max, min: th?.min, applied: th?.applied, out: th?.out?.reduce((a, b) => a + b, 0), flows: th?.flows, comps: th?.comps.map(c => ({ name: c.name, max: c.max, min: c.min, mean: c.mean, power: c.power, conv: c.conv, rad: c.rad })), parts: th?.parts, items: s.items }; });
console.log("THERMAL", JSON.stringify(s5));
await snap(pg, "together-thermal");
await pg.click("#t-sim").catch(() => {});
{
  const id = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree select[data-k="study"] option')].find(o => /^Air/.test(o.textContent))?.value);
  if (id) await pg.selectOption('#sim-tree select[data-k="study"]', id);
}
await pg.waitForTimeout(1500);
const f5 = await fs();
const r5 = f5.result ?? {};
console.log("FLOW", JSON.stringify(r5).slice(0, 3000));
const cs = s5.comps?.find(c => /^Case/.test(c.name));
const hot = Math.max(...(s5.comps ?? []).filter(c => !/^Case/.test(c.name)).map(c => c.max));
const airMean = r5.heat?.tmean;
check("C-6", !s5.error && !f5.error && Math.abs(s5.out / s5.applied - 1) < 0.05 && cs && cs.mean - 30 > 8 && cs.mean - 30 < 35 && airMean > cs.mean && airMean < hot && Math.abs(r5.heat.walls) < 0.1 * s5.applied && r5.maxSpeed > 0.02 && r5.maxSpeed < 0.6 && hot > nat.max,
  "Solved together: heat balances, the case 8 to 35 K over the room, the air inside between the case and the hottest part, the air's net wall heat near zero, speeds of natural convection, parts hotter than with room air on every face",
  { s: (Date.now() - t5) / 1000, caseMean: cs?.mean, airMean, hot, old: nat.max, walls: r5.heat?.walls, maxSpeed: r5.maxSpeed, cells: r5.cells, it: r5.iterations, conv: r5.converged, together: s5.together, flowError: f5.error, error: s5.error }, await snap(pg, "together-flow"));
if (await pg.isEnabled('#sim-tools [data-s="results"]').catch(() => false)) {
  if (!(await pg.evaluate(() => window.__sv.sim.state().flow.plot.on))) await simCmd(pg, "results");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Control+7");
  await pg.waitForTimeout(3000);
  const streams = pg.locator('#sim-legend input[data-k="fstreams"]');
  if (await streams.count() && !(await streams.isChecked())) await streams.check();
  await pg.waitForTimeout(6000);
  await snap(pg, "air-speed");
  const kind = pg.locator('#sim-legend select[data-k="fkind"]');
  if (await kind.count() && await kind.locator('option[value="t"]').count()) { await kind.selectOption("t"); await pg.waitForTimeout(5000); await snap(pg, "air-temp"); }
}
await finish(browser, pg);
