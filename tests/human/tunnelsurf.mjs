// Flow analysis, colours on the model in the wind tunnel (docs/FRS-flow.md FR-FRES-012): a block made by hand, a wind
// tunnel study, Solve; the model is coloured by its pressure coefficient, then by the wall shear, then left plain.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunnelsurf");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const legend = () => pg.evaluate(() => { const l = document.querySelector("#sim-legend"); return l ? { surf: l.querySelector('[data-k="fsurf"]')?.value ?? null, opts: [...l.querySelectorAll('[data-k="fsurf"] option')].map(o => o.textContent), smin: l.querySelector('[data-v="smin"]')?.textContent ?? null, smax: l.querySelector('[data-v="smax"]')?.textContent ?? null, ramps: l.querySelectorAll(".ana-ramp").length, text: l.innerText } : null; });
const pick = async v => { await pg.selectOption('#sim-legend [data-k="fsurf"]', v); await idle(pg); await pg.waitForTimeout(500); };
const surfReady = () => pg.waitForFunction(() => window.__sv.sim.state().flow.plot.shown.includes("surface"), null, { timeout: 60000 }).catch(() => {});

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
await pg.selectOption('#sim-tree [data-k="flevel"]', process.env.LEVEL || "1");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await surfReady();
await pg.waitForTimeout(800);

// SF-1: after the solve the model is coloured by Cp, with its own scale in the legend.
const f1 = await flow(), l1 = await legend();
const s1 = f1.plot.surf;
check("SF-1", !f1.error && f1.plot.shown.includes("surface") && s1?.kind === "cp" && s1.n > 0.95 * s1.points && l1?.surf === "cp" && l1.opts.length === 3 && l1.ramps === 2 && s1.range[1] > (process.env.LEVEL > 1 ? 0.7 : 0.3) && s1.range[1] < 1.6 && s1.range[0] < -0.2,
  "The model is coloured by its pressure coefficient: about 1 on the face the wind meets, below zero where the air speeds up; the legend has a second scale marked Cp", { error: f1.error, surf: s1, legend: l1 }, await snap(pg, "surf-cp"));

// SF-2: without the cut plane and the streamlines the model's colours stand alone.
await pg.uncheck('#sim-legend [data-k="fslice"]'); await idle(pg);
await pg.uncheck('#sim-legend [data-k="fstreams"]'); await idle(pg);
await pg.waitForTimeout(500);
const f2 = await flow();
check("SF-2", f2.plot.shown.length === 1 && f2.plot.shown[0] === "surface", "Cut plane and streamlines off: only the coloured model is left", { shown: f2.plot.shown }, await snap(pg, "surf-cp-alone"));

// SF-3: wall shear, in Pa from 0.
await pick("shear");
const f3 = await flow(), l3 = await legend();
check("SF-3", f3.plot.surf?.kind === "shear" && f3.plot.surf.range[0] === 0 && f3.plot.surf.range[1] > 0 && /Pa/.test(l3?.text ?? "") && l3?.smin === "0",
  "Wall shear colours the model from 0 to its highest value in Pa", { surf: f3.plot.surf, smin: l3?.smin, smax: l3?.smax }, await snap(pg, "surf-shear"));

// SF-4: Nothing takes the colours off the model and the second scale out of the legend; the choice keeps the keyboard focus.
await pick("");
const f4 = await flow(), l4 = await legend(), foc = await pg.evaluate(() => document.activeElement?.getAttribute("data-k"));
check("SF-4", !f4.plot.shown.includes("surface") && l4?.ramps === 1 && l4.surf === "" && foc === "fsurf", "On the model: Nothing leaves the model plain", { shown: f4.plot.shown, ramps: l4?.ramps, foc }, await snap(pg, "surf-none"));

// SF-5: back on with everything, then Russian.
await pick("cp");
await pg.check('#sim-legend [data-k="fslice"]'); await idle(pg);
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => document.querySelector("#sim-legend")?.innerText ?? "");
check("SF-5", !/[A-Za-z]{4,}/.test(ru.replace(/m\/s|mm/g, "")) && /[а-я]/i.test(ru), "In Russian the legend has no English left", { ru }, await snap(pg, "surf-ru"));

await finish(browser, pg);
