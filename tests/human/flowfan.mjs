// Fans and vents in a flow study (docs/FRS-flow.md FR-FBC-005/006): a tube made by hand, air, a fan blowing in at one
// end by the two numbers of its data sheet, a grille at the other by its open area; bad values refused at their
// fields; the solve finds the flow on the fan's line; the fan turned round.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowfan");
const R = 15, r = 10, L = 80;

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
const panel = () => pg.evaluate(() => { const p = document.getElementById("sim-pm"); const g = k => p?.querySelector(`[data-k="${k}"]`); return { kind: g("okind")?.value, name: g("name")?.value, val: g("oval")?.value, fan: g("ofan")?.value ?? null, bad: p?.querySelector('[data-v="ovalbad"]')?.textContent ?? "", bad2: p?.querySelector('[data-v="ofanbad"]')?.textContent ?? "", note: p?.querySelector('[data-v="ofannote"]')?.textContent ?? "", k: p?.querySelector('[data-v="oventk"]')?.textContent ?? "", focus: document.activeElement?.dataset?.k ?? "", invalid: g("oval")?.getAttribute("aria-invalid"), invalid2: g("ofan")?.getAttribute("aria-invalid") ?? null }; });
const type = async (k, v) => { await pg.fill(`#sim-pm [data-k="${k}"]`, v); await pg.press(`#sim-pm [data-k="${k}"]`, "Tab"); await pg.waitForTimeout(250); };

// the study: air; a fan blows in at the top, a grille lets it out at the bottom
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
await pg.selectOption('#sim-tree [data-k="fluid"]', "Air");
await idle(pg);

// FF-1: the Fan command, then the hole: the panel asks for the fan's two data-sheet numbers; ✓ with none is refused at the first.
const bar = await pg.evaluate(() => ["fanin", "vent"].map(k => { const b = document.querySelector(`#sim-tools [data-s="${k}"]`); return { k, text: b?.textContent?.trim() ?? "", tip: b?.title || b?.getAttribute("aria-label") || "", off: b?.disabled }; }));
await pg.click('#sim-tools [data-s="fanin"]');
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const p1 = await panel();
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(300);
const p1b = await panel();
check("FF-1", bar.every(b => b.text && !b.off) && p1.kind === "fanin" && /^Fan \d/.test(p1.name) && p1.val === "" && p1.fan === "" && /straight line/.test(p1.note) && p1.focus === "oval" && /highest pressure/.test(p1b.bad) && p1b.invalid === "true" && p1b.focus === "oval",
  "Fan and Grille are on the bar; the fan's panel asks for highest pressure and free flow and says the curve between is a straight line; ✓ with nothing typed says what to type, at the field", { bar, p1, p1b }, await snap(pg, "fan-empty"));

// FF-2: the pressure with a unit; a flow that is not one is refused at its own field and kept; a good one is taken.
await type("oval", "3 Pa");
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(300);
const p2a = await panel();
await type("ofan", "lots");
const p2b = await panel();
const img2 = await snap(pg, "fan-badflow");
await type("ofan", "20 L/min");
const p2c = await panel();
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const f2 = await flow();
const fanO = f2.openings.find(o => o.type === "fan");
check("FF-2", /free flow/.test(p2a.bad2) && p2a.focus === "ofan" && p2b.fan === "lots" && p2b.invalid2 === "true" && /flow rate/.test(p2b.bad2) && !p2c.bad2 && !!fanO && !fanO.out && fanO.value === 3 && Math.abs(fanO.flow - 20e-3 / 60) < 1e-12,
  "3 Pa is taken; ✓ without a free flow asks for it; 'lots' is refused at the field and stays; 20 L/min is taken", { p2a, p2b, p2c, fan: fanO }, img2);

// FF-3: the Grille command at the other end: half open by default with its loss coefficient shown; K typed directly; nonsense refused.
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp");
await pg.waitForTimeout(900);
await pg.click('#sim-tools [data-s="vent"]');
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
await pg.mouse.move(botRim[0], botRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const p3 = await panel();
await type("oval", "150");
const p3b = await panel();
await type("oval", "K 2,5");
const p3c = await panel();
await type("oval", "40");
const p3d = await panel();
const img3 = await snap(pg, "vent-panel");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const r3 = await region(), f3 = await flow();
const ventO = f3.openings.find(o => o.type === "vent");
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row")].map(li => li.textContent.replace(/\s+/g, " ").trim()));
check("FF-3", p3.kind === "vent" && /^Grille \d/.test(p3.name) && p3.val === "50 %" && /K = /.test(p3.k) && p3b.invalid === "true" && /per cent/.test(p3b.bad) && p3b.val === "150" && p3c.val === "K 2.5" && /K = 2\.5/.test(p3c.k) && p3d.val === "40 %" && !!ventO && ventO.value > 6 && ventO.value < 10 && r3?.closed && f3.ready && rows.some(x => /fan in, 3 Pa, 20 L\/min/.test(x)) && rows.some(x => /vent, 40 % open/.test(x)),
  "The grille starts half open with its K shown; 150 is refused at the field; K 2,5 is taken as the coefficient; 40 is 40 % open; the tree rows say fan in with both numbers and vent 40 % open; the study is ready", { p3, p3b, p3c, p3d, vent: ventO, rows, ready: f3.ready, region: r3 }, img3);

// FF-4: the solve finds the flow: on the fan's line, and the grille's loss is K dynamic pressures.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const f4 = await flow(), res = f4.result;
const iF = f4.openings.findIndex(o => o.type === "fan"), iV = f4.openings.findIndex(o => o.type === "vent");
const oF = res?.openings[iF], oV = res?.openings[iV], Qf = 20e-3 / 60, a = Math.PI * (r * 1e-3) ** 2;
const line = oF ? 3 * (1 - oF.q / Qf) : NaN, loss = oV ? ventO.value * 0.5 * 1.204 * (oV.q / a) ** 2 : NaN;
const cells = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-flowtable tbody tr")].map(tr => ({ name: tr.querySelector("th")?.textContent, q: tr.querySelector('[data-v="foq"]')?.textContent, p: tr.querySelector('[data-v="fop"]')?.textContent, tip: tr.querySelector('[data-v="fop"]')?.title ?? "" })));
check("FF-4", !!res && res.converged && oF.q > 0.05 * Qf && oF.q < Qf && Math.abs(oF.q + oV.q) < 0.01 * oF.q && Math.abs(oF.jump / line - 1) < 0.02 && Math.abs(oV.jump / loss - 1) < 0.08 && oF.jump > oV.jump && cells.some(c => /fan adds .*Pa/.test(c.p) && / in$/.test(c.q) && /inside/.test(c.tip)) && cells.some(c => /vent takes .*Pa/.test(c.p) && / out$/.test(c.q)),
  "Solved and settled: the fan moves less than its free flow, the pressure it adds lies on its line, what goes in comes out, the grille takes K dynamic pressures (less than the fan adds: the tube takes the rest); the table says fan adds / vent takes", { q: oF?.q, ofFree: oF ? oF.q / Qf : null, fanAdds: oF?.jump, line, ventTakes: oV?.jump, loss, iterations: res?.iterations, converged: res?.converged, cells, error: f4.error }, await snap(pg, "fan-results"));

// FF-5: the fan turned round (drawing out) in its panel: the flow reverses, the same size.
await pg.evaluate(() => document.querySelector("#sim-tree .sim-openings .sim-row [data-a=oedit]").scrollIntoView({ block: "center" }));
await pg.click(`#sim-tree .sim-openings .sim-row[data-id="${fanO.id}"] [data-a="oedit"]`);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.selectOption('#sim-pm [data-k="okind"]', "fanout");
await pg.waitForTimeout(300);
const p5 = await panel();
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const stale5 = (await flow()).result?.stale;
await region();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && ((f.result && !f.result.stale) || f.error); }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const f5 = await flow(), q5 = f5.result?.openings[iF]?.q;
check("FF-5", p5.kind === "fanout" && p5.val === "3 Pa" && p5.fan === "20 L/min" && stale5 && f5.result?.converged && q5 < 0 && Math.abs(q5 / oF.q + 1) < 0.05,
  "Changed to a fan drawing out: its two numbers stay, the old results go out of date, and the new solve moves the same flow the other way", { p5, stale5, q5, before: oF?.q, error: f5.error }, await snap(pg, "fan-out"));

await finish(browser, pg);
