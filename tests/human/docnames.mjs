// One name per document, by hand: the tree's first row, the tab, the window title and the names of exported files
// are the file's name, whatever the document was called when it was made (Andrey 2026-12-28: "not same names").
// DN-1 open a renamed file, DN-2 Save as, DN-3 Undo after it, DN-4 save into a folder, DN-5 a part's first save,
// DN-6 its Name field, DN-7 what is exported, DN-8 the drawing of it, DN-9 Russian.
import { mkdirSync, copyFileSync, rmSync } from "node:fs";
import { open, snap, idle, check, finish, makeBlock, openFiles } from "./lib.mjs";
const TMP = process.env.HT_TMP || "/tmp/docnames-ht";
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
copyFileSync("tests/fixtures/ai/planes.mcadasm", `${TMP}/FAN_Assy.mcadasm`);
const names = pg => pg.evaluate(() => {
  const a = document.querySelector("#app").classList.contains("asm"), n = s => document.querySelector(s)?.textContent.trim() ?? "";
  return { tree: n(a ? "#asm-tree .ft-root .ft-name" : "#mc-tree .ft-root .ft-name"), tab: n("#doc-tabs .dt.on .dt-l"), title: document.title, dirty: !!document.querySelector("#doc-tabs .dt.on .dt-dirty") };
});
const same = (x, n) => x.tree === n && x.tab.startsWith(`${n}.`) && x.title.startsWith(`${n} `);
const wait = async pg => { await pg.waitForFunction(() => !window.__sv.asm.building, null, { timeout: 60000 }); await idle(pg); };
const saveAs = async (pg, name) => {
  await pg.keyboard.press("Control+Shift+S");
  await pg.waitForSelector("#name-dlg[open]", { timeout: 10000 });
  await pg.fill("#name-dlg-in", name);
  await pg.keyboard.press("Enter");
  await pg.waitForTimeout(1500); await idle(pg);
};

const { browser, pg } = await open("docnames");
await pg.evaluate(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; delete window.showDirectoryPicker; });
await openFiles(pg, [`${TMP}/FAN_Assy.mcadasm`]); await wait(pg);
const d1 = await names(pg);
check("DN-1", same(d1, "FAN_Assy") && !d1.dirty, "a file renamed outside the app: tree, tab and window title say FAN_Assy, nothing to save", d1, await snap(pg, "opened"));

const row = pg.locator("#asm-tree .ft-comp").first();
await row.click({ button: "right" }); await pg.locator("#asm-menu .mc-ctxrow button, #asm-menu button").filter({ hasText: /Hide|Suppress/ }).first().click(); await wait(pg);
await saveAs(pg, "Cooler");
const d2 = await names(pg);
check("DN-2", same(d2, "Cooler") && !d2.dirty, "Save as Cooler: all three say Cooler", d2, await snap(pg, "saved-as"));
await pg.keyboard.press("Control+z"); await wait(pg);
const d3 = await names(pg);
check("DN-3", same(d3, "Cooler"), "Undo past the save keeps the file's name", d3, await snap(pg, "undone"));

await pg.click("#new-part"); await pg.waitForFunction(() => window.__sv.modeller.active); await idle(pg);
await makeBlock(pg, 40, 30, 10);
await saveAs(pg, "Hub");
const d5 = await names(pg);
check("DN-5", same(d5, "Hub") && !d5.dirty, "a new part saved as Hub", d5, await snap(pg, "part"));
await pg.click("#mc-tree .ft-root", { button: "right" });
await pg.locator("#mc-menu button").filter({ hasText: "Properties" }).first().click(); await pg.waitForTimeout(400);
const f = await pg.evaluate(() => { const i = document.querySelector('#mc-pm [data-v="partname"]'); return i && { v: i.value, ro: i.readOnly, help: document.getElementById(i.getAttribute("aria-describedby"))?.textContent }; });
check("DN-6", f?.v === "Hub" && f.ro && /file name/.test(f.help ?? ""), "Part properties: the name comes from the file and says how to change it", f, await snap(pg, "properties"));
await pg.keyboard.press("Escape"); await idle(pg);
await pg.click("#file-btn"); await pg.locator("#file-menu button").filter({ hasText: /^Export…|Export/ }).first().click();
await pg.waitForSelector("#export-dlg[open]");
await pg.locator('#export-dlg input[name=xf][value=stl]').check({ force: true });
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), pg.click("#export-dlg [data-a=ok]")]);
check("DN-7", dl.suggestedFilename() === "Hub.stl", "exported right after the save: Hub.stl", dl.suggestedFilename());

await pg.locator("#doc-tabs [data-dt]").filter({ hasText: "Cooler" }).first().click(); await pg.waitForTimeout(900); await wait(pg);
await pg.evaluate(() => document.querySelector("#file-btn").click());
await pg.locator("#file-menu button").filter({ hasText: /New drawing/ }).first().click();
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("drawing"), null, { timeout: 60000 }); await pg.waitForTimeout(2500);
const dr = await pg.evaluate(() => ({ tab: document.querySelector("#doc-tabs .dt.on .dt-l")?.textContent, title: window.__sv.drw?.fields?.()?.title }));
check("DN-8", /^Cooler/.test(dr.tab ?? "") && dr.title === "Cooler", "its drawing is called Cooler, on the tab and in the title block", dr, await snap(pg, "drawing"));

// in a browser that saves into a folder (Chrome, Edge, the desktop app)
const two = await open("docnames-folder", "&asmfolder=docnames-ht"), p2 = two.pg;
await p2.setInputFiles("#file-input", `${TMP}/FAN_Assy.mcadasm`);
await p2.waitForFunction(() => window.__sv.asm.active, null, { timeout: 60000 }); await wait(p2);
await saveAs(p2, "Tower"); await p2.waitForTimeout(1500);
const d4 = await names(p2), kept = await p2.evaluate(() => window.__sv.asm.doc.name);
check("DN-4", same(d4, "Tower") && !d4.dirty && kept === "Tower", "saved into a folder as Tower: the file holds the name too", { d4, kept }, await snap(p2, "folder"));
await two.browser.close();
await finish(browser, pg);
