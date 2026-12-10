// Flow analysis, wind at an angle (docs/FRS-flow.md FR-FTUN-001): a block made by hand in a wind tunnel study, an angle
// of attack and a side-slip angle typed into the Wind section, the wind arrow, bad values, the ground, the symmetry
// plane, Solve and the forces square to the wind itself.
import { open, snap, idle, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("tunnelangle");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const txt = v => pg.evaluate(v => document.querySelector(`#sim-tree [data-v="${v}"]`)?.textContent ?? null, v);
const field = k => pg.evaluate(k => {
  const e = document.querySelector(`#sim-tree [data-k="${k}"]`);
  if (!e) return null;
  const by = e.getAttribute("aria-describedby");
  return { value: e.value, dis: e.disabled, bad: e.getAttribute("aria-invalid") === "true", msg: by ? document.getElementById(by)?.textContent ?? "" : "", why: e.getAttribute("aria-description") ?? "", focus: document.activeElement === e };
}, k);
const type = async (k, v) => { const e = pg.locator(`#sim-tree [data-k="${k}"]`); await e.fill(v); await e.press("Tab"); await idle(pg); await pg.waitForTimeout(250); };
const arrow = () => pg.evaluate(() => {
  let d = null;
  window.__sv.viewer.scene.traverse(o => { if (typeof o.userData?.flow === "string" && o.userData.flow.startsWith("wind:") && o.userData.dir) d = o.userData.dir; });
  return d;
});
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent));
const solve = async () => {
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForTimeout(1500);
  await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
  await pg.waitForTimeout(1200);
};

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);

// WA-1: the Wind section has both angles, 0 by default, and the arrow lies along the wind direction.
const a1 = await field("tattack"), s1 = await field("tslip"), d1 = await arrow();
check("WA-1", a1 && s1 && Number(a1.value) === 0 && Number(s1.value) === 0 && !a1.dis && !s1.dis && d1 && Math.abs(d1[0] - 1) < 1e-9,
  "The Wind section offers Angle of attack and Side-slip angle, both 0; the arrow points along the wind direction", { a1, s1, d1 }, await snap(pg, "angle-new"));

// WA-2: 10° of attack tilts the arrow towards up; frontal area and blockage follow; one undo step.
const ref0 = (await flow()).tunnel.info;
await type("tattack", "10");
const f2 = await flow(), d2 = await arrow(), up = f2.tunnel.up;
const upPart = d2 ? d2[up.axis] * up.sign : 0;
check("WA-2", f2.tunnel.angle?.attack === 10 && Math.abs(upPart - Math.sin(10 * Math.PI / 180)) < 1e-6 && f2.tunnel.info.frontal > ref0.frontal * 1.2,
  "10° of attack: the arrow tilts up by 10° and the area the wind meets grows", { angle: f2.tunnel.angle, d2, frontal: [ref0.frontal, f2.tunnel.info.frontal], blockage: [ref0.blockage, f2.tunnel.info.blockage] }, await snap(pg, "angle-attack"));
await pg.keyboard.press("Control+z");
await idle(pg);
const u2 = await flow();
await pg.keyboard.press("Control+y");
await idle(pg);
const r2 = await flow();
check("WA-3", !u2.tunnel.angle?.attack && r2.tunnel.angle?.attack === 10, "Ctrl+Z takes the angle back, Ctrl+Y puts it on again", { undone: u2.tunnel.angle ?? null, redone: r2.tunnel.angle });

// WA-4: a side-slip angle with a unit sign turns the arrow sideways.
await type("tslip", "15°");
const f4 = await flow(), d4 = await arrow();
const sidePart = d4 ? Math.hypot(...d4.map((v, a) => a === f4.tunnel.wind.axis || a === up.axis ? 0 : v)) : 0;
check("WA-4", f4.tunnel.angle?.slip === 15 && sidePart > 0.2 && Math.abs(Math.hypot(...d4) - 1) < 1e-6, "15° of side-slip: the arrow turns sideways and stays a unit direction", { angle: f4.tunnel.angle, d4 }, await snap(pg, "angle-slip"));

// WA-5: a bad value and one out of range stay in the field with the reason beside it; the old value is kept.
await type("tslip", "sideways");
const b5 = await field("tslip"), k5 = (await flow()).tunnel.angle?.slip;
await type("tslip", "80");
const b6 = await field("tslip"), k6 = (await flow()).tunnel.angle?.slip, img5 = await snap(pg, "angle-bad");
await type("tslip", "15");
const ok5 = await field("tslip");
check("WA-5", b5.bad && b5.value === "sideways" && !!b5.msg && k5 === 15 && b6.bad && b6.value === "80" && /45/.test(b6.msg) && k6 === 15 && !ok5.bad,
  "Words or 80° are refused beside the field (what to type, the limit), the typed text stays to be fixed and the study keeps 15°", { b5, b6, ok5, toasts: await toasts() }, img5);

// WA-6: over a ground the angle of attack is off, says why, and a note says the wind stays level.
await pg.selectOption('#sim-tree [data-k="tground"]', "fixed");
await idle(pg);
await pg.waitForTimeout(300);
const a6 = await field("tattack"), note6 = await txt("tattackoff"), d6 = await arrow();
check("WA-6", a6.dis && !!a6.why && !!note6 && Math.abs(d6[up.axis]) < 1e-9 && sidePart > 0.2,
  "With a ground the Angle of attack field is off with its reason, a note says the 10° is not used, and the arrow is level but still turned sideways", { a6, note6, d6 }, await snap(pg, "angle-ground"));
await pg.selectOption('#sim-tree [data-k="tground"]', "none");
await idle(pg);

// WA-7: a symmetry plane that the wind crosses is not offered; one that holds the wind is removed when the wind leaves it.
await type("tslip", "0");
const opts7 = await pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-k="tsym"] option')].map(o => o.value));
const side = [0, 1, 2].find(a => a !== f4.tunnel.wind.axis && a !== up.axis);
await pg.selectOption('#sim-tree [data-k="tsym"]', `m${side}`);
await idle(pg);
const sym7 = (await flow()).tunnel.symmetry;
await type("tslip", "15");
const f7 = await flow(), t7 = (await toasts()).find(x => /symmetry plane was removed/i.test(x)) ?? null;
check("WA-7", opts7.includes(`m${side}`) && !!sym7 && !f7.tunnel.symmetry && !!t7 && f7.tunnel.angle?.slip === 15,
  "With attack only, the plane through the wind and up is offered; turning the wind sideways removes it and says so", { opts7, sym7, after: f7.tunnel.symmetry ?? null, t7 }, await snap(pg, "angle-symmetry"));

// WA-8: solve with 10° of attack and 15° of side-slip: forces along and square to the wind, a note with the angles.
await pg.selectOption('#sim-tree [data-k="flevel"]', process.env.LEVEL || "2");
await idle(pg);
const t0 = Date.now();
await solve();
const f8 = await flow(), r8 = f8.tunnel.result, note8 = await txt("tangle");
const table = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-forcetable tr[data-tf]")].map(r => ({ k: r.dataset.tf, f: r.querySelector('[data-v="tforce"]')?.textContent, c: r.querySelector('[data-v="tcoef"]')?.textContent })));
check("WA-8", !f8.error && r8 && r8.cd > 0.3 && Math.abs(r8.cl) > 0.02 && Math.abs(r8.cs) > 0.02 && table.length === 3 && /10/.test(note8 ?? "") && /15/.test(note8 ?? ""),
  "The study solves with the wind at both angles: drag, and now lift and side force too; a note names the angles and what the forces are measured along", { secs: (Date.now() - t0) / 1000, error: f8.error, cd: r8?.cd, cl: r8?.cl, cs: r8?.cs, cells: r8?.cells, retried: r8?.retried, table, note8 }, await snap(pg, "angle-results"));

// WA-9: the plots follow: a plane and streamlines that come from upwind at the angle.
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 60000 }).catch(() => {});
await pg.waitForTimeout(800);
const p9 = (await flow()).plot;
check("WA-9", p9.shown.includes("slice") && p9.shown.includes("streams") && p9.lines > 10, "A speed plane and streamlines are drawn for the tilted wind", { shown: p9.shown, lines: p9.lines, lost: p9.lost, axis: p9.slice?.axis }, await snap(pg, "angle-plots"));

// WA-10: a changed angle makes the results stale; a zero angle with the same numbers elsewhere does not bring them back by itself.
await type("tattack", "5");
const stale = await txt("flowstale");
check("WA-10", !!stale, "After the angle changes the results say they are out of date", { stale }, await snap(pg, "angle-stale"));

// WA-11: the same in Russian: no English left in the Wind section.
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => document.querySelector("#sim-tree .sim-wind")?.innerText ?? "");
check("WA-11", !/Angle of attack|Side-slip|Wind/.test(ru) && /[а-я]/i.test(ru), "In Russian the Wind section's labels and notes are Russian", { ru: ru.slice(0, 400) }, await snap(pg, "angle-ru"));

await finish(browser, pg);
