// Long work on a big project (docs/long-work-tests.md): many edits, undo and redo all, big assemblies, tabs,
// open and close again, with the page's heap and the browser's memory measured as it goes. Every action is a real
// click or key on the packaged app; window.__sv is only read. ONLY = section letters (A, B, C, E, G),
// N = edits in A (default 120), BIG = folder of big-a/big-b, PLATE = the plate STEP of tests/fixtures/big/make-big.ts.
import { execSync } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { open, snap, check, idle, results, OUT, finish, makeBlock, openFiles, saveModel } from "./lib.mjs";
import { num } from "./funclib.mjs";

const ONLY = (process.env.ONLY ?? "ABCEFG").toUpperCase();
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
