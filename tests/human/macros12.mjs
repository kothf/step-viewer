// Assembly builds from macros by hand (FRS-scripting AT-SC12-7): every step is a click or key press.
// MA-50 after the Pin joint example, a macro's mc.asm.build() reads the pin at (-30, 0, 20), the assembly solved and weighed;
// MA-51 mc.asm.interference() on the pinned plate reports no overlap; the run changes nothing (no undo step);
// MA-52 a sub-assembly made with newSub and inserted twice shows its parts in the view after the run.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("macros12");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1800; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const built = n => pg.waitForFunction(k => window.__sv.asm.doc?.components.length === k && !window.__sv.asm.building && document.querySelector("#asm-busy").hidden, n, { timeout: 180000 });
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
const type = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.click("#mac-code");
  await pg.keyboard.press("Control+a");
  await pg.keyboard.insertText(code);
};

await openMacros();
await pg.selectOption("#mac-dlg [data-a=example]", "pinjoint");
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await built(2);

// MA-50
await type(`const b = await mc.asm.build();\nconst p = b.components.find(c => c.name === "Pin<1>");\nlog("pin", p.at.map(v => Math.round(v)).join(" "), "ok", b.ok, "kg", b.mass.toFixed(3));`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(2);
const o50 = await out();
const img50 = await snap(pg, "build");
check("MA-50", /pin -30 0 20 ok true kg \d/.test(o50), "build() gives the solved pin place and the mass", { o50 }, img50);

// MA-51
const before = await pg.evaluate(() => JSON.stringify(window.__sv.asm.doc));
await type(`const hits = await mc.asm.interference();\nlog("overlaps", hits.length);`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(3);
const o51 = await out();
const same = await pg.evaluate(b => JSON.stringify(window.__sv.asm.doc) === b, before);
check("MA-51", /overlaps 0/.test(o51) && same, "interference() finds no overlap and changes nothing", { o51, same });

// MA-52
await type(`const a = mc.asm;\nconst s = a.newSub("Pins");\ns.insert(a.parts().find(p => p.name.startsWith("Pin")).key, { at: [0, 0, 0] });\na.insert(s, { at: [0, 100, 0] });\na.insert(s, { at: [0, -100, 0] });`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(4);
await built(4);
await pg.waitForTimeout(1500);
const o52 = await out();
await pg.click("#mac-dlg [data-a=close]");
const shown = await pg.evaluate(() => window.__sv.viewer.parts.length);
const img52 = await snap(pg, "subs");
check("MA-52", shown >= 6, "Two copies of a macro-made sub-assembly show in the view", { o52, shown }, img52);

await finish(browser, pg);
