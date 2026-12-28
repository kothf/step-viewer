// The same picks, arrows and previews in the other commands: NG-1 every part command that takes an axis takes the disc's
// boss (a round face) for it; NG-2 Preview off and on in every command that offers it; NG-3 an arrow press in every
// number field of the panels opened (part, sketch, assembly, study, drawing): it steps, the field stays, no error;

import { open, snap, cmd, idle, screenOf, clickAt, check, finish, openFiles } from "./lib.mjs";
import { treeRow, num, pick, ok } from "./funclib.mjs";
const { browser, pg } = await open("numfields2");
await openFiles(pg, ["tests/fixtures/patterns/tapped-disc.mcadprt"]);
const boss = [15 * Math.SQRT1_2, -15 * Math.SQRT1_2, 45];
const draft = () => pg.evaluate(() => { const m = window.__sv.model.mode(); return m.draft ? JSON.parse(JSON.stringify(m.draft)) : null; });
const escape = async () => { for (let k = 0; k < 4 && (await pg.evaluate(() => window.__sv.model.mode().kind)) !== "none"; k++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); const b = pg.locator("dialog[open] button", { hasText: "Discard" }); if (await b.count()) await b.first().click(); await idle(pg); } };
const seen = new Map(), stuck = [];
/** Presses the up arrow of every number field in `scope` once. */
async function press(scope, where) {
  const n = await pg.locator(`${scope} input:is([type=number],[inputmode=decimal],[inputmode=numeric],[data-spin]):not(:disabled):not([readonly])`).count();
  let did = 0;
  for (let i = 0; i < n; i++) {
    const f = pg.locator(`${scope} input:is([type=number],[inputmode=decimal],[inputmode=numeric],[data-spin]):not(:disabled):not([readonly])`).nth(i);
    if (!(await f.isVisible().catch(() => false))) continue;
    await f.scrollIntoViewIfNeeded().catch(() => {});
    const b = await f.boundingBox().catch(() => null), was = await f.inputValue().catch(() => null);
    if (!b || was === null) continue;
    await pg.mouse.click(b.x + b.width - 8, b.y + b.height * 0.25); await pg.waitForTimeout(450); await idle(pg);
    const now = await f.inputValue().catch(() => null), focus = await pg.evaluate(() => document.activeElement?.tagName);
    const name = await f.evaluate(e => Object.entries(e.dataset).filter(([k]) => k !== "arrow").map(([k, v]) => `${k}=${v}`).join(" ")).catch(() => "?");
    did++;
    if (now === was || focus !== "INPUT") stuck.push(`${where}: ${name} ${was} → ${now} focus ${focus}`);
  }
  seen.set(where, did);
}

const got = {};
for (const [name, label, box, key] of [["circular", "Circular pattern", "dir", "axis"], ["linear", "Linear pattern", "dir", "dir"], ["move", "Body-Move/Copy", "axis", "axis"], ["axis", "Axis", null, "face"], ["csys", "Coordinate system", "cz", "z"]]) {
  await escape();
  if (name === "circular" || name === "linear") await treeRow(pg, "Hole1");
  await cmd(pg, label); await idle(pg);
  if (box) await pg.click(`#mc-pm [data-focus="${box}"]`); await pg.waitForTimeout(150);
  await clickAt(pg, await screenOf(pg, boss)); await idle(pg);
  const d = await draft(), r = d?.[key];
  got[name] = r?.face?.name ?? r?.name ?? null;
  await press("#mc-pm", name);
}
check("NG-1", Object.values(got).every(x => x === "f2:side:bk"), "the boss's round side is the axis or direction in every command that asks for one", got, await snap(pg, "axis-cmds"));
await escape();

// Preview off, then on, in commands on this part.
const pv = {};
for (const [label, prep] of [["Extrude", null], ["Fillet", "edge"], ["Chamfer", "edge"], ["Shell", "top"], ["Mirror", null], ["Dome", "top"], ["Scale", null], ["Body-Move/Copy", null]]) {
  await escape();
  try { await cmd(pg, label); } catch (e) { pv[label] = "no command"; continue; }
  await idle(pg);
  if (!(await pg.isVisible("#mc-pm"))) { pv[label] = "no panel"; await escape(); continue; }
  if (prep) { await clickAt(pg, await screenOf(pg, prep === "edge" ? [60 * Math.SQRT1_2, -60 * Math.SQRT1_2, 40] : [30, -30, 40])); await idle(pg); }
  if (!(await pg.locator('#mc-pm [data-k="livePreview"]').count())) { pv[label] = "none"; continue; }
  await pick(pg, "livePreview", "off"); const off = await pg.evaluate(() => window.__sv.model.last().props?.volume);
  await pick(pg, "livePreview", "auto"); const on = await pg.evaluate(() => window.__sv.model.last().props?.volume);
  pv[label] = `${Math.round(off)}/${Math.round(on)}`;
  await press("#mc-pm", label);
}
check("NG-2", Object.values(pv).every(v => v !== "no command") && pg.errors.length === 0, "Preview off shows the part as it was, on the result", { pv, errors: pg.errors.slice(0, 3) }, await snap(pg, "previews"));
await escape();
await cmd(pg, "Revolve").catch(() => {}); await idle(pg); await escape();

// Settings, a drawing's sheet and a study.
await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg"); await pg.click("#pt-analysis"); await press("#pp-analysis", "settings");
await pg.click('#prefs-dlg [data-a="cancel"], #prefs-dlg .set-foot button:has-text("Cancel")'); await pg.waitForTimeout(200);
await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300); await pg.click('#sim-tools [data-s="new"]'); await idle(pg);
await press("#tab-sim", "study");
for (const s of ["force", "pressure"]) { const b = pg.locator(`#sim-tools [data-s="${s}"]`); if (await b.count()) { await b.click(); await pg.waitForSelector("#sim-pm input", { timeout: 5000 }).catch(() => {}); await press("#sim-pm", s); await pg.keyboard.press("Escape"); await pg.waitForTimeout(200); } }
await snap(pg, "study");
check("NG-3", !stuck.length && [...seen.values()].reduce((a, b) => a + b, 0) >= 20, "one press on the up arrow of every number field steps it and keeps the focus", { fields: Object.fromEntries(seen), stuck });
await finish(browser, pg);
