// Event macros by hand (FRS-scripting SC9b, AT-SC9b-5): every step in the app is a click, key press or a typed text.
// MA-37 the Macros window sets "Run on its own when" per macro and the list marks such macros;
// MA-38 a variable changed by a hand macro runs the "A variable changes" macro once (no loop), the toast says so,
//       and one Undo takes its change back;
// MA-39 Save runs the "Before a part is saved" macro first: the saved file holds the custom property it wrote;
// MA-40 opening that file runs the "A part opens" macro, which sees the file name in mc.event;
// MA-41 the fieldset has no serious axe findings and the event names are in Russian in the Russian UI.
import { open, snap, check, finish, saveModel, openFiles } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
import { execSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { browser, pg } = await open("macros9");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const until = async (f, n = 900) => { for (let i = 0; i < n; i++) { const s = await macState(); if (f(s)) return s; await pg.waitForTimeout(100); } return macState(); };
const vars = () => pg.evaluate(() => Object.fromEntries((window.__sv.model?.store?.doc.vars ?? []).map(v => [v.name, v.expr])));
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));
const add = async (name, code, ev) => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.fill("#mac-dlg [data-a=name]", name);
  await pg.fill("#mac-code", code);
  if (ev) await pg.click(`#mac-dlg input[data-ev=${ev}]`);
};
const runHand = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.fill("#mac-code", code);
  const runs = (await macState()).runs;
  await pg.click("#mac-dlg [data-a=run]");
  return until(s => s.runs > runs && !s.running);
};

await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");

// MA-37: three event macros.
await add("Half height", `if (mc.event?.vars?.includes("W")) part.setVar("H", "W / 2");`, "vars");
await add("Stamp", `part.custom.set("Checked", "on save");`, "save");
await add("Hello", `log("opened " + mc.event.file);`, "open");
const marks = await pg.evaluate(() => [...document.querySelectorAll("#mac-dlg .mac-list li")].map(li => ({ name: li.querySelector("[translate]")?.textContent, ev: !!li.querySelector(".mac-ev"), title: li.title })));
const stored = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:macros")).map(m => ({ name: m.name, events: m.events })));
await snap(pg, "ma37-events");
check("MA-37", marks.filter(m => m.ev).length === 3 && stored.find(m => m.name === "Stamp")?.events?.join() === "save" && /Before a part is saved/.test(marks.find(m => m.name === "Stamp")?.title ?? ""),
  "each macro keeps its event and the list marks it", JSON.stringify({ marks, stored }));

// MA-38: a part with W and H, then W changed by a hand macro.
await runHand(`const p = mc.newPart("Block");\np.setVar("W", 100);\np.setVar("H", 30);\nconst s = p.sketch("XY");\ns.rect(0, 0, "W", 40);\np.extrude(s, "H");`);
const ev0 = (await macState()).events.runs;
await runHand(`part.setVar("W", 140);`);
const s38 = await until(s => s.events.runs > ev0, 300);
await pg.waitForTimeout(800);
const v38 = await vars(), t38 = await toasts(), runs38 = (await macState()).events.runs;
await snap(pg, "ma38-vars");
await pg.click("#mac-dlg [data-a=close]");
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(400);
const v38u = await vars();
check("MA-38", s38.events.last?.kind === "vars" && v38.H === "W / 2" && v38.W === "140" && runs38 === ev0 + 1 && /Half height ran after a variable changed/.test(t38) && v38u.H === "30" && v38u.W === "140",
  "the macro set H once, the toast names it, Undo takes back only its step", JSON.stringify({ v38, runs38, ev0, t38, v38u }));

// MA-39: Save writes the custom property first.
const dir = mkdtempSync(join(tmpdir(), "ma39-"));
const ev1 = (await macState()).events.runs;
const path = await saveModel(pg, dir, "Block");
const doc = JSON.parse(execSync(`unzip -p "${path}" document.json`).toString());
const s39 = await macState();
check("MA-39", doc.props?.custom?.Checked === "on save" && s39.events.runs === ev1 + 1 && s39.events.last?.kind === "save", "the saved file holds what the save macro wrote", JSON.stringify({ custom: doc.props?.custom, runs: s39.events.runs }));

// MA-40: opening the file in a fresh window (the part is still open in this one, which would only switch tabs).
const pg2 = await pg.context().newPage();
await pg2.goto(pg.url());
await pg2.waitForFunction(() => !!window.__sv, null, { timeout: 60000 });
await pg2.evaluate(() => { window.__toasts = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains("toast")) window.__toasts.push(n.textContent); }).observe(document.body, { childList: true, subtree: true }); });
await openFiles(pg2, [path]);
const state2 = async () => JSON.parse(await pg2.evaluate(async () => JSON.stringify(await window.__sv.macros())));
let s40 = await state2();
for (let i = 0; i < 300 && !s40.events.runs; i++) { await pg2.waitForTimeout(100); s40 = await state2(); }
await pg2.waitForTimeout(500);
const t40 = await pg2.evaluate(() => window.__toasts.join(" | "));
await snap(pg2, "ma40-open");
check("MA-40", s40.events.last?.kind === "open" && /opened Block\.mcadprt/.test(t40), "the open macro ran and saw the file name", JSON.stringify({ last: s40.events.last, t40 }));
await pg2.close();

// MA-41: axe on the window and Russian words.
await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
const ax = await axeOf(pg, "#mac-dlg");
await pg.click("#mac-dlg [data-a=close]");
await pg.click("#lang-btn");
await pg.waitForTimeout(300);
await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
const ru = await pg.evaluate(() => document.querySelector("#mac-dlg .mac-when").textContent);
await snap(pg, "ma41-ru");
check("MA-41", ax.length === 0 && /Запускать сам, когда/.test(ru) && /Меняется переменная/.test(ru), "no serious axe findings; Russian event names", JSON.stringify({ ax, ru }));

await finish(browser, pg);
