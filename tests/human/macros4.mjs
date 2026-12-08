// Assembly macros by hand (FRS-scripting AT-SC4-1..4): every step is a click or key press.
// MA-11 the Pin joint example from the Examples list makes a new assembly; the pin sits in the plate's first hole at (-30, 0, 20);
// MA-12 a macro typed in the window moves the plate and removes the pin: one undo step, Ctrl+Z brings both back;
// MA-13 an assembly macro that names a missing face fails with its line selected, the assembly unchanged;
// MA-14 Russian: the run's outcome lines have no English left, axe finds nothing serious in the window.
import { open, snap, check, finish } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("macros4");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1200; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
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

// MA-11
await openMacros();
await pg.selectOption("#mac-dlg [data-a=example]", "pinjoint");
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await built(2);
await pg.waitForTimeout(1500);
const a11 = await pg.evaluate(() => { const d = window.__sv.asm.doc, c = d.components[1]; return { names: d.components.map(x => x.name), mates: d.mates.length, at: [c.tf[3], c.tf[7], c.tf[11]], shown: window.__sv.viewer.parts.length }; });
const o11 = await out();
await pg.click("#mac-dlg [data-a=close]");
const img11 = await snap(pg, "pin-joint");
check("MA-11", Math.hypot(a11.at[0] + 30, a11.at[1], a11.at[2] - 20) < 1e-3 && a11.mates === 2 && a11.shown >= 4 && /New assembly Pin joint/.test(o11),
  "The Pin joint example opens a new assembly: the pin sits in the first hole, three pins shown", { a11, o11 }, img11);

// MA-12
await openMacros();
await type(`const a = mc.asm;\na.move("Plate<1>", { at: [0, 0, 5] });\na.remove("Pin<1>");`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(2);
await built(1);
const o12 = await out();
await pg.click("#mac-dlg [data-a=close]");
const label = await pg.evaluate(() => window.__sv.asm.undoLabel ?? "");
await pg.keyboard.press("Control+z");
await built(2);
const back = await pg.evaluate(() => ({ n: window.__sv.asm.doc.components.length, mates: window.__sv.asm.doc.mates.length, z: window.__sv.asm.doc.components[0].tf[11] }));
const img12 = await snap(pg, "undone");
check("MA-12", /1 changed, 1 removed/.test(o12) && back.n === 2 && back.mates === 2 && Math.abs(back.z) < 1e-9,
  "Move and remove from a macro come back with one Ctrl+Z", { o12, label, back }, img12);

// MA-13
await openMacros();
await type(`const a = mc.asm;\nconst P = a.component("Plate<1>");\nP.ref("nope:end");`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(3);
const o13 = await out();
const sel = await pg.evaluate(() => { const ta = document.querySelector("#mac-code"); return ta.value.slice(0, ta.selectionStart).split("\n").length; });
const same = await pg.evaluate(() => window.__sv.asm.doc.components.length);
const img13 = await snap(pg, "error");
check("MA-13", /assembly is unchanged/.test(o13) && sel === 3 && same === 2, "A missing face fails on line 3, the assembly is unchanged", { o13, sel, same }, img13);

// MA-14
await pg.click("#mac-dlg [data-a=close]");
await pg.click("#lang-btn");
await pg.waitForTimeout(300);
await openMacros();
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
await pg.click("#mac-dlg [data-a=run]");
await runDone(4);
const o14 = await out();
const axe = await axeOf(pg, "#mac-dlg");
const img14 = await snap(pg, "russian");
const lines = o14.split(/(?=Выполняется|Готово|Остановлено)/).filter(l => /^(Готово|Остановлено)/.test(l));
const left = lines.filter(l => /\b(Done|Stopped|assembly|components)\b/.test(l));
check("MA-14", lines.length > 0 && left.length === 0 && axe.length === 0, "Russian: the outcome lines are Russian, axe finds nothing serious", { o14, axe }, img14);
await pg.click("#mac-dlg [data-a=close]");
await pg.click("#lang-btn");
await finish(browser, pg);
