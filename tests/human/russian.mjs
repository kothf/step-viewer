// Russian UI sweep: opens screens, menus, dialogs and every command panel in Russian and lists
// English words left on screen (same rule as the smoke test's i18n checks). Every action is a click
// or key press; window.__sv is only read. ONLY = comma list of start,settings,part,flyouts,asm,drawing,sim,thermal.
import { open, makeBlock, finish, check, idle, snap, OUT } from "./lib.mjs";
import { writeFileSync } from "node:fs";

const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const on = k => !ONLY || ONLY.includes(k);
const found = new Map(); // text → first screen it was seen on

const scan = (pg, where) => pg.evaluate(() => {
  const OK = /^(MöbiusCAD|STEP|DXF|IGES|BREP|SLDPRT|SLDASM|CAD|X_T|sldprt|sldasm|Gerber|Excellon|PCB|PNG|SVG|CSV|JSON|PDF|STL|OBJ|MF|3MF|DWG|HTML|WebM|GIF|VTU|opencascade|glTF|GLB|HLR|AO|EN|RU|mm|cm|in|ft|mil|fps|PTH|NPTH|ANSI\d*|ISO|DIN|EN|GOST|XY|YZ|XZ|ZX|UNC|UNF|UPN|UPE|IPE|IPN|HEA|HEB|HEM|Delete|Ctrl|Alt|Esc|Shift|Enter|Tab|Del|Backspace|Space|macOS|OpenCASCADE|occt|import|js|WebAssembly|RS|X2|AP\d+|rep|B|size|vol|zip|F\d+|SMD|PMI|GD|T|GND|Delrin|ABS|PLA|PETG|PEEK|POM|PA\d*|Ti|Al|V|W|K|N|Nm|MPa|GPa|Hz|kg|g|s|D\d+|J\d+|M\d+|R|Rz|Ra|IT\d*|SST|BOM|UCS|RGB|ID|CalculiX|mcadprt|mcadasm|mcaddrw|mcadres|mcadblk|mcadvault|X|Y|Z|x|y|z|u|v|n|t|d|h|k|r|p|q|e|w|L|H|A|C|E|G|P|S|M|U|I|O|Q|F|ν|cp|Rth|Rjc|TCC|OK|XYZ|English|McMaster|Carr|ASME)$/;
  const skip = e => !e || e.closest('[translate="no"], script, style, [hidden], #tree, #mc-tree .ft-name, .ft-name') || getComputedStyle(e).display === "none" || getComputedStyle(e).visibility === "hidden";
  const bad = new Set();
  const test = (s) => { if (s.split(/[^A-Za-zö0-9]+/).map(w => w.replace(/^\d+/, "")).some(w => /[A-Za-z]{2,}/.test(w) && !OK.test(w))) bad.add(s.trim().replace(/\s+/g, " ").slice(0, 90)); };
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.data.trim() && !skip(n.parentElement)) test(n.data);
  for (const e of document.querySelectorAll("[title], [aria-label], [placeholder]")) {
    if (skip(e)) continue;
    for (const a of ["title", "aria-label", "placeholder"]) { const v = e.getAttribute(a); if (v && !/\.(gbr|drl|zip|stp|step|mcad\w+)\b/i.test(v)) test(v); }
  }
  for (const e of document.querySelectorAll("input[type=button], input[type=submit], option")) if (!skip(e.closest("select") ?? e)) test(e.tagName === "OPTION" ? e.textContent || "" : e.value || "");
  return [...bad];
}).then(list => { for (const s of list) if (!found.has(s)) found.set(s, where); return list.length; });

const esc = async pg => { for (let i = 0; i < 3; i++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(80); } };
const cancelPanel = async pg => {
  for (const sel of ["#mc-pm .pm-cancel", "#asm-pm .pm-cancel", "#sim-pm .pm-cancel"]) {
    const b = await pg.$(sel); if (b && await b.isVisible()) { await b.click().catch(() => {}); await pg.waitForTimeout(200); }
  }
  await esc(pg);
};
const ru = async pg => { if (await pg.evaluate(() => document.documentElement.lang) !== "ru") { await pg.click("#lang-btn"); await pg.waitForTimeout(300); } };
const en = async pg => { if (await pg.evaluate(() => document.documentElement.lang) !== "en") { await pg.click("#lang-btn"); await pg.waitForTimeout(300); } };

/** Every command button on a command bar tab (and every flyout item), opened, scanned, cancelled. */
async function sweepTab(pg, tab, skipIds = []) {
  await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(250);
  await scan(pg, `bar ${tab}`);
  const ids = await pg.$$eval("#cm-body [data-c]:not([disabled])", e => e.filter(x => x.offsetParent).map(x => x.dataset.c));
  for (const id of ids) {
    if (skipIds.includes(id)) continue;
    await pg.click(`#cm-t-${tab}`).catch(() => {});
    const b = pg.locator(`#cm-body [data-c="${id}"]:not([disabled])`).first();
    if (!(await b.isVisible().catch(() => false))) continue;
    await b.click({ timeout: 3000 }).catch(() => {});
    await pg.waitForTimeout(700);
    await scan(pg, `${tab} ▸ ${id}`);
    await cancelPanel(pg);
    await idle(pg).catch(() => {});
  }
  const flys = await pg.$$eval("#cm-body [data-fly]", e => e.filter(x => x.offsetParent).map(x => x.dataset.fly));
  for (const f of flys) {
    await pg.click(`#cm-t-${tab}`).catch(() => {});
    await pg.click(`#cm-body [data-fly="${f}"]`).catch(() => {});
    await pg.waitForTimeout(250);
    await scan(pg, `${tab} ▸ ${f} ▾`);
    const items = await pg.$$eval("#mc-menu button:not([disabled])", e => e.map(x => x.dataset.c ?? x.dataset.s ?? x.textContent.trim()));
    await esc(pg);
    for (let i = 0; i < items.length; i++) {
      if (skipIds.includes(items[i])) continue;
      await pg.click(`#cm-t-${tab}`).catch(() => {});
      await pg.click(`#cm-body [data-fly="${f}"]`).catch(() => {});
      await pg.waitForTimeout(200);
      const it = pg.locator("#mc-menu button:not([disabled])").nth(i);
      if (!(await it.isVisible().catch(() => false))) { await esc(pg); continue; }
      await it.click({ timeout: 3000 }).catch(() => {});
      await pg.waitForTimeout(700);
      await scan(pg, `${tab} ▸ ${f} ▸ ${items[i]}`);
      await cancelPanel(pg);
      await idle(pg).catch(() => {});
    }
  }
}

const { browser, pg } = await open("russian");
// downloads and file pickers are left alone
pg.on("filechooser", fc => fc.setFiles([]).catch(() => {}));
pg.on("dialog", d => d.dismiss().catch(() => {}));

if (on("start")) {
  await ru(pg);
  await scan(pg, "start screen");
  await pg.click("#file-btn"); await pg.waitForTimeout(200); await scan(pg, "File menu"); await esc(pg);
  const help = await pg.$("#help-btn");
  if (help) { await help.click(); await pg.waitForTimeout(300); await scan(pg, "Help");
    for (const tb of await pg.$$eval("#help-dlg [role=tab]", e => e.map(x => x.id))) { await pg.click("#" + tb); await pg.waitForTimeout(150); await scan(pg, `Help ▸ ${tb}`); }
    await esc(pg); }
  await en(pg);
}
if (on("settings")) {
  await ru(pg);
  await pg.click("#settings-btn"); await pg.waitForTimeout(300);
  for (const tb of await pg.$$eval("#prefs-dlg [role=tab]", e => e.map(x => x.id))) { await pg.click("#" + tb); await pg.waitForTimeout(150); await scan(pg, `Settings ▸ ${tb}`); }
  await esc(pg); await en(pg);
}
if (on("part") || on("flyouts") || on("sim")) {
  await makeBlock(pg);
  await ru(pg);
  await scan(pg, "part");
  await snap(pg, "part-ru");
  if (on("part") || on("flyouts")) {
    for (const tab of ["features", "surfaces", "sheetmetal", "weldments", "evaluate"]) await sweepTab(pg, tab, ["import", "smdxf", "smdwg"]);
    // sketch: open one and sweep the sketch tab
    await pg.click("#cm-t-sketch"); await pg.click('#cm-body [data-c="sketch"]'); await pg.waitForTimeout(400);
    const top = pg.locator("#mc-pm button", { hasText: /XY/ }).first();
    if (await top.isVisible().catch(() => false)) { await top.click(); await pg.waitForTimeout(1200); }
    await scan(pg, "sketch");
    if (await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"))) await sweepTab(pg, "sketch", ["exit", "skpic", "skdxf", "skinsblk"]);
    await cancelPanel(pg);
  }
  if (on("sim")) {
    await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
    await scan(pg, "simulation bar");
    for (const s of ["new", "fixed", "force", "pressure", "gravity"]) {
      const b = pg.locator(`#cm-body [data-s="${s}"]:not([disabled])`).first();
      if (await b.isVisible().catch(() => false)) { await b.click(); await pg.waitForTimeout(600); await scan(pg, `sim ▸ ${s}`); await cancelPanel(pg); }
    }
    const th = pg.locator('#cm-body [data-s="mode-thermal"]').first();
    if (await th.isVisible().catch(() => false)) { await th.click(); await pg.waitForTimeout(500); await scan(pg, "thermal bar");
      for (const s of ["newthermal", "heat", "conv", "rad", "temp", "transient"]) {
        const b = pg.locator(`#cm-body [data-s="${s}"]:not([disabled])`).first();
        if (await b.isVisible().catch(() => false)) { await b.click(); await pg.waitForTimeout(600); await scan(pg, `thermal ▸ ${s}`); await cancelPanel(pg); }
      } }
  }
}
if (on("asm")) {
  await ru(pg);
  await pg.click("#new-more"); await pg.waitForTimeout(150);
  await pg.click("#new-asm"); await pg.waitForTimeout(1500);
  await scan(pg, "assembly");
  for (const tab of await pg.$$eval("#cm [id^=cm-t-]", e => e.map(x => x.id.slice(5)))) {
    await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(250); await scan(pg, `asm bar ${tab}`);
    for (const id of await pg.$$eval("#asm-tools [data-ac]:not([disabled])", e => e.filter(x => x.offsetParent).map(x => x.dataset.ac))) {
      if (id === "insert") continue;
      await pg.click(`#asm-tools [data-ac="${id}"]`).catch(() => {}); await pg.waitForTimeout(600);
      await scan(pg, `asm ▸ ${id}`); await cancelPanel(pg);
    }
  }
}
if (on("drawing")) {
  await ru(pg);
  await pg.click("#file-btn"); await pg.waitForTimeout(150);
  const nd = pg.locator('#file-menu [data-f="new-drawing"]');
  if (await nd.isVisible().catch(() => false)) {
    await nd.click(); await pg.waitForTimeout(3000);
    await scan(pg, "drawing");
    for (const tb of await pg.$$eval("[data-ctab]", e => e.map(x => x.dataset.ctab))) { await pg.click(`[data-ctab="${tb}"]`); await pg.waitForTimeout(200); await scan(pg, `drawing ▸ ${tb}`); }
  } else await esc(pg);
}

const rows = [...found].map(([s, w]) => `| ${w.replace(/\|/g, "/")} | ${s.replace(/\|/g, "/")} |`);
writeFileSync(`${OUT}/russian-left.md`, `# English left in the Russian UI\n\n${found.size} texts.\n\n| First seen | Text |\n|---|---|\n${rows.join("\n")}\n`);
check("RU-1", found.size === 0, "no English left in the Russian UI", { n: found.size, first: [...found.keys()].slice(0, 10) });
await finish(browser, pg);
