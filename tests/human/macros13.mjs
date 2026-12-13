// Recording in assemblies by hand (FRS-scripting AT-SC12b-6): every step is a click or key press.
// MA-53 after the Pin joint example, Record shows the recording bar over the assembly;
// MA-54 a mate and the pattern suppressed from their right-click menus, Stop saves a recording with suppressMate and suppress lines;
// MA-55 both changes undone with Ctrl+Z, the recording run from the Macros window suppresses them again in one undo step.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("macros13");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1800; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const built = () => pg.waitForFunction(() => window.__sv.asm.doc && !window.__sv.asm.building && document.querySelector("#asm-busy").hidden, null, { timeout: 180000 });
const state = () => pg.evaluate(() => { const d = window.__sv.asm.doc; return { mates: d.mates.map(m => !!m.suppressed), patterns: (d.patterns ?? []).map(p => !!p.suppressed) }; });
const rowMenu = async (text, item) => {
  await pg.locator("#asm-tree .ft-row", { hasText: text }).first().click({ button: "right" });
  await pg.waitForSelector("#asm-menu");
  await pg.locator("#asm-menu button", { hasText: item }).first().click();
  await built();
};

await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
await pg.selectOption("#mac-dlg [data-a=example]", "pinjoint");
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await built();

// MA-53
await pg.click("#mac-dlg [data-a=record]");
await pg.waitForSelector("#mac-dlg[open]", { state: "detached" }).catch(() => {});
const bar = await pg.evaluate(() => { const el = document.querySelector("#st-macro"); return { shown: !el.hidden, text: el.textContent }; });
const img53 = await snap(pg, "recording");
check("MA-53", bar.shown && /Recording macro/.test(bar.text), "Record over the assembly shows the recording bar", bar, img53);

// MA-54
const start = await state();
await rowMenu("Coincident", "Suppress");
await rowMenu("Pattern", "Suppress");
const changed = await state();
await pg.click("#st-macro [data-a=recstop]");
await pg.waitForSelector("#mac-dlg[open]");
const rec = await macState();
const img54 = await snap(pg, "recorded");
check("MA-54", changed.mates.includes(true) && changed.patterns.includes(true) && /a\.suppressMate\(/.test(rec.lastRecording ?? "") && /a\.suppress\(|suppressMate/.test(rec.lastRecording ?? ""),
  "Stop writes the mate and pattern changes as macro lines", { start, changed, code: rec.lastRecording }, img54);

// MA-55
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForSelector("#mac-dlg[open]", { state: "detached" }).catch(() => {});
await pg.keyboard.press("Control+z"); await built();
await pg.keyboard.press("Control+z"); await built();
const undone = await state();
await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
await pg.click("#mac-dlg [data-a=run]");
await runDone(2);
await built();
const again = await state();
const img55 = await snap(pg, "replayed");
check("MA-55", JSON.stringify(undone) === JSON.stringify(start) && JSON.stringify(again) === JSON.stringify(changed),
  "the recording run on the undone assembly suppresses both again", { undone, again }, img55);

await finish(browser, pg);
