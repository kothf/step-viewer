// Documents opened from an assembly get tabs of their own (FR-ASM-007, FR-DOC-003), by hand: Open part, Open
// sub-assembly, a part inside a sub-assembly, Edit in context and a new part in place, with STEP files and parts open
// beside them. Edits must be in the assembly when it is shown, and the assembly's own changes in the part's tab.
// ONLY=T1,T2… runs the set-up and those checks. The folder picker is the browser's private file system.
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { open, snap, idle, check, finish, makeBlock, openFiles } from "./lib.mjs";
const FOLDER = "asmtabs-ht", TMP = process.env.HT_TMP || "/tmp/asmtabs-ht";
rmSync(TMP, { recursive: true, force: true }); mkdirSync(TMP, { recursive: true });
const CUBE = "node_modules/occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stp";
const { browser, pg } = await open("asmtabs", `&asmfolder=${FOLDER}`);
await pg.evaluate(async f => { await (await navigator.storage.getDirectory()).removeEntry(f, { recursive: true }).catch(() => {}); }, FOLDER);

const tabs = () => pg.evaluate(() => [...document.querySelectorAll("#doc-tabs .dt:not(.dt-extra)")].map(d => ({ name: d.querySelector(".dt-l").textContent, on: d.classList.contains("on"), dirty: !!d.querySelector(".dt-dirty"), title: d.querySelector(".dt-b").title })));
const names = async () => (await tabs()).map(x => x.name);
const onTab = async () => (await tabs()).find(x => x.on)?.name;
const tab = async name => { await pg.locator("#doc-tabs [data-dt]").filter({ hasText: name }).first().click(); await pg.waitForTimeout(900); await idle(pg); };
const closeTab = async name => { await pg.locator("#doc-tabs .dt").filter({ hasText: name }).first().locator("[data-dtx]").click(); await pg.waitForTimeout(700); };
const asmReady = async () => { await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm") && !window.__sv.asm.building, null, { timeout: 60000 }); await pg.waitForTimeout(500); await idle(pg); };
const partReady = async () => { await pg.waitForFunction(() => window.__sv.modeller.active && window.__sv.modeller.returnTo, null, { timeout: 60000 }); await idle(pg); };
const row = name => pg.locator("#asm-tree .ft-row").filter({ hasText: name }).first();
const menu = async (name, item) => {
  await row(name).click({ button: "right" });
  await pg.waitForTimeout(250);
  const all = await pg.locator("#asm-menu button").allTextContents();
  if (process.env.STEPS) await snap(pg, `menu-${name}`);
  if (item) await pg.locator("#asm-menu button").filter({ hasText: new RegExp(`${item}$`) }).first().click(); else await pg.keyboard.press("Escape");
  return all;
};
const setDepth = async v => {
  await pg.click("#t-features").catch(() => {});
  await pg.locator('#mc-tree .ft-row:not([data-id^="body:"])').filter({ hasText: "Extrude1" }).first().dblclick();
  const dp = await pg.waitForSelector('#mc-pm input[data-num="depth"]', { timeout: 15000 });
  await dp.fill(String(v)); await dp.press("Enter"); await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
};
const depth = () => pg.evaluate(() => window.__sv.modeller.store?.doc.features.find(f => f.type === "extrude")?.depth?.v);
/** Heights of the shown components by name, as drawn. */
const heights = () => pg.evaluate(() => Object.fromEntries(window.__sv.viewer.parts.map((p, i) => [`${i}:${p.data.name}`, Math.round((p.data.bboxMax[2] - p.data.bboxMin[2]) * 100) / 100])));
const bar = id => pg.evaluate(i => document.getElementById(i)?.textContent ?? "", id);
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(x => x.textContent).join(" | "));
const clear = () => pg.evaluate(() => document.querySelectorAll(".toast").forEach(x => x.remove()));
const asmUndo = () => pg.evaluate(() => window.__sv.asm.undoStack.length);
const fetchOut = async name => {
  const data = await pg.evaluate(async ({ f, n }) => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle(f); return [...new Uint8Array(await (await (await d.getFileHandle(n)).getFile()).arrayBuffer())]; }, { f: FOLDER, n: name });
  writeFileSync(`${TMP}/${name}`, Buffer.from(data));
  return `${TMP}/${name}`;
};
const saveAs = async name => {
  if (process.env.STEPS) await snap(pg, "before-save");
  await pg.keyboard.press("Control+Shift+s");
  await pg.waitForTimeout(500);
  await pg.waitForSelector("#name-dlg[open]", { timeout: 10000 }); { await pg.fill("#name-dlg-in", name); await pg.keyboard.press("Enter"); }
  await pg.waitForTimeout(1800); await idle(pg);
};
const insert = async (path, dx, dy) => {
  const wait = pg.waitForEvent("filechooser", { timeout: 15000 });
  await pg.click('#asm-tools [data-ac="insert"]');
  await pg.waitForTimeout(400);
  const file = pg.locator("#asm-menu button, .mc-menu button").filter({ hasText: /^Browse/ }).first();
  if (await file.isVisible().catch(() => false)) await file.click();
  await (await wait).setFiles(path);
  await pg.waitForTimeout(1500);
  const v = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await pg.mouse.click(v[0] + dx, v[1] + dy);
  await pg.waitForTimeout(1200); await idle(pg); await asmReady();
};

// ---- set-up, all by hand: Part1 and Part2 in the assembly Frame.mcadasm, which goes into Machine.mcadasm with a STEP cube.
await makeBlock(pg, 100, 60, 20);
await makeBlock(pg, 40, 40, 10);
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="asm-part"]'); await asmReady();
await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
await pg.locator("#asm-menu button").filter({ hasText: "Part1" }).first().click(); await pg.waitForTimeout(800);
{ const v = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pg.mouse.click(v[0] + 200, v[1] - 120); }
await pg.waitForTimeout(1200); await asmReady();
await saveAs("Frame.mcadasm");
const frame = await fetchOut("Frame.mcadasm");
for (const n of ["Part1", "Part2", "Frame"]) await closeTab(n);
check("T0", (await names()).length === 0, "the set-up documents close without a question (all saved)", await tabs());
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]'); await asmReady();
await insert(frame, 0, 0);
await insert(CUBE, 220, 100);
await saveAs("Machine.mcadasm");
const t0 = await tabs(), h0 = await heights();
check("T1", t0.length === 1 && Object.keys(h0).length === 3, "Machine holds the sub-assembly Frame (two parts) and a STEP cube", { t0, h0, rows: await pg.locator("#asm-tree .ft-row").allTextContents() }, await snap(pg, "machine"));

// ---- T2: Open part on the STEP cube: a tab of its own, the assembly's tab stays.
const items = await menu("Cube", "Open part");
await partReady();
check("T2", (await names()).join() === "Machine.mcadasm,Cube 10x10.mcadprt" && (await onTab()) === "Cube 10x10.mcadprt" && /Machine/.test(await bar("mc-ret")),
  "Open part on the STEP cube opens it in a new tab; the assembly's tab stays; the bar names the assembly", { items, tabs: await tabs(), bar: await bar("mc-ret") }, await snap(pg, "open-part"));

// ---- T2b: a click on a component brings up its toolbar, Open first, as in other CAD apps; a part inside a sub-assembly
// offers the sub-assembly under the small arrow; Esc and a click elsewhere take it away.
await tab("Machine"); await asmReady();
await row("Part2").click(); await pg.waitForTimeout(300);
const bar2 = await pg.locator("#asm-cbar button").evaluateAll(x => x.map(e => e.title)), img2b = await snap(pg, "toolbar");
await pg.click("#asm-cbar .ctx-caret"); await pg.waitForTimeout(200);
const pick2 = await pg.locator("#asm-menu button").allTextContents();
await pg.keyboard.press("Escape");
await row("Cube").click(); await pg.waitForTimeout(200);
const cube2 = await pg.locator("#asm-cbar button").evaluateAll(x => x.map(e => e.title));
await pg.keyboard.press("Escape");
check("T2b", /^Open part: Part2/.test(bar2[0]) && pick2.some(x => /^Open sub-assembly: Frame/.test(x)) && cube2[1] === "Edit in context" && !(await pg.locator("#asm-cbar").count()),
  "a click on a component shows its icons, Open first; ▾ lists the part and its sub-assembly; Esc hides them", { bar2, pick2, cube2 }, img2b);

// ---- T3: a part inside the sub-assembly, edited, then back by clicking the assembly's tab.
await tab("Machine"); await asmReady();
const u0 = await asmUndo();
await menu("Part2", "Open part"); await partReady();
await setDepth(35);
const dirty3 = (await tabs()).find(x => x.on);
const img3 = await snap(pg, "sub-part-edited");
await tab("Machine"); await asmReady();
const h3 = await heights(), u3 = await asmUndo();
check("T3", (await names()).length === 3 && dirty3.dirty && /unsaved changes/.test(dirty3.title) && Object.values(h3).includes(35) && u3 === u0 + 1,
  "Part2 inside Frame opened from Machine and made 35 mm high: a click on Machine's tab shows it 35 mm high, one undo step", { h3, u0, u3, dirty3 }, img3);
await snap(pg, "machine-35");

// ---- T4: Undo in the assembly: the part's tab goes back too.
await clear();
await pg.click("#asm-quick [data-ac=undo]").catch(async () => { await pg.mouse.click(720, 700); await pg.keyboard.press("Control+z"); });
await asmReady();
const h4 = await heights();
await tab("Part2"); await partReady();
check("T4", Object.values(h4).includes(10) && !Object.values(h4).includes(35) && (await depth()) === 10, "Undo in Machine: 10 mm again, and Part2's own tab shows 10 mm with a word about it", { h4, depth: await depth(), toast: await toasts() }, await snap(pg, "undo-in-part"));

// ---- T5: Open sub-assembly in its own tab; its part, already open, is one document: edit there, look at both assemblies.
await setDepth(25);
await tab("Machine"); await asmReady();
const subItems = await menu("Frame", "Open sub-assembly"); await asmReady();
await pg.waitForFunction(() => document.getElementById("asm-ret"), null, { timeout: 20000 });
const h5 = await heights(), rows5 = await pg.locator("#asm-tree .ft-row").allTextContents();
const img5 = await snap(pg, "open-sub");
check("T5", (await onTab()) === "Frame.mcadasm" && /Machine/.test(await bar("asm-ret")) && Object.values(h5).includes(25) && Object.keys(h5).length === 2,
  "Open sub-assembly shows Frame in its own tab with Part2 as just edited (25 mm)", { tabs: await tabs(), h5, bar: await bar("asm-ret"), rows5, subItems }, img5);

// ---- T6: from the sub-assembly's tab: open Part1, change it, go straight to the top assembly.
await menu("Part1", "Open part"); await partReady();
await setDepth(50);
const tabs6 = await names();
await tab("Machine"); await asmReady();
const h6 = await heights();
check("T6", tabs6.length === 5 && Object.values(h6).includes(50) && Object.values(h6).includes(25), "Part1 opened from Frame and made 50 mm high: Machine shows it at once, through Frame", { tabs6, h6 }, await snap(pg, "through-sub"));

// ---- T7: a STEP file and a part file opened beside them, then every tab in turn: each keeps its own document.
await openFiles(pg, [CUBE]);
await openFiles(pg, [await fetchOut("Part2.mcadprt")]);
const seen = {};
for (const n of await names()) { await tab(n); await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 30000 }); await pg.waitForTimeout(600); await idle(pg); seen[n] = [await onTab(), Object.values(await heights()).join("/"), !!(await bar("mc-ret")) || !!(await bar("asm-ret"))]; }
check("T7", Object.entries(seen).every(([n, v]) => v[0] === n) && seen["Cube 10x10.stp"], "STEP files, parts, a sub-assembly and an assembly open together: every tab shows its own document", { seen, tabs: await tabs() }, await snap(pg, "all-open"));

// ---- T7b: a STEP file, a part file and nothing else picked together: a tab each.
{
  const b7 = await names();
  writeFileSync(`${TMP}/Second.stp`, (await import("node:fs")).readFileSync(CUBE));
  await openFiles(pg, [`${TMP}/Second.stp`, await fetchOut("Part1.mcadprt")]);
  await pg.waitForTimeout(2500); await idle(pg);
  const a7 = await names();
  check("T7b", a7.length === b7.length + 1 && a7.includes("Second.stp") && (await onTab()) === "Part1.mcadprt", "a STEP file and a part picked together: the STEP file gets a tab, the open part's tab comes up", { b7, a7, on: await onTab() });
  await closeTab("Second.stp");
}

// ---- T8: the same part opened again goes to its tab.
await tab("Machine"); await asmReady();
const n8 = (await names()).length;
await menu("Part1", "Open part"); await partReady();
check("T8", (await names()).length === n8 && (await onTab()) === "Part1.mcadprt" && (await depth()) === 50, "Open part on a part that is open already shows its tab, no second one", { tabs: await tabs() });

// ---- T9: a part closed with edits: no question, the assembly keeps them and comes up.
await setDepth(60); await clear();
await closeTab("Part1"); 
const asked9 = await pg.evaluate(() => [...document.querySelectorAll("dialog[open]")].map(d => d.textContent).join());
await asmReady();
const h9 = await heights(), toast9 = await toasts();
check("T9", !asked9 && /Frame|Machine/.test(await onTab()) && Object.values(h9).includes(60), "Closing Part1 with unsaved edits asks nothing: the assembly shows them and says it keeps them", { asked9, on: await onTab(), h9, toast9 }, await snap(pg, "closed-part"));

// ---- T10: Edit in context, the cube moved in the assembly meanwhile: the part's tab shows it where it is now.
await tab("Machine"); await asmReady();
await menu("Cube", "Edit in context"); await partReady();
const ctx = () => pg.evaluate(() => { const v = window.__sv.modeller.ctxView; let n = 0, s = 0; v.traverse(o => { if (o.isMesh) { n++; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i++) s += p.getX(i); } }); return [n, Math.round(s)]; });
const c10 = await ctx(), n10 = (await names()).length, img10 = await snap(pg, "in-context");
await tab("Machine"); await asmReady();
await menu("Frame", "(Fix|Float)"); await asmReady();
const canMove = (await menu("Frame")).some(x => /Move component/.test(x));
if (canMove) { await menu("Frame", "Move component"); await pg.fill('#asm-pm input[data-pose="x"]', "300"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(800); await asmReady(); await pg.keyboard.press("Escape"); }
await tab("Cube 10x10.mcadprt"); await partReady();
const c10b = await ctx();
check("T10", c10[0] === 2 && c10b[0] === 2 && c10[1] !== c10b[1], "Edit in context uses the same tab with the assembly around it, and shows Frame where it was moved to since", { c10, c10b, n10, canMove }, img10);

// ---- T11: a new part in place with nothing in it: its tab goes, nothing is added; with something, it is added and stays open.
await tab("Machine"); await asmReady();
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.name));
const k11 = await comps(); await clear();
await pg.click('#asm-tools [data-ac="newpart"]'); await pg.fill("#asm-pm [data-pn]", "Lid"); await pg.click('#asm-pm [data-a="origin"]'); await partReady();
const t11 = await names();
await pg.click('#mc-ret [data-a="ret"]'); await asmReady();
check("T11", t11.includes("Lid.mcadprt") && !(await names()).includes("Lid.mcadprt") && (await comps()).length === k11.length, "New part, nothing drawn, Return to assembly: the empty part's tab closes, nothing is added", { t11, after: await names(), toast: await toasts() });

// ---- T11b: Part file ▸ Make virtual: a mark in the tree, no question, stays inside after Save; Undo and Keep in its own file bring it back.
{
  const link = () => pg.evaluate(() => { const a = window.__sv.asm.doc, e = a.parts[a.components.find(c => /Cube/.test(c.name)).part]; return [!!e.link, !!e.virtual]; });
  const before = await link(), main = await menu("Cube", "Part file ▸");
  const items = await pg.locator("#asm-menu button").allTextContents(), img = await snap(pg, "part-file-menu");
  await pg.locator("#asm-menu button").filter({ hasText: "Make virtual" }).click(); await asmReady();
  const on = await link(), mark = await row("Cube").textContent(), asked = await pg.locator("dialog[open]").count(), imgV = await snap(pg, "virtual");
  await pg.keyboard.press("Control+s"); await pg.waitForTimeout(3000); await asmReady();
  const saved = await link();
  await pg.click("#asm-quick [data-ac=undo]"); await asmReady();
  const undone = await link();
  check("T11b", before[0] && !main.some(x => /Embed|virtual|Link to file|Update links/.test(x)) && items.length === 2 && on.join() === "false,true" && /virtual/.test(mark) && !asked && saved.join() === "false,true" && undone[0] && !undone[1],
    "Part file ▸ Make virtual: marked in the tree, nothing asked, still inside after Save, Undo brings the link back", { before, items, on, mark, saved, undone }, imgV);
}

// ---- T12: Save all writes everything; then no tab is marked.
await pg.click("#file-btn"); await pg.click('#file-menu [data-f="save-all"]');
await pg.waitForTimeout(6000); await idle(pg);
const t12 = await tabs();
check("T12", t12.every(x => !x.dirty), "Save all: every document is saved, no tab keeps the unsaved mark", { t12, toast: await toasts() }, await snap(pg, "saved-all"));

// ---- T13: the assembly closed without saving while an edited part is open: it asks, and the part keeps the edit on its own.
await tab("Machine"); await asmReady();
await menu("Part2", "Open part"); await partReady();
await setDepth(44);
await tab("Machine"); await asmReady();
await closeTab("Machine");
const ask13 = await pg.evaluate(() => document.querySelector("dialog[open]")?.textContent ?? "");
await pg.locator("dialog[open] button").filter({ hasText: /^Close$/ }).first().click(); await pg.waitForTimeout(1200); await idle(pg);
await tab("Part2.mcadprt"); await idle(pg);
const t13 = (await tabs()).find(x => x.on);
check("T13", /unsaved/.test(ask13) && (await depth()) === 44 && t13.dirty, "Machine closed without saving: Part2 stays open with 44 mm, marked unsaved", { ask13, t13, bar: await bar("mc-ret") }, await snap(pg, "asm-closed"));

// ---- T14: narrow windows: the shown tab is in sight, the page does not scroll sideways; arrows and Delete work.
const sight = () => pg.evaluate(() => { const b = document.querySelector("#doc-tabs .dt.on").getBoundingClientRect(), r = document.querySelector("#doc-tabs").getBoundingClientRect(); return { in: b.left >= r.left - 1 && Math.min(b.right, b.left + 60) <= r.right + 1, page: document.documentElement.scrollWidth <= innerWidth }; });
const w14 = {};
for (const w of [1024, 375]) { await pg.setViewportSize({ width: w, height: 800 }); await pg.waitForTimeout(300); const all = await names(); for (const n of [all[0], all.at(-1)]) { await tab(n); w14[`${w} ${n}`] = await sight(); } await snap(pg, `w${w}`); }
check("T14", Object.values(w14).every(x => x.in && x.page), "at 1024 and 375 px the tab shown is in sight and the page does not scroll sideways", w14);
await finish(browser, pg);
