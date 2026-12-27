// Human-style test helpers: every action is a real mouse click, drag or key press on the packaged app;
// window.__sv is only read (to find where things are on screen and to check results).
import { chromium, firefox, webkit } from "playwright";
export const OUT = process.env.HT_OUT || "/mnt/project-files/gap-tests";
export const BASE = process.env.HT_URL || "http://localhost:8123";
export const results = [];
/** HT_BROWSER = chromium (default) | firefox | webkit: the same scenarios in another engine. */
export const BROWSER = process.env.HT_BROWSER || "chromium";
// Firefox has no WebGL headless: run it under a display (xvfb-run) with software GL (LIBGL_ALWAYS_SOFTWARE=1).
export const launch = () => BROWSER === "firefox" ? firefox.launch({ headless: !process.env.DISPLAY, firefoxUserPrefs: { "webgl.force-enabled": true, "webgl.disable-fail-if-major-performance-caveat": true } })
  : BROWSER === "webkit" ? webkit.launch({ headless: !process.env.DISPLAY })
  : chromium.launch({ args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
let shot = 0;
export async function open(name, query = "") {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pg = await ctx.newPage();
  pg.errors = [];
  pg.on("pageerror", e => pg.errors.push(e.message));
  pg.on("console", m => { if (m.type() === "error") pg.errors.push(m.text()); });
  await pg.goto(`${BASE}/index.html?debug${query}`);
  await pg.evaluate(() => { localStorage.setItem("sv:tips", "off"); localStorage.setItem("mc:simFold", "[]"); });
  await pg.goto(`${BASE}/index.html?debug${query}`);
  await pg.waitForFunction(() => window.__sv);
  pg.name = name;
  // HT_CLOUD=1: the vault scripts run on a cloud vault (cloudrig.mjs) instead of one in the browser.
  if (process.env.HT_CLOUD) {
    const { cloudRig, signIn, onCloud } = await import("./cloudrig.mjs");
    pg.rig = await cloudRig();
    await signIn(pg, pg.rig);
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(300);
    onCloud(pg);
  }
  return { browser, pg };
}
export async function snap(pg, label) {
  const f = `${OUT}/${pg.name}-${String(++shot).padStart(2, "0")}-${label}.png`;
  await pg.screenshot({ path: f });
  return f;
}
export function check(id, ok, what, detail, img) {
  results.push({ id, ok: !!ok, what, detail, img });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}: ${what}${detail ? " " + JSON.stringify(detail) : ""}`);
}
export const idle = async pg => {
  await pg.waitForTimeout(200);
  await pg.waitForFunction(() => document.querySelector("#mc-busy")?.hidden !== false, null, { timeout: 120000 });
  await pg.waitForTimeout(150);
};
/** Screen point of a world point. */
export const screenOf = async (pg, p) => {
  // a camera move still running (Normal to on a new sketch, a view button) would put the point elsewhere
  await pg.waitForFunction(() => !window.__sv.viewer.animating, null, { timeout: 15000 }).catch(() => {});
  return screenOfNow(pg, p);
};
const screenOfNow = (pg, p) => pg.evaluate(p => {
  const v = window.__sv.viewer, q = new (v.camera.position.constructor)(...p).project(v.camera), r = v.renderer.domElement.getBoundingClientRect();
  return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height];
}, p);
export async function clickAt(pg, [x, y], opts = {}) {
  await pg.mouse.move(x - 3, y - 2); await pg.waitForTimeout(40);
  await pg.mouse.move(x, y); await pg.waitForTimeout(60);
  // mouse.click has no modifiers: hold them on the keyboard, as a person does
  const mods = opts.modifiers ?? [];
  for (const k of mods) await pg.keyboard.down(k);
  await pg.mouse.click(x, y, opts);
  for (const k of mods) await pg.keyboard.up(k);
  await pg.waitForTimeout(120);
}
export async function dblAt(pg, [x, y]) {
  await pg.mouse.move(x, y); await pg.waitForTimeout(80);
  await pg.mouse.dblclick(x, y);
  await pg.waitForTimeout(150);
}
/** A command by its label on any tab or flyout of the command bar, the way a person looks for it. */
export async function cmd(pg, label) {
  for (const exact of [true, false]) {
    const pick = async sel => {
      const texts = await pg.$$eval(sel, els => els.map(e => (e.querySelector(".mc-l") ?? e).textContent.trim()));
      return exact ? texts.indexOf(label) : texts.findIndex(x => x.startsWith(label));
    };
    const sketching = await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"));
    const tabs = sketching ? ["sketch"] : ["features", "surfaces", "sheetmetal", "weldments", "sketch"];
    for (const tab of tabs) {
      if (!(await pg.$(`#cm-t-${tab}`))) continue;
      await pg.click(`#cm-t-${tab}`);
      const i = await pick("#mc-tools [data-c]");
      if (i >= 0) { await pg.locator("#mc-tools [data-c]").nth(i).click(); return; }
      for (const key of await pg.$$eval("#mc-tools [data-fly]", els => els.map(e => e.dataset.fly))) {
        await pg.click(`#mc-tools [data-fly="${key}"]`);
        const j = await pick("#mc-menu button");
        if (j >= 0) { await pg.locator("#mc-menu button").nth(j).click(); return; }
        await pg.keyboard.press("Escape");
      }
    }
  }
  // Not on the Sketch tab: close the sketch first, as a person would, and look again.
  if (await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"))) {
    await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
    await pg.waitForTimeout(800);
    if (!(await pg.evaluate(() => document.getElementById("app").classList.contains("sketching")))) return cmd(pg, label);
  }
  throw new Error(`No command labelled ${label}`);
}
/** A sketch command from the bar's Mirror, Move or Insert menu, by its id. */
export async function skCmd(pg, id) {
  if (await pg.isVisible(`#mc-tools [data-c="${id}"]`)) { await pg.click(`#mc-tools [data-c="${id}"]`); return; }
  const [fly, k] = Object.entries({ skmirror: ["skmirror", "skdynmirror", "sklpat", "skcpat"], skmove: ["skmove", "skrot", "skscale", "skstretch"], skins: ["skdxf", "skpic", "skblock", "skinsblk"] }).map(([f, ids]) => [f, ids.indexOf(id)]).find(x => x[1] >= 0);
  await pg.click(`#mc-tools [data-fly="${fly}"]`); await pg.click(`#mc-menu [data-k="${k}"]`);
}
export async function finish(browser, pg) {
  if (pg.errors.length) check(`${pg.name}-errors`, false, "no errors in the page", pg.errors.slice(0, 5));
  await browser.close();
}
/** A new part with a w × h rectangle on Top extruded by `depth`, all by hand. */
export async function makeBlock(pg, w = 100, h = 60, depth = 20) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click();
  await pg.waitForTimeout(1200);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-w / 2, -h / 2, 0]));
  await clickAt(pg, await screenOf(pg, [w / 2, h / 2, 0]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="extrude"]');
  await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]');
  await dp.fill(String(depth)); await dp.press("Enter");
  await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
}
/** A real change to the open part that needs no picking: its units, mm to inches or back (an undo + redo is no change since 1.1016.0). */
export async function changePart(pg) {
  const inch = /in/.test(await pg.$eval("#st-units", e => e.textContent));
  await pg.click("#st-units");
  await pg.click(`#st-units-menu [data-u="${inch ? "mm" : "in"}"]`);
  await idle(pg);
}
/** How the Vault menu names the vaults under test, and the name field's id (HT_CLOUD=1: vaults on a cloud server). */
export const WS = process.env.HT_CLOUD ? "cloud:" : "ws:";
export const VNAME = process.env.HT_CLOUD ? "cl-name" : "v-name";
/** Opens files with File ▸ Open, as a person does (the file chooser gets the paths). */
export async function openFiles(pg, paths) {
  await pg.click("#file-btn");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
  await fc.setFiles(paths);
  await idle(pg);
  await pg.waitForTimeout(800);
  await idle(pg);
}
/** Saves the live document with Ctrl+S into `dir` (a first save asks for the name) and returns the file's path. */
export async function saveModel(pg, dir, name) {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  // headless Chromium has no native save dialog: the app then asks for the name itself and downloads the file
  await pg.evaluate(() => { window.showSaveFilePicker = undefined; });
  const dl = pg.waitForEvent("download", { timeout: 60000 });
  await pg.keyboard.press("Control+s");
  await pg.waitForTimeout(500);
  if (await pg.isVisible("#name-dlg[open]")) {
    if (name) await pg.fill("#name-dlg-in", name);
    await pg.keyboard.press("Enter");
  }
  const d = await dl;
  const path = `${dir}/${d.suggestedFilename()}`;
  await d.saveAs(path);
  return path;
}
/** The direction from the model to the eye. */
export const eyeDir = pg => pg.evaluate(() => {
  const c = window.__sv.viewer.camera, d = c.getWorldDirection(new (c.position.constructor)());
  return [-d.x, -d.y, -d.z];
});
/**
 * A point the eye sees on the wall of a round hole: centre `c`, unit `axis`, radius `r`, the wall running
 * from `a0` to `a1` along the axis (measured from `c`). The point is a little inside the end nearer the eye,
 * on the side of the wall away from the eye.
 */
export async function boreSpot(pg, c, axis, r, a0, a1, depth = 0.3, turn = 0) {
  const d = await eyeDir(pg);
  const along = d[0] * axis[0] + d[1] * axis[1] + d[2] * axis[2];
  const s = along >= 0 ? 1 : -1;
  const across = d.map((v, k) => v - along * axis[k]);
  const n = Math.hypot(...across) || 1;
  const t = (s > 0 ? a1 : a0) - s * depth * (a1 - a0);
  // `turn` (radians) moves the point round the wall, clear of a shaft standing in the hole
  const u = across.map(v => v / n), w = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]];
  return c.map((v, k) => v + axis[k] * t - r * (Math.cos(turn) * u[k] + Math.sin(turn) * w[k]));
}

// A Simulation bar command, through its group's ▾ menu when it sits there.
const SIM_FLY = { dirs: "sup", elastic: "sup", disp: "sup", torque: "load", bearing: "load", remote: "load", hydro: "load", centrifugal: "load", temperature: "load", radx: "cool", chassis: "cool", insul: "cool", flowp: "load" };
export async function simCmd(pg, s) {
  if (!SIM_FLY[s]) return pg.click(`#sim-tools [data-s="${s}"]`);
  await pg.click(`#sim-tools [data-fly="${SIM_FLY[s]}"]`);
  await pg.click(`#mc-menu [data-s="${s}"]`);
}

// A sketch tool by its id ("line", "cline", "tarc", …): its own button, else through its group's ▾ menu, as a person does.
const SK_GROUPS = { line: ["line", "cline", "mline", "spline", "sspline", "eqn"], rect: ["rect", "crect", "rect3", "crect3", "pgram", "polygon"], circle: ["circle", "circle3", "pcircle", "ellipse", "earc", "parabola", "conic"], arc: ["arc", "arc3", "tarc"], slot: ["slot", "cslot", "aslot", "aslot3"], trim: ["trim", "extend", "split", "jog", "segment"], dim: ["dim", "hord", "vord"], point: ["point", "text"], fillet: ["fillet", "chamfer"], offset: ["offset", "convert", "intersect"] };
const SK_LABEL = { point: "Point", text: "Text", line: "Line", cline: "Centerline", mline: "Midpoint line", spline: "Spline", sspline: "Style spline", rect: "Corner rectangle", crect: "Centre rectangle", rect3: "3-point corner rectangle", crect3: "3-point centre rectangle", pgram: "Parallelogram", polygon: "Polygon", circle: "Circle", circle3: "3-point circle", pcircle: "Perimeter circle", arc: "Centre-point arc", arc3: "3-point arc", tarc: "Tangent arc", slot: "Straight slot", cslot: "Centerpoint straight slot", aslot: "Centerpoint arc slot", aslot3: "3-point arc slot", ellipse: "Ellipse", earc: "Partial ellipse", parabola: "Parabola", conic: "Conic", eqn: "Equation driven curve", trim: "Trim", extend: "Extend", split: "Split", jog: "Jog line", segment: "Segment", fillet: "Sketch fillet", chamfer: "Sketch chamfer", offset: "Offset entities", convert: "Convert entities", intersect: "Intersection curve", dim: "Smart dimension", hord: "Horizontal ordinate", vord: "Vertical ordinate" };
export async function skTool(pg, id) {
  if (await pg.$("#cm-t-sketch")) await pg.click("#cm-t-sketch");
  const own = await pg.$(`#mc-tools [data-c="sk:${id}"]`);
  if (own) { await own.click(); await pg.waitForTimeout(100); return; }
  const g = Object.entries(SK_GROUPS).find(([, ids]) => ids.includes(id));
  if (!g) throw new Error(`No sketch tool ${id}`);
  const caret = await pg.$(`#mc-tools [data-fly="${g[0]}"]`);
  if (!caret) throw new Error(`No ▾ for the ${g[0]} group`);
  await caret.click();
  await pg.locator("#mc-menu").getByRole("menuitem", { name: SK_LABEL[id], exact: true }).click();
  await pg.waitForTimeout(100);
}
