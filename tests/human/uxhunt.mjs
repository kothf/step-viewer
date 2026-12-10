// CAD UX bug hunt over the whole command set (list: /mnt/project-files/tests/cad-ux-hunt.md).
// Every command on every command bar tab and flyout is run the way a person does, and the command contract checked:
// it opens something (or does one undoable thing), the status bar says what to do, the panel has the keyboard,
// Ctrl+Z inside it never undoes the document, one Esc puts everything back. Then right-clicks over the whole chrome
// (never the browser's menu), sketch tools and Esc, idle banners over the view, selection boxes without a clear.
// ONLY = section letters (P part commands, K sketch, S simulation, A assembly, D drawing, C right-clicks, B view),
// CMDS = command ids to run alone. Writes uxhunt.json + the usual PASS/FAIL lines.
import { writeFileSync, mkdirSync } from "node:fs";
import { open, snap, check, finish, idle, makeBlock, cmd, clickAt, screenOf, OUT } from "./lib.mjs";
import { commandContract, rightClickSweep, idleBanners, boxesWithoutClear, transient, hintText, silentDisabled } from "./uxhuntlib.mjs";

const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const on = k => !ONLY.length || ONLY.includes(k);
const CMDS = (process.env.CMDS ?? "").split(",").filter(Boolean);
const found = [];
const report = (id, what, r) => {
  check(id, r.issues.length === 0, what, r.issues.length ? r.issues : undefined);
  found.push({ id, what, ...r });
  for (const n of r.notes ?? []) console.log(`NOTE ${id}: ${n}`);
};
// Chrome a right-click lands on: the browser's menu must never come up there.
const CHROME = ["header", "#cm", "#cm-body button", "#mc-tree", ".ft-row", "#mc-pm", "#right", ".rp-tabs", ".status", "#doc-tabs", "#hud", "#navcube", "#left", "#sim-tree", "#sim-pm", "#asm-tree", "#asm-pm", ".drw-side", ".drw-cmds", "#mc-crumbs", "#readout"];

/** Every command button on the part's command bar tabs and in their ▾ flyouts, as [tab, id, label, how]. */
async function partCommands(pg, tabs) {
  const out = [];
  for (const tab of tabs) {
    if (!(await pg.$(`#cm-t-${tab}`))) continue;
    await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(150);
    const own = await pg.$$eval("#mc-tools [data-c]", es => es.filter(e => e.offsetParent && !e.disabled).map(e => [e.dataset.c, (e.querySelector(".mc-l") ?? e).textContent.trim()]));
    for (const [id, label] of own) out.push([tab, id, label, null]);
    for (const fly of await pg.$$eval("#mc-tools [data-fly]", es => es.filter(e => e.offsetParent).map(e => e.dataset.fly))) {
      await pg.click(`#mc-tools [data-fly="${fly}"]`); await pg.waitForTimeout(120);
      const items = await pg.$$eval("#mc-menu button[data-c], #mc-menu [role=menuitem]", es => es.filter(e => !e.disabled).map(e => [e.dataset.c ?? "", e.textContent.trim()]));
      for (const [id, label] of items) if (!out.some(o => o[1] === id && id)) out.push([tab, id, label, fly]);
      await pg.keyboard.press("Escape");
    }
  }
  return out;
}
async function runPart(pg, [tab, id, label, fly]) {
  await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(100);
  if (!fly) return pg.click(`#mc-tools [data-c="${id}"]`);
  await pg.click(`#mc-tools [data-fly="${fly}"]`); await pg.waitForTimeout(100);
  const item = id ? pg.locator(`#mc-menu [data-c="${id}"]`) : pg.locator("#mc-menu [role=menuitem]", { hasText: label });
  await item.first().click();
}

// ---------- P: part commands ----------
if (on("P") || on("C") || on("B")) {
  const { browser, pg } = await open("uxhunt-part");
  await makeBlock(pg);
  if (on("B")) {
    const ban = await idleBanners(pg);
    check("B1", ban.length === 0, "nothing written over the middle of the view while idle", ban.length ? ban : undefined, await snap(pg, "idle"));
  }
  if (on("P")) {
    // a face picked first: commands that take a face start from it, as people expect
    for (const tab of ["features", "surfaces", "sheetmetal", "weldments", "sketch", "evaluate"]) {
      if (!(await pg.$(`#cm-t-${tab}`))) continue;
      await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(150);
      const off = await silentDisabled(pg, "#cm-body");
      report(`P:${tab}:off`, `${tab} tab: every command that is off says why`, { label: tab, issues: off.map(o => `off without a reason: ${o}`) });
    }
    let cmds = await partCommands(pg, ["features", "surfaces", "sheetmetal", "weldments", "sketch"]);
    if (CMDS.length) cmds = cmds.filter(c => CMDS.includes(c[1]));
    console.log(`${cmds.length} part commands`);
    for (const c of cmds) {
      const r = await commandContract(pg, c[2], () => runPart(pg, c));
      report(`P:${c[0]}:${c[1] || c[2]}`, `${c[2]}: command contract`, r);
      if (r.issues.some(i => i.startsWith("Esc"))) await snap(pg, `left-${c[1] || c[2]}`.replace(/[^a-z0-9-]+/gi, "-"));
      // leave nothing behind for the next one
      for (let i = 0; i < 3; i++) await pg.keyboard.press("Escape");
      if (await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"))) {
        await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
        await idle(pg);
      }
    }
  }
  if (on("C")) {
    await cmd(pg, "Fillet");
    await pg.waitForTimeout(600);
    const r = await rightClickSweep(pg, CHROME);
    check("C1:part", r.bad.length === 0, `right-clicks on the part's chrome (${r.spots} places) never bring up the browser's menu`, r.bad.length ? r.bad : undefined);
    const nb = await boxesWithoutClear(pg);
    check("C2:part", nb.length === 0, "filled selection boxes can be cleared", nb.length ? nb : undefined);
    for (let i = 0; i < 3; i++) await pg.keyboard.press("Escape");
    const r2 = await rightClickSweep(pg, CHROME);
    check("C1:part-idle", r2.bad.length === 0, `right-clicks with no command open (${r2.spots} places) never bring up the browser's menu`, r2.bad.length ? r2.bad : undefined);
  }
  await finish(browser, pg);
}

// ---------- K: sketch tools ----------
if (on("K")) {
  const { browser, pg } = await open("uxhunt-sketch");
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  // something to work on: a rectangle
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-40, -25, 0]));
  await clickAt(pg, await screenOf(pg, [40, 25, 0]));
  await pg.keyboard.press("Escape");
  const tool = () => pg.evaluate(() => window.__sv.model.editor()?.tool ?? null);
  const sketching = () => pg.evaluate(() => document.getElementById("app").classList.contains("sketching"));
  const ids = [];
  await pg.click("#cm-t-sketch");
  for (const id of await pg.$$eval("#mc-tools [data-c^='sk:']", es => es.filter(e => e.offsetParent && !e.disabled).map(e => e.dataset.c))) ids.push([id, null]);
  for (const fly of await pg.$$eval("#mc-tools [data-fly]", es => es.filter(e => e.offsetParent).map(e => e.dataset.fly))) {
    await pg.click(`#mc-tools [data-fly="${fly}"]`); await pg.waitForTimeout(100);
    for (const id of await pg.$$eval("#mc-menu [data-c^='sk:']", es => es.filter(e => !e.disabled).map(e => e.dataset.c))) if (!ids.some(i => i[0] === id)) ids.push([id, fly]);
    await pg.keyboard.press("Escape");
  }
  console.log(`${ids.length} sketch tools`);
  for (const [id, fly] of ids) {
    const issues = [];
    const errs0 = pg.errors.length;
    if (fly) { await pg.click(`#mc-tools [data-fly="${fly}"]`); await pg.waitForTimeout(100); await pg.click(`#mc-menu [data-c="${id}"]`); }
    else await pg.click(`#mc-tools [data-c="${id}"]`);
    await pg.waitForTimeout(250);
    const t1 = await tool();
    const h = await hintText(pg);
    if (!h) issues.push("no status bar hint for the tool");
    await pg.mouse.move(700, 450); // the pointer over the sketch, as when drawing
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(150);
    const t2 = await tool();
    if (t1 && t1 !== "select" && t2 !== "select") issues.push(`Esc left the tool on (${t2})`);
    await pg.keyboard.press("Escape"); await pg.waitForTimeout(250);
    if (!(await sketching())) { issues.push("a second Esc left the sketch (Esc in Select only clears the selection)"); await cmd(pg, "Sketch").catch(() => {}); }
    const s = await transient(pg);
    if (s.overlays || s.menus || s.dialogs) issues.push(`left on screen: ${JSON.stringify(s)}`);
    for (const d of await pg.$$("dialog[open]")) await d.evaluate(x => x.close());
    if (pg.errors.length > errs0) issues.push(`page errors: ${pg.errors.slice(errs0, errs0 + 2).join(" | ").slice(0, 200)}`);
    report(`K:${id}`, `${id}: sketch tool contract`, { label: id, issues });
  }
  // right-click in the sketch: the sketch menu, never the browser's
  const r = await rightClickSweep(pg, [...CHROME, "#viewport canvas"]);
  check("C1:sketch", r.bad.length === 0, `right-clicks while sketching (${r.spots} places) never bring up the browser's menu`, r.bad.length ? r.bad : undefined);
  await finish(browser, pg);
}

// ---------- S: simulation commands ----------
if (on("S")) {
  const { browser, pg } = await open("uxhunt-sim");
  await makeBlock(pg);
  await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
  for (const mode of ["structural", "thermal", "flow"]) {
    await pg.click(`#sim-tools [data-s="mode-${mode}"]`).catch(() => {});
    await pg.waitForTimeout(400);
    // a study first: an item command with no study makes one, which is its own undo step
    const mk = { structural: "new", thermal: "newthermal", flow: "newflow" }[mode];
    await pg.click(`#sim-tools [data-s="${mk}"]`).catch(() => {});
    await pg.waitForTimeout(500);
    const list = [];
    for (const s of await pg.$$eval("#sim-tools [data-s]", es => es.filter(e => e.offsetParent && !e.disabled && !e.dataset.s.startsWith("mode-")).map(e => [e.dataset.s, e.textContent.trim()]))) list.push([...s, null]);
    for (const fly of await pg.$$eval("#sim-tools [data-fly]", es => es.filter(e => e.offsetParent).map(e => e.dataset.fly))) {
      await pg.click(`#sim-tools [data-fly="${fly}"]`); await pg.waitForTimeout(100);
      for (const s of await pg.$$eval("#mc-menu [data-s]", es => es.filter(e => !e.disabled).map(e => [e.dataset.s, e.textContent.trim()]))) if (!list.some(l => l[0] === s[0])) list.push([...s, fly]);
      await pg.keyboard.press("Escape");
    }
    for (const [s, label, fly] of list) {
      if (/^(solve|stop|report|newflow|newtunnel|new|newmodal|newthermal|fromthermal|tpkg)$/.test(s) && !CMDS.includes(s)) continue; // studies and solves: their own lists
      if (CMDS.length && !CMDS.includes(s)) continue;
      const r = await commandContract(pg, label, async () => {
        if (fly) { await pg.click(`#sim-tools [data-fly="${fly}"]`); await pg.waitForTimeout(100); await pg.click(`#mc-menu [data-s="${s}"]`); }
        else await pg.click(`#sim-tools [data-s="${s}"]`);
      }, { doc: pg2 => pg2.evaluate(() => JSON.stringify(window.__sv.model.store.doc.studies ?? [])) });
      // adding a study item without picks first is how studies are made: the panel must open
      report(`S:${mode}:${s}`, `${label}: command contract`, r);
      for (let i = 0; i < 3; i++) await pg.keyboard.press("Escape");
    }
  }
  const r = await rightClickSweep(pg, CHROME);
  check("C1:sim", r.bad.length === 0, `right-clicks on the Simulation tab (${r.spots} places) never bring up the browser's menu`, r.bad.length ? r.bad : undefined);
  await finish(browser, pg);
}

// ---------- A: assembly commands ----------
if (on("A")) {
  const { browser, pg } = await open("uxhunt-asm");
  await makeBlock(pg);
  await pg.click("#file-btn").then(() => pg.click('#file-menu [data-f="asm-part"]')).catch(async () => {
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]');
  });
  await idle(pg); await pg.waitForTimeout(800);
  // a second component (copy and paste the first), so the mate, pattern and check commands are on
  const c0 = await pg.evaluate(() => window.__sv.asm.doc?.components?.[0]?.id);
  await pg.click(`#asm-tree .ft-row[data-id="${c0}"]`).catch(() => {});
  await pg.keyboard.press("Control+c"); await pg.keyboard.press("Control+v");
  await idle(pg); await pg.waitForTimeout(800);
  const ids = await pg.$$eval("#asm-tools [data-ac]", es => es.filter(e => e.offsetParent && !e.disabled).map(e => [e.dataset.ac, e.textContent.trim()]));
  console.log(`${ids.length} assembly commands`);
  const asmDoc = p => p.evaluate(() => JSON.stringify(window.__sv.asm.doc ?? window.__sv.asm.store?.doc ?? ""));
  const asmUndo = p => p.evaluate(() => window.__sv.asm.undoStack?.length ?? window.__sv.asm.undo?.length ?? -1);
  for (const [ac, label] of ids) {
    if (/^(save|saveas|open)$/.test(ac)) continue;
    if (CMDS.length && !CMDS.includes(ac)) continue;
    const pane = ac === "motion" ? () => pg.click('#motion [data-mo="close"]') : null;
    const r = await commandContract(pg, label, () => pg.click(`#asm-tools [data-ac="${ac}"]`), { doc: asmDoc, undo: asmUndo, pane });
    report(`A:${ac}`, `${label}: command contract`, r);
    for (let i = 0; i < 3; i++) await pg.keyboard.press("Escape");
    for (const d of await pg.$$("dialog[open]")) await d.evaluate(x => x.close());
  }
  const r = await rightClickSweep(pg, [...CHROME, "#viewport canvas"]);
  check("C1:asm", r.bad.length === 0, `right-clicks in the assembly (${r.spots} places) never bring up the browser's menu`, r.bad.length ? r.bad : undefined);
  await finish(browser, pg);
}

// ---------- D: drawing ----------
if (on("D")) {
  const { browser, pg } = await open("uxhunt-drawing");
  await makeBlock(pg);
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-drawing"]');
  await pg.waitForTimeout(2500); await idle(pg);
  const r = await rightClickSweep(pg, [...CHROME, ".drw-sheet", ".drw-palette", ".drw-tree", ".drw-props", ".drw-cfoot", ".drw-status"]);
  check("C1:drawing", r.bad.length === 0, `right-clicks in the drawing (${r.spots} places) never bring up the browser's menu`, r.bad.length ? r.bad : undefined);
  await finish(browser, pg);
}

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/uxhunt.json`, JSON.stringify(found.filter(f => f.issues?.length), null, 1));
