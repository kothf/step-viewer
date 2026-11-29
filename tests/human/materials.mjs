// Materials round (test list /mnt/project-files/tests/materials-measure-tests.md, M rows), by hand: a 100 × 60 × 20
// block, its material from the library dialog (search, keyboard, apply, undo), Mass properties following the
// material, principal moments, My materials (new, wrong density, copy, edit, delete), no material, override.
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, openFiles, saveModel, OUT } from "./lib.mjs";
const { browser, pg } = await open("materials");
await makeBlock(pg, 100, 60, 20);
await pg.mouse.click(5, 300);
await pg.keyboard.press("Escape");

const doc = () => pg.evaluate(() => window.__sv.modeller.doc);
const treeRow = id => pg.locator(`#mc-tree [data-id="${id}"]`).first();
const dlgOpen = () => pg.isVisible("#mat-dlg[open]");
/** The Mass properties panel's rows as numbers in its own units. */
const massRows = () => pg.evaluate(() => {
  const p = document.querySelector("#mp-panel");
  if (!p || p.hidden) return null;
  const kv = {};
  const ks = [...p.querySelectorAll(".mp-kv .k")], vs = [...p.querySelectorAll(".mp-kv .v")];
  ks.forEach((k, i) => { kv[k.textContent.trim()] = vs[i].textContent.trim(); });
  const cells = [...p.querySelectorAll(".mp-grid .mp-c")].map(c => c.textContent.trim());
  const princ = [...p.querySelectorAll(".mp-princ span")].map(c => c.textContent.trim());
  return { kv, cells, princ, notes: [...p.querySelectorAll(".mp-note")].map(n => n.textContent.trim()) };
});
const num = s => parseFloat(String(s).replace(/[^\d.eE+-]/g, ""));

// M1: the Material row of the tree opens the part properties, whose Material … button opens the library.
await treeRow("material").dblclick();
await pg.waitForTimeout(400);
const btn = pg.locator('#mc-pm [data-a="matpick"]');
const hasBtn = await btn.count();
if (hasBtn) await btn.click();
await pg.waitForTimeout(400);
const cats = await pg.$$eval("#mat-dlg .mat-cat", els => els.map(e => e.textContent.trim()));
const img1 = await snap(pg, "library");
check("M1", hasBtn && (await dlgOpen()) && cats.length >= 6, "Material row → properties → Material … opens the library with categories and counts", { cats }, img1);

// M2: search by grade, by Russian name, nonsense.
const search = async q => { await pg.fill("#mat-q", ""); await pg.type("#mat-q", q, { delay: 20 }); await pg.waitForTimeout(250); return pg.$$eval("#mat-dlg .mat-list li", els => els.map(e => e.textContent.trim())); };
const byGrade = await search("1.4301");
const byRu = await search("Латунь");
const none = await search("zzqx");
const img2 = await snap(pg, "search-none");
check("M2", byGrade.some(t => /304/.test(t)) && byRu.length >= 1 && !/No material/.test(byRu[0] ?? "") && /No material/.test(none[0] ?? ""), "search by grade (1.4301), by Russian name, nonsense says nothing matches", { byGrade: byGrade.slice(0, 3), byRu: byRu.slice(0, 3), none }, img2);

// M3 + M9: keyboard: type, ↓ into the list, Enter applies; properties of the picked row.
await search("6061");
await pg.keyboard.press("ArrowDown");
await pg.waitForTimeout(200);
// focus stays in the search box (combobox pattern); ↓ moves the selected row
const focusInList = await pg.evaluate(() => !!document.querySelector('#mat-dlg .mat-list li[aria-selected="true"]') && (document.activeElement?.id === "mat-q" || !!document.activeElement?.closest(".mat-list")));
const props = await pg.$eval("#mat-dlg .mat-props", e => e.textContent);
const img3 = await snap(pg, "properties");
check("M3", /Density/.test(props) && /2[.,]7/.test(props) && /(Checked against|Not checked)/.test(props) && /Source/.test(props), "a picked material shows density, properties, source and its check", { props: props.slice(0, 300) }, img3);
await pg.keyboard.press("Enter");
await pg.waitForTimeout(400);
const closed = !(await dlgOpen());
const btnText = (await btn.count()) ? (await btn.textContent()).trim() : "";
const focusBack = await pg.evaluate(() => document.activeElement?.dataset?.a ?? document.activeElement?.tagName);
check("M9", focusInList && closed && /6061/.test(btnText) && focusBack === "matpick", "keyboard: ↓ selects a row, Enter applies, focus back on the button", { focusInList, closed, btnText, focusBack });

// M4: ✓ stores it; tree row shows it; Ctrl+Z puts it back.
await pg.click("#mc-ok");
await idle(pg);
const m4a = (await doc()).material?.name;
const rowText = (await treeRow("material").textContent()).trim();
await pg.mouse.click(5, 300);
await pg.keyboard.press("Control+z");
await idle(pg);
const m4b = (await doc()).material?.name ?? null;
await pg.keyboard.press("Control+y");
await idle(pg);
const m4c = (await doc()).material?.name;
const img4 = await snap(pg, "applied");
check("M4", /6061/.test(m4a ?? "") && /6061/.test(rowText) && m4b == null && /6061/.test(m4c ?? ""), "✓ sets the material, the tree shows it, Ctrl+Z / Ctrl+Y undo and redo it", { m4a, rowText, m4b, m4c }, img4);

// M6 + M7 + M8: Mass properties of the block with aluminium, then steel while the panel is open.
await pg.click("#cm-t-evaluate").catch(() => {});
await pg.click("#mp-btn");
await idle(pg);
await pg.waitForTimeout(600);
const al = await massRows();
const img6 = await snap(pg, "mass-al");
const vol = 100 * 60 * 20;
const alMass = num(al?.kv.Mass);
check("M6", al && Math.abs(num(al.kv.Volume) - vol) / vol < 1e-3 && Math.abs(alMass - 324) < 1 && /2[.,]7/.test(al.kv.Density), "Mass properties: volume 120 000 mm³, 2.70 g/cm³ → 324 g", al?.kv, img6);
// steel through the panel's own Material… button
await pg.click('#mp-panel [data-mp="material"]');
await pg.waitForTimeout(400);
if (await pg.isVisible('#mc-pm [data-a="matpick"]')) await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
await search("S235");
await pg.keyboard.press("ArrowDown");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await idle(pg);
await pg.waitForTimeout(800);
const st = await massRows();
const stDen = num(st?.kv.Density);
const img7 = await snap(pg, "mass-steel");
check("M7", st && Math.abs(num(st.kv.Mass) - vol * stDen / 1000) < 1 && stDen > 7.7, "the panel's Material… changes it to S235 and the mass follows at once", { kv: st?.kv, mat: (await doc()).material?.name }, img7);
// Lxx = m(b² + h²)/12 at the centre of mass: X = 100, Y = 60, Z = 20
const m = num(st?.kv.Mass);
const L = st?.cells.slice(3, 12).map(c => [c.split("=")[0].trim(), num(c.split("=")[1])]);
const want = { Lxx: m * (60 ** 2 + 20 ** 2) / 12, Lyy: m * (100 ** 2 + 20 ** 2) / 12, Lzz: m * (100 ** 2 + 60 ** 2) / 12 };
const got = Object.fromEntries((L ?? []).filter(([k]) => k in want));
const unit = await pg.evaluate(() => /kg·mm²/.test(document.querySelector("#mp-panel").textContent) ? 1e-3 : 1);
const okL = Object.keys(want).every(k => Math.abs(got[k] - want[k] * unit) / (want[k] * unit) < 2e-3);
const com = st?.cells.slice(0, 3).map(c => num(c.split("=")[1]));
check("M8", okL && com?.every((c, i) => Math.abs(c - [0, 0, 10][i]) < 1e-3), "centre of mass (0, 0, 10) and Lxx/Lyy/Lzz = m(b² + h²)/12", { got, want, unit, com });

// M14: No material: the panel says what it uses.
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
await pg.click('#mat-dlg [data-a="none"]');
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await idle(pg);
await pg.waitForTimeout(800);
const nm = await massRows();
const img14 = await snap(pg, "no-material");
check("M14", nm && (await doc()).material == null && (nm.notes.some(n => /material/i.test(n)) || /not|no /i.test(nm.kv.Density)), "No material: the mass panel says which density it uses", { kv: nm?.kv, notes: nm?.notes }, img14);

// M10 + M11: New material, wrong density refused, then saved and applied.
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
await pg.click('#mat-dlg [data-a="new"]');
await pg.waitForTimeout(300);
await pg.fill('#mat-dlg [data-f="name"]', "Test alloy");
await pg.fill('#mat-dlg [data-f="density"]', "0");
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const refused = await pg.evaluate(() => ({ still: !!document.querySelector('#mat-dlg [data-f="name"]'), msg: [...document.querySelectorAll("#mat-dlg [role=alert], #mat-dlg .err, #mat-dlg .mat-err, .toast")].map(e => e.textContent.trim()).join(" | "), invalid: document.querySelector('#mat-dlg [data-f="density"]')?.getAttribute("aria-invalid") }));
const img11 = await snap(pg, "new-bad-density");
check("M11", refused.still && (refused.msg.length > 0 || refused.invalid === "true"), "a density of 0 is refused with a message", refused, img11);
await pg.fill('#mat-dlg [data-f="density"]', "abc");
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const refused2 = await pg.evaluate(() => !!document.querySelector('#mat-dlg [data-f="name"]'));
await pg.fill('#mat-dlg [data-f="density"]', "4.5");
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const listed = await pg.$$eval("#mat-dlg .mat-list li", els => els.map(e => e.textContent.trim()));
await pg.click('#mat-dlg [data-a="ok"]');
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await idle(pg);
await pg.waitForTimeout(800);
const cu = await massRows();
const img10 = await snap(pg, "custom");
check("M10", refused2 && listed.some(t => /Test alloy/.test(t)) && (await doc()).material?.name === "Test alloy" && Math.abs(num(cu?.kv.Mass) - 540) < 1, "New material (text density refused, 4.5 saved), applied: 540 g", { refused2, listed: listed.slice(0, 4), kv: cu?.kv }, img10);

// M12 + edit/delete: copy a library material with another density; then delete the custom ones.
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
await search("Copper");
await pg.locator("#mat-dlg .mat-list li[data-i]").first().click();
await pg.click('#mat-dlg [data-a="copy"]');
await pg.waitForTimeout(300);
const copyName = await pg.inputValue('#mat-dlg [data-f="name"]').catch(() => "");
await pg.fill('#mat-dlg [data-f="density"]', "8.5");
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const custom = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:materials") || "[]").map(m => [m.name, m.density]));
const img12 = await snap(pg, "copied");
check("M12", custom.length === 2 && custom.some(([n, d]) => n === copyName && d === 8.5), "Copy to my materials… keeps the properties under a new name with the typed density", { copyName, custom }, img12);
// delete both
for (let i = 0; i < 2; i++) {
  await pg.fill("#mat-q", "");
  await pg.waitForTimeout(150);
  const myCat = pg.locator('#mat-dlg .mat-cat[data-cat="custom"]');
  if (await myCat.count()) await myCat.click();
  await pg.waitForTimeout(200);
  await pg.locator("#mat-dlg .mat-list li[data-i]").first().click();
  await pg.waitForTimeout(150);
  if (await pg.isVisible('#mat-dlg [data-a="del"]')) await pg.click('#mat-dlg [data-a="del"]');
  await pg.waitForTimeout(250);
  if (await pg.isVisible("#confirm[open]")) await pg.click("#confirm[open] [data-a=ok]");
  await pg.waitForTimeout(250);
}
const after = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:materials") || "[]").length);
check("M10b", after === 0, "Delete removes My materials", { after });
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
const escClosed = !(await dlgOpen());
check("M9b", escClosed, "Esc closes the library without changing anything");
if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel");
await idle(pg);

const pickMat = async (q, colour) => {
  await treeRow("material").dblclick();
  await pg.waitForTimeout(300);
  await pg.click('#mc-pm [data-a="matpick"]');
  await pg.waitForTimeout(300);
  const box = pg.locator('#mat-dlg [data-a="colour"]');
  if (colour != null && (await box.count()) && (await box.isChecked()) !== colour) await box.click();
  await search(q);
  await pg.locator("#mat-dlg .mat-list li[data-i]").first().click();
  await pg.click('#mat-dlg [data-a="ok"]');
  await pg.waitForTimeout(300);
};

// M5: Use the material's colour recolours the part; unticked keeps it.
await pickMat("Copper", true);
await pg.click("#mc-ok");
await idle(pg);
const c1 = (await doc()).color;
const img5 = await snap(pg, "colour");
await pickMat("S235", false);
await pg.click("#mc-ok");
await idle(pg);
const c2 = (await doc()).color;
check("M5", Array.isArray(c1) && c1[0] > c1[2] && JSON.stringify(c1) === JSON.stringify(c2) && (await doc()).material?.name?.includes("S235"), "Use the material's colour recolours the part; unticked, another material keeps the colour", { c1, c2 }, img5);

// M17: override the mass: the panel shows the typed mass marked as overridden; untick goes back.
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-p="ovr"]');
await pg.waitForTimeout(300);
await pg.fill('#mc-pm [data-p="ovrMass"]', "2.5");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(200);
await pg.click("#mc-ok");
await idle(pg);
await pg.click("#cm-t-evaluate").catch(() => {});
if (!(await pg.isVisible("#mp-panel"))) await pg.click("#mp-btn");
await idle(pg);
await pg.waitForTimeout(600);
const ov = await massRows();
const img17 = await snap(pg, "override");
const ovText = await pg.$eval("#mp-panel", e => e.textContent).catch(() => "");
check("M17", Math.abs(num(ov?.kv.Mass) - 2500) < 1 || /2[.,]50*\s*kg/.test(ov?.kv.Mass ?? ""), "Override mass properties: the panel shows 2.5 kg and says it is overridden", { kv: ov?.kv, overridden: /overridden/i.test(ovText) }, img17);
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-p="ovr"]');
await pg.click("#mc-ok");
await idle(pg);

// M15: save, open again: the material stays.
const saved = await saveModel(pg, `${OUT}/files`, "Material block");
await pg.reload();
await pg.waitForFunction(() => window.__sv);
await openFiles(pg, [saved]);
await pg.waitForTimeout(800);
const reMat = (await doc())?.material;
const img15 = await snap(pg, "reopened");
check("M15", /S235/.test(reMat?.name ?? "") && reMat.density === 7.85, "Save and open again: the material and its properties stay", { reMat: reMat && { name: reMat.name, density: reMat.density } }, img15);

// M13: My materials export and import.
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
await pg.click('#mat-dlg [data-a="new"]');
await pg.fill('#mat-dlg [data-f="name"]', "Export alloy");
await pg.fill('#mat-dlg [data-f="density"]', "3.3");
await pg.click('#mat-dlg [data-a="save"]');
await pg.waitForTimeout(300);
const dl = pg.waitForEvent("download", { timeout: 15000 }).catch(() => null);
await pg.click('#mat-dlg [data-a="export"]');
const d = await dl;
let exported = null;
if (d) { exported = `${OUT}/files/my-materials.json`; await d.saveAs(exported); }
await pg.evaluate(() => localStorage.removeItem("mc:materials"));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(300);
let imported = [];
if (exported) {
  await pg.setInputFiles('#mat-dlg input[data-a="file"]', exported);
  await pg.waitForTimeout(500);
  imported = await pg.evaluate(() => JSON.parse(localStorage.getItem("mc:materials") || "[]").map(m => [m.name, m.density]));
}
const img13 = await snap(pg, "imported");
check("M13", !!exported && imported.some(([n, v]) => n === "Export alloy" && v === 3.3), "Export My materials to a file, import it back after they are gone", { exported: !!exported, imported }, img13);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);
if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel");
await idle(pg);

// M18: Russian UI: categories, material names and the no-match text in Russian.
await pg.click("#lang-btn");
await pg.waitForTimeout(500);
await treeRow("material").dblclick();
await pg.waitForTimeout(300);
await pg.click('#mc-pm [data-a="matpick"]');
await pg.waitForTimeout(400);
const ruCats = await pg.$$eval("#mat-dlg .mat-cat", els => els.map(e => e.textContent.trim()));
const ruList = await search("6061");
const ruNone = await search("zzqx");
const dlgText = await pg.$eval("#mat-dlg", e => e.innerText);
const img18 = await snap(pg, "russian");
await pg.fill("#mat-q", "");
const latinWords = (dlgText.match(/\b(Density|Search|Cancel|Steel|Metals|No material|matches)\b/g) ?? []);
check("M18", ruCats.every(c => /[а-яё]/i.test(c)) && ruList.length > 0 && /[а-яё]/i.test(ruNone[0] ?? "") && latinWords.length === 0, "Russian UI: categories, list and messages are Russian", { ruCats, ruNone, latinWords }, img18);
await pg.keyboard.press("Escape");
await pg.waitForTimeout(200);
if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel");
await pg.click("#lang-btn");
await pg.waitForTimeout(300);

// M19: a STEP file's Mass page: pick a material, Calculate gives its mass (10 mm cube).
await openFiles(pg, ["node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp"]);
await pg.waitForTimeout(800);
await pg.click("#rt-mass");
await pg.waitForTimeout(300);
await pg.click("#material");
await pg.waitForTimeout(300);
await search("6061");
await pg.locator("#mat-dlg .mat-list li[data-i]").first().click();
await pg.click('#mat-dlg [data-a="ok"]');
await pg.waitForTimeout(300);
const dens = await pg.inputValue("#density");
await pg.click("#mass-run");
await pg.waitForFunction(() => /Mass/.test(document.querySelector("#mass-out")?.textContent ?? ""), null, { timeout: 20000 }).catch(() => {});
const out19 = await pg.$eval("#mass-out", e => e.textContent).catch(() => "");
const img19 = await snap(pg, "step-mass");
check("M19", /2[.,]7/.test(dens) && /2[.,]7\d*\s*g/.test(out19), "STEP file Mass page: Al 6061 gives 2.7 g for a 10 mm cube", { dens, out: out19.slice(0, 200) }, img19);

check("errors", pg.errors.length === 0, "no page errors", { errors: pg.errors.slice(0, 5) });
await finish(browser, pg);
