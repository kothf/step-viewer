// The Files panel and Open folder by clicks and keys (list: /mnt/project-files/tests/files-panel-tests.md).
// The folder picker is answered with a folder of the browser's private file system holding real fixture files.
// HT_LANG=ru runs it in Russian, ONLY=<letters> picks sections: A folder and opening, B documents, C panels, D states, E looks.
import { BASE, OUT, check, launch, results } from "./lib.mjs";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
mkdirSync(OUT, { recursive: true });
const here = p => fileURLToPath(new URL(p, import.meta.url));
const RU = process.env.HT_LANG === "ru", only = process.env.ONLY ?? "ABCDE";
const axeSrc = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const occt = here("../../node_modules/occt-import-js/test/testfiles/");
const b64 = p => readFileSync(p).toString("base64");
const pcb = here("../fixtures/pcb/");
const FILES = {
  "part10.mcadprt": b64(here("../fixtures/patterns/tapped-disc.mcadprt")),
  "part2.mcadprt": b64(here("../fixtures/patterns/tapped-disc.mcadprt")),
  "cube.stp": b64(`${occt}simple-basic-cube/cube.stp`),
  "blocks.mcadasm": b64(here("../fixtures/ai/two-blocks.mcadasm")),
  "readme.txt": btoa("hello"), "photo.jpg": btoa("x"), ".secret": btoa("x"),
  "models/deep/Nested bracket.step": b64(`${occt}simple-basic-cube/cube.stp`),
  "models/broken.step": btoa("not a step file"),
  "only-other/notes.docx": btoa("x"),
  "empty/": "",
};
const boards = process.env.PCB ? [] : readdirSync(pcb).filter(f => /\.(gbr|g[tb][lso]|gko|gm1|drl|xln|txt)$/i.test(f));
for (const f of boards) FILES[`board/${f}`] = b64(pcb + f);

async function openPage(browser, { width = 1440, height = 900, theme = "light", query = "", picker = true, desktop = false, many = 0 } = {}) {
  const pg = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 })).newPage();
  pg.errors = []; pg.name = "filespanel";
  pg.on("pageerror", e => pg.errors.push(e.message));
  await pg.addInitScript(o => {
    if (!sessionStorage.getItem("t")) { sessionStorage.setItem("t", "1"); localStorage.setItem("sv:tips", "off"); localStorage.setItem("sv:lang", o.lang); localStorage.setItem("sv:theme", o.theme); }
    if (o.picker) window.showDirectoryPicker = async () => { window.__picks = (window.__picks ?? 0) + 1; return (await navigator.storage.getDirectory()).getDirectoryHandle(window.__pick ?? "Project"); };
    else delete window.showDirectoryPicker;
  }, { lang: RU ? "ru" : "en", theme, picker });
  await pg.goto(`${BASE}/index.html?debug`);
  await pg.evaluate(async ({ files, many }) => {
    const root = await (await navigator.storage.getDirectory()).getDirectoryHandle("Project", { create: true });
    await (await navigator.storage.getDirectory()).getDirectoryHandle("Other folder", { create: true });
    for (const [p, data] of Object.entries(files)) {
      const parts = p.split("/"), name = parts.pop();
      let d = root;
      for (const x of parts) d = await d.getDirectoryHandle(x, { create: true });
      if (!name) continue;
      const w = await (await d.getFileHandle(name, { create: true })).createWritable();
      await w.write(Uint8Array.from(atob(data), c => c.charCodeAt(0))); await w.close();
    }
    if (many) { const d = await root.getDirectoryHandle("many", { create: true }); for (let i = 0; i < many; i++) await d.getFileHandle(`bolt ${i}.step`, { create: true }); }
  }, { files: FILES, many });
  await pg.goto(`${BASE}/index.html?debug${query}`);
  await pg.waitForFunction(() => window.__sv?.files?.());
  await pg.waitForTimeout(500);
  return pg;
}
let n = 0;
const shot = async (pg, l) => { const f = `${OUT}/filespanel-${only}${String(++n).padStart(2, "0")}-${l}${RU ? "-ru" : ""}.png`; await pg.screenshot({ path: f }); return f; };
const now = pg => pg.evaluate(() => window.__sv.files());
const row = (pg, p) => pg.locator(`.fl-row[data-path="${p}"]`);
const tabs = pg => pg.evaluate(() => window.__sv.docs().tabs.map(x => x.label.replace(/\s*•$/, "")));
const active = pg => pg.evaluate(() => window.__sv.docs().active?.label.replace(/\s*•$/, "") ?? null);
const settled = async pg => { await pg.waitForFunction(() => !document.querySelector(".fl-row .spin") && document.querySelector("#loading").hidden, null, { timeout: 60000 }); await pg.waitForTimeout(700); };
const box = (pg, s) => pg.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom } : null; }, s);
const focus = pg => pg.evaluate(() => { const e = document.activeElement; return e === document.body ? "body" : e.dataset.path ?? (e.id || e.className); });
const drag = async (pg, from, dx, steps = 8) => { await pg.mouse.move(...from); await pg.mouse.down(); await pg.mouse.move(from[0] + dx, from[1], { steps }); await pg.waitForTimeout(60); await pg.mouse.up(); await pg.waitForTimeout(350); };
const grip = async (pg, s) => { const b = await box(pg, s); return [b.x + b.w / 2, b.y + b.h / 2]; };
const axe = async (pg, scope) => { if (!await pg.evaluate(() => !!window.axe)) await pg.addScriptTag({ path: axeSrc }); return pg.evaluate(async s => (await window.axe.run(document.querySelector(s), { runOnly: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"] })).violations.map(v => `${v.id}: ${v.nodes.slice(0, 2).map(x => x.target).join(" ")}`), scope); };
const english = pg => pg.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector("#files"), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const e = w.currentNode.parentElement, s = w.currentNode.textContent.trim(); if (!e.closest("[translate=no]") && /[A-Za-z]{3}/.test(s.replace(/MöbiusCAD/g, ""))) out.push(s); } for (const e of document.querySelectorAll("#files [title], #files [aria-label], #files [placeholder]")) for (const a of ["title", "aria-label", "placeholder"]) { const s = (e.getAttribute(a) ?? "").split("\n").pop().replace(/MöbiusCAD|Ctrl|Shift|Project/g, ""); if (/[A-Za-z]{3}/.test(s) && !/\.(mcad|st|jpg|txt|g|docx|drl)|bracket|models|board|deep|empty|other|many/i.test(s)) out.push(s); } return out; });
const errs = [];
const open = async (pg) => { await pg.click("#empty-folder"); await pg.waitForFunction(() => window.__sv.files().state === "ready"); await pg.waitForTimeout(250); };

const browser = await launch();
if (only.includes("A")) {
  const pg = await openPage(browser);
  check("FP-1", !await box(pg, "#files") && !!await box(pg, "#empty-folder"), "New profile: no panel, the start page offers Open folder", null, await shot(pg, "start"));
  await open(pg);
  let s = await now(pg);
  const foot = await pg.textContent(".fl-foot");
  check("FP-2", s.rows.join() === "board,empty,models,only-other,blocks.mcadasm,cube.stp,part2.mcadprt,part10.mcadprt" && /2/.test(foot), "Tree: folders first, 2 before 10, two other files counted", { rows: s.rows, foot }, await shot(pg, "tree"));
  await row(pg, "cube.stp").locator(".fl-n").click(); await pg.waitForTimeout(500);
  const one = (await tabs(pg)).length;
  await row(pg, "cube.stp").locator(".fl-n").dblclick(); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 1, null, { timeout: 60000 }); await settled(pg);
  await pg.click(".fl-row[data-path='part2.mcadprt'] .fl-n"); await pg.keyboard.press("Enter"); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 2, null, { timeout: 60000 }); await settled(pg);
  await row(pg, "blocks.mcadasm").hover(); await row(pg, "blocks.mcadasm").locator(".fl-open").click(); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 3, null, { timeout: 60000 }); await settled(pg);
  await pg.click(".fl-row[data-path='models'] .fl-n"); await pg.waitForTimeout(300); await pg.click(".fl-row[data-path='models/deep'] .fl-n"); await pg.waitForTimeout(300);
  await row(pg, "models/deep/Nested bracket.step").click({ button: "right" }); const menu = await shot(pg, "menu");
  await pg.locator("#files-menu button").first().click(); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 4, null, { timeout: 60000 }); await settled(pg);
  check("FP-3", one === 0 && (await tabs(pg)).join() === "cube.stp,part2.mcadprt,blocks.mcadasm,Nested bracket.step", "One click selects; double-click, Enter, Open and the menu open", await tabs(pg), menu);
  s = await now(pg);
  const marks = await pg.$$eval(".fl-row.is-open", r => r.map(x => x.dataset.path));
  await row(pg, "cube.stp").locator(".fl-n").dblclick(); await settled(pg);
  const a1 = await active(pg);
  await row(pg, "part2.mcadprt").locator(".fl-n").dblclick(); await settled(pg);
  check("FP-4", marks.length === 4 && a1 === "cube.stp" && await active(pg) === "part2.mcadprt" && (await tabs(pg)).length === 4 && await pg.$eval(".fl-row.on", r => r.dataset.path) === "part2.mcadprt", "Open files are marked; opening one again shows its tab", { marks, a1, tabs: await tabs(pg) }, await shot(pg, "marked"));
  // Ctrl+S into the folder
  const size = () => pg.evaluate(async () => { const f = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle("Project")).getFileHandle("part2.mcadprt")).getFile(); return [f.size, f.lastModified]; });
  const before = await size();
  await pg.click("#mc-tree .ft-row[data-id='h1']"); await pg.keyboard.press("F2"); await pg.waitForTimeout(200); await pg.keyboard.type("Tapped hole"); await pg.keyboard.press("Enter"); await pg.waitForTimeout(800);
  const dirty = await pg.evaluate(() => window.__sv.docs().active.label);
  await pg.keyboard.press("Control+s"); await pg.waitForTimeout(2500);
  const after = await size(), dlg = await pg.evaluate(() => [...document.querySelectorAll("dialog[open]")].map(d => d.id));
  check("FP-5", dirty.includes("•") && after[1] > before[1] && !dlg.length && await pg.evaluate(() => window.__picks) === 1, "Ctrl+S writes back into the folder with no question", { dirty, before, after, dlg });
  // a filter reaches folders nobody unfolded
  await pg.click(".fl-row[data-path='models'] .fl-n"); await pg.waitForTimeout(300);
  await pg.click(".fl-q"); await pg.keyboard.type("brack"); await pg.waitForFunction(() => window.__sv.files().filter === "brack" && !window.__sv.files().searching); await pg.waitForTimeout(100);
  s = await now(pg);
  const found = await pg.textContent(".fl-foot"), fshot = await shot(pg, "filter");
  await pg.keyboard.press("Escape"); await pg.keyboard.type("zzz"); await pg.waitForTimeout(500);
  const none = await pg.textContent(".fl-msg p"), nshot = await shot(pg, "nothing");
  await pg.click("[data-fl=clear]"); await pg.waitForTimeout(200);
  check("FP-9", s.rows.join() === "models,models/deep,models/deep/Nested bracket.step" && /1/.test(found) && none.includes("zzz") && (await now(pg)).rows.length >= 8 && (await focus(pg)).includes("fl-q"), "Filter finds a file two folders down; nothing found says so and clears", { rows: s.rows, found, none, nshot }, fshot);
  // keyboard
  await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("Home"); const k = [await focus(pg)];
  await pg.keyboard.press("ArrowRight"); await pg.waitForTimeout(250); await pg.keyboard.press("ArrowRight"); k.push(await focus(pg));
  await pg.keyboard.press("ArrowLeft"); k.push(await focus(pg)); await pg.keyboard.press("ArrowLeft"); await pg.waitForTimeout(150); k.push((await now(pg)).rows.length);
  await pg.keyboard.press("End"); k.push(await focus(pg)); await pg.keyboard.press("c"); k.push(await focus(pg));
  await pg.keyboard.press("Shift+F10"); await pg.waitForTimeout(150); k.push(await pg.isVisible("#files-menu")); await pg.keyboard.press("Escape"); k.push(await focus(pg));
  check("FP-10", k[0] === "board" && k[1].startsWith("board/") && k[2] === "board" && k[3] === 8 && k[4] === "part10.mcadprt" && k[5] === "cube.stp" && k[6] === true && k[7] === "cube.stp", "Arrows, Home, End, a letter, the menu key and Esc", k);
  // files changed outside
  const put = (dir, name) => pg.evaluate(async ([d, nm]) => { let h = await (await navigator.storage.getDirectory()).getDirectoryHandle("Project"); if (d) h = await h.getDirectoryHandle(d); await h.getFileHandle(nm, { create: true }); }, [dir, name]);
  await put("", "new one.step"); await pg.click(".fl-refresh"); await pg.waitForTimeout(300);
  const r1 = (await now(pg)).rows.includes("new one.step"); await put("", "second.step"); await pg.waitForTimeout(2100); await pg.evaluate(() => window.dispatchEvent(new Event("focus"))); await pg.waitForTimeout(400);
  check("FP-15", r1 && (await now(pg)).rows.includes("second.step"), "A new file shows after Refresh and when the window comes back");
  errs.push(...pg.errors); await pg.context().close();
}
if (only.includes("B")) {
  const pg = await openPage(browser);
  await open(pg);
  if (boards.length) {
    await pg.click(".fl-row[data-path='board'] .fl-n"); await pg.waitForTimeout(300);
    const first = (await now(pg)).rows.find(r => /board\/.*(gbr|g[tb]l)$/i.test(r));
    await row(pg, first).locator(".fl-n").dblclick(); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("gerber") && window.__sv.gerber.layers.length, null, { timeout: 60000 }); await settled(pg);
    const f = await box(pg, "#files"), l = await box(pg, "#g-left"), v = await box(pg, "#viewport"), layers = await pg.evaluate(() => window.__sv.gerber.layers.length);
    check("FP-7", layers > 1 && f && Math.abs(f.r - l.x) < 2 && l.r <= v.x + 1, "A board layer opens the whole board; the panel stays beside it", { layers, f, l }, await shot(pg, "board"));
    await pg.click("#g-left .panel-x"); await pg.waitForTimeout(400); const gl = !await box(pg, "#g-left"), fb = await focus(pg);
    await pg.click("#nav-toggle"); await pg.waitForTimeout(400);
    await pg.click("#g-right .panel-x"); await pg.waitForTimeout(400); const gr = !await box(pg, "#g-right"); await pg.click("#panel-toggle"); await pg.waitForTimeout(400);
    check("FP-13b", gl && fb === "nav-toggle" && gr && await box(pg, "#g-left") && await box(pg, "#g-right"), "Board panels close with × and come back", { gl, fb, gr });
  }
  await row(pg, "blocks.mcadasm").locator(".fl-n").dblclick(); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 60000 }); await settled(pg); await pg.waitForTimeout(2500);
  const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.length), c0 = await comps();
  await row(pg, "cube.stp").dragTo(pg.locator("#viewport"), { targetPosition: { x: 200, y: 400 } }); await pg.waitForTimeout(4000);
  const c1 = await comps();
  check("FP-17", c1 === c0 + 1 && (await tabs(pg)).length === 1, "A file dragged onto an assembly becomes a component", { c0, c1 }, await shot(pg, "component"));
  // saved into the folder: its parts become files there, and opening it again finds them without a question
  await pg.keyboard.press("Control+s"); await pg.waitForTimeout(3000); await pg.click(".fl-refresh"); await pg.waitForTimeout(500);
  const files = (await now(pg)).rows, dlgs = await pg.evaluate(() => [...document.querySelectorAll("dialog[open]")].map(d => d.id));
  await pg.click(".dt-x"); await pg.waitForTimeout(800);
  await row(pg, "blocks.mcadasm").locator(".fl-n").dblclick(); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 60000 }); await settled(pg); await pg.waitForTimeout(2500);
  const links = await pg.evaluate(() => Object.values(window.__sv.asm.doc.parts).map(p => p.link?.path ?? null)), ask = await pg.isVisible("#asm-refs [data-refs=go]");
  check("FP-6", await comps() === c1 && links.every(Boolean) && !ask && !dlgs.length, "An assembly saves its parts into the folder and finds them again without asking", { files, links, ask, dlgs }, await shot(pg, "asm-again"));
  await row(pg, "part2.mcadprt").locator(".fl-n").dblclick(); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("model"), null, { timeout: 60000 }); await settled(pg);
  await row(pg, "part10.mcadprt").dragTo(pg.locator("#viewport"), { targetPosition: { x: 200, y: 400 } }); await settled(pg); await pg.waitForTimeout(1500);
  check("FP-17b", (await tabs(pg)).includes("part10.mcadprt"), "Dragged onto a part it opens", await tabs(pg));
  await pg.click("#file-btn"); await pg.click("[data-f=new-drawing]"); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("drawing"), null, { timeout: 60000 }); await pg.waitForTimeout(2500);
  const f = await box(pg, "#files"), d = await box(pg, ".drw-side"), top = await box(pg, ".drw-cfoot");
  const img = await shot(pg, "drawing");
  await pg.click(".drw-side .panel-x"); await pg.waitForTimeout(300); const shut = !await box(pg, ".drw-side"); await pg.click("#nav-toggle"); await pg.waitForTimeout(300);
  await drag(pg, await grip(pg, ".drw-side + .grip"), -260); const shut2 = !await box(pg, ".drw-side"); await pg.click("#nav-toggle"); await pg.waitForTimeout(300);
  check("FP-8", f && d && Math.abs(f.r - d.x) < 2 && f.y >= top.b - 1 && shut && shut2 && await box(pg, ".drw-side"), "Beside the drawing's own panel, which closes with × or by dragging and comes back", { f, d, shut, shut2 }, img);
  await row(pg, "part2.mcadprt").locator(".fl-n").dblclick(); await settled(pg);
  check("FP-8b", await active(pg) === "part2.mcadprt" && !!await box(pg, "#files"), "From a drawing a file opens and the panel stays", await active(pg));
  errs.push(...pg.errors); await pg.context().close();
}
if (only.includes("C")) {
  let pg = await openPage(browser, { query: "&filesfolder=Project" });
  await open(pg);
  await pg.click(".fl-row[data-path='models'] .fl-n"); await pg.waitForTimeout(300);
  const w0 = (await box(pg, "#files")).w;
  await drag(pg, await grip(pg, ".grip-files"), 90); const w1 = (await box(pg, "#files")).w;
  await pg.focus(".grip-files"); await pg.keyboard.press("ArrowRight"); await pg.waitForTimeout(250); const w2 = (await box(pg, "#files")).w;
  await pg.reload(); await pg.waitForFunction(() => window.__sv?.files?.()?.state === "ready"); await pg.waitForTimeout(400);
  const w3 = (await box(pg, "#files")).w;
  await pg.click(".fl-x"); await pg.waitForTimeout(300); const shut = !await box(pg, "#files"), fb = await focus(pg);
  await pg.keyboard.press("Control+Shift+BracketLeft"); await pg.waitForTimeout(400); const w4 = (await box(pg, "#files"))?.w;
  await pg.keyboard.press("Control+Shift+BracketLeft"); await pg.waitForTimeout(300); const shut2 = !await box(pg, "#files");
  await pg.click("#files-btn"); await pg.waitForTimeout(300);
  await drag(pg, await grip(pg, ".grip-files"), -300); const shut3 = !await box(pg, "#files"); await pg.click("#files-btn"); await pg.waitForTimeout(300); const w5 = (await box(pg, "#files"))?.w;
  await pg.dblclick(".grip-files"); await pg.waitForTimeout(300); const w6 = (await box(pg, "#files")).w;
  check("FP-11", w0 === 240 && w1 === 330 && w2 === 346 && w3 === 346 && w5 === 346 && w6 === 240, "Resize by drag, arrows and double-click; the width is kept over a reload and a close", { w0, w1, w2, w3, w5, w6 });
  check("FP-12", shut && fb === "files-btn" && w4 === 346 && shut2 && shut3, "×, the button, the shortcut and dragging it shut", { shut, fb, w4, shut2, shut3 });
  await pg.reload(); await pg.waitForFunction(() => window.__sv?.files?.()?.state === "ready");
  check("FP-14", (await now(pg)).folder === "Project", "The folder is back at the next start", await now(pg));
  await pg.click("#empty-new"); await pg.waitForFunction(() => document.querySelector("#app").classList.contains("model")); await pg.waitForTimeout(2500);
  const res = {};
  await pg.click("#tree-panel .panel-x"); await pg.waitForTimeout(400); res.left = !await box(pg, "#tree-panel"); res.focus = await focus(pg);
  await pg.click("#nav-toggle"); await pg.waitForTimeout(400); res.back = !!await box(pg, "#tree-panel");
  await drag(pg, await grip(pg, ".grip-left"), 60); res.wide = (await box(pg, "#tree-panel")).w;
  await drag(pg, await grip(pg, ".grip-left"), -270); res.dragged = !await box(pg, "#tree-panel"); await pg.keyboard.press("Control+BracketLeft"); await pg.waitForTimeout(400); res.same = (await box(pg, "#tree-panel"))?.w;
  await pg.click("#panel-toggle"); await pg.waitForTimeout(400); const all = await shot(pg, "all-panels"); res.right = (await box(pg, "#right")).w;
  await pg.click("#right .panel-x"); await pg.waitForTimeout(400); res.strip = (await box(pg, "#right")).w; res.rfocus = await focus(pg);
  await pg.click("#rt-section"); await pg.waitForTimeout(400); res.ropen = (await box(pg, "#right")).w; await drag(pg, await grip(pg, ".grip-right"), 220); res.rdrag = (await box(pg, "#right")).w;
  check("FP-13", res.left && res.focus === "nav-toggle" && res.back && res.wide === 330 && res.dragged && res.same === 330 && res.right === 300 && res.strip === 40 && res.rfocus === "rt-props" && res.ropen === 300 && res.rdrag === 40, "Left and right panels: ×, resize, dragged shut, back at their width", res, all);
  errs.push(...pg.errors); await pg.context().close();
}
if (only.includes("D")) {
  let pg = await openPage(browser);
  await pg.click("#files-btn"); await pg.waitForTimeout(300);
  const v = {}; v.none = await axe(pg, "#files"); const noneShot = await shot(pg, "no-folder");
  await pg.click("#files [data-fl=open]"); await pg.waitForFunction(() => window.__sv.files().state === "ready"); await pg.waitForTimeout(200);
  await pg.click(".fl-row[data-path='empty'] .fl-n"); await pg.click(".fl-row[data-path='only-other'] .fl-n"); await pg.waitForTimeout(400);
  const notes = await pg.$$eval(".fl-note", x => x.map(e => e.textContent)), st = await shot(pg, "folder-notes");
  v.tree = await axe(pg, "#files");
  await pg.click(".fl-foot [data-fl=all]"); await pg.waitForTimeout(200); const s = await now(pg);
  await row(pg, "photo.jpg").locator(".fl-n").dblclick(); await pg.waitForTimeout(400);
  const allShot = await shot(pg, "all-files"); v.all = await axe(pg, "#files");
  check("FP-16", notes.length === 2 && s.rows.includes("photo.jpg") && s.rows.includes("only-other/notes.docx") && !(await tabs(pg)).length, "Empty folder, folder with other files, show all; another program's file does not open", { notes, rows: s.rows, st }, allShot);
  await pg.click(".fl-foot [data-fl=fewer]"); await pg.waitForTimeout(200);
  await pg.click(".fl-row[data-path='models'] .fl-n"); await pg.waitForTimeout(300); await row(pg, "models/broken.step").locator(".fl-n").dblclick(); await pg.waitForSelector("#toasts .toast.error", { timeout: 60000 });
  check("FP-16b", (await pg.textContent("#toasts .toast.error .msg")).includes("broken.step"), "A file that cannot be read says why", await pg.textContent("#toasts .toast.error .msg"));
  // the file goes away between listing and opening
  await pg.evaluate(async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle("Project"); await d.removeEntry("part10.mcadprt"); });
  await row(pg, "part10.mcadprt").locator(".fl-n").dblclick(); await pg.waitForTimeout(900);
  check("FP-16c", !(await now(pg)).rows.includes("part10.mcadprt") && (await pg.$$eval("#toasts .toast.error .msg", x => x.map(e => e.textContent))).some(x => x.includes("part10")), "A deleted file says so and leaves the list");
  // other folders through the name's menu
  await pg.evaluate(() => { window.__pick = "Other folder"; });
  await pg.click(".fl-root"); await pg.waitForTimeout(200); const rm = await shot(pg, "folder-menu"); await pg.locator("#files-menu button").first().click(); await pg.waitForFunction(() => window.__sv.files().folder === "Other folder"); await pg.waitForTimeout(200);
  const emptyText = await pg.textContent(".fl-msg p"), eshot = await shot(pg, "empty-folder"); v.empty = await axe(pg, "#files");
  await pg.click(".fl-root"); await pg.waitForTimeout(200); await pg.locator("#files-menu button", { hasText: "Project" }).click(); await pg.waitForFunction(() => window.__sv.files().folder === "Project");
  check("FP-16d", !!emptyText && (await now(pg)).rows.includes("empty"), "The folder's name opens the menu: another folder, back to the first", { emptyText, eshot }, rm);
  // no access, then gone
  await pg.evaluate(() => { const P = FileSystemDirectoryHandle.prototype; P.queryPermission = async () => window.__perm ?? "granted"; P.requestPermission = async () => window.__ask ?? "granted"; window.__perm = "prompt"; window.__ask = "denied"; });
  await pg.click(".fl-root"); await pg.waitForTimeout(150); await pg.locator("#files-menu button", { hasText: "Other folder" }).click(); await pg.waitForTimeout(400);
  const na = (await now(pg)).state, ns = await shot(pg, "no-access"); v.noaccess = await axe(pg, "#files");
  await pg.evaluate(() => { window.__ask = "granted"; }); await pg.click("[data-fl=allow]"); await pg.waitForTimeout(400); const ok = (await now(pg)).state;
  await pg.evaluate(async () => { await (await navigator.storage.getDirectory()).removeEntry("Other folder", { recursive: true }); }); await pg.click(".fl-refresh"); await pg.waitForTimeout(500);
  const gone = (await now(pg)).state, gs = await shot(pg, "gone"); v.gone = await axe(pg, "#files");
  check("FP-14b", na === "noaccess" && ok === "ready" && gone === "gone", "No access: Allow access; a folder that went: says so with a way out", { na, ok, gone, gs }, ns);
  const bad = Object.entries(v).filter(([, x]) => x.length);
  check("FP-20", !bad.length, "axe: nothing in any state", bad);
  if (RU) check("FP-20ru", !(await english(pg)).length, "Russian: no English left", await english(pg));
  await pg.context().close();
  // Firefox and Safari: no folder picker
  pg = await openPage(browser, { picker: false });
  await pg.click("#empty-folder"); await pg.waitForTimeout(200);
  const dir = `${OUT}/fp-folder`; mkdirSync(`${dir}/sub`, { recursive: true }); writeFileSync(`${dir}/cube.stp`, Buffer.from(FILES["cube.stp"], "base64")); writeFileSync(`${dir}/sub/two.stp`, Buffer.from(FILES["cube.stp"], "base64"));
  await pg.setInputFiles("#files-input", dir); await pg.waitForFunction(() => window.__sv.files().state === "ready"); await pg.click(".fl-row[data-path='sub'] .fl-n"); await pg.waitForTimeout(200);
  await row(pg, "sub/two.stp").locator(".fl-n").dblclick(); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 1, null, { timeout: 60000 });
  check("FP-18", (await now(pg)).rows.join() === "sub,sub/two.stp,cube.stp" && !await pg.isVisible(".fl-refresh"), "No folder picker: the folder is read once and its files open", (await now(pg)).rows, noneShot);
  errs.push(...pg.errors); await pg.context().close();
}
if (only.includes("E")) {
  for (const [w, h, theme] of [[1440, 900, "dark"], [1024, 768, "light"], [720, 450, "light"], [375, 740, "light"]]) {
    const pg = await openPage(browser, { width: w, height: h, theme, many: w === 1440 ? 3000 : 0 });
    if (w === 375) await shot(pg, "375-start");
    await open(pg);
    if (w === 1440) {
      const t0 = Date.now(); await pg.click(".fl-row[data-path='many'] .fl-n"); await pg.waitForFunction(() => window.__sv.files().rows.length > 3000); const ms = Date.now() - t0;
      const t1 = Date.now(); await pg.keyboard.press("End"); await pg.waitForTimeout(0); const key = Date.now() - t1; await pg.keyboard.press("Home"); await pg.click(".fl-row[data-path='many'] .fl-n");
      check("FP-21", ms < 1500, "3000 files unfold quickly", { ms, key });
    }
    await row(pg, "cube.stp").locator(".fl-n").click(); if (w > 900) { await pg.keyboard.press("Enter"); await pg.waitForFunction(() => window.__sv.docs().tabs.length === 1, null, { timeout: 60000 }); await settled(pg); await pg.waitForTimeout(1000); }
    const f = await box(pg, "#files"), side = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth), cut = await pg.evaluate(() => [...document.querySelectorAll("#files .fl-head *, #files .fl-foot *")].filter(e => e.scrollWidth > e.clientWidth + 1 && !e.matches(".fl-rn, svg, use") && e.clientWidth).map(e => e.className));
    const bad = await axe(pg, "#files");
    check(`FP-19-${w}`, f && f.r <= w + 1 && side <= 0 && !cut.length && !bad.length, `${w} px ${theme}: panel inside the window, nothing cut, axe clean`, { f, side, cut, bad }, await shot(pg, `${w}-${theme}`));
    errs.push(...pg.errors); await pg.context().close();
  }
}
check("FP-errors", !errs.length, "No page errors", errs);
await browser.close();
const failed = results.filter(r => !r.ok).length;
console.log(`${results.length - failed} of ${results.length} passed`);
process.exit(failed ? 1 : 0);
