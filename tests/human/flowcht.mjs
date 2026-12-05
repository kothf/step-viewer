// Heat through the part (docs/FRS-flow.md FR-FHT-001): a tube made by hand with water through it, its walls giving
// 10 W to the water. Heat through the part… makes the tube's thermal study (film from the flow on the bore only, the
// 10 W on the bore), the flow's walls then take the tube's temperatures, and the flow's Solve runs both in turn.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowcht");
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
const sec = () => pg.evaluate(() => { const s = document.querySelector("#sim-tree .sim-fheat"); return s ? { text: s.textContent, on: s.querySelector('[data-k="fheat"]')?.checked, fields: [...s.querySelectorAll("[data-k]")].map(e => e.dataset.k), focus: document.activeElement?.dataset?.k ?? "" } : null; });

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
const r0 = await region();
const sim = () => pg.evaluate(() => window.__sv.sim.state());
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
await pg.selectOption('#sim-tree [data-k="fwalls"]', "power");
await idle(pg);
await pg.fill('#sim-tree [data-k="fwallv"]', "10");
await pg.press('#sim-tree [data-k="fwallv"]', "Tab");
await idle(pg);

// FC-1: the button says what it does; pressed, it makes the part's thermal study and the walls take its temperatures
const b1 = await pg.evaluate(() => { const b = document.querySelector('#sim-tree [data-a="fcht"]'); return b ? { text: b.textContent, help: document.getElementById(b.getAttribute("aria-describedby"))?.textContent ?? "" } : null; });
await pg.click('#sim-tree [data-a="fcht"]');
await idle(pg);
await pg.waitForTimeout(400);
const s1 = await sim();
const toastText = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent).join(" | "));
const h1 = await pg.evaluate(() => ({ walls: document.querySelector('#sim-tree [data-k="fwalls"]')?.value, from: document.querySelector('#sim-tree [data-k="fwfrom"]')?.selectedOptions[0]?.textContent ?? "", help: document.querySelector('#sim-tree [data-v="fwfromhelp"]')?.textContent ?? "", open: !!document.querySelector('#sim-tree [data-a="fopenpart"]'), btn: !!document.querySelector('#sim-tree [data-a="fcht"]'), focus: document.activeElement?.dataset?.a ?? "" }));
check("FC-1", b1 && /Heat through the part/.test(b1.text) && /conducts/.test(b1.help) && h1.walls === "thermal" && /Part of Flow/.test(h1.from) && /Solve runs both/.test(h1.help) && h1.open && !h1.btn && /Made/.test(toastText) && h1.focus === "fopenpart" && s1.kind === "flow",
  "Heat through the part… says what it does; pressed, the flow stays open, its walls take the new thermal study's temperatures, the help says Solve runs both, a link opens the part's study and a message says what to add there",
  { b1, h1, toastText, kind: s1.kind }, await snap(pg, "cht-made"));

// FC-2: the part's study has the film on the bore only (never the outside or the ends) and the 10 W on the bore
await pg.click('#sim-tree [data-a="fopenpart"]');
await idle(pg);
const s2 = await sim();
const conv = s2.items.find(i => i.type === "conv"), heat = s2.items.find(i => i.type === "heat");
const names = await pg.evaluate(() => window.__sv.sim.state().items.flatMap(i => i.faces));
check("FC-2", s2.kind === "thermal" && /Part of Flow/.test(s2.studyName) && conv && conv.flow && conv.faces.length >= 1 && conv.faces.every(f => f.includes(":side:")) && conv.at.every(p => p && Math.abs(Math.hypot(p[0], p[1]) - r) < 0.5) && heat && heat.value === 10 && heat.faces.join() === conv.faces.join(),
  "Open shows the part's thermal study: convection with the flow's film on the bore faces only, and the walls' 10 W as heat power on the same faces", { kind: s2.kind, name: s2.studyName, items: s2.items, names }, await snap(pg, "cht-part-study"));

// FC-3: a material, then back to the flow: its Solve runs the flow and the part in turn until they settle
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
if ((await sim()).kind !== "flow") throw new Error("flow study not back");
const leads = new Set();
await pg.click('#sim-tools [data-s="solve"]');
const t0 = Date.now();
while (Date.now() - t0 < 1200000) {
  const s = await pg.evaluate(() => ({ text: document.querySelector("#st-sim .st-sim-t")?.textContent ?? "", g: window.__sv.sim.state().together, running: window.__sv.sim.state().running }));
  const m = /Round \d+/.exec(s.text); if (m) leads.add(m[0]);
  if (s.g && (s.g.settled || s.g.tops.length >= 5) && !s.running) break;
  await pg.waitForTimeout(400);
}
await pg.waitForTimeout(800);
const s3 = await sim();
const out = s3.thermal ? s3.thermal.out.reduce((a, b) => a + b, 0) : NaN;
check("FC-3", !s3.error && s3.kind === "thermal" && s3.together?.settled && leads.size >= 2 && Math.abs(out - 10) < 0.2 && s3.thermal.min > 20,
  "The flow's Solve opens the part's study and runs both in rounds; it settles, and the 10 W leave the tube into the water", { together: s3.together, leads: [...leads], out, min: s3.thermal?.min, max: s3.thermal?.max, error: s3.error }, await snap(pg, "cht-solved"));

// FC-4: the flow study's water warms by about what the tube gives it
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
const f4 = (await sim()).flow;
check("FC-4", f4.result && !f4.result.stale && f4.result.heat && Math.abs(f4.result.heat.walls - 10) < 2 && f4.result.heat.tmax <= s3.thermal.max + 0.5,
  "The flow study shows fresh results: its walls give the water about the 10 W, no hotter than the tube", { heat: f4.result?.heat, stale: f4.result?.stale }, await snap(pg, "cht-flow"));

await finish(browser, pg);
