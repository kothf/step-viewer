// Flow analysis, set-up (docs/FRS-flow.md FL1): a tube made by hand, Flow on the Simulation bar, a flow study, the
// fluid, openings made by clicking the pipe ends, the leak line while one end is open, the closed region.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flow");
const R = 15, r = 10, L = 80;

// the tube: two circles on Top, extruded
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
for (const q of [R, r]) {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, [0, 0, 0]));
  await clickAt(pg, await screenOf(pg, [q, 0, 0]));
  await pg.keyboard.press("Escape");
}
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill(String(L)); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const region = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await flow()).region; };
const line = () => pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="region"]'); return p ? { state: p.dataset.state, text: p.textContent } : null; });
const btn = s => pg.evaluate(s => { const b = document.querySelector(`#sim-tools [data-s="${s}"]`); return b ? { dis: b.disabled, why: b.dataset.why ?? "", on: b.getAttribute("aria-pressed") ?? b.getAttribute("aria-checked") } : null; }, s);

// FL-1: Flow is the third analysis of the Simulation bar; with no flow study the tab says what one does and starts it.
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
const empty = await pg.evaluate(() => document.querySelector("#sim-tree .sim-empty")?.textContent ?? "");
const b1 = { mode: await btn("mode-flow"), inflow: await btn("inflow"), solve: await btn("solve") };
check("FL-1", b1.mode?.on === "true" && /flow study/i.test(empty) && b1.inflow?.dis && /Start a flow study/.test(b1.inflow.why) && b1.solve?.dis, "Flow mode with no study: a start card, the opening commands off and saying why", { empty, b1 }, await snap(pg, "flow-empty"));

// FL-2: a new flow study has water, no openings, and tells what to click.
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
const f2 = await flow(), l2 = await line();
const kv = await pg.evaluate(() => ({ rho: document.querySelector('#sim-tree [data-v="frho"]')?.textContent, mu: document.querySelector('#sim-tree [data-v="fmu"]')?.textContent, none: document.querySelector("#sim-tree .sim-openings .sim-none")?.textContent }));
check("FL-2", f2.fluid?.name === "Water" && /998/.test(kv.rho ?? "") && l2?.state === "empty" && /pipe end/.test(kv.none ?? ""), "New flow study: water at 20 °C, the Region line and the empty list say to click the pipe ends", { fluid: f2.fluid, kv, l2 }, await snap(pg, "flow-new"));

// FL-3: the pointer on the top rim lights the lid; a click opens the Opening panel as an inlet flow rate.
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(400);
const h3 = (await flow()).hover, imgH = await snap(pg, "flow-hover");
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const p3 = await pg.evaluate(() => ({ title: document.querySelector("#sim-pm h3")?.textContent, kind: document.querySelector('#sim-pm [data-k="okind"]')?.value, lid: document.querySelector('#sim-pm [data-v="olid"]')?.textContent, focus: document.activeElement?.dataset?.k }));
check("FL-3", h3 && Math.abs(h3.r - r) < 0.5 && p3.title === "Opening" && p3.kind === "inflow" && /Ø 20/.test(p3.lid ?? "") && p3.focus === "oval", "Hovering the end face finds the bore's lid (Ø 20); a click opens the panel as an inlet flow rate with the value focused", { h3, p3 }, imgH);

// FL-4: ✓ without a value says what to type and keeps the panel; 2 L/min is taken with its unit.
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(200);
const bad = await pg.evaluate(() => document.querySelector('#sim-pm [data-v="ovalbad"]')?.textContent ?? "");
await pg.fill('#sim-pm [data-k="oval"]', "2 L/min");
await pg.press('#sim-pm [data-k="oval"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const f4 = await flow();
check("FL-4", /flow rate above 0/.test(bad) && f4.openings.length === 1 && Math.abs(f4.openings[0].value - 2e-3 / 60) < 1e-9 && f4.openings[0].text === "2 L/min" && !f4.edit, "An empty value is refused beside the field; 2 L/min is stored in m³/s and shown as typed", { bad, o: f4.openings[0] });

// FL-5: one opening: the region is not closed, the leak line runs out of the other end.
const r5 = await region(), l5 = await line(), img5 = await snap(pg, "flow-leak");
const tip = r5?.leak ? r5.leak.slice(-3) : null;
check("FL-5", r5?.state === "done" && !!r5.leak && tip[2] < 0 && l5?.state === "bad" && /red line/.test(l5.text) && f4.marks.includes("lid:o1"), "With one end open the Region line says so and a red line leaves through the other end", { tip, l5, marks: (await flow()).marks }, img5);

// FL-6: the view turned over; the bottom end clicked becomes an outlet open to the atmosphere; the region closes.
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(900);
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const k6 = await pg.evaluate(() => ({ kind: document.querySelector('#sim-pm [data-k="okind"]')?.value, val: document.querySelector('#sim-pm [data-k="oval"]')?.value }));
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const r6 = await region(), l6 = await line(), want = Math.PI * r * r * L * 1e-9;
const img6 = await snap(pg, "flow-closed");
check("FL-6", k6.kind === "pressure" && r6?.closed && !r6.leak && Math.abs(r6.volume - want) < 0.08 * want && l6?.state === "ok" && /25\.\d cm³|2[45]\.\d cm³/.test(l6.text), "The second pipe end starts as an outlet at 0 Pa; the region closes with the bore's volume", { k6, volume: r6?.volume, want, l6 }, img6);

// FL-7: Show region draws it; the rows read "in, 2 L/min" and "open to atmosphere"; Solve is ready.
const s7 = await btn("region");
await pg.click('#sim-tools [data-s="region"]');
await pg.waitForTimeout(400);
const f7 = await flow(), rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row .sim-meta")].map(e => e.textContent));
const solve = await btn("solve");
const none = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="flownone"]')?.textContent ?? "");
check("FL-7", !s7.dis && f7.showRegion && f7.marks.includes("region") && /in, 2 L\/min/.test(rows[0] ?? "") && /atmosphere/.test(rows[1] ?? "") && solve && !solve.dis && /Not solved yet/.test(none) && f7.ready, "Show region draws the fluid; the opening rows read as set; Solve is ready", { rows, solve, none, marks: f7.marks }, await snap(pg, "flow-region"));
await pg.click('#sim-tools [data-s="region"]');

// FL-9: Solve runs with a progress line and a Stop button in the status bar, then the Study tab shows the numbers.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForSelector("#st-sim .st-sim-bar", { timeout: 20000 });
const run = await pg.evaluate(() => ({ text: document.querySelector("#st-sim .st-sim-t")?.textContent, stop: document.querySelector('#st-sim [data-a="simstop"]')?.textContent, bar: !!document.querySelector('#sim-tools [data-s="stop"]'), line: document.querySelector("#sim-tree .sim-run-t")?.textContent }));
const imgRun = await snap(pg, "flow-solving");
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
await pg.waitForTimeout(300);
const f9 = await flow(), r9 = f9.result;
const t9 = await pg.evaluate(() => ({ drop: document.querySelector('#sim-tree [data-v="fdrop"]')?.textContent, through: document.querySelector('#sim-tree [data-v="fthrough"]')?.textContent, regime: document.querySelector('#sim-tree [data-v="fregime"]')?.textContent, rows: [...document.querySelectorAll("#sim-tree .sim-flowtable tbody tr")].map(r => r.textContent), status: !document.getElementById("st-sim").hidden }));
const Q = 2e-3 / 60;
check("FL-9", !!run.text && run.stop === "Stop" && run.bar && r9 && r9.converged && !r9.stale && Math.abs(r9.openings[0].q - Q) < 0.02 * Q && Math.abs(r9.openings[1].q + Q) < 0.02 * Q && r9.drop > 0.68 && r9.drop < 6 && !r9.turbulent && /Pa/.test(t9.drop ?? "") && /2 L\/min/.test(t9.through ?? "") && /Laminar/.test(t9.regime ?? "") && t9.rows.length === 2 && /in/.test(t9.rows[0]) && /out/.test(t9.rows[1]) && !t9.status,
  "Solve shows its progress in the status bar with Stop; then 2 L/min in and out, a pressure drop above the developed-pipe value, laminar", { run, t9, drop: r9?.drop, cells: r9?.cells, iterations: r9?.iterations, s: r9 ? r9.ms / 1000 : null, threads: r9?.threads, error: f9.error }, imgRun);
await snap(pg, "flow-results");

// FL-10: another grid level makes the numbers out of date; undo makes them current again.
await pg.selectOption('#sim-tree [data-k="flevel"]', "3");
await idle(pg);
const stale = await pg.evaluate(() => ({ note: document.querySelector('#sim-tree [data-v="flowstale"]')?.textContent ?? "", level: window.__sv.sim.state().flow.level, stale: window.__sv.sim.state().flow.result?.stale }));
const img10 = await snap(pg, "flow-stale");
await pg.keyboard.press("Control+z");
await idle(pg);
const fresh = await pg.evaluate(() => ({ note: document.querySelector('#sim-tree [data-v="flowstale"]')?.textContent ?? "", level: window.__sv.sim.state().flow.level, stale: window.__sv.sim.state().flow.result?.stale }));
check("FL-10", stale.level === 3 && stale.stale && /Out of date/.test(stale.note) && fresh.level === 4 && fresh.stale === false && !fresh.note, "Grid level 3: the results say they are out of date; undo: current again", { stale, fresh }, img10);

// FL-11: the solved study shows its plots: a cut plane coloured by speed, streamlines from the inlet, and a panel with the scale.
const plot = () => pg.evaluate(() => { const p = window.__sv.sim.state().flow.plot, lg = document.querySelector("#sim-legend"); let inScene = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.flow === "slice" || o.userData.flow === "streams") inScene++; }); return { ...p, inScene, legend: !lg.hidden, min: lg.querySelector("[data-v=min]")?.textContent, max: lg.querySelector("[data-v=max]")?.textContent, at: lg.querySelector("[data-v=fat]")?.textContent, text: lg.innerText, results: document.querySelector('#sim-tools [data-s="results"]')?.getAttribute("aria-pressed") ?? document.querySelector('#sim-tools [data-s="results"]')?.className }; });
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 20000 });
const p11 = await plot();
await pg.evaluate(() => { const v = window.__sv.viewer.getView(); window.__sv.viewer.setView({ ...v, p: [v.t[0] + 90, v.t[1] - 120, v.t[2] + 70] }, false); });
await pg.waitForTimeout(400);
check("FL-11", p11.legend && p11.shown.includes("slice") && p11.shown.includes("streams") && p11.inScene === 2 && p11.lines >= 8 && p11.slice.n > 100 && p11.slice.vmax > 0.03 && p11.slice.vmax <= p11.range.v * 1.5 + 1e-9 && p11.min === "0" && Number(p11.max) > 0.03 && /mm/.test(p11.at ?? ""),
  "After the solve the view shows a cut plane through the tube coloured by speed and streamlines from the inlet; the panel has the scale in m/s", { lines: p11.lines, slice: p11.slice, range: p11.range, min: p11.min, max: p11.max, at: p11.at, text: p11.text }, await snap(pg, "flow-plots"));

// FL-12: the slider moves the plane, the axis turns it, Pressure recolours it.
const pos = pg.locator('#sim-legend [data-k="fpos"]');
await pos.focus();
for (let i = 0; i < 20; i++) await pg.keyboard.press("ArrowRight");
await pg.waitForFunction(a => { const s = window.__sv.sim.state().flow.plot.slice; return s && Math.abs(s.at - a) > 1e-6; }, p11.slice.at, { timeout: 10000 });
const moved = await plot();
const focusKept = await pg.evaluate(() => document.activeElement?.dataset?.k === "fpos");
await pg.selectOption('#sim-legend [data-k="faxis"]', String((p11.slice.axis + 1) % 3));
await pg.waitForFunction(a => window.__sv.sim.state().flow.plot.slice?.axis === a, (p11.slice.axis + 1) % 3, { timeout: 10000 });
const turned = await plot();
const img12a = await snap(pg, "flow-plane-across");
await pg.selectOption('#sim-legend [data-k="fkind"]', "p");
await pg.waitForTimeout(300);
const pres = await plot();
check("FL-12", moved.slice.at > p11.slice.at && focusKept && moved.at !== p11.at && turned.slice.axis === (p11.slice.axis + 1) % 3 && turned.pos === 0.5 && pres.kind === "p" && /Pa/.test(pres.text) && Number(pres.max) > Number(pres.min),
  "Arrow keys on Position move the plane and keep the focus; another axis turns the plane; Pressure shows the scale in Pa", { from: p11.at, to: moved.at, focusKept, axis: turned.slice.axis, pos: turned.pos, kind: pres.kind, pres: { min: pres.min, max: pres.max } }, img12a);
await snap(pg, "flow-plane-pressure");

// FL-13: × hides the plots, Results on the bar brings them back; streamlines can be turned off.
await pg.click('#sim-legend [data-a="fclose"]');
await pg.waitForTimeout(300);
const hid = await plot();
await pg.click('#sim-tools [data-s="results"]');
await pg.waitForFunction(() => window.__sv.sim.state().flow.plot.shown.includes("slice"), null, { timeout: 10000 });
await pg.uncheck('#sim-legend [data-k="fstreams"]');
await pg.waitForTimeout(300);
const noLines = await plot();
await pg.check('#sim-legend [data-k="fstreams"]');
await pg.selectOption('#sim-legend [data-k="fkind"]', "speed");
await pg.waitForTimeout(300);
const again = await plot();
check("FL-13", !hid.legend && hid.shown.length === 0 && !hid.on && noLines.legend && noLines.shown.includes("slice") && !noLines.shown.includes("streams") && again.shown.includes("streams"),
  "× hides the plots and the panel; Results brings them back; Streamlines unticked leaves the plane alone", { hid: hid.shown, noLines: noLines.shown, again: again.shown }, await snap(pg, "flow-plots-back"));

// FL-8: the fluid changed to air; undo brings water back; deleting the outlet opens the region again.
await pg.selectOption('#sim-tree [data-k="fluid"]', "Air");
await idle(pg);
const air = (await flow()).fluid;
await pg.keyboard.press("Control+z");
await idle(pg);
const back = (await flow()).fluid;
await pg.click('#sim-tree .sim-openings .sim-row:nth-child(2) [data-a="odel"]');
await idle(pg);
const r8 = await region(), l8 = await line();
check("FL-8", air?.name === "Air" && back?.name === "Water" && (await flow()).openings.length === 1 && !!r8?.leak && l8?.state === "bad", "Fluid is an undo step; without its outlet the region leaks again", { air, back, l8 }, await snap(pg, "flow-reopened"));

await finish(browser, pg);
