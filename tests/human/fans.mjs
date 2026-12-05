// Fan library: the Toolbox's Fans category (cards with data sheet ratings, a part with frame, bore, hub and
// mounting holes) and a library fan on a flow study's fan opening (its ratings fill the panel, its P-Q curve
// drives the solve). Every step is a real click or key; window.__sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("fans");

// FN-1: an assembly, the Toolbox, the Fans tile: one card per frame size, the 120 mm card lists its models.
await pg.click("#new-more");
await pg.click("#new-asm");
await pg.waitForFunction(() => window.__sv.asm?.doc && !window.__sv.asm.doc.components.length);
await pg.click('#asm-tools [data-ac="fastener"]');
await pg.waitForSelector('#asm-pm [data-cat="Fans"]');
await pg.click('#asm-pm [data-cat="Fans"]');
await pg.waitForTimeout(300);
await pg.click('#asm-pm [data-kind="fan120"]');
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Noctua NF-A12x25 PWM", exact: true }).click();
await pg.waitForTimeout(300);
const card = await pg.evaluate(() => ({
  cards: [...document.querySelectorAll("#asm-pm [data-kind]")].map(b => b.dataset.kind),
  sizes: [...document.querySelectorAll("#asm-pm [data-size]")].map(b => b.textContent.trim()),
  desig: document.querySelector("#asm-pm .tb-desig b")?.textContent,
  specs: [...document.querySelectorAll("#asm-pm [data-fan] dt")].map((d, i) => `${d.textContent}: ${document.querySelectorAll("#asm-pm [data-fan] dd")[i].textContent}`),
  view: !!document.querySelector("#asm-pm .tb-view svg"),
}));
check("FN-1", card.cards.length === 11 && card.cards[0] === "fan20" && card.cards.includes("fan200") && card.cards.at(-1) === "blower51" && card.sizes.length === 7 && card.desig === "Noctua NF-A12x25 PWM" && card.specs.includes("Airflow: 102.1 m³/h") && card.specs.some(s => /^Noise: 22\.6 dB\(A\)/.test(s)) && card.view,
  "Fans tile: 10 axial frame sizes from 20 to 200 mm and the 51 mm radial blower; the 120 mm card has 7 models; the NF-A12x25 PWM shows airflow, pressure, speed, noise and power from Noctua's sheet with a front view", card, await snap(pg, "toolbox-fans"));

// FN-1b: the 51 mm blower card: its models, ratings from the maker's sheet, a side view; then back to the 120 mm card.
await pg.click('#asm-pm [data-kind="blower51"]');
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Delta BFB0512HH-F00", exact: true }).click();
await pg.waitForTimeout(300);
const bl = await pg.evaluate(() => ({
  sizes: [...document.querySelectorAll("#asm-pm [data-size]")].map(b => b.textContent.trim()),
  desig: document.querySelector("#asm-pm .tb-desig b")?.textContent,
  specs: [...document.querySelectorAll("#asm-pm [data-fan] dt")].map((d, i) => `${d.textContent}: ${document.querySelectorAll("#asm-pm [data-fan] dd")[i].textContent}`),
  view: !!document.querySelector("#asm-pm .tb-view svg"),
}));
check("FN-1b", bl.sizes.length === 4 && bl.desig === "Delta BFB0512HH-F00" && bl.specs.some(s => /^Airflow: 7\.8 m³\/h/.test(s)) && bl.view,
  "The 51 mm blower card lists 4 blowers (Delta 12/24 V, Sunon, Mechatronics); the Delta shows its sheet's airflow and pressure with a drawing", bl, await snap(pg, "toolbox-blower"));
await pg.click('#asm-pm [data-kind="fan120"]');
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Noctua NF-A12x25 PWM", exact: true }).click();
await pg.waitForTimeout(300);

// FN-2: inserted without a hole: one part named by the model, its ratings in the part's properties, light plastic.
await pg.getByRole("button", { name: "Insert without a hole" }).click();
await pg.waitForFunction(() => window.__sv.asm.doc.components.length === 1 && !window.__sv.asm.building, null, { timeout: 120000 });
await pg.waitForTimeout(500);
const part = await pg.evaluate(() => { const a = window.__sv.asm, c = a.doc.components[0], d = a.doc.parts[c.part].doc; return { name: c.name, mat: d.material?.name, custom: d.props?.custom, config: d.config, parts: window.__sv.viewer.parts.length }; });
check("FN-2", /^Noctua NF-A12x25 PWM/.test(part.name) && part.mat === "Nylon PA66-GF30" && part.custom?.Airflow && part.custom?.Model === "NF-A12x25 PWM" && part.config === "Noctua NF-A12x25 PWM" && part.parts === 1,
  "The fan goes in as a part named by its model, glass-filled nylon, with the data sheet ratings in its custom properties", part, await snap(pg, "fan-part"));
await pg.click("#asm-pm .pm-ok").catch(() => {});

// FN-3: a tube that fits a 40 mm fan, air; the fan opening picks a library model: both numbers filled, the hole's size offered.
const R = 30, r = 18.8, L = 80;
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
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
await pg.selectOption('#sim-tree [data-k="fluid"]', "Air");
await idle(pg);
await pg.click('#sim-tools [data-s="fanin"]');
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector('#sim-pm [data-k="ofanmodel"]');
const fits = await pg.evaluate(() => [...document.querySelectorAll('#sim-pm [data-k="ofanmodel"] optgroup')].find(g => /fits/.test(g.label))?.label ?? "");
await pg.selectOption('#sim-pm [data-k="ofanmodel"]', "Noctua NF-A4x10 PWM");
await pg.waitForSelector('#sim-pm [data-v="ofanmodelnote"]');
const p3 = await pg.evaluate(() => { const p = document.getElementById("sim-pm"); return { val: p.querySelector('[data-k="oval"]').value, q: p.querySelector('[data-k="ofan"]').value, note: p.querySelector('[data-v="ofanmodelnote"]').textContent, curve: p.querySelector('[data-v="ofannote"]').textContent }; });
const img3 = await snap(pg, "fan-model-panel");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
check("FN-3", fits === "40 mm frame (fits this hole)" && p3.val === "19.1 Pa" && p3.q === "8.9 m³/h" && /Noctua product information sheet/.test(p3.note) && /typical axial curve/.test(p3.curve),
  "The fan panel offers the library grouped by frame, marks the 40 mm frame as fitting this hole; NF-A4x10 PWM fills 19.1 Pa and 8.9 m³/h, names its source and says the curve is a typical axial shape", { fits, p3 }, img3);

// FN-4: typing a number goes back to own values (the model is dropped); picking it again restores the numbers.
await pg.click(`#sim-tree .sim-openings .sim-row [data-a="oedit"]`);
await pg.waitForSelector('#sim-pm [data-k="ofanmodel"]');
await pg.fill('#sim-pm [data-k="oval"]', "15 Pa"); await pg.press('#sim-pm [data-k="oval"]', "Tab"); await pg.waitForTimeout(300);
const p4 = await pg.evaluate(() => ({ model: document.querySelector('#sim-pm [data-k="ofanmodel"]').value, note: !!document.querySelector('#sim-pm [data-v="ofanmodelnote"]') }));
await pg.selectOption('#sim-pm [data-k="ofanmodel"]', "Noctua NF-A4x10 PWM");
await pg.waitForTimeout(300);
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row")].map(li => li.textContent.replace(/\s+/g, " ").trim()));
check("FN-4", p4.model === "" && !p4.note && rows.some(x => /fan in, Noctua NF-A4x10 PWM/.test(x)),
  "A typed pressure turns the model back to 'Typed from a data sheet'; picked again, the tree row names the fan model", { p4, rows });

// FN-5: a grille at the other end, solve: the fan moves less than its free flow and adds the pressure its curve gives at that flow.
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
await pg.click('#sim-tools [data-s="vent"]');
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
await pg.mouse.move(botRim[0], botRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.waitForFunction(() => window.__sv.sim.state().flow.ready, null, { timeout: 120000 });
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 900000 });
await pg.waitForTimeout(500);
const f5 = await flow(), res = f5.result;
const iF = f5.openings.findIndex(o => o.type === "fan"), oF = res?.openings[iF];
const Qf = 8.9 / 3600, P0 = 19.12, SHAPE = [1, 0.86, 0.72, 0.6, 0.5, 0.43, 0.36, 0.28, 0.19, 0.1, 0];
const x = oF ? 10 * oF.q / Qf : NaN, i = Math.min(9, Math.floor(x)), onCurve = P0 * (SHAPE[i] + (SHAPE[i + 1] - SHAPE[i]) * (x - i));
const oV = res?.openings[f5.openings.findIndex(o => o.type === "vent")];
check("FN-5", !!res && oV && Math.abs(oF.q + oV.q) < 0.01 * oF.q && oF.q > 0.05 * Qf && oF.q < Qf && Math.abs(oF.jump / onCurve - 1) < 0.03,
  "Solved: what goes in comes out, the fan moves less than its free flow, and the pressure it adds is the library curve's at that flow (not the straight line). (Turbulent air in a short tube: the residual levels off near 1e-3 with the flow steady, with a straight-line fan as well.)", { converged: res?.converged, q: oF?.q, ofFree: oF ? oF.q / Qf : null, adds: oF?.jump, onCurve, straight: oF ? P0 * (1 - oF.q / Qf) : null, iterations: res?.iterations, error: f5.error }, await snap(pg, "fan-solved"));

// FN-6: the fan opening offers the radial blowers in their own group; a blower says its curve is a typical radial one.
await pg.click(`#sim-tree .sim-openings .sim-row [data-a="oedit"]`);
await pg.waitForSelector('#sim-pm [data-k="ofanmodel"]');
const groups = await pg.evaluate(() => [...document.querySelectorAll('#sim-pm [data-k="ofanmodel"] optgroup')].map(g => g.label));
await pg.selectOption('#sim-pm [data-k="ofanmodel"]', "Delta BFB0512HH-F00");
await pg.waitForTimeout(300);
const p6 = await pg.evaluate(() => { const p = document.getElementById("sim-pm"); return { val: p.querySelector('[data-k="oval"]').value, q: p.querySelector('[data-k="ofan"]').value, curve: p.querySelector('[data-v="ofannote"]')?.textContent ?? "" }; });
const img6 = await snap(pg, "blower-panel");
await pg.click("#sim-pm .pm-cancel");
await idle(pg);
check("FN-6", groups.includes("Radial blowers, 51 mm") && p6.val === "215.7 Pa" && /7\.8 m³\/h/.test(p6.q) && /typical radial blower curve/.test(p6.curve),
  "The fan list has a 'Radial blowers, 51 mm' group; the Delta blower fills 215.7 Pa and 7.8 m³/h and says its curve is a typical radial blower curve", { groups, p6 }, img6);

await finish(browser, pg);
