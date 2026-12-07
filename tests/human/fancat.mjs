// Every fan of the Toolbox as a flow source (Andrey, 2026-12-07: "check the other fans of the catalogue").
// A test chamber made by hand (560 × 380 × 160 mm box, 2 mm walls, one round hole per frame size on its top, a wide
// slot on a side wall), then an assembly: one fan of each frame size on its hole, a flow study, and every other
// model of the catalogue in turn on the hole of its size. Each must become the flow's fan by itself, with its own
// model, direction and curve. Then one fan turned over (blows out), a radial blower (not a flow source), and a
// solve with all ten sizes blowing in. Every step is a click or a typed value; window.__sv is only read.
// Reference numbers (set before the run): bore = side − 2·max(1, 0.03·side); a fan against a wide slot runs near
// its free flow: each between 40 % and 100 % of its data sheet airflow, never backwards; flows in = flow out.
// ONLY = chamber|sizes|models|solve (stop after that stage), SKIP = models (leave the long stage out).
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, simCmd, saveModel } from "./lib.mjs";
const OUT = process.env.HT_OUT || "/mnt/project-files/big-test/fans";
const ONLY = process.env.ONLY || "", SKIP = process.env.SKIP || "";
const { browser, pg } = await open("fancat", process.env.Q || "");

const W = 560, H = 380, D = 160, T = 2;
const bore = s => +(s - 2 * Math.max(1, 0.03 * s)).toFixed(1);
// where each frame size's hole is on the top (x, y)
const AT = { 200: [-160, 80], 140: [30, 80], 120: [180, 80], 92: [-220, -110], 80: [-120, -110], 60: [-30, -110], 40: [40, -110], 30: [95, -110], 25: [140, -110], 20: [180, -110] };
const SIZES = Object.keys(AT).map(Number).sort((a, b) => a - b);
const SLOT = { y: 170, z0: 20, z1: 140 };

const ok = async () => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const num = async (k, v) => { const i = await pg.$(`#mc-pm input[data-num="${k}"]`); await i.fill(String(v)); await i.press("Enter"); await idle(pg); };

// ---- the chamber
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.mouse.move(700, 480);
for (let i = 0; i < 9; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(150); }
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
async function wallCut(view, face, draw) {
  await pg.mouse.move(700, 450);
  await pg.keyboard.press(view);
  await pg.waitForTimeout(900);
  await clickAt(pg, await screenOf(pg, face));
  await pg.waitForTimeout(300);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(1200);
  if (process.env.DBG) console.log(await snap(pg, "dbg-sketch"), await pg.evaluate(() => window.__sv.model.mode().kind));
  await draw();
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="cut"]');
  await pg.waitForTimeout(800);
  await pg.selectOption('#mc-pm select[data-k="end"]', "blind");
  await idle(pg);
  await num("depth", 5);
  await ok();
  await pg.keyboard.press("Escape");
}
// the ten holes on the top, each of its frame's bore
await wallCut("Control+5", [245, -20, D], async () => {
  for (const s of SIZES) {
    const [x, y] = AT[s];
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, [x, y, D]));
    await clickAt(pg, await screenOf(pg, [x + bore(s) / 2 * Math.SQRT1_2, y + bore(s) / 2 * Math.SQRT1_2, D]));
    await pg.keyboard.press("Escape");
  }
});
await wallCut("Control+4", [W / 2, 0, 80], async () => {
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [W / 2, -SLOT.y, SLOT.z0]));
  await clickAt(pg, await screenOf(pg, [W / 2, SLOT.y, SLOT.z1]));
});
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+7");
await pg.waitForTimeout(900);
const c1 = await pg.evaluate(() => { const m = window.__sv.model, l = m.last(); return { v: l?.props?.volume ?? null, feats: m.store?.doc.features.map(f => f.type) ?? [], bad: l?.statuses.filter(s => !s.ok).map(s => s.id + ": " + s.message) ?? [] }; });
const want = W * H * D - (W - 2 * T) * (H - 2 * T) * (D - 2 * T) - SIZES.reduce((a, s) => a + Math.PI * (bore(s) / 2) ** 2 * T, 0) - 2 * SLOT.y * (SLOT.z1 - SLOT.z0) * T;
check("FC-1", c1.bad.length === 0 && Math.abs(c1.v / want - 1) < 0.01,
  "The test chamber by hand: a 560 × 380 × 160 box shelled closed (2 mm), ten round holes on its top, one per fan frame size (Ø18 to Ø188), a 340 × 120 slot on a side wall",
  { ...c1, want }, await snap(pg, "chamber"));
await saveModel(pg, OUT, "Chamber").catch(e => console.log("save", String(e)));
if (ONLY === "chamber") { await finish(browser, pg); process.exit(0); }

// ---- the assembly: the chamber, then fans from the Toolbox
await pg.click("#new-more");
await pg.click("#new-asm");
await pg.waitForFunction(() => window.__sv.asm?.doc && !window.__sv.asm.doc.components.length);
await pg.click('#asm-tools [data-ac="insert"]');
await pg.waitForSelector("#asm-menu");
await pg.locator("#asm-menu button", { hasText: /Open document: (Chamber|Part1)/ }).first().click();
await pg.waitForFunction(() => window.__sv.asm.doc?.components.length === 1 && !window.__sv.asm.building, null, { timeout: 300000 });
await idle(pg);
await pg.keyboard.press("Escape");
const building = () => pg.waitForFunction(() => !window.__sv.asm.building && document.querySelector("#asm-busy").hidden, null, { timeout: 300000 });
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ id: c.id, name: c.name })));

/** The models a Toolbox card lists, with their data sheet airflow (m³/h) and thickness, read off the panel. */
async function card(kind) {
  await pg.click("#cm-t-assembly").catch(() => {});
  if (!await pg.isVisible(`#asm-pm [data-kind="${kind}"]`)) {
    await pg.click('#asm-tools [data-ac="fastener"]');
    await pg.waitForSelector('#asm-pm [data-cat="Fans"]');
    await pg.click('#asm-pm [data-cat="Fans"]');
    await pg.waitForTimeout(300);
  }
  await pg.click(`#asm-pm [data-kind="${kind}"]`);
  await pg.waitForTimeout(300);
  return pg.$$eval("#asm-pm [data-size]", b => b.map(x => x.textContent.trim()));
}
const specs = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#asm-pm [data-fan] dt")].map((d, i) => [d.textContent, document.querySelectorAll("#asm-pm [data-fan] dd")[i].textContent])));
/** Insert one model (the card open), then Move component: onto the hole of its size, blowing in (turned over) or out. */
async function place(model, size, inward = true) {
  const n = (await comps()).length;
  await pg.getByRole("button", { name: model, exact: true }).click();
  await pg.waitForTimeout(250);
  const sp = await specs();
  await pg.getByRole("button", { name: "Insert without a hole" }).click();
  await pg.waitForFunction(k => window.__sv.asm.doc.components.length === k + 1 && !window.__sv.asm.building, n, { timeout: 300000 });
  await pg.click("#asm-pm .pm-ok").catch(() => {});
  await idle(pg);
  const id = (await comps()).at(-1).id;
  const thick = await pg.evaluate(i => { const a = window.__sv.asm, c = a.doc.components.find(x => x.id === i), b = a.doc.parts[c.part].doc.props?.custom ?? {}; return parseFloat(String(b.Frame ?? "").split("x").at(-1)) || null; }, id);
  await turn(id, size, inward, thick ?? 25);
  return { id, sp, thick };
}
async function turn(id, size, inward, thick) {
  await pg.click("#cm-t-assembly").catch(() => {});
  await pg.click("#t-asm").catch(() => {});
  await pg.click(`#asm-tree [data-id="${id}"]`);
  await pg.click('#asm-tools [data-ac="move"]');
  await pg.waitForSelector("#asm-pm input[data-pose]");
  const [x, y] = AT[size];
  for (const [k, v] of [["x", x], ["y", y], ["z", inward ? D + thick : D], ["rx", inward ? 180 : 0]]) {
    await pg.fill(`#asm-pm input[data-pose="${k}"]`, String(v));
    await pg.press(`#asm-pm input[data-pose="${k}"]`, "Enter");
    await pg.waitForTimeout(250);
  }
  await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
  await building();
  await idle(pg);
}
async function remove(id) {
  const n = (await comps()).length;
  await pg.click("#cm-t-assembly").catch(() => {});
  await pg.click("#t-asm").catch(() => {});
  await pg.click(`#asm-tree [data-id="${id}"]`);
  await pg.keyboard.press("Delete");
  await pg.waitForTimeout(300);
  for (const sel of ['dialog[open] [data-a="ok"]', 'dialog[open] button[value="ok"]']) if (await pg.isVisible(sel).catch(() => false)) await pg.click(sel);
  await pg.waitForFunction(k => window.__sv.asm.doc.components.length === k - 1 && !window.__sv.asm.building, n, { timeout: 120000 });
  await idle(pg);
}

// one fan of each frame size (the first model of its card) on its hole, turned to blow into the chamber
const cat = {}, placed = {};
for (const s of SIZES) {
  cat[s] = await card(`fan${s}`);
  placed[s] = { model: cat[s][0], ...await place(cat[s][0], s) };
}
const blowers = await card("blower51");
await pg.click("#asm-pm .pm-cancel").catch(() => {});
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+7");
await pg.waitForTimeout(1200);
const total = SIZES.reduce((a, s) => a + cat[s].length, 0);
check("FC-2", (await comps()).length === 11 && total === 38 && blowers.length === 4,
  "The catalogue as the Toolbox shows it: 38 axial fans in 10 frame sizes and 4 radial blowers; one fan of each size sits on its hole, turned over to blow into the chamber",
  { n: (await comps()).length, total, cat, blowers, placed }, await snap(pg, "fans-placed"));

// ---- the flow study: nothing is clicked for the fans; only the slot is made an outlet
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(600);
await simCmd(pg, "newflow");
await pg.waitForTimeout(1500);
if (await pg.locator('#sim-tree select[data-k="fluid"]').count()) await pg.selectOption('#sim-tree select[data-k="fluid"]', { label: "Air" }).catch(() => {});
const fs = () => pg.evaluate(() => window.__sv.sim.state().flow);
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+4");
await pg.waitForTimeout(900);
await simCmd(pg, "pressure");
await pg.waitForTimeout(300);
{
  const p = await screenOf(pg, [W / 2, 0, SLOT.z1 + 8]);
  await pg.mouse.move(p[0], p[1]);
  await pg.waitForTimeout(500);
  await clickAt(pg, p);
  await pg.waitForTimeout(800);
  if (await pg.isVisible("#sim-pm .pm-ok")) await pg.click("#sim-pm .pm-ok");
}
const regionDone = () => pg.waitForFunction(() => { const r = window.__sv.sim.state().flow.region; return r && r.state === "done"; }, null, { timeout: 600000 });
await regionDone();
await pg.waitForTimeout(1000);
await pg.keyboard.press("Control+7");
await pg.waitForTimeout(1200);
const rows = () => pg.$$eval("#sim-tree .sim-fanrow", r => r.map(x => x.textContent.replace(/\s+/g, " ").trim()));
/** What the flow makes of the fan component `id`: its opening, lid and curve ends. */
const seen = async id => { const f = await fs(), o = f.openings.find(x => x.comp === id), l = o && f.lids.find(x => x && x.id === o.id); return o ? { fan: o.fan ?? null, type: o.type, out: !!o.out, r: l?.r ?? null, value: o.value ?? null, flow: o.flow ?? null } : null; };
const f3 = await fs(), r3 = await rows(), got3 = {};
let good3 = true;
for (const s of SIZES) {
  const g = got3[s] = await seen(placed[s].id);
  const air = parseFloat(placed[s].sp.Airflow);
  if (!g || g.type !== "fan" || g.fan !== placed[s].model || g.out || Math.abs(g.r - bore(s) / 2) > 0.05 * bore(s) / 2 + 0.7 || Math.abs(g.flow * 3600 - air) > 0.06) { good3 = false; console.log("FC-3 off", s, JSON.stringify(g), air); }
}
check("FC-3", good3 && f3.openings.length === 11 && r3.length === 10 && r3.every(x => /blows in/.test(x)) && f3.fans.lost.length === 0 && f3.region?.closed,
  "A new flow study of the assembly: each of the ten fans is the flow's fan on its own hole without a click (its model, its data sheet free flow, blowing in, the hole's size); with the slot as the outlet the air region closes",
  { got: got3, rows: r3, lost: f3.fans, region: f3.region }, await snap(pg, "flow-ten-fans"));
if (ONLY === "sizes") { await finish(browser, pg); process.exit(0); }

// ---- every other model of the catalogue in turn on the hole of its size
const table = [];
if (SKIP !== "models") {
  for (const s of SIZES) {
    for (const m of cat[s].slice(1)) {
      await remove(placed[s].id);
      await card(`fan${s}`);
      placed[s] = { model: m, ...await place(m, s) };
      await pg.click("#cm-t-simulation");
      await pg.waitForTimeout(500);
      const g = await seen(placed[s].id), air = parseFloat(placed[s].sp.Airflow), pr = parseFloat(placed[s].sp["Static pressure"] ?? placed[s].sp.Pressure ?? "");
      const okM = !!g && g.type === "fan" && g.fan === m && !g.out && Math.abs(g.flow * 3600 / air - 1) < 0.01 && (!(pr > 0) || Math.abs(g.value / pr - 1) < 0.02);
      table.push({ size: s, model: m, ok: okM, airflow: air, pressure: pr, flow: g ? +(g.flow * 3600).toFixed(2) : null, value: g?.value ?? null, r: g?.r ?? null });
      if (!okM) console.log("FC-4 off", s, m, JSON.stringify(g), JSON.stringify(placed[s].sp));
    }
  }
  await pg.keyboard.press("Control+7");
  await pg.waitForTimeout(1000);
  check("FC-4", table.length === 28 && table.every(x => x.ok),
    "The other 28 models, each put on the hole of its frame size in place of the one before: every one becomes the flow's fan with its own name, free flow and highest pressure from its data sheet",
    { table }, await snap(pg, "flow-all-models"));
}
if (ONLY === "models") { await finish(browser, pg); process.exit(0); }

// ---- one fan turned over: it now blows out
await pg.click("#cm-t-assembly").catch(() => {});
await turn(placed[80].id, 80, false, placed[80].thick ?? 25);
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
const g5 = await seen(placed[80].id), r5 = await rows();
check("FC-5", !!g5 && g5.out && r5.filter(x => /blows out/.test(x)).length === 1,
  "The 80 mm fan turned over on its hole (frame the other way up): the flow now has it blowing out of the chamber, the other nine still in",
  { g5, rows: r5 }, await snap(pg, "flow-one-out"));
await pg.click("#cm-t-assembly").catch(() => {});
await turn(placed[80].id, 80, true, placed[80].thick ?? 25);

// ---- a radial blower beside a hole is not a flow source: the study must not take it, and should say so
await card("blower51");
const nB = (await comps()).length;
await pg.getByRole("button", { name: blowers[0], exact: true }).click();
await pg.waitForTimeout(250);
await pg.getByRole("button", { name: "Insert without a hole" }).click();
await pg.waitForFunction(k => window.__sv.asm.doc.components.length === k + 1 && !window.__sv.asm.building, nB, { timeout: 300000 });
await pg.click("#asm-pm .pm-ok").catch(() => {});
await idle(pg);
const blower = (await comps()).at(-1).id;
await pg.click(`#asm-tree [data-id="${blower}"]`);
await pg.click('#asm-tools [data-ac="move"]');
await pg.waitForSelector("#asm-pm input[data-pose]");
for (const [k, v] of [["x", 240], ["y", -150], ["z", D]]) { await pg.fill(`#asm-pm input[data-pose="${k}"]`, String(v)); await pg.press(`#asm-pm input[data-pose="${k}"]`, "Enter"); await pg.waitForTimeout(250); }
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await building();
await idle(pg);
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(800);
const f6 = await fs(), note6 = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="fanblower"]')?.textContent ?? "");
check("FC-6", f6.openings.length === 11 && !f6.openings.some(o => o.comp === blower) && /blower/i.test(note6),
  "A radial blower from the Toolbox standing on the chamber is not taken as a flow source (it has no round hole to blow through), and the Study tab says so by name",
  { note6, openings: f6.openings.length, lost: f6.fans }, await snap(pg, "flow-blower"));
await pg.click("#cm-t-assembly").catch(() => {});
await remove(blower);
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(600);
if (ONLY === "blower") { await finish(browser, pg); process.exit(0); }

// ---- solve with all ten blowing in
await regionDone();
const t7 = Date.now();
await simCmd(pg, "solve");
await pg.waitForTimeout(2000);
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && !s.flow.solving; }, null, { timeout: 3600000, polling: 2000 });
await pg.waitForTimeout(1500);
const f7 = await fs(), res = f7.result, per = [];
let good7 = !!res && !f7.error;
if (res) {
  for (const s of SIZES) {
    const i = f7.openings.findIndex(o => o.comp === placed[s].id), q = res.openings[i]?.q ?? NaN, free = f7.openings[i].flow;
    per.push({ size: s, model: placed[s].model, q: +(q * 3600).toFixed(2), free: +(free * 3600).toFixed(2), share: +(q / free).toFixed(3), adds: res.openings[i]?.jump ?? null });
    if (!(q > 0.2 * free && q <= 1.001 * free)) good7 = false;
  }
  const sum = res.openings.reduce((a, o) => a + o.q, 0), inn = res.openings.reduce((a, o) => a + Math.max(0, o.q), 0);
  per.push({ balance: sum / inn });
  if (Math.abs(sum / inn) > 0.01) good7 = false;
}
check("FC-7", good7,
  "Solved with all ten sizes blowing into the chamber against the wide slot: every fan moves air inwards at 20 to 100 % of its data sheet free flow (the weakest, 10.6 Pa at most, works against the 6 to 7 Pa the others make), and what goes in comes out of the slot",
  { per, error: f7.error, cells: res?.cells ?? null, iterations: res?.iterations ?? null, converged: res?.converged ?? null, s: (Date.now() - t7) / 1000 }, await snap(pg, "flow-solved"));
if (await pg.locator('#sim-tools [data-s="results"]').count()) { await pg.click('#sim-tools [data-s="results"]').catch(() => {}); await pg.waitForTimeout(4000); await snap(pg, "flow-streams"); }
await finish(browser, pg);
