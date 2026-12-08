// Pictures and moving pictures for the in-app Help, made from the packaged app with real clicks, drags and keys
// (window.__sv only read, to find where things are on screen). Serve dist/step-viewer on HT_URL first.
//   node tests/help/media.mjs [scene …]       all scenes, or the named ones
// Stills go to public/help/<name>.webp, moving pictures to <name>.anim.webp (its still is the frame `poster`
// picks); src/help/media.json keeps every picture's size, so Help reserves the room before it loads.
// HELP_MODELS = a folder with demo models (default /mnt/project-files); a scene whose model is missing is skipped.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENES } from "./scenes.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../..");
export const BASE = process.env.HT_URL || "http://localhost:8123";
export const MODELS = process.env.HELP_MODELS || "/mnt/project-files";
const OUT = join(ROOT, "public/help");
const MANIFEST = join(ROOT, "src/help/media.json");
const TMP = "/tmp/help-media";
mkdirSync(OUT, { recursive: true });
const manifest = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, "utf8")) : {};

// The pointer is drawn into the pictures, so a reader sees where to click; a ring shows each press.
const CURSOR = () => {
  if (document.getElementById("hm-cursor")) return;
  const c = document.createElement("div");
  c.id = "hm-cursor";
  c.innerHTML = '<svg width="22" height="28" viewBox="0 0 22 28"><path d="M2 2v20l5.2-4.6 3.4 8 3.6-1.6-3.4-7.8H18z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: "fixed", left: "-50px", top: "-50px", zIndex: 2147483647, pointerEvents: "none", transform: "translate(-2px,-2px)", display: "none" });
  document.documentElement.appendChild(c);
  addEventListener("mousemove", e => { c.style.left = `${e.clientX}px`; c.style.top = `${e.clientY}px`; }, true);
  addEventListener("mousedown", e => {
    const r = document.createElement("div");
    Object.assign(r.style, { position: "fixed", left: `${e.clientX - 14}px`, top: `${e.clientY - 14}px`, width: "28px", height: "28px", borderRadius: "50%", border: "3px solid #f59f00", zIndex: 2147483646, pointerEvents: "none", transition: "opacity 0.5s, transform 0.5s" });
    document.documentElement.appendChild(r);
    requestAnimationFrame(() => requestAnimationFrame(() => { r.style.opacity = "0"; r.style.transform = "scale(1.6)"; }));
    setTimeout(() => r.remove(), 700);
  }, true);
};

export async function openApp(query = "", lang = "en") {
  const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  await pg.goto(`${BASE}/index.html?debug${query}`);
  await pg.evaluate(l => { localStorage.setItem("sv:tips", "off"); localStorage.setItem("sv:lang", l); localStorage.setItem("mc:coach", "{\"off\":true}"); }, lang);
  await pg.goto(`${BASE}/index.html?debug${query}`);
  await pg.waitForFunction(() => window.__sv);
  await pg.addInitScript(CURSOR);
  await pg.evaluate(CURSOR);
  pg.browser_ = browser;
  return pg;
}
export const cursor = (pg, on) => pg.evaluate(on => { const c = document.getElementById("hm-cursor"); if (c) c.style.display = on ? "block" : "none"; }, on);

/** Numbered badges over elements (for "the parts of the screen" pictures); removed by unbadge. */
export const badge = (pg, items) => pg.evaluate(items => {
  for (const [sel, n, where = "r"] of items) {
    const el = typeof sel === "string" ? document.querySelector(sel) : null;
    const r = el ? el.getBoundingClientRect() : { left: sel[0], top: sel[1], width: 0, height: 0 };
    if (!r || (el && !r.width)) continue;
    const b = document.createElement("div");
    b.className = "hm-badge";
    b.textContent = String(n);
    // beside the element's top left corner (l), top right corner (r) or in its middle (c), never over its label
    const x = where === "l" ? r.left + 2 : where === "r" ? r.left + r.width - 2 : r.left + r.width / 2;
    const y = where === "c" ? r.top + r.height / 2 : r.top + 2;
    Object.assign(b.style, { position: "fixed", left: `${x - 13}px`, top: `${y - 13}px`, width: "26px", height: "26px", borderRadius: "50%", background: "#e8590c", color: "#fff", font: "bold 14px/26px sans-serif", textAlign: "center", zIndex: 2147483646, boxShadow: "0 0 0 2px #fff, 0 2px 6px rgba(0,0,0,.4)", pointerEvents: "none" });
    document.documentElement.appendChild(b);
  }
}, items);
export const unbadge = pg => pg.evaluate(() => document.querySelectorAll(".hm-badge").forEach(b => b.remove()));

const ffmpeg = args => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);
const size = f => statSync(f).size;
const note = (name, w, h, anim) => { manifest[name] = anim ? [w, h, 1] : [w, h]; };

/** A still: the page or a region `clip` {x, y, width, height}, `w` px wide in Help. */
export async function still(pg, name, clip, w = 960) {
  mkdirSync(TMP, { recursive: true });
  const png = `${TMP}/${name}.png`;
  await pg.screenshot({ path: png, clip });
  const cw = clip?.width ?? 1280, ch = clip?.height ?? 800;
  const W = Math.min(w, cw), H = Math.round((ch * W) / cw / 2) * 2;
  ffmpeg(["-i", png, "-vf", `scale=${W}:${H}:flags=lanczos`, "-quality", "82", "-compression_level", "6", join(OUT, `${name}.webp`)]);
  note(name, W, H, false);
  console.log(`still ${name} ${W}×${H} ${(size(join(OUT, `${name}.webp`)) / 1024).toFixed(0)} KB`);
}

/**
 * A moving picture: `play(rec)` does the steps and calls `await rec.frame(n)` to keep the screen for n frames.
 * Frames are taken at `fps`; the still shown before it plays is frame `poster` (default the last).
 */
export async function anim(pg, name, clip, play, { w = 800, fps = 8, poster = -1 } = {}) {
  const dir = `${TMP}/${name}`;
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  let n = 0;
  await cursor(pg, true);
  const rec = {
    async frame(k = 1) {
      const f = `${dir}/f${String(n).padStart(4, "0")}.png`;
      await pg.screenshot({ path: f, clip });
      for (let i = 0; i < k; i++) { if (i) execFileSync("cp", [f, `${dir}/f${String(n).padStart(4, "0")}.png`]); n++; }
    },
    /** Moves the pointer to (x, y) in `steps`, one frame each. */
    async move(x, y, steps = 6, down = false) {
      const from = await pg.evaluate(() => { const c = document.getElementById("hm-cursor"); return [parseFloat(c.style.left) || 640, parseFloat(c.style.top) || 400]; });
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, e = t * t * (3 - 2 * t);
        await pg.mouse.move(from[0] + (x - from[0]) * e, from[1] + (y - from[1]) * e);
        await pg.waitForTimeout(30);
        await rec.frame();
      }
    },
    async click(x, y, hold = 4) {
      await rec.move(x, y);
      await pg.mouse.down(); await pg.mouse.up();
      await pg.waitForTimeout(250);
      await rec.frame(hold);
    },
    /** A drag from where the pointer is to (x, y), with `button`. */
    async drag(x, y, steps = 12, button = "left") {
      await pg.mouse.down({ button });
      await rec.move(x, y, steps);
      await pg.mouse.up({ button });
      await pg.waitForTimeout(150);
      await rec.frame(2);
    },
    async key(k, hold = 4) { await pg.keyboard.press(k); await pg.waitForTimeout(400); await rec.frame(hold); },
  };
  await play(rec);
  await cursor(pg, false);
  const cw = clip?.width ?? 1280, ch = clip?.height ?? 800;
  const W = Math.min(w, cw), H = Math.round((ch * W) / cw / 2) * 2;
  const files = readdirSync(dir).sort();
  const p = files[poster < 0 ? files.length + poster : poster];
  ffmpeg(["-i", `${dir}/${p}`, "-vf", `scale=${W}:${H}:flags=lanczos`, "-quality", "82", join(OUT, `${name}.webp`)]);
  ffmpeg(["-framerate", String(fps), "-i", `${dir}/f%04d.png`, "-vf", `scale=${W}:${H}:flags=lanczos`, "-loop", "0", "-c:v", "libwebp_anim", "-lossless", "0", "-quality", "62", "-compression_level", "6", join(OUT, `${name}.anim.webp`)]);
  note(name, W, H, true);
  console.log(`anim ${name} ${W}×${H} ${files.length} frames ${(size(join(OUT, `${name}.anim.webp`)) / 1024).toFixed(0)} KB`);
}

export const idle = async pg => {
  await pg.waitForTimeout(200);
  await pg.waitForFunction(() => document.querySelector("#mc-busy")?.hidden !== false, null, { timeout: 180000 });
  await pg.waitForTimeout(150);
};
export const screenOf = (pg, p) => pg.evaluate(p => {
  const v = window.__sv.viewer, q = new (v.camera.position.constructor)(...p).project(v.camera), r = v.renderer.domElement.getBoundingClientRect();
  return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height];
}, p);
export async function openFiles(pg, paths) {
  await pg.click("#file-btn");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
  await fc.setFiles(paths);
  await idle(pg); await pg.waitForTimeout(800); await idle(pg);
}
export const rect = (pg, sel) => pg.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) }; });

const want = process.argv.slice(2);
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, scene] of Object.entries(SCENES)) {
    if (want.length && !want.includes(name)) continue;
    const t0 = Date.now();
    try { await scene(); } catch (e) { console.log(`FAIL ${name}: ${e.message.split("\n")[0]}`); }
    console.log(`scene ${name} ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 0).replace(/],/g, "],\n") + "\n");
  }
}
