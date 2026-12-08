// Macro recording by hand (FRS-scripting AT-SC2-1, 4, 5, 6): every step is a click or key press.
// MA-6 Record, draw a block and fillet nothing else by hand, Stop: "Recording 1" opens; run on a new empty part = same features and volume;
// MA-7 pin it, the quick bar button builds it on another new part in one undo step; MA-8 two faces picked in the view
// are what mc.selection() gives; MA-9 nothing done: no macro, the status bar says so; MA-10 Russian: status bar and
// window have no English left, axe finds nothing serious.
import { open, snap, check, finish, idle, clickAt, screenOf, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("macros2");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 1200; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const newPart = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
};
const partFacts = () => pg.evaluate(() => ({ types: window.__sv.model.store.doc.features.map(f => f.type), v: window.__sv.model.last()?.props?.volume ?? 0,
  label: window.__sv.model.store.undoLabel }));

// MA-6: an empty part, Record, a 100 × 60 × 20 block drawn by hand, Stop.
await newPart();
await openMacros();
await pg.click("#mac-dlg [data-a=record]");
await pg.waitForSelector("#st-macro [data-a=recstop]");
const imgRec = await snap(pg, "recording");
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-50, -30, 0]));
await clickAt(pg, await screenOf(pg, [50, 30, 0]));
await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("20"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const made = await partFacts();
await pg.click("#st-macro [data-a=recstop]");
await pg.waitForSelector("#mac-dlg[open]");
const rec = await macState();
const note = await pg.evaluate(() => ({ name: document.querySelector("#mac-dlg [data-a=name]").value, out: document.querySelector("#mac-dlg .mac-out").textContent }));
await pg.click("#mac-dlg [data-a=close]");
await newPart();
await openMacros();
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
await pg.click("#mac-dlg [data-a=run]");
const r6 = await runDone(1);
await pg.click("#mac-dlg [data-a=close]");
await idle(pg);
const replay = await partFacts();
const img6 = await snap(pg, "replayed");
check("MA-6", note.name === "Recording 1" && rec.recorded === 1 && r6.lastResult?.ok && replay.types.join() === made.types.join() && Math.abs(replay.v / made.v - 1) < 1e-6,
  "a block drawn while recording comes back on a new part with the same features and volume", { made, replay, note, code: rec.lastRecording }, img6);

// MA-7: pin it, then its quick bar button builds it on another new part in one undo step.
await openMacros();
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
await pg.check("#mac-dlg [data-a=pin]");
await pg.click("#mac-dlg [data-a=close]");
await newPart();
const btn = pg.locator("#mc-quick .mc-macro", { hasText: "Recording 1" });
await btn.click();
const r7 = await runDone(2);
await idle(pg);
const pinned = await partFacts();
const toast7 = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent).join(" | "));
const img7 = await snap(pg, "pinned-run");
check("MA-7", r7.lastResult?.ok && Math.abs(pinned.v / made.v - 1) < 1e-6 && pinned.label === "Macro: Recording 1" && /Recording 1/.test(toast7),
  "the pinned recording runs from the quick bar as one undo step and says so in a toast", { pinned, toast7 }, img7);

// MA-8: click the top face, Ctrl+click the +X side face; a pinned macro reports mc.selection().
await openMacros();
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-dlg [data-a=name]", { clickCount: 3 });
await pg.keyboard.type("Show selection");
await pg.click("#mac-code");
await pg.keyboard.type(`const s = mc.selection();\nlog(s.faces.map(f => f.face).join(" "));\nreturn s.faces.length;\n`);
await pg.check("#mac-dlg [data-a=pin]");
await pg.click("#mac-dlg [data-a=close]");
await clickAt(pg, await screenOf(pg, [10, 5, 20]));
await clickAt(pg, await screenOf(pg, [50, 5, 10]), { modifiers: ["Control"] });
await pg.locator("#mc-quick .mc-macro", { hasText: "Show selection" }).click();
const r8 = await runDone(3);
const names = await pg.evaluate(() => { const n = window.__sv.model.last().faceNames; return n; });
const img8 = await snap(pg, "selection");
const got = String(r8.lastResult?.value ?? "");
const toast8 = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent).at(-1) ?? "");
check("MA-8", r8.lastResult?.ok && got === "2" && /Show selection: 2 ·/.test(toast8), "two faces picked in the view are what mc.selection() gives, and the toast shows what the macro returned", { value: got, toast8, log: r8.lastResult?.logs, faces: names?.length }, img8);
await pg.keyboard.press("Escape");

// MA-9: Record and Stop with nothing done.
await openMacros();
const savedN = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:macros") ?? "[]").length);
await pg.click("#mac-dlg [data-a=record]");
await pg.click("#st-macro [data-a=recstop]");
const st9 = await pg.evaluate(() => ({ text: document.querySelector("#st-macro").textContent, n: JSON.parse(localStorage.getItem("mc:macros") ?? "[]").length }));
const img9 = await snap(pg, "nothing-recorded");
check("MA-9", /did not change/.test(st9.text) && st9.n === savedN, "a recording with nothing done saves no macro and the status bar says so", st9, img9);
await pg.click("#st-macro [data-a=recx]");

// MA-10: Russian: status bar while recording and the window with Record and the pin box.
await pg.click("#lang-btn");
await pg.waitForTimeout(300);
await openMacros();
await pg.click("#mac-dlg .mac-list li[data-id]:first-child");
const axe = await axeOf(pg, "#mac-dlg");
const ruDlg = await pg.evaluate(() => [...document.querySelectorAll("#mac-dlg [data-a=record], #mac-dlg .mac-pin")].map(e => e.textContent.trim()));
await pg.click("#mac-dlg [data-a=record]");
await pg.waitForSelector("#st-macro [data-a=recstop]");
const ruBar = await pg.evaluate(() => document.querySelector("#st-macro").textContent);
const img10 = await snap(pg, "recording-ru");
await pg.click("#st-macro [data-a=recstop]");
const left = [...ruDlg, ruBar].filter(x => /[A-Za-z]{3,}/.test(x));
check("MA-10", left.length === 0 && axe.length === 0, "Russian: Record, the pin box and the recording status have no English left; axe finds nothing serious", { ruDlg, ruBar, axe }, img10);
await pg.click("#lang-btn");
void imgRec;
await finish(browser, pg);
