// Macro help by hand (FRS-scripting SC5, AT-SC5-1..4): every step in the app is a click or key press.
// MA-25 a plate written with the suggestions only (dot, a few letters, Enter) runs and makes the 100 × 60 × 20 plate;
// MA-26 the list follows the arrow keys and a mouse click on an item puts it in; the help line marks the argument typed;
// MA-27 each new example (bracket … params) runs from Examples… and says in the console what it made, with no error;
// MA-28 How macros work opens the Help topic, and its Open Macros button brings the Macros window back;
// MA-29 in Russian the hint is Russian, the list and the help line stay English (they are code), nothing English is left elsewhere;
// MA-30 the open list and the window have no serious or critical axe findings, and Download type declarations saves mc.d.ts.
import { open, snap, check, finish } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("macros7");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const until = async (f, n = 1500) => { for (let i = 0; i < n; i++) { const s = await macState(); if (f(s)) return s; await pg.waitForTimeout(100); } return macState(); };
const comp = () => pg.evaluate(async () => (await window.__sv.macros()).completion());
const openMacros = async () => {
  await pg.click("#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const run = async () => {
  const n = (await macState()).runs;
  await pg.click("#mac-dlg [data-a=run]");
  return until(s => s.runs > n && !s.running);
};

await openMacros();
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-code");
await pg.keyboard.press("Control+a");
await pg.keyboard.press("Delete");
// MA-25: only the start of each name is typed; Enter takes the item the list shows.
const pick = async (start) => { await pg.keyboard.type(start); await pg.waitForTimeout(80); const c = await comp(); await pg.keyboard.press("Enter"); return c; };
await pg.keyboard.type("const p = mc.");
const c1 = await pick("newP");
await pg.keyboard.type("\"Plate\");\nconst s = p.");
const c2 = await pick("sk");
await pg.keyboard.type("\"XY\");\ns.");
const c3 = await pick("rec");
await pg.keyboard.type("0, 0, 100, 60);\np.");
const c4 = await pick("extr");
await pg.keyboard.type("s, 20);\nlog(\"volume\", Math.round((await p.build()).volume));");
const code = await pg.inputValue("#mac-code");
await snap(pg, "ma25-typed");
const r25 = await run();
const out25 = await pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
check("MA-25", r25.lastResult?.ok && /volume 120000/.test(out25) && /p\.extrude\(s, 20\)/.test(code) && /mc\.newPart\("Plate"\)/.test(code),
  "a plate typed with the suggestions runs and makes 120,000 mm³", JSON.stringify({ code, out: out25.slice(-120), first: [c1, c2, c3, c4].map(c => c?.items?.[c.active]) }));

// MA-26: arrows, a click, and the help line's argument.
await pg.click("#mac-code");
await pg.keyboard.press("Control+End");
await pg.keyboard.type("\np.");
await pg.waitForTimeout(100);
const a0 = await comp();
await pg.keyboard.press("ArrowDown");
await pg.keyboard.press("ArrowDown");
const a2 = await comp();
await pg.keyboard.press("ArrowUp");
const a1 = await comp();
const item = await pg.$("#mac-comp li:has-text('fillet')");
if (item) await item.click();
const clicked = await pg.inputValue("#mac-code");
const focused = await pg.evaluate(() => document.activeElement?.id);
await pg.keyboard.type("[], 2");
const sig = await pg.evaluate(() => ({ text: document.querySelector("[data-v=sig]").textContent, bold: document.querySelector("[data-v=sig] b")?.textContent }));
await snap(pg, "ma26-sig");
check("MA-26", a0.open && a2.active === a0.active + 2 && a1.active === a0.active + 1 && /p\.fillet\($/.test(clicked.split("\n").pop()) && focused === "mac-code" && /fillet/.test(sig.text) && !!sig.bold,
  "arrow keys move in the list, a click puts the item in, the help line marks the argument being typed", JSON.stringify({ a: [a0.active, a1.active, a2.active], last: clicked.split("\n").pop(), focused, sig }));
if ((await comp())?.open) await pg.keyboard.press("Escape");

// MA-27: the new examples.
const ids = ["bracket", "washer", "pulley", "nut", "slots", "standoff", "edits", "selection", "params"];
const ex = {};
for (const id of ids) {
  await pg.evaluate(() => window.__sv.modeller.close());
  await pg.click("#mac-dlg [data-a=clear]");
  await pg.selectOption("#mac-dlg [data-a=example]", id);
  const r = await run();
  const lines = await pg.evaluate(() => [...document.querySelectorAll("#mac-dlg .mac-out > *")].map(e => [e.className, e.textContent]));
  ex[id] = { ok: r.lastResult?.ok, err: lines.filter(([c]) => /error/.test(c)).map(l => l[1]), said: lines.filter(([c]) => /log/.test(c)).map(l => l[1]).slice(0, 2) };
}
await snap(pg, "ma27-examples");
check("MA-27", ids.every(id => ex[id].ok && !ex[id].err.length && ex[id].said.length), "each new example runs and says what it made", JSON.stringify(ex));

// MA-28: Help topic and back.
await pg.click("#mac-dlg .mac-helplink");
const topic = await pg.waitForSelector("#hp-macros", { timeout: 10000 }).then(() => true).catch(() => false);
await snap(pg, "ma28-help");
await pg.click("#hp-macros .hp-try[data-try='file:macros']").catch(() => {});
const back = await pg.waitForSelector("#mac-dlg[open]", { timeout: 5000 }).then(() => true).catch(() => false);
check("MA-28", topic && back, "How macros work opens the Help topic and Open Macros brings the window back", JSON.stringify({ topic, back }));

// MA-30: axe on the open list, and the declarations.
await pg.click("#mac-code");
await pg.keyboard.press("Control+End");
await pg.keyboard.type("\nmc.");
await pg.waitForSelector("#mac-comp:not([hidden])").catch(() => {});
const axe = await axeOf(pg, "#mac-dlg");
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 10000 }).catch(() => null), (async () => { await pg.keyboard.press("Escape"); await pg.click("#mac-dlg [data-a=dts]"); })()]);
check("MA-30", axe.length === 0 && dl?.suggestedFilename() === "mc.d.ts", "no serious axe findings with the list open; Download type declarations saves mc.d.ts", JSON.stringify({ axe, file: dl?.suggestedFilename() }));

// MA-29: Russian.
await pg.click("#mac-dlg [data-a=close]");
await pg.evaluate(() => window.__sv.setLang?.("ru"));
await pg.evaluate(() => { localStorage.setItem("sv:lang", "ru"); });
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await openMacros();
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-code");
await pg.keyboard.type("part.");
await pg.waitForTimeout(150);
const ru = await pg.evaluate(() => ({ hint: document.querySelector(".mac-hint")?.textContent, link: document.querySelector(".mac-helplink")?.textContent, items: [...document.querySelectorAll("#mac-comp li")].slice(0, 3).map(l => l.textContent), lang: document.querySelector("#mac-comp")?.getAttribute("lang") }));
await pg.keyboard.press("Escape");
const left = await pg.evaluate(() => [...document.querySelectorAll("#mac-dlg button, #mac-dlg label, #mac-dlg h2, #mac-dlg p, #mac-dlg span")].filter(e => !e.closest("[translate=no], .mac-out, #mac-comp, [data-v=sig]") && e.children.length === 0)
  .map(e => e.textContent.trim()).filter(s => /[A-Za-z]{3,}/.test(s) && !/[А-Яа-я]/.test(s)));
await snap(pg, "ma29-ru");
check("MA-29", /Ctrl\+/.test(ru.hint ?? "") && /[А-Яа-я]/.test(ru.hint ?? "") && /[А-Яа-я]/.test(ru.link ?? "") && ru.lang === "en" && ru.items.length > 0 && left.length === 0,
  "the Russian window has a Russian hint and link, the list stays English, no English left", JSON.stringify({ ru, left }));

await finish(browser, pg);
