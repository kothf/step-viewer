// What each Help picture shows. A scene opens the app, does the steps a person would and saves stills or
// moving pictures through media.mjs. Only public models are used (occt test files, our PCB fixtures, parts the
// scene models itself), since the pictures are committed.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { openApp, openFiles, still, anim, badge, unbadge, rect } from "./media.mjs";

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

  async help() {
    // the Help window itself, opened on Getting started (made after the new Help is built)
    await withApp(async pg => {
      await pg.keyboard.press("F1");
      await pg.waitForTimeout(1200);
      await still(pg, "help-window", undefined, 900);
    });
  },
};
