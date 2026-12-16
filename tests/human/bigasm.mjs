// Large assembly mode (docs/improvements-program.md item 2, FR-ASM-040..046): open time, memory, frames a second
// and picking of big assemblies in the packaged app. Files from tests/fixtures/big/make-bigasm.ts in BIGASM
// (default /mnt/project-files/improvements/bigasm). ONLY = a,b. Results also in $HT_OUT/bigasm.json.
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { open, snap, check, results, OUT, saveModel } from "./lib.mjs";

const DIR = process.env.BIGASM || "/mnt/project-files/improvements/bigasm";
const want = k => !process.env.ONLY || process.env.ONLY.split(",").includes(k);
const rssMB = () => Math.round(execSync("ps -eo rss=,comm= | grep -Ei 'chrom|headless' || true").toString().split("\n").reduce((s, l) => s + (parseInt(l) || 0), 0) / 1024);
const { browser, pg } = await open("bigasm", process.env.Q || "");
await pg.setViewportSize({ width: 1280, height: 800 });

async function timedOpen(file, comps) {
  let peak = rssMB();
  const id = setInterval(() => { peak = Math.max(peak, rssMB()); }, 250);
  const t0 = Date.now();
  await pg.click("#file-btn");
  const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
  await fc.setFiles([`${DIR}/${file}`]);
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 0, null, { timeout: 1200000 });
  const first = (Date.now() - t0) / 1000;
  await pg.waitForFunction(n => window.__sv.viewer.parts.length >= n, comps, { timeout: 1200000 });
  const shown = (Date.now() - t0) / 1000;
  // built = the kernel's build answered (a file saved by the app shows its stored meshes before that)
  // lightweight (FR-ASM-041, a saved file at or past Settings ▸ Assemblies ▸ Open lightweight from): nothing is built
  await pg.waitForFunction(() => (window.__sv.asm.isLight || window.__sv.asm.builtN > 0) && !window.__sv.asm.building, null, { timeout: 1200000 });
  const all = (Date.now() - t0) / 1000;
  await pg.waitForTimeout(3000);
  clearInterval(id);
  return { file, light: await pg.evaluate(() => window.__sv.asm.isLight), first, shown, all, peak, settled: rssMB(), parts: await pg.evaluate(() => window.__sv.viewer.parts.length), errors: pg.errors.slice(-3) };
}
async function fps() {
  const box = await pg.locator("#viewport").boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await pg.evaluate(() => { window.__frames = 0; const f = () => { window.__frames++; window.__raf = requestAnimationFrame(f); }; f(); });
  const t0 = Date.now();
  await pg.mouse.move(cx, cy); await pg.mouse.down();
  for (let i = 0; i < 40; i++) { await pg.mouse.move(cx + 5 * i, cy + 2 * i); await pg.waitForTimeout(25); }
  await pg.mouse.up();
  const n = await pg.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__frames; });
  return +(n / ((Date.now() - t0) / 1000)).toFixed(1);
}
// 2c (FR-ASM-042): time per picture while the view turns, simpler meshes on and off (gl.finish waits for the
// software GL), and what the batch drew.
async function turning(lod) {
  return pg.evaluate(async lod => {
    const v = window.__sv.viewer, gl = v.renderer.getContext(), T = window.__sv.THREE ?? null;
    v.batch.lodEnabled = lod;
    const tgt = v.controls.target, cam = v.camera;
    const cpu = [], all = [];
    for (let i = 0; i < 24; i++) {
      const dx = cam.position.x - tgt.x, dy = cam.position.y - tgt.y, a = 0.03;
      cam.position.x = tgt.x + dx * Math.cos(a) - dy * Math.sin(a);
      cam.position.y = tgt.y + dx * Math.sin(a) + dy * Math.cos(a);
      cam.lookAt(tgt);
      v.lastMoveAt = performance.now();
      const t0 = performance.now();
      v.render();
      const t1 = performance.now();
      gl.finish();
      cpu.push(t1 - t0); all.push(performance.now() - t0);
      await new Promise(r => setTimeout(r, 0));
    }
    const med = a => +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1);
    const lodInfo = { ...v.batch.lod };
    v.lastMoveAt = -Infinity; v.batch.lodEnabled = true; v.render();
    return { cpu: med(cpu), finish: med(all), lod: lodInfo, info: { calls: v.renderer.info.render.calls, tris: v.renderer.info.render.triangles } };
  }, lod);
}
// R2-3: the still picture with simpler meshes on and off (read back right after drawing).
async function stillDiff() {
  return pg.evaluate(() => {
    const v = window.__sv.viewer, gl = v.renderer.getContext();
    const grab = () => { v.lastMoveAt = -Infinity; v.render(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
    v.batch.lodEnabled = true; const a = grab();
    v.batch.lodEnabled = false; const b = grab();
    v.batch.lodEnabled = true; v.render();
    let d = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) d++;
    return { share: +(100 * d / (a.length / 4)).toFixed(3), pixels: d };
  });
}
const rows = [];
// SAVED=1 opens the files the app saved (with their display meshes, as users' files are): SAVE=1 writes them first.
const tag = process.env.SAVED ? "-saved" : "";
for (const [k, file0, comps] of [["a", "big-a.mcadasm", 500], ["b", "big-b.mcadasm", 2000]]) {
  if (!want(k)) continue;
  const file = file0.replace(".mcadasm", `${tag}.mcadasm`);
  const r = await timedOpen(file, comps);
  if (process.env.SAVE) {
    const { renameSync } = await import("node:fs");
    const tmp = await saveModel(pg, `${OUT}/save`);
    renameSync(tmp, `${DIR}/${file0.replace(".mcadasm", "-saved.mcadasm")}`);
  }
  r.fps = await fps();
  await pg.waitForTimeout(800);
  if (!process.env.NOLOD) {
    r.turnLod = await turning(true);
    r.turnFull = await turning(false);
    r.still = await stillDiff();
    check(`BA-${k}-lod`, r.turnLod.lod.tris < r.turnFull.info.tris && r.still.share < 0.5, "while turning fewer triangles are drawn; the still picture is the same (R2-3)", { lod: r.turnLod, full: r.turnFull, still: r.still });
  }
  r.batch = await pg.evaluate(() => ({ on: window.__sv.viewer.batch.active, parts: window.__sv.viewer.batch.count, builds: window.__sv.viewer.batch.builds }));
  // R2-4: a click on a component still picks it (Smart measure shows what was hit).
  const box = await pg.locator("#viewport").boundingBox();
  // on a component's middle (the middle of the view may be a gap between parts)
  const at = await pg.evaluate(() => { const v = window.__sv.viewer, p = v.parts[Math.floor(v.parts.length / 2)], c = p.group.localToWorld(p.center.clone()).project(v.camera);
    return { x: (c.x + 1) / 2 * v.size.x, y: (1 - c.y) / 2 * v.size.y }; });
  await pg.mouse.click(box.x + at.x, box.y + at.y);
  await pg.waitForTimeout(600);
  r.picked = (await pg.locator(r.light ? ".toast" : "#readout").last().textContent().catch(() => "") || "").trim().slice(0, 80);
  rows.push(r);
  console.log(JSON.stringify(r));
  check(`BA-${k}-pick`, r.picked.length > 0, r.light ? "a click on a lightweight component says faces need the parts built" : "a click on a component still measures it", r.picked);
  check(`BA-${k}`, r.parts >= comps && !r.errors.length, `${file}: ${comps} components open and turn`, r, await snap(pg, `open-${k}`));
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="close-all"]').catch(() => {}); await pg.waitForTimeout(1500);
}
writeFileSync(`${OUT}/bigasm.json`, JSON.stringify(rows, null, 1));
await browser.close();
console.log(results.filter(r => !r.ok).length ? "FAIL" : "PASS");
