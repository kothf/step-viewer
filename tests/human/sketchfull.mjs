// Full sketch test, hands-on part (/mnt/project-files/tests/sketch-full-tests.md, section G): a housing plate
// built by real clicks: a 9-line outline with a notch and two chamfered corners, two sketch fillets, a centre
// bore, a hexagon, a slot and two holes mirrored about a centerline, relations from K, dimensions until fully
// defined, then big dimension changes, a proportional scale of the under-defined copy, extrude, edit, undo/redo.
// Every check also measures the shape: lines reversed, loops turned over, arcs to their other side.
import { open, snap, cmd, idle, screenOf, clickAt, dblAt, check, finish, skTool, results, OUT } from "./lib.mjs";
import { writeFileSync } from "node:fs";
const { browser, pg } = await open("skfull");
const P = (x, y) => screenOf(pg, [x, y, 0]);
const tool = t => skTool(pg, t);
const sk = () => pg.evaluate(() => {
  const e = window.__sv.model.editor();
  if (!e) return null;
  const s = e.sk, pt = new Map(s.ents.filter(x => x.t === "point").map(x => [x.id, [x.x, x.y]]));
  pt.set("O", [0, 0]);
  return {
    ents: s.ents.filter(x => x.t !== "point").map(x => ({ ...x, P: Object.fromEntries(["a", "b", "c"].filter(k => typeof x[k] === "string").map(k => [k, pt.get(x[k])])) })),
    pts: Object.fromEntries(pt),
    rels: s.rels.map(r => ({ id: r.id, t: r.t, e: r.e })), dims: s.dims.map(d => ({ id: d.id, name: d.name, kind: d.t, e: d.e, v: d.val?.v, driven: !!d.driven })),
    dof: e.info?.dof, status: document.getElementById("st-skdef")?.textContent, bad: document.querySelectorAll(".sk-dim.bad, .sk-rel.bad").length,
  };
});
const near = (a, b, tol = 0.05) => typeof a === "number" && Math.abs(a - b) <= tol;
const len = l => Math.hypot(l.P.b[0] - l.P.a[0], l.P.b[1] - l.P.a[1]);
const third = l => [(2 * l.P.a[0] + l.P.b[0]) / 3, (2 * l.P.a[1] + l.P.b[1]) / 3];
// Dimension picks a fifth of the way along, clear of the relation glyphs at the middle.
const fifth = l => [(4 * l.P.a[0] + l.P.b[0]) / 5, (4 * l.P.a[1] + l.P.b[1]) / 5];
const rim = (c, a = Math.PI / 4) => [c.P.c[0] + c.r * Math.cos(a), c.P.c[1] + c.r * Math.sin(a)];
const esc2 = async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(120); };
const clicks = async pts => { for (const p of pts) await clickAt(pg, await P(...p)); };
const menuClick = async label => {
  const items = await pg.$$eval("#mc-menu button", els => els.map(e => e.textContent.trim()));
  const i = items.findIndex(t => t === label || t.startsWith(label));
  if (i < 0) { await pg.keyboard.press("Escape"); return items; }
  await pg.locator("#mc-menu button").nth(i).click(); await pg.waitForTimeout(300);
  return true;
};
const relKey = async label => { await pg.mouse.move(1300, 120); await pg.keyboard.press("k"); await pg.waitForTimeout(250); return menuClick(label); };
const modIn = async v => { const b = await pg.$(".mod-in"); if (!b) return false; await b.fill(String(v)); await b.press("Enter"); await pg.waitForTimeout(350); return true; };
/** Picks screen points of entities (first plain, the rest with Ctrl). */
const pick = async spots => { await tool("select"); await pg.keyboard.press("Escape"); for (let i = 0; i < spots.length; i++) await clickAt(pg, await P(...spots[i]), i ? { modifiers: ["Control"] } : {}); };
/** A line whose ends are (about) these points. */
const lineAt = (s, a, b) => s.ents.find(e => e.t === "line" && ((near(e.P.a[0], a[0], 2) && near(e.P.a[1], a[1], 2) && near(e.P.b[0], b[0], 2) && near(e.P.b[1], b[1], 2)) || (near(e.P.b[0], a[0], 2) && near(e.P.b[1], a[1], 2) && near(e.P.a[0], b[0], 2) && near(e.P.a[1], b[1], 2))));
const circleAt = (s, c, tol = 2) => s.ents.find(e => e.t === "circle" && near(e.P.c[0], c[0], tol) && near(e.P.c[1], c[1], tol));

/** What changed between two states: lines reversed, loops turned over, arcs flipped, distortion from a scaled copy. */
function shape(b, a) {
  const flips = [];
  let turn = 0;
  for (const e of b.ents) {
    const f = a.ents.find(x => x.id === e.id);
    if (!f) continue;
    if (e.t === "line") {
      const u = [e.P.b[0] - e.P.a[0], e.P.b[1] - e.P.a[1]], v = [f.P.b[0] - f.P.a[0], f.P.b[1] - f.P.a[1]];
      const t = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]));
      if (t > 0.75 * Math.PI) flips.push(`line ${e.id} reversed`);
      turn = Math.max(turn, t);
    } else if (e.t === "arc") {
      const sw = q => { const u = [q.P.a[0] - q.P.c[0], q.P.a[1] - q.P.c[1]], v = [q.P.b[0] - q.P.c[0], q.P.b[1] - q.P.c[1]]; let s = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); if (s <= 0) s += 2 * Math.PI; return s; };
      if (Math.abs(sw(e) - sw(f)) > Math.PI / 2) flips.push(`arc ${e.id} flipped`);
    }
  }
  const ids = Object.keys(b.pts).filter(id => a.pts[id] && id !== "O");
  const c0 = [0, 0], c1 = [0, 0];
  for (const id of ids) { c0[0] += b.pts[id][0] / ids.length; c0[1] += b.pts[id][1] / ids.length; c1[0] += a.pts[id][0] / ids.length; c1[1] += a.pts[id][1] / ids.length; }
  let sa = 0, sb = 0, ss = 0;
  for (const id of ids) { const x = b.pts[id][0] - c0[0], y = b.pts[id][1] - c0[1], X = a.pts[id][0] - c1[0], Y = a.pts[id][1] - c1[1]; sa += x * X + y * Y; sb += x * Y - y * X; ss += x * x + y * y; }
  const k = sa / ss, m = sb / ss;
  let worst = 0, size = 0;
  for (const id of ids) { const x = b.pts[id][0] - c0[0], y = b.pts[id][1] - c0[1], X = a.pts[id][0] - c1[0], Y = a.pts[id][1] - c1[1]; worst = Math.max(worst, Math.hypot(k * x - m * y - X, m * x + k * y - Y)); size = Math.max(size, Math.hypot(X, Y)); }
  return { flips, turnDeg: Math.round(turn * 1800 / Math.PI) / 10, distortion: Math.round(worst / size * 1e5) / 1e3, scale: Math.round(Math.hypot(k, m) * 1e4) / 1e4 };
}
/** Signed area of the outline (the 9-line loop plus fillet arcs, by its corner points in order). */
const outlineArea = (s, ids) => ids.reduce((t, id, i) => { const p = s.pts[id], q = s.pts[ids[(i + 1) % ids.length]]; return t + p[0] * q[1] - p[1] * q[0]; }, 0) / 2;

await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
if (process.env.STOP) setTimeout(async () => { await browser.close(); process.exit(0); }, 9e5);

// ---------- G1: draw everything by clicks ----------
const OUTLINE = [[-80, -50], [80, -50], [80, 20], [55, 50], [15, 50], [15, 38], [-15, 38], [-15, 50], [-55, 50], [-80, 20]];
await tool("cline"); await clicks([[0, -65], [0, 70]]); await esc2();
await tool("line"); await clicks([...OUTLINE, OUTLINE[0]]); await esc2();
await tool("fillet");
{ const fr = await pg.$('#mc-pm input[data-a="fr"]'); if (fr) { await fr.fill("10"); await fr.press("Enter"); await pg.waitForTimeout(200); } }
await clickAt(pg, await P(-80, -50)); await clickAt(pg, await P(80, -50)); await esc2();
await tool("circle"); await clicks([[0, 0], [15, 0]]); await esc2();
await tool("polygon"); await clicks([[0, -30], [8, -30]]); await esc2();
await tool("slot"); await clicks([[-55, -30], [-55, 0], [-50, 0]]); await esc2();
await tool("circle"); await clicks([[-65, -38], [-61, -38]]); await esc2();
await tool("circle"); await clicks([[-40, 30], [-36, 30]]); await esc2();
let s = await sk();
const nOutline = OUTLINE.filter((p, i) => !!lineAt(s, p, OUTLINE[(i + 1) % OUTLINE.length])).length;
check("G1-draw", nOutline >= 7 && s.ents.filter(e => e.t === "arc").length >= 4 && s.ents.filter(e => e.t === "circle" && !e.cons).length === 3,
  "outline (10 lines; the bottom line and the two sides trimmed by the fillets), 2 sketch fillets, bore, hexagon, slot and 2 holes drawn by clicks",
  { nOutline, dims: s.dims, fillets: s.ents.filter(e => e.t === "arc").map(a => Math.round(Math.hypot(a.P.a[0] - a.P.c[0], a.P.a[1] - a.P.c[1]) * 100) / 100), lines: s.ents.filter(e => e.t === "line" && !e.cons).length, arcs: s.ents.filter(e => e.t === "arc").length, circles: s.ents.filter(e => e.t === "circle").length, dof: s.dof }, await snap(pg, "drawn"));

// Mirror the slot and the two holes about the centerline.
{
  const slotArcs = s.ents.filter(e => e.t === "arc" && near(e.P.c[0], -55, 2));
  const slotLines = s.ents.filter(e => e.t === "line" && !e.cons && near((e.P.a[0] + e.P.b[0]) / 2, -55, 7) && near((e.P.a[1] + e.P.b[1]) / 2, -15, 3));
  const h1 = circleAt(s, [-65, -38]), h2 = circleAt(s, [-40, 30]);
  await pick([third(slotLines[0]), third(slotLines[1]), [slotArcs[0].P.c[0], slotArcs[0].P.c[1] + 5 * Math.sign(slotArcs[0].P.c[1] + 15)], [slotArcs[1].P.c[0], slotArcs[1].P.c[1] + 5 * Math.sign(slotArcs[1].P.c[1] + 15)], rim(h1), rim(h2), [0, -60]]);
  await pg.click('#mc-tools [data-c="skmirror"]').catch(() => {});
  await pg.waitForTimeout(500);
  await esc2();
}
s = await sk();
check("G1-mirror", !!circleAt(s, [65, -38]) && !!circleAt(s, [40, 30]) && s.ents.filter(e => e.t === "arc" && near(e.P.c[0], 55, 2)).length === 2,
  "Mirror copies the slot and both holes to the other side with symmetric relations", { symmetric: s.rels.filter(r => r.t === "symmetric").length, circles: s.ents.filter(e => e.t === "circle").length }, await snap(pg, "mirrored"));

// ---------- G2: relations ----------
// Symmetric sides mirror the fillets' tangent points, so their two radii become one: delete the radius
// dimensions the fillets came with now (an under-defined plate), as a person would.
await tool("select");
for (const d of s.dims) {
  const box = await pg.locator(`.sk-dim[data-id="${d.id}"]`).first().boundingBox().catch(() => null);
  if (!box) continue;
  await pg.keyboard.press("Escape");
  await clickAt(pg, [box.x + box.width / 2, box.y + box.height / 2]);
  await pg.keyboard.press("Delete"); await pg.waitForTimeout(250);
}
s = await sk();
check("G1-free", s.dims.length === 0, "the fillets' radius dimensions deleted: no dimension left", { dims: s.dims.length, dof: s.dof });
const before2 = s;
const sides = [lineAt(s, [80, -40], [80, 20]) ?? s.ents.find(e => e.t === "line" && near(e.P.a[0], 80, 1) && near(e.P.b[0], 80, 1)), s.ents.find(e => e.t === "line" && near(e.P.a[0], -80, 1) && near(e.P.b[0], -80, 1))];
const chamfers = [lineAt(s, [80, 20], [55, 50]), lineAt(s, [-55, 50], [-80, 20])];
const notch = [lineAt(s, [15, 50], [15, 38]), lineAt(s, [-15, 38], [-15, 50])];
const notchBottom = lineAt(s, [-15, 38], [15, 38]), topRight = lineAt(s, [15, 50], [55, 50]);
const byId = (s, e) => e && s.ents.find(x => x.id === e.id);
const relOk = [];
for (const [name, pair] of [["sides", sides], ["chamfers", chamfers], ["notch walls", notch]]) {
  if (!pair[0] || !pair[1]) { relOk.push([name, "not found"]); continue; }
  await pick([third(pair[0]), third(pair[1]), [0, -60]]);
  relOk.push([name, await relKey("Symmetric")]);
  await esc2();
}
{
  const hs = (await sk()).ents.filter(e => e.t === "circle" && !e.cons && e.r < 6);
  await pick(hs.map(rim));
  relOk.push(["picked", await pg.evaluate(() => [...window.__sv.model.editor().selection])]);
  relOk.push(["holes equal", await relKey("Equal")]);
  await esc2();
}
s = await sk();
{
  const sh = shape(before2, s);
  const R = id => s.ents.find(e => e.id === id);
  const sym = sides.every(Boolean) && near(R(sides[0].id).P.a[0], -R(sides[1].id).P.a[0], 1e-4);
  check("G2-relations", relOk.every(r => r[0] === "picked" || r[1] === true) && sym && !sh.flips.length && s.bad === 0,
    "Symmetric (sides, chamfers, notch walls) and Equal (4 holes) from K: accepted, no conflict, nothing flips", { relOk, sh, dof: s.dof, rels: s.rels.length }, await snap(pg, "related"));
}

if (process.env.STOP === "2") { await finish(browser, pg); process.exit(0); }
// ---------- G7: the under-defined plate, one dimension ×1.5 scales everything in proportion ----------
const bottom = s.ents.find(e => e.t === "line" && near(e.P.a[1], -50, 0.5) && near(e.P.b[1], -50, 0.5));
await tool("dim");
await clickAt(pg, await P(...third(bottom)));
await clickAt(pg, await P(-35, -62));
await modIn(Math.round(len(bottom) * 1000) / 1000);
await pg.keyboard.press("Escape");
const before7 = await sk();
const lone = before7.dims.at(-1);
if (!lone) check("G7-dim", false, "a dimension on the bottom line", { bottom, mod: await pg.$(".mod-in") ? "box" : "none", dims: before7.dims }, await snap(pg, "nodim"));
await tool("select");
await dblAt(pg, await pg.locator(`.sk-dim[data-id="${lone?.id}"]`).first().boundingBox().then(b => [b.x + b.width / 2, b.y + b.height / 2]));
await modIn(len(bottom) * 1.5);
s = await sk();
{
  const sh = shape(before7, s);
  check("G7-scale", sh.flips.length === 0 && sh.distortion < 1 && near(sh.scale, 1.5, 0.02),
    "under-defined plate: the only dimension ×1.5 scales the whole plate (distortion < 1 %)", { lone: lone?.v, sh }, await snap(pg, "scaled"));
}
let undos = 0;
for (; undos < 4 && (await sk()).dims.length; undos++) { await pg.keyboard.press("Control+z"); await pg.waitForTimeout(400); }
s = await sk();
check("G7-undo", s.dims.length === 0 && near(len(s.ents.find(e => e.id === bottom.id)), len(bottom), 0.01), "Ctrl+Z until the dimension is gone: the plate is back to its size", { undos, dims: s.dims.length });

// ---------- G3: dimension until fully defined ----------
const dimLine = async (l, at, v) => {
  await tool("dim"); await clickAt(pg, await P(...fifth(l))); await clickAt(pg, await P(...at)); const ok = await modIn(v); await pg.keyboard.press("Escape"); return ok;
};
const dimTwo = async (a, b, at, v) => {
  await tool("dim"); await clickAt(pg, await P(...a)); await clickAt(pg, await P(...b)); await clickAt(pg, await P(...at)); const ok = await modIn(v); await pg.keyboard.press("Escape"); return ok;
};
s = await sk();
const L = (a, b) => lineAt(s, a, b);

// Labels of dimensions `ids` on screen against the sketch's curves on screen and against each other: overlaps and
// the farthest a label lies outside the curves' screen box (px).
const labelReport = async (s, ids, others = []) => {
  const o = await P(0, 0), ex = await P(100, 0), ey = await P(0, 100);
  const M = q => [o[0] + (ex[0] - o[0]) * q[0] / 100 + (ey[0] - o[0]) * q[1] / 100, o[1] + (ex[1] - o[1]) * q[0] / 100 + (ey[1] - o[1]) * q[1] / 100];
  const segs = [];
  for (const e of s.ents) {
    if (e.t === "line") segs.push([M(e.P.a), M(e.P.b)]);
    else if (e.t === "circle") for (let i = 0; i < 48; i++) { const a = i / 48 * 2 * Math.PI, b = (i + 1) / 48 * 2 * Math.PI; segs.push([M([e.P.c[0] + e.r * Math.cos(a), e.P.c[1] + e.r * Math.sin(a)]), M([e.P.c[0] + e.r * Math.cos(b), e.P.c[1] + e.r * Math.sin(b)])]); }
  }
  const xs = segs.flat().map(q => q[0]), ys = segs.flat().map(q => q[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const rectsOf = list => pg.evaluate(ids => ids.map(id => { const el = document.querySelector(`.sk-dim[data-id="${id}"]`); if (!el || el.offsetParent === null) return null; const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), list);
  const rects = await rectsOf(ids), held = await rectsOf(others);
  const meets = (p, q, r) => { let t0 = 0, t1 = 1; const d = [q[0] - p[0], q[1] - p[1]]; for (let k = 0; k < 2; k++) { const lo = r[k] - p[k], hi = r[k + 2] - p[k]; if (Math.abs(d[k]) < 1e-9) { if (lo > 0 || hi < 0) return false; continue; } let a = lo / d[k], b = hi / d[k]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) return false; } return true; };
  const onCurve = [], onLabel = [];
  let far = 0, farId = "";
  rects.forEach((r, i) => {
    if (!r) return;
    if (segs.some(([p, q]) => meets(p, q, r))) onCurve.push(ids[i]);
    const hit = r2 => r2 && r[0] < r2[2] && r2[0] < r[2] && r[1] < r2[3] && r2[1] < r[3];
    rects.slice(0, i).forEach((r2, j) => { if (hit(r2)) onLabel.push(`${ids[j]}/${ids[i]}`); });
    held.forEach((r2, j) => { if (hit(r2)) onLabel.push(`${others[j]}/${ids[i]}`); });
    const f = Math.max(box[0] - r[0], r[2] - box[2], box[1] - r[1], r[3] - box[3]);
    if (f > far) { far = f; farId = ids[i]; }
  });
  return { n: rects.filter(Boolean).length, onCurve, onLabel, far: Math.round(far), farId, boxW: Math.round(box[2] - box[0]) };
};
const dimsOk = [];
dimsOk.push(["bottom 140", await dimLine(byId(s, bottom), [-35, -62], 140)]);
s = await sk();
dimsOk.push(["side 60", await dimLine(byId(s, sides[1]), [-95, -15], 60)]);
s = await sk();
dimsOk.push(["notch 30", await dimLine(byId(s, notchBottom), [-7, 30], 30)]);
s = await sk();
dimsOk.push(["notch depth 12", await dimLine(byId(s, notch[0]), [25, 44], 12)]);
s = await sk();
dimsOk.push(["top 40", await dimLine(byId(s, topRight), [35, 58], 40)]);
s = await sk();
{ const c = circleAt(s, [0, 0]); const q = rim(c, 3.5); dimsOk.push(["bore Ø30", await dimLine({ P: { a: q, b: q } }, [25, 18], 30)]); }
s = await sk();
{ const c = s.ents.find(e => e.t === "circle" && !e.cons && e.r < 6 && e.P.c[1] > 0 && e.P.c[0] < 0); const q = rim(c, 3.5); dimsOk.push(["hole Ø8", await dimLine({ P: { a: q, b: q } }, [c.P.c[0] - 12, c.P.c[1] - 10], 8)]); }
await pg.keyboard.press("Escape");
const handIds = new Set((await sk()).dims.map(d => d.id));
if (process.env.DUMP) await import("node:fs").then(async fs => fs.writeFileSync(process.env.DUMP, JSON.stringify(await pg.evaluate(() => { const e = window.__sv.model.editor(); return { sk: e.sk, half: e.labelHalf() }; }))));
const fd = await pg.$('#mc-pm [data-a="fulldef"]');
if (fd) { await fd.click(); await pg.waitForTimeout(1200); }
s = await sk();
check("G3-defined", dimsOk.every(d => d[1] === true) && s.dof === 0 && /Fully/.test(s.status ?? "") && s.bad === 0,
  "7 dimensions by hand (bottom, side, notch width and depth, top, bore, hole), then Fully define sketch: 0 DOF, \"Fully defined\", nothing red", { dimsOk, dof: s.dof, status: s.status, dims: s.dims.length, bad: s.bad }, await snap(pg, "defined"));

{
  const lr = await labelReport(s, s.dims.filter(d => !handIds.has(d.id)).map(d => d.id), [...handIds]);
  check("G3-labels", lr.n > 0 && !lr.onCurve.length && !lr.onLabel.length && lr.far < 0.35 * lr.boxW,
    "Fully define's labels lie on no line or circle and on no other label (hand-placed ones too), close to the sketch (within a third of its width outside it)", lr);
}
if (process.env.STOP === "3") { await finish(browser, pg); process.exit(0); }

// ---------- G4: big changes on the fully defined plate ----------
const dimByVal = (s, v, kind) => s.dims.find(d => !d.driven && near(d.v, v, 1e-3) && (!kind || d.kind === kind));
const editDim = async (v, to, kind) => {
  const s0 = await sk(), d = dimByVal(s0, v, kind);
  if (!d) return false;
  const lbl = pg.locator(`.sk-dim[data-id="${d.id}"], .sk-dim[data-dim="${d.id}"]`).first();
  const box = await lbl.boundingBox().catch(() => null);
  if (!box) return false;
  await tool("select");
  await dblAt(pg, [box.x + box.width / 2, box.y + box.height / 2]);
  return modIn(to);
};
const before4 = await sk();
const w2 = await editDim(140, 280);
s = await sk();
{
  const sh = shape(before4, s);
  const h = s.ents.filter(e => e.t === "circle" && e.r < 6);
  const xs = s.ents.filter(e => e.t === "line" && !e.cons).flatMap(e => [e.P.a[0], e.P.b[0]]);
  const inside = h.every(c => c.P.c[0] > Math.min(...xs) && c.P.c[0] < Math.max(...xs));
  const symmetric = h.every(c => h.some(o => near(o.P.c[0], -c.P.c[0], 1e-3) && near(o.P.c[1], c.P.c[1], 1e-3)));
  check("G4-width", w2 === true && near(Math.max(...xs) - Math.min(...xs), 300, 0.01) && !sh.flips.length && inside && symmetric && s.dof === 0,
    "bottom 140 → 280 (plate 160 → 300 wide) on the fully defined plate: holes stay symmetric and inside, nothing flips", { sh, span: Math.max(...xs) - Math.min(...xs), holes: h.map(c => c.P.c) }, await snap(pg, "wide"));
}
const before4b = await sk();
const hd = await editDim(8, 14);
s = await sk();
{
  const sh = shape(before4b, s);
  const h = s.ents.filter(e => e.t === "circle" && e.r < 8);
  check("G4-holes", hd === true && h.length === 4 && h.every(c => near(c.r, 7, 1e-4)) && !sh.flips.length, "hole Ø8 → Ø14: all four follow (Equal), nothing else moves", { r: h.map(c => c.r), sh });
}
for (const [v, to, id] of [[60, 20, "G4-short"], [30, 70, "G4-notch"]]) {
  const b = await sk();
  const okv = await editDim(v, to);
  s = await sk();
  const sh = shape(b, s);
  check(id, okv === true && !sh.flips.length && s.bad === 0, `${v} → ${to}: solves, nothing flips`, { sh, status: s.status }, await snap(pg, id));
}

// ---------- G5: extrude, edit the sketch, change a dimension ----------
await pg.click('#mc-tools [data-c="extrude"]').catch(() => cmd(pg, "Extrude"));
await pg.waitForTimeout(800);
{ const dp = await pg.$('#mc-pm input[data-num="depth"]'); if (dp) { await dp.fill("10"); await dp.press("Enter"); } }
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const vol = () => pg.evaluate(() => window.__sv.model.last()?.props?.volume);
const v1 = await vol();
const extId = await pg.evaluate(() => window.__sv.model.store.doc.features.find(f => f.type === "extrude")?.id);
await pg.locator(`#mc-tree .ft-row[data-id="${extId}"]`).click({ button: "right" });
await pg.waitForTimeout(200);
const editOk = await menuClick("Edit sketch");
await idle(pg);
const w3 = await editDim(280, 180);
await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
await idle(pg);
const v2 = await vol();
check("G5-extrude", v1 > 0 && editOk === true && w3 === true && v2 > 0 && v2 < v1 * 0.8, "extrude 10, Edit sketch, bottom 280 → 180: the body follows", { v1, v2, editOk }, await snap(pg, "body"));

// ---------- G6: undo / redo through the build ----------
const steps = [];
for (let i = 0; i < 6; i++) { await pg.keyboard.press("Control+z"); await idle(pg); steps.push(await vol()); }
for (let i = 0; i < 6; i++) { await pg.keyboard.press("Control+y"); await idle(pg); }
const v3 = await vol();
check("G6-undo", near(v3, v2, 1e-3) && steps.some(v => v !== v2), "Ctrl+Z six times, Ctrl+Y six times: back to the same body", { v2, v3, steps });

// ---------- G8: bolt circle on the extruded plate: circle Ø5, circular sketch pattern ×3, Ø5 → Ø7 ----------
await pg.locator(`#mc-tree .ft-row[data-id="${extId}"]`).click({ button: "right" });
await pg.waitForTimeout(200);
const edit8 = await menuClick("Edit sketch");
await idle(pg);
await tool("circle"); await clicks([[0, 24], [6, 24]]); await esc2();
s = await sk();
let bolt = circleAt(s, [0, 24]); 
const d8 = bolt ? await dimLine({ P: { a: rim(bolt, 0.4), b: rim(bolt, 0.4) } }, [14, 33], 5) : false;
s = await sk(); bolt = circleAt(s, [0, 24]);
const dof8 = s.dof;
await pick([rim(bolt, -0.6), [0, 0]]);
await pg.click('#mc-tools [data-c="skcpat"]').catch(() => cmd(pg, "Circular pattern"));
await pg.waitForTimeout(300);
{ const n = await pg.$('#mc-pm input[data-p="n"]'); if (n) { await n.fill("3"); await n.press("Enter"); await pg.waitForTimeout(300); } }
await pg.click('#mc-pm [data-a="pok"]').catch(() => {});
await pg.waitForTimeout(500);
s = await sk();
{
  const c = s.ents.filter(e => e.t === "circle" && near(Math.hypot(...e.P.c), 24, 0.05) && near(e.r, 2.5, 1e-3));
  const angs = c.map(e => Math.atan2(e.P.c[1], e.P.c[0]) * 180 / Math.PI).sort((a, b) => a - b);
  check("G8-pattern", edit8 === true && d8 === true && c.length === 3 && near(angs[1] - angs[0], 120, 0.1) && near(angs[2] - angs[1], 120, 0.1) && s.bad === 0,
    "bolt circle: Ø5 hole on the centerline 24 above the bore, circular sketch pattern ×3 about the bore centre: three holes 120° apart", { n: c.length, angs, bad: s.bad }, await snap(pg, "bolts"));
  check("G8-tied", s.dof === dof8 && s.rels.filter(r => r.t === "pattern").length === 2,
    "the copies are tied to the seed (Pattern copy relations): the pattern adds no degrees of freedom", { before: dof8, after: s.dof, rels: s.rels.filter(r => r.t === "pattern").length });
}
const before8 = await sk();
const d8b = await editDim(5, 7, "diameter");
s = await sk();
{
  const c = s.ents.filter(e => e.t === "circle" && near(Math.hypot(...e.P.c), 24, 0.05));
  const sh = shape(before8, s);
  check("G8-equal", d8b === true && c.length === 3 && c.every(e => near(e.r, 3.5, 1e-4)) && !sh.flips.length && s.bad === 0, "bolt hole Ø5 → Ø7: the pattern's copies follow, nothing flips", { r: c.map(e => e.r), sh });
}
await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
await idle(pg);
const v4 = await vol();
check("G8-body", v4 > 0 && v4 < v3 - 3 * Math.PI * 3.5 ** 2 * 10 * 0.9, "the extruded plate gets the three bolt holes", { v3, v4 }, await snap(pg, "bolts-body"));

writeFileSync(`${OUT}/report.md`, `# Sketch full test (hands-on)\n\n| Id | | What | Detail |\n|---|---|---|---|\n${results.map(r => `| ${r.id} | ${r.ok ? "✓" : "✗"} | ${r.what} | ${JSON.stringify(r.detail ?? "").slice(0, 300).replace(/\|/g, "/")} |`).join("\n")}\n`);
await finish(browser, pg);
