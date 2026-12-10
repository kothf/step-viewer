// Flow analysis, wind tunnel (docs/FRS-flow.md FL2): a block made by hand, a wind tunnel study, wind, ground, tunnel
// size, the box and the wind arrow on the model, Solve, the forces table and the plots around the model.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunnel");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const txt = v => pg.evaluate(v => document.querySelector(`#sim-tree [data-v="${v}"]`)?.textContent ?? null, v);
const btn = s => pg.evaluate(s => { const b = document.querySelector(`#sim-tools [data-s="${s}"]`); return b ? { dis: b.disabled, why: b.dataset.why ?? "", on: b.getAttribute("aria-pressed") } : null; }, s);

// WT-1: the start card offers a wind tunnel study beside the flow study.
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
const card = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-empty button")].map(b => b.textContent.trim()));
check("WT-1", card.some(c => /wind tunnel/i.test(c)) && card.length === 2, "The start card has two choices: flow through the part, or wind around it", { card }, await snap(pg, "tunnel-empty"));

// WT-2: a new wind tunnel study: air, 10 m/s along +X, tunnel drawn, Reynolds and Mach shown, ready to solve.
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
const f2 = await flow();
const s2 = { re: await txt("tre"), mach: await txt("tmach"), box: await txt("tbox"), block: await txt("tblock"), solve: await btn("solve"), speed: await pg.inputValue('#sim-tree [data-k="tspeed"]'), wind: await pg.inputValue('#sim-tree [data-k="twind"]') };
check("WT-2", f2.fluid?.name === "Air" && f2.tunnel && f2.marks.includes("tunnel") && f2.marks.some(m => m.startsWith("wind:")) && !!s2.re && !!s2.mach && !!s2.box && s2.solve && !s2.solve.dis,
  "New wind tunnel study: air, a wind speed and direction, the tunnel box and wind arrow drawn, Reynolds and Mach numbers, Solve ready", { tunnel: f2.tunnel, marks: f2.marks, s2 }, await snap(pg, "tunnel-new"));

// WT-3: Show tunnel zooms out to the whole box and back.
await pg.click('#sim-tools [data-s="tzoom"]');
await pg.waitForTimeout(1200);
const z1 = (await flow()).tunnel.zoomed, img3 = await snap(pg, "tunnel-box");
await pg.click('#sim-tools [data-s="tzoom"]');
await pg.waitForTimeout(1200);
const z2 = (await flow()).tunnel.zoomed;
check("WT-3", z1 === true && z2 === false, "Show tunnel frames the whole tunnel; again goes back to the model", { z1, z2 }, img3);

// WT-4: wind speed with a unit, direction and ground are undo steps; the arrow follows.
const sp = pg.locator('#sim-tree [data-k="tspeed"]');
await sp.fill("72 km/h"); await sp.press("Tab");
await idle(pg);
const v4 = (await flow()).tunnel.speed;
await pg.selectOption('#sim-tree [data-k="twind"]', "-Y");
await idle(pg);
const d4 = await flow();
await pg.selectOption('#sim-tree [data-k="tground"]', "fixed");
await idle(pg);
const g4 = await flow(), img4 = await snap(pg, "tunnel-ground");
await pg.keyboard.press("Control+z");
await idle(pg);
const u4 = await flow();
await pg.keyboard.press("Control+z");
await idle(pg);
const w4 = await flow();
check("WT-4", Math.abs(v4 - 20) < 1e-9 && d4.tunnel.wind.axis === 1 && d4.tunnel.wind.sign === -1 && d4.marks.some(m => /^wind:.Y$/.test(m)) && g4.tunnel.ground === "fixed" && g4.marks.some(m => m.startsWith("ground:")) && u4.tunnel.ground === "none" && w4.tunnel.wind.axis === 0,
  "72 km/h is 20 m/s; the direction turns the arrow; a ground plane is drawn; Ctrl+Z takes each back", { v4, wind: d4.tunnel.wind, ground: g4.tunnel.ground, marks: g4.marks, undone: [u4.tunnel.ground, w4.tunnel.wind] }, img4);

// WT-5: a bad speed is refused beside the field and Solve says why.
await sp.fill("fast"); await sp.press("Tab");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-v="fbad"][data-for="tspeed"]')].map(e => e.textContent).find(x => /Not a speed/.test(x)) ?? null), keep = (await flow()).tunnel.speed;
await sp.fill("10"); await sp.press("Tab");
await idle(pg);
check("WT-5", !!bad && keep === 20 && (await flow()).tunnel.speed === 10, "A speed that is not a number is refused with a message that says what to type; the old value stays", { bad, keep });

// WT-6: a smaller tunnel raises the blockage and warns; Make larger puts the default back.
const side = pg.locator('#sim-tree [data-k="tsize"][data-s="side"]');
await side.fill("0.5"); await side.press("Tab");
await idle(pg);
const above = pg.locator('#sim-tree [data-k="tsize"][data-s="above"]');
await above.fill("0.5"); await above.press("Tab");
await idle(pg);
const warn = await txt("tblockwarn"), bl6 = await txt("tblock"), img6 = await snap(pg, "tunnel-blockage");
const larger = await pg.$('#sim-tree [data-a="tlarger"]');
if (larger) await larger.click();
await idle(pg);
const warn2 = await txt("tblockwarn"), bl7 = await txt("tblock");
check("WT-6", !!warn && !!larger && !warn2, "A tight tunnel warns about blockage and offers a larger one", { bl6, warn, bl7, warn2 }, img6);

// WT-7: Solve at grid level 1: progress in the status bar, then the forces table with drag and its coefficient.
await pg.selectOption('#sim-tree [data-k="flevel"]', process.env.LEVEL || "1");
await idle(pg);
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
const prog = await pg.evaluate(() => document.querySelector("#st-sim")?.textContent ?? ""), img7 = await snap(pg, "tunnel-solving");
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving; }, null, { timeout: 900000 });
await pg.waitForTimeout(1500);
const secs = (Date.now() - t0) / 1000;
const f7 = await flow();
const table = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-forcetable tr[data-tf]")].map(r => ({ k: r.dataset.tf, f: r.querySelector('[data-v="tforce"]')?.textContent, c: r.querySelector('[data-v="tcoef"]')?.textContent })));
const r7 = f7.tunnel.result;
check("WT-7", !f7.error && r7 && r7.cd > 0.5 && r7.cd < 3 && table.length === 3 && table[0].k === "drag" && /N/.test(table[0].f ?? ""),
  "The wind tunnel solves; the table lists drag, lift and side force with their coefficients", { secs, prog, error: f7.error, cd: r7?.cd, cl: r7?.cl, re: r7?.re, table, split: await txt("tsplit"), ref: await txt("tref"), grid: await txt("flowgrid"), mean: await txt("tmean") }, img7);
await snap(pg, "tunnel-results");

// WT-8: the plots: a plane of speed around the model and streamlines from upstream.
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 60000 }).catch(() => {});
await pg.waitForTimeout(800);
const p8 = (await flow()).plot;
check("WT-8", p8.shown.includes("slice") && p8.shown.includes("streams") && p8.lines > 10, "A speed plane through the model and streamlines from upstream are drawn", { shown: p8.shown, lines: p8.lines, lost: p8.lost, axis: p8.slice?.axis, range: p8.range }, await snap(pg, "tunnel-plots"));
await pg.click('#sim-tools [data-s="tzoom"]');
await pg.waitForTimeout(1200);
await snap(pg, "tunnel-plots-box");
await pg.click('#sim-tools [data-s="tzoom"]');
await pg.waitForTimeout(900);

// WT-9: a changed speed makes the results stale.
await sp.fill("15"); await sp.press("Tab");
await idle(pg);
const stale = await txt("flowstale");
check("WT-9", !!stale, "After the wind speed changes the results say they are out of date", { stale }, await snap(pg, "tunnel-stale"));

// WT-10: a symmetry plane through the middle of the model: half is solved, the drag stays about the same.
await sp.fill("10"); await sp.press("Tab");
await idle(pg);
const cdWhole = r7?.cd, cellsWhole = r7?.cells;
await pg.selectOption('#sim-tree [data-k="tsym"]', "m1");
await idle(pg);
await pg.waitForTimeout(400);
const f10 = await flow(), img10 = await snap(pg, "tunnel-symmetry");
check("WT-10", f10.marks.includes("symmetry:Y") && !!(await txt("tsymnote")), "Symmetry plane: the purple plane through the middle of the model is drawn and a note says which half is solved", { marks: f10.marks, symmetry: f10.tunnel.symmetry, note: await txt("tsymnote") }, img10);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving; }, null, { timeout: 900000 });
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 60000 }).catch(() => {});
await pg.waitForTimeout(1200);
const f11 = await flow(), r11 = f11.tunnel.result;
check("WT-11", !f11.error && r11?.half && r11.cells < 0.6 * cellsWhole && Math.abs(r11.cd / cdWhole - 1) < 0.15 && r11.cs === 0 && !!(await txt("thalf")),
  "Half the model solves with about half the cells and the whole model's drag; the results say that half was solved", { error: f11.error, cells: [cellsWhole, r11?.cells], cd: [cdWhole, r11?.cd], cl: r11?.cl, cs: r11?.cs, note: await txt("thalf"), lines: f11.plot.lines }, await snap(pg, "tunnel-symmetry-results"));

await finish(browser, pg);
