// File safety (test list /mnt/project-files/tests/file-safety-tests.md). Real clicks and keys on the packaged app;
// window.__sv only read. Where the browser itself must fail (a full disk, a full local storage) the page's save
// dialog or storage is replaced, the way a test stands in for a broken disk.
//   S1 a part save that fails (disk full) says so plainly, keeps the work unsaved, the next save works
//   S2 the same for an assembly
//   S3 a drawing saves through the save dialog and saves in place the second time (no new download)
//   J1 a part left unsaved comes back after a reload, as unsaved
//   J2 an assembly left unsaved comes back after a reload
//   J3 when the browser has no room left to keep unsaved work, it says so once
//   C1 closing the window with an unsaved assembly or a parked unsaved part asks first
//   O1 files saved by 1.400.0, 1.600.0 and 1.700.0 open
//   B1 a cut file says it is damaged or incomplete and leaves the open document alone
import { writeFileSync, readFileSync, mkdirSync, existsSync } from "node:fs";
import { open, snap, check, makeBlock, openFiles, results, OUT, idle, } from "./lib.mjs";
const OLD = process.env.OLD || "/mnt/project-files/test-round-dec/exchange/old";
const ONLY = (process.env.ONLY || "").split(",").filter(Boolean);
const want = id => !ONLY.length || ONLY.some(o => id.startsWith(o));
const TMP = `${OUT}/filesafety-files`;
mkdirSync(TMP, { recursive: true });

const toasts = pg => pg.$$eval("#toasts .toast", t => t.map(x => ({ kind: x.dataset.kind, msg: x.querySelector(".msg")?.textContent ?? "" })));
const clearToasts = pg => pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
const fileMenu = async (pg, id) => { await pg.click("#file-btn"); await pg.waitForSelector(`#file-menu [data-f="${id}"]`); await pg.click(`#file-menu [data-f="${id}"]`); };
const RAW = /QuotaExceeded|DOMException|NotReadable|TypeError|undefined|\bat \w+ \(|JSON|position \d+/;
// A save dialog whose file cannot be written (`fail` = DOMException name) or one that writes into window.__written.
// The failure is read at write time, so a handle kept from the failed save works once the disk has room again.
const stubSave = (pg, fail) => pg.evaluate(fail => {
  window.__written = window.__written ?? []; window.__aborted = window.__aborted ?? 0; window.__fail = fail;
  window.showDirectoryPicker = undefined;
  window.showSaveFilePicker = async o => ({
    kind: "file", name: o.suggestedName,
    createWritable: async () => ({
      write: async b => { const fail = window.__fail; if (fail) throw new DOMException(fail === "QuotaExceededError" ? "The operation failed because the quota was exceeded." : "An operation that depends on state cached in an interface object was made but the state had changed since it was read from disk.", fail); window.__written.push({ name: o.suggestedName, size: b.size }); },
      close: async () => {}, abort: async () => { window.__aborted++; },
    }),
  });
}, fail);
const step = async (pg, id, fn) => { if (!want(id)) return; try { await fn(); } catch (e) { check(id, false, "step threw", { e: e.message.split("\n")[0] }, await snap(pg, `${id}-err`)); } };

// ---------- S: save failures ----------
{
  const { browser, pg } = await open("filesafety");
  await step(pg, "S1", async () => {
    await makeBlock(pg, 40, 30, 10);
    await stubSave(pg, "QuotaExceededError");
    await clearToasts(pg);
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(1500);
    const t1 = await toasts(pg);
    const dirty1 = await pg.evaluate(() => window.__sv.modeller.store.dirty);
    const aborted = await pg.evaluate(() => window.__aborted);
    const err = t1.find(x => x.kind === "error")?.msg ?? "";
    const img = await snap(pg, "S1-fail");
    check("S1a", /space/i.test(err) && /not changed/i.test(err) && !RAW.test(err), "a full disk: the message says there is no room and the file was not changed, with no technical words", { err }, img);
    check("S1b", dirty1, "the part is still unsaved after the failed save", { dirty1 });
    check("S1c", aborted > 0, "the half-written file is thrown away (abort)", { aborted });
    await stubSave(pg, null);
    await clearToasts(pg);
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(1500);
    const dirty2 = await pg.evaluate(() => window.__sv.modeller.store.dirty);
    const w = await pg.evaluate(() => window.__written);
    check("S1d", !dirty2 && w.length === 1 && w[0].size > 300, "the next save writes the file and the part is saved", { dirty2, w }, await snap(pg, "S1-ok"));
  });
  await step(pg, "S2", async () => {
    await fileMenu(pg, "asm-part");
    await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.viewer.parts.length > 0, null, { timeout: 90000 });
    await idle(pg); await pg.waitForTimeout(1500);
    await stubSave(pg, "InvalidStateError");
    await clearToasts(pg);
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(2000);
    const err = (await toasts(pg)).find(x => x.kind === "error")?.msg ?? "";
    const dirty = await pg.evaluate(() => window.__sv.asm.dirty);
    check("S2a", /not changed/i.test(err) && !RAW.test(err), "an assembly save that fails says the file was not changed, in plain words", { err }, await snap(pg, "S2-fail"));
    check("S2b", dirty, "the assembly is still unsaved", { dirty });
    await stubSave(pg, null);
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(2500);
    const after = await pg.evaluate(() => ({ dirty: window.__sv.asm.dirty, w: window.__written.map(x => x.name) }));
    check("S2c", !after.dirty && after.w.some(n => /\.mcadasm$/.test(n)), "the next save works", after);
  });
  await step(pg, "S3", async () => {
    await fileMenu(pg, "new-drawing");
    await pg.waitForFunction(() => document.getElementById("app").classList.contains("drawing"), null, { timeout: 60000 });
    await pg.waitForTimeout(2500);
    await stubSave(pg, null);
    const downloads = [];
    pg.on("download", d => downloads.push(d.suggestedFilename()));
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(3500);
    // change the drawing a little: Rename the sheet through F2 is enough to make it unsaved
    const first = await pg.evaluate(() => window.__written.filter(x => /\.mcaddrw$/.test(x.name)).length);
    await pg.click('[data-a="std3"]').catch(() => {});
    await pg.waitForTimeout(3000);
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(3500);
    const second = await pg.evaluate(() => window.__written.filter(x => /\.mcaddrw$/.test(x.name)).length);
    check("S3", first === 1 && second === 2 && !downloads.length, "a drawing saves into the file chosen in the save dialog, and in place the second time", { first, second, downloads }, await snap(pg, "S3"));
    await pg.keyboard.press("Escape");
  });
  await pg.close({ runBeforeUnload: false }).catch(() => {});
  if (pg.errors.length) check("S-errors", false, "no errors in the page", pg.errors.slice(0, 5));
  await browser.close();
}

// ---------- J: autosave and recovery; C: closing with unsaved work ----------
{
  const { browser, pg } = await open("filesafety");
  await step(pg, "J1", async () => {
    await makeBlock(pg, 50, 20, 7);
    await pg.waitForTimeout(2500);
    const id = await pg.evaluate(() => window.__sv.modeller.store.doc.id);
    await pg.reload();
    await pg.waitForFunction(() => window.__sv);
    await pg.waitForTimeout(1500);
    const card = await pg.$$eval("#mc-recover [data-rec]", b => b.map(x => x.textContent));
    const img = await snap(pg, "J1-card");
    check("J1a", card.some(c => /Part|Recover/.test(c)), "after a reload the start screen offers the unsaved part", { card }, img);
    await pg.click("#mc-recover [data-rec]");
    await idle(pg); await pg.waitForTimeout(1500);
    const st = await pg.evaluate(() => ({ id: window.__sv.modeller.store?.doc.id, dirty: window.__sv.modeller.store?.dirty, feats: window.__sv.modeller.store?.doc.features.length }));
    check("J1b", st.id === id && st.dirty && st.feats >= 2, "Recover opens the same part, unsaved", st, await snap(pg, "J1-back"));
  });
  await step(pg, "J2", async () => {
    await fileMenu(pg, "asm-part");
    await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.viewer.parts.length > 0, null, { timeout: 90000 });
    await idle(pg); await pg.waitForTimeout(2500);
    const name = await pg.evaluate(() => window.__sv.asm.doc.name);
    await pg.reload();
    await pg.waitForFunction(() => window.__sv);
    await pg.waitForTimeout(1500);
    const card = await pg.$$eval("#mc-recover [data-rec]", b => b.map(x => x.textContent));
    check("J2a", card.some(c => c.includes(name)), "after a reload the start screen offers the unsaved assembly", { card, name }, await snap(pg, "J2-card"));
    const i = card.findIndex(c => c.includes(name));
    if (i >= 0) {
      await pg.locator("#mc-recover [data-rec]").nth(i).click();
      await pg.waitForFunction(() => window.__sv.asm.doc, null, { timeout: 90000 }).catch(() => {});
      await idle(pg); await pg.waitForTimeout(1500);
      const st = await pg.evaluate(() => ({ name: window.__sv.asm.doc?.name, comps: window.__sv.asm.doc?.components.length, dirty: window.__sv.asm.dirty }));
      check("J2b", st.name === name && st.comps === 1 && st.dirty, "Recover opens the assembly with its component, unsaved", st, await snap(pg, "J2-back"));
    }
  });
  if (pg.errors.length) check("J-errors", false, "no errors in the page", pg.errors.slice(0, 5));
  await browser.close();
}
{
  const { browser, pg } = await open("filesafety");
  await step(pg, "J3", async () => {
    await makeBlock(pg, 30, 30, 5);
    await clearToasts(pg);
    // the browser's store for unsaved work is full
    // (the part's own entry goes first, so its next copy needs room the browser does not have)
    await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("mcad:journal:")) localStorage.removeItem(k); });
    await pg.evaluate(() => { const big = "x".repeat(1 << 20); try { for (let i = 0; i < 20; i++) localStorage.setItem(`fill:${i}`, big); } catch { /* full */ } let s = "x".repeat(1 << 16); for (let i = 0; i < 200; i++) { try { localStorage.setItem(`fill:s${i}`, s); } catch { s = s.slice(0, s.length >> 1); if (s.length < 16) break; } } });
    // an edit: undo and redo the extrude
    await pg.keyboard.press("Control+z"); await idle(pg);
    await pg.keyboard.press("Control+y"); await idle(pg);
    await pg.waitForTimeout(2500);
    const warn = (await toasts(pg)).filter(x => x.kind === "warn" || x.kind === "error").map(x => x.msg);
    check("J3", warn.some(m => /unsaved|room|space/i.test(m)), "with no room left to keep unsaved work the app says so", { warn }, await snap(pg, "J3"));
    await pg.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith("fill:")) localStorage.removeItem(k); });
  });
  await pg.close({ runBeforeUnload: false }).catch(() => {});
  await browser.close();
}

{
  const { browser, pg } = await open("filesafety");
  await step(pg, "C1", async () => {
    // an unsaved part sits in a tab behind an unsaved assembly
    await makeBlock(pg, 20, 20, 4);
    await fileMenu(pg, "asm-part");
    await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.viewer.parts.length > 0, null, { timeout: 90000 });
    await idle(pg); await pg.waitForTimeout(1500);
    const tabs = await pg.$$eval("#doc-tabs [data-dt]", t => t.length);
    let asked = false;
    pg.once("dialog", async d => { asked = d.type() === "beforeunload"; await d.dismiss(); });
    await pg.close({ runBeforeUnload: true });
    await new Promise(r => setTimeout(r, 1500));
    check("C1", asked, "closing the window with unsaved work in any tab asks first", { tabs, asked });
  });
  await browser.close().catch(() => {});
}

// ---------- O: old files; B: damaged files ----------
{
  const { browser, pg } = await open("filesafety");
  await step(pg, "O1", async () => {
    for (const f of ["block-1.400.0.mcadprt", "block-1.600.0.mcadprt", "block-1.700.0.mcadprt", "block-1.600.0.mcaddrw", "block-1.700.0.mcaddrw"]) {
      const p = `${OLD}/${f}`;
      if (!existsSync(p)) { check(`O1-${f}`, false, "fixture present", { p }); continue; }
      await clearToasts(pg);
      await openFiles(pg, [p]);
      await pg.waitForTimeout(f.endsWith("drw") ? 5000 : 2500);
      const st = await pg.evaluate(() => ({ drawing: document.getElementById("app").classList.contains("drawing"), feats: window.__sv.modeller.store?.doc.features.length ?? 0, views: window.__sv.drawing.current?.doc?.sheets?.[0]?.views.length ?? 0 }));
      const err = (await toasts(pg)).filter(x => x.kind === "error").map(x => x.msg);
      const ok = !err.length && (f.endsWith("drw") ? st.drawing : st.feats >= 2);
      check(`O1-${f}`, ok, `${f} opens`, { st, err }, await snap(pg, `O1-${f.replace(/\./g, "_")}`));
      if (st.drawing) { await pg.click('.drw-top [data-a="back"]').catch(() => {}); await pg.waitForTimeout(1500); }
    }
  });
  await step(pg, "B1", async () => {
    const good = readFileSync(`${OLD}/block-1.700.0.mcadprt`);
    const cut = `${TMP}/cut short.mcadprt`;
    writeFileSync(cut, good.subarray(0, Math.floor(good.length * 0.6)));
    const before = await pg.evaluate(() => window.__sv.modeller.store?.doc.id ?? null);
    await clearToasts(pg);
    await openFiles(pg, [cut]);
    await pg.waitForTimeout(1500);
    const err = (await toasts(pg)).filter(x => x.kind === "error").map(x => x.msg);
    const after = await pg.evaluate(() => window.__sv.modeller.store?.doc.id ?? null);
    check("B1", err.some(m => /damaged or incomplete/.test(m)) && !err.some(m => RAW.test(m.replace(/cut short\.mcadprt/, ""))) && before === after, "a cut file says it is damaged or incomplete; the open part stays", { err, before, after }, await snap(pg, "B1"));
  });
  if (pg.errors.length) check("O-errors", false, "no errors in the page", pg.errors.slice(0, 5));
  await pg.close({ runBeforeUnload: false }).catch(() => {});
  await browser.close();
}

writeFileSync(`${OUT}/filesafety.json`, JSON.stringify(results, null, 1));
console.log(results.map(r => `${r.ok ? "PASS" : "FAIL"} ${r.id} ${r.what}`).join("\n"));
process.exit(results.every(r => r.ok) ? 0 : 1);
