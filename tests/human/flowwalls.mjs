// Walls with their own heat (docs/FRS-flow.md FR-FBC-022): a tube made by hand with water through it, the other walls
// insulated and the bore picked on the model as a wall item with 5 W of its own.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowwalls");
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
await region();
const sim = () => pg.evaluate(() => window.__sv.sim.state());
await pg.evaluate(() => document.querySelector('#sim-tree [data-k="fheat"]').scrollIntoView({ block: "center" }));
await pg.check('#sim-tree [data-k="fheat"]');
await idle(pg);
await pg.selectOption('#sim-tree [data-k="fwalls"]', "none");
await idle(pg);

// FW-1: Wall heat on the bar opens the panel, asks for faces; OK with none says to click one
await pg.click('#sim-tools [data-s="wallheat"]');
await pg.waitForSelector('#sim-pm [data-k="wkind"]');
const p1 = await pg.evaluate(() => ({ title: document.querySelector("#sim-pm h3")?.textContent, faces: document.querySelector('#sim-pm [data-v="wfaces"]')?.textContent, pressed: document.querySelector('#sim-tools [data-s="wallheat"]')?.getAttribute("aria-pressed") }));
await pg.click("#sim-pm .pm-ok");
await pg.waitForTimeout(300);
const bad1 = await pg.evaluate(() => document.querySelector('#sim-pm [data-v="wfacesbad"]')?.textContent ?? "");
check("FW-1", p1.title === "Wall heat" && /Click faces/.test(p1.faces) && /at least one face/.test(bad1), "Wall heat opens its panel asking for faces; OK with no face says to click one", { p1, bad1 }, await snap(pg, "wall-panel"));

// FW-2: a click on the bore (seen through the top hole) takes it; a second click takes it out; a third puts it back
// the view looks up into the bottom hole: try spots round the bore near that end, as a person would, until the bore is hit
const faces = async () => (await sim()).flow.wedit?.faces ?? [];
let bore = null, fa = [];
for (let i = 0; i < 12 && !bore; i++) {
  const a = 2 * Math.PI * i / 12, spot = await screenOf(pg, [r * Math.cos(a), r * Math.sin(a), 6]);
  await clickAt(pg, spot); await pg.waitForTimeout(250);
  const f = await faces();
  if (f.length === 1 && !/:(start|end)$/.test(f[0])) { bore = spot; fa = f; }
  else if (f.length) { await clickAt(pg, spot); await pg.waitForTimeout(250); }
}
await clickAt(pg, bore); await pg.waitForTimeout(300);
const fb = await faces();
await clickAt(pg, bore); await pg.waitForTimeout(300);
const fc = await faces();
const marks2 = (await sim()).flow.marks.filter(m => m.startsWith("wall:"));
check("FW-2", !!bore && fa.length === 1 && fb.length === 0 && fc.length === 1 && marks2.length === 1, "A click on a face picks it and shows it on the model; a second click takes it out", { fa, fb, fc, marks2 }, await snap(pg, "wall-picked"));

// FW-3: 5 W in all, OK: a row under Heat, the walls select reads Other walls; Solve gives the water 5 W
await pg.selectOption('#sim-pm [data-k="wkind"]', "power");
await pg.fill('#sim-pm [data-k="wval"]', "5");
await pg.press('#sim-pm [data-k="wval"]', "Enter");
await idle(pg);
const row = await pg.evaluate(() => ({ rows: [...document.querySelectorAll("#sim-tree .sim-witems .sim-row")].map(e => e.textContent), other: !!document.querySelector("#sim-tree .sim-fheat")?.textContent.includes("Other walls"), panel: !!document.querySelector('#sim-pm [data-k="wkind"]'), focus: document.activeElement?.closest(".sim-row")?.dataset.id ?? "" }));
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
const f3 = (await sim()).flow;
check("FW-3", row.rows.length === 1 && /5 W/.test(row.rows[0]) && row.other && !row.panel && row.focus === "w1" && f3.result && Math.abs(f3.result.heat.walls - 5) < 0.1 && f3.result.heat.tmax > 20,
  "Enter takes 5 W: the item is a row under Heat (focus on it), the other walls are named as such, and the solve puts 5 W into the water", { row, heat: f3.result?.heat, error: f3.error }, await snap(pg, "wall-solved"));

// FW-4: edit from the row, Esc keeps it; delete takes it away and the results go stale
await pg.click('#sim-tree .sim-witems [data-a="wedit"]');
await pg.waitForSelector('#sim-pm [data-k="wkind"]');
await pg.fill('#sim-pm [data-k="wval"]', "9");
await pg.press('#sim-pm [data-k="wval"]', "Escape");
await idle(pg);
const kept = (await sim()).flow.heat.items.map(w => w.value);
await pg.click('#sim-tree .sim-witems [data-a="wdel"]');
await idle(pg);
const f4 = (await sim()).flow;
check("FW-4", kept[0] === 5 && !(f4.heat.items ?? []).length && f4.result?.stale, "Esc leaves the item as it was; deleting it takes it away and the results read stale", { kept, items: f4.heat.items, stale: f4.result?.stale }, await snap(pg, "wall-deleted"));
await finish(browser, pg);
