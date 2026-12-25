// Catching the points and edges of another component while editing in context, by hand. Reference: fan-cover.mcadasm, a
// cover (76 × 76 × 3) 11 mm in front of a fan flange with Ø4 holes at ±35, ±35; in the cover's coordinates the
// flange's front face is at z = -11 and every hole centre must land on exactly (±35, ±35) of the cover's face.
//   CS-1  turned view: the Point tool on the fan's hole centre makes a point held there (0 DOF, external reference)
//   CS-2  the fan's own hole edge lights up while its centre is caught
//   CS-3  a click on the rim of the fan's hole with Select picks and lights the fan's edge, no copy on the cover
//   CS-4  straight on, with the hole hidden behind the cover: caught too
//   CS-5  a loose point dragged onto the hole centre is held there
//   CS-6  Circle: its centre goes on the hole centre
//   CS-7  Line from the flange's corner to the middle of its edge
//   CS-8  Dimension from an own point to the fan's hole centre reads the true distance
//   CS-9  quick snap Centre takes it from farther away
//   CS-10 the Point tool on the part's own hole centre makes a point too
//   CS-11 Ctrl held, the Centre box off, or the assembly Off: nothing is caught
//   CS-12 the Hole command: a click over the fan's hole puts the hole there, held to it
//   CS-13 a 3D sketch point lands on the hole centre
//   CS-14 back in the assembly the fan moves 1 mm: the cover's hole follows
//   CS-15 a hole tilted 30° to the sketch (the lug): the Point tool catches its centre, held there, and names it
//   CS-16 a circle and a dimension from the tilted hole's centre
//   CS-17 the Hole command over the tilted hole; the lug turned to 45°: the cover's hole follows
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles, clickAt, screenOf, cmd } from "./lib.mjs";

const { browser, pg } = await open("ctxsnap");
const only = (process.env.ONLY || "").split(",").filter(Boolean);
const ed = () => pg.evaluate(() => {
  const m = window.__sv.modeller.mode; if (m.kind !== "sketch") return null;
  const e = m.editor, s = e.sk, used = new Set(s.ents.flatMap(x => [x.a, x.b, x.c]).filter(Boolean)); s.ents.filter(x => x.t === 'point' && x.ref).forEach(x => used.add(x.id));
  const P = id => { const q = s.ents.find(x => x.id === id); return q ? [q.x, q.y] : null; };
  return { free: s.ents.filter(x => x.t === "point" && !used.has(x.id)).map(x => [x.x, x.y]), circles: s.ents.filter(x => x.t === "circle" && !x.cons).map(x => P(x.c)), lines: s.ents.filter(x => x.t === "line" && !x.cons).map(x => [P(x.a), P(x.b)]),
    refs: s.ents.filter(x => x.ref).length, ctx: s.rels.filter(r => r.ext?.ctx).map(r => r.ext.ctx.label), rels: s.rels.filter(r => !r.ext).map(r => r.t), dof: e.info.dof, lit: e.litCount, sel: e.selection.size, marker: e.marker.visible, says: document.querySelector('#mc-status').textContent, head: document.querySelector('.pm-entprops h4')?.textContent,
    dims: s.dims.map(d => [d.t, d.val.v]) };
});
const near = (a, b, tol = 1e-6) => !!a && a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < tol);
/** Turns the view with the middle button from the middle of the drawing area, as a person does. */
const tilt = async (dx = 60, dy = -50) => {
  await pg.mouse.move(700, 620);
  await pg.mouse.down({ button: "middle" });
  for (let i = 1; i <= 5; i++) { await pg.mouse.move(700 + dx * i / 5, 620 + dy * i / 5); await pg.waitForTimeout(40); }
  await pg.mouse.up({ button: "middle" });
  await pg.waitForTimeout(500);
};
const hover = async (p, off = [0, 0]) => { const [x, y] = await screenOf(pg, p); await pg.mouse.move(x + off[0] - 4, y + off[1] - 3); await pg.waitForTimeout(60); await pg.mouse.move(x + off[0], y + off[1]); await pg.waitForTimeout(150); };
const tool = k => pg.click(`#mc-tools [data-c="sk:${k}"]`).catch(async () => { await cmd(pg, { point: "Point", circle: "Circle", line: "Line", dim: "Dimension" }[k]); });
const undoAll = async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); for (let i = 0; i < 12 && (await ed()).free.length + (await ed()).circles.length + (await ed()).lines.length + (await ed()).dims.length + (await ed()).refs > 0; i++) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(120); } };
const row = async (id, fn) => { if (only.length && !only.includes(id)) return; try { await fn(); } catch (e) { check(id, false, "the step ran", { error: String(e).slice(0, 300) }, await snap(pg, `${id}-error`)); } };
const H = [35, 35, -11];
// The hole seen past the cover's edge on the turned view (H is hidden behind the cover there).
const S = [-35, -35, -11];

await openFiles(pg, [resolve("tests/fixtures/ai/fan-cover.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 60000 });
await idle(pg);
const inContext = async () => {
  await pg.locator("#asm-tree .ft-row").filter({ hasText: /\) Cover/ }).first().click({ button: "right" });
  await pg.locator(".mc-menu button").filter({ hasText: "Edit in context" }).first().click();
  await pg.waitForFunction(() => document.querySelector("#mc-ret .mc-ctxlook"), null, { timeout: 60000 });
  await idle(pg);
  await pg.click('#mc-ret input[name="mc-ctxlook"][value="solid"]');
};
await inContext();
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await clickAt(pg, await screenOf(pg, [10, 10, 3]));
await pg.waitForTimeout(1500); await idle(pg);
await tilt();

await row("CS-1", async () => {
  await tool("point");
  await hover(S);
  const h = await ed(), i1 = await snap(pg, "hover-centre");
  check("CS-2", h.lit === 1 && h.marker && /Centre point · Fan/.test(h.says), "the fan's hole edge lights up and the ring shows where the point goes", h, i1);
  await clickAt(pg, await screenOf(pg, S));
  const s = await ed();
  check("CS-1", s.free.length === 1 && near(s.free[0], [-35, -35]) && s.dof === 0 && s.ctx.join().includes("Fan") && s.rels.includes("coincident"), "turned view: a point on the fan's hole centre is held there", s, await snap(pg, "point"));
  await undoAll();
});
await row("CS-3", async () => {
  await pg.keyboard.press("Escape");
  const rim = [-35, -37, -11], [x, y] = await screenOf(pg, rim), c = await screenOf(pg, S);
  const k = 1.35; // a little outside the rim, away from the centre
  const at = [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k];
  await clickAt(pg, at);
  const s = await ed();
  const drawn = await pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.visible && o.userData?.skConstruction) n++; }); return n; });
  await pg.mouse.move(700, 850);
  await pg.waitForTimeout(150);
  const after = await ed();
  check("CS-3", s.sel === 1 && s.refs === 1 && s.ctx.join().includes("Fan") && after.lit === 1 && drawn === 0 && s.head === "Edge of Fan", "a click on the fan's hole edge picks it there; no copy is drawn on the cover", { s, after: after.lit, drawn }, await snap(pg, "edge-picked"));
  await undoAll();
});
await row("CS-5", async () => {
  await tool("point");
  await clickAt(pg, await screenOf(pg, [15, 20, 3]));
  await pg.keyboard.press("Escape");
  const a = await screenOf(pg, [15, 20, 3]), b = await screenOf(pg, H);
  await pg.mouse.move(...a); await pg.waitForTimeout(80); await pg.mouse.down();
  for (let i = 1; i <= 8; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await pg.waitForTimeout(40); }
  const im = await snap(pg, "drag");
  await pg.mouse.up(); await pg.waitForTimeout(200);
  const s = await ed();
  check("CS-5", s.free.length === 1 && near(s.free[0], [35, 35]) && s.dof === 0, "a loose point dragged onto the fan's hole centre is held there", s, im);
  await undoAll();
});
await row("CS-6", async () => {
  await tool("circle");
  await clickAt(pg, await screenOf(pg, H)); await clickAt(pg, await screenOf(pg, [25, 25, 3]));
  const s = await ed();
  check("CS-6", s.circles.length === 1 && near(s.circles[0], [35, 35]) && s.dof === 1, "a circle drawn from the fan's hole centre is centred on it (only its size is free)", s, await snap(pg, "circle"));
  await undoAll();
});
await row("CS-7", async () => {
  await tool("line");
  await clickAt(pg, await screenOf(pg, [40, 40, -11])); await clickAt(pg, await screenOf(pg, [40, 0, -11]));
  await pg.keyboard.press("Escape");
  const s = await ed();
  check("CS-7", s.lines.length === 1 && near(s.lines[0][0], [40, 40]) && near(s.lines[0][1], [40, 0]) && s.dof === 0, "a line takes the flange's corner and the middle of its edge", s, await snap(pg, "line"));
  await undoAll();
});
await row("CS-8", async () => {
  await tool("point"); await clickAt(pg, await screenOf(pg, [10, 25, 3])); await pg.keyboard.press("Escape");
  await tool("dim");
  await clickAt(pg, await screenOf(pg, [10, 25, 3])); await clickAt(pg, await screenOf(pg, H));
  await clickAt(pg, await screenOf(pg, [18, 38, 3]));
  await pg.waitForTimeout(200); await pg.keyboard.press("Enter"); await pg.waitForTimeout(200);
  const s = await ed(), p = s.free[0] ?? [NaN, NaN], want = Math.hypot(35 - p[0], 35 - p[1]);
  const v = s.dims[0]?.[1], okv = s.dims.length === 1 && [want, Math.abs(35 - p[0]), Math.abs(35 - p[1])].some(w => Math.abs(w - v) < 0.02);
  check("CS-8", okv && s.ctx.join().includes("Fan"), "a dimension from an own point to the fan's hole centre", { s, want }, await snap(pg, "dim"));
  await undoAll();
});
await row("CS-10", async () => {
  await tool("point"); await clickAt(pg, await screenOf(pg, [-20, 0, 3]));
  const s = await ed();
  check("CS-10", s.free.length === 1 && near(s.free[0], [-20, 0]) && s.dof === 0, "the Point tool on the cover's own hole centre makes a point held there", s, await snap(pg, "own-centre"));
  await undoAll();
});
const T = a => [20, -56 - 4 * Math.sin(a * Math.PI / 180), 8 + 4 * Math.cos(a * Math.PI / 180) - 20], L = T(30);
await row("CS-15", async () => {
  await tool("point"); await hover(L);
  const h = await ed(), im = await snap(pg, "tilted-hover");
  await clickAt(pg, await screenOf(pg, L));
  const s = await ed();
  check("CS-15", h.lit === 1 && /Centre point · Lug/.test(h.says) && s.free.length === 1 && near(s.free[0], [20, L[1]], 1e-5) && s.dof === 0 && s.ctx.join() === "Lug", "the centre of a hole tilted to the sketch plane is caught and held", { h: h.says, s }, im);
  await undoAll();
});
await row("CS-16", async () => {
  await tool("circle"); await clickAt(pg, await screenOf(pg, L)); await clickAt(pg, await screenOf(pg, [26, L[1], 3]));
  const s = await ed();
  await undoAll();
  await tool("point"); await clickAt(pg, await screenOf(pg, [10, 25, 3])); await pg.keyboard.press("Escape");
  await tool("dim"); await clickAt(pg, await screenOf(pg, [10, 25, 3])); await clickAt(pg, await screenOf(pg, L)); await clickAt(pg, await screenOf(pg, [45, -10, 3]));
  await pg.waitForTimeout(200); await pg.keyboard.press("Enter"); await pg.waitForTimeout(200);
  const d = await ed(), v = d.dims[0]?.[1], want = [10, 25 - L[1], Math.hypot(10, 25 - L[1])];
  check("CS-16", s.circles.length === 1 && near(s.circles[0], [20, L[1]], 1e-5) && s.dof === 1 && d.dims.length === 1 && want.some(w => Math.abs(w - v) < 0.02) && d.ctx.join() === "Lug", "a circle and a dimension start from the tilted hole's centre", { s, d, want }, await snap(pg, "tilted-dim"));
  await undoAll();
});
await row("CS-9", async () => {
  await tool("point");
  await pg.click('#mc-quick [data-fly="qsnap"]'); await pg.locator("#mc-menu button").filter({ hasText: "Centre point" }).click();
  const [x, y] = await screenOf(pg, H);
  await clickAt(pg, [x + 14, y - 12]);
  const s = await ed();
  check("CS-9", s.free.length === 1 && near(s.free[0], [35, 35]), "quick snap Centre takes the hole centre 18 px away", s, await snap(pg, "quick"));
  await undoAll();
});
await row("CS-11", async () => {
  const at = await screenOf(pg, H), r = {};
  await tool("point"); await clickAt(pg, at, { modifiers: ["Control"] }); r.ctrl = await ed(); await undoAll();
  await pg.locator(".snaps input[data-snap=center]").click();
  await tool("point"); await clickAt(pg, at); r.box = await ed(); await undoAll();
  await pg.locator(".snaps input[data-snap=center]").click();
  await pg.click('#mc-ret input[name="mc-ctxlook"][value="hidden"]');
  await tool("point"); await clickAt(pg, at); r.off = await ed(); await undoAll();
  await pg.click('#mc-ret input[name="mc-ctxlook"][value="solid"]');
  check("CS-11", Object.values(r).every(s => s.free.length === 1 && s.ctx.length === 0), "Ctrl, the Centre box off and the assembly Off all place a free point", Object.fromEntries(Object.entries(r).map(([k, s]) => [k, [s.free, s.ctx]])));
});
await row("CS-4", async () => {
  await pg.keyboard.press("Escape"); await pg.keyboard.press("n"); await pg.waitForTimeout(1200);
  await tool("point"); await clickAt(pg, await screenOf(pg, [-35, 35, -11]));
  const s = await ed();
  check("CS-4", s.free.length === 1 && near(s.free[0], [-35, 35]) && s.dof === 0, "straight on, the hole hidden behind the cover is caught", s, await snap(pg, "hidden"));
  await undoAll();
});
await pg.keyboard.press("Escape");
await pg.click("#mc-cancel").catch(() => {});
await idle(pg);
await pg.keyboard.press("Escape");
await row("CS-13", async () => {
  await tilt(80, -60);
  await cmd(pg, "3D Sketch"); await pg.waitForTimeout(400);
  await clickAt(pg, await screenOf(pg, H)); await clickAt(pg, await screenOf(pg, [35, -35, -11]));
  const pts = await pg.evaluate(() => window.__sv.modeller.mode.draft?.pts?.map(p => p.p) ?? []);
  check("CS-13", pts.length === 2 && near(pts[0], H, 1e-4) && near(pts[1], [35, -35, -11], 1e-4), "3D sketch points land on the fan's hole centres", { pts }, await snap(pg, "sk3d"));
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  if (await pg.isVisible("#mc-cancel")) await pg.click("#mc-cancel");
  await idle(pg);
});
await row("CS-12", async () => {
  await cmd(pg, "Hole"); await idle(pg);
  await clickAt(pg, await screenOf(pg, [5, 20, 3])); await pg.waitForTimeout(1200); await idle(pg);
  // the point where the face was clicked goes; the Point tool again
  await undoAll();
  await tool("point");
  await clickAt(pg, await screenOf(pg, H));
  const s = await ed();
  await pg.click('#mc-pm [data-hsk="type"]'); await pg.waitForTimeout(800); await idle(pg);
  const again = await pg.evaluate(() => window.__sv.modeller.mode.kind);
  await clickAt(pg, await screenOf(pg, [35, -35, -11])); await pg.waitForTimeout(1000); await idle(pg);
  const s2 = await ed();
  const img = await snap(pg, "hole-positions");
  if (s2) { await pg.click('#mc-pm [data-hsk="type"]'); await pg.waitForTimeout(800); await idle(pg); }
  await clickAt(pg, await screenOf(pg, L)); await pg.waitForTimeout(1000); await idle(pg);
  const s3 = await ed();
  if (s3) { await pg.click("#mc-ok"); await pg.waitForTimeout(800); await idle(pg); }
  if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
  await idle(pg);
  const hole = await pg.evaluate(() => { const h = window.__sv.modeller.doc.features.find(f => f.type === "hole"); return h && { pts: h.pts, volume: window.__sv.model.last().props.volume }; });
  check("CS-12", s?.free.length === 1 && near(s.free[0], [35, 35]) && hole?.pts.length === 3 && near(hole.pts[1], [35, -35], 1e-6) && near(hole.pts[2], [20, L[1]], 1e-5) && s2?.dof === 0, "the Hole command puts holes over the fan's holes, held to them", { s, again, s2, hole }, img);
});
await row("CS-14", async () => {
  await pg.locator("#mc-ret button").filter({ hasText: "Return to assembly" }).click();
  await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 60000 }); await idle(pg);
  await pg.locator("#asm-tree .ft-row").filter({ hasText: /\) Fan/ }).first().click();
  await pg.locator("#asm-tools button").filter({ hasText: "Float" }).click(); await idle(pg);
  await pg.click('#asm-tools [data-ac="move"]');
  await pg.waitForSelector("#asm-pm input[data-pose]", { timeout: 8000 });
  const x = pg.locator('#asm-pm input[data-pose="x"]'); await x.fill("1"); await x.press("Enter");
  await pg.waitForTimeout(1500); await pg.waitForFunction(() => !window.__sv.asm.building, null, { timeout: 60000 }); await idle(pg);
  // the walls of the cover's new holes as built
  const xs = await pg.evaluate(() => window.__sv.viewer.parts.flatMap(p => p.data.faces.filter(f => f.type === "cylinder" && f.centroid[2] > 19).map(f => (f.center ?? f.centroid)[0])).filter(x => x > 30));
  check("CS-14", xs.length >= 2 && xs.every(x => Math.abs(x - 36) < 1e-3), "back in the assembly the fan moves 1 mm along X: the cover's holes follow", { xs }, await snap(pg, "follows"));
});
await row("CS-17", async () => {
  await pg.locator("#asm-pm [data-a=ok]").click().catch(() => {});
  await pg.locator("#asm-tree .ft-row").filter({ hasText: /\) Lug/ }).first().click();
  if (await pg.locator("#asm-tools button").filter({ hasText: "Float" }).count()) { await pg.locator("#asm-tools button").filter({ hasText: "Float" }).click(); await idle(pg); }
  await pg.click('#asm-tools [data-ac="move"]');
  const x = pg.locator('#asm-pm input[data-pose="rx"]'); await x.fill("45"); await x.press("Enter");
  await pg.waitForTimeout(1500); await pg.waitForFunction(() => !window.__sv.asm.building, null, { timeout: 60000 }); await idle(pg);
  // the hole lies outside the cover, so its place is read from the part's position sketch as rebuilt
  const got = await pg.evaluate(() => { const d = window.__sv.asm.doc; for (const k in d.parts) { const s = d.parts[k].doc?.features.find(f => f.type === "sketch" && f.rels.some(r => r.ext?.pt)); if (s) return s.rels.find(r => r.ext?.pt).ext.ctx.geo.center; } return null; });
  const w = T(45);
  check("CS-17", got && Math.abs(got[1] - w[1]) < 1e-4 && Math.abs(got[2] - w[2]) < 1e-4, "the lug turned to 45°: the reference in the cover follows its hole's centre", { got, w }, await snap(pg, "tilt-follows"));
});
await finish(browser, pg);
