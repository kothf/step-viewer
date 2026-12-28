// Structural and thermal studies against hand-worked answers, second round (/mnt/project-files/tests/analysis-round2-tests.md):
// round faces other than cylinders as an axis, balanced parts with no support, tubes, holes in tension, heat in rods and tubes.
// Every step is a click or a key; ONLY=A1,B2 runs some rows, SHOTS=1 is not needed (each row saves its set-up and its result).
import { open, snap, idle, check, finish, clickAt, screenOf, simCmd, cmd } from "./lib.mjs";
import { scenarios, sketchOn, circle, rect, extrude, dim, num, ok, holeCut, part } from "./funclib.mjs";
const { browser, pg } = await open("analysis2");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const txt = sel => pg.evaluate(s => document.querySelector(s)?.textContent.trim() ?? null, sel);
const off = (a, b) => (typeof a === "number" ? a / b - 1 : NaN);
const near = (a, b, tol) => Math.abs(off(a, b)) <= tol;
const pct = (a, b) => `${a?.toPrecision?.(5)} / ${b.toPrecision(5)} = ${(100 * off(a, b)).toFixed(2)} %`;

/** A standard view from the Views menu over the model. */
const view = async (_pg, v) => {
  await pg.click('#hud [data-hud="views"]'); await pg.waitForTimeout(150);
  await pg.click(`#hud-views [data-view="${v}"]`); await pg.waitForTimeout(900);
  if (await pg.isVisible("#hud-views")) await pg.keyboard.press("Escape");
};
// ---- parts
const disc = async (dia, h, hole = 0) => {
  await sketchOn(pg, "Top (XY)");
  await circle(pg, [0, 0, 0], [dia / 2, 0, 0]);
  await dim(pg, [[0, dia / 2, 0]], [dia * 0.75, dia * 0.6, 0], dia);
  if (hole) { await circle(pg, [0, 0, 0], [hole / 2, 0, 0]); await dim(pg, [[0, -hole / 2, 0]], [dia * 0.75, -dia * 0.6, 0], hole); }
  await extrude(pg, h);
  await view(pg, "iso");
};
const block = async (l, w, h) => {
  await sketchOn(pg, "Top (XY)");
  await rect(pg, [-l / 2, -w / 2, 0], [l / 2, w / 2, 0]);
  await dim(pg, [[0, -w / 2, 0]], [0, -w, 0], l);
  await dim(pg, [[l / 2, 0, 0]], [l * 0.75, 0, 0], w);
  await extrude(pg, h);
  await view(pg, "iso");
};
const edgeTool = async (label, p, key, v) => {
  await cmd(pg, label); await pg.waitForTimeout(500);
  await clickAt(pg, await screenOf(pg, p)); await idle(pg);
  await num(pg, key, v);
  await ok(pg);
};
// ---- studies
const bar = async s => { if (!(await pg.isVisible("#sim-tools"))) await pg.click("#cm-t-simulation"); await simCmd(pg, s); await pg.waitForTimeout(250); };
const mat = async name => {
  await bar("mat");
  await pg.waitForSelector("#mat-dlg[open]");
  await pg.fill("#mat-q", name); await pg.waitForTimeout(300);
  await pg.click("#mat-dlg .mat-list li");
  await pg.click('#mat-dlg [data-a="ok"]');
  await idle(pg);
};
const thermalMode = async () => { await pg.click("#cm-t-simulation"); await pg.click('#sim-tools [data-s="mode-thermal"]'); await pg.waitForTimeout(200); };
/** Clicks faces: [view, world point], …; an item's panel is open. */
const faces = async (...list) => { for (const [v, p] of list) { if (v) await view(pg, v); await clickAt(pg, await screenOf(pg, p)); await pg.waitForTimeout(250); } };
const set = async (sel, v) => { await pg.fill(`#sim-pm ${sel}`, String(v)); await pg.press(`#sim-pm ${sel}`, "Tab"); await pg.waitForTimeout(80); };
const done = async () => { await pg.click("#sim-pm .pm-ok"); await idle(pg); if (await pg.isVisible("#sim-pm .pm-ok")) throw new Error("the panel stayed open: " + (await txt("#sim-pm"))?.slice(0, 160)); };
const count = () => txt("#sim-pm .sim-faces");
const solve = async id => {
  if (process.env.PASSES) { await pg.selectOption('#sim-tree [data-k="passes"]', process.env.PASSES); await idle(pg); await pg.fill('#sim-tree [data-k="tol"]', "0"); await pg.press('#sim-tree [data-k="tol"]', "Tab"); await idle(pg); }
  await view(pg, "iso");
  await snap(pg, `${id}-setup`);
  await bar("solve");
  await pg.waitForTimeout(300);
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error || document.querySelector("#sim-tree .sim-prob, #sim-tree .sim-row.bad")); }, null, { timeout: 280000 });
  await pg.waitForTimeout(500);
  return sim();
};
const relief = async () => { if (!(await pg.$('#sim-tree [data-k="relief"]'))) await bar("new"); await pg.check('#sim-tree [data-k="relief"]'); await idle(pg); };

const G = 210000 / 2.6;
await scenarios(pg, [
  ["A1", "50 N·m on the cone at a shaft's end twists it by T·L / (G·J)", async () => {
    await disc(20, 100);
    await edgeTool("Chamfer", [10 * Math.cos(-0.8), 10 * Math.sin(-0.8), 100], "distance", 5);
    await mat("S235");
    await bar("fixed"); await faces(["bottom", [0, 0, 0]]); await done();
    await bar("torque"); await faces(["iso", [7.5 * Math.cos(-0.8), 7.5 * Math.sin(-0.8), 97.5]]);
    const picked = await count();
    await set('[data-n="value"]', "50"); await snap(pg, "A1-panel"); await done();
    const r = await solve("A1");
    // the shaft's own stress is read half-way down: where the torque sets in, at the cone's edge, it is a little higher
    await bar("probe"); await clickAt(pg, await screenOf(pg, [10 * Math.cos(-0.8), 10 * Math.sin(-0.8), 50])); await pg.waitForTimeout(400);
    const mid = (await sim()).probes[0];
    const u = (50000 * 95 * 10) / (G * Math.PI * 5000), vm = Math.sqrt(3) * 50000 * 10 / (Math.PI * 5000);
    check("A1", !r.error && near(r.maxU, u, 0.03) && near(mid, vm, 0.02) && r.maxVm < 1.1 * vm && Math.abs(r.reactions[0].moment[2] + 50000) < 60, "a torque on a cone twists the shaft as the hand formula says",
      { picked, error: r.error, u: pct(r.maxU, u), mid: pct(mid, vm), peak: r.maxVm, M: r.reactions[0]?.moment }, await snap(pg, "A1-result"));
  }],
  ["A2", "a disc of 100 mm at 10,000 rpm about its fillet's axis: (3 + ν) ρ ω² R² / 8 in the middle", async () => {
    await disc(100, 10);
    await edgeTool("Fillet", [50 * Math.cos(-0.8), 50 * Math.sin(-0.8), 10], "radius", 2);
    await mat("S235"); await relief();
    await bar("centrifugal"); await faces(["iso", [49.4 * Math.cos(-0.8), 49.4 * Math.sin(-0.8), 9.4]]);
    const picked = await count();
    await set('[data-n="value"]', "10000"); await snap(pg, "A2-panel"); await done();
    const r = await solve("A2"), w = (10000 * Math.PI) / 30, vm = (3.3 / 8) * 7.85e-9 * w * w * 2500;
    check("A2", !r.error && near(r.maxVm, vm, 0.03), "the spin axis is taken from the fillet and the middle of the disc carries the hand value", { picked, error: r.error, vm: pct(r.maxVm, vm), relief: r.relief }, await snap(pg, "A2-result"));
  }],
  ["A3", "a hinge on the cone: a free turn is refused, with the foot held it shares the side load", async () => {
    await disc(20, 100);
    await edgeTool("Chamfer", [10 * Math.cos(-0.8), 10 * Math.sin(-0.8), 100], "distance", 5);
    await mat("S235");
    await bar("hinge"); await faces(["iso", [7.5 * Math.cos(-0.8), 7.5 * Math.sin(-0.8), 97.5]]); const picked = await count(); await snap(pg, "A3-panel"); await done();
    await bar("force"); await faces(["iso", [10 * Math.cos(-0.8), 10 * Math.sin(-0.8), 50]]);
    await pg.uncheck('#sim-pm [data-k="normal"]'); await set('[data-n="c0"]', "1000"); await set('[data-n="c2"]', "0"); await done();
    const r0 = await solve("A3-free"), said = await txt("#sim-tree .sim-prob, #sim-tree [data-v=error], #sim-tree .sim-err");
    await snap(pg, "A3-refused");
    await bar("fixed"); await faces(["bottom", [0, 0, 0]]); await done();
    const r = await solve("A3"), h = r.reactions?.[0]?.force?.[0], f = r.reactions?.[1]?.force?.[0];
    check("A3", !!r0.error && !r.error && Math.abs(h + f + 1000) < 1 && -h > 340 && -h < 520, "refused while it can turn; then the hinge takes between 3/8 and 1/2 of the 1000 N", { picked, refused: r0.error, said, hinge: h, foot: f, error: r.error }, await snap(pg, "A3-result"));
  }],
  ["A4", "a tube 20 / 40 with 10 MPa inside and no support (Lamé)", async () => {
    await disc(40, 20, 20);
    await mat("S235"); await relief();
    await bar("pressure"); await faces(["iso", [10 * Math.cos(2.35), 10 * Math.sin(2.35), 18]]); await set('[data-n="value"]', "10"); await done();
    const r = await solve("A4"), sh = (10 * 500) / 300, vm = Math.sqrt(sh * sh + 100 + 10 * sh), u = ((10 * 10) / 210000) * (500 / 300 + 0.3);
    check("A4", !r.error && near(r.maxVm, vm, 0.04) && near(r.maxU, u, 0.03), "bore stress and growth as Lamé's formulas", { error: r.error, vm: pct(r.maxVm, vm), u: pct(r.maxU, u) }, await snap(pg, "A4-result"));
  }],
  ["A5", "a strip 100 × 40 × 10 with a 10 mm hole pulled by 4000 N at both ends: 3.23 × 10 MPa beside the hole", async () => {
    await block(100, 40, 10);
    await holeCut(pg, 0, 0, 5, 10, 10);
    await mat("S235"); await relief();
    await bar("force"); await faces(["right", [50, 12, 5]]); await set('[data-n="value"]', "4000"); await pg.check('#sim-pm [data-k="flip"]'); await done();
    await bar("force"); await faces(["left", [-50, 12, 5]]); await set('[data-n="value"]', "4 kN"); await pg.check('#sim-pm [data-k="flip"]'); await done();
    const r = await solve("A5"), dw = 0.25, k = (3 - 3.14 * dw + 3.667 * dw ** 2 - 1.527 * dw ** 3) / (1 - dw);
    check("A5", !r.error && near(r.maxVm, 10 * k, 0.05), "the peak beside the hole is Peterson's factor times the pull", { error: r.error, vol: (await part(pg))?.volume, vm: pct(r.maxVm, 10 * k), a: r.accel }, await snap(pg, "A5-result"));
  }],
  ["A9", "the same strip held at one end: with large deflection (32.4 MPa in CalculiX), then 3D printed (102 MPa)", async () => {
    await block(100, 40, 10);
    await holeCut(pg, 0, 0, 5, 10, 10);
    await mat("S235");
    await bar("fixed"); await faces(["left", [-50, 12, 5]]); await done();
    await bar("force"); await faces(["right", [50, 12, 5]]); await set('[data-n="value"]', "4000"); await pg.check('#sim-pm [data-k="flip"]'); await done();
    await pg.check('#sim-tree [data-k="large"]'); await idle(pg);
    const r = await solve("A9-large"), n1 = await pg.$('#sim-tree [data-v="holenote"]');
    check("A9-large", !r.error && near(r.maxVm, 32.39, 0.05) && !n1, "large deflection: the peak beside the hole is CalculiX's", { error: r.error, vm: pct(r.maxVm, 32.39) }, await snap(pg, "A9-large-result"));
    await pg.uncheck('#sim-tree [data-k="large"]'); await idle(pg);
    await pg.check('#sim-tree input[data-k="print"]'); await idle(pg);
    for (const [k, v] of [["pinfill", "20"], ["pbot", "0.7"]]) { await pg.fill(`#sim-tree input[data-k="${k}"]`, v); await pg.press(`#sim-tree input[data-k="${k}"]`, "Tab"); await idle(pg); }
    const q = await solve("A9-print"), n2 = await txt('#sim-tree [data-v="holenote"]');
    check("A9-print", !q.error && near(q.maxVm, 102.2, 0.12) && !!n2, "printed: the wall beside the hole carries CalculiX's stress, and a note says it is less exact", { error: q.error, vm: pct(q.maxVm, 102.2), note: n2, print: q.print?.settings }, await snap(pg, "A9-print-result"));
  }],
  ["A6", "a bar between two walls warmed by 50 K: E α ΔT everywhere", async () => {
    await block(100, 20, 20);
    await mat("S235");
    await bar("sliding"); await faces(["right", [50, 0, 10]], ["left", [-50, 0, 10]], ["front", [0, -10, 10]], ["bottom", [0, 0, 0]]); const picked = await count(); await done();
    await bar("temperature"); await set('[data-n="value"]', "70"); await snap(pg, "A6-panel"); await done();
    const r = await solve("A6"), a = await pg.evaluate(() => window.__sv.modeller?.doc?.material?.alpha ?? null), vm = 210000 * 12e-6 * 50;
    check("A6", !r.error && near(r.maxVm, vm, 0.01), "the clamped, warmed bar carries E α ΔT", { picked, alpha: a, error: r.error, vm: pct(r.maxVm, vm) }, await snap(pg, "A6-result"));
  }],
  ["A7", "1 kg on the end of a clamped bar: first frequency", async () => {
    await block(100, 20, 20);
    await pg.click("#cm-t-simulation"); await bar("newmodal");
    await mat("S235");
    await bar("fixed"); await faces(["left", [-50, 0, 10]]); await done();
    await bar("mass"); await faces(["right", [50, 0, 10]]); await set('[data-q="mass"]', "1"); await done();
    const r = await solve("A7"), I = 20 ** 4 / 12, k = 1 / (1e6 / (3 * 210000 * I) + 100 / ((5 / 6) * G * 400)), m = 1e-3 + 0.2357 * 7.85e-9 * 40000, hz = Math.sqrt(k / m) / (2 * Math.PI);
    check("A7", !r.error && near(r.modes[0]?.hz, hz, 0.03), "the clamped bar with a mass on its end swings at √(k / m) / 2π", { error: r.error, hz: pct(r.modes[0]?.hz, hz), all: r.modes.slice(0, 3) }, await snap(pg, "A7-result"));
  }],
  ["A8", "model changes under a study: out of date, solved again, a gone face named", async () => {
    await disc(20, 100);
    await edgeTool("Chamfer", [10 * Math.cos(-0.8), 10 * Math.sin(-0.8), 100], "distance", 5);
    await mat("S235");
    await bar("fixed"); await faces(["bottom", [0, 0, 0]]); await done();
    await bar("torque"); await faces(["iso", [7.5 * Math.cos(-0.8), 7.5 * Math.sin(-0.8), 97.5]]); await set('[data-n="value"]', "50"); await done();
    const r1 = await solve("A8");
    await pg.click("#t-features").catch(() => pg.click("#tab-btn-features"));
    await pg.locator("#mc-tree .ft-row", { hasText: "Chamfer" }).first().click({ button: "right" });
    await pg.locator("#mc-menu button", { hasText: /^Suppress/ }).click(); await idle(pg);
    await pg.click("#cm-t-simulation"); await pg.click("#t-sim").catch(() => {});
    await pg.waitForTimeout(300);
    const stale = (await sim()).stale;
    await snap(pg, "A8-stale");
    await bar("solve"); await pg.waitForTimeout(1500);
    const said = await pg.evaluate(() => ({ prob: [...document.querySelectorAll("#sim-tree .sim-prob, #sim-tree .sim-err, #sim-tree .sim-warn")].map(e => e.textContent.trim()), toast: [...document.querySelectorAll(".toast")].map(e => e.textContent.trim()), bad: document.querySelectorAll("#sim-tree .sim-row.bad").length }));
    await snap(pg, "A8-gone");
    await pg.locator("#viewport canvas").first().focus(); await pg.keyboard.press("Control+z"); await idle(pg); await pg.waitForTimeout(500);
    const back = await sim();
    check("A8", !r1.error && stale && said.bad >= 1 && /Torque/.test(JSON.stringify(said)) && !back.stale && near(back.maxU, r1.maxU, 1e-9), "suppressing the chamfer marks the results out of date and names the torque whose face is gone; Undo brings the results back", { stale, said, back: { stale: back.stale, u: back.maxU } }, await snap(pg, "A8-undone"));
  }],
  ["B1", "a rod Ø10 × 100 hot at one end, cooled along its side: the fin formula", async () => {
    await disc(10, 100);
    await thermalMode(); await mat("S235");
    const k = 54, m = Math.sqrt((4 * 50) / (k * 0.01)), Q = Math.sqrt(50 * Math.PI * 0.01 * k * Math.PI * 25e-6) * 80 * Math.tanh(m * 0.1), tip = 20 + 80 / Math.cosh(m * 0.1);
    await bar("temp"); await faces(["bottom", [0, 0, 0]]); await set('[data-q="temp"]', "100"); await done();
    await bar("conv"); await faces(["iso", [5 * Math.cos(-0.8), 5 * Math.sin(-0.8), 50]]);
    await set('[data-q="hc"]', "50"); await set('[data-q="amb"]', "20"); await snap(pg, "B1-panel"); await done();
    const r = await solve("B1"), out = Math.max(...(r.thermal?.out ?? []));
    check("B1", !r.error && near(out, Q, 0.02) && Math.abs(r.thermal.min - tip) < 0.6, "the side gives off √(hPkA) θ tanh(mL) and the tip sits at θ / cosh(mL)", { error: r.error, Q: pct(out, Q), tip: [r.thermal?.min, tip] }, await snap(pg, "B1-result"));
  }],
  ["B2", "a tube 20 / 40 × 20, 100 °C inside and 20 °C outside: 2 π k L ΔT / ln 2", async () => {
    await disc(40, 20, 20);
    await thermalMode(); await mat("S235");
    await bar("temp"); await faces(["iso", [10 * Math.cos(2.35), 10 * Math.sin(2.35), 18]]); await set('[data-q="temp"]', "100"); await done();
    await bar("temp"); await faces(["iso", [20 * Math.cos(-0.8), 20 * Math.sin(-0.8), 10]]); await set('[data-q="temp"]', "20"); await done();
    const r = await solve("B2"), Q = (2 * Math.PI * 54 * 0.02 * 80) / Math.log(2), f = r.thermal?.out ?? [];
    check("B2", !r.error && near(Math.abs(f[0]), Q, 0.01) && Math.abs(f[0] + f[1]) < 0.01 * Q, "the heat through the wall is the hand value and what goes in comes out", { error: r.error, Q: pct(Math.abs(f[0]), Q), f }, await snap(pg, "B2-result"));
  }],
  ["B3", "20 W in a block cooled all round, over 10 minutes: one time constant after another", async () => {
    await block(100, 20, 20);
    await thermalMode(); await mat("S235");
    await bar("heat"); await pg.check('#sim-pm [data-k="body"]'); await set('[data-n="value"]', "20 W"); await done();
    await bar("conv"); await pg.check('#sim-pm [data-k="all"]'); await set('[data-q="hc"]', "50"); await set('[data-q="amb"]', "25"); await done();
    await bar("transient"); await pg.waitForTimeout(300);
    for (const [k, v] of [["tend", "600"], ["tout", "60"]]) { await pg.fill(`#sim-tree [data-k="${k}"]`, v); await pg.press(`#sim-tree [data-k="${k}"]`, "Tab"); await idle(pg); }
    const r = await solve("B3"), C = 7850 * 4e-5 * 461, hA = 50 * 0.0088, T = 25 + (20 / hA) * (1 - Math.exp((-600 * hA) / C)), t = r.transient;
    check("B3", !r.error && t && Math.abs(t.max.at(-1) - T) < 0.7 && Math.abs(t.max[5] - (25 + (20 / hA) * (1 - Math.exp((-300 * hA) / C)))) < 0.7, "the block warms by P / (hA) (1 − e^(−t / τ))", { error: r.error, end: [t?.max.at(-1), T], C: [t?.capacity, C], n: t?.times.length }, await snap(pg, "B3-result"));
  }],
  ["B4", "10 W given off by radiation alone: σ ε A (T⁴ − T₀⁴)", async () => {
    await block(100, 20, 20);
    await thermalMode(); await mat("S235");
    await bar("heat"); await pg.check('#sim-pm [data-k="body"]'); await set('[data-n="value"]', "10 W"); await done();
    await bar("rad"); await pg.check('#sim-pm [data-k="all"]'); await set('[data-q="emis"]', "0.8"); await set('[data-q="amb"]', "25"); await done();
    const r = await solve("B4"), T = (298.15 ** 4 + 10 / (5.670374e-8 * 0.8 * 0.0088)) ** 0.25 - 273.15;
    check("B4", !r.error && Math.abs(r.thermal.max - T) < 0.6, "the block settles where it radiates its 10 W", { error: r.error, T: [r.thermal?.min, r.thermal?.max, T] }, await snap(pg, "B4-result"));
  }],
  ["B5", "a bar 100 °C at one end and 20 °C at the other: k A ΔT / L; free to grow, it carries no stress", async () => {
    await block(100, 20, 20);
    await thermalMode(); await mat("S235");
    await bar("temp"); await faces(["left", [-50, 0, 10]]); await set('[data-q="temp"]', "100"); await done();
    await bar("temp"); await faces(["right", [50, 0, 10]]); await set('[data-q="temp"]', "20"); await done();
    const r = await solve("B5"), Q = (54 * 4e-4 * 80) / 0.1;
    await snap(pg, "B5-thermal");
    await pg.click('#sim-tools [data-s="mode-structural"]'); await pg.waitForTimeout(200);
    await bar("newstudy").catch(() => bar("new")); await pg.waitForTimeout(300);
    await relief();
    await bar("temperature");
    const from = await pg.$$eval('#sim-pm [data-k="tfrom"] option', o => o.map(x => [x.value, x.textContent]));
    await pg.selectOption('#sim-pm [data-k="tfrom"]', from.find(o => o[0])[0]); await done();
    const s = await solve("B5s"), full = 210000 * 12e-6 * 80;
    check("B5", !r.error && near(Math.abs(r.thermal.out[0]), Q, 0.005) && !s.error && s.maxVm < 0.01 * full, "the heat is the hand value, and the linear temperature makes the free bar grow without stress", { error: r.error, Q: pct(Math.abs(r.thermal?.out[0]), Q), serr: s.error, vm: s.maxVm, full, u: s.maxU }, await snap(pg, "B5-result"));
  }],
]);
await finish(browser, pg);
