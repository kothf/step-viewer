// Dimension values sit by their arrows (1.860.0): a new linear dimension's value is centred between the
// extension lines wherever the cursor is along the line, just past an arrow when the arrows are outside, a dragged
// value stays where it is dropped with the dimension line running on to it, and it snaps back near its place.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish } from "./lib.mjs";
const { browser, pg } = await open("dimtext");
const P = (x, y) => screenOf(pg, [x, y, 0]);
const tool = async c => { await pg.click(`#mc-tools [data-c="${c}"]`); await pg.waitForTimeout(100); };
/** Screen facts of a dimension: label centre and size, arrow tips (extension line feet), arrows in/out. */
const facts = id => pg.evaluate(id => {
  const ed = window.__sv.model.editor(), d = id ? ed.sk.dims.find(x => x.id === id) : ed.sk.dims.at(-1);
  const g = ed.linearEnds(d), r = window.__sv.viewer.renderer.domElement.getBoundingClientRect();
  const S = p => { const s = ed.screen(p); return [s[0] + r.left, s[1] + r.top]; };
  const el = [...document.querySelectorAll("#sk-layer .sk-dim")].find(e => e.dataset.id === d.id), b = el.getBoundingClientRect();
  return { id: d.id, t: d.t, v: d.val.v, arrows: ed.arrowsOf(d), fa: S(g.fa), fb: S(g.fb), c: [b.left + b.width / 2, b.top + b.height / 2], w: b.width, h: b.height };
}, id);
const along = f => { const u = [f.fb[0] - f.fa[0], f.fb[1] - f.fa[1]], L = Math.hypot(...u) || 1; return { s: ((f.c[0] - f.fa[0]) * u[0] + (f.c[1] - f.fa[1]) * u[1]) / L, L, off: Math.abs((f.c[0] - f.fa[0]) * u[1] - (f.c[1] - f.fa[1]) * u[0]) / L }; };
const placeDim = async (on, at) => {
  await clickAt(pg, on);
  await pg.mouse.move(at[0], at[1], { steps: 6 }); await pg.waitForTimeout(80);
  await clickAt(pg, at);
  await pg.waitForTimeout(300);
  const box = await pg.$(".mod-in");
  if (box) { await box.press("Enter"); await pg.waitForTimeout(300); }
};

await pg.click("#new-part");
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await tool("sk:rect");
await clickAt(pg, await P(-40, -25)); await clickAt(pg, await P(40, 25));
await clickAt(pg, await P(50, -25)); await clickAt(pg, await P(53, 25));
await pg.keyboard.press("Escape");

// D1: the 80 mm top side, the value placed 150 px to the left of the line's middle (as in the photo).
await tool("sk:dim");
const top = await P(0, 25);
await placeDim(top, [top[0] - 150, top[1] - 50]);
let f = await facts(), a = along(f);
const img1 = await snap(pg, "centred");
check("DT-1", f.arrows === "in" && Math.abs(a.s - a.L / 2) <= 2 && a.off <= 2, "a new dimension's value sits centred on its line between the arrows, wherever the cursor was along it", { ...a, arrows: f.arrows }, img1);
const d1 = f.id;

// D2: the 3 mm wide strip's top: arrows outside, the value just past the arrow on the cursor's side.
const stop = await P(51.5, 25);
await placeDim(stop, [stop[0] + 120, stop[1] - 40]);
f = await facts(); a = along(f);
const img2 = await snap(pg, "short");
const past = a.s < 0 ? -a.s : a.s - a.L;
check("DT-2", f.arrows === "out" && past > 0 && past <= 18 + f.w / 2 + 3 + 3 && a.off <= 2, "a short dimension's value sits just past its outside arrow on the cursor's side", { past, w: f.w, arrows: f.arrows }, img2);

// Drag D1's value 260 px along its line: it stays there; then back near the middle: it snaps to the middle.
await tool("sk:select");
f = await facts(d1);
await pg.mouse.move(f.c[0], f.c[1]); await pg.mouse.down();
await pg.mouse.move(f.c[0] + 130, f.c[1], { steps: 5 }); await pg.mouse.move(f.c[0] + 260, f.c[1], { steps: 5 }); await pg.mouse.up();
await pg.waitForTimeout(200);
let g = await facts(d1); a = along(g);
const img3 = await snap(pg, "dragged-out");
check("DT-3", (a.s > a.L + 20 || a.s < -20) && a.off <= 2, "a dragged value stays where it is dropped beyond the extension line (the dimension line runs on to it)", a, img3);
await pg.mouse.move(g.c[0], g.c[1]); await pg.mouse.down();
const mid = [(g.fa[0] + g.fb[0]) / 2 + 6, (g.fa[1] + g.fb[1]) / 2];
await pg.mouse.move((g.c[0] + mid[0]) / 2, g.c[1], { steps: 5 }); await pg.mouse.move(mid[0], g.c[1], { steps: 5 }); await pg.mouse.up();
await pg.waitForTimeout(200);
g = await facts(d1); a = along(g);
check("DT-4", Math.abs(a.s - a.L / 2) <= 1, "dragged back within 10 px of the middle, the value snaps to it", a, await snap(pg, "snapped"));

// Fully define: every new linear label lies within its extension lines.
await pg.keyboard.press("Escape");
await pg.click('#mc-pm [data-a="fulldef"]').catch(() => {});
await pg.waitForTimeout(800);
const all = await pg.evaluate(() => window.__sv.model.editor().sk.dims.map(d => d.id));
const out = [];
for (const id of all) {
  const ff = await facts(id).catch(() => null);
  if (!ff || ff.arrows !== "in") continue;
  const aa = along(ff);
  if (aa.s < -2 || aa.s > aa.L + 2) out.push({ id, ...aa });
}
check("DT-5", all.length > 2 && out.length === 0, "Fully define puts every value between its extension lines", { dims: all.length, out }, await snap(pg, "fully-defined"));
await finish(browser, pg);
