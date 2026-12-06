// Rotating bodies (docs/FRS-flow.md FR-FBC-020/021): a tube made by hand, a shaft of half the bore as a second body in it,
// the shaft turned at 10 rpm about Z in the water flowing through; the results give its torque and power.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
const { browser, pg } = await open("flowrotor");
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
const bar = () => pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="rotor"]'); return b ? { off: b.disabled, why: b.dataset.why ?? "" } : null; });

// the study: 0.02 L/min of water (slow: the gap's flow stays laminar) in at the top, out to the atmosphere at the bottom
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(500);
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-k="oval"]', "0.02 L/min");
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

// FR-1: a part of one body: the bar button is off and says why
const b1 = await bar();
check("FR-1", b1 && b1.off && /two bodies/.test(b1.why), "With one body, Rotating body is off and says the part needs two bodies or more", b1, await snap(pg, "rotor-one-body"));

// the shaft as a body of its own: circle of half the bore, Merge off, from 30 mm up, 20 mm long
await sketchCircles([r / 2]);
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

// FR-2: the button opens the panel with both bodies; a word for the speed is refused under its field
const b2 = await bar();
await pg.click('#sim-tools [data-s="rotor"]');
await pg.waitForSelector('#sim-pm [data-k="rrpm"]');
const p2 = await pg.evaluate(() => ({ title: document.querySelector("#sim-pm h3")?.textContent, bodies: [...document.querySelectorAll('#sim-pm [data-k="rbody"] option')].map(o => o.textContent), focus: document.activeElement?.dataset?.k ?? "" }));
await pg.fill('#sim-pm [data-k="rrpm"]', "fast");
await pg.press('#sim-pm [data-k="rrpm"]', "Enter");
await pg.waitForTimeout(300);
const bad = await pg.evaluate(() => { const e = document.querySelector('#sim-pm [data-k="rrpm"]'); return { msg: document.querySelector('#sim-pm [data-v="rbad"]')?.textContent ?? "", invalid: e?.getAttribute("aria-invalid"), open: !!window.__sv.sim.state().flow.redit }; });
check("FR-2", b2 && !b2.off && p2.title === "Rotating body" && p2.bodies.length === 2 && /Not a turning speed/.test(bad.msg) && bad.invalid === "true" && bad.open,
  "With two bodies the button opens Rotating body with both bodies listed; a word for a speed is refused under its field and the panel stays", { b2, p2, bad }, await snap(pg, "rotor-bad"));

// FR-3: the panel starts on the shaft (the smallest body); a click on the tube's outer wall picks the tube, the list picks the
// shaft back; axis Z, 10 rpm: a row and the axis on the model
await pg.waitForTimeout(500);
const first = await pg.evaluate(() => { const s = document.querySelector('#sim-pm [data-k="rbody"]'); return s.options[s.selectedIndex].textContent; });
await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, 0]));
await pg.waitForTimeout(300);
const onTube = await pg.evaluate(() => { const s = document.querySelector('#sim-pm [data-k="rbody"]'); return s.options[s.selectedIndex].textContent; });
await pg.selectOption('#sim-pm [data-k="rbody"]', { label: "Extrude2" });
const picked = (await sim()).flow.redit?.body;
await pg.selectOption('#sim-pm [data-k="raxis"]', "2");
await pg.fill('#sim-pm [data-k="rrpm"]', "10 rpm");
await pg.press('#sim-pm [data-k="rrpm"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
const f3 = (await sim()).flow;
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-rotors .sim-row")].map(e => e.textContent));
const marks = f3.marks.filter(m => m.startsWith("rotor:") || m.startsWith("raxis:"));
check("FR-3", first === "Extrude2" && onTube === "Extrude1" && rows.length === 1 && /10 rpm/.test(rows[0]) && marks.length === 2 && f3.rotors?.[0]?.rpm === 10 && f3.rotors[0].axis === 2,
  "The panel starts on the shaft, a click on the tube picks the tube; OK makes a row with the speed and shows the body and its axis on the model", { rows, marks, rotors: f3.rotors, picked, first, onTube }, await snap(pg, "rotor-row"));

// FR-4: Solve: the torque works against the turning and is of the size of the Couette flow in the gap, power = −torque × ω
const f4 = await solve();
const res = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-rotortable tbody tr")].map(tr => ({ id: tr.dataset.fr, torque: tr.querySelector('[data-v="frtorque"]')?.textContent, power: tr.querySelector('[data-v="frpower"]')?.textContent })));
const rr = f4.result?.rotors?.[0];
const w = 10 * 2 * Math.PI / 60, r1 = r / 2000, r2 = r / 1000, couette = 4 * Math.PI * 1e-3 * 0.02 * w * r1 * r1 * r2 * r2 / (r2 * r2 - r1 * r1);
check("FR-4", rr && rr.torque < 0 && -rr.torque > 0.8 * couette && -rr.torque < 2 * couette && Math.abs(rr.power + rr.torque * w) < 1e-9 * Math.max(1, Math.abs(rr.power)) && res.length === 1 && /N·m/.test(res[0].torque),
  "Solve gives a torque against the turning, near the gap's Couette torque (ends add), and power = −torque × ω in the table", { rr, couette, res, error: f4.error }, await snap(pg, "rotor-solved"));

// FR-5: the other way round: the torque turns sign; the old results read stale first
await pg.click('#sim-tree .sim-rotors [data-a="redit"]');
await pg.waitForSelector('#sim-pm [data-k="rrpm"]');
await pg.fill('#sim-pm [data-k="rrpm"]', "-10");
await pg.press('#sim-pm [data-k="rrpm"]', "Enter");
await idle(pg);
const stale = (await sim()).flow.result?.stale;
const f5 = await solve();
const rr5 = f5.result?.rotors?.[0];
check("FR-5", stale && rr5 && rr && Math.abs(rr5.torque + rr.torque) < 0.05 * Math.abs(rr.torque),
  "A minus speed turns the body the other way: the torque changes sign; the old results read stale first", { stale, t1: rr?.torque, t2: rr5?.torque }, await snap(pg, "rotor-reversed"));

// FR-6: delete the row: no rotating body, results stale
await pg.click('#sim-tree .sim-rotors [data-a="rdel"]');
await idle(pg);
const f6 = (await sim()).flow;
check("FR-6", !(f6.rotors ?? []).length && f6.result?.stale && !f6.marks.some(m => m.startsWith("rotor:")), "Deleting the row takes the rotating body away and the results read stale", { rotors: f6.rotors, stale: f6.result?.stale }, await snap(pg, "rotor-deleted"));
await finish(browser, pg);
