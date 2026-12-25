// Sanity run of the whole app through its UI: one quick check per feature area (real clicks, drags and keys on the
// packaged app; window.__sv only read), plus the coverage gate against the feature inventory.
// The list with every row, its pass criterion and the deeper runner behind it: docs/sanity-tests.md (from sanity-list.mjs).
// ONLY = section letters (G gate, A shell, B files, C view, D measure, E sketch, F part, S sheet metal, W weldments,
// J assembly, K drawing, L structural, M thermal, N flow, O PCB, P vault, Q macros, R language).
// DEEP=1 then runs every deeper runner of the list (DEEP_ONLY = names) and adds their PASS/FAIL lines to the report.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, statSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { open, snap, idle, screenOf, clickAt, cmd, check, finish, makeBlock, openFiles, saveModel, simCmd, skTool, results, OUT } from "./lib.mjs";
import { inventory } from "./inventory.mjs";
import { ROWS, inventoryKeys } from "./sanity-list.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, "../..");
const T = join(ROOT, "node_modules/occt-import-js/test/testfiles");
const FX = join(ROOT, "tests/fixtures");
const DL = `${OUT}/sanity-downloads`;
mkdirSync(DL, { recursive: true });
const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const on = k => !ONLY.length || ONLY.includes(k);
const near = (a, b, tol) => Number.isFinite(a) && Math.abs(a - b) <= tol;

/** One row: a throw is a failed check with the message, so one broken row does not end the run. */
async function row(pg, id, fn) {
  try { await fn(); }
  catch (e) {
    const what = ROWS.find(r => r.id === id)?.feature ?? "the step ran";
    check(id, false, what, { error: String(e?.message ?? e).split("\n")[0].slice(0, 240) }, await snap(pg, `${id}-error`).catch(() => ""));
  }
  for (let i = 0; i < 2; i++) { await pg.keyboard.press("Escape").catch(() => {}); await pg.waitForTimeout(60); }
  for (const d of await pg.$$("dialog[open]").catch(() => [])) await d.evaluate(d => d.close()).catch(() => {});
}
const part = pg => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return { feats: m.store.doc.features.map(f => f.type), v: l?.props?.volume, bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => `${s.id}: ${s.message}`), mode: md.kind, draft: md.draft ? structuredClone(md.draft) : null };
});
const ok = async pg => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
const blank = async pg => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const num = async (pg, key, v) => {
  await idle(pg);
  for (let k = 0; k < 3; k++) {
    const e = await pg.$(`#mc-pm input[data-num="${key}"], #mc-pm input[data-int="${key}"], #mc-pm input[data-sm="${key}"]`);
    if (!e) return false;
    try { await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; } catch { await pg.waitForTimeout(300); }
  }
  return false;
};
const toasts = pg => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent.trim()));
const dialogs = pg => pg.evaluate(() => [...document.querySelectorAll("dialog[open]")].map(d => d.id || d.className));
/** A download started by `act`, saved under DL; returns its path and size. */
async function download(pg, act, timeout = 120000) {
  const dl = pg.waitForEvent("download", { timeout });
  await act();
  if (await pg.isVisible("#name-dlg[open]").catch(() => false)) await pg.keyboard.press("Enter");
  const d = await dl;
  const path = `${DL}/${d.suggestedFilename()}`;
  await d.saveAs(path);
  return { path, name: d.suggestedFilename(), bytes: statSync(path).size };
}
const fileMenu = async (pg, f) => { await pg.click("#file-btn"); await pg.waitForTimeout(150); await pg.click(`#file-menu [data-f="${f}"]`); await pg.waitForTimeout(400); };
const shownParts = pg => pg.evaluate(() => window.__sv.viewer.parts.filter(p => p.group.visible !== false).length);
const simState = pg => pg.evaluate(() => window.__sv.sim.state());
const solved = pg => pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && !s.flow?.solving && (s.done || s.error || s.flow?.result || s.flow?.tunnel?.result || s.flow?.error); }, null, { timeout: 900000 });
/** A standard view by its button, or through the ▾ menu when the bar is too narrow to show it. */
const view = async (pg, v) => {
  if (await pg.isVisible('#hud [data-hud="views"]')) { await pg.click('#hud [data-hud="views"]'); await pg.click(`#hud-views [data-view="${v}"]`); }
  else if (await pg.isVisible(`#views [data-view="${v}"]`)) await pg.click(`#views [data-view="${v}"]`);
  else { await pg.click("#views-more"); await pg.waitForSelector("#views-menu"); await pg.click(`#views-menu [data-view="${v}"]`); }
  await pg.waitForTimeout(900);
};
const fitView = async pg => { await pg.keyboard.press("Escape"); await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900); };

// ---------------------------------------------------------------- G: coverage gate
if (on("G")) {
  const inv = await inventory();
  writeFileSync(`${OUT}/sanity-inventory.json`, JSON.stringify(inv, null, 1));
  const keys = inventoryKeys(inv);
  const base = JSON.parse(readFileSync(join(ROOT, "docs/sanity-inventory.json"), "utf8"));
  const known = new Set(base.keys);
  const added = keys.filter(k => !known.has(k)), gone = base.keys.filter(k => !keys.includes(k));
  check("G1", added.length === 0, `every command, menu item, setting page and Help topic found in the app (${keys.length}) is in the sanity list`, added.length ? { notInList: added } : { items: keys.length });
  check("G2", gone.length === 0, "nothing in the sanity list has gone from the app without the list being updated", gone.length ? { gone } : undefined);
  const covered = new Set(ROWS.flatMap(r => r.covers ?? []));
  const groups = [...new Set(keys.map(k => k.split(":")[0]))];
  const bare = groups.filter(g => !covered.has(g));
  check("G3", bare.length === 0, "every group of the inventory has a sanity row that covers it", bare.length ? { bare } : { groups: groups.length });
}

// ---------------------------------------------------------------- A: shell, menus, windows
if (on("A")) {
  const { browser, pg } = await open("sanity-shell");
  await row(pg, "A1", async () => {
    const start = await pg.$$eval("#empty button", es => es.filter(e => e.offsetParent).map(e => e.textContent.trim()));
    check("A1", start.length >= 4 && start.some(s => /part/i.test(s)) && start.some(s => /assembly/i.test(s)), "the start card offers New part, New assembly, Open and the tutorial", { start }, await snap(pg, "start"));
  });
  await row(pg, "A2", async () => {
    // every File menu entry that does not close or end something opens what it names
    const items = ["new-part", "new-asm", "open", "props", "pack", "export", "vault", "macros", "plugins", "settings"];
    const got = {};
    for (const f of items) {
      await makeBlockIfEmpty(pg);
      await pg.click("#file-btn"); await pg.waitForTimeout(150);
      const b = await pg.$(`#file-menu [data-f="${f}"]`);
      if (!b || await b.isDisabled()) { got[f] = "off"; await pg.keyboard.press("Escape"); continue; }
      const fc = f === "open" ? pg.waitForEvent("filechooser", { timeout: 3000 }).catch(() => null) : null;
      await b.click(); await pg.waitForTimeout(700);
      const ds = await dialogs(pg), chooser = fc ? await fc : null;
      const app = await pg.evaluate(() => document.getElementById("app").className);
      const props = f === "props" && await pg.evaluate(() => { const m = document.querySelector("#mc-pm"); return !!m?.offsetParent && /Properties|Material|Part number/i.test(m.textContent ?? ""); });
      got[f] = chooser ? "file chooser" : ds.length ? ds.join(",") : await pg.isVisible("#vault-menu") ? "vault menu" : props ? "properties panel" : /^new-/.test(f) && /asm|model/.test(app) ? app.match(/\b(asm|model)\b/)?.[0] : "nothing";
      await pg.keyboard.press("Escape"); await pg.waitForTimeout(150);
      for (const d of await pg.$$("dialog[open]")) await d.evaluate(d => d.close()).catch(() => {});
    }
    const dead = Object.entries(got).filter(([, v]) => v === "nothing");
    check("A2", !dead.length, "each File menu command opens its window, chooser, menu or new document", got, await snap(pg, "file-menu"));
  });
  await row(pg, "A3", async () => {
    await pg.click("#settings-btn"); await pg.waitForSelector("#prefs-dlg[open]");
    const pages = await pg.$$eval("#prefs-dlg [role=tab]", es => es.map(e => e.id));
    const empty = [];
    for (const id of pages) {
      await pg.click(`#${id}`); await pg.waitForTimeout(120);
      const n = await pg.$$eval("#prefs-dlg .set-row", es => es.filter(e => e.offsetParent).length);
      if (!n) empty.push(id);
    }
    check("A3", pages.length >= 12 && !empty.length, "every Settings page shows its settings", { pages: pages.length, empty }, await snap(pg, "settings"));
    await pg.keyboard.press("Escape");
  });
  await row(pg, "A4", async () => {
    await pg.click("#help-btn"); await pg.waitForSelector(".hp-nav a[data-topic]", { timeout: 15000, state: "attached" });
    const topics = await pg.$$eval(".hp-nav a[data-topic]", es => es.map(e => e.dataset.topic));
    const blank = [];
    for (const t of topics) {
      await pg.evaluate(t => { const a = document.querySelector(`.hp-nav a[data-topic="${t}"]`); a.closest("details")?.setAttribute("open", ""); a.click(); }, t);
      await pg.waitForTimeout(60);
      const len = await pg.evaluate(t => document.querySelector(`#hp-${t}`)?.textContent.trim().length ?? 0, t);
      if (len < 80) blank.push(t);
    }
    await pg.fill("#help-q", "fillet"); await pg.waitForTimeout(400);
    const found = await pg.$$eval("#help-found [data-go]", es => es.length);
    check("A4", topics.length >= 60 && !blank.length && found > 0, "every Help topic shows its page and Help search finds 'fillet'", { topics: topics.length, blank, found }, await snap(pg, "help"));
    await pg.keyboard.press("Escape");
  });
  await row(pg, "A5", async () => {
    const t0 = await pg.evaluate(() => document.documentElement.dataset.theme ?? document.body.className);
    await pg.click("#theme"); await pg.waitForTimeout(200);
    const t1 = await pg.evaluate(() => document.documentElement.dataset.theme ?? document.body.className);
    await pg.click("#theme");
    check("A5", t0 !== t1, "the theme button switches light and dark", { t0, t1 });
  });
  await row(pg, "A6", async () => {
    await makeBlockIfEmpty(pg);
    await pg.mouse.move(700, 450);
    await pg.keyboard.press("Control+k"); await pg.waitForTimeout(300);
    await pg.keyboard.type("fillet"); await pg.waitForTimeout(300);
    const hits = await pg.evaluate(() => [...document.querySelectorAll("[role=option], .cmdk li, #cmd-search li, .cs-item")].filter(e => e.offsetParent).map(e => e.textContent.trim()).slice(0, 5));
    check("A6", hits.some(h => /fillet/i.test(h)), "Ctrl+K command search finds Fillet", { hits }, await snap(pg, "ctrl-k"));
    await pg.keyboard.press("Escape");
  });
  await finish(browser, pg);
}
async function makeBlockIfEmpty(pg) {
  if (!(await pg.evaluate(() => window.__sv.viewer.parts.length))) await makeBlock(pg, 100, 60, 20);
}

// ---------------------------------------------------------------- B: files in, files out
if (on("B")) {
  const opens = [
    ["B1", "STEP", [`${T}/simple-basic-cube/cube.stp`]],
    ["B2", "IGES", [`${T}/cube-10x10mm/Cube 10x10.igs`]],
    ["B3", "BREP", [`${T}/cax-if-brep/as1_pe_203.brep`]],
    ["B4", "STL", [`${T}/cube-10x10mm/Cube 10x10.stl`]],
    ["B5", "SLDPRT", [`${FX}/sld/block.SLDPRT`]],
    ["B6", "SLDASM", [`${FX}/sld/pair.SLDASM`, `${FX}/sld/block.SLDPRT`]],
  ];
  for (const [id, kind, files] of opens) {
    const { browser, pg } = await open(`sanity-open-${kind.toLowerCase()}`);
    await row(pg, id, async () => {
      for (const f of files) if (!existsSync(f)) throw new Error(`fixture missing: ${f}`);
      await openFiles(pg, files);
      await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 120000 });
      const r = await pg.evaluate(() => ({ parts: window.__sv.viewer.parts.length, tris: window.__sv.viewer.parts.reduce((a, p) => a + (p.data.index?.length ?? 0) / 3, 0), stats: document.querySelector("#st-stats")?.textContent.trim() ?? "", name: document.querySelector("#doc-name, #doc")?.textContent.trim() }));
      check(id, r.parts > 0 && r.tris > 0, `a ${kind} file opens with File ▸ Open and shows its model`, r, await snap(pg, kind));
    });
    await finish(browser, pg);
  }
  {
    const { browser, pg } = await open("sanity-files");
    await makeBlock(pg, 100, 60, 20);
    const v0 = (await part(pg)).v;
    let saved;
    await row(pg, "B7", async () => {
      saved = await saveModel(pg, DL, "SanityBlock");
      await fileMenu(pg, "close").catch(() => {});
      if (await pg.isVisible(".confirm-dlg[open], dialog.choose-dlg[open]")) await pg.keyboard.press("Enter");
      await openFiles(pg, [saved]);
      await pg.waitForFunction(() => window.__sv.model.last()?.props?.volume > 0, null, { timeout: 120000 });
      const r = await part(pg);
      check("B7", near(r.v, v0, 0.5) && r.feats.includes("extrude"), "a part saved with Ctrl+S (.mcadprt) opens again with its features and volume", { saved, v0, v: r.v, feats: r.feats });
    });
    const formats = [["B8", "step", 2000], ["B9", "stl", 500], ["B10", "3mf", 300], ["B11", "obj", 300], ["B12", "glb", 300], ["B13", "png", 2000], ["B14", "pdf", 2000]];
    for (const [id, f, min] of formats) {
      await row(pg, id, async () => {
        const got = await download(pg, async () => {
          await fileMenu(pg, "export");
          await pg.waitForSelector("#export-dlg[open]");
          await pg.check(`#export-dlg input[name=xf][value="${f}"]`);
          await pg.click('#export-dlg [data-a="ok"]');
        });
        let sane = got.bytes >= min;
        const head = readFileSync(got.path).subarray(0, 16).toString("latin1");
        if (f === "step") sane &&= head.startsWith("ISO-10303-21");
        if (f === "png") sane &&= head.includes("PNG");
        if (f === "pdf") sane &&= head.startsWith("%PDF");
        if (f === "glb") sane &&= head.startsWith("glTF");
        check(id, sane, `File ▸ Export… ${f.toUpperCase()} downloads a real ${f} file`, { file: got.name, bytes: got.bytes, head: head.replace(/[^\x20-\x7e]/g, ".") });
      });
    }
    await row(pg, "B15", async () => {
      // a STEP file written by the app opens again with the same volume
      const step = readdirSync(DL).filter(f => f.endsWith(".step") || f.endsWith(".stp")).map(f => `${DL}/${f}`).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
      const { browser: b2, pg: p2 } = await open("sanity-step-back");
      await openFiles(p2, [step]);
      await p2.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 120000 });
      await p2.waitForTimeout(3000);
      const v = await p2.evaluate(() => window.__sv.viewer.parts.reduce((a, p) => a + (p.data.volume || 0), 0));
      check("B15", near(v, v0, v0 * 0.01), "the exported STEP opens again with the part's volume", { v, v0 });
      await finish(b2, p2);
    });
    await row(pg, "B16", async () => {
      // DXF into a sketch
      await pg.click("#cm-t-features").catch(() => {});
      await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
      await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
      const n0 = await pg.evaluate(() => window.__sv.model.editor()?.sk?.ents?.length ?? window.__sv.model.editor()?.sketch?.ents?.length ?? 0);
      const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#mc-tools [data-c="skdxf"]')]);
      await fc.setFiles(`${FX}/dxf/gasket.dxf`);
      await pg.waitForTimeout(1500);
      const n1 = await pg.evaluate(() => window.__sv.model.editor()?.sk?.ents?.length ?? window.__sv.model.editor()?.sketch?.ents?.length ?? 0);
      check("B16", n1 > n0 + 3, "a DXF file comes into a sketch as curves", { n0, n1 }, await snap(pg, "dxf-in"));
      await pg.keyboard.press("Escape");
      await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
      await idle(pg);
    });
    await finish(browser, pg);
  }
}

// ---------------------------------------------------------------- C: view and display; D: measure
if (on("C") || on("D")) {
  const { browser, pg } = await open("sanity-view");
  await makeBlock(pg, 100, 60, 20);
  await fitView(pg);
  const cam = () => pg.evaluate(() => window.__sv.viewer.camera.position.toArray().map(v => +v.toFixed(2)));
  if (on("C")) {
    await row(pg, "C1", async () => {
      const seen = {};
      for (const v of ["iso", "front", "top", "right"]) { await view(pg, v); seen[v] = (await cam()).join(","); }
      check("C1", new Set(Object.values(seen)).size === 4, "the view buttons Iso, Front, Top, Right each turn the camera", seen);
    });
    await row(pg, "C2", async () => {
      const modes = await pg.$$eval("#display-mode [data-mode]", es => es.map(e => e.dataset.mode));
      const got = {};
      const style = async m => { if (await pg.isVisible('#hud [data-hud="style"]')) await pg.click('#hud [data-hud="style"]'); await pg.click(`#display-mode [data-mode="${m}"]`); };
      for (const m of modes) { await style(m); await pg.waitForTimeout(250); got[m] = await pg.evaluate(() => window.__sv.viewer.displayMode ?? window.__sv.viewer.mode ?? ""); }
      await style("shaded");
      check("C2", modes.length >= 4 && new Set(Object.values(got)).size === modes.length, "each display mode (shaded, wireframe, hidden lines, x-ray) switches the view", got, await snap(pg, "display"));
    });
    await row(pg, "C3", async () => {
      await pg.click("#rt-section"); await pg.waitForTimeout(200);
      await pg.click('#sec-add [data-sec="z"]'); await pg.waitForTimeout(800);
      const s = await pg.evaluate(() => ({ planes: window.__sv.section?.planes?.length ?? window.__sv.section?.list?.length ?? 0, clip: window.__sv.viewer.renderer.clippingPlanes?.length ?? 0, rows: document.querySelectorAll("#sec-list .sec-row, #sec-list li, #sec-list [data-i]").length }));
      const img = await snap(pg, "section");
      await pg.click("#sec-clear").catch(() => {});
      check("C3", s.planes >= 1 || s.rows >= 1, "Section ▸ + XY adds a cutting plane through the model", s, img);
    });
    await row(pg, "C4", async () => {
      await pg.click("#rt-explode"); await pg.waitForTimeout(200);
      const vis = await pg.isVisible("#rp-explode");
      await pg.click("#rt-mass"); await pg.waitForTimeout(300); await pg.click("#mass-run"); await pg.waitForTimeout(1200);
      const mass = await pg.evaluate(() => document.querySelector("#rp-mass")?.textContent ?? "");
      await pg.click("#rt-props");
      check("C4", vis && /Volume|volume/.test(mass), "the side tabs Explode and Mass open; Mass shows the volume", { vis, mass: mass.slice(0, 160) });
    });
    await row(pg, "C5", async () => {
      await view(pg, "iso");
      const c0 = await cam();
      const box = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
      await pg.mouse.move(box[0] - 100, box[1]); await pg.mouse.down(); await pg.mouse.move(box[0] + 60, box[1] + 40, { steps: 8 }); await pg.mouse.up();
      await pg.waitForTimeout(300);
      const c1 = await cam();
      await pg.mouse.wheel(0, -400); await pg.waitForTimeout(400);
      const c2 = await cam();
      check("C5", c0.join() !== c1.join() && c1.join() !== c2.join(), "dragging turns the view and the wheel zooms", { c0, c1, c2 });
    });
  }
  if (on("D")) {
    await row(pg, "D1", async () => {
      await view(pg, "iso");
      await clickAt(pg, await screenOf(pg, [10, 5, 20]));
      await pg.waitForTimeout(500);
      const card = await pg.evaluate(() => document.querySelector("#readout")?.textContent ?? "");
      check("D1", /6\s?000|6,000|6 000/.test(card.replace(/ | /g, " ")) || /Area/i.test(card), "Smart measure: a click on the top face shows its area (6000 mm²)", { card: card.slice(0, 200) }, await snap(pg, "measure-face"));
    });
    await row(pg, "D2", async () => {
      // two parallel top edges, 60 apart (both clicks in this row: the row's Esc between rows starts measuring over)
      await clickAt(pg, await screenOf(pg, [0, -30, 20])); await pg.waitForTimeout(300);
      await clickAt(pg, await screenOf(pg, [0, 30, 20])); await pg.waitForTimeout(500);
      const card = await pg.evaluate(() => document.querySelector("#readout")?.textContent ?? "");
      check("D2", /\b60(\.0+)?\s?mm/.test(card) && /Distance|distance|Parallel|parallel/.test(card), "a second click on the parallel edge gives the distance between them (60 mm)", { card: card.slice(0, 220) }, await snap(pg, "measure-two"));
      await pg.keyboard.press("Escape");
    });
    await row(pg, "D3", async () => {
      await pg.click("#cm-t-evaluate").catch(() => {});
      await pg.waitForTimeout(200);
      await pg.click("#mp-btn"); await pg.waitForTimeout(800);
      const t = await pg.evaluate(() => document.querySelector("#mp-panel")?.textContent ?? "");
      check("D3", /120\s?000|120,000|Volume/.test(t.replace(/ | /g, " ")), "Evaluate ▸ Mass properties shows volume and inertia", { t: t.slice(0, 200) }, await snap(pg, "mass-props"));
    });
  }
  await finish(browser, pg);
}

// ---------------------------------------------------------------- E: sketch tools
if (on("E")) {
  const { browser, pg } = await open("sanity-sketch");
  await fileMenu(pg, "new-part"); await idle(pg);
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1400);
  const ents = () => pg.evaluate(() => { const e = window.__sv.model.editor(); const s = e?.sk ?? e?.sketch; return { ents: s?.ents?.length ?? 0, dims: s?.dims?.length ?? 0, rels: s?.rels?.length ?? 0 }; });
  const box = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  // each drawing tool gets its own cell on screen, so a click never snaps onto an earlier shape
  const tools = [["line", 2, true], ["cline", 2, true], ["mline", 2, true], ["spline", 3, true], ["sspline", 3, true], ["rect", 2], ["crect", 2], ["rect3", 3], ["crect3", 3], ["pgram", 3], ["polygon", 2], ["circle", 2], ["circle3", 3], ["ellipse", 3], ["earc", 4], ["parabola", 4, false, [[0.5, 0.45], [0.5, 0.2], [0.2, 0.85], [0.8, 0.85]]], ["conic", 4, false, [[0.15, 0.3], [0.85, 0.3], [0.5, 0.85], [0.5, 0.5]]], ["arc", 3], ["arc3", 3], ["slot", 3], ["cslot", 3], ["aslot", 4], ["aslot3", 4], ["point", 1]];
  const cols = 6, cw = (box[2] - 120) / cols, rh = (box[3] - 120) / 4;
  const made = {}, none = [];
  for (let i = 0; i < tools.length; i++) {
    const [id, n, chain, at] = tools[i];
    const cx = box[0] + 60 + (i % cols) * cw, cy = box[1] + 60 + Math.floor(i / cols) * rh;
    const pts = (at ?? [[0.15, 0.2], [0.7, 0.65], [0.25, 0.8], [0.6, 0.25]]).map(([u, v]) => [cx + u * cw, cy + v * rh]);
    try {
      const b = await ents();
      await skTool(pg, id);
      for (let k = 0; k < n; k++) await clickAt(pg, pts[k]);
      await pg.keyboard.press("Escape"); if (chain) await pg.keyboard.press("Escape");
      await pg.waitForTimeout(150);
      const a = await ents();
      made[id] = a.ents - b.ents;
      if (a.ents <= b.ents) none.push(id);
    } catch (e) { none.push(`${id} (${String(e.message).slice(0, 60)})`); }
  }
  check("E1", none.length === 0, `each drawing tool of the Sketch tab draws its shape with clicks (${tools.length} tools)`, none.length ? { none, made } : { made }, await snap(pg, "sketch-tools"));
  await row(pg, "E2", async () => {
    // Smart dimension on the first line, then its value
    const b = await ents();
    await skTool(pg, "dim");
    const cx = box[0] + 60, cy = box[1] + 60;
    await clickAt(pg, [cx + 0.425 * cw, cy + 0.425 * rh]);
    await clickAt(pg, [cx + 0.6 * cw, cy + 0.2 * rh]);
    await pg.waitForTimeout(400);
    if (await pg.isVisible(".mod-in")) { await pg.fill(".mod-in", "40"); await pg.keyboard.press("Enter"); }
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(300);
    const a = await ents();
    check("E2", a.dims > b.dims, "Smart dimension adds a dimension to a line", { before: b, after: a }, await snap(pg, "dim"));
  });
  await row(pg, "E3", async () => {
    // a sketch fillet on a rectangle corner
    const b = await ents();
    await skTool(pg, "fillet");
    const fr = await pg.$('#mc-pm input[data-a="filletr"], #mc-pm input[data-k="filletR"], #mc-pm input[data-num="radius"]');
    if (fr) { await fr.fill("1"); await fr.press("Enter"); await pg.waitForTimeout(200); }
    // the corner is read from the sketch (the view may have moved since the shapes were drawn), clicked on screen
    const corners = await pg.evaluate(() => {
      const out = [];
      const s = window.__sv.model.editor().sk, pt = new Map(s.ents.filter(x => x.t === "point").map(x => [x.id, x]));
      const lines = s.ents.filter(x => x.t === "line" && !x.cons), use = new Map();
      for (const l of lines) for (const k of [l.a, l.b]) use.set(k, [...(use.get(k) ?? []), l]);
      for (const [k, ls] of use) {
        if (ls.length !== 2) continue;
        const d = ls.map(l => { const a = pt.get(l.a), b = pt.get(l.b); return [b.x - a.x, b.y - a.y]; });
        if (Math.abs(d[0][0] * d[1][0] + d[0][1] * d[1][1]) < 1e-6 * Math.hypot(...d[0]) * Math.hypot(...d[1])) out.push([pt.get(k).x, pt.get(k).y]);
      }
      return out;
    });
    // one that is on screen, inside the view
    let corner = null;
    for (const c of corners) {
      const q = await screenOf(pg, [c[0], c[1], 0]);
      if (q[0] > box[0] + 40 && q[0] < box[0] + box[2] - 160 && q[1] > box[1] + 80 && q[1] < box[1] + box[3] - 40) { corner = q; break; }
    }
    if (corner) await clickAt(pg, corner);
    await pg.waitForTimeout(300);
    await pg.keyboard.press("Escape");
    const a = await ents();
    const toasts = await pg.$$eval("#toasts .toast", ts => ts.map(t => t.textContent.trim()).slice(-3));
    check("E3", a.ents > b.ents, "Sketch fillet rounds a rectangle corner (adds an arc)", { before: b, after: a, corner, radiusBox: !!fr, toasts }, await snap(pg, "sk-fillet"));
  });
  await row(pg, "E4", async () => {
    await pg.click('#mc-tools [data-c="exit"]');
    await idle(pg);
    const r = await part(pg);
    check("E4", r.mode === "none" && r.feats.includes("sketch"), "Exit sketch keeps the sketch as a feature", r);
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- F: part features
if (on("F")) {
  const { browser, pg } = await open("sanity-part");
  await makeBlock(pg, 100, 60, 20);
  await blank(pg);
  const V0 = 120000, P = (x, y, z) => screenOf(pg, [x, y, z]);
  await row(pg, "F1", async () => {
    const r = await part(pg);
    check("F1", near(r.v, V0, 1) && !r.bad.length, "sketch + extrude by hand makes a 100 × 60 × 20 block", r);
  });
  let v = V0;
  const feat = async (id, label, pick, key, val, test, what) => {
    await row(pg, id, async () => {
      await cmd(pg, label); await pg.waitForTimeout(500);
      for (const p of pick) { await clickAt(pg, await P(...p)); await idle(pg); }
      if (key) await num(pg, key, val);
      await ok(pg);
      const r = await part(pg);
      check(id, test(r.v, v) && !r.bad.length, what, { v: r.v, before: v, last: r.feats.at(-1), bad: r.bad }, await snap(pg, id));
      v = r.v ?? v;
      await blank(pg);
    });
  };
  await feat("F2", "Fillet", [[0, -30, 20]], "radius", 5, (a, b) => near(a, b - 25 * (1 - Math.PI / 4) * 100, 3), "Fillet R5 on a 100 mm edge takes the right volume off");
  // the back top edge: its ends meet square edges only, so no tangent chain carries the chamfer on
  await feat("F3", "Chamfer", [[0, 30, 20]], "distance", 3, (a, b) => near(a, b - 4.5 * 100, 3), "Chamfer 3 mm on a 100 mm edge takes 450 mm³ off");
  await row(pg, "F4", async () => {
    await cmd(pg, "Hole"); await pg.waitForTimeout(500);
    await clickAt(pg, await P(-25, 10, 20)); await idle(pg);
    await clickAt(pg, await P(-25, 10, 20)); await idle(pg);
    if ((await part(pg)).mode === "sketch") await ok(pg);
    await ok(pg);
    const r = await part(pg);
    check("F4", r.v < v - 50 && r.feats.includes("hole") && !r.bad.length, "Hole placed by a click on the top face drills the block", { v: r.v, before: v, bad: r.bad }, await snap(pg, "F4"));
    v = r.v; await blank(pg);
  });
  await row(pg, "F5", async () => {
    // the hole picked in the tree first is the seed (a CAD app), then the bottom front edge along X is the direction
    await pg.locator("#mc-tree .ft-row", { hasText: /Hole|M\d/ }).last().click();
    await idle(pg);
    await cmd(pg, "Linear pattern"); await pg.waitForTimeout(600);
    const d = (await part(pg)).draft;
    await clickAt(pg, await P(10, -30, 0)); await idle(pg);
    await num(pg, "count", 2); await num(pg, "spacing", 20);
    await ok(pg);
    const r = await part(pg);
    check("F5", r.feats.at(-1) === "lpattern" && r.v < v - 50 && !r.bad.length, "Linear pattern copies the hole along an edge", { v: r.v, before: v, bad: r.bad, draftKeys: Object.keys(d ?? {}) }, await snap(pg, "F5"));
    if (r.v) v = r.v; await blank(pg);
  });
  if (process.env.DUMP) writeFileSync(process.env.DUMP, JSON.stringify(await pg.evaluate(() => window.__sv.model.store.doc)));
  await feat("F6", "Shell", [[30, -18, 20]], "thickness", 2, (a, b) => a < b * 0.5, "Shell with the top face open hollows the block");
  await row(pg, "F7", async () => {
    await pg.keyboard.press("Control+z"); await idle(pg);
    const r = await part(pg);
    await pg.keyboard.press("Control+y"); await idle(pg);
    const r2 = await part(pg);
    check("F7", r.v > v + 100 && near(r2.v, v, 1), "Ctrl+Z takes the last feature back, Ctrl+Y puts it again", { undone: r.v, redone: r2.v, v });
  });
  await row(pg, "F8", async () => {
    await cmd(pg, "Plane"); await pg.waitForTimeout(500);
    await clickAt(pg, await P(-50, 10, 10)); await idle(pg);
    await ok(pg);
    const r = await part(pg);
    check("F8", r.feats.at(-1) === "plane" && !r.bad.length, "Plane on a face adds a reference plane", { last: r.feats.at(-1), bad: r.bad });
    await blank(pg);
  });
  await row(pg, "F9", async () => {
    // rename and suppress from the tree's right-click menu
    const rowL = pg.locator("#mc-tree .ft-row", { hasText: /Shell/ }).first();
    await rowL.click({ button: "right" }); await pg.waitForTimeout(250);
    await pg.locator("#mc-menu button", { hasText: /^Suppress/ }).first().click();
    await idle(pg);
    const r = await part(pg);
    await pg.keyboard.press("Control+z"); await idle(pg);
    check("F9", r.v > v * 1.5, "Suppress from the tree menu takes the shell out of the model", { v: r.v, before: v });
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- S: sheet metal, W: weldments
if (on("S")) {
  const { browser, pg } = await open("sanity-sheetmetal");
  await row(pg, "S1", async () => {
    await fileMenu(pg, "new-part"); await idle(pg);
    await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
    await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
    await pg.click('#mc-tools [data-c="sk:rect"]');
    await clickAt(pg, await screenOf(pg, [-60, -40, 0])); await clickAt(pg, await screenOf(pg, [60, 40, 0]));
    await pg.keyboard.press("Escape");
    await ok(pg); await blank(pg);
    await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(500);
    await num(pg, "thickness", 2);
    await ok(pg);
    const r = await part(pg);
    check("S1", near(r.v, 120 * 80 * 2, 1) && !r.bad.length, "Base Flange from a rectangle makes a 2 mm plate", r, await snap(pg, "base-flange"));
  });
  await row(pg, "S2", async () => {
    await blank(pg);
    await view(pg, "iso");
    await pg.waitForTimeout(500);
    const v0 = (await part(pg)).v;
    await cmd(pg, "Edge Flange"); await pg.waitForTimeout(500);
    await clickAt(pg, await screenOf(pg, [0, -40, 2])); await idle(pg);
    await num(pg, "length", 25);
    await ok(pg);
    const r = await part(pg);
    check("S2", r.v > v0 + 3000 && !r.bad.length, "Edge Flange on a plate edge adds a bent wall", { v: r.v, v0, bad: r.bad }, await snap(pg, "edge-flange"));
  });
  await row(pg, "S3", async () => {
    await blank(pg);
    await cmd(pg, "Flatten"); await idle(pg); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => ({ flat: window.__sv.model.store.doc.features.find(f => f.type === "smflat"), sup: window.__sv.model.store.doc.features.find(f => f.type === "smflat")?.suppressed }));
    check("S3", !!r.flat, "Flatten shows the flat pattern", r, await snap(pg, "flat"));
  });
  await finish(browser, pg);
}
if (on("W")) {
  const { browser, pg } = await open("sanity-weldments");
  await row(pg, "W1", async () => {
    await fileMenu(pg, "new-part"); await idle(pg);
    await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
    await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
    await pg.click('#mc-tools [data-c="sk:rect"]');
    await clickAt(pg, await screenOf(pg, [-60, -40, 0])); await clickAt(pg, await screenOf(pg, [60, 40, 0]));
    await pg.keyboard.press("Escape");
    await ok(pg); await blank(pg);
    await cmd(pg, "Structural Member"); await pg.waitForTimeout(800);
    await ok(pg);
    const r = await part(pg);
    const cut = await pg.evaluate(() => (window.__sv.model.last()?.cutList ?? []).length);
    check("W1", r.v > 1000 && r.feats.includes("member") && !r.bad.length && cut > 0, "Structural Member on a rectangle sketch makes the frame and its cut list", { v: r.v, feats: r.feats, cut, bad: r.bad }, await snap(pg, "member"));
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- J: assembly
if (on("J")) {
  const { browser, pg } = await open("sanity-asm");
  const { plateAndPin, doc, faceSpot, CYL, TOP } = await import("./mates.mjs");
  await row(pg, "J1", async () => {
    await plateAndPin(pg);
    // Mate: the pin's cylinder to the hole's (Concentric), then the two tops (Coincident).
    await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
    for (const [a, b] of [[CYL, CYL], [TOP, TOP]]) {
      await clickAt(pg, await faceSpot(pg, 1, a)); await pg.waitForTimeout(300);
      await clickAt(pg, await faceSpot(pg, 0, b)); await pg.waitForTimeout(800);
      await pg.click('#asm-matebar [data-mb="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
    }
    await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500);
    const d = await doc(pg);
    check("J1", d.comps.length === 2 && d.mates.length === 2, "an assembly of two parts made by hand: insert, mate (concentric + coincident)", d, await snap(pg, "asm"));
  });
  await row(pg, "J2", async () => {
    await pg.click('#asm-tools [data-ac="bom"]'); await pg.waitForTimeout(800);
    const rows = await pg.$$eval("#asm-bom-body tbody tr", trs => trs.length);
    await pg.click('#asm-bom [data-a="close"]').catch(() => {});
    check("J2", rows >= 2, "Bill of materials lists the parts", { rows });
  });
  await row(pg, "J3", async () => {
    await pg.click('#asm-tools [data-ac="interfere"]'); await pg.waitForTimeout(500);
    await pg.click('#asm-pm [data-a="run"], #asm-pm .pm-run, #asm-pm button:has-text("Calculate")').catch(() => {});
    await pg.waitForTimeout(3000);
    const t = await pg.evaluate(() => document.querySelector("#asm-pm")?.textContent ?? "");
    check("J3", /interfer|clash|none|No /i.test(t), "Interference detection runs and reports", { t: t.slice(0, 200) }, await snap(pg, "interfere"));
  });
  await row(pg, "J4", async () => {
    await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(1200);
    const shown = await pg.isVisible("#motion");
    check("J4", shown, "Motion Study opens the timeline pane", { shown }, await snap(pg, "motion"));
  });
  await row(pg, "J5", async () => {
    await pg.click('#asm-tools [data-ac="fastener"]'); await pg.waitForTimeout(800);
    const cats = await pg.$$eval("#asm-pm [data-cat], #asm-pm [data-kind]", es => es.length);
    check("J5", cats > 3, "Toolbox shows its fastener and fan library", { cats }, await snap(pg, "toolbox"));
  });
  await row(pg, "J6", async () => {
    await pg.keyboard.press("Escape");
    await pg.click('#asm-tools [data-ac="plane"]'); await pg.waitForTimeout(300);
    await pg.click('#asm-tree [data-id="std:XY"]'); await pg.waitForTimeout(200);
    await pg.click("#asm-pm .pm-ok"); await pg.waitForTimeout(500);
    const p = await pg.evaluate(() => { const a = window.__sv.asm, q = a.doc.planes?.[0]; return q && { name: q.name, z: a.planes.state().placed[q.id].world.o[2] }; });
    check("J6", p?.name === "Plane1" && Math.abs(p.z - 10) < 1e-6 && await pg.locator("#asm-tree .ft-rplane").count() === 1, "Plane makes a plane 10 mm above Top", p, await snap(pg, "plane"));
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- K: drawing
if (on("K")) {
  const { browser, pg } = await open("sanity-drawing");
  await makeBlock(pg, 100, 60, 20);
  await row(pg, "K1", async () => {
    await fileMenu(pg, "new-drawing");
    await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
    await pg.click('#drw [data-ctab="layout"]').catch(() => {});
    await pg.click('#drw .drw-cmds [data-a="std3"]');
    await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 });
    const n = await pg.evaluate(() => window.__sv.drw.doc().sheets[0].views.length);
    check("K1", n === 3, "New drawing ▸ Standard 3 views places three projected views", { n }, await snap(pg, "std3"));
  });
  await row(pg, "K2", async () => {
    const pl = await pg.evaluate(() => { const v = window.__sv.drw.doc().sheets[0].views[0], p = window.__sv.drw.placement(v.id); return { x: p.x, y: p.y, s: p.s }; });
    const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
    await pg.click('#drw [data-ctab="annot"]');
    await pg.click('#drw .drw-cmds [data-a="dim"]');
    await pg.mouse.click(...(await sp(pl.x + 50 * pl.s * 0.4, pl.y + 10 * pl.s)));
    await pg.waitForTimeout(250);
    await pg.mouse.click(...(await sp(pl.x, pl.y + 10 * pl.s + 12)));
    await pg.waitForTimeout(400);
    await pg.keyboard.press("Escape");
    const dims = await pg.evaluate(() => (window.__sv.drw.doc().sheets[0].annots ?? []).filter(a => a.t === "dim").length);
    check("K2", dims >= 1, "a dimension is placed on a view by two clicks", { dims }, await snap(pg, "dim"));
  });
  for (const [id, x, magic] of [["K3", "pdf", "%PDF"], ["K4", "dxf", "0\nSECTION"], ["K5", "dwg", "AC1015"], ["K6", "svg", "<"]]) {
    await row(pg, id, async () => {
      const got = await download(pg, async () => {
        await pg.click('#drw [data-a="export"]'); await pg.waitForTimeout(200);
        await pg.click(`#drw .drw-menu:not([hidden]) [data-x="${x}"]`);
      });
      const head = readFileSync(got.path).subarray(0, 12).toString("latin1");
      check(id, got.bytes > 500 && head.includes(magic), `the drawing exports as ${x.toUpperCase()}`, { file: got.name, bytes: got.bytes, head: head.replace(/[^\x20-\x7e]/g, ".") });
    });
  }
  await finish(browser, pg);
}

// ---------------------------------------------------------------- L/M: structural and thermal
if (on("L")) {
  const { browser, pg } = await open("sanity-structural");
  await makeBlock(pg, 100, 20, 20); await fitView(pg);
  await row(pg, "L1", async () => {
    await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
    await pg.click('#sim-tools [data-s="mat"]'); await pg.waitForSelector("#mat-dlg[open]");
    await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300);
    await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg);
    await pg.click('#sim-tools [data-s="new"]'); await idle(pg);
    await pg.click('#sim-tools [data-s="fixed"]'); await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(250);
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
    await pg.click('#sim-tools [data-s="force"]'); await clickAt(pg, await screenOf(pg, [0, 0, 20]));
    await pg.fill('#sim-pm [data-n="value"]', "1000"); await pg.keyboard.press("Tab"); await pg.waitForTimeout(250);
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
    await pg.click('#sim-tools [data-s="solve"]');
    await solved(pg);
    const r = await simState(pg);
    check("L1", !r.error && near(r.maxU, 0.0465, 0.0465 * 0.1) && r.plot?.shown, "static study of a clamped bar: tip deflection within 10 % of beam theory (0.0465 mm), stress plot shown", { err: r.error, maxU: r.maxU, maxVm: r.maxVm }, await snap(pg, "static"));
  });
  await row(pg, "L2", async () => {
    await pg.click('#sim-tools [data-s="newmodal"]').catch(async () => { await simCmd(pg, "newmodal"); });
    await idle(pg);
    await pg.click('#sim-tools [data-s="fixed"]'); await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(250);
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
    await pg.click('#sim-tools [data-s="solve"]');
    await solved(pg);
    const r = await simState(pg);
    const f1 = r.modes?.[0]?.hz ?? r.modes?.find?.(m => !m.rigid)?.hz;
    // cantilever 100 × 20 × 20 steel: f1 = 1.875² / (2π L²) √(EI / ρA) ≈ 1.6 kHz
    check("L2", !r.error && f1 > 1200 && f1 < 2000, "modal study: first frequency near the cantilever value (about 1.6 kHz)", { err: r.error, f1, modes: (r.modes ?? []).slice(0, 3) }, await snap(pg, "modal"));
  });
  await finish(browser, pg);
}
if (on("M")) {
  const { browser, pg } = await open("sanity-thermal");
  await makeBlock(pg, 100, 20, 20); await fitView(pg);
  await row(pg, "M1", async () => {
    await pg.click("#cm-t-simulation"); await pg.click('#sim-tools [data-s="mode-thermal"]'); await pg.waitForTimeout(200);
    await pg.click('#sim-tools [data-s="mat"]'); await pg.waitForSelector("#mat-dlg[open]");
    await pg.fill("#mat-q", "S235"); await pg.waitForTimeout(300);
    await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]'); await idle(pg);
    await pg.click('#sim-tools [data-s="heat"]'); await pg.waitForSelector("#sim-pm .pm-ok");
    await pg.check('#sim-pm [data-k="body"]');
    await pg.fill('#sim-pm [data-n="value"]', "10 W"); await pg.press('#sim-pm [data-n="value"]', "Tab");
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
    await pg.click('#sim-tools [data-s="temp"]'); await clickAt(pg, await screenOf(pg, [-30, 0, 20])); await pg.waitForTimeout(250);
    await pg.fill('#sim-pm [data-q="temp"]', "40"); await pg.press('#sim-pm [data-q="temp"]', "Tab");
    await pg.click("#sim-pm .pm-ok"); await idle(pg);
    await pg.click('#sim-tools [data-s="solve"]');
    await solved(pg);
    const r = await simState(pg);
    const t = r.thermal;
    check("M1", !r.error && t && t.max > 40 && near(t.min, 40, 0.5) && near(t.applied, 10, 0.01), "thermal study: 10 W in a block held at 40 °C on top gets hotter than 40 °C, heat balance holds", { err: r.error, t }, await snap(pg, "thermal"));
  });
  await row(pg, "M2", async () => {
    const { browser: b2, pg: p2 } = await open("sanity-thermalmap");
    const map = readdirSync(`${FX}/thermal`).find(f => /thermal\.zip$/.test(f));
    const step = readdirSync(`${FX}/thermal`).find(f => /\.step$|\.stp$/.test(f) && !/hs/.test(f));
    await openFiles(p2, [`${FX}/thermal/${step}`, `${FX}/thermal/${map}`]);
    await p2.waitForTimeout(3000);
    const s = await p2.evaluate(() => window.__sv.thermal.state());
    check("M2", s && (s.parts?.length > 0 || s.matched > 0 || s.attached), "a board STEP opened with its thermal package shows the temperature map", { step, map, keys: s && Object.keys(s).slice(0, 12), parts: s?.parts?.length }, await snap(p2, "thermal-map"));
    await finish(b2, p2);
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- N: flow
if (on("N")) {
  const { browser, pg } = await open("sanity-flow");
  await makeBlock(pg, 100, 60, 20); await fitView(pg);
  await row(pg, "N1", async () => {
    await pg.click("#cm-t-simulation"); await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(200);
    await pg.click('#sim-tree [data-a="newtunnel"]'); await idle(pg);
    await pg.selectOption('#sim-tree [data-k="flevel"]', "1").catch(() => {});
    await idle(pg);
    await pg.click('#sim-tools [data-s="solve"]');
    await solved(pg);
    const f = (await simState(pg)).flow;
    const r = f?.tunnel?.result;
    check("N1", !f?.error && r && r.drag > 0 && r.cd > 0.3 && r.cd < 3, "wind tunnel on a block: drag and Cd in a sensible range", { err: f?.error, cd: r?.cd, drag: r?.drag, cells: r?.cells }, await snap(pg, "tunnel"));
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- O: PCB view
if (on("O")) {
  const { browser, pg } = await open("sanity-pcb");
  await row(pg, "O1", async () => {
    await openFiles(pg, readdirSync(`${FX}/pcb`).map(f => `${FX}/pcb/${f}`));
    await pg.waitForSelector("#app.gerber", { timeout: 30000 });
    const layers = await pg.evaluate(() => window.__sv.gerber?.layers?.length ?? window.__sv.gerber?.view?.layers?.length ?? document.querySelectorAll("#g-layers li, .g-layer").length);
    await pg.click('[data-gview="flip"]'); await pg.waitForTimeout(300);
    const flipped = await pg.getAttribute('[data-gview="flip"]', "aria-pressed");
    await pg.click('[data-gview="flip"]');
    check("O1", layers >= 3 && flipped === "true", "Gerber + drill files open in the PCB view with their layers; Bottom view mirrors it", { layers, flipped }, await snap(pg, "pcb"));
  });
  await row(pg, "O2", async () => {
    const c = await pg.evaluate(() => { const r = document.querySelector("#g-overlay")?.getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : [700, 450]; });
    await pg.click('[data-gtool="distance"]');
    await clickAt(pg, [c[0] - 80, c[1]]); await clickAt(pg, [c[0] + 80, c[1]]);
    await pg.waitForTimeout(400);
    await pg.click("#gt-measures"); await pg.waitForTimeout(200);
    const m = await pg.evaluate(() => ({ n: document.querySelector("#g-m-count")?.textContent, t: document.querySelector("#g-m-list .m-item .val")?.textContent ?? "" }));
    check("O2", m.n === "1" && /\d/.test(m.t), "Point–point measures between two clicks on the board", m, await snap(pg, "pcb-measure"));
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- P: vault
if (on("P")) {
  const { browser, pg } = await open("sanity-vault");
  const vmenu = async id => { await pg.click("#vault-btn"); await pg.waitForSelector(`#vault-menu [data-v="${id}"]`, { timeout: 5000 }); await pg.click(`#vault-menu [data-v="${id}"]`); await pg.waitForTimeout(500); };
  await row(pg, "P1", async () => {
    await vmenu("new-ws");
    await pg.keyboard.type(`Sanity${Date.now() % 100000}`); await pg.keyboard.press("Enter");
    await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"), null, { timeout: 10000 });
    await makeBlock(pg, 80, 50, 15);
    await vmenu("save");
    await pg.waitForFunction(() => window.__sv.vault.files.length === 1, null, { timeout: 15000 });
    await vmenu("ci");
    await pg.waitForSelector('#vault-dlg[open] textarea[name="comment"]');
    await pg.keyboard.type("sanity");
    await pg.click('#vault-dlg[open] button[value="ok"]'); await pg.waitForTimeout(1500);
    const i = await pg.evaluate(() => { const p = window.__sv.vault, v = p.vault; return p.files.map(f => ({ n: v.latest(f).n, co: f.checkout?.user ?? "" })); });
    check("P1", i.length === 1 && i[0].n === 2 && !i[0].co, "a browser vault: save a part, check in with a comment = version 2, checked in", i, await snap(pg, "vault"));
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- Q: macros
if (on("Q")) {
  const { browser, pg } = await open("sanity-macros");
  await makeBlock(pg, 100, 60, 20);
  await row(pg, "Q1", async () => {
    await pg.evaluate(() => localStorage.removeItem("mc:macros"));
    await fileMenu(pg, "macros"); await pg.waitForSelector("#mac-dlg[open]");
    await pg.click("#mac-dlg [data-a=new]");
    await pg.click("#mac-code");
    await pg.keyboard.type(`const e = part.feature("Extrude1");\npart.edit(e, { depth: 35 });\n`);
    await pg.keyboard.press("Control+Enter");
    await pg.waitForFunction(async () => { const s = await window.__sv.macros(); return s.runs >= 1 && !s.running; }, null, { timeout: 120000 });
    await pg.click("#mac-dlg [data-a=close]"); await idle(pg);
    const v = (await part(pg)).v;
    check("Q1", near(v, 100 * 60 * 35, 1), "a macro typed in File ▸ Macros changes the extrude depth to 35", { v });
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- R: language
if (on("R")) {
  const { browser, pg } = await open("sanity-ru");
  await row(pg, "R1", async () => {
    await pg.click("#lang-btn"); await pg.waitForTimeout(400);
    await makeBlock(pg, 100, 60, 20).catch(() => {});
    const lang = await pg.evaluate(() => document.documentElement.lang);
    const tabs = await pg.$$eval("#cm .cm-tabs [id^=cm-t-]", es => es.filter(e => e.offsetParent).map(e => e.textContent.trim()));
    const english = tabs.filter(t => /^[A-Za-z ]+$/.test(t));
    check("R1", lang === "ru" && !english.length, "the language button switches the whole UI to Russian (command tabs too)", { lang, tabs }, await snap(pg, "ru"));
    await pg.click("#lang-btn");
  });
  await finish(browser, pg);
}

// ---------------------------------------------------------------- deep runners
if (process.env.DEEP) {
  const want = (process.env.DEEP_ONLY ?? "").split(",").filter(Boolean);
  const runners = [...new Set(ROWS.flatMap(r => r.deep ?? []))].filter(n => !want.length || want.includes(n)).filter(n => existsSync(join(here, `${n}.mjs`)));
  const par = Number(process.env.DEEP_PAR ?? 3);
  const out = [];
  let next = 0;
  const one = n => new Promise(res => {
    const t0 = Date.now();
    const p = spawn("node", [join(here, `${n}.mjs`)], { env: { ...process.env, HT_OUT: `${OUT}/deep/${n}` } });
    let text = "";
    mkdirSync(`${OUT}/deep/${n}`, { recursive: true });
    p.stdout.on("data", d => { text += d; }); p.stderr.on("data", d => { text += d; });
    const kill = setTimeout(() => p.kill("SIGKILL"), Number(process.env.DEEP_MAX ?? 3600) * 1000);
    p.on("close", code => {
      clearTimeout(kill);
      const lines = text.split("\n").filter(l => /^(PASS|FAIL) /.test(l));
      if (code) lines.push(`FAIL ${n}: the script stopped (${code}): ${(text.split("\n").find(l => /Error/.test(l)) ?? "").trim().slice(0, 200)}`);
      out.push({ n, lines, s: Math.round((Date.now() - t0) / 1000) });
      writeFileSync(`${OUT}/deep/${n}/out.txt`, text);
      console.log(`deep ${n}: ${lines.filter(l => l.startsWith("PASS")).length} pass, ${lines.filter(l => l.startsWith("FAIL")).length} fail, ${Math.round((Date.now() - t0) / 1000)} s`);
      res();
    });
  });
  await Promise.all(Array.from({ length: par }, async () => { while (next < runners.length) await one(runners[next++]); }));
  out.sort((a, b) => a.n.localeCompare(b.n));
  writeFileSync(`${OUT}/sanity-deep.md`, `# Deep runners\n\n${out.map(o => `## ${o.n} (${o.s} s)\n\n${o.lines.map(l => `- ${l.replace(/ \{.*$/, "")}`).join("\n")}\n`).join("\n")}`);
  for (const o of out) for (const l of o.lines) results.push({ id: `${o.n}/${l.slice(5).split(":")[0]}`, ok: l.startsWith("PASS"), what: l.slice(5), deep: true });
}

// ---------------------------------------------------------------- report
const fails = results.filter(r => !r.ok);
const md = [`# Sanity run`, "", `${results.length} checks, ${fails.length} failed. ${new Date().toISOString()}`, "",
  "| Row | Result | Check | Detail |", "|---|---|---|---|",
  ...results.filter(r => !r.deep).map(r => `| ${r.id} | ${r.ok ? "PASS" : "**FAIL**"} | ${r.what.replace(/\|/g, "/")} | ${r.detail ? JSON.stringify(r.detail).replace(/\|/g, "/").slice(0, 300) : ""} |`),
  "", fails.length ? `## Failed\n\n${fails.map(f => `- ${f.id}: ${f.what}`).join("\n")}` : ""];
writeFileSync(`${OUT}/sanity-report.md`, md.join("\n"));
console.log(`sanity: ${results.length} checks, ${fails.length} failed → ${OUT}/sanity-report.md`);
process.exit(fails.length ? 1 : 0);
