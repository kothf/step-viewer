// Big test, project 2 (Andrey, 2026-12-07): a heater supply board (LM317 on a finned heatsink, fixture `psu-reg` of
// make-boards.ts, STEP + thermal package) in an aluminium case made by hand: the case's own modal study, the board
// simulated from its package, the case put round it, closed-case natural cooling, then an NF-A8 in a round hole and a
// slot outlet with flow and heat solved together, and the thermal report. Every step is a click or a typed value.
// Reference numbers (set before the run, big-test/plan.md): heat 10.2 W; case outside area 0.084 m², so with
// h ≈ 10 W/(m²·K) outside (convection + radiation) the case sits ≈ 12 K over the 30 °C room; lid 136 × 106 × 2 mm
// aluminium: simply supported 695 Hz, clamped ≈ 1300 Hz (first mode 500–1600 Hz accepted); NF-A8 against two holes
// ≈ 30–50 m³/h, air rise ≈ P / (ṁ cp) < 2 K; LM317 cooler than in the closed case.
// BOARDS = folder of the test boards (default /mnt/project-files/thermal-boards), STOP = case|modal|asm|thermal|setup.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, openFiles, simCmd, saveModel } from "./lib.mjs";
import { readFileSync } from "node:fs";
const DIR = process.env.BOARDS || "/mnt/project-files/thermal-boards";
const STOP = process.env.STOP || "";
const FAN = process.env.FAN || "NF-A8";
const OUT = process.env.HT_OUT || "/mnt/project-files/big-test/box";
const { browser, pg } = await open("box", process.env.Q || "");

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
await wallCut("Control+3", [-W / 2, -H / 4, D / 5], async () => {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [-W / 2, 0, FAN_Z]));
  await clickAt(pg, await screenOf(pg, [-W / 2, FAN_R, FAN_Z]));
});
await wallCut("Control+4", [W / 2, -H / 4, D / 5], async () => {
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [W / 2, -SLOT.y, SLOT.z0]));
  await clickAt(pg, await screenOf(pg, [W / 2, SLOT.y, SLOT.z1]));
});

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
const want = W * H * D - (W - 2 * T) * (H - 2 * T) * (D - 2 * T) - Math.PI * FAN_R ** 2 * T - 2 * SLOT.y * (SLOT.z1 - SLOT.z0) * T;
check("B-1", c1.bad.length === 0 && c1.feats.filter(f => f === "extrude").length === 3 && c1.feats.includes("shell") && Math.abs(c1.v / want - 1) < 0.01 && /6061/.test(mat),
  "The case by hand: a box shelled closed (2 mm), a Ø76 fan hole and an 80 × 20 slot cut through the end walls, aluminium 6061",
  { ...c1, want, mat }, await snap(pg, "case"));
await saveModel(pg, OUT, "Case").catch(e => console.log("save", String(e)));
if (STOP === "case") { await finish(browser, pg); process.exit(0); }

// B-7 (done here, while the case is the live part): modal study of the case held on its floor's underside
if (!process.env.SKIPMODAL) {
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(400);
await simCmd(pg, "newmodal");
await idle(pg);
await pg.mouse.move(700, 450); await pg.keyboard.press("Control+6"); await pg.waitForTimeout(900);
await simCmd(pg, "fixed");
await clickAt(pg, await screenOf(pg, [W / 4, H / 4, 0]));
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.mouse.move(700, 450); await pg.keyboard.press("Control+7"); await pg.waitForTimeout(900);
await simCmd(pg, "solve");
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 1800000 });
await pg.waitForTimeout(800);
const r7 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, modes: s.modes?.slice?.(0, 6).map(m => ({ hz: m.hz, rigid: m.rigid })), mass: s.mass, passes: s.passes.map(p => [p.p, p.dofs, Math.round(p.ms), p.modes?.[0]?.hz ?? p.f1 ?? null]), note: document.querySelector('#sim-tree [data-v="modalconv"]')?.className + " | " + document.querySelector('#sim-tree [data-v="modalconv"]')?.textContent }; });
const el = (r7.modes ?? []).filter(m => !m.rigid);
const f1 = el[0]?.hz;
const settled = r7.passes.length < 5 || /sim-warn/.test(r7.note) === false;
check("B-7", !r7.error && el.length === (r7.modes ?? []).length && f1 >= 600 && f1 <= 1300 && (settled || /lower/.test(r7.note)),
  "Modal study of the case held on its floor: no free (rigid) modes, the first a panel mode of the lid, between a 136 × 106 × 2 mm aluminium plate simply supported (695 Hz) and clamped (≈ 1300 Hz); 1.872 read 1690 Hz after degree 4 (still falling 44 %). If the last pass still moves it by > 10 %, the results warn",
  { ...r7, f1 }, await snap(pg, "case-modal"));
if (STOP === "modal") { await finish(browser, pg); process.exit(0); }
}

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
check("B-3", a2.n === n0 + 1 && /^Case/.test(a2.name) && Math.abs(a2.tf[3] - AT[0]) < 1e-6 && Math.abs(a2.tf[7] - AT[1]) < 1e-6 && Math.abs(a2.tf[11] - AT[2]) < 1e-6,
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
check("B-4", !nat.error && Math.abs(nat.out / nat.applied - 1) < 0.05 && natTubes.length > 0 && Math.abs(nat.applied - 10.2) < 0.3,
  "Thermal study of the board in the closed case (10.2 W from the package), natural convection and radiation from the outside faces: heat balances",
  { ...nat, tubes: natTubes }, await snap(pg, "thermal-closed"));

// Convection row → Edit → Film: Forced air, speed from the fan's flow 53 m³/h through the inside section, along +X
await pg.locator("#sim-tree .sim-row", { hasText: /Convection|onvection/ }).first().locator('[data-a="edit"]').click();
await pg.waitForSelector('#sim-pm select[data-k="film"]');
await pg.selectOption('#sim-pm select[data-k="film"]', "fan");
await pg.waitForTimeout(300);
if (!(await pg.isChecked('#sim-pm input[data-k="fanon"]'))) await pg.check('#sim-pm input[data-k="fanon"]');
await pg.waitForTimeout(300);
for (const [k, v] of [["fanq", 40], ["fana", SECTION.toFixed(0)]]) {
  await pg.fill(`#sim-pm input[data-q="${k}"]`, String(v));
  await pg.press(`#sim-pm input[data-q="${k}"]`, "Tab");
  await pg.waitForTimeout(300);
}
await pg.selectOption('#sim-pm select[data-k="flow"]', "+X");
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(500);
const fan = await solveThermal();
const fanTubes = tube(fan);
const est = Math.max(...fanTubes.map(c => c.max));
check("B-4b", !fan.error && Math.abs(fan.out / fan.applied - 1) < 0.05 && est < Math.max(...natTubes.map(c => c.max)),
  "Forced-air estimate: Convection set to a fan's 40 m³/h through the case's section along +X; heat balances and the LM317 runs cooler than in the closed case",
  { ...fan, tubes: fanTubes, section: SECTION, item: (await pg.evaluate(() => window.__sv.sim.state().items)).filter(i => i.type === "conv") }, await snap(pg, "thermal-fan"));
// a look inside: the case touches nothing and stays at 35 °C, so the legend's "Show only a range of values" at or
// above 40 °C leaves it out of the picture (hiding the case would leave it out of the study)
{
  const sum = await pg.evaluate(() => document.querySelector("#sim-summary [data-v=sapart]")?.textContent ?? "");
  const deep = await pg.evaluate(() => document.querySelector("#sim-legend [data-v=deepnote]")?.textContent ?? "");
  await pg.check('#sim-legend input[data-k="iso"]');
  await pg.waitForTimeout(500);
  await pg.fill('#sim-legend input[data-k="isoval"]', "40");
  await pg.press('#sim-legend input[data-k="isoval"]', "Enter");
  await pg.waitForTimeout(1200);
  check("B-4c", /Case<1>/.test(sum),
    "The summary says the case takes no heat; values above 40 °C show the board inside the case",
    { sum, deep }, await snap(pg, "thermal-fan-inside"));
  await pg.uncheck('#sim-legend input[data-k="iso"]');
  await pg.waitForTimeout(500);
}
if (STOP === "thermal") { await finish(browser, pg); process.exit(0); }

// Flow: From thermal study (the air of the case, walls at the board's temperatures), the fan in the round hole from the
// Toolbox's fans, the slot open to the room. World axes: the case spans X −22..242, Y −17..167, Z −12..137.
const C = { x0: AT[0] - W / 2, x1: AT[0] + W / 2, y: AT[1], z: AT[2] };
const MANUAL = !!process.env.MANUAL; // the old way: a fan opening clicked on the hole and its model picked by hand
let fanComp = null;
if (!MANUAL) {
  // the fan from the Toolbox's Fans: an 80 mm Noctua inserted, then moved onto the Ø76 hole from outside, turned to blow in (+X)
  await pg.click("#cm-t-assembly").catch(() => {});
  const nA = await pg.evaluate(() => window.__sv.asm.doc.components.length);
  await pg.click('#asm-tools [data-ac="fastener"]');
  await pg.waitForSelector('#asm-pm [data-cat="Fans"]');
  await pg.click('#asm-pm [data-cat="Fans"]');
  await pg.waitForTimeout(300);
  await pg.click('#asm-pm [data-kind="fan80"]');
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: `Noctua ${FAN} PWM`, exact: true }).click();
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Insert without a hole" }).click();
  await pg.waitForFunction(n => window.__sv.asm.doc.components.length === n + 1 && !window.__sv.asm.building, nA, { timeout: 300000 });
  await pg.click("#asm-pm .pm-ok").catch(() => {});
  await idle(pg);
  fanComp = await pg.evaluate(() => window.__sv.asm.doc.components.at(-1).id);
  // select it in the tree, then Move component with the place and the turn typed
  await pg.click(`#asm-tree [data-id="${fanComp}"]`).catch(() => {});
  await pg.click('#asm-tools [data-ac="move"]');
  await pg.waitForSelector("#asm-pm input[data-pose]");
  for (const [k, v] of [["x", C.x0 - 25], ["y", C.y], ["z", C.z + FAN_Z], ["ry", 90]]) {
    await pg.fill(`#asm-pm input[data-pose="${k}"]`, String(v));
    await pg.press(`#asm-pm input[data-pose="${k}"]`, "Enter");
    await pg.waitForTimeout(300);
  }
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
  await pg.waitForFunction(() => !window.__sv.asm.building, null, { timeout: 300000 });
  await idle(pg);
  const fc = await pg.evaluate(id => { const c = window.__sv.asm.doc.components.find(x => x.id === id); return { name: c.name, tf: c.tf }; }, fanComp);
  check("B-5a", /NF-A8/.test(fc.name) && Math.abs(fc.tf[3] - (C.x0 - 25)) < 1e-6 && Math.abs(fc.tf[2] - 1) < 1e-6,
    "The Toolbox fan (Noctua 80 mm) inserted into the assembly and moved onto the Ø76 hole from outside, turned to blow into the case",
    fc, await snap(pg, "fan-placed"));
  await pg.click("#cm-t-simulation");
  await pg.waitForTimeout(600);
}
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(600);
await pg.click('#sim-tools [data-s="fromthermal"]');
await pg.waitForTimeout(1500);
const fs = () => pg.evaluate(() => window.__sv.sim.state().flow);
async function opening(kind, view, at) {
  await pg.mouse.move(700, 450);
  await pg.keyboard.press(view);
  await pg.waitForTimeout(900);
  await simCmd(pg, kind);
  await pg.waitForTimeout(300);
  const p = await screenOf(pg, at);
  await pg.mouse.move(p[0], p[1]);
  await pg.waitForTimeout(500);
  const hover = (await fs()).hover;
  await clickAt(pg, p);
  await pg.waitForTimeout(800);
  return hover;
}
// the fan: a click on the outside wall just past the rim of the Ø110 hole
let hFan = null;
if (MANUAL) {
  hFan = await opening("fanin", "Control+3", [C.x0, C.y, C.z + FAN_Z + FAN_R + 4]);
  await pg.waitForSelector('#sim-pm select[data-k="ofanmodel"]', { timeout: 10000 });
  await pg.selectOption('#sim-pm select[data-k="ofanmodel"]', `Noctua ${FAN} PWM`);
  await pg.waitForTimeout(400);
  await pg.click("#sim-pm .pm-ok");
  await pg.waitForTimeout(800);
}
// the outlet: a click on the outside wall just above the slot
const hOut = await opening("pressure", "Control+4", [C.x1, C.y, C.z + SLOT.z1 + 4]);
if (await pg.isVisible("#sim-pm .pm-ok")) await pg.click("#sim-pm .pm-ok");
await pg.waitForFunction(() => { const r = window.__sv.sim.state().flow.region; return r && r.state === "done"; }, null, { timeout: 300000 });
await pg.waitForTimeout(1500);
const f4 = await fs();
const th4 = await pg.evaluate(() => window.__sv.__simDocStudies?.() ?? null);
const fanRow = await pg.evaluate(() => document.querySelector("#sim-tree .sim-fanrow")?.textContent ?? "");
check("B-5", f4.openings.length === 2 && f4.openings.some(o => o.type === "fan" && o.fan === `Noctua ${FAN} PWM` && !o.out && (MANUAL || o.comp === fanComp)) && (MANUAL || /blows in/.test(fanRow)) && f4.openings.some(o => o.type === "pressure") && f4.region?.closed,
  MANUAL ? "Flow from the thermal study: the fan opening takes the Noctua model from the library on the round hole, the slot is an outlet, the air region inside the case closes"
    : "Flow from the thermal study: the Toolbox fan on the round hole is the flow's fan by itself (its model, blowing in), only the slot is clicked as an outlet, the air region inside the case closes",
  { fanRow, openings: f4.openings.map(o => ({ type: o.type, fan: o.fan ?? null, out: !!o.out, comp: o.comp ?? null, value: o.value, name: o.name })), region: f4.region, hFan, hOut, heat: f4.heat, ready: f4.ready, th4 }, await snap(pg, "flow-setup"));
if (STOP === "setup") { await finish(browser, pg); process.exit(0); }

// Solve: flow and the board's heat in rounds until the hottest point settles
const t5 = Date.now();
await simCmd(pg, "solve");
await pg.waitForTimeout(2000);
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && !s.flow.solving; }, null, { timeout: 3600000, polling: 2000 });
await pg.waitForTimeout(1500);
const s5pre = await pg.evaluate(() => window.__sv.sim.state().study);
console.log("FILM", JSON.stringify(await pg.evaluate(() => window.__sv.sim.state().filmStats ?? null)));
const s5 = await pg.evaluate(() => { const s = window.__sv.sim.state(), th = s.thermal; return { name: s.studyName, together: s.together, error: s.error, max: th?.max, applied: th?.applied, out: th?.out?.reduce((a, b) => a + b, 0), comps: th?.comps.map(c => ({ name: c.name, max: c.max, power: c.power })), parts: th?.parts }; });
// the flow's numbers live on the flow study: open it from the Study tab's list, as a person would
await pg.click("#t-sim").catch(() => {});
await pg.selectOption('#sim-tree select[data-k="study"]', { label: "Air of Thermal 1" }).catch(async () => {
  const id = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree select[data-k="study"] option')].find(o => /^Air/.test(o.textContent))?.value);
  if (id) await pg.selectOption('#sim-tree select[data-k="study"]', id);
});
await pg.waitForTimeout(1500);
const f5 = await fs();
const r5 = f5.result ?? {};
console.log("FINE", JSON.stringify(r5.fine ?? null), "GRID", JSON.stringify({ cells: r5.cells, h: r5.h, it: r5.iterations, conv: r5.converged }));
console.log("PARTS", JSON.stringify(s5.parts), JSON.stringify(s5.comps));
const qIn = (r5.openings ?? []).find(o => o.q > 0)?.q ?? null; // m³/s into the model
const tubes5 = tube(s5);
const hot5 = tubes5.length ? Math.max(...tubes5.map(c => c.max)) : null;
const rho = 1.16, cp = 1007;
const airUp = qIn ? (r5.heat?.walls ?? NaN) / (rho * qIn * cp) : null;
check("B-6", !s5.error && !f5.error && qIn && Math.abs(s5.out / s5.applied - 1) < 0.05 && hot5 < Math.max(...natTubes.map(c => c.max)),
  "Solve together: the fan's operating point, the air's rise, heat balance, and the LM317 cooler than in the closed case",
  { s: (Date.now() - t5) / 1000, qIn, qm3h: qIn ? qIn * 3600 : null, openings: r5.openings, heat: r5.heat, airUp, hot5, est, tubes5, thermal: s5, flowError: f5.error }, await snap(pg, "flow-solved"));

// pictures of the air: speed on a cut with streamlines, then the air's temperature
if (await pg.isEnabled('#sim-tools [data-s="results"]').catch(() => false)) {
  // Results toggles the plots: they are on after a solve, so press it only when they are off
  if (!(await pg.evaluate(() => window.__sv.sim.state().flow.plot.on))) await simCmd(pg, "results");
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Control+7");
  await pg.waitForTimeout(3000);
  const streams = pg.locator('#sim-legend input[data-k="fstreams"]');
  if (await streams.count() && !(await streams.isChecked())) await streams.check();
  await pg.waitForTimeout(6000);
  await snap(pg, "flow-speed");
  const kind = pg.locator('#sim-legend select[data-k="fkind"]');
  if (await kind.count() && await kind.locator('option[value="t"]').count()) { await kind.selectOption("t"); await pg.waitForTimeout(5000); await snap(pg, "flow-temp"); }
  console.log("PLOT", JSON.stringify(await pg.evaluate(() => window.__sv.sim.state().flow.plot)).slice(0, 1500));
}
// B-8 the thermal report: back on the thermal study, Report… → HTML
await pg.selectOption('#sim-tree select[data-k="study"]', { label: thName }).catch(() => {});
await pg.waitForTimeout(1500);
await pg.click('#sim-tools [data-s="report"]');
await pg.waitForSelector("dialog.choose-dlg[open]");
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 120000 }), pg.click('dialog.choose-dlg [data-choose="html"]')]);
const repPath = `${OUT}/box-thermal-report.html`;
await dl.saveAs(repPath);
const html = readFileSync(repPath, "utf8");
check("B-8", (html.match(/<img /g) ?? []).length >= 2 && /U1/.test(html) && html.length > 20000,
  "The thermal study's report saved as HTML with its pictures and the parts' temperatures", { bytes: html.length, imgs: (html.match(/<img /g) ?? []).length, file: dl.suggestedFilename() }, await snap(pg, "report"));
await finish(browser, pg);
