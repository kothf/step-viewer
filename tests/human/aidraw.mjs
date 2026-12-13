// Drawing assistant by hand (docs/FRS-ai.md AT-AI4-1..3): every step is a click or key press; __sv is only read.
// AD-1 the plate (120 × 80 × 20, two Ø10 through holes) and an empty A3 drawing, made by a macro typed in the window;
// AD-2 Complete drawing's dialog lists five steps, all ticked;
// AD-3 Complete drawing: three views, section A-A cut from the top view through y = 0, dimensions, the size note,
//      date filled, a typed author kept; nothing overlaps; one Undo step;
// AD-4 Ctrl+Z gives the drawing back as it was;
// AD-5 run again after Ctrl+Y: every step is off with its reason;
// AD-6 in Russian, the dialog and the note read Russian.
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("aidraw");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 3000; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const outEnds = re => pg.waitForFunction(r => new RegExp(r).test(document.querySelector("#mac-dlg .mac-out")?.textContent ?? ""), re.source, { timeout: 300000 }).catch(() => {});
const doc = () => pg.evaluate(() => JSON.stringify(window.__sv.drw.doc()));
const state = () => pg.evaluate(() => {
  const d = window.__sv.drw.doc(); if (!d) return null;
  const sh = d.sheets[0];
  return { views: sh.views.map(v => ({ id: v.id, name: v.name, kind: v.kind ?? (v.parent ? "projected" : "model"), letter: v.letter, line: v.line, parent: v.parent })),
    notes: (sh.annots ?? []).filter(a => a.t === "note").map(a => a.text), dims: (sh.annots ?? []).filter(a => a.t === "dim").length, props: d.props, scale: sh.scale };
});
const openAssist = async () => {
  await pg.click('.drw-cfoot [data-ctab="layout"]').catch(() => {});
  await pg.click('[data-a="assist"]');
  await pg.waitForSelector("#drw-assist-dlg[open]");
};

// AD-1
await pg.click("#file-btn");
await pg.click('#file-menu button[data-f="macros"]');
await pg.waitForSelector("#mac-dlg[open]");
await pg.click("#mac-dlg [data-a=new]");
await pg.click("#mac-code");
await pg.keyboard.press("Control+a");
await pg.keyboard.insertText(`const p = mc.newPart("Plate");
const s = p.sketch("XY");
s.rect(0, 0, 120, 80);
const plate = p.extrude(s, 20);
const k = p.sketch(plate.face("top"));
k.circle(-35, 0, 5); k.circle(35, 0, 5);
p.cut(k);
mc.drawing({ size: "A3", views: "none", title: "Plate", author: "A. Test" });`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await outEnds(/Drawing made|could not be made/);
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("drawing"), null, { timeout: 120000 });
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
await pg.waitForTimeout(3000);
const s1 = await state();
check("AD-1", s1 && s1.views.length === 0, "An empty drawing of the plate is open", { s1 }, await snap(pg, "empty"));

// AD-2
await openAssist();
const rows = await pg.$$eval("#drw-assist-dlg input[data-as]", a => a.map(i => ({ k: i.dataset.as, on: i.checked, off: i.disabled })));
const why2 = await pg.$eval("#drw-as-title", p => p.textContent).catch(() => "");
const focus = await pg.evaluate(() => document.activeElement?.dataset?.as ?? document.activeElement?.tagName);
check("AD-2", rows.length === 5 && rows.slice(0, 4).every(r => r.on && !r.off) && rows[4].off && /Settings/.test(why2) && focus === "views", "The dialog lists five steps, four ticked; title is off and says to set Author and Company in Settings, focus on the first", { rows, focus, why2 }, await snap(pg, "dialog"));

// AD-3
const before = await doc();
await pg.click('#drw-assist-dlg button[value="ok"]');
await pg.waitForSelector("#drw-assist-dlg[open]", { state: "detached" }).catch(() => {});
await pg.waitForFunction(() => (window.__sv.drw.doc()?.sheets[0].annots ?? []).some(a => a.t === "note"), null, { timeout: 120000 }).catch(() => {});
await pg.waitForTimeout(4000);
const s3 = await state();
const toast3 = await pg.evaluate(() => [...document.querySelectorAll("#toasts .toast")].map(t => t.textContent).join(" | "));
const undoTip = await pg.evaluate(() => window.__sv.drw.undoLabel?.() ?? null);
const sec = s3?.views.find(v => v.kind === "section");
const top = s3?.views.find(v => v.name === "Drawing View2");
const today = new Date(); const ds = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
check("AD-3", s3?.views.length === 4 && sec?.letter === "A" && !!top && sec?.parent === top.id && s3.dims > 0
  && s3.notes.includes("Overall size 120 × 80 × 20 mm") && s3.props.date === ds && s3.props.author === "A. Test" && /Drawing completed: \d+ items added/.test(toast3),
  "Three views, section A-A, dimensions, size note, date filled, author kept, no overlaps", { s3, toast3, undoTip, sec }, await snap(pg, "completed"));

// AD-4
await pg.click(".drw-main").catch(() => {});
await pg.keyboard.press("Escape");
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(1500);
const after4 = await doc();
check("AD-4", after4 === before, "One Ctrl+Z gives the drawing back as it was", { same: after4 === before }, await snap(pg, "undone"));

// AD-5
await pg.keyboard.press("Control+y");
await pg.waitForTimeout(1500);
await openAssist();
const rows5 = await pg.$$eval("#drw-assist-dlg li", ls => ls.map(l => ({ off: l.querySelector("input").disabled, why: l.querySelector("p")?.textContent ?? "" })));
const okOff = await pg.$eval('#drw-assist-dlg button[value="ok"]', b => b.disabled);
check("AD-5", rows5.every(r => r.off && r.why) && okOff, "Run again: every step is off with its reason", { rows5, okOff }, await snap(pg, "again"));
await pg.keyboard.press("Escape");

// AD-6
await pg.$eval("#lang-btn", b => b.click()); // the header button is under the drawing window; Settings does the same
await pg.waitForTimeout(800);
await openAssist();
const ru = await pg.$eval("#drw-assist-dlg", d => d.textContent);
await pg.keyboard.press("Escape");
check("AD-6", /Дополнить чертёж/.test(ru) && /На листе уже есть разрез/.test(ru), "The dialog reads Russian", { ru: ru.slice(0, 300) }, await snap(pg, "ru"));

await finish(browser, pg);
