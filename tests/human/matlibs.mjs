// Material libraries and the settings file (1.879.0), by hand: Settings ▸ Materials, a library of one's own
// with a material in it, the material new parts get, Export settings… into a clean browser profile and
// Import settings… there, an old My materials file, the Russian UI, axe on both dialogs.
import { open, snap, check, finish, idle, launch, BASE, OUT } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
import { readFileSync } from "node:fs";
const { browser, pg } = await open("matlibs");
const settings = async page => { await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg[open]"); if (page) await pg.click(`#pt-${page}`); await pg.waitForTimeout(400); };

// ML-1: Settings ▸ Materials shows no material for new parts and where libraries are kept.
await settings("materials");
const page1 = await pg.$eval("#pp-materials", e => e.innerText);
const img1 = await snap(pg, "settings-materials");
check("ML-1", /Material of new parts/.test(page1) && /None/i.test(await pg.$eval('[data-v="newmat"]', e => e.textContent)) && /browser/i.test(page1), "Settings ▸ Materials: new parts get no material yet; libraries kept in this browser", { page1: page1.slice(0, 300) }, img1);
const axeSet = await axeOf(pg, "#prefs-dlg");

// ML-2: Open material libraries… → New library… "Shop stock" → New material… in it → it stays after a reload.
await pg.click('[data-a="matlibs"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.click('#mat-dlg [data-a="newlib"]');
await pg.fill('#mat-dlg [data-f="libname"]', "Shop stock");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
const emptyText = await pg.$eval("#mat-dlg .mat-list", e => e.textContent);
await pg.click('#mat-dlg [data-a="new"]');
await pg.fill('#mat-dlg [data-f="name"]', "Stock S355");
await pg.fill('#mat-dlg [data-f="density"]', "7.85");
await pg.fill('#mat-dlg [data-f="E"]', "210");
const libSel = await pg.$eval('#mat-dlg [data-f="lib"]', e => e.selectedOptions[0].textContent);
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const rows2 = await pg.$$eval("#mat-dlg .mat-list li[data-i] b", els => els.map(e => e.textContent));
const bar2 = await pg.$eval("#mat-dlg .mat-libbar", e => e.innerText);
const img2 = await snap(pg, "library");
const axeMat = await axeOf(pg, "#mat-dlg");
await pg.click('#mat-dlg [data-a="cancel"]');
await pg.waitForTimeout(300);
const listed = await pg.$eval('[data-v="libs"]', e => e.innerText);
await pg.click('#prefs-dlg [data-a="cancel"]');
await pg.reload();
await pg.waitForFunction(() => window.__sv);
const kept = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:matLibs") ?? "[]"));
check("ML-2", /No materials in this library yet/.test(emptyText) && libSel === "Shop stock" && rows2.includes("Stock S355") && /1 material/.test(bar2) && /Shop stock/.test(listed)
  && kept[0]?.name === "Shop stock" && kept[0]?.materials?.[0]?.name === "Stock S355", "a new library is empty, takes a new material, is listed in Settings and stays after a reload", { emptyText, libSel, rows2, bar2, listed, kept: kept.map(l => l.name) }, img2);

// ML-3: Material of new parts = the library's material; a new part gets it; None goes back.
await settings("materials");
await pg.click('[data-a="matpick"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "Stock S355");
await pg.waitForTimeout(250);
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
const shown3 = await pg.$eval('[data-v="newmat"]', e => e.textContent);
await pg.click('#prefs-dlg [data-a="ok"]');
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
const mat3 = await pg.evaluate(() => window.__sv.modeller.doc.material);
const img3 = await snap(pg, "new-part");
check("ML-3", /Stock S355/.test(shown3) && mat3?.name === "Stock S355" && mat3?.density === 7.85 && mat3?.E === 210, "Material of new parts chosen from the library; a new part starts with it", { shown3, mat3 }, img3);

// ML-4: Export settings… → a clean browser profile → Import settings… brings library, material and theme.
await settings("general");
await pg.selectOption('#prefs-dlg [data-h="theme"]', "dark").catch(() => {});
await pg.click('#prefs-dlg [data-a="ok"]');
await settings("general");
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click('#prefs-dlg [data-a="setexport"]')]);
const file = "/tmp/ml/settings.json";
await dl.saveAs(file);
await pg.click('#prefs-dlg [data-a="cancel"]');
const saved = JSON.parse(readFileSync(file, "utf8"));
const b2 = await launch();
const p2 = await (await b2.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p2.errors = []; p2.on("pageerror", e => p2.errors.push(e.message));
await p2.goto(`${BASE}/index.html?debug`);
await p2.waitForFunction(() => window.__sv);
await p2.keyboard.press("Control+,");
await p2.waitForSelector("#prefs-dlg[open]");
await p2.click("#pt-general");
const [fc] = await Promise.all([p2.waitForEvent("filechooser"), p2.click('#prefs-dlg [data-a="setimport"]')]);
await fc.setFiles(file);
await p2.waitForTimeout(800);
const after = await p2.evaluate(() => ({ libs: JSON.parse(localStorage.getItem("mc:matLibs") ?? "[]"), newMat: localStorage.getItem("mc:newMaterial"), theme: localStorage.getItem("sv:theme"), dlg: !!document.querySelector("#prefs-dlg[open]"), toast: document.querySelector(".toast")?.textContent ?? "" }));
await p2.screenshot({ path: `${OUT}/matlibs-imported.png` });
const lib4 = after.libs.find(l => l.name === "Shop stock");
check("ML-4", saved.format === "mobiuscad-settings" && saved.libraries.length >= 1 && lib4?.materials?.[0]?.density === 7.85 && /S355/.test(after.newMat ?? "") && after.theme === saved.settings["sv:theme"] && !after.dlg,
  "Export settings… then Import settings… in a clean profile: same library and values, same material for new parts, same theme", { keys: Object.keys(saved.settings).length, after: { ...after, libs: after.libs.map(l => l.name) } }, `${OUT}/matlibs-imported.png`);

// ML-5: an old My materials file (version 1, no library) goes into My materials, not a new library.
await p2.keyboard.press("Control+,");
await p2.waitForSelector("#prefs-dlg[open]");
await p2.click("#pt-materials");
await p2.click('[data-a="matlibs"]');
await p2.waitForSelector("#mat-dlg[open]");
const old = JSON.stringify({ format: "mobiuscad-materials", version: 1, materials: [{ name: "Old alloy", density: 2.8, E: 71 }] });
await p2.setInputFiles('#mat-dlg input[data-a="file"]', { name: "mine.json", mimeType: "application/json", buffer: Buffer.from(old) });
await p2.waitForTimeout(500);
const mine = await p2.evaluate(() => JSON.parse(localStorage.getItem("mc:materials") ?? "[]").map(m => m.name));
const libs5 = await p2.evaluate(() => JSON.parse(localStorage.getItem("mc:matLibs") ?? "[]").map(l => l.name));
check("ML-5", mine.includes("Old alloy") && libs5.length === 1, "an older My materials file goes into My materials", { mine, libs5 });

// ML-8: a wrong file gives an error under the Settings file row; Undo import puts everything back.
await p2.click('#mat-dlg [data-a="cancel"]');
await p2.click("#pt-general");
const [fc2] = await Promise.all([p2.waitForEvent("filechooser"), p2.click('#prefs-dlg [data-a="setimport"]')]);
await fc2.setFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") });
await p2.waitForTimeout(400);
const err8 = await p2.$eval('[data-v="seterr"]', e => ({ shown: !e.hidden, role: e.getAttribute("role"), text: e.textContent, color: getComputedStyle(e).color }));
await p2.screenshot({ path: `${OUT}/matlibs-badfile.png` });
await p2.focus('#prefs-dlg [data-a="setundo"]');
await p2.keyboard.press("Enter");
await p2.waitForTimeout(600);
const undone = await p2.evaluate(() => ({ libs: JSON.parse(localStorage.getItem("mc:matLibs") ?? "[]").length, mine: JSON.parse(localStorage.getItem("mc:materials") ?? "[]").length, newMat: localStorage.getItem("mc:newMaterial"), theme: document.documentElement.dataset.theme ?? "light", toast: [...document.querySelectorAll(".toast")].map(t => t.textContent).join() }));
await p2.keyboard.press("Control+,");
await p2.waitForSelector("#prefs-dlg[open]");
await p2.click("#pt-general");
const undoGone = await p2.$eval('#prefs-dlg [data-a="setundo"]', e => e.hidden);
check("ML-8", err8.shown && err8.role === "alert" && /not a MöbiusCAD settings file/.test(err8.text) && undone.libs === 0 && undone.mine === 0 && !undone.newMat && undone.theme !== "dark" && /back as they were/.test(undone.toast) && undoGone,
  "a wrong file: error under the row, announced; Undo import (keyboard) puts libraries, material of new parts and theme back, then goes away", { err8, undone, undoGone }, `${OUT}/matlibs-badfile.png`);
if (p2.errors.length) check("matlibs-p2-errors", false, "no errors in the second profile", p2.errors.slice(0, 5));
await b2.close();

// ML-6: Russian: Settings ▸ Materials and the library dialog show no English of their own.
await pg.evaluate(() => { localStorage.setItem("sv:lang", "ru"); });
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await settings("materials");
const ru1 = await pg.$eval("#pp-materials", e => e.innerText);
await pg.click('[data-a="matlibs"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.click('#mat-dlg [data-a="newlib"]');
const ru2 = await pg.$eval("#mat-dlg", e => { const c = e.cloneNode(true); c.querySelectorAll('.mat-list, [translate="no"]').forEach(x => x.remove()); document.body.append(c); const s = c.innerText; c.remove(); return s; });
const img6 = await snap(pg, "russian");
const english = (ru1 + "\n" + ru2).split("\n").filter(l => /[A-Za-z]{4,}/.test(l) && !/Shop stock|Stock S355|MöbiusCAD|S355/.test(l));
check("ML-6", english.length === 0, "Russian UI: Settings ▸ Materials and the library dialog fully translated", { english: english.slice(0, 8) }, img6);

check("ML-7", !axeSet.length && !axeMat.length, "axe: nothing serious or critical in Settings and the library dialog", { axeSet, axeMat });
await finish(browser, pg);
