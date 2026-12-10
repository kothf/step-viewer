// Macros by hand (FRS-scripting AT-SC1-7, 9, 11, 12): every step is a click or key press in the Macros window.
// MA-1 a macro written in the window changes the open part as one undo step, and Undo takes it back;
// MA-2 Esc stops an endless loop and the part stays as it was; MA-3 rename, export, import, delete and undo,
// reload: the macro is kept and its text survives export and import; MA-4 keyboard: list arrows, Ctrl+Enter, focus back on close;
// MA-5 Russian: no English left, axe finds nothing serious.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open, snap, check, finish, idle, makeBlock } from "./lib.mjs";
import { axeOf, screenFacts } from "./appuxlib.mjs";

const { browser, pg } = await open("macros", "&macrolimit=3");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1200; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const docText = () => pg.evaluate(() => JSON.stringify(window.__sv.model.store.doc.features));

// MA-1: a 100 × 60 × 20 block made by hand; a macro makes it 35 deep and rounds its four vertical edges.
await makeBlock(pg, 100, 60, 20);
const before = await docText();
const vol0 = await pg.evaluate(() => window.__sv.model.last().props.volume);
await openMacros();
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-dlg [data-a=name]", { clickCount: 3 });
await pg.keyboard.type("Deeper block");
await pg.click("#mac-code");
await pg.keyboard.type(`const e = part.feature("Extrude1");\npart.edit(e, { depth: 35 });\npart.fillet(e.edges("sides"), 5);\n`);
await pg.keyboard.press("Control+Enter");
const r1 = await runDone(1);
await pg.click("#mac-dlg [data-a=close]");
await idle(pg);
const after = await pg.evaluate(() => ({ v: window.__sv.model.last().props.volume, ok: window.__sv.model.last().statuses.every(s => s.ok), label: window.__sv.model.store.undoLabel,
  n: window.__sv.model.store.doc.features.length }));
const img1 = await snap(pg, "macro-applied");
const want = 100 * 60 * 35 - 4 * (25 - Math.PI * 25 / 4) * 35;
await pg.keyboard.press("Control+z");
await idle(pg);
const undone = await docText();
check("MA-1", r1.lastResult?.ok && after.ok && Math.abs(after.v / want - 1) < 1e-3 && after.label === "Macro: Deeper block" && undone === before,
  "a macro typed in the window makes the block 35 deep with R5 vertical edges in one undo step, and Ctrl+Z takes it back", { vol0, after, want: Math.round(want) }, img1);
await pg.keyboard.press("Control+y");
await idle(pg);

// MA-2: an endless loop; Esc stops it, the window stays open and the part is unchanged.
await openMacros();
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-code");
await pg.keyboard.type("while (true) {}");
const kept = await docText();
await pg.keyboard.press("Control+Enter");
await pg.waitForTimeout(600);
const mid = await pg.evaluate(() => ({ stop: !document.querySelector("#mac-dlg [data-a=stop]").hidden, focus: document.activeElement?.dataset?.a }));
await pg.keyboard.press("Escape");
const r2 = await runDone(2);
const stopped = await pg.evaluate(() => ({ open: document.querySelector("#mac-dlg").open, out: document.querySelector("#mac-dlg .mac-out").textContent }));
check("MA-2", mid.stop && mid.focus === "stop" && r2.lastResult?.stopped === "user" && stopped.open && /Stopped\. The part is unchanged\./.test(stopped.out) && kept === await docText(),
  "while a macro runs Stop has the focus; Esc stops it, the window stays and the part is unchanged", { mid, stopped: r2.lastResult?.stopped });

// MA-3: export the first macro, import the file, compare; delete and undo; reload the app.
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
const code1 = await pg.inputValue("#mac-code");
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click("#mac-dlg [data-a=export]")]);
const dir = join(tmpdir(), "ht-macros"); mkdirSync(dir, { recursive: true });
const file = join(dir, dl.suggestedFilename());
await dl.saveAs(file);
const [chooser] = await Promise.all([pg.waitForEvent("filechooser"), pg.click("#mac-dlg [data-a=import]")]);
await chooser.setFiles(file);
await pg.waitForFunction(() => document.querySelectorAll("#mac-dlg .mac-list li[data-id]").length === 3);
const imported = await pg.evaluate(() => ({ name: document.querySelector("#mac-dlg [data-a=name]").value, code: document.querySelector("#mac-code").value }));
await pg.click("#mac-dlg [data-a=del]");
const delState = await pg.evaluate(() => ({ n: document.querySelectorAll("#mac-dlg .mac-list li[data-id]").length, undo: document.activeElement?.dataset?.a }));
await pg.keyboard.press("Enter");
const back = await pg.evaluate(() => document.querySelectorAll("#mac-dlg .mac-list li[data-id]").length);
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await openMacros();
const reloaded = await pg.evaluate(() => [...document.querySelectorAll("#mac-dlg .mac-list li[data-id]")].map(l => l.textContent));
check("MA-3", dl.suggestedFilename() === "Deeper block.js" && readFileSync(file, "utf8") === code1 && imported.code === code1 && imported.name === "Deeper block (2)"
  && delState.n === 2 && delState.undo === "undo" && back === 3 && reloaded.length === 3 && reloaded.includes("Deeper block"),
  "export writes the macro as a .js file, import brings back the same text, Delete offers Undo, and the macros are kept after a reload", { file: dl.suggestedFilename(), imported: imported.name, delState, back, reloaded });

// MA-4: keyboard: the list moves with the arrow keys, Esc closes and focus goes back to the File button.
await pg.focus("#mac-dlg .mac-list");
await pg.keyboard.press("Home");
const first = await pg.inputValue("#mac-dlg [data-a=name]");
await pg.keyboard.press("ArrowDown");
const second = await pg.inputValue("#mac-dlg [data-a=name]");
await pg.keyboard.press("Escape");
const closed = await pg.evaluate(() => ({ open: document.querySelector("#mac-dlg")?.open ?? false, focus: document.activeElement?.id }));
check("MA-4", first !== second && !closed.open && closed.focus === "file-btn", "arrow keys pick macros in the list, Esc closes the window and the focus is back on File", { first, second, closed });

// MA-5: Russian, axe, generic screen facts.
await pg.click("#lang-btn");
await pg.waitForTimeout(300);
await openMacros();
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
const left = await pg.evaluate(() => {
  const out = [], root = document.querySelector("#mac-dlg");
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.parentElement.closest('[translate="no"], .mac-out, .mac-gut') || !n.parentElement.getClientRects().length) continue;
    const t = n.textContent.trim().replace(/JavaScript|mc\.newPart\(name\)|\bpart\b|log\(…\)|Ctrl\+(Enter|Пробел)/g, "");
    if (/[A-Za-z]{3,}/.test(t)) out.push(t.slice(0, 40));
  }
  return out;
});
const axe = await axeOf(pg, "#mac-dlg");
const facts = await screenFacts(pg, "#mac-dlg");
const img5 = await snap(pg, "macros-ru");
check("MA-5", left.length === 0 && axe.length === 0, "the Russian Macros window has no English left and axe finds nothing serious", { left, axe, facts }, img5);
writeFileSync(join(dir, "facts.json"), JSON.stringify(facts, null, 1));
await pg.click("#mac-dlg [data-a=close]");
await pg.click("#lang-btn");
await finish(browser, pg);
