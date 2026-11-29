// Shared steps for the sheet metal and weldments hands-on scripts (real clicks and keys; window.__sv only read).
import { idle, screenOf, clickAt, cmd } from "./lib.mjs";

export const state = pg => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode();
  return {
    feats: m.store.doc.features.map(f => `${f.type}:${f.name}${f.suppressed ? "-" : ""}`),
    v: l?.props?.volume, bodies: l?.props?.bodies ?? l?.bodies?.length,
    bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => `${s.id}: ${s.message}`),
    warn: (l?.statuses ?? []).filter(s => s.ok && (s.message || s.warning)).map(s => s.warning ?? s.message),
    mode: md.kind, focus: md.focus, draft: md.draft ? structuredClone(md.draft) : null,
    bends: l?.sheet?.bends?.length,
  };
});
export const ok = async pg => { await idle(pg); if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await idle(pg); };
export const cancel = async pg => { if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel"); await idle(pg); };
export const blank = async pg => { await pg.mouse.click(8, 450); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
/** Types a value into a panel number field (data-num / data-int / data-sm) and tabs out. */
export async function num(pg, key, v) {
  await idle(pg);
  for (let k = 0; k < 3; k++) {
    const e = await pg.$(`#mc-pm input[data-num="${key}"], #mc-pm input[data-int="${key}"], #mc-pm input[data-sm="${key}"]`);
    if (!e) return false;
    try { await e.fill(String(v)); await e.press("Tab"); await idle(pg); return true; } catch { await pg.waitForTimeout(300); }
  }
  return false;
}
/** Starts a sketch on a standard plane by its button label ("Top (XY)", "Front (XZ)", "Right (YZ)"). */
export async function sketchOn(pg, plane) {
  await cmd(pg, "Sketch");
  await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: plane }).last().click();
  await pg.waitForTimeout(1200);
}
export const tool = async (pg, c) => { await pg.click(`#mc-tools [data-c="${c}"]`); await pg.waitForTimeout(100); };
/** A polyline through world points with the Line tool (Esc twice ends it). */
export async function polyline(pg, pts) {
  await tool(pg, "sk:line");
  for (const p of pts) await clickAt(pg, await screenOf(pg, p));
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  await pg.waitForTimeout(150);
}
export async function rect(pg, a, b) {
  await tool(pg, "sk:rect");
  await clickAt(pg, await screenOf(pg, a));
  await clickAt(pg, await screenOf(pg, b));
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(150);
}
/** Turns the view to look from direction d (read-only helper: the same as a view button). */
export const look = (pg, d) => pg.evaluate(d => { const v = window.__sv.viewer; v.viewFrom(new v.camera.position.constructor(...d)); }, d).then(() => pg.waitForTimeout(400));
/** The drag arrows of the open feature: key, grip and a point `by` mm further along the arrow, on screen. */
export const arrows = (pg, by = 10) => pg.evaluate(by => {
  const as = window.__sv.modeller.arrows ?? [], v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect();
  const scr = p => { const q = p.clone().project(v.camera); return [r.left + ((q.x + 1) / 2) * r.width, r.top + ((1 - q.y) / 2) * r.height]; };
  return as.map(a => { const g = a.obj.position.clone().addScaledVector(a.dir, a.scale * 0.8); return { key: a.key, from: scr(g), to: scr(g.clone().addScaledVector(a.dir, by)) }; });
}, by);
export async function drag(pg, from, to, steps = 8) {
  await pg.mouse.move(from[0], from[1]); await pg.waitForTimeout(80);
  await pg.mouse.down();
  for (let i = 1; i <= steps; i++) { await pg.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps); await pg.waitForTimeout(50); }
  await pg.mouse.up();
  await idle(pg);
}
export const near = (a, b, tol = 1) => typeof a === "number" && Math.abs(a - b) <= tol;
/** Opens a feature of the tree for editing by double-click on its row. */
export async function editRow(pg, text, last = false) {
  const rows = pg.locator("#mc-tree .ft-row", { hasText: text });
  const row = last ? rows.last() : rows.first();
  await row.dblclick();
  await pg.waitForTimeout(600);
  await idle(pg);
  if ((await pg.evaluate(() => window.__sv.model.mode().kind)) === "none") {
    await row.click({ button: "right" }); await pg.waitForTimeout(200);
    await pg.locator("#mc-menu button", { hasText: "Edit feature" }).first().click().catch(() => {});
    await pg.waitForTimeout(600); await idle(pg);
  }
}
