// Axis picks, number fields and previews as Andrey asked on 2026-12-28 (a circular pattern of tapped holes on a disc):
// NF-1 the disc's side is an axis, shown as a line, and its cosmetic threads are copied; NF-2 the arrows, NF-3 the wheel
// and NF-4 the keys of a number field, held to its limits and to the steps of Settings; NF-5 Preview off, outlines and
// a slow pattern's automatic outlines; NF-6 ✓ on a copy that cannot be built stays open; NF-7 steps typed in Settings.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish, openFiles } from "./lib.mjs";
import { treeRow, num, pick, tick, ok } from "./funclib.mjs";
const { browser, pg } = await open("numfields");
await openFiles(pg, ["tests/fixtures/patterns/tapped-disc.mcadprt"]);
const V0 = await pg.evaluate(() => window.__sv.model.last().props.volume);
const st = () => pg.evaluate(() => {
  const m = window.__sv.model, l = m.last(), md = m.mode(), d = md.draft ?? m.store.doc.features.at(-1), out = { copies: 0, axis: 0, shades: 0, rings: 0 };
  window.__sv.viewer.scene.traverse(o => { if (o.userData.quickCopies) out.copies = o.userData.quickCopies; if (o.userData.axisPick) out.axis++; if (o.userData.threadShade) out.shades++; if (o.userData.rings) out.rings = o.userData.rings / 288; });
  return { mode: md.kind, slow: md.slow, d: JSON.parse(JSON.stringify(d)), v: l.props?.volume, bad: l.statuses.filter(s => !s.ok).map(s => s.message), n: m.store.doc.features.length, ...out };
});
const field = k => `#mc-pm input[data-num="${k}"], #mc-pm input[data-int="${k}"]`;
const val = k => pg.$eval(field(k), e => e.value);
/** Presses the up or down arrow at a field's right end with the mouse. */
const arrow = async (sel, up = true, opts = {}) => {
  const b = await pg.locator(sel).first().boundingBox();
  await pg.mouse.move(b.x + b.width - 9, b.y + b.height * (up ? 0.25 : 0.75));
  for (const k of opts.keys ?? []) await pg.keyboard.down(k);
  await pg.mouse.down(); await pg.waitForTimeout(opts.hold ?? 30); await pg.mouse.up();
  for (const k of opts.keys ?? []) await pg.keyboard.up(k);
  await pg.waitForTimeout(450); await idle(pg);
};

// A circular pattern of the hole feature: the disc's round side as the axis.
await treeRow(pg, "Hole1");
await cmd(pg, "Circular pattern"); await idle(pg);
await clickAt(pg, await screenOf(pg, [60 * Math.SQRT1_2, -60 * Math.SQRT1_2, 15])); await idle(pg);
let s = await st();
const box = await pg.$eval('#mc-pm [data-focus="dir"]', e => e.textContent);
check("NF-1", s.d.axis?.face && s.axis === 1 && /Axis of Extrude1/.test(box), "a click on the disc's side is the axis, named and drawn as a line", { box, lines: s.axis }, await snap(pg, "axis"));
await num(pg, "angle", 40); await num(pg, "count", 3); await idle(pg);
s = await st();
check("NF-1b", s.shades === 12 && s.rings === 12, "each of the 12 holes has its cosmetic thread", { shades: s.shades, rings: s.rings, warn: s.bad }, await snap(pg, "threads"));

// Arrows.
await num(pg, "angle", 90);
await arrow(field("count")); const c1 = await val("count");
await arrow(field("count"), false); const c2 = await val("count");
await arrow(field("angle")); const a1 = await val("angle");
await arrow(field("angle"), true, { keys: ["Shift"] }); const a2 = await val("angle");
await arrow(field("angle"), false, { keys: ["Alt"] }); const a3 = await val("angle");
s = await st();
check("NF-2", c1 === "4" && c2 === "3" && a1 === "95" && a2 === "145" && a3 === "144.5" && s.d.count === 3 && Math.abs(s.d.angle.v - 144.5 * Math.PI / 180) < 1e-9, "the arrows step by 1 and 5°, Shift ×10, Alt ×0.1, and the feature follows", { c1, c2, a1, a2, a3 }, await snap(pg, "arrows"));
await arrow(field("count"), true, { hold: 1000 }); const held = +(await val("count"));
check("NF-2b", held > 6, "holding an arrow goes on stepping, across the panel's redraws", { held });
await num(pg, "count", 2); await arrow(field("count"), false); await arrow(field("count"), false);
check("NF-2c", (await val("count")) === "1", "a count stops at 1", { v: await val("count") });

// The wheel: over the field being edited only; the panel scrolls elsewhere.
await num(pg, "count", 3); await num(pg, "angle", 90);
const wheel = async (sel, dy) => { const b = await pg.locator(sel).first().boundingBox(); await pg.mouse.move(b.x + 30, b.y + b.height / 2); await pg.mouse.wheel(0, dy); await pg.waitForTimeout(400); await idle(pg); };
await pg.click('#mc-pm h3');
await wheel(field("count"), -100); const w0 = await val("count");
await pg.click(field("count"), { position: { x: 20, y: 8 } });
await wheel(field("count"), -100); const w1 = await val("count");
await wheel(field("count"), 100); const w2 = await val("count");
await wheel(field("angle"), 100); const w3 = await val("angle");
check("NF-3", w0 === "3" && w1 === "4" && w2 === "3" && w3 === "90", "the wheel changes the field being edited, not one it passes over", { w0, w1, w2, w3 });
await pg.focus(field("angle")); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowDown"); await pg.waitForTimeout(500); await idle(pg);
const focused = await pg.evaluate(() => document.activeElement?.dataset.num);
check("NF-4", (await val("angle")) === "80" && focused === "angle", "↓ twice: 80°, and the field keeps the focus", { v: await val("angle"), focused });
await num(pg, "angle", "2*45"); await pg.focus(field("angle")); await pg.keyboard.press("ArrowUp"); await pg.waitForTimeout(400);
check("NF-4b", (await val("angle")) === "2*45" && (await pg.locator(".toast", { hasText: "expression" }).count()) > 0, "an expression is left alone, with a word why", { v: await val("angle") });

// Preview.
await pick(pg, "livePreview", "off"); s = await st();
check("NF-5", Math.abs(s.v - V0) < 1e-6 && !s.copies, "Preview off: the part as it was", { v: s.v, V0 }, await snap(pg, "off"));
await pick(pg, "livePreview", "quick"); s = await st();
check("NF-5b", Math.abs(s.v - V0) < 1e-6 && s.copies === +(await val("count")) - 1, "Outlines: the part as it was with two outlined copies", { copies: s.copies }, await snap(pg, "outlines"));
await num(pg, "angle", 20); await num(pg, "count", 3);
const t0 = Date.now();
await pg.focus(field("count")); for (let i = 0; i < 3; i++) await pg.keyboard.press("ArrowUp");
await pg.waitForFunction(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.quickCopies) n = o.userData.quickCopies; }); return n === 5; }, null, { timeout: 5000 });
const quickMs = Date.now() - t0;
check("NF-5c", quickMs < 1500, "outlines follow the count at once", { ms: quickMs }, await snap(pg, "slots-outlined"));
await pick(pg, "livePreview", "auto"); await idle(pg); s = await st();
const built = s.v; const slow = s.slow;
await pg.focus(field("count")); await pg.keyboard.press("ArrowUp"); await pg.waitForTimeout(600); await idle(pg);
s = await st();
const help = await pg.locator('[data-v="preview"]').textContent().catch(() => "");
check("NF-5d", built < V0 && slow > 0 && s.copies === 6 && /they are outlined/.test(help), "Automatic: built once, and outlined from then on since it takes long", { slow, help }, await snap(pg, "auto-slow"));
const n = s.n, t1 = Date.now();
await ok(pg); s = await st();
check("NF-5e", s.mode === "none" && s.n === n + 1 && !s.bad.length && s.v < built, "✓ builds the copies", { ms: Date.now() - t1, v: s.v }, await snap(pg, "built"));

// A pattern that misses the body is not made.
await cmd(pg, "Linear pattern").catch(() => {}); await idle(pg);
await pg.keyboard.press("Escape"); await idle(pg);
await treeRow(pg, "Hole1"); await cmd(pg, "Linear pattern"); await idle(pg);
await clickAt(pg, await screenOf(pg, [15 * Math.SQRT1_2, -15 * Math.SQRT1_2, 45])); await idle(pg);
await num(pg, "spacing", 500); await pick(pg, "livePreview", "off");
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok"); await pg.waitForTimeout(500); await idle(pg);
s = await st();
const err = await pg.locator("#mc-pm .pm-err").textContent().catch(() => "");
check("NF-6", s.mode === "feature" && /No copy touches the body/.test(err), "✓ with Preview off builds first: copies beside the part keep the panel open with the reason", { err }, await snap(pg, "refused"));
await pick(pg, "livePreview", "auto");
await pg.keyboard.press("Escape"); await idle(pg);

// Settings.
await pg.keyboard.press("Control+,"); await pg.waitForSelector("#prefs-dlg");
await pg.click("#pt-units");
await pg.selectOption('[data-step="angStep"]', "15"); await pg.selectOption('[data-step="lenStep"]', "");
await pg.fill('[data-p="lenStep"]', "0.2"); const pic = await snap(pg, "settings");
await pg.selectOption('[data-p="wheelStep"]', "hover");
await pg.click('#prefs-dlg [data-a="ok"]'); await pg.waitForTimeout(300);
await treeRow(pg, "Hole1"); await cmd(pg, "Linear pattern"); await idle(pg);
const l0 = +(await val("spacing")); await wheel(field("spacing"), -100); const l1 = +(await val("spacing"));
check("NF-7", Math.abs(l1 - l0 - 0.2) < 1e-9, "a typed length step of 0.2 and the wheel over a field that is not being edited", { l0, l1 }, pic);
await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
await finish(browser, pg);
