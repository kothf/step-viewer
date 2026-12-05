// A closed enclosure (docs/FRS-flow.md FR-FHT-003): a block made by hand, Air inside clicked on its top; first solid
// (the click finds no closed air), then shelled with no face removed (the air inside is found and closes); the study
// asks for heat with gravity and a held wall, then solves.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("flowenclosure");
const W = 80, H = 60, D = 40, T = 3;

await makeBlock(pg, W, H, D);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const sim = () => pg.evaluate(() => window.__sv.sim.state());
const region = async (before) => {
  if (before) await pg.waitForFunction(b => JSON.stringify(window.__sv.sim.state().flow.region) !== b, JSON.stringify(before), { timeout: 30000 }).catch(() => {});
  await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return s && s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await sim()).flow.region; };
const regline = () => pg.evaluate(() => document.querySelector('#sim-tree [data-v="region"]')?.textContent ?? "");

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
await pg.selectOption('#sim-tree [data-k="fluid"]', "Air");
await idle(pg);

// FE-1: Air inside is on the bar; pressed, a click on the solid block's top finds no closed air
const btn = await pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="air"]'); return b ? { text: b.textContent, dis: b.disabled } : null; });
await pg.click('#sim-tools [data-s="air"]');
const pressed = await pg.evaluate(() => document.querySelector('#sim-tools [data-s="air"]')?.getAttribute("aria-pressed"));
const top = await screenOf(pg, [W / 4, H / 4, D]);
await clickAt(pg, top);
await idle(pg);
const r1 = await region(), l1 = await regline(), f1 = (await sim()).flow;
check("FE-1", btn && !btn.dis && pressed === "true" && !!f1.inside && !f1.airWant && (r1.leak || !(r1.volume > 0)) && /Not closed|No air/.test(l1),
  "Air inside on the bar; a click on a solid block says no closed air is there", { btn, pressed, inside: f1.inside, region: { ...r1, leak: !!r1.leak }, l1 }, await snap(pg, "enclosure-solid"));

// FE-2: the block shelled with no face removed: the region closes by itself, the dot sits in the air inside
await cmd(pg, "Shell");
await pg.waitForTimeout(500);
const th = await pg.$('#mc-pm input[data-num="thickness"]');
await th.fill(String(T)); await th.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.click("#cm-t-simulation");
await idle(pg);
const r2 = await region(r1), l2 = await regline(), f2 = (await sim()).flow;
const vol = (W - 2 * T) * (H - 2 * T) * (D - 2 * T) * 1e-9, seed = f2.seed;
const inAir = seed && seed[0] > -W / 2 + T && seed[0] < W / 2 - T && seed[1] > -H / 2 + T && seed[1] < H / 2 - T && seed[2] > T && seed[2] < D - T;
check("FE-2", f2.region.closed && Math.abs(r2.volume / vol - 1) < 0.08 && /Closed enclosure/.test(l2) && inAir && f2.marks.includes("air"),
  "After the shell the air inside is found: the region closes, its volume is the cavity's, a dot marks it", { volume: r2.volume, want: vol, l2, seed, marks: f2.marks }, await snap(pg, "enclosure-closed"));

// FE-3: what the study still needs: heat with gravity, then a wall the heat leaves through; then it is ready
const why = () => pg.evaluate(() => document.querySelector('#sim-tools [data-s="solve"]')?.getAttribute("aria-description") ?? document.querySelector('#sim-tools [data-s="solve"]')?.title ?? "");
const w0 = await why();
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
const label = await pg.evaluate(() => document.querySelector("#sim-tree .sim-fheat")?.textContent ?? "");
const fdown = await pg.$('#sim-tree [data-k="fdown"]');
const down = fdown ? await fdown.inputValue() : "";
await pg.selectOption('#sim-tree [data-k="fwalls"]', "none");
await idle(pg);
const w1 = await why();
await pg.selectOption('#sim-tree [data-k="fwalls"]', "temp");
await idle(pg);
const w2 = await why(), dis2 = await pg.evaluate(() => document.querySelector('#sim-tools [data-s="solve"]')?.disabled);
check("FE-3", /Heat|gravity/.test(w0) && /Starts at/.test(label) && down === "−Z" && /no way out/.test(w1) && !dis2,
  "Solve says what a closed enclosure needs: heat (gravity down by itself), then a wall at a temperature; then it is ready", { w0, w1, w2, dis2, down, label: label.slice(0, 120) }, await snap(pg, "enclosure-ready"));

// FE-4: the solve runs: the air ends at the walls' temperature
await pg.fill('#sim-tree [data-k="fwallv"]', "20");
await pg.press('#sim-tree [data-k="fwallv"]', "Enter");
await idle(pg);
await pg.fill('#sim-tree [data-k="fheatin"]', "40");
await pg.press('#sim-tree [data-k="fheatin"]', "Enter");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
const f4 = (await sim()).flow;
check("FE-4", f4.result && !f4.error && f4.result.heat && Math.abs(f4.result.heat.tmax - 20) < 2,
  "The enclosure solves: with every wall at 20 °C the air ends at 20 °C", { heat: f4.result?.heat, error: f4.error, it: f4.result?.iterations }, await snap(pg, "enclosure-solved"));

// FE-6 (FR-FHT-004): Heat through the part, then Radiation between faces… opens the part's study with that item started
await pg.evaluate(() => document.querySelector('#sim-tree [data-a="fcht"]')?.scrollIntoView({ block: "center" }));
await pg.click('#sim-tree [data-a="fcht"]');
await idle(pg);
const r6 = await pg.evaluate(() => { const b = document.querySelector('#sim-tree [data-a="fradx"]'); return b ? { text: b.textContent, help: document.getElementById(b.getAttribute("aria-describedby"))?.textContent ?? "" } : null; });
await pg.click('#sim-tree [data-a="fradx"]');
await idle(pg);
const s6 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { kind: s.kind, name: s.studyName, pm: !!document.querySelector("#sim-pm .pm-ok"), sides: document.querySelectorAll('#sim-pm .sim-faces[data-side]').length, title: document.querySelector("#sim-pm .pm-head")?.textContent ?? "" }; });
check("FE-6", r6 && /Radiation between faces/.test(r6.text) && /radiate/.test(r6.help) && s6.kind === "thermal" && /Part of/.test(s6.name) && s6.pm && s6.sides === 2,
  "With air, Radiation between faces… under the part's link opens the part's thermal study with a radiation item ready for two sets of faces", { r6, s6 }, await snap(pg, "enclosure-radx"));
await pg.keyboard.press("Escape");
await idle(pg);
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);

// FE-5: Air inside is a row under Openings; its × takes it away
const row = await pg.evaluate(() => document.querySelector('#sim-tree .sim-row[data-id="@air"]')?.textContent ?? "");
await pg.click('#sim-tree [data-a="airdel"]');
await idle(pg);
const f5 = (await sim()).flow;
check("FE-5", /Air inside/.test(row) && !f5.inside && !f5.region, "Air inside shows as a row under Openings; its × takes it away", { row, inside: f5.inside, region: f5.region }, await snap(pg, "enclosure-deleted"));
await finish(browser, pg);
