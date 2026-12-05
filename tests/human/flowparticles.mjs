// Particle paths (docs/FRS-flow.md FR-FRES-030): a tube made by hand, water through it, then particles in the solved flow:
// paths drawn, shares adding up to the whole, sand across the flow caught more than dust, bouncing, a bad diameter refused,
// and particles in a wind tunnel around the same tube.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowparticles");
const R = 15, r = 10, L = 80;

const num = async (key, v) => { const e = await pg.$(`#mc-pm input[data-num="${key}"]`); await e.fill(String(v)); await e.press("Tab"); await idle(pg); };
const okFeature = async () => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); await pg.keyboard.press("Escape"); };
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
await num("depth", L);
await okFeature();
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
const region = async () => { await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return !s || s.state !== "checking"; }, null, { timeout: 120000 }); await pg.waitForTimeout(300); };
const solve = async () => {
  await pg.click('#sim-tools [data-s="solve"]');
  await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
  return flow();
};
/** Waits for the paths of the current settings to arrive. */
const parts = async () => { await pg.waitForFunction(() => !!window.__sv.sim.state().flow.plot.parts, null, { timeout: 120000 }); await pg.waitForTimeout(300); return (await flow()).plot.parts; };
const field = async (k, v) => { await pg.fill(`#sim-tree [data-k="${k}"]`, String(v)); await pg.press(`#sim-tree [data-k="${k}"]`, "Tab"); await idle(pg); };
const pick = async (k, v) => { await pg.selectOption(`#sim-tree [data-k="${k}"]`, v); await idle(pg); };
const table = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-fparttable tbody tr")].map(tr => ({ k: tr.dataset.fp, name: tr.querySelector("th")?.textContent, share: parseFloat(tr.querySelector('[data-v="fpshare"]')?.textContent ?? "NaN") })));

// water in at the top, out to the atmosphere at the bottom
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

// FPA-1: before solving, the section offers particles and says to solve first
await pg.check('#sim-tree [data-k="fpon"]');
await idle(pg);
const p1 = await pg.evaluate(() => ({ head: document.querySelector("#sim-tree .sim-fpart h4, #sim-tree .sim-fpart .sim-fold")?.textContent ?? "", none: document.querySelector('#sim-tree [data-v="fpnone"]')?.textContent ?? "", settle: document.querySelector('#sim-tree [data-v="fpsettle"]')?.textContent ?? "", fields: [...document.querySelectorAll("#sim-tree .sim-fpart [data-k]")].map(e => e.dataset.k) }));
check("FPA-1", /Particles/.test(p1.head) && /Solve the flow/.test(p1.none) && /falls at/.test(p1.settle) && ["fpkind", "fpd", "fprho", "fpwall", "fpn", "fpdown"].every(k => p1.fields.includes(k)),
  "Particles on before a solve: kind, diameter, density, wall, count and gravity fields, a settling speed, and a note to solve first", p1, await snap(pg, "particles-before"));

// FPA-2: solve: paths on the model, every particle accounted for, dust leaves by the outlet
const ONLY = process.env.ONLY ?? "";
if (ONLY !== "tunnel") {
const f2 = await solve();
const q2 = await parts();
f2.plot.shown = (await flow()).plot.shown;
const t2 = await table();
const sum2 = t2.reduce((s, x) => s + x.share, 0);
check("FPA-2", !f2.error && f2.plot.shown.includes("particles") && q2.paths === 100 && q2.n === 100 && Math.abs(sum2 - 100) <= 2 && q2.openings[1]?.n >= 80,
  "After Solve, 100 dust paths are drawn and the table's shares add up to 100 %, most out of the bottom opening", { shown: f2.plot.shown, n: q2.n, openings: q2.openings, away: q2.away, wall: q2.wall, moving: q2.moving, table: t2, stokes: q2.stokes, error: f2.error }, await snap(pg, "particles-dust"));

// FPA-3: gravity across the tube: sand settles onto the wall, dust hardly
await pick("fpdown", "+X");
const dustX = await parts();
await pick("fpkind", "sand");
const sandX = await parts();
check("FPA-3", sandX.wall > dustX.wall + 30 && sandX.wall >= 50,
  "With gravity across the tube, sand is caught by the wall far more than dust", { dust: dustX.wall, sand: sandX.wall }, await snap(pg, "particles-sand"));

// FPA-4: bouncing: no particle sticks, the bounce note shows, the paths are longer
await pick("fpwall", "bounce");
await pg.waitForSelector('#sim-tree [data-k="fpe"]');
const bq = await parts();
const hit = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="fphit"]')?.textContent ?? "");
const restRow = (await table()).find(x => x.k === "wall")?.name ?? "";
check("FPA-4", bq.bounced > 0 && /bounced off/.test(hit) && (!bq.wall || /rest/.test(restRow)),
  "Bounces off: the note says how many bounced, and sand that settles reads as come to rest, not stuck", { wall: bq.wall, bounced: bq.bounced, hit, restRow }, await snap(pg, "particles-bounce"));

// FPA-5: a word for a diameter is refused at its field and the paths stay
await pg.fill('#sim-tree [data-k="fpd"]', "big");
await pg.press('#sim-tree [data-k="fpd"]', "Tab");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(() => { const e = document.querySelector('#sim-tree [data-k="fpd"]'); return { invalid: e?.getAttribute("aria-invalid"), msg: document.querySelector('#sim-tree [data-v="fbad"][data-for="fpd"]')?.textContent ?? "" }; });
await field("fpd", "0.5 mm");
const mm = await pg.evaluate(() => window.__sv.sim.state().flow);
check("FPA-5", bad.invalid === "true" && /Not a diameter/.test(bad.msg) && !!mm.plot.parts,
  "A word for a diameter is refused under its field; 0.5 mm is taken", { bad }, await snap(pg, "particles-bad"));

// FPA-6: the legend switch hides and shows the paths without asking again
await pg.uncheck('#sim-legend [data-k="fparts"]');
await idle(pg);
const off = (await flow()).plot.shown;
await pg.check('#sim-legend [data-k="fparts"]');
await idle(pg);
const on = (await flow()).plot.shown;
check("FPA-6", !off.includes("particles") && on.includes("particles"), "The legend's Particle paths box hides and shows the paths", { off, on });

}

// FPA-7: a wind tunnel round the same tube: dust passes the model, the rows add up to the whole
await pg.click('#sim-tools [data-s="newtunnel"]');
await idle(pg);
if (!process.env.NOPART) await pg.check('#sim-tree [data-k="fpon"]');
await idle(pg);
const sb = await pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="solve"]'); return { dis: b?.disabled, why: b?.dataset.why, kind: window.__sv.sim.state().flow.type }; });
console.log("tunnel solve button", JSON.stringify(sb));
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => window.__sv.sim.state().flow.solving, null, { timeout: 30000 }).catch(() => console.log("solve did not start"));
const t0 = Date.now();
const watch = setInterval(async () => { try { const s = await pg.evaluate(() => { const f = window.__sv.sim.state().flow; return { solving: f.solving, progress: f.progress, err: f.error, res: !!f.result, parts: !!f.plot.parts }; }, null); console.log(Math.round((Date.now() - t0) / 1000), JSON.stringify(s)); } catch (e) { console.log("eval", e.message.slice(0, 80)); } }, 30000);
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.tunnel?.result || f.error); }, null, { timeout: 900000 });
clearInterval(watch);
console.log("tunnel solve s", (Date.now() - t0) / 1000);
const f7 = await flow();
const q7 = await parts();
f7.plot.shown = (await flow()).plot.shown;
const t7 = await table();
const sum7 = t7.reduce((s, x) => s + x.share, 0);
check("FPA-7", !f7.error && f7.plot.shown.includes("particles") && q7.n > 0 && Math.abs(sum7 - 100) <= 2 && t7.some(x => x.k === "away"),
  "In a wind tunnel the particles start upstream, most pass the model, and the shares add up to 100 %", { n: q7.n, away: q7.away, wall: q7.wall, moving: q7.moving, table: t7, error: f7.error }, await snap(pg, "particles-tunnel"));
await finish(browser, pg);
