// Porous bodies (docs/FRS-flow.md FR-FBC-007): a tube made by hand, a plug of foam as a second body in its bore, the
// plug made porous from two measured points; the flow through it drops more pressure than through the empty tube.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowporous");
const R = 15, r = 10, L = 80;

const num = async (key, v) => { const e = await pg.$(`#mc-pm input[data-num="${key}"]`); await e.fill(String(v)); await e.press("Tab"); await idle(pg); };
const okFeature = async () => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); await pg.keyboard.press("Escape"); };
const sketchCircles = async (rs) => {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  for (const q of rs) {
    await pg.click('#mc-tools [data-c="sk:circle"]');
    await clickAt(pg, await screenOf(pg, [0, 0, 0]));
    await clickAt(pg, await screenOf(pg, [q, 0, 0]));
    await pg.keyboard.press("Escape");
  }
};

await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await sketchCircles([R, r]);
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
await num("depth", L);
await okFeature();
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const sim = () => pg.evaluate(() => window.__sv.sim.state());
const region = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await sim()).flow.region; };
const solve = async () => {
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
  return (await sim()).flow;
};
const bar = () => pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="porous"]'); return b ? { off: b.disabled, why: b.dataset.why ?? "" } : null; });

// the study: 2 L/min of water in at the top, out to the atmosphere at the bottom
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-k="oval"]', "2 L/min");
await pg.press('#sim-pm [data-k="oval"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(900);
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
await pg.mouse.move(botRim[0], botRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await region();

// FP-1: a part of one body: the bar button is off and says why
const b1 = await bar();
check("FP-1", b1 && b1.off && /two bodies/.test(b1.why), "With one body, Porous body is off and says the part needs two bodies or more", b1, await snap(pg, "porous-one-body"));

// the empty tube for the drop to compare with
const f0 = await solve();
const drop0 = f0.result?.drop ?? NaN;

// a plug of foam as a body of its own: circle of the bore, Merge off, from 30 mm up, 20 mm long
await sketchCircles([r]);
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
await pg.uncheck('#mc-pm input[data-k="merge"]');
await idle(pg);
await pg.selectOption('#mc-pm select[data-k="start"]', "offset");
await idle(pg);
await num("startOffset", 30);
await num("depth", 20);
await okFeature();
await pg.click("#cm-t-simulation");
await idle(pg);
await region();

// FP-2: the button opens the panel; a bad speed is refused at its field and OK stays
const b2 = await bar();
await pg.click('#sim-tools [data-s="porous"]');
await pg.waitForSelector('#sim-pm [data-k="pthick"]');
const p2 = await pg.evaluate(() => ({ title: document.querySelector("#sim-pm h3")?.textContent, bodies: [...document.querySelectorAll('#sim-pm [data-k="pbody"] option')].map(o => o.textContent), focus: document.activeElement?.dataset?.k ?? "" }));
await pg.fill('#sim-pm [data-k="pv1"]', "fast");
await pg.press('#sim-pm [data-k="pv1"]', "Tab");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(() => { const e = document.querySelector('#sim-pm [data-k="pv1"]'); return { msg: document.querySelector('#sim-pm [data-v="pbad"]')?.textContent ?? "", invalid: e?.getAttribute("aria-invalid") }; });
check("FP-2", b2 && !b2.off && p2.title === "Porous body" && p2.bodies.length === 2 && /Not a speed/.test(bad.msg) && bad.invalid === "true",
  "With two bodies the button opens Porous body with both bodies listed; a word for a speed is refused under its field", { b2, p2, bad }, await snap(pg, "porous-bad"));

// FP-3: two points (foam: 0.5 m/s 2 kPa, 1 m/s 5 kPa over 20 mm), the plug picked on the model, OK: a row and a mark
await pg.fill('#sim-pm [data-k="pthick"]', "20");
await pg.press('#sim-pm [data-k="pthick"]', "Tab");
await pg.fill('#sim-pm [data-k="pv1"]', "0.5");
await pg.press('#sim-pm [data-k="pv1"]', "Tab");
await pg.fill('#sim-pm [data-k="pd1"]', "2 kPa");
await pg.press('#sim-pm [data-k="pd1"]', "Tab");
await pg.fill('#sim-pm [data-k="pv2"]', "1");
await pg.press('#sim-pm [data-k="pv2"]', "Tab");
await pg.fill('#sim-pm [data-k="pd2"]', "5000");
await pg.press('#sim-pm [data-k="pd2"]', "Tab");
await pg.waitForTimeout(300);
const fitText = await pg.evaluate(() => document.querySelector('#sim-pm [data-v="pfit"]')?.textContent ?? "");
const pe = (await sim()).flow.pedit;
let picked = pe?.body;
for (let i = 0; i < 8; i++) {
  const a = 2 * Math.PI * i / 8, spot = await screenOf(pg, [0.5 * r * Math.cos(a), 0.5 * r * Math.sin(a), 30]);
  await clickAt(pg, spot); await pg.waitForTimeout(250);
  const now = (await sim()).flow.pedit?.body;
  if (now && now !== pe?.body) { picked = now; break; }
}
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const f3 = (await sim()).flow;
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-porous .sim-row")].map(e => e.textContent));
const mark = f3.marks.filter(m => m.startsWith("porous:"));
const fit = f3.porous?.[0]?.fit;
check("FP-3", rows.length === 1 && /Pa at/.test(rows[0]) && mark.length === 1 && fit && Math.abs(fit.a - 150000) < 1 && Math.abs(fit.b - 100000) < 1 && /Δp\/L/.test(fitText),
  "Two points fit a = 1.5e5 Pa·s/m², b = 1e5 kg/m⁴; OK makes a row and shows the body on the model", { rows, mark, fit, fitText, picked }, await snap(pg, "porous-row"));

// FP-4: Solve: the plug adds its drop; the results of the empty tube went stale
const stale = (await sim()).flow.result?.stale;
const f4 = await solve();
const drop1 = f4.result?.drop ?? NaN;
// Darcy-Forchheimer over 20 mm at the bore's mean speed
const v = 2 / 60000 / (Math.PI * (r / 1000) ** 2), want = 0.02 * (150000 * v + 100000 * v * v);
check("FP-4", stale && drop1 - drop0 > 0.7 * want && drop1 - drop0 < 1.3 * want,
  "With the plug porous the drop grows by about Δp/L × 20 mm; the empty tube's results read stale first", { stale, drop0, drop1, plug: drop1 - drop0, want, error: f4.error }, await snap(pg, "porous-solved"));

// FP-5: delete the row: no porous body, results stale, the plug is a wall again (the region check runs on the tube less nothing)
await pg.click('#sim-tree .sim-porous [data-a="pdel"]');
await idle(pg);
const f5 = (await sim()).flow;
check("FP-5", !(f5.porous ?? []).length && f5.result?.stale && !f5.marks.some(m => m.startsWith("porous:")), "Deleting the row takes the porous body away and the results read stale", { porous: f5.porous, stale: f5.result?.stale }, await snap(pg, "porous-deleted"));
await finish(browser, pg);
