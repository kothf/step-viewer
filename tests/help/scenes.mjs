// What each Help picture shows. A scene opens the app, does the steps a person would and saves stills or
// moving pictures through media.mjs. Only public models are used (occt test files, our PCB fixtures, parts the
// scene models itself), since the pictures are committed.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, openFiles, still, anim, badge, unbadge, rect, idle, screenOf } from "./media.mjs";
import { cmd, skTool, clickAt } from "../human/lib.mjs";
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

export const SCENES = {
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
};
