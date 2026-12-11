// Helpers for the functional runners (funcpart.mjs, …): every action is a real click, drag or key on the packaged
// app; window.__sv is only read, to find where things are on screen and to check what a command made.
import { idle, clickAt, screenOf, cmd, check, snap } from "./lib.mjs";

export const near = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;
export const rel = (a, b, r = 0.01) => typeof a === "number" && Math.abs(a - b) <= Math.abs(b) * r;

/** The live part: features, volume, solid count, failed features, face count. */
export const part = pg => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return {
    feats: m.store.doc.features.map(f => f.type),
    names: m.store.doc.features.map(f => f.name),
    v: l?.props?.volume, area: l?.props?.area, solids: l?.props?.bodies ?? l?.bodies?.length,
    bodies: l?.bodies?.length, faces: l?.faceNames?.length, sheets: l?.sheetFaces,
    bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => `${s.id}: ${s.message}`),
    warn: (l?.statuses ?? []).filter(s => s.ok && s.message).map(s => s.message),
    mode: md.kind, focus: md.focus,
    box: l?.props?.box ?? null, curves: l?.curves ? Object.fromEntries(Object.entries(l.curves).map(([k, v]) => [k, v.length])) : {},
    regions: l?.regions ? Object.fromEntries(Object.entries(l.regions).map(([k, v]) => [k, v.length])) : {},
  };
});

/** The box of everything shown, world mm, [min, max]. */
export const shownBox = pg => pg.evaluate(() => {
  const v = window.__sv.viewer, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of v.parts ?? []) {
    if (!p.group.visible) continue;
    const pos = p.data.positions ?? p.data.position;
    if (!pos) continue;
    for (let i = 0; i < pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], pos[i + k]); hi[k] = Math.max(hi[k], pos[i + k]); }
  }
  return [lo, hi];
});

export async function newPart(pg) {
  await pg.click("#file-btn");
  await pg.click('#file-menu [data-f="new-part"]');
  await idle(pg);
}

/** Types a value into a panel number field and leaves it with Tab. */
export async function num(pg, key, v) {
  await idle(pg);
  for (let k = 0; k < 3; k++) {
    const e = await pg.$(`#mc-pm input[data-num="${key}"], #mc-pm input[data-int="${key}"]`);
    if (!e) return false;
    try { await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; } catch { await pg.waitForTimeout(300); }
  }
  return false;
}
export async function pick(pg, key, value) {
  await idle(pg);
  const s = pg.locator(`#mc-pm select[data-k="${key}"]`).first();
  await s.selectOption(String(value));
  await idle(pg);
}
/** Ticks or unticks a panel checkbox by clicking it. */
export async function tick(pg, key, on = true) {
  await idle(pg);
  const e = pg.locator(`#mc-pm input[data-k="${key}"]`).first();
  if ((await e.isChecked()) !== on) await e.click();
  await idle(pg);
}
export async function focusBox(pg, key) {
  await pg.click(`#mc-pm [data-focus="${key}"], #mc-pm [data-k="focus-${key}"]`);
  await pg.waitForTimeout(150);
}
// SHOTS=1: a picture of the open command (its preview) just before ✓ and of the result after it, for a visual review
let shotId = "", shotN = 0;
export function shotScene(id) { shotId = id; shotN = 0; }
export async function shot(pg, tag) {
  if (!process.env.SHOTS) return;
  const { mkdirSync } = await import("node:fs");
  const dir = `${process.env.HT_OUT ?? "/tmp"}/vis`;
  mkdirSync(dir, { recursive: true });
  await pg.screenshot({ path: `${dir}/${shotId || "x"}-${String(++shotN).padStart(2, "0")}-${tag}.png` });
}
export async function ok(pg) {
  await idle(pg);
  await pg.waitForTimeout(process.env.SHOTS ? 500 : 0);
  await shot(pg, "preview");
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  else await pg.click('#mc-pm [data-k="ok"]');
  await idle(pg);
  await pg.waitForTimeout(300);
  await idle(pg);
  await shot(pg, "result");
}
/** Zoom to fit through the Space view picker. */
export const fit = pg => view(pg, "fit");
/** A command of the Space view picker: top, front, iso, fit, … */
export async function view(pg, nv) {
  const b = await pg.locator("#viewport canvas").first().boundingBox();
  await pg.mouse.move(b.x + 30, b.y + b.height - 30);
  await pg.locator("#viewport canvas").first().focus().catch(() => {});
  await pg.keyboard.press("Space");
  await pg.locator(`.nav-pick [data-nv="${nv}"]`).click({ timeout: 3000 });
  await pg.waitForTimeout(900);
}
/** A Features tree row while a command panel holds the tree in its fly-out. */
export async function treeRow(pg, text) {
  const fly = pg.locator("#mc-treefly .mc-treefly-h");
  if (await fly.count() && !(await pg.locator("#mc-treefly #mc-tree .ft-row").first().isVisible().catch(() => false))) await fly.click();
  await pg.locator("#mc-tree .ft-row", { hasText: text }).first().click();
  await idle(pg);
}
export async function at(pg, p, opts) { await clickAt(pg, await screenOf(pg, p), opts); await idle(pg); }

/** Sketch on a standard plane (by its button) or on the face under a world point. */
export async function sketchOn(pg, where) {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  if (typeof where === "string") await pg.getByRole("button", { name: where }).last().click();
  else await at(pg, where);
  await pg.waitForTimeout(1200);
  // The fly-out tree, once unfolded by a stray click on its header, lies over the view's top left: fold it.
  if (await pg.isVisible("#mc-treefly:not(.closed) .mc-treefly-h")) { await pg.click("#mc-treefly .mc-treefly-h"); await pg.waitForTimeout(200); }
}
export const exitSketch = async pg => { await pg.click('#mc-tools [data-c="exit"]'); await idle(pg); await pg.waitForTimeout(400); };

/** Sketch-plane coordinates → world point for the three standard planes and a face at height z. */
export const W = {
  top: (u, v, z = 0) => [u, v, z],
  front: (u, v, y = 0) => [u, y, v],
  right: (u, v, x = 0) => [x, u, v],
};
export async function rect(pg, a, b) {
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, a)); await clickAt(pg, await screenOf(pg, b));
  await pg.keyboard.press("Escape");
}
export async function circle(pg, c, r) {
  await pg.click('#mc-tools [data-c="sk:circle"]');
  await clickAt(pg, await screenOf(pg, c)); await clickAt(pg, await screenOf(pg, r));
  await pg.keyboard.press("Escape");
}
export async function line(pg, ...pts) {
  await pg.click('#mc-tools [data-c="sk:line"]');
  for (const p of pts) await clickAt(pg, await screenOf(pg, p));
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
}
export async function point(pg, p) {
  const { skTool } = await import("./lib.mjs");
  await skTool(pg, "point");
  await clickAt(pg, await screenOf(pg, p));
  await pg.keyboard.press("Escape");
}
/** Extrude of the open (or last) sketch by `depth`. */
export async function extrude(pg, depth, label = "Extrude") {
  await cmd(pg, label); await pg.waitForTimeout(800);
  await num(pg, "depth", depth);
  await ok(pg);
}
/** Smart dimension: two clicks on the item(s) then the label place, then the value typed in the Modify box. */
export async function dim(pg, picks, place, value) {
  const { skTool } = await import("./lib.mjs");
  await skTool(pg, "dim");
  for (const p of picks) await clickAt(pg, await screenOf(pg, p));
  await clickAt(pg, await screenOf(pg, place));
  await pg.waitForTimeout(300);
  const box = await pg.$(".mod-in");
  if (box) { await box.fill(String(value)); await box.press("Enter"); }
  await pg.waitForTimeout(300);
  await pg.keyboard.press("Escape");
}

/** Runs each scenario; a scenario that throws is a FAIL and the next one starts on a new part. */
export async function scenarios(pg, list) {
  const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
  for (const [id, what, fn] of list) {
    if (only.length && !only.some(o => id === o || id.startsWith(o + "-"))) continue;
    shotScene(id);
    try {
      await newPart(pg);
      await fn();
    } catch (e) {
      check(id, false, what, { error: String(e.message ?? e).split("\n")[0], page: (pg.errors ?? []).slice(-3) });
      await snap(pg, `${id}-error`).catch(() => {});
      for (let k = 0; k < 3; k++) { await pg.keyboard.press("Escape").catch(() => {}); await pg.waitForTimeout(150); }
      if (await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"))) await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
    }
  }
}

/** Length and ends of the one curve (helix, 3D curve) a feature drew: { len, a, b, zmin, zmax } per curve id. */
export const curves = pg => pg.evaluate(() => {
  const c = window.__sv.model.last()?.curves ?? {};
  const out = {};
  for (const [id, pts] of Object.entries(c)) {
    let len = 0, zmin = Infinity, zmax = -Infinity;
    for (let i = 0; i < pts.length; i++) { zmin = Math.min(zmin, pts[i][2]); zmax = Math.max(zmax, pts[i][2]); if (i) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); }
    out[id] = { len, n: pts.length, a: pts[0], b: pts[pts.length - 1], zmin, zmax };
  }
  return out;
});
/** A blind cut of a circle of radius r at (x, y) on the block's top face (z = top), depth d. */
export async function holeCut(pg, x, y, r, d, top = 20) {
  await sketchOn(pg, [x + r * 0.3 + 1, y + 1, top]);
  await circle(pg, [x, y, top], [x + r, y, top]);
  await cmd(pg, "Cut"); await pg.waitForTimeout(800);
  await pick(pg, "end", "blind");
  await num(pg, "depth", d);
  await ok(pg);
}
/** A point on the shown face whose kernel name contains `sub` (middle of its largest triangle), world mm, or null. */
export const faceSpot = (pg, sub) => pg.evaluate(sub => {
  const l = window.__sv.model.last(), p = window.__sv.viewer.parts?.[0];
  const i = (l?.faceNames ?? []).findIndex(n => n.includes(sub));
  if (i < 0 || !p) return null;
  const f = p.data.faces[i], pos = p.data.positions, idx = p.data.index;
  let best = null, area = -1;
  for (let t = f.triStart; t < f.triStart + f.triCount; t++) {
    const v = [0, 1, 2].map(k => idx[3 * t + k] * 3).map(o => [pos[o], pos[o + 1], pos[o + 2]]);
    const a = Math.hypot(...[0, 1, 2].map(k => { const u = v[1].map((x, j) => x - v[0][j]), w = v[2].map((x, j) => x - v[0][j]); return u[(k + 1) % 3] * w[(k + 2) % 3] - u[(k + 2) % 3] * w[(k + 1) % 3]; }));
    if (a > area) { area = a; best = [0, 1, 2].map(k => (v[0][k] + v[1][k] + v[2][k]) / 3); }
  }
  return best;
}, sub);
