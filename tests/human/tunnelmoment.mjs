// Flow analysis, wind tunnel results (docs/FRS-flow.md FR-FTUN-005, FR-FRES-006, FR-FSOL-015): a block made by hand
// in a wind at 5° of attack; the moment centre (middle of the model, origin, a typed point) without a new solve, the
// forces and moments in the model's axes, y+ of the wall cells on the model and the note about it.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunnelmoment");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const txt = v => pg.evaluate(v => document.querySelector(`#sim-tree [data-v="${v}"]`)?.textContent ?? null, v);
const type = async (k, v) => { const e = pg.locator(`#sim-tree [data-k="${k}"]`); await e.scrollIntoViewIfNeeded(); await e.fill(v); await e.press("Tab"); await idle(pg); await pg.waitForTimeout(300); };
const pick = async (k, v) => { await pg.selectOption(`#sim-tree [data-k="${k}"]`, v); await idle(pg); await pg.waitForTimeout(300); };
const moments = () => pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#sim-tree table.sim-momenttable tr[data-tm]")].map(r => [r.dataset.tm, { m: r.querySelector('[data-v="tmoment"]').textContent, c: r.querySelector('[data-v="tmcoef"]').textContent }])));
// "12.3 mN·m" or "0.5 N·m" as N·m
const nm = s => { const m = /^(-?[\d.e+-]+)\s*(mN|N)/.exec(s ?? ""); return m ? Number(m[1]) * (m[2] === "mN" ? 1e-3 : 1) : NaN; };

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
await pick("flevel", process.env.LEVEL || "1");
await type("tattack", "5");

// MC-1: before solving, the Reference values section offers where the moments are taken about.
const s1 = await pg.evaluate(() => { const s = document.querySelector('#sim-tree [data-k="tabout"]'); return s ? { v: s.value, opts: [...s.options].map(o => o.textContent), pt: !!document.querySelector('#sim-tree [data-k="taboutpt"]') } : null; });
await pg.locator('#sim-tree [data-k="tabout"]').scrollIntoViewIfNeeded();
check("MC-1", s1 && s1.v === "" && s1.opts.length === 3 && !s1.pt, "Reference values has Moments about: Middle of the model, Origin or A point…", s1, await snap(pg, "moment-setup"));

await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await pg.waitForTimeout(1200);

// MC-2: the results say where the moments are about, and unfold the forces and moments in the model's axes.
const f2 = await flow(), r2 = f2.tunnel.result, m2 = await moments(), about2 = await txt("tabout");
await pg.locator("#sim-tree details.sim-axes summary").scrollIntoViewIfNeeded();
await pg.click("#sim-tree details.sim-axes summary");
await pg.waitForTimeout(200);
const ax2 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-axestable tr[data-ta]")].map(r => [r.dataset.ta, r.querySelector('[data-v="taforce"]').textContent, r.querySelector('[data-v="tamoment"]').textContent]));
check("MC-2", !f2.error && r2 && r2.about?.length === 3 && /middle/i.test(about2 ?? "") && ax2.length === 3 && ax2.map(a => a[0]).join("") === "XYZ" && Math.abs(nm(m2.pitch?.m)) > 0,
  "After the solve: roll, yaw and pitch about the middle of the model, and a fold-out with force and moment along X, Y, Z", { error: f2.error, about: r2?.about, force: r2?.force, moment: r2?.moment, about2, m2, ax2 }, await snap(pg, "moment-results"));

// MC-3: Origin: the moments change at once, by force × distance, with no new solve and nothing out of date.
await pick("tabout", "origin");
const f3 = await flow(), m3 = await moments(), about3 = await txt("tabout"), stale3 = await txt("flowstale");
const d = r2.about.map(x => x * 1e-3), F = r2.force, M = r2.moment;
const shifted = [M[0] + d[1] * F[2] - d[2] * F[1], M[1] + d[2] * F[0] - d[0] * F[2], M[2] + d[0] * F[1] - d[1] * F[0]];
const rel = (a, b) => Math.abs(a - b) / Math.max(1e-9, Math.abs(b));
const big = shifted.map(Math.abs).indexOf(Math.max(...shifted.map(Math.abs)));
const ax3 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-axestable tr[data-ta]")].map(r => r.querySelector('[data-v="tamoment"]').textContent));
check("MC-3", f3.solves === f2.solves && !stale3 && /origin/i.test(about3 ?? "") && m3.pitch.m !== m2.pitch.m && rel(nm(ax3[big]), shifted[big]) < 0.02 && f3.tunnel.about === "origin",
  "Moments about: Origin moves them by force × distance without solving again", { solves: [f2.solves, f3.solves], stale3, about3, before: m2, after: m3, shifted, ax3 }, await snap(pg, "moment-origin"));

// MC-4: A point…: a field appears with the model's middle; words are refused in place; a typed point is taken.
await pick("tabout", "point");
const pt0 = await pg.evaluate(() => document.querySelector('#sim-tree [data-k="taboutpt"]')?.value ?? null);
await type("taboutpt", "front");
const bad = await pg.evaluate(() => { const e = document.querySelector('#sim-tree [data-k="taboutpt"]'); const by = e?.getAttribute("aria-describedby"); return e ? { v: e.value, inv: e.getAttribute("aria-invalid"), msg: by ? document.getElementById(by)?.textContent ?? "" : "" } : null; });
const imgBad = await snap(pg, "moment-point-bad");
await type("taboutpt", "25, 0, 0");
const f4 = await flow(), about4 = await txt("tabout");
check("MC-4", !!pt0 && pt0.split(",").length === 3 && bad?.inv === "true" && bad.v === "front" && !!bad.msg && Array.isArray(f4.tunnel.about) && f4.tunnel.about[0] === 25 && /25, 0, 0/.test(about4 ?? "") && f4.solves === f2.solves,
  "A point…: the field starts at the model's middle, keeps a wrong text with what to type, and takes 25, 0, 0", { pt0, bad, about: f4.tunnel.about, about4 }, imgBad);

// MC-5: Ctrl+Z goes back a step at a time.
await pg.keyboard.press("Escape");
await pg.mouse.click(700, 450);
await pg.keyboard.press("Control+z");
await idle(pg); await pg.waitForTimeout(300);
const f5 = await flow();
check("MC-5", Array.isArray(f5.tunnel.about) && f5.tunnel.about[0] !== 25, "Ctrl+Z takes the typed point back", { about: f5.tunnel.about });

// MC-6: y+ of the wall cells on the model, and the note about the wall cells.
const opts = await pg.evaluate(() => [...document.querySelectorAll('#sim-legend [data-k="fsurf"] option')].map(o => o.value));
await pg.selectOption('#sim-legend [data-k="fsurf"]', "yplus");
await idle(pg); await pg.waitForTimeout(600);
const f6 = await flow(), unit = await pg.evaluate(() => document.querySelector("#sim-legend .flow-surf ~ .ana-scale, #sim-legend .ana-scale:last-of-type")?.textContent ?? ""), yn = await txt("typlus");
await pg.uncheck('#sim-legend [data-k="fslice"]'); await idle(pg);
await pg.uncheck('#sim-legend [data-k="fstreams"]'); await idle(pg);
await pg.waitForTimeout(400);
check("MC-6", opts.includes("yplus") && f6.plot.surf?.kind === "yplus" && f6.plot.surf.range[1] > 1 && /y⁺/.test(unit) && !!yn && f6.tunnel.result.yplus?.max > 1,
  "A turbulent result offers y⁺ of the wall cells as colours on the model, and a line under the results says how the wall cells sit", { opts, surf: f6.plot.surf, unit, yn, yplus: f6.tunnel.result.yplus }, await snap(pg, "moment-yplus"));

// MC-7: Russian.
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(600);
const ru = await pg.evaluate(() => [document.querySelector("#sim-tree .sim-refs")?.innerText ?? "", document.querySelector("#sim-tree .sim-flowres")?.innerText ?? "", document.querySelector("#sim-legend")?.innerText ?? ""].join("\n"));
const left = (ru.replace(/m\/s|mm|N·m|mN|Re\b|C[dlsm]\b|Cp/g, "").match(/[A-Za-z]{4,}/g) ?? []);
await pg.locator("#sim-tree .sim-refs").scrollIntoViewIfNeeded();
check("MC-7", left.length === 0 && /[а-я]/i.test(ru), "In Russian the reference values, the results and the legend have no English left", { left }, await snap(pg, "moment-ru"));

await finish(browser, pg);
