// What each Help picture shows. A scene opens the app, does the steps a person would and saves stills or
// moving pictures through media.mjs. Only public models are used (occt test files, our PCB fixtures, parts the
// scene models itself), since the pictures are committed.
import { join, dirname } from "node:path";
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateRawSync, crc32 } from "node:zlib";
import { fileURLToPath } from "node:url";
import { openApp, openFiles, still, anim, badge, unbadge, rect, idle, screenOf } from "./media.mjs";
import { cmd, skTool, clickAt, makeBlock, simCmd } from "../human/lib.mjs";
import { plateAndPin, faceSpot, CYL, TOP } from "../human/mates.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
const OCCT = join(ROOT, "node_modules/occt-import-js/test/testfiles");
const AS1 = join(OCCT, "cax-if/as1-oc-214.stp");
const PCB = ["board-Edge_Cuts.gbr", "board-F_Cu.gbr", "board-NPTH.drl", "board-PTH.drl"].map(f => join(ROOT, "tests/fixtures/pcb", f));
const VIEW = { x: 270, y: 120, width: 710, height: 622 }; // the 3D view at 1280 × 800 with both side panels

/** Runs `fn(pg)` on a fresh app and closes it whatever happens. */
async function withApp(fn, query = "", lang = "en") {
  const pg = await openApp(query, lang);
  try { await fn(pg); } finally { await pg.browser_.close(); }
}
const as1 = async pg => { await openFiles(pg, [AS1]); await pg.waitForTimeout(1500); };


// ---- part modelling helpers: real clicks, as in tests/human ----
const PART_VIEW = { x: 0, y: 0, width: 1280, height: 800 };
/** File ▸ New part. */
async function newPart(pg) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg); await pg.waitForTimeout(600);
}
/** Sketch on Top, through `rec` when given (so the clicks are in the picture). */
async function sketchTop(pg, rec) {
  const click = async sel => { if (rec) { const r = await rect(pg, sel); await rec.click(r.x + r.width / 2, r.y + r.height / 2, 4); } else await pg.click(sel); };
  await pg.click("#cm-t-features").catch(() => {});
  await click('#mc-tools [data-c="sketch"]');
  await pg.waitForTimeout(400);
  const top = pg.getByRole("button", { name: "Top (XY)" }).last();
  if (rec) { const b = await top.boundingBox(); await rec.click(b.x + b.width / 2, b.y + b.height / 2, 3); } else await top.click();
  await pg.waitForTimeout(1300);
  if (rec) await rec.frame(3);
}
const P = (pg, x, y, z = 0) => screenOf(pg, [x, y, z]);
/** A w × h rectangle centred on the origin, by its two corners. */
async function rectangle(pg, w, h, rec) {
  await pg.click('#mc-tools [data-c="sk:rect"]');
  const a = await P(pg, -w / 2, -h / 2), b = await P(pg, w / 2, h / 2);
  if (rec) { await rec.click(a[0], a[1], 2); await rec.click(b[0], b[1], 4); }
  else { await pg.mouse.click(a[0], a[1]); await pg.waitForTimeout(120); await pg.mouse.click(b[0], b[1]); await pg.waitForTimeout(120); }
  await pg.keyboard.press("Escape");
}
/** Extrudes the open sketch by `depth` typed in the panel, then ✓. */
async function extrude(pg, depth) {
  await pg.click('#mc-tools [data-c="extrude"]');
  await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill(String(depth)); await dp.press("Enter");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
}
/** A plate 100 × 60 × 20 seen from the isometric corner. */
async function block(pg) {
  await newPart(pg); await sketchTop(pg); await rectangle(pg, 100, 60); await extrude(pg, 20);
  await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
}
/** Where the drag arrow `key` of the open feature is on screen (`at` = how far along it). */
const arrowAt = (pg, key, at = 0.8) => pg.evaluate(([k, at]) => {
  const sv = window.__sv, a = sv.modeller.arrows.find(x => x.key === k);
  if (!a) return null;
  a.obj.updateMatrixWorld(true);
  const p = a.obj.position.clone().addScaledVector(a.dir, a.scale * at).project(sv.viewer.camera);
  const r = sv.viewer.renderer.domElement.getBoundingClientRect();
  return [r.left + ((p.x + 1) / 2) * r.width, r.top + ((1 - p.y) / 2) * r.height];
}, [key, at]);
/** Types `text` into the focused field a few characters per frame. */
async function typeIn(pg, rec, text) { for (const ch of text) { await pg.keyboard.type(ch); await pg.waitForTimeout(40); await rec.frame(); } }
const centreOf = async (pg, sel) => { const r = await rect(pg, sel); return [r.x + r.width / 2, r.y + r.height / 2]; };

/** Clicks the command `c` on the command bar tab `tab`, through `rec` when given. */
async function barCmd(pg, tab, c, rec) {
  await pg.click(`#cm-t-${tab}`); await pg.waitForTimeout(200);
  const sel = `#mc-tools [data-c="${c}"]`;
  if (rec) await rec.click(...(await centreOf(pg, sel)), 3); else await pg.click(sel);
  await pg.waitForTimeout(600); await idle(pg);
}
const okFeat = async (pg, rec) => { await idle(pg); if (await pg.isVisible("#mc-ok")) { if (rec) await rec.click(...(await centreOf(pg, "#mc-ok")), 1); else await pg.click("#mc-ok"); } await idle(pg); };
const setNum = async (pg, key, v, rec) => {
  const e = await pg.$(`#mc-pm input[data-num="${key}"], #mc-pm input[data-sm="${key}"]`);
  if (!e) return;
  if (rec) { await e.click(); await e.fill(""); await typeIn(pg, rec, String(v)); } else await e.fill(String(v));
  await e.press("Tab"); await idle(pg); if (rec) await rec.frame(3);
};
/** A 2 mm sheet, 120 × 80, seen from the isometric corner. */
async function sheet(pg) {
  await newPart(pg); await sketchTop(pg); await rectangle(pg, 120, 80);
  await barCmd(pg, "sheetmetal", "smbase");
  await setNum(pg, "thickness", 2); await setNum(pg, "radius", 2);
  await okFeat(pg);
  await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
}

// ---- drawings: a block with a through hole as a part file (as the smoke test makes it), then its drawing ----
/** A zip (deflate) of [name, Buffer] pairs. */
function zipOf(files) {
  const locals = [], central = [];
  let off = 0;
  for (const [name, data] of files) {
    const nm = Buffer.from(name), comp = deflateRawSync(data), crc = crc32(data);
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    locals.push(h, nm, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(nm.length, 28); c.writeUInt32LE(off, 42);
    central.push(c, nm);
    off += 30 + nm.length + comp.length;
  }
  const cd = Buffer.concat(central), e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, e]);
}
/** Writes Bracket.mcadprt (100 × 60 × 20 with a Ø16 through hole; its sketches carry 100, 60 and Ø16) and returns its path. */
function bracketFile() {
  const P = (id, x, y) => ({ id, t: "point", x, y });
  const part = { schema: 1, kind: "part", id: "d_helpdrw", name: "Bracket", units: { length: "mm", decimals: 2 }, props: {}, rollback: null, material: undefined, features: [
    { id: "s1", type: "sketch", name: "Sketch1", plane: { std: "XY" }, rels: [], ents: [P("p1", -50, -30), P("p2", 50, -30), P("p3", 50, 30), P("p4", -50, 30),
      { id: "l1", t: "line", a: "p1", b: "p2" }, { id: "l2", t: "line", a: "p2", b: "p3" }, { id: "l3", t: "line", a: "p3", b: "p4" }, { id: "l4", t: "line", a: "p4", b: "p1" }],
      dims: [{ id: "d1", name: "D1", t: "hdistance", e: ["p1", "p2"], val: { v: 100 } }, { id: "d2", name: "D2", t: "vdistance", e: ["p2", "p3"], val: { v: 60 } }] },
    { id: "f1", type: "extrude", name: "Extrude1", sketch: "s1", op: "boss", end: "blind", depth: { v: 20 } },
    { id: "s2", type: "sketch", name: "Sketch2", plane: { face: { name: "f1:end" } }, rels: [], dims: [{ id: "d3", name: "D3", t: "diameter", e: ["c1"], val: { v: 16 } }], ents: [P("c0", 10, 0), { id: "c1", t: "circle", c: "c0", r: 8 }] },
    { id: "f2", type: "extrude", name: "Cut1", sketch: "s2", op: "cut", end: "through", depth: { v: 0 } },
  ] };
  const manifest = { format: "mobiuscad", schema: 1, kind: "part", app: "help", modified: "2026-12-08T00:00:00Z", units: "mm" };
  const dir = "/tmp/help-media/models"; mkdirSync(dir, { recursive: true });
  const f = join(dir, "Bracket.mcadprt");
  writeFileSync(f, zipOf([["manifest.json", Buffer.from(JSON.stringify(manifest))], ["document.json", Buffer.from(JSON.stringify(part))]]));
  return f;
}
const drwReady = pg => pg.waitForFunction(() => window.__sv.drw.ready() && !document.querySelector(".drw.stale"), null, { timeout: 120000 });
/** File ▸ New drawing of the open model, then Standard 3 views. */
async function newDrawing(pg, std3 = true) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-drawing"]');
  await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });
  await pg.waitForTimeout(800);
  if (std3) {
    await drwCmd(pg, "std3");
    await pg.waitForFunction(() => window.__sv.drw.doc()?.sheets[0].views.length >= 3, null, { timeout: 120000 });
    await drwReady(pg); await pg.waitForTimeout(1200);
  }
}
async function drwCmd(pg, a) {
  const tab = await pg.evaluate(a => document.querySelector(`#drw .drw-cmds [data-a="${a}"], #drw .drw-cmds [data-an="${a}"]`)?.closest("[data-cpane]")?.dataset.cpane ?? null, a);
  if (tab) await pg.click(`#drw [data-ctab="${tab}"]`);
  const menu = await pg.evaluate(a => { const b = document.querySelector(`#drw .drw-cmds [data-an="${a}"]`); return b?.closest(".drw-menu") ? b.closest(".drw-dd").querySelector("button").dataset.a : null; }, a);
  if (menu) await pg.click(`#drw .drw-cmds [data-a="${menu}"]`);
  await pg.click(`#drw .drw-cmds [data-a="${a}"], #drw .drw-cmds [data-an="${a}"]`);
  await pg.waitForTimeout(300);
}
/** Screen point of model point (u, w) of a view. */
const viewAt = (pg, id, u, w) => pg.evaluate(([i, a, b]) => { const p = window.__sv.drw.placement(i); return window.__sv.drw.sheetPt(p.x + (a - p.uc) * p.s, p.y + (b - p.vc) * p.s); }, [id, u, w]);
const sheetAt = (pg, x, y) => pg.evaluate(([a, b]) => window.__sv.drw.sheetPt(a, b), [x, y]);
/** Screen box around every view on the sheet, `pad` px wider, for a close picture. */
const viewsClip = async (pg, pad = 80) => {
  const pts = await pg.evaluate(() => window.__sv.drw.doc().sheets[0].views.flatMap(v => { const p = window.__sv.drw.placement(v.id), b = p?.box; if (!b) return []; const at = (u, w) => window.__sv.drw.sheetPt(p.x + (u - p.uc) * p.s, p.y + (w - p.vc) * p.s); return [at(b[0], b[1]), at(b[2], b[3])]; }));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const x = Math.max(0, Math.round(Math.min(...xs) - pad)), y = Math.max(0, Math.round(Math.min(...ys) - pad));
  return { x, y, width: Math.round(Math.max(...xs) + pad) - x, height: Math.round(Math.max(...ys) + pad) - y };
};
const drwViews = pg => pg.evaluate(() => window.__sv.drw.doc().sheets[0].views.map(v => ({ id: v.id, x: v.x, y: v.y, kind: v.kind })));

const noToasts = pg => pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove()));
/** Runs one item of the Vault menu. */
async function vaultCmd(pg, id) {
  await pg.click("#vault-btn");
  await pg.waitForSelector(`#vault-menu [data-v="${id}"]`);
  await pg.click(`#vault-menu [data-v="${id}"]`);
  await pg.waitForTimeout(600);
}
/** Makes a browser vault and opens it. */
async function vaultOpen(pg, name) {
  await vaultCmd(pg, "new-ws");
  await pg.fill("#v-name", name);
  await pg.click('#vault-panel [data-a="new-ws"]');
  await pg.waitForFunction(() => document.querySelector("#vault-btn").classList.contains("on"));
  await pg.waitForTimeout(500);
}

// ---- analysis helpers ----
const FX_TH = join(ROOT, "tests/fixtures/thermal");
/** A 100 × 20 × 20 bar, seen from the isometric corner, on the Simulation tab. */
async function bar(pg) {
  await makeBlock(pg, 100, 20, 20);
  await pg.keyboard.press("Escape");
  await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
}
/** Picks a library material by name in the open picker. */
async function pickMat(pg, q) {
  await pg.waitForSelector("#mat-dlg[open]");
  await pg.fill("#mat-q", q); await pg.waitForTimeout(300);
  await pg.click("#mat-dlg .mat-list li"); await pg.click('#mat-dlg [data-a="ok"]');
  await idle(pg);
}
const simDone = pg => pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 600000 }).then(() => pg.waitForTimeout(800));
const flowDone = pg => pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.tunnel?.result || f.error); }, null, { timeout: 900000 }).then(() => pg.waitForTimeout(800));
const plotsShown = pg => pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 120000 }).catch(() => {});
const noToast = pg => pg.evaluate(() => document.querySelectorAll(".toast").forEach(t => t.remove()));

export const SCENES = {

  async macros() {
    await withApp(async pg => {
      await newPart(pg);
      await pg.click("#file-btn");
      await pg.click('#file-menu button[data-f="macros"]');
      await pg.waitForSelector("#mac-dlg[open]");
      const ex = await pg.$$eval("#mac-dlg [data-a=example] option", os => os.map(o => o.value).filter(Boolean));
      if (ex.length) await pg.selectOption("#mac-dlg [data-a=example]", ex[0]);
      await pg.waitForTimeout(300);
      await pg.click("#mac-dlg [data-a=run]");
      await pg.waitForTimeout(500);
      for (let i = 0; i < 600 && (await pg.evaluate(() => !document.querySelector("#mac-dlg [data-a=stop]")?.hidden)); i++) await pg.waitForTimeout(100);
      await pg.evaluate(() => { const c = document.querySelector("#mac-code"); if (c) c.scrollTop = 0; document.activeElement?.blur(); });
      await pg.waitForTimeout(800);
      await still(pg, "macros-window", await rect(pg, "#mac-dlg"), 900);
    });
  },

  async matdialog() {
    await withApp(async pg => {
      await as1(pg);
      await pg.click("#rt-mass");
      await pg.click("#material");
      await pg.waitForSelector("#mat-dlg[open]");
      await pg.fill("#mat-q", "6061"); await pg.waitForTimeout(400);
      await pg.click("#mat-dlg .mat-list li[data-i]"); await pg.waitForTimeout(400);
      await still(pg, "mat-dialog", await rect(pg, "#mat-dlg"), 900);
    });
  },

  async vaultpanel() {
    await withApp(async pg => {
      await block(pg);
      await vaultOpen(pg, "Shop");
      await vaultCmd(pg, "save"); await pg.waitForTimeout(1500);
      await vaultCmd(pg, "panel"); await noToasts(pg);
      await badge(pg, [["#vault-btn", 1], ["#vault-panel .v-row", 2, "c"], ["#doc-vault", 3]]);
      await still(pg, "vault-panel", undefined, 1000);
      await unbadge(pg);
    });
  },

  async vaultexplorer() {
    await withApp(async pg => {
      await block(pg);
      await vaultOpen(pg, "Shop");
      await vaultCmd(pg, "save"); await pg.waitForTimeout(1500);
      await vaultCmd(pg, "explorer"); await pg.waitForSelector("#vault-ex .vx-row");
      await pg.click("#vault-ex .vx-row"); await pg.waitForTimeout(600); await noToasts(pg);
      await still(pg, "vault-explorer", await rect(pg, "#vault-ex"), 1000);
    });
  },
  async start() {
    await withApp(async pg => { await pg.waitForTimeout(800); await still(pg, "start-screen"); });
  },

  async screen() {
    await withApp(async pg => {
      await as1(pg);
      await badge(pg, [["#file-btn", 1], ["#cm", 2, "l"], ["#tree-panel", 3, "c"], ["#navcube", 4, "l"], ["#viewport", 5, "c"], ["#right", 6, "c"], [".status", 7, "l"], ["#help-btn", 8]]);
      await still(pg, "screen-parts", undefined, 1000);
      await unbadge(pg);
    });
  },

  async orbit() {
    await withApp(async pg => {
      await as1(pg);
      await anim(pg, "view-orbit", VIEW, async rec => {
        await rec.move(700, 300, 4);
        await rec.frame(3);
        await rec.drag(560, 360, 14);              // left drag turns the view
        await rec.frame(3);
        await rec.move(640, 430, 4);
        await pg.mouse.down({ button: "right" });  // right drag moves it
        await rec.move(700, 470, 8);
        await pg.mouse.up({ button: "right" });
        await rec.frame(2);
        for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -120); await pg.waitForTimeout(60); await rec.frame(); } // the wheel zooms at the pointer
        await rec.frame(3);
        await rec.key("f", 6);                       // F fits the model again
      }, { w: 520, fps: 8 });
    });
  },

  async views() {
    await withApp(async pg => {
      await as1(pg);
      const bar = await rect(pg, "#display-mode");
      await anim(pg, "view-modes", { x: 270, y: 0, width: 710, height: 742 }, async rec => {
        await rec.frame(4);
        for (const b of await pg.$$eval("#display-mode button", bs => bs.map(b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })))
          await rec.click(b[0], b[1], 7);
        const first = await pg.$eval("#display-mode button", b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await rec.click(first[0], first[1], 4);
        void bar;
      });
    });
  },

  async measure() {
    await withApp(async pg => {
      await as1(pg);
      await anim(pg, "smart-measure", VIEW, async rec => {
        await rec.frame(3);
        await rec.click(527, 396, 10); // a bolt head: its size
        await rec.click(581, 403, 14); // a second bolt head: the pitch between them
        await rec.key("Escape", 4);
      }, { poster: -6 });
    });
  },

  async section() {
    await withApp(async pg => {
      await as1(pg);
      await pg.click("#rt-section");
      await anim(pg, "section-view", undefined, async rec => {
        await rec.frame(3);
        const b = await pg.$eval('#sec-add [data-sec="x"]', b => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
        await rec.click(b[0], b[1], 6);
        const s = await rect(pg, '#sec-list [data-k="range"]');
        const y = s.y + s.height / 2;
        await rec.move(s.x + s.width / 2, y, 6);
        await pg.mouse.down();
        await rec.move(s.x + s.width * 0.25, y, 10);
        await rec.move(s.x + s.width * 0.7, y, 14);
        await pg.mouse.up();
        await rec.frame(8);
      }, { w: 800 });
    });
  },

  async mass() {
    await withApp(async pg => {
      await as1(pg);
      await pg.click("#rt-mass");
      await pg.click("#mass-run");
      await pg.waitForTimeout(1500);
      await still(pg, "mass-properties");
    });
  },

  async pcb() {
    await withApp(async pg => {
      await openFiles(pg, PCB);
      await pg.waitForTimeout(1500);
      await still(pg, "pcb-view");
    });
  },

  async sketch() {
    // New part ▸ Sketch on Top ▸ rectangle ▸ Smart dimension typed: the first steps of every part
    await withApp(async pg => {
      await newPart(pg);
      await anim(pg, "sketch-rect", PART_VIEW, async rec => {
        await rec.frame(3);
        await sketchTop(pg, rec);
        const r = await centreOf(pg, '#mc-tools [data-c="sk:rect"]');
        await rec.click(r[0], r[1], 2);
        const a = await P(pg, -50, -30), b = await P(pg, 50, 30);
        await rec.click(a[0], a[1], 2); await rec.click(b[0], b[1], 5);
        await rec.key("Escape", 2);
        const d = await centreOf(pg, '#mc-tools [data-c="sk:dim"]');
        await rec.click(d[0], d[1], 2);
        const top = await P(pg, 0, 30), at = await P(pg, 0, 48);
        await rec.click(top[0], top[1], 2); await rec.click(at[0], at[1], 3);
        if (await pg.$(".mod-in")) { await pg.fill(".mod-in", ""); await typeIn(pg, rec, "80"); await rec.key("Enter", 8); }
      }, { w: 800, poster: -1 });
    });
  },

  async extrude() {
    // Extrude: the preview follows the orange arrow as it is dragged, ✓ keeps it
    await withApp(async pg => {
      await newPart(pg); await sketchTop(pg); await rectangle(pg, 100, 60);
      await pg.click('#mc-tools [data-c="extrude"]');
      await idle(pg);
      await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1300);
      await anim(pg, "extrude-drag", PART_VIEW, async rec => {
        await rec.frame(3);
        const a = await arrowAt(pg, "depth"), tip = await arrowAt(pg, "depth", 2.0);
        if (a && tip) { await rec.move(a[0], a[1], 6); await rec.drag(tip[0], tip[1], 16); await idle(pg); await rec.frame(4); }
        await rec.click(...(await centreOf(pg, "#mc-ok")), 1);
        await idle(pg); await rec.frame(8);
      }, { w: 800 });
    });
  },

  async fillet() {
    // Fillet: click edges, type the radius, the preview rounds them
    await withApp(async pg => {
      await block(pg);
      await anim(pg, "fillet-edges", PART_VIEW, async rec => {
        await rec.frame(2);
        await rec.click(...(await centreOf(pg, '#mc-tools [data-c="fillet"]')), 3);
        for (const p of [[50, 0, 20], [0, 30, 20], [-50, 0, 20]]) { const s = await P(pg, ...p); await rec.click(s[0], s[1], 3); await idle(pg); }
        const r = await pg.$('#mc-pm input[data-num="radius"]');
        if (r) { await r.click(); await r.fill(""); await typeIn(pg, rec, "8"); await r.press("Enter"); await idle(pg); await rec.frame(5); }
        await rec.click(...(await centreOf(pg, "#mc-ok")), 1);
        await idle(pg); await rec.frame(8);
      }, { w: 800 });
    });
  },

  async hole() {
    // Hole: pick the face, place the centres as sketch points, then ✓
    await withApp(async pg => {
      await block(pg);
      await anim(pg, "hole-place", PART_VIEW, async rec => {
        await rec.frame(2);
        await rec.click(...(await centreOf(pg, '#mc-tools [data-c="hole"]')), 3);
        const f = await P(pg, 30, 0, 20); await rec.click(f[0], f[1], 4); await idle(pg); // the face click is the first centre
        const s2 = await P(pg, -30, 0, 20); await rec.click(s2[0], s2[1], 3);
        await idle(pg); await rec.frame(3);
        if (await pg.isVisible("#mc-ok")) { await rec.click(...(await centreOf(pg, "#mc-ok")), 3); await idle(pg); }
        if (await pg.isVisible("#mc-ok")) { await rec.click(...(await centreOf(pg, "#mc-ok")), 1); await idle(pg); }
        await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
        await rec.frame(8);
      }, { w: 800 });
    });
  },

  async tree() {
    // the Features tree of a part with a few features
    await withApp(async pg => {
      await block(pg);
      await cmd(pg, "Fillet");
      await pg.waitForTimeout(500);
      for (const p of [[50, 0, 20], [-50, 0, 20]]) { const s = await P(pg, ...p); await pg.mouse.click(s[0], s[1]); await idle(pg); }
      if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
      await idle(pg);
      await badge(pg, [["#mc-tree", 1, "c"], ["#mc-tools", 2, "l"], ["#viewport", 3, "c"]]);
      await still(pg, "part-screen", undefined, 960);
      await unbadge(pg);
    });
  },

  async help() {
    // the Help window itself, opened on Getting started (made after the new Help is built)
    await withApp(async pg => {
      await pg.keyboard.press("F1");
      await pg.waitForTimeout(1200);
      await still(pg, "help-window", undefined, 900);
    });
  },

  async sheetmetal() {
    // Edge flange: click an edge of the sheet, drag the length arrow, ✓; then Flatten shows the flat pattern
    await withApp(async pg => {
      await sheet(pg);
      await anim(pg, "sheet-flange", PART_VIEW, async rec => {
        await rec.frame(2);
        await barCmd(pg, "sheetmetal", "smflange", rec);
        for (const p of [[0, -40, 2], [-60, 0, 2]]) { const e = await P(pg, ...p); await rec.click(e[0], e[1], 3); await idle(pg); }
        await setNum(pg, "length", 25, rec);
        await okFeat(pg, rec); await rec.frame(6);
      }, { w: 800 });
      await barCmd(pg, "sheetmetal", "smflat");
      await pg.waitForTimeout(800); await idle(pg);
      await pg.keyboard.press("Control+5").catch(() => {}); await pg.waitForTimeout(1200);
      await still(pg, "sheet-flat", PART_VIEW);
    });
  },

  async weldments() {
    // Structural member on a frame sketch, then the cut list
    await withApp(async pg => {
      await newPart(pg); await sketchTop(pg);
      await rectangle(pg, 160, 100);
      await pg.click("#mc-ok"); await idle(pg);
      await pg.keyboard.press("Control+7"); await pg.waitForTimeout(1200);
      await anim(pg, "weld-member", PART_VIEW, async rec => {
        await rec.frame(2);
        await barCmd(pg, "weldments", "member", rec);
        await rec.frame(4);
        await okFeat(pg, rec); await rec.frame(8);
      }, { w: 800 });
      await barCmd(pg, "weldments", "cutlist"); await pg.waitForTimeout(800);
      if (await pg.isVisible("#wld-cut")) await still(pg, "weld-cutlist", await rect(pg, "#wld-cut"));
    });
  },

  async surfaces() {
    // Extruded surface from an open line, then Thicken
    await withApp(async pg => {
      await newPart(pg); await sketchTop(pg);
      await skTool(pg, "spline");
      for (const p of [[-50, 0], [-20, 25], [20, -25], [50, 0]]) { const s2 = await P(pg, ...p); await pg.mouse.click(s2[0], s2[1]); await pg.waitForTimeout(120); }
      await pg.mouse.dblclick(...(await P(pg, 50, 0))); await pg.waitForTimeout(200);
      await pg.keyboard.press("Escape");
      await pg.keyboard.press("Control+7"); await pg.waitForTimeout(800);
      await anim(pg, "surface-thicken", PART_VIEW, async rec => {
        await rec.frame(2);
        await barCmd(pg, "surfaces", "extsurf", rec);
        await setNum(pg, "depth", 40, rec);
        await okFeat(pg, rec); await rec.frame(3);
        await barCmd(pg, "surfaces", "thicken", rec);
        const f = await P(pg, 0, 0, 20); await rec.click(f[0], f[1], 3); await idle(pg);
        await setNum(pg, "thickness", 4, rec);
        await okFeat(pg, rec); await rec.frame(8);
      }, { w: 800 });
    });
  },

  async assembly() {
    // A plate and a pin in an assembly: the screen, then a concentric mate by two clicks and the mate bar's ✓
    await withApp(async pg => {
      await plateAndPin(pg);
      await badge(pg, [["#asm-tools", 1, "l"], ["#asm-tree", 2, "c"], ["#viewport", 3, "c"], ["#asm-status", 4, "r"]]);
      await still(pg, "asm-screen", undefined, 960);
      await unbadge(pg);
      await anim(pg, "mate-concentric", PART_VIEW, async rec => {
        await rec.frame(2);
        await rec.click(...(await centreOf(pg, '#asm-tools [data-ac="mate"]')), 3);
        const a = await faceSpot(pg, 1, CYL); await rec.click(a[0], a[1], 3);
        const b = await faceSpot(pg, 0, CYL); await rec.click(b[0], b[1], 6);
        await rec.click(...(await centreOf(pg, '#asm-matebar [data-mb="ok"]')), 2);
        await idle(pg); await rec.frame(8);
      }, { w: 800 });
      await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
      await pg.waitForTimeout(500);
      // Motion study: a motor on the concentric mate
      await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);
      const conc = await pg.evaluate(() => window.__sv.asm.doc.mates.find(m => m.type === "concentric")?.id);
      if (conc) { await pg.selectOption('#motion select[data-mo="add"]', `motor:${conc}`); await pg.waitForTimeout(600); }
      const vc = await centreOf(pg, "#viewport"); await pg.mouse.move(vc[0], vc[1] - 120); await pg.keyboard.press("f"); await pg.waitForTimeout(1000);
      // the pane covers the lower half of the view: zoom out and move the model up, as a person would
      for (let i = 0; i < 3; i++) { await pg.mouse.wheel(0, 120); await pg.waitForTimeout(80); }
      await pg.mouse.move(vc[0], vc[1]); await pg.mouse.down({ button: "right" }); await pg.mouse.move(vc[0], vc[1] - 150, { steps: 8 }); await pg.mouse.up({ button: "right" });
      await pg.waitForTimeout(600);
      await still(pg, "motion-study", undefined, 960);
      await pg.click('#motion [data-mo="close"]').catch(() => {});
      await pg.waitForTimeout(500);
      // Explode: Auto explode, then the saved view
      await pg.click('#asm-tools [data-ac="explode"]'); await pg.waitForTimeout(600);
      await pg.click('#asm-pm [data-a="auto"]').catch(() => {}); await pg.waitForTimeout(1500);
      await still(pg, "asm-explode", PART_VIEW, 800);
      await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
    });
  },

  async toolbox() {
    // The Toolbox panel: screws, then the fans category
    await withApp(async pg => {
      await plateAndPin(pg);
      await pg.click('#asm-tools [data-ac="fastener"]'); await pg.waitForTimeout(1000);
      await still(pg, "toolbox-panel", PART_VIEW, 960);
      const fans = await pg.$('#asm-pm [data-cat="Fans"]');
      if (fans) { await fans.click(); await pg.waitForTimeout(800); await still(pg, "toolbox-fans", await rect(pg, "#asm-pm"), 420); }
    });
  },

  async drwsheet() {
    // A drawing with its three views and the part's own dimensions, the window's parts numbered
    await withApp(async pg => {
      await openFiles(pg, [bracketFile()]); await idle(pg);
      await newDrawing(pg);
      await drwCmd(pg, "items"); await drwReady(pg); await pg.waitForTimeout(800);
      await pg.click('#drw [data-ctab="layout"]'); await pg.waitForTimeout(300);
      const tabs = await rect(pg, '#drw [data-ctab="sketch"]');
      await badge(pg, [[[tabs.x + tabs.width + 22, tabs.y + tabs.height / 2], 1, "c"], ["#drw .drw-pal", 2, "c"], ["#drw .drw-svg", 3, "c"], ["#drw .drw-tree", 4, "c"]]);
      await still(pg, "drw-sheet", undefined, 1000);
      await unbadge(pg);
    });
  },

  async drwsection() {
    // Section ▾ Vertical cutting line through the hole, then the section placed beside the front view
    await withApp(async pg => {
      await openFiles(pg, [bracketFile()]); await idle(pg);
      await newDrawing(pg);
      const [front] = await drwViews(pg);
      await pg.click('#drw [data-ctab="layout"]');
      const box = await rect(pg, "#drw .drw-svg");
      await anim(pg, "drw-section", box, async rec => {
        await rec.frame(3);
        await rec.click(...(await (async () => { const r = await rect(pg, '#drw .drw-cmds [data-a="section"]'); return [r.x + r.width / 2, r.y + r.height / 2]; })()), 3);
        const it = await rect(pg, '#drw [data-cut="v"]');
        await rec.click(it.x + it.width / 2, it.y + it.height / 2, 3);
        const [x, y] = await viewAt(pg, front.id, 10, 5);
        await rec.move(x - 40, y, 6); await rec.move(x, y, 4);
        await rec.click(x, y, 3);
        const [sx, sy] = await sheetAt(pg, front.x - 110, front.y + 25);
        await rec.move(sx + 40, sy, 3); await rec.move(sx, sy, 6);
        await pg.waitForFunction(() => document.querySelectorAll("#drw .drw-preview line, #drw .drw-preview path").length > 4, null, { timeout: 60000 }).catch(() => {});
        await rec.frame(4);
        await rec.click(sx, sy, 2);
        await drwReady(pg); await pg.waitForTimeout(600);
        await rec.frame(10);
      }, { w: 760 });
    });
  },

  async drwdims() {
    // Model items, then a hand dimension on the front view's top edge
    await withApp(async pg => {
      await openFiles(pg, [bracketFile()]); await idle(pg);
      await newDrawing(pg);
      await drwCmd(pg, "items"); await drwReady(pg); await pg.waitForTimeout(600);
      const [front] = await drwViews(pg);
      await drwCmd(pg, "dim");
      // the front view's top edge, placed above it, is the length 100
      let [x, y] = await viewAt(pg, front.id, -20, 20);
      await pg.mouse.move(x, y + 3); await pg.mouse.move(x, y); await pg.mouse.click(x, y);
      [x, y] = await viewAt(pg, front.id, 0, 38);
      await pg.mouse.move(x + 3, y); await pg.mouse.move(x, y); await pg.waitForTimeout(300);
      await pg.mouse.click(x, y); await pg.waitForTimeout(500);
      await pg.keyboard.press("Escape"); await pg.waitForTimeout(500);
      // the sheet without the selection outline, zoomed onto the views
      await pg.mouse.click(...(await sheetAt(pg, 30, 30))); await pg.waitForTimeout(300);
      await still(pg, "drw-dims", await viewsClip(pg), 760);
    });
  },

  async drwgtol() {
    // Geometric tolerance on the front view's top edge: the dialog with its symbol palette
    await withApp(async pg => {
      await openFiles(pg, [bracketFile()]); await idle(pg);
      await newDrawing(pg);
      const [front] = await drwViews(pg);
      await drwCmd(pg, "gtol");
      const [x, y] = await viewAt(pg, front.id, -25, 10);
      await pg.mouse.move(x, y + 2); await pg.mouse.move(x, y); await pg.mouse.click(x, y); await pg.waitForTimeout(300);
      await pg.mouse.move(x + 20, y - 40); await pg.mouse.move(x + 30, y - 50); await pg.mouse.click(x + 30, y - 50);
      await pg.waitForSelector("#drw-gtol-dlg[open]", { timeout: 15000 });
      await pg.waitForTimeout(600);
      const sym = await pg.$("#drw-gtol-dlg [data-sym]");
      if (sym) { await sym.click(); await pg.waitForTimeout(400); const pick = await pg.$$("#drw-gtol-dlg .gt-pal [data-pick]"); if (pick[6]) await pick[6].click(); await pg.waitForTimeout(300); }
      const tol = await pg.$('#drw-gtol-dlg [data-g="0:tol"]'); if (tol) await tol.fill("0.05");
      const d0 = await pg.$('#drw-gtol-dlg [data-g="0:d0"]'); if (d0) await d0.fill("A");
      await pg.waitForTimeout(500);
      await still(pg, "drw-gtol", await rect(pg, "#drw-gtol-dlg"), 720);
      await pg.click("#drw-gtol-dlg button[value=ok]").catch(() => {});
    });
  },

  async drwbom() {
    // An assembly drawing: views, balloons and the bill of materials
    await withApp(async pg => {
      await plateAndPin(pg);
      await newDrawing(pg);
      await drwCmd(pg, "auto"); await drwReady(pg); await pg.waitForTimeout(1500);
      await drwCmd(pg, "bom"); await drwReady(pg); await pg.waitForTimeout(1200);
      await pg.keyboard.press("Escape");
      await still(pg, "drw-bom", await rect(pg, "#drw .drw-svg"), 960);
    });
  },

  async simsetup() {
    // A bar clamped at one end with a force on top: Fixed support, Force, Solve, then the stress plot
    await withApp(async pg => {
      await bar(pg);
      await pg.click('#sim-tools [data-s="mat"]'); await pickMat(pg, "S235");
      await pg.click('#sim-tools [data-s="new"]'); await idle(pg);
      const end = await screenOf(pg, [50, 0, 10]), top = await screenOf(pg, [-20, 0, 20]);
      await anim(pg, "sim-setup", undefined, async rec => {
        await rec.frame(3);
        await rec.click(...await centreOf(pg, '#sim-tools [data-s="fixed"]'), 3);
        await rec.click(end[0], end[1], 4);
        await rec.click(...await centreOf(pg, "#sim-pm .pm-ok"), 4);
        await idle(pg);
        await rec.click(...await centreOf(pg, '#sim-tools [data-s="force"]'), 3);
        await rec.click(top[0], top[1], 3);
        await pg.click('#sim-pm [data-n="value"]', { clickCount: 3 });
        await typeIn(pg, rec, "1000");
        await pg.keyboard.press("Tab"); await rec.frame(3);
        await rec.click(...await centreOf(pg, "#sim-pm .pm-ok"), 4);
        await idle(pg);
        await rec.click(...await centreOf(pg, '#sim-tools [data-s="solve"]'), 2);
        await simDone(pg); await noToast(pg);
        await rec.frame(14);
      }, { w: 960, fps: 6 });
      await still(pg, "sim-stress", undefined, 960);
    });
  },

  async simmodal() {
    // A modal study of the same bar: the first bending mode
    await withApp(async pg => {
      await bar(pg);
      await pg.click('#sim-tools [data-s="mat"]'); await pickMat(pg, "S235");
      await pg.click('#sim-tools [data-s="newmodal"]'); await idle(pg);
      await pg.click('#sim-tools [data-s="fixed"]');
      await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(250);
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.click('#sim-tools [data-s="solve"]'); await simDone(pg); await noToast(pg);
      await pg.locator('#sim-legend [data-k="animate"]').uncheck({ timeout: 3000 }).catch(() => {});
      await pg.waitForTimeout(500);
      await still(pg, "sim-modal", undefined, 960);
    });
  },

  async thermal() {
    // A bar heated throughout, its top face held at 40 °C: the temperature plot
    await withApp(async pg => {
      await bar(pg);
      await pg.click('#sim-tools [data-s="mode-thermal"]'); await pg.waitForTimeout(200);
      await pg.click('#sim-tools [data-s="mat"]'); await pickMat(pg, "S235");
      await pg.click('#sim-tools [data-s="heat"]'); await pg.waitForSelector("#sim-pm .pm-ok");
      await pg.check('#sim-pm [data-k="body"]');
      await pg.fill('#sim-pm [data-n="value"]', "10 W"); await pg.press('#sim-pm [data-n="value"]', "Tab");
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.click('#sim-tools [data-s="conv"]');
      await clickAt(pg, await screenOf(pg, [-30, 0, 20])); await pg.waitForTimeout(250);
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.click('#sim-tools [data-s="temp"]');
      await clickAt(pg, await screenOf(pg, [50, 0, 10])); await pg.waitForTimeout(250);
      await pg.fill('#sim-pm [data-q="temp"]', "40"); await pg.press('#sim-pm [data-q="temp"]', "Tab");
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.click('#sim-tools [data-s="solve"]'); await simDone(pg); await noToast(pg);
      await still(pg, "thermal-plot", undefined, 960);
    });
  },

  async flow() {
    // Water through a tube: openings clicked on the pipe ends, solved, a cut plane by speed and streamlines
    await withApp(async pg => {
      const R = 15, r = 10, L = 80;
      await newPart(pg); await sketchTop(pg);
      for (const q of [R, r]) {
        await pg.click('#mc-tools [data-c="sk:circle"]');
        await clickAt(pg, await screenOf(pg, [0, 0, 0])); await clickAt(pg, await screenOf(pg, [q, 0, 0]));
        await pg.keyboard.press("Escape");
      }
      await extrude(pg, L);
      await pg.keyboard.press("Escape");
      await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
      await pg.click("#cm-t-simulation");
      await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(200);
      await pg.click('#sim-tree [data-a="newflow"]'); await idle(pg);
      await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, L])); await pg.waitForSelector("#sim-pm .pm-ok");
      await pg.fill('#sim-pm [data-k="oval"]', "2 L/min"); await pg.press('#sim-pm [data-k="oval"]', "Tab");
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.mouse.move(700, 450);
      await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
      await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
      await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, 0])); await pg.waitForSelector("#sim-pm .pm-ok");
      await pg.click("#sim-pm .pm-ok"); await idle(pg);
      await pg.keyboard.press("Shift+ArrowDown"); await pg.waitForTimeout(700);
      await pg.keyboard.press("Shift+ArrowDown"); await pg.waitForTimeout(900);
      await pg.click('#sim-tools [data-s="solve"]'); await flowDone(pg); await plotsShown(pg); await noToast(pg);
      await pg.mouse.move(600, 300); await pg.keyboard.press("0"); await pg.waitForTimeout(1200);
      await still(pg, "flow-plots", undefined, 960);
    });
  },

  async tunnel() {
    // A block in the wind tunnel: forces in the Study tab, a cut plane and streamlines around it
    await withApp(async pg => {
      await makeBlock(pg, 100, 60, 20);
      await pg.keyboard.press("Escape");
      await pg.mouse.move(700, 450); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
      await pg.click("#cm-t-simulation");
      await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(200);
      await pg.click('#sim-tree [data-a="newtunnel"]'); await idle(pg);
      // a slow wind keeps the flow laminar and the solve short
      await pg.fill('#sim-tree [data-k="tspeed"]', "0.2 m/s"); await pg.press('#sim-tree [data-k="tspeed"]', "Tab"); await idle(pg);
      await pg.selectOption('#sim-tree [data-k="flevel"]', "2").catch(() => {}); await idle(pg);
      await pg.click('#sim-tools [data-s="solve"]');
      await flowDone(pg);
      await plotsShown(pg); await noToast(pg);
      await pg.waitForTimeout(800);
      await still(pg, "tunnel-plot", undefined, 960);
    });
  },

  async thermalmap() {
    // A board's STEP and its thermal package opened together: the map, the parts list and the hottest part
    await withApp(async pg => {
      await openFiles(pg, [join(FX_TH, "amp.step"), join(FX_TH, "amp-thermal.zip")]);
      await pg.waitForFunction(() => window.__sv.thermal.state()?.drawn, null, { timeout: 60000 });
      await idle(pg); await pg.waitForTimeout(1200); await noToast(pg);
      await still(pg, "thermal-map", undefined, 960);
    });
  },
};
