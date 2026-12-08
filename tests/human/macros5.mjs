// Drawings from macros by hand (FRS-scripting AT-SC4-5/6): every step is a click or key press.
// MA-15 the "Plate with a drawing" example makes the plate, then a drawing with three views on A3, saved as a
//       one-page PDF and a DXF that ezdxf's audit passes, under the names the macro gave;
// MA-16 a typed macro asks an empty ANSI B sheet of the open part: ANSI format, third angle, no views, no files;
// MA-17 a bad sheet size fails on its line and makes no drawing;
// MA-18 with the drawing open, Run is off and says to close it first.
import { writeFileSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { open, snap, check, finish, OUT } from "./lib.mjs";

const { browser, pg } = await open("macros5");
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
const sheet = () => pg.evaluate(() => { const d = window.__sv.drw.doc(); return d ? { name: d.name, size: d.sheets[0].size, format: d.sheets[0].format, projection: d.sheets[0].projection, views: d.sheets[0].views.length, props: d.props, open: document.querySelector("#app").classList.contains("drawing") } : null; });
const closeDrawing = async () => {
  await pg.evaluate(() => window.__sv.drawing.hide?.());
};

// MA-15
await openMacros();
await pg.selectOption("#mac-dlg [data-a=example]", "drawing");
await pg.click("#mac-dlg [data-a=run]");
await runDone(1);
await outEnds(/Drawing made|could not be made/);
for (let i = 0; i < 50 && Object.keys(files).length < 2; i++) await pg.waitForTimeout(100);
const o15 = await out();
const s15 = await sheet();
await pg.click("#mac-dlg [data-a=close]");
await pg.waitForTimeout(500);
const img15 = await snap(pg, "drawing");
const pdf = files["plate-100.pdf"], dxf = files["plate-100.dxf"];
const pages = pdf ? (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length : 0;
let audit = "no file";
if (dxf) {
  const f = `${OUT}/macros5-plate-100.dxf`; writeFileSync(f, dxf);
  if (pdf) writeFileSync(`${OUT}/macros5-plate-100.pdf`, pdf);
  try { audit = execFileSync("python3", ["-I", "-c", "import sys, ezdxf; d = ezdxf.readfile(sys.argv[1]); a = d.audit(); print(len(a.errors), len(d.modelspace()))", f]).toString().trim(); } catch (e) { audit = String(e.message).slice(0, 200); }
}
check("MA-15", s15?.open && s15.size === "A3" && s15.views === 3 && s15.props.title === "Plate" && pages === 1 && /^0 [1-9]/.test(audit) && /saved as plate-100\.pdf, plate-100\.dxf/.test(o15),
  "The drawing example makes three views on A3 and saves a one-page PDF and a DXF that passes ezdxf's audit", { s15, pages, audit, files: Object.keys(files), o15 }, img15);

// MA-18 (the drawing is open now)
await openMacros();
const r18 = await pg.evaluate(() => { const b = document.querySelector("#mac-dlg [data-a=run]"); return { off: b.disabled, why: b.getAttribute("aria-description") ?? "" }; });
const img18 = await snap(pg, "blocked");
await pg.click("#mac-dlg [data-a=close]");
check("MA-18", r18.off && /Close the drawing first/.test(r18.why), "With a drawing open, Run is off and says to close the drawing first", r18, img18);

// MA-16: back to the part, then an empty ANSI B sheet
await pg.click(".drw-top [data-a=back]").catch(() => closeDrawing());
await pg.waitForFunction(() => !document.querySelector("#app").classList.contains("drawing"), null, { timeout: 30000 }).catch(() => {});
const before = Object.keys(files).length;
await openMacros();
await type(`mc.drawing({ size: "ANSI B", views: "none", title: "Empty" });`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(2);
await outEnds(/Drawing made|could not be made/);
const o16 = await out();
const s16 = await sheet();
await pg.click("#mac-dlg [data-a=close]");
const img16 = await snap(pg, "ansi-empty");
check("MA-16", s16?.open && s16.size === "ANSI B" && s16.format === "ansi" && s16.projection === "third" && s16.views === 0 && Object.keys(files).length === before && /Close this window to see it/.test(o16),
  "An empty ANSI B sheet: ANSI title block, third angle, no views and no files", { s16, o16 }, img16);

// MA-17
await pg.click(".drw-top [data-a=back]").catch(() => closeDrawing());
await pg.waitForFunction(() => !document.querySelector("#app").classList.contains("drawing"), null, { timeout: 30000 }).catch(() => {});
const drawingsBefore = await pg.evaluate(() => window.__sv.drw.doc()?.id ?? null);
await openMacros();
await type(`log("start");\nmc.drawing({ size: "B5" });`);
await pg.click("#mac-dlg [data-a=run]");
await runDone(3);
const o17 = await out();
const sel = await pg.evaluate(() => { const ta = document.querySelector("#mac-code"); return ta.value.slice(ta.selectionStart, ta.selectionEnd); });
const after = await pg.evaluate(() => ({ id: window.__sv.drw.doc()?.id ?? null, open: document.querySelector("#app").classList.contains("drawing") }));
const img17 = await snap(pg, "bad-size");
check("MA-17", /size "B5"/.test(o17) && /Line 2/.test(o17) && after.id === drawingsBefore && !after.open,
  "A bad sheet size fails on its line and makes no drawing", { o17, sel, after }, img17);

await finish(browser, pg);
