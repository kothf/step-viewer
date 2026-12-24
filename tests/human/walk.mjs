// Walkthroughs WT1–WT5 of the whole-app UX list (/mnt/project-files/tests/app-ux-tests.md): each core task done
// step by step the way a newcomer would, finding every control by what it says on screen (role and name), never by
// an id. Each step keeps a picture and what the screen tells the person then (status bar hint, panel title, toasts,
// focus, open dialogs), so the four walkthrough questions can be answered from the report: will they try it, will
// they see the control, will they connect it to their goal, will they see progress? `ONLY` = WT numbers (1,2,…).
import { writeFileSync, mkdirSync } from "node:fs";
import { open, snap, check, finish, results, idle, clickAt, screenOf, makeBlock, OUT } from "./lib.mjs";
import { makePart, faceSpot, CYL, TOP } from "./mates.mjs";

const only = (process.env.ONLY || "1,2,3,4,5").split(",");
const want = k => only.includes(String(k));
const DL = `${OUT}/walk-files`;
mkdirSync(DL, { recursive: true });
const steps = [];

/** What the screen tells the person now. */
const facts = pg => pg.evaluate(() => {
  const vis = e => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden";
  const txt = e => vis(e) ? e.textContent.replace(/\s+/g, " ").trim() : "";
  const a = document.activeElement;
  return {
    hint: txt(document.getElementById("st-hint")),
    sel: txt(document.getElementById("st-sel")),
    sim: txt(document.getElementById("st-sim")),
    panel: [...document.querySelectorAll(".pm-head.pm-top, #sim-pm h3, #asm-pm .pm-head")].filter(vis).map(e => e.textContent.replace(/\s+/g, " ").trim()).slice(0, 2),
    status: txt(document.getElementById("mc-status")),
    readout: txt(document.getElementById("readout")).slice(0, 300),
    toasts: [...document.querySelectorAll("#toasts > *")].filter(vis).map(e => e.textContent.replace(/\s+/g, " ").trim()),
    dialogs: [...document.querySelectorAll("dialog[open]")].map(d => d.id || d.className),
    focus: a ? `${a.tagName.toLowerCase()}${a.id ? "#" + a.id : ""}${a.getAttribute("aria-label") ? " [" + a.getAttribute("aria-label") + "]" : ""}${a.dataset?.k ? " k=" + a.dataset.k : ""} "${(a.textContent || a.value || "").trim().slice(0, 40)}"` : "",
    mode: document.getElementById("app").className,
  };
});
async function step(pg, wt, n, what, extra = {}) {
  const img = await snap(pg, `${wt}-${n}`);
  const f = { ...(await facts(pg)), ...extra };
  steps.push({ wt, n, what, img, ...f });
  console.log(`${wt}.${n} ${what}\n   ${JSON.stringify(f)}`);
  return f;
}
/** A visible button by its name, as a person looks for it; null when it is not on screen. */
async function button(pg, name, scope = pg) {
  const l = scope.getByRole("button", { name, exact: false });
  const n = await l.count();
  for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i);
  return null;
}
async function press(pg, name, scope = pg) {
  const b = await button(pg, name, scope);
  if (!b) throw new Error(`No visible button named ${name}`);
  await b.click();
  await pg.waitForTimeout(400);
}


const misses = [];
/** A control a person looks for by its name; when the name finds nothing visible the walkthrough notes it and uses `sel`. */
async function find(pg, wt, name, sel) {
  const b = await button(pg, name);
  if (b) return b;
  misses.push(`${wt}: no visible button named "${name}"`);
  console.log(`   MISS ${wt}: no visible button named "${name}"`);
  if (!sel) throw new Error(`No ${name}`);
  const l = pg.locator(sel).first();
  return l;
}

// ---------- WT1: open a STEP file and measure the distance between two holes ----------
if (want(1)) {
  // The file: a 100 × 60 × 20 block with two Ø10 holes 50 apart, made and exported in another page.
  let stepFile;
  {
    const { browser, pg } = await open("walk-setup");
    await makeBlock(pg, 100, 60, 20);
    await clickAt(pg, await screenOf(pg, [0, 20, 20]));
    await pg.click("#cm-t-features");
    await pg.click('#mc-tools [data-c="cut"]');
    await pg.waitForTimeout(1500);
    await pg.click('#mc-tools [data-c="sk:circle"]');
    for (const x of [-25, 25]) { await clickAt(pg, await screenOf(pg, [x, 0, 20])); await clickAt(pg, await screenOf(pg, [x + 5, 0, 20])); }
    await pg.keyboard.press("Escape");
    await pg.click("#mc-ok"); await pg.waitForTimeout(1500); await idle(pg);
    const endSel = await pg.$('#mc-pm select[data-k="end"]');
    if (endSel) { await endSel.selectOption("through"); await pg.waitForTimeout(800); await idle(pg); }
    if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
    await idle(pg);
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="export"]');
    await pg.waitForSelector("#export-dlg[open]");
    await pg.check('#export-dlg input[name=xf][value="step"]');
    const dl = pg.waitForEvent("download", { timeout: 120000 });
    await pg.click('#export-dlg [data-a="ok"]');
    if (await pg.isVisible("#name-dlg[open]").catch(() => false)) { await pg.fill("#name-dlg-in", "plate-two-holes"); await pg.keyboard.press("Enter"); }
    const d = await dl;
    stepFile = `${DL}/${d.suggestedFilename()}`;
    await d.saveAs(stepFile);
    await browser.close();
  }
  const { browser, pg } = await open("walk1");
  await step(pg, "WT1", 1, "start screen: what does it offer for a file I have?");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), press(pg, "Open…")]);
  await fc.setFiles(stepFile);
  await idle(pg); await pg.waitForTimeout(1500); await idle(pg);
  await step(pg, "WT1", 2, "the STEP file is open: does the screen say how to measure?");
  // A newcomer clicks the edge of the first hole on the top face.
  const rim = (cx, a = Math.PI / 4) => [cx + 5 * Math.cos(a), 5 * Math.sin(a), 20];
  await clickAt(pg, await screenOf(pg, rim(-25)));
  await pg.waitForTimeout(400);
  await step(pg, "WT1", 3, "first hole's edge clicked: what is shown, and is the next click suggested?");
  await clickAt(pg, await screenOf(pg, rim(25)));
  await pg.waitForTimeout(400);
  const f4 = await step(pg, "WT1", 4, "second hole's edge clicked: is the distance between the holes shown?");
  const live = await pg.evaluate(() => { const m = window.__sv.state.live; return m && { title: m.data.title, value: m.value }; });
  check("WT1", live && Math.abs(live.value - 50) < 0.05, "two clicks on the hole edges show the centre distance 50", { live, readout: f4.readout });
  await finish(browser, pg);
}

// ---------- WT2: make a 100 × 60 × 20 block with a hole and fillet its edges ----------
if (want(2)) {
  const { browser, pg } = await open("walk2");
  await (await find(pg, "WT2", "New part", "#empty-new")).click();
  await idle(pg);
  await step(pg, "WT2", 1, "new part: does the screen say where to start?");
  await (await find(pg, "WT2", "Sketch", '#mc-tools [data-c="sketch"]')).click();
  await pg.waitForTimeout(500);
  await step(pg, "WT2", 2, "Sketch pressed: is it clear a plane is needed and where to pick it?");
  await (await find(pg, "WT2", "Top (XY)")).click();
  await pg.waitForTimeout(1500);
  await step(pg, "WT2", 3, "sketching on Top: is the rectangle tool easy to see?");
  await (await find(pg, "WT2", "Corner rectangle", '#mc-tools [data-c="sk:rect"]')).click();
  await pg.waitForTimeout(300);
  await step(pg, "WT2", 4, "rectangle tool on: does the hint say what to click and that sizes can be typed?");
  await clickAt(pg, await screenOf(pg, [-50, -30, 0]));
  await pg.mouse.move(...(await screenOf(pg, [20, 20, 0])), { steps: 5 });
  await pg.waitForTimeout(300);
  await step(pg, "WT2", 5, "first corner placed: is typing the width and height suggested?");
  await pg.keyboard.type("100"); await pg.waitForTimeout(150);
  await step(pg, "WT2", 6, "typing 100: is the box labelled Width?");
  await pg.keyboard.press("Enter"); await pg.keyboard.type("60"); await pg.keyboard.press("Enter");
  await pg.waitForTimeout(600);
  const sk = await pg.evaluate(() => { const ed = window.__sv.model.editor?.(); return null; });
  await step(pg, "WT2", 7, "100 × 60 rectangle made: is the sketch's state (defined or not) clear, and the next step (Extrude)?");
  await pg.keyboard.press("Escape");
  await (await find(pg, "WT2", "Extrude", '#mc-tools [data-c="extrude"]')).click();
  await pg.waitForTimeout(1200); await idle(pg);
  await step(pg, "WT2", 8, "Extrude open: are the depth field and the preview obvious?");
  const depth = pg.getByLabel(/depth/i).first();
  if (await depth.isVisible().catch(() => false)) { await depth.fill("20"); await depth.press("Enter"); }
  else { misses.push("WT2: depth field has no label 'Depth'"); const dp = await pg.$('#mc-pm input[data-num="depth"]'); await dp.fill("20"); await dp.press("Enter"); }
  await idle(pg);
  await step(pg, "WT2", 9, "depth 20 typed: does the preview follow, and is ✓ the way to finish?");
  if (await pg.isVisible("#mc-ok")) await (await find(pg, "WT2", "OK", "#mc-ok")).click();
  await idle(pg); await pg.waitForTimeout(500);
  const vol1 = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
  await step(pg, "WT2", 10, "block made: is it clear it worked, and where Hole is?", { vol: vol1 });
  check("WT2-block", vol1 && Math.abs(vol1 - 120000) < 1, "the block is 100 × 60 × 20", { vol1 });
  await (await find(pg, "WT2", "Hole", '#mc-tools [data-c="hole"]')).click();
  await pg.waitForTimeout(800);
  await step(pg, "WT2", 11, "Hole open: does it say to click a face for the position?");
  await clickAt(pg, await screenOf(pg, [20, 10, 20]));
  await pg.waitForTimeout(1500); await idle(pg);
  await step(pg, "WT2", 12, "top face clicked: where is the hole, and how to place it exactly?");
  // finish as the panel offers
  const okH = await button(pg, "OK");
  if (okH) await okH.click(); else await pg.keyboard.press("Enter");
  await idle(pg); await pg.waitForTimeout(800); await idle(pg);
  const vol2 = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
  await step(pg, "WT2", 13, "hole made? is the result clear?", { vol: vol2 });
  check("WT2-hole", vol2 && vol2 < vol1 - 100, "a hole is cut", { vol1, vol2 });
  await (await find(pg, "WT2", "Fillet", '#mc-tools [data-c="fillet"]')).click();
  await pg.waitForTimeout(800);
  await step(pg, "WT2", 14, "Fillet open: does it say to pick edges?");
  for (const p of [[0, -30, 20], [50, 0, 20], [0, 30, 20], [-50, 0, 20]]) { await clickAt(pg, await screenOf(pg, p)); await pg.waitForTimeout(500); }
  await idle(pg);
  await step(pg, "WT2", 15, "four top edges picked: radius field and preview obvious?");
  const rad = pg.getByLabel(/radius/i).first();
  if (await rad.isVisible().catch(() => false)) { await rad.fill("3"); await rad.press("Enter"); } else misses.push("WT2: radius field has no label 'Radius'");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await (await find(pg, "WT2", "OK", "#mc-ok")).click();
  await idle(pg); await pg.waitForTimeout(800);
  const vol3 = await pg.evaluate(() => window.__sv.model?.last?.()?.props?.volume ?? null);
  await step(pg, "WT2", 16, "filleted: done, and does the tree show the steps?", { vol: vol3 });
  check("WT2-fillet", vol3 && vol3 < vol2 - 1, "the edges are rounded", { vol2, vol3 });
  await finish(browser, pg);
}

// ---------- WT3: put two parts in an assembly and mate them ----------
if (want(3)) {
  const { browser, pg } = await open("walk3");
  await makePart(pg, { r: 10, depth: 60 });       // pin, Ø20 × 60
  await makePart(pg, { w: 100, h: 60, r: 10 });    // plate 100 × 60 × 20 with a Ø20 hole
  await step(pg, "WT3", 1, "two parts open in tabs: where does an assembly start?");
  let started = false;
  const na = await button(pg, "New assembly");
  if (na) { await na.click(); started = true; }
  else {
    misses.push("WT3: no visible New assembly button with parts open (looked in the header)");
    await pg.click("#file-btn");
    await step(pg, "WT3", 2, "File menu: is New assembly there?");
    await pg.getByRole("menuitem", { name: "New assembly" }).click();
    started = true;
  }
  await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"), null, { timeout: 30000 });
  await pg.waitForTimeout(1200);
  await step(pg, "WT3", 3, "empty assembly: does it say to insert components?");
  await (await find(pg, "WT3", "Insert component", '#asm-tools [data-ac="insert"]')).click();
  await pg.waitForTimeout(500);
  await step(pg, "WT3", 4, "Insert component: are the open parts offered?");
  await pg.locator('#asm-menu [data-doc*="Part2"]').first().click({ timeout: 4000 }).catch(async () => { misses.push("WT3: Part2 not offered by name"); await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").first().click(); });
  await pg.waitForTimeout(800);
  const vp = await pg.$eval("#viewport", e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await step(pg, "WT3", 5, "a part picked: does it say to click where it goes?");
  if (await pg.evaluate(() => window.__sv.asm.doc.components.length) === 0) { await clickAt(pg, vp); }
  await pg.waitForFunction(() => window.__sv.asm.doc.components.length >= 1, null, { timeout: 20000 }); await pg.waitForTimeout(1500); await idle(pg);
  await step(pg, "WT3", 6, "first component placed: is it fixed, and does that show?");
  await (await find(pg, "WT3", "Insert component", '#asm-tools [data-ac="insert"]')).click();
  await pg.waitForTimeout(500);
  await pg.locator('#asm-menu [data-doc*="Part1"]').first().click({ timeout: 4000 }).catch(async () => { misses.push("WT3: Part1 not offered by name"); await pg.locator("#asm-menu [data-doc]:not([aria-disabled])").nth(1).click(); });
  await pg.waitForTimeout(800);
  await clickAt(pg, [vp[0] - 260, vp[1] - 120]);
  await pg.waitForFunction(() => window.__sv.asm.doc.components.length >= 2, null, { timeout: 20000 }); await pg.waitForTimeout(1500); await idle(pg);
  await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
  await step(pg, "WT3", 7, "two components: is Mate the obvious next step?");
  await (await find(pg, "WT3", "Mate", '#asm-tools [data-ac="mate"]')).click();
  await pg.waitForTimeout(500);
  await step(pg, "WT3", 8, "Mate open: does it say to pick two faces?");
  const comps = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.name));
  const pinI = comps.findIndex(n => /Part1/.test(n)), plateI = comps.findIndex(n => /Part2/.test(n));
  await clickAt(pg, await faceSpot(pg, pinI, CYL)); await pg.waitForTimeout(400);
  await step(pg, "WT3", 9, "pin's round face picked: does it say a second face is needed?");
  await clickAt(pg, await faceSpot(pg, plateI, CYL)); await pg.waitForTimeout(900);
  await step(pg, "WT3", 10, "hole picked: is Concentric offered and the preview shown?");
  const ok = await button(pg, "OK", pg.locator("#asm-matebar"));
  if (ok) await ok.click(); else { misses.push("WT3: mate bar has no OK by name"); await pg.keyboard.press("Enter"); }
  await pg.waitForTimeout(1200); await idle(pg);
  const d = await pg.evaluate(() => (window.__sv.asm.doc.mates ?? []).map(m => m.type));
  await step(pg, "WT3", 11, "mate added: is it in the tree, and does the panel say what is next?", { mates: d });
  check("WT3", d.includes("concentric"), "the pin and the hole are mated concentric", { d });
  await finish(browser, pg);
}

// ---------- WT4: a drawing of the block with three views and a dimension, exported as PDF ----------
if (want(4)) {
  const { browser, pg } = await open("walk4");
  await makeBlock(pg, 100, 60, 20);
  await step(pg, "WT4", 1, "a block is open: where does a drawing start?");
  let nd = await button(pg, "New drawing");
  if (!nd) {
    misses.push("WT4: no visible New drawing button");
    await pg.click("#file-btn");
    await step(pg, "WT4", 2, "File menu: is New drawing there?");
    nd = pg.getByRole("menuitem", { name: /New drawing/ }).first();
  }
  await nd.click();
  await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
  await pg.waitForTimeout(1500);
  await step(pg, "WT4", 3, "new drawing: is it clear how to put views on the sheet?");
  await (await find(pg, "WT4", "Standard 3 views", '#drw .drw-cmds [data-a="std3"]')).click();
  await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 120000 });
  await pg.waitForTimeout(800);
  await step(pg, "WT4", 4, "three views placed: is it clear where dimensions are?");
  const dimB = await button(pg, "Smart dimension");
  if (!dimB) { misses.push("WT4: Smart dimension not visible before opening the Annotation tab"); await (await find(pg, "WT4", "Annotation", '#drw [data-ctab="annot"]')).click(); }
  await (await find(pg, "WT4", "Smart dimension", '#drw .drw-cmds [data-a="dim"]')).click();
  await pg.waitForTimeout(300);
  await step(pg, "WT4", 5, "dimension tool on: does it say to click an edge?");
  const pl = await pg.evaluate(() => { const v = window.__sv.drw.doc().sheets[0].views[0], p = window.__sv.drw.placement(v.id); return { x: p.x, y: p.y, s: p.s }; });
  const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
  const hw = 50 * pl.s, hh = 10 * pl.s;
  await pg.mouse.click(...(await sp(pl.x + hw * 0.4, pl.y + hh))); await pg.waitForTimeout(300);
  await step(pg, "WT4", 6, "edge clicked: does it say to place the text?");
  await pg.mouse.click(...(await sp(pl.x, pl.y + hh + 12))); await pg.waitForTimeout(500);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
  const dims = await pg.evaluate(() => (window.__sv.drw.doc().sheets[0].annots ?? []).filter(a => a.t === "dim").length);
  await step(pg, "WT4", 7, "dimension placed: is it on the sheet; where is PDF export?", { dims });
  check("WT4-dim", dims === 1, "a dimension is on the sheet", { dims });
  // PDF: through the drawing's File button, as the header shows it
  const fileB = await button(pg, "File", pg.locator("#drw"));
  if (fileB) await fileB.click(); else { misses.push("WT4: no File button on the drawing"); await pg.click('#drw [data-a="file"]'); }
  await pg.waitForTimeout(400);
  await step(pg, "WT4", 8, "File menu over a drawing: is PDF there?");
  const exp = pg.getByRole("menuitem", { name: /Export/ }).first();
  await exp.click(); await pg.waitForTimeout(600);
  await step(pg, "WT4", 9, "Export: is PDF a choice?");
  const pdf = pg.getByLabel(/PDF/).first();
  if (await pdf.isVisible().catch(() => false)) await pdf.check().catch(() => pdf.click());
  else misses.push("WT4: no PDF choice by label");
  const dl = pg.waitForEvent("download", { timeout: 120000 }).catch(() => null);
  const go = await button(pg, "Export", pg.locator("dialog[open]"));
  if (go) await go.click(); else { misses.push("WT4: no Export button in the dialog by name"); await pg.keyboard.press("Enter"); }
  await pg.waitForTimeout(500);
  if (await pg.isVisible("#name-dlg[open]").catch(() => false)) { await step(pg, "WT4", 10, "asked for a file name"); await pg.keyboard.press("Enter"); }
  const d = await dl;
  const name = d?.suggestedFilename() ?? null;
  if (d) await d.saveAs(`${DL}/${name}`);
  await step(pg, "WT4", 11, "PDF saved: is it said where?", { file: name });
  check("WT4-pdf", /\.pdf$/i.test(name ?? ""), "the drawing is saved as a PDF", { name });
  await finish(browser, pg);
}

// ---------- WT5: a static study of the block held on one face with a force on another; read the safety factor ----------
if (want(5)) {
  const { browser, pg } = await open("walk5");
  await makeBlock(pg, 100, 20, 20);
  await pg.keyboard.press("Escape");
  await step(pg, "WT5", 1, "a bar is open: where is analysis?");
  await (await find(pg, "WT5", "Simulation", "#cm-t-simulation")).click();
  await pg.waitForTimeout(500);
  await step(pg, "WT5", 2, "Simulation tab: does it say where to start?");
  const ns = await button(pg, "New study") ?? await button(pg, "Static");
  if (ns) await ns.click(); else misses.push("WT5: no New study / Static button");
  await idle(pg);
  await step(pg, "WT5", 3, "study made: does it say what is missing (material, support, load)?");
  await (await find(pg, "WT5", "Fixed support", '#sim-tools [data-s="fixed"]')).click();
  await pg.waitForTimeout(300);
  await step(pg, "WT5", 4, "Fixed support: does it say to click a face?");
  await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(300);
  await step(pg, "WT5", 5, "end face clicked: is it shown and ✓ obvious?");
  await pg.keyboard.press("Enter"); await idle(pg);
  await (await find(pg, "WT5", "Force", '#sim-tools [data-s="force"]')).click();
  await pg.waitForTimeout(300);
  await clickAt(pg, await screenOf(pg, [0, 0, 20])); await pg.waitForTimeout(300);
  await step(pg, "WT5", 6, "top face clicked for the force: where is the value and its direction?");
  const val = pg.locator('#sim-pm [data-n="value"]');
  await val.fill("1000");
  await step(pg, "WT5", 7, "1000 N typed: is the arrow shown, ✓ obvious?");
  await val.press("Enter"); await idle(pg);
  check("WT5-enter", await pg.evaluate(() => !document.querySelector("#sim-pm .pm-head")?.offsetParent), "Enter in the force value takes it and closes the panel");
  await step(pg, "WT5", 8, "support and force set: is the missing material said, and Solve reachable?");
  const solve = await button(pg, "Solve");
  if (solve && !(await solve.isDisabled())) await solve.click();
  else {
    misses.push("WT5: Solve disabled or missing before a material is set");
    await step(pg, "WT5", 9, "Solve not ready: does the screen say why?");
    await (await find(pg, "WT5", "Material", '#sim-tools [data-s="mat"]')).click();
    await pg.waitForSelector("#mat-dlg[open]");
    await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300);
    await pg.click("#mat-dlg .mat-list li");
    await step(pg, "WT5", 10, "material picker: is choosing a steel easy?");
    await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg);
    await (await find(pg, "WT5", "Solve", '#sim-tools [data-s="solve"]')).click();
  }
  await pg.waitForTimeout(800);
  if (await pg.isVisible("#mat-dlg[open]")) {
    await step(pg, "WT5", 10, "Solve with no material: is the picker offered at once?");
    await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300);
    await pg.click("#mat-dlg .mat-list li");
    await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg);
    await (await find(pg, "WT5", "Solve", '#sim-tools [data-s="solve"]')).click();
  }
  await pg.waitForTimeout(1500);
  await step(pg, "WT5", 11, "solving: is progress shown?");
  await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || s.error; }, null, { timeout: 300000 });
  await pg.waitForTimeout(800);
  const r = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { error: s.error, sf: s.sf ?? null }; });
  const sfText = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="sf"]')?.textContent ?? null);
  await step(pg, "WT5", 12, "solved: is the safety factor easy to find, and is it said whether it is enough?", { sfText, r });
  check("WT5", !r.error && !!sfText, "the study solves and shows a safety factor", { r, sfText });
  await finish(browser, pg);
}

const report = () => {
  const rows = steps.map(s => `| ${s.wt}.${s.n} | ${s.what} | ${[s.hint && `hint: ${s.hint}`, s.status && `status: ${s.status}`, s.panel?.length && `panel: ${s.panel.join(" / ")}`, s.readout && `card: ${s.readout.slice(0, 120)}`, s.toasts?.length && `toasts: ${s.toasts.join(" / ")}`, s.dialogs?.length && `dialogs: ${s.dialogs.join(", ")}`, `focus: ${s.focus}`].filter(Boolean).join("<br>").replace(/\|/g, "\\|")} | ![](${s.img.split("/").pop()}) |`);
  writeFileSync(`${OUT}/walk.md`, `# Walkthroughs\n\n| Step | Question | What the screen says | Picture |\n|---|---|---|---|\n${rows.join("\n")}\n\n## Checks\n\n${results.map(r => `- ${r.ok ? "PASS" : "FAIL"} ${r.id}: ${r.what}`).join("\n")}\n\n## Not found by name\n\n${misses.map(m => `- ${m}`).join("\n")}\n`);
};
report();
process.exit(results.some(r => !r.ok) ? 1 : 0);
