// Mechanical mates by hand (FRS-mechanisms MM1, tests AT-MM1-…): rack and pinion, linear coupler, universal joint
// and path, each made with real clicks in the Mate panel of the packaged app.
import { open, snap, idle, clickAt, check, finish, cmd, skTool, screenOf } from "./lib.mjs";
import { plateAndPin, faceSpot, doc, CYL } from "./mates.mjs";

/** A screen point on a visible edge of shown part i that passes `test`. */
const edgeSpot = (pg, i, test) => pg.evaluate(([i, test]) => {
  const v = window.__sv.viewer, fn = new Function("e", `return (${test})(e)`), r = v.renderer.domElement.getBoundingClientRect();
  const part = v.parts[i], cam = v.camera;
  for (const e of part.data.edges) {
    if (!fn(e)) continue;
    // Points between the polyline's points, away from its ends (a vertex is picked within 7 px of an end).
    const n = e.pts.length / 3, at = [];
    for (let k = 1; k + 1 < n; k++) at.push([e.pts[k * 3], e.pts[k * 3 + 1], e.pts[k * 3 + 2]]);
    for (let k = 0; k + 1 < n; k++) for (const f of [0.5, 0.3, 0.7]) at.push([0, 1, 2].map(j => e.pts[k * 3 + j] * (1 - f) + e.pts[(k + 1) * 3 + j] * f));
    for (const p of at) {
      const w = v.toWorld(part, p), s = w.clone().project(cam);
      if (Math.abs(s.x) > 0.9 || Math.abs(s.y) > 0.9) continue;
      const h = v.pickMeshes({ x: s.x, y: s.y });
      if (!h || h.point.distanceTo(w) > 0.02 * v.modelSize) continue;
      return [r.left + ((s.x + 1) / 2) * r.width, r.top + ((1 - s.y) / 2) * r.height];
    }
  }
  return null;
}, [i, test]);

const draft = pg => pg.evaluate(() => { const m = window.__sv.asm.mating; return m && { type: m.type, a: m.a?.face, b: m.b?.face, ratio: m.ratio, problem: m.problem }; });
const enabled = (pg, type) => pg.evaluate(t => { const b = document.querySelector(`#asm-pm [data-mt="${t}"]`); return !!b && !b.disabled; }, type);
const mates = pg => pg.evaluate(() => (window.__sv.asm.doc.mates ?? []).map(m => ({ type: m.type, ratio: m.ratio, a: m.a.face, b: m.b.face, value: m.value, mode: m.pathMode })));

/** Mate: click a then b, pick `type`, set the ratio, ✓ and close. Returns what the draft held before ✓. */
async function mate(pg, a, b, type, { ratio, before, first } = {}) {
  // `first` = both picked before the command, the second with Ctrl.
  if (!first) { await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400); }
  await clickAt(pg, a); await pg.waitForTimeout(400);
  await clickAt(pg, b, first ? { modifiers: ["Control"] } : undefined); await pg.waitForTimeout(700);
  if (first) { await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(500); }
  const on = await enabled(pg, type);
  if (!on) console.log("not offered", type, await draft(pg), await pg.evaluate(() => { const a = window.__sv.asm, m = a.mating; return m && [m.a, m.b].map(r => r && a.worldGeo?.(r)); }), await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent)));
  if (!on) { await pg.click('#asm-pm [data-a="cancel"]').catch(() => {}); return { on }; }
  await pg.click(`#asm-pm [data-mt="${type}"]`); await pg.waitForTimeout(500);
  if (before) await before();
  if (ratio !== undefined) { const i = pg.locator("#asm-pm [data-ratio]"); await i.fill(String(ratio)); await i.press("Tab"); await pg.waitForTimeout(400); }
  const d = await draft(pg);
  const img = await snap(pg, `mate-${type}`);
  await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(1200); await idle(pg);
  if (await pg.isVisible('#asm-pm [data-a="ok"]')) { await pg.click('#asm-pm [data-a="ok"]').catch(() => {}); await pg.waitForTimeout(500); }
  return { on, d, img };
}
async function undo(pg, vp) {
  await pg.mouse.move(vp[0], vp[1] + 180);
  await pg.keyboard.press("Control+z"); await pg.waitForTimeout(900); await idle(pg);
}

const { browser, pg } = await open("mechmates");
const vp = await plateAndPin(pg);
const straight = "e => e.type === 'line'";

// MM-1: the pin's cylinder and a straight edge of the plate: Rack and pinion, ratio = the pin's radius (10 mm per radian).
{
  const pc = await faceSpot(pg, 1, CYL), edge = await edgeSpot(pg, 0, straight);
  const r = pc && edge ? await mate(pg, pc, edge, "rack") : { on: false };
  if (!r.on) console.log("MM-1 types", await pg.evaluate(() => [...document.querySelectorAll("#asm-pm [data-mt]")].filter(b => !b.disabled).map(b => b.dataset.mt)));
  const m = (await mates(pg)).at(-1);
  check("MM-1", r.on && m?.type === "rack" && Math.abs((m.ratio ?? 0) - 10) < 1e-6 && !r.d?.problem, "Rack and pinion fits a cylinder and a straight edge; the ratio starts at the pinion radius", { pc: !!pc, edge: !!edge, on: r.on, draft: r.d ?? (await draft(pg)), mate: m }, r.img);
  if (m?.type === "rack") await undo(pg, vp);
}

// MM-2: the pin's cylinder and the plate's hole: Linear coupler with ratio 2.
{
  const pc = await faceSpot(pg, 1, CYL), hc = await faceSpot(pg, 0, CYL);
  const r = pc && hc ? await mate(pg, pc, hc, "coupler", { ratio: 2 }) : { on: false };
  const m = (await mates(pg)).at(-1);
  check("MM-2", r.on && m?.type === "coupler" && Math.abs((m.ratio ?? 0) - 2) < 1e-6, "Linear coupler between two axes keeps the typed ratio", { draft: r.d, mate: m }, r.img);
  if (m?.type === "coupler") await undo(pg, vp);
}

// MM-3: the same two cylinders: Universal joint.
{
  const pc = await faceSpot(pg, 1, CYL), hc = await faceSpot(pg, 0, CYL);
  const r = pc && hc ? await mate(pg, pc, hc, "ujoint") : { on: false };
  const m = (await mates(pg)).at(-1);
  check("MM-3", r.on && m?.type === "ujoint", "Universal joint between two shafts", { draft: r.d, mate: m }, r.img);
  if (m?.type === "ujoint") await undo(pg, vp);
}

// MM-4: a part with an elliptical edge; the pin's round top edge on that edge = Path, at 25 % along.
{
  // A 160 × 100 plate with an elliptical hole, as a person draws it.
  await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200);
  await pg.click('#mc-tools [data-c="sk:rect"]');
  await clickAt(pg, await screenOf(pg, [-80, -50, 0])); await clickAt(pg, await screenOf(pg, [80, 50, 0]));
  await pg.keyboard.press("Escape");
  await skTool(pg, "ellipse");
  await clickAt(pg, await screenOf(pg, [0, 0, 0])); await clickAt(pg, await screenOf(pg, [55, 0, 0])); await clickAt(pg, await screenOf(pg, [10, 28, 0]));
  await pg.keyboard.press("Escape");
  await pg.click('#mc-tools [data-c="extrude"]'); await pg.waitForTimeout(800);
  const dp = await pg.$('#mc-pm input[data-num="depth"]'); await dp.fill("10"); await dp.press("Enter"); await idle(pg);
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  const track = await pg.evaluate(() => window.__sv.modeller?.doc?.name ?? document.querySelector("#doc")?.textContent ?? "");
  // Back to the assembly and insert the track.
  await pg.locator("#doc-tabs [data-dt]", { hasText: /Assembly|Сборка/ }).first().click(); await pg.waitForTimeout(1200); await idle(pg);
  await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300);
  const items = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent));
  const item = items.findIndex(x => /\.(mcadprt|mcadasm|step)/.test(x) && x.includes(String(track).trim().split(/\s/)[0])) ;
  await pg.locator("#asm-menu button").nth(item >= 0 ? item : items.findLastIndex(x => /\.(mcadprt|mcadasm|step)/.test(x))).click();
  await pg.waitForTimeout(500);
  await clickAt(pg, [vp[0] + 240, vp[1] + 120]); await pg.waitForTimeout(1500); await idle(pg);
  await pg.mouse.move(vp[0], vp[1]); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
  const parts = await pg.evaluate(() => window.__sv.viewer.parts.length);
  const ti = parts - 1;
  const curve = await edgeSpot(pg, ti, "e => e.type !== 'line' && e.type !== 'circle' && e.type !== 'arc'");
  const rim = await edgeSpot(pg, 1, "e => e.type === 'circle' || e.type === 'arc'");
  const r = curve && rim ? await mate(pg, curve, rim, "path", {
    first: true,
    before: async () => {
      const mode = pg.locator('#asm-pm [data-a="pmode"]');
      if (await mode.count()) { await mode.selectOption("pct").catch(() => {}); await pg.waitForTimeout(300); }
      const v = pg.locator('#asm-pm [data-a="pval"]');
      if (await v.count()) { await v.fill("25"); await v.press("Tab"); await pg.waitForTimeout(500); }
    },
  }) : { on: false };
  const m = (await mates(pg)).at(-1);
  const bad = await pg.evaluate(() => window.__sv.asm.solveBad?.() ?? []);
  if (!r.on) console.log("MM-4", { curve, rim }, await pg.evaluate(([x, y]) => { const e = window.__sv.asm.host.edgeAt?.(x, y); return e && { idx: e.idx, edge: e.edge, end: e.end, type: window.__sv.viewer.parts[e.idx]?.data.edges[e.edge]?.type }; }, rim));
  check("MM-4", r.on && m?.type === "path" && /^@p:/.test(m.a + m.b) , "Path mate on an elliptical edge, placed by percent along it", { parts, curve: !!curve, rim: !!rim, items, draft: r.d, mate: m, bad }, r.img ?? await snap(pg, "path"));
  // Edited and closed with ✓, the path mate keeps its place: 25 %, not free to slide.
  if (r.on) {
    const keep = () => pg.evaluate(() => { const q = window.__sv.asm.doc.mates.at(-1); return [q.type, q.pathMode, q.value]; });
    const was = await keep();
    if (await pg.isVisible('#asm-pm [data-a="cancel"]')) await pg.click('#asm-pm [data-a="cancel"]');
    await pg.locator("#asm-tree .ft-mate").last().dblclick(); await pg.waitForTimeout(500);
    const shown = await pg.inputValue('#asm-pm [data-a="pmode"]').catch(() => "none"), img = await snap(pg, "path-edit");
    await pg.click('#asm-pm [data-a="ok"]'); await pg.waitForTimeout(800); await idle(pg);
    const now = await keep();
    check("MM-4-edit", was[1] === "pct" && shown === "pct" && JSON.stringify(was) === JSON.stringify(now), "Edit mate on the path mate keeps its percent", { was, shown, now }, img);
  }
}

check("MM-0", pg.errors.length === 0, "no errors in the console", pg.errors.slice(0, 5));
await finish(browser, pg);
