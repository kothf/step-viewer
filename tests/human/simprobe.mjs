// The Probe command of the Simulation bar, in thermal and structural studies: off until solved, pressed while on,
// the value follows the pointer before a click pins it, × removes a probe, Esc ends probing.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("simprobe");
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const solved = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 }); await pg.waitForTimeout(500); };
const btn = () => pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="probe"]'); return b ? { dis: b.disabled, pressed: b.getAttribute("aria-pressed"), why: b.dataset.why ?? "" } : null; });
const hover = () => pg.evaluate(() => { const h = document.querySelector("#sim-hoverval"); return h && !h.hidden ? h.textContent : ""; });
const top = async () => clickAt(pg, await screenOf(pg, [-30, 0, 20]));

// PR-1: thermal study set up; Probe sits beside Results and is off until the study is solved.
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="heat"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.check('#sim-pm [data-k="body"]');
await pg.fill('#sim-pm [data-n="value"]', "10 W");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="temp"]');
await top();
await pg.waitForTimeout(250);
await pg.fill('#sim-pm [data-q="temp"]', "40");
await pg.press('#sim-pm [data-q="temp"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const b0 = await btn();
const order = await pg.evaluate(() => [...document.querySelectorAll("#sim-tools [data-s]")].map(b => b.dataset.s).filter(s => ["results", "probe", "report"].includes(s)));
check("PR-1", b0 && b0.dis && /Solve/.test(b0.why) && order.join() === "results,probe,report", "the thermal bar has Probe between Results and Report, off and saying why until the study is solved", { b0, order }, await snap(pg, "simprobe-off"));

// PR-2: solved; Probe on, the temperature follows the pointer on the front face before any click.
await pg.click('#sim-tools [data-s="solve"]');
await solved();
const sT = await sim(), T = sT.thermal, bx = sT.plotBox;
await pg.click('#sim-tools [data-s="probe"]');
await pg.waitForTimeout(200);
// the middle of the front face (the block was drawn by clicks, so take its real box)
const [px, py] = await screenOf(pg, [(bx[0] + bx[3]) / 2, bx[1], (bx[2] + bx[5]) / 2]), p = { x: px, y: py };
await pg.mouse.move(p.x, p.y);
await pg.waitForTimeout(300);
const h = await hover(), b1 = await btn(), stHint = await pg.evaluate(() => document.querySelector("#st-hint")?.textContent ?? "");
const hv = Number(h.replace(",", ".").match(/[\d.]+/)?.[0]);
// a slab heated throughout and held at its top: T(z) = 40 + rise·(1 − (z/t)²), so mid-height is 3/4 of the rise
const want = 40 + 0.75 * (T.max - 40);
check("PR-2", /^Probe: click the model to pin the temperature/.test(stHint) && b1.pressed === "true" && /°C$/.test(h) && Math.abs(hv - want) < 0.05 * (T.max - 40), "with Probe on, the temperature under the pointer shows before a click; at mid-height it is 3/4 of the rise above 40 °C", { h, want, max: T.max, b1, stHint }, await snap(pg, "simprobe-hover"));

// PR-3: a click pins it; it is listed in the Study tab; × removes it; Esc ends probing.
await pg.mouse.click(p.x, p.y);
await pg.waitForTimeout(300);
const s3 = await sim();
const pin = await pg.evaluate(() => document.querySelector("#sim-probes [data-probe] span")?.textContent ?? "");
const rows = await pg.evaluate(() => document.querySelectorAll("#sim-tree [data-probe-row]").length);
const img3 = await snap(pg, "simprobe-pinned");
await pg.click('#sim-probes [data-rm="0"]');
await pg.waitForTimeout(200);
const n3 = (await sim()).probes.length;
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);
const b3 = await btn(), h3 = await hover(), st3 = await pg.evaluate(() => document.querySelector("#st-hint")?.textContent ?? "");
check("PR-3", s3.probes.length === 1 && Math.abs(s3.probes[0] - hv) < 0.05 && /°C$/.test(pin) && rows === 1 && n3 === 0 && b3.pressed === "false" && !h3 && !/^Probe/.test(st3), "a click pins the temperature and lists it in the Study tab; × removes it, Esc turns Probe off and the value under the pointer goes", { probes: s3.probes, pin, rows, n3, b3, h3 }, img3);

// PR-4: structural: a static study of the same block, fixed at the top, gravity; Probe reads displacement.
await pg.click('#sim-tools [data-s="mode-structural"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tools [data-s="fixed"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await top();
await pg.waitForTimeout(250);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="gravity"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const b4a = await btn();
await pg.click('#sim-tools [data-s="solve"]');
await solved();
await pg.click('#sim-tools [data-s="probe"]');
await pg.waitForTimeout(200);
await pg.mouse.move(p.x, p.y);
await pg.waitForTimeout(300);
const h4 = await hover();
await pg.mouse.click(p.x, p.y);
await pg.waitForTimeout(300);
const s4 = await sim();
check("PR-4", b4a.dis && s4.kind === "static" && !s4.error && h4 !== "" && s4.probes.length === 1 && Number.isFinite(s4.probes[0]), "the structural bar has the same Probe: off before solving, then the plotted value follows the pointer and a click pins it", { b4a, h4, probes: s4.probes, error: s4.error }, await snap(pg, "simprobe-structural"));
await pg.keyboard.press("Escape");

await finish(browser, pg);
