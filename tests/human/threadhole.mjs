// Chamfer the thread ends on a through hole (Andrey 2026-12-26): it came on one side only. A 10 mm block, a hole through
// it, Cosmetic thread on its top rim, Modelled + Chamfer the thread ends: a countersink on both faces, also with a
// length typed in, and on the copy a linear pattern of the hole and its thread makes (it never built).
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
import { sketchOn, circle, pick, num, tick, ok, view } from "./funclib.mjs";
import { editRow } from "./smwlib.mjs";
const { browser, pg } = await open("threadhole");
const settled = async () => { await pg.waitForFunction(() => document.querySelector("#mc-busy").hidden, null, { timeout: 180000 }); await idle(pg); };
/** Volume, failed features, and how wide each face is open round (x, 0): the largest radius of a round edge there. */
const st = (xs = [0]) => pg.evaluate(xs => {
  const m = window.__sv.model, l = m.last(), d = window.__sv.viewer.parts[0].data;
  const at = (x, z) => { let r = 0; for (const e of d.edges) if (e.center && Math.hypot(e.center[0] - x, e.center[1], e.center[2] - z) < 0.05) r = Math.max(r, e.radius ?? 0); return r; };
  return { v: l.props.volume, bad: l.statuses.filter(s => !s.ok).map(s => s.message), rims: xs.map(x => [at(x, 10), at(x, 0)]), thread: m.store.doc.features.find(f => f.type === "thread") ?? null };
}, xs);
await makeBlock(pg, 60, 40, 10);
await sketchOn(pg, [12, 8, 10]);
await circle(pg, [0, 0, 10], [4.25, 0, 10]);
await cmd(pg, "Cut"); await pg.waitForTimeout(800);
await pick(pg, "end", "through");
await ok(pg);
await pg.keyboard.press("Escape");
await view(pg, "iso"); await pg.waitForTimeout(900);
let S = await st();
const r0 = S.rims[0][0];
check("TH1", !S.bad.length && r0 > 4 && r0 < 4.5 && Math.abs(S.rims[0][1] - r0) < 1e-3, "a hole of about Ø 8.5 through a 10 mm block", S);
// The rim of the hole on the top face, on the side away from the camera's near wall.
await cmd(pg, "Cosmetic thread"); await pg.waitForTimeout(600);
await clickAt(pg, await screenOf(pg, [r0 * Math.SQRT1_2, r0 * Math.SQRT1_2, 10])); await settled();
await tick(pg, "modelled"); await settled();
await tick(pg, "threadChamfer"); await settled();
const text = await pg.evaluate(() => document.querySelector("#mc-pm").textContent);
const img0 = await snap(pg, "panel");
check("TH2", /each open end it reaches/.test(text) && /Up to the end of the cylinder/.test(text), "the panel says that each open end of the hole gets a countersink", { text: text.slice(0, 400) }, img0);
await ok(pg); await settled(); await pg.keyboard.press("Escape");
const both = (s, i = 0) => s.rims[i].every(r => Math.abs(r - r0 - s.thread.chamfer.v) < 0.02);
S = await st();
const top = await snap(pg, "top");
await view(pg, "bottom"); await pg.waitForTimeout(1200);
const bottom = await snap(pg, "bottom");
check("TH3", !S.bad.length && both(S), "up to the end: both faces are open to the hole's radius + the chamfer", { r0, ...S }, top);
check("TH3-under", both(S), "the picture from below shows the countersink", {}, bottom);
// The same with a length typed in: the thickness of the block.
await view(pg, "iso"); await pg.waitForTimeout(900);
await editRow(pg, "Thread");
await pg.waitForSelector('#mc-pm input[data-k="upToEnd"]');
await tick(pg, "upToEnd", false); await settled();
await num(pg, "length", 10); await settled();
await ok(pg); await settled(); await pg.keyboard.press("Escape");
S = await st();
await view(pg, "bottom"); await pg.waitForTimeout(1200);
check("TH4", !S.bad.length && S.thread.upToEnd !== true && S.thread.length.v === 10 && both(S), "length 10 mm typed in: both faces again", { r0, ...S }, await snap(pg, "length"));
// The hole and its thread picked in the tree, then Linear pattern along the block's front edge.
await view(pg, "iso"); await pg.waitForTimeout(900);
const row = text => pg.locator("#mc-tree .ft-row", { hasText: text }).last();
await row("Cut1").click(); await row("Thread1").click({ modifiers: ["Control"] }); await idle(pg);
await cmd(pg, "Linear pattern"); await pg.waitForTimeout(600);
await pg.click('#mc-pm [data-focus="dir"]').catch(() => {});
await clickAt(pg, await screenOf(pg, [10, -20, 10])); await settled();
await num(pg, "spacing", 20); await num(pg, "count", 2); await settled();
await snap(pg, "pattern-preview");
await ok(pg); await settled(); await pg.keyboard.press("Escape");
const one = 60 * 40 * 10 - S.v;
const D = await pg.evaluate(() => window.__sv.model.store.doc.features.at(-1));
S = await st([0, 20, -20]);
const copy = [1, 2].map(i => S.rims[i]).find(r => r[0] > 0) ?? [0, 0];
check("TH5", !S.bad.length && D.type === "lpattern" && D.features.length === 2 && both(S) && copy.every(r => Math.abs(r - r0 - 1) < 0.02) && Math.abs(60 * 40 * 10 - S.v - 2 * one) < 2, "the copy of the threaded hole is open on both faces too and takes the same volume", { copy, one, two: 24000 - S.v, bad: S.bad, seeds: D.features }, await snap(pg, "pattern"));
await finish(browser, pg);
