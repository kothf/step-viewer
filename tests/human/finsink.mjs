// Tube amp supply board with three TO-220 on a dense-fin heatsink (Andrey, 2026-12-06, after the case test): the board
// from the design app's export (STEP + thermal package, fixture `reg-fins` of make-boards.ts), first in open air, then in
// an aluminium case made by hand with an 80 mm fan in the lid blowing down through the fins and a slot low in the front.
// Reference numbers (set before the run): heat 27.9 W, 21.6 W of it into the heatsink; 34 fins 1 mm thick, 2 mm gaps,
// 40 mm tall: in still air the gaps choke (Bar-Cohen–Rohsenow Ra_s ≈ 1.8, h ≈ 1.1 W/(m²·K) inside them), so the sink
// sits ≈ 90 K over the air (65–120 accepted) and the fins add little; the fan pushes air through the channels and the
// sink drops to a few K to ~30 K over the air depending on how much air goes round the fins.
// BOARDS = folder of the test boards (default /mnt/project-files/thermal-boards), STOP = open|case|thermal|setup.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, openFiles, simCmd } from "./lib.mjs";
const DIR = process.env.BOARDS || "/mnt/project-files/thermal-boards";
const STOP = process.env.STOP || "";
const FANM = process.env.FAN || "NF-A8";
const { browser, pg } = await open("finsink", process.env.Q || "");

// Board 120 × 71.3 at the origin, heatsink x 10..110, y 71.3..100, z 0..40, tallest part 46.6 mm.
// The case in its own axes: 150 × 130 × 80 mm outside, 2 mm walls; placed at (60, 50, −14): 12 mm of air under the board.
const W = 150, H = 130, D = 80, T = 2, AT = [60, 50, -14];
const FAN = { x: 0, y: 25, r: 38 }; // Ø76 hole in the lid, over the heatsink (world 60, 75)
const SLOT = { x: 50, z0: 4, z1: 24 }; // 100 × 20 slot low in the front (−Y) wall
const SINK_Q = 21.6, NAT_DT = 91; // W into the heatsink, its rise in still air (reference)


// The case by hand in a new part tab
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
await wallCut("Control+5", [-W / 2 + 15, -H / 2 + 15, D], async () => {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [FAN.x, FAN.y, D]));
  await clickAt(pg, await screenOf(pg, [FAN.x + FAN.r, FAN.y, D]));
});
await wallCut("Control+1", [-W / 2 + 10, -H / 2, D - 10], async () => {
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-SLOT.x, -H / 2, SLOT.z0]));
  await clickAt(pg, await screenOf(pg, [SLOT.x, -H / 2, SLOT.z1]));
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
const want = W * H * D - (W - 2 * T) * (H - 2 * T) * (D - 2 * T) - Math.PI * FAN.r ** 2 * T - 2 * SLOT.x * (SLOT.z1 - SLOT.z0) * T;
check("FS-1", c1.bad.length === 0 && c1.feats.filter(f => f === "extrude").length === 3 && c1.feats.includes("shell") && Math.abs(c1.v / want - 1) < 0.01 && /6061/.test(mat),
  "The case by hand: a box shelled closed (2 mm), a Ø76 fan hole in the lid over the heatsink and a 100 × 20 slot low in the front wall, aluminium 6061",
  { ...c1, want, mat }, await snap(pg, "case"));
if (STOP === "case") { await finish(browser, pg); process.exit(0); }

// The board with its thermal package in open air, Simulate: an assembly of its bodies and a thermal study.
const t0 = Date.now();
await openFiles(pg, [`${DIR}/reg-fins.step`, `${DIR}/reg-fins-thermal.zip`]);
await pg.waitForFunction(() => window.__sv.thermal.state()?.drawn, null, { timeout: 180000 });
await idle(pg);
await pg.click('#th-tools [data-th="simulate"]');
await pg.waitForFunction(() => window.__sv.asm.doc?.components.length >= 15 && !window.__sv.asm.building && document.querySelector("#asm-busy").hidden, null, { timeout: 300000 });
await pg.waitForTimeout(1500);
const comps0 = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.name));
async function solveThermal() {
  await simCmd(pg, "solve");
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 1800000 });
  await pg.waitForTimeout(800);
  return pg.evaluate(() => { const s = window.__sv.sim.state(), th = s.thermal; return { error: s.error, max: th?.max, applied: th?.applied, out: th?.out?.reduce((a, b) => a + b, 0), comps: th?.comps.map(c => ({ name: c.name, max: c.max, min: c.min, mean: c.mean, power: c.power })), parts: th?.parts, paths: th?.paths, contacts: th?.contacts?.length, passes: s.passes.length, ms: s.passes.reduce((a, p) => a + p.ms, 0), items: s.items.map(i => i.type) }; });
}
const sink = r => (r.comps ?? []).find(c => /^HS1/.test(c.name));
const junctions = r => (r.parts ?? []).filter(p => /^(U1|U2|Q1)$/.test(p.name)).map(p => ({ name: p.name, t: p.t, limit: p.limit, over: p.over }));
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
const nat = await solveThermal();
const hs = sink(nat), amb = 30, natRise = hs ? hs.max - amb : null;
check("FS-2", !nat.error && Math.abs(nat.out / nat.applied - 1) < 0.05 && hs && natRise > NAT_DT * 0.7 && natRise < NAT_DT * 1.35,
  "Open air: Simulate makes the study with natural convection and radiation; heat balances and the heatsink sits about 90 K over the air (the 2 mm gaps choke)",
  { ...nat, comps0, hs, natRise, junctions: junctions(nat), s: (Date.now() - t0) / 1000 }, await snap(pg, "thermal-open"));
if (STOP === "open") { await finish(browser, pg); process.exit(0); }



if (STOP === "case") { await finish(browser, pg); process.exit(0); }

// Insert component = the case open in its tab, Move component by typed X, Y, Z
await pg.click("#cm-t-assembly").catch(() => {});
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForSelector("#asm-menu");
await pg.locator("#asm-menu button", { hasText: "Part1" }).first().click();
const n0 = comps0.length;
await pg.waitForFunction(n => window.__sv.asm.doc?.components.length === n + 1 && !window.__sv.asm.building, n0, { timeout: 300000 });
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
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
// A closed case: the board's own air is trapped, which the study's Enclosure setting says (natural convection × 0.55);
// the room stays at 30 °C, so the ambient is typed back after the preset.
async function enclosure(v) {
  await pg.click("#t-sim");
  await pg.waitForTimeout(400);
  await pg.selectOption('#sim-tree select[data-k="enclosure"]', v);
  await pg.waitForTimeout(500);
  await pg.fill('#sim-tree input[data-k="ambient"]', "30");
  await pg.press('#sim-tree input[data-k="ambient"]', "Enter");
  await pg.waitForTimeout(500);
}
await enclosure("closed");
const cls = await solveThermal();
const encl = await pg.evaluate(() => ({ enclosure: document.querySelector('#sim-tree select[data-k="enclosure"]')?.value ?? null, ambient: document.querySelector('#sim-tree input[data-k="ambient"]')?.value ?? null }));
await enclosure("open");
const hsC = sink(cls);
check("FS-3", !cls.error && Math.abs(cls.out / cls.applied - 1) < 0.05 && hsC && hsC.max > hs.max,
  "Closed case (Enclosure: closed, room 30 °C): heat balances and the heatsink runs hotter than in open air",
  { ...cls, encl, hs: hsC, junctions: junctions(cls) }, await snap(pg, "thermal-closed"));
if (STOP === "thermal") { await finish(browser, pg); process.exit(0); }

// Flow: From thermal study; the fan in the lid's hole from the Toolbox's fans, the front slot open to the room.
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
const C = { x: AT[0], y: AT[1], z: AT[2] };
const hFan = await opening("fanin", "Control+5", [C.x + FAN.x + FAN.r + 4, C.y + FAN.y, C.z + D]);
await pg.waitForSelector('#sim-pm select[data-k="ofanmodel"]', { timeout: 10000 });
await pg.selectOption('#sim-pm select[data-k="ofanmodel"]', `Noctua ${FANM} PWM`);
await pg.waitForTimeout(400);
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(800);
const hOut = await opening("pressure", "Control+1", [C.x, C.y - H / 2, C.z + SLOT.z1 + 4]);
if (await pg.isVisible("#sim-pm .pm-ok")) await pg.click("#sim-pm .pm-ok");
const tr = Date.now();
await pg.waitForFunction(() => { const r = window.__sv.sim.state().flow.region; return r && r.state === "done"; }, null, { timeout: 900000 });
await pg.waitForTimeout(1500);
const f4 = await fs();
check("FS-4", f4.openings.length === 2 && f4.openings.some(o => o.type === "fan" && o.fan) && f4.openings.some(o => o.type === "pressure") && f4.region?.closed,
  "Flow from the thermal study: the 80 mm fan from the library on the lid's hole, the front slot an outlet; the air region closes with the fins' 2 mm gaps open",
  { openings: f4.openings.map(o => ({ type: o.type, fan: o.fan ?? null, value: o.value })), region: f4.region, hFan, hOut, regionS: (Date.now() - tr) / 1000 }, await snap(pg, "flow-setup"));
if (STOP === "setup") { await finish(browser, pg); process.exit(0); }

const t5 = Date.now();
await simCmd(pg, "solve");
await pg.waitForTimeout(2000);
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && !s.flow.solving; }, null, { timeout: 5400000, polling: 2000 });
await pg.waitForTimeout(1500);
const s5 = await pg.evaluate(() => { const s = window.__sv.sim.state(), th = s.thermal; return { name: s.studyName, together: s.together, error: s.error, max: th?.max, applied: th?.applied, out: th?.out?.reduce((a, b) => a + b, 0), comps: th?.comps.map(c => ({ name: c.name, max: c.max, power: c.power })), parts: th?.parts }; });
await pg.click("#t-sim").catch(() => {});
const id = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree select[data-k="study"] option')].find(o => /^Air/.test(o.textContent))?.value);
if (id) await pg.selectOption('#sim-tree select[data-k="study"]', id);
await pg.waitForTimeout(1500);
const f5 = await fs(), r5 = f5.result ?? {};
const qIn = (r5.openings ?? []).find(o => o.q > 0)?.q ?? null;
const hs5 = sink(s5);
if (f5.error && process.env.DUMP) {
  const j = await pg.evaluate(() => JSON.stringify(window.__sv.sim.flow.lastInput, (k, v) => ArrayBuffer.isView(v) ? { __t: v.constructor.name, a: Array.from(v) } : v));
  (await import("node:fs")).writeFileSync(process.env.DUMP, j);
}
check("FS-5", !s5.error && !f5.error && qIn && Math.abs(s5.out / s5.applied - 1) < 0.05 && hs5 && hs5.max < hs.max,
  "Solve together: the fan's operating point against the dense fins, heat balance, the heatsink and junctions cooler than in open still air",
  { s: (Date.now() - t5) / 1000, qIn, qm3h: qIn ? qIn * 3600 : null, openings: r5.openings, heat: r5.heat, drop: r5.drop, hs: hs5, rise: hs5 ? hs5.max - amb : null, junctions: junctions(s5), thermal: s5, flowError: f5.error }, await snap(pg, "flow-solved"));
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
}
await finish(browser, pg);
