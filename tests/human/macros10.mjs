// Macros on the open drawing by hand (FRS-scripting AT-SC10-1..6): every step is a click or key press.
// MA-42 with the plate's drawing open, a macro reads its views through mc.activeDrawing and adds a detail of a hole,
//       a section, a note and dimensions, and removes a view: all on the sheet after the run;
// MA-43 one Ctrl+Z in the drawing takes the whole change back;
// MA-44 a step the sheet cannot do (a view with no room left) fails with a message and leaves the drawing as it was;
// MA-45 a new drawing made with steps: no standard views, a front view and its projection, a title.
import { readFileSync } from "node:fs";
import { open, snap, check, finish } from "./lib.mjs";

const { browser, pg } = await open("macros10");
await pg.evaluate(() => localStorage.removeItem("mc:macros"));
const files = {};
pg.on("download", async d => { const p = await d.path().catch(() => null); if (p) files[d.suggestedFilename()] = readFileSync(p); });
const macState = async () => JSON.parse(await pg.evaluate(async () => JSON.stringify(await window.__sv.macros())));
const runDone = async n => { for (let i = 0; i < 3000; i++) { const s = await macState(); if (s.runs >= n && !s.running) return s; await pg.waitForTimeout(100); } return macState(); };
const openMacros = async () => {
  const inDrawing = await pg.evaluate(() => document.querySelector("#app").classList.contains("drawing"));
  await pg.click(inDrawing ? ".drw-top [data-a=file]" : "#file-btn");
  await pg.click('#file-menu button[data-f="macros"]');
  await pg.waitForSelector("#mac-dlg[open]");
};
const out = () => pg.evaluate(() => document.querySelector("#mac-dlg .mac-out").textContent);
const outEnds = re => pg.waitForFunction(r => new RegExp(r).test(document.querySelector("#mac-dlg .mac-out")?.textContent ?? ""), re.source, { timeout: 300000 }).catch(() => {});
const type = async code => {
  await pg.click("#mac-dlg [data-a=new]");
  await pg.click("#mac-code");
  await pg.keyboard.press("Control+a");
  await pg.keyboard.insertText(code);
};
const state = () => pg.evaluate(() => {
  const d = window.__sv.drw.doc(); if (!d) return null;
  return { name: d.name, sheets: d.sheets.length, views: d.sheets[0].views.map(v => ({ name: v.name, kind: v.kind ?? "model", letter: v.letter, x: Math.round(v.x), y: Math.round(v.y) })),
    notes: (d.sheets[0].annots ?? []).filter(a => a.t === "note").map(a => a.text), dims: (d.sheets[0].annots ?? []).filter(a => a.t === "dim").length,
    props: d.props, open: document.querySelector("#app").classList.contains("drawing") };
});

// The plate and its drawing from the example.
await openMacros();
await pg.selectOption("#mac-dlg [data-a=example]", "drawing");
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await outEnds(/Drawing made|could not be made/);
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForTimeout(1500);
const s0 = await state();

// MA-42
await openMacros();
const runOn = await pg.evaluate(() => !document.querySelector("#mac-dlg [data-a=run]").disabled);
await type(`const d = mc.activeDrawing;
log("views", d.views().map(v => v.name).join(", "));
d.detail("Drawing View1", { center: [40, 20, 20], radius: 8, scale: "3:1" });
const cut = d.section("Drawing View1", { through: [0, 20, 10], dir: "h" });
d.remove("Drawing View3");
d.dimensions("Drawing View1");
d.note("Break sharp edges", [40, 40]);
log("section", cut.letter);`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(2);
await outEnds(/Drawing changed|could not be changed/);
const o42 = await out();
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForTimeout(1500);
const s42 = await state();
const img42 = await snap(pg, "changed");
const kinds = s42?.views.map(v => v.kind) ?? [];
check("MA-42", runOn && s0?.views.length === 3 && s42?.views.length === 4 && kinds.includes("section") && kinds.includes("detail") && !s42.views.some(v => v.name === "Drawing View3")
  && s42.notes.includes("Break sharp edges") && s42.dims > 0 && /views Drawing View1, Drawing View2, Drawing View3/.test(o42) && /Undo takes/.test(o42),
  "A macro on the open drawing adds a detail, a section, a note and dimensions and removes a view", { runOn, s0, s42, o42 }, img42);

// MA-43
await pg.click(".drw-sheet, svg.drw-svg, .drw-main").catch(() => {});
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(1000);
const s43 = await state();
const img43 = await snap(pg, "undone");
check("MA-43", s43?.views.length === 3 && s43.notes.length === 0 && s43.dims === s0.dims,
  "One Ctrl+Z takes the macro's whole change back", { s43 }, img43);

// MA-44
await openMacros();
await type(`const d = mc.activeDrawing;
d.note("Should not stay", [40, 40]);
d.modelView("iso", { scale: 40 });`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(3);
await outEnds(/Drawing changed|could not be changed/);
const o44 = await out();
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForTimeout(800);
const s44 = await state();
const img44 = await snap(pg, "failed");
check("MA-44", /could not be changed/.test(o44) && /No room left/.test(o44) && s44?.views.length === 3 && s44.notes.length === 0,
  "A step the sheet cannot do fails with a message and leaves the drawing as it was", { o44, s44 }, img44);

// MA-45: back to the part, a new drawing made with steps
await pg.click(".drw-top [data-a=back]");
await pg.waitForFunction(() => !document.querySelector("#app").classList.contains("drawing"), null, { timeout: 30000 }).catch(() => {});
await openMacros();
await type(`const d = mc.drawing({ size: "A3", views: "none", title: "Plate steps" });
const f = d.modelView("front", { at: [120, 180] });
d.projected(f, "right");
d.note("Made by a macro", [40, 40]);`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(4);
await outEnds(/Drawing made|could not be made/);
const o45 = await out();
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForTimeout(1500);
const s45 = await state();
const img45 = await snap(pg, "steps");
check("MA-45", s45?.open && s45.views.length === 2 && s45.props.title === "Plate steps" && s45.notes.includes("Made by a macro"),
  "A new drawing made with steps has the front view, its projection and the note", { s45, o45 }, img45);

await finish(browser, pg);
