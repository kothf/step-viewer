// Long work on a big project (docs/long-work-tests.md): many edits, undo and redo all, big assemblies, tabs,
// open and close again, with the page's heap and the browser's memory measured as it goes. Every action is a real
// click or key on the packaged app; window.__sv is only read. ONLY = section letters (A, B, C, E, G),
// N = edits in A (default 120), BIG = folder of big-a/big-b, PLATE = the plate STEP of tests/fixtures/big/make-big.ts.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { open, snap, check, idle, results, OUT, finish, makeBlock, openFiles, saveModel } from "./lib.mjs";
import { num } from "./funclib.mjs";

const ONLY = (process.env.ONLY ?? "AB5C2D3EFG").toUpperCase();
const N = +(process.env.N ?? 120);
const BIG = process.env.BIG ?? "/mnt/project-files/improvements/bigasm";
const PLATE = process.env.PLATE ?? "/tmp/lw/large/big-many.step";
mkdirSync(OUT, { recursive: true });
const notes = [];
const note = s => { notes.push(s); console.log("  " + s); };

/** The page's heap in MB after a forced garbage collection. */
async function heap(pg) {
  const c = pg.cdp ??= await pg.context().newCDPSession(pg);
  for (let i = 0; i < 2; i++) await c.send("HeapProfiler.collectGarbage");
  const h = await c.send("Runtime.getHeapUsage");
  return Math.round(h.usedSize / 1e6);
}
/** Resident memory of every Chrome process (page, GPU, workers), MB. */
const rss = () => {
  try { return Math.round(+execSync("ps -eo comm=,rss= | awk '$1 ~ /chrom|headless/ {s+=$2} END {print s+0}'").toString() / 1024); }
  catch { return NaN; }
};
const partJson = pg => pg.evaluate(() => JSON.stringify(window.__sv.model.store.doc));
const asmJson = pg => pg.evaluate(() => JSON.stringify(window.__sv.asm.doc));
const canUndo = pg => pg.evaluate(() => window.__sv.model.store.canUndo);
const canRedo = pg => pg.evaluate(() => window.__sv.model.store.canRedo);
/** Ctrl+Z / Ctrl+Y on the view, as a person presses them. */
async function key(pg, k) {
  const b = await pg.locator("#viewport canvas").first().boundingBox();
  await pg.mouse.move(b.x + b.width - 60, b.y + b.height - 60);
  await pg.keyboard.press(k);
}
/** Edits the extrude's depth: double-click its tree row, type, ✓. Returns ms from the click to the rebuilt model. */
async function editDepth(pg, v) {
  const t0 = Date.now();
  await pg.locator('#mc-tree .ft-row:not([data-id^="body:"])').filter({ hasText: "Extrude1" }).first().dblclick();
  await pg.waitForSelector('#mc-pm input[data-num="depth"]', { timeout: 20000 });
  await num(pg, "depth", v);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); else await pg.click('#mc-pm [data-k="ok"]');
  await idle(pg);
  await pg.waitForFunction(() => window.__sv.model.mode().kind === "none");
  return Date.now() - t0;
}

async function sectionA() {
  const { browser, pg } = await open("lw-a");
  await makeBlock(pg, 100, 60, 20);
  const h0 = await heap(pg), start = await partJson(pg), steps0 = await pg.evaluate(() => window.__sv.model.store.history(500).undo.length);
  const times = [], docs = [start];
  for (let i = 0; i < N; i++) {
    times.push(await editDepth(pg, 21 + (i % 40)));
    docs.push(await partJson(pg));
    if (i % 20 === 0) note(`A edit ${i + 1}: ${times.at(-1)} ms, heap ${await heap(pg)} MB`);
  }
  const vol = await pg.evaluate(() => window.__sv.model.last()?.props?.volume);
  check("A1", pg.errors.length === 0 && Math.abs(vol - 100 * 60 * (21 + ((N - 1) % 40))) < 1, `${N} edits rebuild`, { vol, errors: pg.errors.length }, await snap(pg, "a1"));
  const hA1 = await heap(pg);
  // undo every edit back, then redo every one
  const tu = Date.now();
  let back = 0;
  for (let i = 0; i < N; i++) { await key(pg, "Control+z"); await idle(pg); back++; }
  const undoMs = (Date.now() - tu) / N;
  const atStart = await partJson(pg);
  let fwd = 0;
  for (let i = 0; i < N; i++) { await key(pg, "Control+y"); await idle(pg); fwd++; }
  const atEnd = await partJson(pg);
  check("A2", atStart === start && atEnd === docs.at(-1), "undo all gives the document after the extrude, redo all the last one, byte for byte",
    { back, fwd, start: atStart === start, end: atEnd === docs.at(-1), undoMs: Math.round(undoMs) }, await snap(pg, "a2"));
  // past the history's depth: 230 edits from the start, then undo until Undo is off
  const more = 230 - N;
  for (let i = 0; i < more; i++) await editDepth(pg, 30 + (i % 7));
  let n = 0;
  while (await canUndo(pg) && n < 400) { await key(pg, "Control+z"); await idle(pg); n++; }
  const btn = await pg.evaluate(() => { const b = document.querySelector('#mc-quick [data-c="undo"]'); return b ? { off: b.disabled || b.getAttribute("aria-disabled") === "true", why: b.dataset.why ?? b.title } : null; });
  check("A3", n === 200 && btn?.off && !(await canUndo(pg)) && (await canRedo(pg)), "the last 200 steps come back, then Undo is off", { undone: n, steps0, btn }, await snap(pg, "a3"));
  const h1 = await heap(pg);
  check("A4", h1 - h0 < 60, "heap after the long session grows by less than 60 MB", { before: h0, afterEdits: hA1, after: h1, rss: rss() });
  const first = Math.min(...times.slice(0, 5)), last = Math.min(...times.slice(-5));
  check("A5", last <= first * 1.5, "an edit late in the session is no slower than 1.5 × an early one", { firstMs: first, lastMs: last });
  await finish(browser, pg);
}

async function sectionB() {
  if (!existsSync(PLATE)) { check("B0", false, "plate STEP present (node bench/run.mjs tests/fixtures/big/make-big.ts)", { PLATE }); return; }
  const { browser, pg } = await open("lw-b");
  await openFiles(pg, [PLATE]);
  await pg.waitForFunction(() => window.__sv.viewer.parts?.length > 0, null, { timeout: 300000 });
  await idle(pg);
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="part-model"]');
  await pg.waitForFunction(() => window.__sv.model.store?.doc?.features?.some(f => f.type === "import") && window.__sv.model.last(), null, { timeout: 300000 });
  await idle(pg);
  const size = (await partJson(pg)).length / 1e6;
  const h0 = await heap(pg);
  note(`B part document ${size.toFixed(1)} MB, heap ${h0} MB, rss ${rss()} MB`);
  // 50 edits of the part's own text: rename the import feature with F2 (a change that copies the whole document each time)
  const start = await partJson(pg), t0 = Date.now();
  const E = 50;
  for (let i = 0; i < E; i++) {
    const fid = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "import").id);
    await pg.locator(`#mc-tree .ft-row[data-id="${fid}"]`).click();
    await pg.keyboard.press("F2");
    const inp = pg.locator("#mc-tree input.ft-ren");
    await inp.fill(`Body ${i + 1}`); await inp.press("Enter");
    await idle(pg);
  }
  const editMs = (Date.now() - t0) / E;
  const names = await pg.evaluate(() => window.__sv.model.store.doc.features.map(f => f.name));
  check("B1", names.includes(`Body ${E}`) && pg.errors.length === 0, `${E} edits on a part holding a ${size.toFixed(1)} MB body`, { names, editMs: Math.round(editMs) }, await snap(pg, "b1"));
  const h1 = await heap(pg);
  const hist = await pg.evaluate(() => window.__sv.model.store.historySize());
  check("B2", h1 - h0 < 3 * size + 20 && hist.long < 1.5 * size * 1e6, "the edits keep one copy of the body, not one per step", { before: h0, after: h1, docMB: +size.toFixed(1), history: hist, rss: rss() });
  const tu = Date.now();
  for (let i = 0; i < E; i++) { await key(pg, "Control+z"); await idle(pg); }
  const undoMs = (Date.now() - tu) / E;
  const back = await partJson(pg);
  for (let i = 0; i < E; i++) { await key(pg, "Control+y"); await idle(pg); }
  const fwd = await pg.evaluate(() => window.__sv.model.store.doc.features.map(f => f.name));
  check("B3", back === start && fwd.includes(`Body ${E}`), "undo all and redo all on the imported part", { back: back === start, fwd: fwd.includes(`Body ${E}`), undoMs: Math.round(undoMs) }, await snap(pg, "b3"));
  check("B4", undoMs < 1500 && editMs < 3000, "edits and undos stay quick on a big body", { editMs: Math.round(editMs), undoMs: Math.round(undoMs) });
  await finish(browser, pg);
}

async function sectionC(file, id, moves) {
  const path = `${BIG}/${file}.mcadasm`;
  if (!existsSync(path)) { check(`${id}0`, false, `${file} present`, { path }); return; }
  const { browser, pg } = await open(`lw-${id.toLowerCase()}`, "&nolight");
  const t0 = Date.now();
  await openFiles(pg, [path]);
  await pg.waitForFunction(() => window.__sv.asm?.doc?.components?.length > 0 && window.__sv.viewer.parts?.length > 0, null, { timeout: 900000 });
  await idle(pg);
  const openMs = Date.now() - t0, comps = await pg.evaluate(() => window.__sv.asm.doc.components.length);
  const h0 = await heap(pg), start = await asmJson(pg);
  note(`${id} ${file}: ${comps} components open in ${openMs} ms, heap ${h0} MB, rss ${rss()} MB`);
  const ids = await pg.evaluate(() => window.__sv.asm.doc.components.slice(0, 400).map(c => c.id));
  const times = [];
  for (let i = 0; i < moves; i++) {
    const id_ = ids[(i * 7) % ids.length], row = pg.locator(`#asm-tree .ft-row[data-id="${id_}"]`);
    await row.scrollIntoViewIfNeeded();
    await row.hover();
    const s = Date.now();
    await row.locator('[data-a="hide"]').click();
    await idle(pg);
    times.push(Date.now() - s);
  }
  const hidden = await pg.evaluate(() => window.__sv.asm.doc.components.filter(c => c.hidden).length);
  check(`${id}1`, hidden > 0 && pg.errors.length === 0, `${moves} hide/show steps from the tree on ${comps} components`, { hidden, msEach: Math.round(times.reduce((a, b) => a + b, 0) / times.length) }, await snap(pg, `${id}1`));
  const last = await asmJson(pg), hEdits = await heap(pg);
  const tu = Date.now();
  for (let i = 0; i < moves; i++) { await key(pg, "Control+z"); await idle(pg); }
  const undoMs = (Date.now() - tu) / moves;
  const back = await asmJson(pg);
  for (let i = 0; i < moves; i++) { await key(pg, "Control+y"); await idle(pg); }
  const fwd = await asmJson(pg);
  check(`${id}3`, back === start && fwd === last, "undo all gives the opened assembly, redo all the last one", { back: back === start, fwd: fwd === last }, await snap(pg, `${id}3`));
  check(`${id}4`, undoMs < (comps > 1000 ? 8000 : 3000), "one undo takes less than 3 s (500) / 8 s (2000)", { undoMs: Math.round(undoMs) });
  const h1 = await heap(pg), hist = await pg.evaluate(() => window.__sv.asm.historySize());
  check(`${id}5`, h1 - h0 < 80, "heap after the session grows by less than 80 MB", { open: h0, afterEdits: hEdits, after: h1, history: hist, docMB: +(start.length / 1e6).toFixed(1), rss: rss() });
  await finish(browser, pg);
}

async function sectionE() {
  const { browser, pg } = await open("lw-e", "&nolight");
  await makeBlock(pg, 80, 40, 10);
  await editDepth(pg, 12);
  await openFiles(pg, [`${BIG}/big-a.mcadasm`]);
  await pg.waitForFunction(() => window.__sv.asm?.doc?.components?.length > 0, null, { timeout: 600000 });
  await idle(pg);
  await makeBlock(pg, 30, 30, 30);
  await editDepth(pg, 33);
  const tabs = await pg.$$eval("#doc-tabs [data-dt]", els => els.map(e => e.dataset.dt).filter(k => !k.startsWith("@")));
  const labels = {};
  const round = async () => {
    for (const k of tabs) {
      await pg.click(`#doc-tabs [data-dt="${k}"]`);
      await pg.waitForTimeout(400); await idle(pg);
      labels[k] ??= [];
      labels[k].push(await pg.evaluate(() => window.__sv.asm?.active ? `asm:${window.__sv.asm.doc.components.length}` : `part:${window.__sv.model.store.undoLabel}`));
    }
  };
  await round();
  const h0 = await heap(pg);
  for (let i = 0; i < 9; i++) await round();
  const same = Object.values(labels).every(l => l.every(x => x === l[0]));
  check("E1", tabs.length >= 3 && same, "each tab comes back with its own undo history after 30 switches", { tabs: tabs.length, labels: Object.fromEntries(Object.entries(labels).map(([k, v]) => [k, v[0]])) }, await snap(pg, "e1"));
  // the last part tab is live: its undo takes its own last edit only
  const depth = () => pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "extrude")?.depth?.v ?? window.__sv.model.store.doc.features.find(f => f.type === "extrude")?.depth);
  const d0 = await depth();
  await key(pg, "Control+z"); await idle(pg);
  const d1 = await depth();
  check("E2", JSON.stringify(d0) !== JSON.stringify(d1), "Undo in a tab undoes that tab's last step", { before: d0, after: d1 });
  const h1 = await heap(pg);
  check("E3", h1 - h0 < 40, "heap after 27 more switches grows by less than 40 MB", { first: h0, after: h1, rss: rss() });
  await finish(browser, pg);
}

async function sectionF() {
  const { browser, pg } = await open("lw-f", "&nolight");
  await makeBlock(pg, 60, 40, 10);
  for (let i = 0; i < 20; i++) await editDepth(pg, 11 + i);
  const pdirty = () => pg.evaluate(() => window.__sv.model.store.dirty);
  const saved = await saveModel(pg, `${OUT}/lw-saved`, "Long session");
  const p0 = await pdirty();
  await editDepth(pg, 55);
  const p1 = await pdirty();
  await key(pg, "Control+z"); await idle(pg);
  const p2 = await pdirty();
  check("F2", !p0 && p1 && !p2, "part: clean after save, dirty after an edit, clean again after undoing it", { saved: !!saved, after: [p0, p1, p2] }, await snap(pg, "f2"));
  // the same on an assembly after a long session of hides
  await openFiles(pg, [`${BIG}/big-a.mcadasm`]);
  await pg.waitForFunction(() => window.__sv.asm?.active && window.__sv.asm.doc?.components?.length > 0, null, { timeout: 600000 });
  await idle(pg);
  const adirty = () => pg.evaluate(() => window.__sv.asm.dirty);
  const a0 = await adirty();
  const id = await pg.evaluate(() => window.__sv.asm.doc.components[3].id), row = pg.locator(`#asm-tree .ft-row[data-id="${id}"]`);
  await row.scrollIntoViewIfNeeded(); await row.hover(); await row.locator('[data-a="hide"]').click(); await idle(pg);
  const a1 = await adirty();
  await key(pg, "Control+z"); await idle(pg);
  const a2 = await adirty();
  check("F2b", !a0 && a1 && !a2, "assembly: clean when opened, dirty after a hide, clean again after undoing it", { after: [a0, a1, a2] }, await snap(pg, "f2b"));
  await finish(browser, pg);
}

/** A component's row menu item, through a right-click on its tree row. */
async function compMenu(pg, id, item) {
  const row = pg.locator(`#asm-tree .ft-row[data-id="${id}"]`);
  await row.scrollIntoViewIfNeeded();
  await row.click({ button: "right" });
  await pg.locator("#asm-menu [role=menuitem]", { hasText: item }).first().click();
  await idle(pg);
}
/** The OS colour picker cannot be driven: answer it with a colour, as a person picking one would. */
const colourPicker = (pg, hex) => pg.evaluate(h => {
  const old = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== "color") return old.call(this);
    HTMLInputElement.prototype.click = old;
    this.value = h; this.dispatchEvent(new Event("change"));
  };
}, hex);
async function waitAsm(pg) {
  await pg.waitForFunction(() => window.__sv.asm?.active && window.__sv.asm.doc?.components?.length > 0 && window.__sv.viewer.parts?.length > 0, null, { timeout: 900000 });
  await idle(pg);
}

/** B5: a part made from STEP, saved, closed and opened again. */
async function sectionB5() {
  if (!existsSync(PLATE)) return;
  const { browser, pg } = await open("lw-b5");
  await openFiles(pg, [PLATE]);
  await pg.waitForFunction(() => window.__sv.viewer.parts?.length > 0, null, { timeout: 300000 });
  await idle(pg);
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="part-model"]');
  await pg.waitForFunction(() => window.__sv.model.store?.doc?.features?.some(f => f.type === "import") && window.__sv.model.last(), null, { timeout: 300000 });
  await idle(pg);
  for (let i = 0; i < 5; i++) {
    const fid = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "import").id);
    await pg.locator(`#mc-tree .ft-row[data-id="${fid}"]`).click();
    await pg.keyboard.press("F2");
    await pg.locator("#mc-tree input.ft-ren").fill(`Kept ${i}`); await pg.keyboard.press("Enter");
    await idle(pg);
  }
  const before = await partJson(pg), vol = await pg.evaluate(() => window.__sv.model.last().props.volume);
  const file = await saveModel(pg, `${OUT}/lw-saved`, "Imported plate");
  const clean = await pg.evaluate(() => !window.__sv.model.store.dirty);
  // Save as… names the part after its file: compare with the document as saved.
  const saved = await partJson(pg);
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="close-all"]');
  await pg.waitForTimeout(800);
  if (await pg.isVisible("dialog[open] [data-a=ok]")) await pg.click("dialog[open] [data-a=ok]");
  await pg.waitForFunction(() => !window.__sv.model.store || !window.__sv.modeller.active, null, { timeout: 30000 });
  await openFiles(pg, [file]);
  await pg.waitForFunction(() => window.__sv.modeller.active && window.__sv.model.last()?.props, null, { timeout: 300000 });
  await idle(pg);
  const after = await partJson(pg), vol2 = await pg.evaluate(() => window.__sv.model.last().props.volume);
  const st = await pg.evaluate(() => ({ undo: window.__sv.model.store.canUndo, dirty: window.__sv.model.store.dirty }));
  const strip = j => { const d = JSON.parse(j); for (const f of d.features) if (f.brep) f.brep = f.brep.length; return d; };
  const diffs = [];
  const walk = (a, b, path) => { if (JSON.stringify(a) === JSON.stringify(b)) return; if (a && b && typeof a === "object" && typeof b === "object") { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[k], b[k], `${path}.${k}`); } else diffs.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`); };
  walk(strip(saved), strip(after), "doc");
  const ba = JSON.parse(saved).features.map(f => f.brep).filter(Boolean), bb = JSON.parse(after).features.map(f => f.brep).filter(Boolean);
  const firstAt = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return i; return -1; };
  const at = firstAt(saved, after), bodiesSame = ba.length === bb.length && ba.every((x, i) => x === bb[i]);
  note(`B5 bodies equal: ${ba.every((x, i) => x === bb[i])}; first different character at ${at}: ${JSON.stringify(saved.slice(Math.max(0, at - 60), at + 60))} → ${JSON.stringify(after.slice(Math.max(0, at - 60), at + 60))}`);
  note(`B5 differences after reopening: ${diffs.slice(0, 8).join("; ") || "none"}`);
  const btn = await pg.evaluate(() => { const b = document.querySelector('#mc-quick [data-c="undo"]'); return b ? b.disabled || b.getAttribute("aria-disabled") === "true" : null; });
  // The file keeps its keys in its own order: compare values, and the bodies character for character.
  check("B5", clean && diffs.length === 0 && bodiesSame && Math.abs(vol2 - vol) < 1e-6 * vol && !st.undo && !st.dirty && btn,
    "save, close and reopen a part made from STEP: same document and volume, Undo off", { clean, same: diffs.length === 0 && bodiesSame, renamed: JSON.parse(saved).name, lens: [saved.length, after.length], vol: [vol, vol2], ...st, undoOff: btn }, await snap(pg, "b5"));
  await finish(browser, pg);
}

/** C2: colour, transparency and suppression from the tree, each one step, undone and redone. */
async function sectionC2() {
  const { browser, pg } = await open("lw-c2", "&nolight");
  await openFiles(pg, [`${BIG}/big-a.mcadasm`]);
  await waitAsm(pg);
  const start = await asmJson(pg);
  const ids = await pg.evaluate(() => window.__sv.asm.doc.components.slice(0, 60).map(c => c.id));
  let steps = 0;
  for (let i = 0; i < 10; i++) { await colourPicker(pg, i % 2 ? "#cc3322" : "#2255cc"); await compMenu(pg, ids[i], "Component colour"); steps++; }
  for (let i = 10; i < 20; i++) { await compMenu(pg, ids[i], "Suppress"); steps++; }
  for (let i = 20; i < 25; i++) { await compMenu(pg, ids[i], "Change transparency"); steps++; }
  const d = await pg.evaluate(() => { const c = window.__sv.asm.doc.components; return { col: c.filter(x => x.color).length, sup: c.filter(x => x.suppressed).length, op: c.filter(x => x.opacity !== undefined && x.opacity < 1).length }; });
  const shown = await pg.evaluate(() => window.__sv.viewer.parts.length);
  const last = await asmJson(pg);
  check("C2", d.col === 10 && d.sup === 10 && d.op === 5 && pg.errors.length === 0, "10 colours, 10 suppressions and 5 transparencies from the tree", { ...d, shown, errors: pg.errors.slice(0, 3) }, await snap(pg, "c2"));
  for (let i = 0; i < steps; i++) { await key(pg, "Control+z"); await idle(pg); }
  const back = await asmJson(pg);
  for (let i = 0; i < steps; i++) { await key(pg, "Control+y"); await idle(pg); }
  const fwd = await asmJson(pg);
  check("C2b", back === start && fwd === last, "each of the 25 is one undo step: undo all and redo all come back byte for byte", { back: back === start, fwd: fwd === last }, await snap(pg, "c2b"));
  await finish(browser, pg);
}

/** D: an assembly of imported STEP parts (Insert component), 40 steps, undo and redo, memory. */
async function sectionD() {
  const tf = "node_modules/occt-import-js/test/testfiles/cax-if";
  const files = ["as1-oc-214.stp", "dm1-oc-214.stp", "as1-tu-203.stp", "as1_pe_203.stp"].map(f => `${process.cwd()}/${tf}/${f}`);
  const { browser, pg } = await open("lw-d", "&nolight");
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]');
  await pg.waitForFunction(() => window.__sv.asm?.active && window.__sv.asm.doc);
  for (const f of files) {
    const n = await pg.evaluate(() => window.__sv.asm.doc.components.length);
    const fc = pg.waitForEvent("filechooser", { timeout: 20000 });
    await pg.click('#asm-tools [data-ac="insert"]');
    if (await pg.locator("#asm-menu [role=menuitem]", { hasText: "Browse" }).count()) await pg.locator("#asm-menu [role=menuitem]", { hasText: "Browse" }).click();
    await (await fc).setFiles(f);
    await pg.waitForFunction(k => window.__sv.asm.doc.components.length > k, n, { timeout: 300000 });
    // a click in the view places the component where it was inserted
    if (await pg.evaluate(() => !!window.__sv.asm.placing)) { const b = await pg.locator("#viewport canvas").first().boundingBox(); await pg.mouse.click(b.x + b.width / 2, b.y + b.height / 2); }
    await idle(pg);
  }
  await pg.waitForTimeout(1500); await idle(pg);
  const docMB = (await asmJson(pg)).length / 1e6, h0 = await heap(pg), start = await asmJson(pg);
  const ids = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.id));
  const parts = await pg.evaluate(() => Object.values(window.__sv.asm.doc.parts).filter(p => p.doc?.features?.some(f => f.type === "import")).length);
  note(`D ${ids.length} components of imported parts, document ${docMB.toFixed(2)} MB, heap ${h0} MB`);
  const N = 40;
  for (let i = 0; i < N; i++) {
    const id = ids[i % ids.length], row = pg.locator(`#asm-tree .ft-row[data-id="${id}"]`);
    await row.hover(); await row.locator('[data-a="hide"]').click(); await idle(pg);
  }
  check("D1", ids.length === files.length && parts === files.length && pg.errors.length === 0, `${N} steps on an assembly of ${files.length} imported STEP parts`, { comps: ids.length, imported: parts, errors: pg.errors.slice(0, 3) }, await snap(pg, "d1"));
  const h1 = await heap(pg), hist = await pg.evaluate(() => window.__sv.asm.historySize());
  check("D2", h1 - h0 < 3 * docMB + 20 && hist.long < 1.5 * docMB * 1e6, "the steps keep one copy of the imported bodies", { before: h0, after: h1, docMB: +docMB.toFixed(2), history: hist, rss: rss() });
  const last = await asmJson(pg);
  for (let i = 0; i < N; i++) { await key(pg, "Control+z"); await idle(pg); }
  const back = await asmJson(pg);
  for (let i = 0; i < N; i++) { await key(pg, "Control+y"); await idle(pg); }
  const fwd = await asmJson(pg);
  check("D3", back === start && fwd === last, "undo all and redo all on it, byte for byte", { back: back === start, fwd: fwd === last }, await snap(pg, "d3"));
  await finish(browser, pg);
}

/** F1: big-a saved after a session of hides, closed and opened from the saved file. F3: Close all asks for the unsaved part. */
async function sectionF13() {
  const { browser, pg } = await open("lw-f1", "&nolight");
  await openFiles(pg, [`${BIG}/big-a.mcadasm`]);
  await waitAsm(pg);
  const ids = await pg.evaluate(() => window.__sv.asm.doc.components.slice(0, 30).map(c => c.id));
  for (const id of ids.slice(0, 20)) { const row = pg.locator(`#asm-tree .ft-row[data-id="${id}"]`); await row.scrollIntoViewIfNeeded(); await row.hover(); await row.locator('[data-a="hide"]').click(); await idle(pg); }
  for (let i = 0; i < 5; i++) { await key(pg, "Control+z"); await idle(pg); }
  const want = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => [c.id, !!c.hidden, c.tf.map(x => +x.toFixed(6)).join()]));
  const file = await saveModel(pg, `${OUT}/lw-saved`, "Big A after a session");
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="close-all"]');
  await pg.waitForTimeout(800);
  const asked = await pg.isVisible("dialog[open] [data-a=ok]");
  if (asked) await pg.click("dialog[open] [data-a=ok]");
  await pg.waitForFunction(() => !window.__sv.asm?.active, null, { timeout: 60000 });
  await openFiles(pg, [file]);
  await waitAsm(pg);
  const got = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => [c.id, !!c.hidden, c.tf.map(x => +x.toFixed(6)).join()]));
  check("F1", JSON.stringify(got) === JSON.stringify(want) && !asked && pg.errors.length === 0, "the saved assembly opens with the same components, placements and hidden ones; closing it saved asked nothing",
    { comps: got.length, hidden: got.filter(x => x[1]).length, same: JSON.stringify(got) === JSON.stringify(want), asked, errors: pg.errors.slice(0, 3) }, await snap(pg, "f1"));
  // F3: one unsaved part beside the saved assembly
  await makeBlock(pg, 40, 30, 10);
  await editDepth(pg, 14);
  const tabs0 = await pg.$$eval("#doc-tabs [data-dt]", els => els.filter(e => !e.dataset.dt.startsWith("@")).length);
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="close-all"]');
  await pg.waitForSelector("dialog[open] [data-a=cancel]", { timeout: 15000 });
  const text = await pg.locator("dialog[open]").innerText();
  await snap(pg, "f3-ask");
  await pg.click("dialog[open] [data-a=cancel]");
  await pg.waitForTimeout(800); await idle(pg);
  const again = await pg.isVisible("dialog[open]");
  const tabs1 = await pg.$$eval("#doc-tabs [data-dt]", els => els.filter(e => !e.dataset.dt.startsWith("@")).length);
  const st = await pg.evaluate(() => ({ live: window.__sv.modeller.active, undo: window.__sv.model.store?.canUndo, label: window.__sv.model.store?.undoLabel, dirty: window.__sv.model.store?.dirty }));
  check("F3", /unsaved changes/.test(text) && !again && tabs1 >= 1 && st.live && st.undo && st.dirty, "Close all asks once for the unsaved part; Cancel keeps it open with its undo history",
    { text: text.split("\n")[0], tabs: [tabs0, tabs1], ...st }, await snap(pg, "f3"));
  await finish(browser, pg);
}

async function sectionG() {
  const { browser, pg } = await open("lw-g", "&nolight&nocache");
  const heaps = [], rs = [], times = [];
  for (let i = 0; i < 6; i++) {
    const t0 = Date.now();
    await openFiles(pg, [`${BIG}/big-a.mcadasm`]);
    await pg.waitForFunction(() => window.__sv.asm?.doc?.components?.length > 0 && window.__sv.viewer.parts?.length > 0, null, { timeout: 600000 });
    await idle(pg);
    times.push(Date.now() - t0);
    // close it with the tab's ✕ (nothing to save)
    await pg.locator("#doc-tabs [data-dtx]").last().click();
    await pg.waitForTimeout(800);
    if (await pg.isVisible("dialog[open] button")) await pg.keyboard.press("Escape");
    await idle(pg);
    heaps.push(await heap(pg)); rs.push(rss());
    note(`G round ${i + 1}: open ${times.at(-1)} ms, heap ${heaps.at(-1)} MB, rss ${rs.at(-1)} MB`);
  }
  check("G1", heaps.at(-1) - heaps[0] < 60, "heap after 6 opens and closes stays within 60 MB of the first", { heaps });
  check("G2", rs.at(-1) - rs[0] < 400, "browser memory stays within 400 MB of the first round", { rss: rs });
  check("G3", times.at(-1) <= times[1] * 1.5, "the sixth open is no slower than 1.5 × the second", { times }, await snap(pg, "g"));
  await finish(browser, pg);
}

try {
  if (ONLY.includes("A")) await sectionA();
  if (ONLY.includes("B")) await sectionB();
  if (ONLY.includes("5")) await sectionB5();
  if (ONLY.includes("2")) await sectionC2();
  if (ONLY.includes("D")) await sectionD();
  if (ONLY.includes("3")) await sectionF13();
  if (ONLY.includes("C")) { await sectionC("big-a", "C", 40); if (!process.env.NOBIG) await sectionC("big-b", "C6", 30); }
  if (ONLY.includes("E")) await sectionE();
  if (ONLY.includes("F")) await sectionF();
  if (ONLY.includes("G")) await sectionG();
} finally {
  const md = ["# Long work on big projects: results", "", `Run ${new Date().toISOString()}`, "",
    "| ID | Result | What | Detail |", "|---|---|---|---|",
    ...results.map(r => `| ${r.id} | ${r.ok ? "PASS" : "FAIL"} | ${r.what} | ${r.detail ? "`" + JSON.stringify(r.detail).replace(/\|/g, "/") + "`" : ""} |`),
    "", "## Notes", "", ...notes.map(n => "- " + n)];
  writeFileSync(`${OUT}/longwork.md`, md.join("\n") + "\n");
}
