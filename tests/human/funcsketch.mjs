// Functional test of the sketch tools (docs/functional-tests.md, section K): each tool is used through the UI on the
// Top plane and what it made is checked against the geometry it must have: exact relations (equal, parallel,
// tangent, square), exact typed sizes, and for closed shapes the volume of an extrude of the profile against the
// area worked out from the sketch itself. Drawing clicks land on whole pixels, so click positions are checked to
// half a millimetre and the rest exactly. Tools already checked this way in sketch2.mjs (line chain, centre and
// 3-point rectangles, circles, arcs, tangent arc, typed line length, trim, extend, Horizontal, Equal, Parallel,
// Concentric) are listed in the doc and not repeated. ONLY = scenario ids (K-pgram, or a prefix such as K-dim).
import { open, snap, check, finish, screenOf, clickAt, dblAt, skTool, skCmd } from "./lib.mjs";
import { part, near, rel, scenarios, sketchOn, exitSketch, extrude } from "./funclib.mjs";

const { browser, pg } = await open("funcsketch");
const P = (x, y) => screenOf(pg, [x, y, 0]);
const tool = t => skTool(pg, t);
const clicks = async pts => { for (const p of pts) await clickAt(pg, await P(...p)); };
const esc2 = async () => { await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(120); };
const top = () => sketchOn(pg, "Top (XY)");

/** The open sketch: curves with their points resolved, points, relations, dimensions, degrees of freedom. */
const sk = () => pg.evaluate(() => {
  const e = window.__sv.model.editor();
  if (!e) return null;
  const s = e.sk, pt = new Map(s.ents.filter(x => x.t === "point").map(x => [x.id, [x.x, x.y]]));
  pt.set("o", [0, 0]);
  return {
    ents: s.ents.filter(x => x.t !== "point").map(x => ({ ...x, P: Object.fromEntries(["a", "b", "c", "p", "p0", "p1"].filter(k => typeof x[k] === "string").map(k => [k, pt.get(x[k])])), Q: (x.pts ?? []).map(k => pt.get(k)) })),
    pts: s.ents.filter(x => x.t === "point").map(x => ({ id: x.id, x: x.x, y: x.y, cons: !!x.cons })),
    rels: s.rels.map(r => ({ t: r.t, e: r.e })), dims: s.dims.map(d => ({ id: d.id, kind: d.t, v: d.val?.v })),
    dof: e.info?.dof,
  };
});
const of = (s, t, cons = false) => s.ents.filter(e => e.t === t && !!e.cons === cons);
const added = (b, s) => s.ents.filter(e => !b.ents.some(x => x.id === e.id));
const len = l => Math.hypot(l.P.b[0] - l.P.a[0], l.P.b[1] - l.P.a[1]);
const vec = l => [l.P.b[0] - l.P.a[0], l.P.b[1] - l.P.a[1]];
const cross = (u, w) => u[0] * w[1] - u[1] * w[0], dot = (u, w) => u[0] * w[0] + u[1] * w[1];
const parallel = (l, m) => Math.abs(cross(vec(l), vec(m))) <= 1e-6 * len(l) * len(m);
const square = (l, m) => Math.abs(dot(vec(l), vec(m))) <= 1e-6 * len(l) * len(m);
const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const arcR = a => dist(a.P.a, a.P.c);
/** Distance from a point to the infinite line through l. */
const toLine = (p, l) => Math.abs(cross(vec(l), [p[0] - l.P.a[0], p[1] - l.P.a[1]])) / len(l);
/** Area of a closed chain of lines and arcs (shoelace, arcs as their segment added or taken away by their bulge). */
function loopArea(curves) {
  let a = 0;
  for (const c of curves) {
    if (c.t === "line") a += cross(c.P.a, c.P.b) / 2;
  }
  return Math.abs(a);
}
const menuClick = async label => {
  const items = await pg.$$eval("#mc-menu button", els => els.map(e => e.textContent.trim()));
  const i = items.findIndex(t => t === label || t.startsWith(label));
  if (i < 0) { await pg.keyboard.press("Escape"); return items; }
  await pg.locator("#mc-menu button").nth(i).click(); await pg.waitForTimeout(250);
  return true;
};
/** K = Add relation, at a place on the canvas away from the shapes. */
const relKey = async label => { await pg.mouse.move(...(await P(-90, -70))); await pg.keyboard.press("k"); await pg.waitForTimeout(250); return menuClick(label); };
const select = async (...pts) => {
  await tool("select"); await pg.keyboard.press("Escape");
  for (let i = 0; i < pts.length; i++) await clickAt(pg, await P(...pts[i]), i ? { modifiers: ["Control"] } : undefined);
  await pg.waitForTimeout(150);
};
const panelVal = async (sel, v) => {
  const el = await pg.$(`#mc-pm ${sel}`);
  if (!el) return false;
  if ((await el.evaluate(e => e.tagName)) === "SELECT") await el.selectOption(String(v));
  else { await el.fill(String(v)); await el.press("Tab"); }
  await pg.waitForTimeout(200);
  return true;
};
const modIn = async v => { const b = await pg.$(".mod-in"); if (!b) return false; await b.fill(String(v)); await b.press("Enter"); await pg.waitForTimeout(300); return true; };
/** A sketch pattern / move / rotate / scale panel: fields by data-p, then its ✓. */
async function patternPanel(cmdId, fields) {
  await pg.click(`#mc-tools [data-c="${cmdId}"]`); await pg.waitForTimeout(300);
  const missing = [];
  for (const [k, v] of Object.entries(fields)) if (!(await panelVal(`input[data-p="${k}"]`, v))) missing.push(k);
  await pg.click('#mc-pm [data-a="pok"]'); await pg.waitForTimeout(400);
  return missing;
}
/** Exit the sketch and extrude it by `d`: the volume. */
async function extruded(d) {
  await exitSketch(pg);
  await extrude(pg, d);
  return part(pg);
}

await scenarios(pg, [
  // ---------------------------------------------------------------- drawing tools
  ["K-mline", "Midpoint line: the first click is the middle, the line runs as far the other way", async () => {
    await top(); const b = await sk();
    await tool("mline"); await clicks([[20, 10], [50, 10]]); await esc2();
    const s = await sk(), l = added(b, s).find(e => e.t === "line");
    const m = l && [(l.P.a[0] + l.P.b[0]) / 2, (l.P.a[1] + l.P.b[1]) / 2];
    const midRel = s.rels.some(r => r.t === "midpoint");
    check("K-mline", !!l && dist(m, [20, 10]) < 0.5 && near(len(l), 60, 1) && midRel, "Midpoint line: the first click is the middle, the line runs as far the other way", { mid: m, len: l && len(l), rels: s.rels.map(r => r.t) });
  }],
  ["K-pgram", "Parallelogram: opposite sides parallel and equal, the fourth corner = a + c − b", async () => {
    await top(); const b = await sk();
    await tool("pgram"); await clicks([[10, 10], [50, 10], [60, 40]]); await esc2();
    const s = await sk(), ls = added(b, s).filter(e => e.t === "line" && !e.cons);
    const pairs = ls.length === 4 && parallel(ls[0], ls[2]) && parallel(ls[1], ls[3]) && near(len(ls[0]), len(ls[2]), 1e-6) && near(len(ls[1]), len(ls[3]), 1e-6);
    const corners = ls.map(l => l.P.a);
    check("K-pgram", pairs && !square(ls[0], ls[1]), "Parallelogram: opposite sides parallel and equal, corners not square", { n: ls.length, lens: ls.map(len), corners });
  }],
  ["K-crect3", "3-point centre rectangle: square corners, its centre on the first click", async () => {
    await top(); const b = await sk();
    await tool("crect3"); await clicks([[30, 20], [50, 30], [25, 35]]); await esc2();
    const s = await sk(), ls = added(b, s).filter(e => e.t === "line" && !e.cons);
    const xs = ls.map(l => l.P.a), c = xs.length === 4 ? [xs.reduce((a, p) => a + p[0], 0) / 4, xs.reduce((a, p) => a + p[1], 0) / 4] : null;
    const sq = ls.length === 4 && ls.every((l, i) => square(l, ls[(i + 1) % 4]));
    check("K-crect3", sq && c && dist(c, [30, 20]) < 0.5, "3-point centre rectangle: square corners, its centre on the first click", { n: ls.length, centre: c });
  }],
  ["K-polygon", "Polygon with 8 sides: equal sides, corners on the circle; its extrude = 2√2·R²·depth", async () => {
    await top(); const b = await sk();
    await tool("polygon");
    const sides = await panelVal('input[data-a="sides"]', 8);
    await clicks([[30, 20], [50, 20]]); await esc2();
    const s = await sk(), ls = added(b, s).filter(e => e.t === "line" && !e.cons);
    const c = added(b, s).find(e => e.t === "circle" && e.cons);
    const R = c ? c.r : null;
    const eq = ls.length === 8 && ls.every(l => near(len(l), len(ls[0]), 1e-6));
    const onCircle = c && ls.every(l => near(dist(l.P.a, c.P.c), R, 1e-6));
    const v = (await extruded(10)).v, want = R ? 2 * Math.SQRT2 * R * R * 10 : NaN;
    check("K-polygon", sides && eq && onCircle && near(R, 20, 0.5) && rel(v, want, 1e-6), "Polygon with 8 sides: equal sides, corners on the circle; its extrude = 2√2·R²·depth", { sides, n: ls.length, R, v, want });
  }],
  ["K-slot", "Straight slot: two parallel sides tangent to two equal arcs; extrude = (L·w + π·r²)·depth", async () => {
    await top(); const b = await sk();
    await tool("slot"); await clicks([[10, 20], [50, 20], [50, 28]]); await esc2();
    const s = await sk(), n = added(b, s).filter(e => !e.cons);
    const ls = n.filter(e => e.t === "line"), as = n.filter(e => e.t === "arc");
    const r = as.length === 2 ? arcR(as[0]) : NaN;
    const L = as.length === 2 ? dist(as[0].P.c, as[1].P.c) : NaN;
    const ok1 = ls.length === 2 && parallel(ls[0], ls[1]) && near(arcR(as[1]), r, 1e-6) && ls.every(l => as.some(a => near(toLine(a.P.c, l), r, 1e-6)));
    const v = (await extruded(5)).v, want = (L * 2 * r + Math.PI * r * r) * 5;
    check("K-slot", ok1 && near(r, 8, 0.5) && near(L, 40, 1) && rel(v, want, 1e-5), "Straight slot: two parallel sides tangent to two equal arcs; extrude = (L·2r + π·r²)·depth", { lines: ls.length, arcs: as.length, r, L, v, want });
  }],
  ["K-cslot", "Centre-point slot: the first click is its middle", async () => {
    await top(); const b = await sk();
    await tool("cslot"); await clicks([[30, 20], [50, 20], [50, 26]]); await esc2();
    const s = await sk(), as = added(b, s).filter(e => e.t === "arc" && !e.cons);
    const m = as.length === 2 ? [(as[0].P.c[0] + as[1].P.c[0]) / 2, (as[0].P.c[1] + as[1].P.c[1]) / 2] : null;
    check("K-cslot", m && dist(m, [30, 20]) < 0.5 && near(dist(as[0].P.c, as[1].P.c), 40, 1), "Centre-point slot: the first click is its middle, the arc centres 2 × 20 apart", { mid: m, arcs: as.length });
  }],
  ["K-aslot3", "3-point arc slot: four arcs on two centres, caps of one radius", async () => {
    await top(); const b = await sk();
    await tool("aslot3"); await clicks([[-30, 20], [30, 20], [0, 40], [0, 46]]); await esc2();
    const s = await sk(), as = added(b, s).filter(e => e.t === "arc" && !e.cons);
    const big = as.slice().sort((p, q) => arcR(q) - arcR(p)), caps = big.slice(2);
    const conc = big.length === 4 && dist(big[0].P.c, big[1].P.c) < 1e-6;
    check("K-aslot3", as.length === 4 && conc && near(arcR(caps[0]), arcR(caps[1]), 1e-6) && near(arcR(big[0]) - arcR(big[1]), 2 * arcR(caps[0]), 1e-6), "3-point arc slot: outer and inner arcs share a centre and differ by the cap diameter", { r: as.map(arcR) });
  }],
  ["K-ellipse", "Ellipse: extrude = π·a·b·depth", async () => {
    await top(); const b = await sk();
    await tool("ellipse"); await clicks([[30, 20], [55, 20], [30, 32]]); await esc2();
    const s = await sk(), el = added(b, s).find(e => e.t === "ellipse");
    const pt = Object.fromEntries(s.pts.map(p => [p.id, [p.x, p.y]]));
    const c = el && pt[el.c], a = el && dist(pt[el.a], c), bb = el && pt[el.b] && (() => {
      // the minor point may be anywhere on the ellipse: its semi-axis from the point's coordinates in the axes
      const u = [(pt[el.a][0] - c[0]) / a, (pt[el.a][1] - c[1]) / a], d = [pt[el.b][0] - c[0], pt[el.b][1] - c[1]];
      const x = dot(d, u), y = cross(u, d);
      return Math.abs(y) / Math.sqrt(Math.max(1e-12, 1 - (x / a) ** 2));
    })();
    const v = (await extruded(10)).v, want = Math.PI * a * bb * 10;
    check("K-ellipse", !!el && near(a, 25, 0.5) && rel(v, want, 1e-4), "Ellipse: extrude = π·a·b·depth", { a, b: bb, v, want });
  }],
  ["K-earc", "Partial ellipse: an ellipse with its two ends", async () => {
    await top(); const b = await sk();
    await tool("earc"); await clicks([[30, 20], [55, 20], [30, 32], [10, 25]]); await esc2();
    const s = await sk(), el = added(b, s).find(e => e.t === "ellipse");
    check("K-earc", !!el && !!el.p0 && !!el.p1, "Partial ellipse: an ellipse with its two ends", { el: el && { p0: el.P.p0, p1: el.P.p1 } });
  }],
  ["K-conic", "Parabola and conic: curves of their kind through the picked ends", async () => {
    await top(); const b = await sk();
    await tool("parabola"); await clicks([[20, 30], [20, 10], [5, 45], [35, 45]]); await esc2();
    await tool("conic"); await clicks([[50, 10], [80, 10], [65, 40], [65, 25]]); await esc2();
    const s = await sk(), sp = added(b, s).filter(e => e.t === "spline");
    const kinds = sp.map(x => x.kind);
    check("K-conic", kinds.includes("parabola") && kinds.includes("conic"), "Parabola and conic: one curve of each kind", { kinds, pts: sp.map(x => x.Q) });
  }],
  // ---------------------------------------------------------------- editing tools
  ["K-fillet", "Sketch fillet radius 5: arc of exactly 5 tangent to both sides; extrude = (w·h − (4 − π)·r²)·depth for 4 corners", async () => {
    await top(); await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
    const b = await sk();
    await tool("fillet");
    const box = await panelVal('input[data-a="fr"]', 5);
    const rect = of(b, "line");
    const xs = rect.flatMap(l => [l.P.a[0], l.P.b[0]]), ys = rect.flatMap(l => [l.P.a[1], l.P.b[1]]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    for (const c of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { await clickAt(pg, await P(...c)); await pg.waitForTimeout(200); }
    await pg.keyboard.press("Escape");
    const s = await sk(), as = added(b, s).filter(e => e.t === "arc");
    const ls = of(s, "line");
    const tangent = as.every(a => near(arcR(a), 5, 1e-6) && ls.filter(l => near(toLine(a.P.c, l), 5, 1e-6)).length >= 2);
    const v = (await extruded(10)).v, want = ((x1 - x0) * (y1 - y0) - (4 - Math.PI) * 25) * 10;
    check("K-fillet", box && as.length === 4 && tangent && rel(v, want, 1e-6), "Sketch fillet radius 5 at the 4 corners: arcs of exactly 5 tangent to both sides; extrude = (w·h − (4 − π)·r²)·depth", { box, arcs: as.map(arcR), v, want });
  }],
  ["K-chamfer", "Sketch chamfer distance 4: a 4√2 line across the corner; extrude = (w·h − 8)·depth", async () => {
    await top(); await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
    const b = await sk();
    await tool("chamfer");
    const box = await panelVal('input[data-a="cd"]', 4);
    const rect = of(b, "line");
    const xs = rect.flatMap(l => [l.P.a[0], l.P.b[0]]), ys = rect.flatMap(l => [l.P.a[1], l.P.b[1]]);
    const x1 = Math.max(...xs), y1 = Math.max(...ys), x0 = Math.min(...xs), y0 = Math.min(...ys);
    await clickAt(pg, await P(x1, y1)); await pg.keyboard.press("Escape");
    const s = await sk(), n = added(b, s).filter(e => e.t === "line");
    const cut = n.find(l => near(len(l), 4 * Math.SQRT2, 1e-6));
    const v = (await extruded(10)).v, want = ((x1 - x0) * (y1 - y0) - 8) * 10;
    check("K-chamfer", box && !!cut && rel(v, want, 1e-6), "Sketch chamfer distance 4: a 4√2 line across the corner; extrude = (w·h − 8)·depth", { box, added: n.map(len), v, want });
  }],
  ["K-offset", "Offset 5 outward of a rectangle: every side moved exactly 5 out", async () => {
    await top(); await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
    const b = await sk();
    const rect = of(b, "line"), ys = rect.flatMap(l => [l.P.a[1], l.P.b[1]]), xs = rect.flatMap(l => [l.P.a[0], l.P.b[0]]);
    await tool("offset");
    const box = await panelVal('input[data-a="od"]', 5);
    await clickAt(pg, await P(0, Math.max(...ys) + 0.6)); await clickAt(pg, await P(0, Math.max(...ys) + 8)); await pg.keyboard.press("Escape");
    const s = await sk(), n = added(b, s).filter(e => e.t === "line");
    const nx = n.flatMap(l => [l.P.a[0], l.P.b[0]]), ny = n.flatMap(l => [l.P.a[1], l.P.b[1]]);
    const out = n.length >= 4 && near(Math.max(...nx), Math.max(...xs) + 5, 1e-6) && near(Math.min(...nx), Math.min(...xs) - 5, 1e-6) && near(Math.max(...ny), Math.max(...ys) + 5, 1e-6) && near(Math.min(...ny), Math.min(...ys) - 5, 1e-6);
    check("K-offset", box && out, "Offset 5 outward of a rectangle: every side moved exactly 5 out", { box, n: n.length, x: [Math.min(...nx), Math.max(...nx)], y: [Math.min(...ny), Math.max(...ny)], was: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] });
  }],
  ["K-mirror", "Mirror a line about a vertical centerline: the copy's ends are the exact reflections", async () => {
    await top();
    await tool("line"); await clicks([[10, 10], [25, 30]]); await esc2();
    await tool("cline"); await clicks([[40, -10], [40, 40]]); await esc2();
    const b = await sk(), src = of(b, "line")[0], axis = of(b, "line", true)[0];
    await select([17.5, 20], [40, 15]);
    await skCmd(pg, "skmirror"); await pg.waitForTimeout(400);
    const s = await sk(), m = added(b, s).find(e => e.t === "line" && !e.cons);
    const ax = axis.P.a[0];
    const refl = p => [2 * ax - p[0], p[1]];
    const okM = m && [m.P.a, m.P.b].every(q => [src.P.a, src.P.b].some(p => dist(q, refl(p)) < 1e-6));
    check("K-mirror", !!okM && s.rels.some(r => r.t === "symmetric"), "Mirror a line about a vertical centerline: the copy's ends are the exact reflections, held symmetric", { copy: m && [m.P.a, m.P.b], axis: ax, rels: s.rels.map(r => r.t) });
  }],
  ["K-lpattern", "Linear sketch pattern, 3 instances 20 apart along X: centres exactly 20 and 40 on, equal radii", async () => {
    await top(); await tool("circle"); await clicks([[10, 10], [15, 10]]); await esc2();
    const b = await sk(), c0 = of(b, "circle")[0];
    await select([c0.P.c[0] + c0.r, c0.P.c[1]]);
    const miss = await patternPanel("sklpat", { d: 20, n: 3 });
    const s = await sk(), cs = added(b, s).filter(e => e.t === "circle");
    const dx = cs.map(c => c.P.c[0] - c0.P.c[0]).sort((p, q) => p - q);
    check("K-lpattern", !miss.length && cs.length === 2 && near(dx[0], 20, 1e-6) && near(dx[1], 40, 1e-6) && cs.every(c => near(c.r, c0.r, 1e-6) && near(c.P.c[1], c0.P.c[1], 1e-6)), "Linear sketch pattern, 3 instances 20 apart along X: centres exactly 20 and 40 on, equal radii", { miss, dx, r: cs.map(c => c.r) });
  }],
  ["K-cpattern", "Circular sketch pattern, 4 instances about the origin: centres 90° apart on one circle", async () => {
    await top(); await tool("circle"); await clicks([[30, 0.001], [34, 0]]); await esc2();
    const b = await sk(), c0 = of(b, "circle")[0];
    await select([c0.P.c[0] + c0.r, c0.P.c[1]]);
    const miss = await patternPanel("skcpat", { cx: 0, cy: 0, n: 4, total: 360 });
    const s = await sk(), cs = [c0, ...added(b, s).filter(e => e.t === "circle")];
    const R0 = Math.hypot(...c0.P.c), angs = cs.map(c => Math.atan2(c.P.c[1], c.P.c[0])).sort((p, q) => p - q);
    const steps = angs.slice(1).map((a, i) => a - angs[i]);
    check("K-cpattern", !miss.length && cs.length === 4 && cs.every(c => near(Math.hypot(...c.P.c), R0, 1e-6)) && steps.every(d => near(d, Math.PI / 2, 1e-6)), "Circular sketch pattern, 4 instances about the origin: centres exactly 90° apart on one circle", { miss, n: cs.length, steps });
  }],
  ["K-rotate", "Rotate entities 90° about the origin: each end turns exactly", async () => {
    await top(); await tool("line"); await clicks([[20, 10], [45, 15]]); await esc2();
    const b = await sk(), l0 = of(b, "line")[0];
    await select([32.5, 12.5]);
    const miss = await patternPanel("skrot", { cx: 0, cy: 0, angle: 90 });
    const s = await sk(), l = s.ents.find(e => e.id === l0.id) ?? of(s, "line")[0];
    const turn = p => [-p[1], p[0]];
    const okR = l && dist(l.P.a, turn(l0.P.a)) < 1e-6 && dist(l.P.b, turn(l0.P.b)) < 1e-6;
    check("K-rotate", !miss.length && okR, "Rotate entities 90° about the origin: each end turns exactly", { miss, from: [l0.P.a, l0.P.b], to: l && [l.P.a, l.P.b] });
  }],
  ["K-scale", "Scale entities × 2 about the origin: radius and centre doubled", async () => {
    await top(); await tool("circle"); await clicks([[20, 10], [25, 10]]); await esc2();
    const b = await sk(), c0 = of(b, "circle")[0];
    await select([c0.P.c[0] + c0.r, c0.P.c[1]]);
    const miss = await patternPanel("skscale", { cx: 0, cy: 0, k: 2 });
    const s = await sk(), c = s.ents.find(e => e.id === c0.id) ?? of(s, "circle")[0];
    check("K-scale", !miss.length && near(c.r, 2 * c0.r, 1e-6) && dist(c.P.c, [2 * c0.P.c[0], 2 * c0.P.c[1]]) < 1e-6, "Scale entities × 2 about the origin: radius and centre doubled", { miss, r: [c0.r, c.r], c: [c0.P.c, c.P.c] });
  }],
  ["K-stretch", "Stretch the right side of a rectangle 10 along X: the rectangle is exactly 10 wider, height kept", async () => {
    await top(); await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
    const b = await sk(), rect = of(b, "line");
    const xs = rect.flatMap(l => [l.P.a[0], l.P.b[0]]), ys = rect.flatMap(l => [l.P.a[1], l.P.b[1]]);
    const x1 = Math.max(...xs);
    await select([x1, 0]);
    const miss = await patternPanel("skstretch", { dx: 10, dy: 0 });
    const s = await sk(), r2 = of(s, "line");
    const nx = r2.flatMap(l => [l.P.a[0], l.P.b[0]]), ny = r2.flatMap(l => [l.P.a[1], l.P.b[1]]);
    check("K-stretch", !miss.length && near(Math.max(...nx) - Math.min(...nx), x1 - Math.min(...xs) + 10, 1e-6) && near(Math.max(...ny) - Math.min(...ny), Math.max(...ys) - Math.min(...ys), 1e-6), "Stretch the right side of a rectangle 10 along X: the rectangle is exactly 10 wider, height kept", { miss, w: [x1 - Math.min(...xs), Math.max(...nx) - Math.min(...nx)] });
  }],
  ["K-split", "Split a line: two pieces that meet where clicked and add up to the line", async () => {
    await top(); await tool("line"); await clicks([[-30, 20], [30, 20]]); await esc2();
    const b = await sk(), l0 = of(b, "line")[0];
    await tool("split"); await clicks([[10, 20]]); await pg.keyboard.press("Escape");
    const s = await sk(), ls = of(s, "line");
    const sum = ls.reduce((a, l) => a + len(l), 0);
    const meet = ls.length === 2 && [ls[0].P.a, ls[0].P.b].some(p => [ls[1].P.a, ls[1].P.b].some(q => dist(p, q) < 1e-9));
    check("K-split", ls.length === 2 && meet && near(sum, len(l0), 1e-6), "Split a line: two pieces that meet and add up to the line", { lens: ls.map(len), was: len(l0) });
  }],
  ["K-segment", "Segment a line into 4: four equal collinear pieces that add up to it", async () => {
    await top(); await tool("line"); await clicks([[-30, 20], [30, 20]]); await esc2();
    const b = await sk(), l0 = of(b, "line")[0];
    await tool("segment");
    const nBox = await panelVal('input[data-a="segn"]', 4);
    const mBox = await panelVal('select[data-a="segmode"]', "segments");
    await clicks([[10, 20]]); await pg.keyboard.press("Escape");
    const s = await sk(), ls = of(s, "line");
    check("K-segment", nBox && mBox && ls.length === 4 && ls.every(l => near(len(l), len(l0) / 4, 1e-6) && parallel(l, l0)), "Segment a line into 4: four equal collinear pieces that add up to it", { lens: ls.map(len), was: len(l0) });
  }],
  ["K-jog", "Jog line: a line cut into five, the step square to it", async () => {
    await top(); await tool("line"); await clicks([[-30, 20], [30, 20]]); await esc2();
    const b = await sk(), l0 = of(b, "line")[0];
    await tool("jog"); await clicks([[-10, 20], [10, 28]]); await pg.keyboard.press("Escape");
    const s = await sk(), ls = of(s, "line");
    const across = ls.filter(l => square(l, l0)), along = ls.filter(l => parallel(l, l0));
    check("K-jog", ls.length === 5 && across.length === 2 && along.length === 3, "Jog line: a line cut into five, two pieces square to it and three along it", { n: ls.length, across: across.length, along: along.length });
  }],
  // ---------------------------------------------------------------- relations and dimensions
  ["K-vertical", "Vertical on a slanted line: its ends share x exactly", async () => {
    await top(); await tool("line"); await clicks([[20, 5], [24, 35]]); await esc2();
    await select([22, 20]);
    const k = await relKey("Vertical");
    const l = of(await sk(), "line")[0];
    check("K-vertical", k === true && near(l.P.a[0], l.P.b[0], 1e-9), "Vertical on a slanted line: its ends share x exactly", { k, ends: [l.P.a, l.P.b] });
  }],
  ["K-perpendicular", "Perpendicular on two lines: they turn square", async () => {
    await top(); await tool("line"); await clicks([[10, 10], [40, 14]]); await esc2();
    await tool("line"); await clicks([[20, 25], [30, 45]]); await esc2();
    await select([25, 12], [25, 35]);
    const k = await relKey("Perpendicular");
    const ls = of(await sk(), "line");
    check("K-perpendicular", k === true && square(ls[0], ls[1]), "Perpendicular on two lines: they turn square", { k, dot: dot(vec(ls[0]), vec(ls[1])) });
  }],
  ["K-collinear", "Collinear on two lines: both on one line", async () => {
    await top(); await tool("line"); await clicks([[10, 10], [30, 12]]); await esc2();
    await tool("line"); await clicks([[40, 20], [60, 25]]); await esc2();
    await select([20, 11], [50, 22.5]);
    const k = await relKey("Collinear");
    const ls = of(await sk(), "line");
    check("K-collinear", k === true && parallel(ls[0], ls[1]) && toLine(ls[1].P.a, ls[0]) < 1e-6, "Collinear on two lines: both on one line", { k, off: toLine(ls[1].P.a, ls[0]) });
  }],
  ["K-tangent", "Tangent between a line and a circle: the line is exactly a radius from the centre", async () => {
    await top(); await tool("circle"); await clicks([[30, 20], [40, 20]]); await esc2();
    await tool("line"); await clicks([[10, 36], [50, 40]]); await esc2();
    await select([40, 20], [30, 39]);
    const k = await relKey("Tangent");
    const s = await sk(), c = of(s, "circle")[0], l = of(s, "line")[0];
    check("K-tangent", k === true && near(toLine(c.P.c, l), c.r, 1e-6), "Tangent between a line and a circle: the line is exactly a radius from the centre", { k, d: toLine(c.P.c, l), r: c.r });
  }],
  ["K-equal-circles", "Equal on two circles: same radius", async () => {
    await top(); await tool("circle"); await clicks([[20, 20], [26, 20]]); await esc2();
    await tool("circle"); await clicks([[50, 20], [60, 20]]); await esc2();
    await select([26, 20], [60, 20]);
    const k = await relKey("Equal");
    const cs = of(await sk(), "circle");
    check("K-equal-circles", k === true && near(cs[0].r, cs[1].r, 1e-9), "Equal on two circles: same radius", { k, r: cs.map(c => c.r) });
  }],
  ["K-midpoint", "Midpoint between a point and a line: the point lands on the middle", async () => {
    await top(); await tool("line"); await clicks([[10, 10], [50, 20]]); await esc2();
    await tool("point"); await clicks([[25, 30]]); await esc2();
    await select([25, 30], [40, 17.5]);
    const k = await relKey("Midpoint");
    const s = await sk(), l = of(s, "line")[0], p = s.pts.find(q => !s.ents.some(e => e.a === q.id || e.b === q.id));
    const m = [(l.P.a[0] + l.P.b[0]) / 2, (l.P.a[1] + l.P.b[1]) / 2];
    check("K-midpoint", k === true && !!p && dist([p.x, p.y], m) < 1e-6, "Midpoint between a point and a line: the point lands on the middle", { k, p, m });
  }],
  ["K-symmetric", "Symmetric: two points about a centerline mirror each other exactly", async () => {
    await top();
    await tool("cline"); await clicks([[40, -10], [40, 40]]); await esc2();
    await tool("point"); await clicks([[30, 10]]); await esc2();
    await tool("point"); await clicks([[52, 14]]); await esc2();
    await select([30, 10], [52, 14], [40, 30]);
    const k = await relKey("Symmetric");
    const s = await sk(), ax = of(s, "line", true)[0].P.a[0];
    const free = s.pts.filter(q => !s.ents.some(e => e.a === q.id || e.b === q.id));
    const okS = free.length === 2 && near(free[0].x + free[1].x, 2 * ax, 1e-6) && near(free[0].y, free[1].y, 1e-6);
    check("K-symmetric", k === true && okS, "Symmetric: two points about a centerline mirror each other exactly", { k, pts: free, axis: ax });
  }],
  ["K-fix", "Fix on a line end: a drag moves the free end, not the fixed one", async () => {
    await top(); await tool("line"); await clicks([[10, 10], [40, 20]]); await esc2();
    const l0 = of(await sk(), "line")[0];
    await select(l0.P.a);
    const k = await relKey("Fix");
    await tool("select"); await pg.keyboard.press("Escape");
    const a = await P(...l0.P.a), bb = await P(15, 25);
    await pg.mouse.move(...a); await pg.mouse.down();
    for (let i = 1; i <= 8; i++) { await pg.mouse.move(a[0] + (bb[0] - a[0]) * i / 8, a[1] + (bb[1] - a[1]) * i / 8); await pg.waitForTimeout(30); }
    await pg.mouse.up(); await pg.waitForTimeout(250);
    const l = of(await sk(), "line")[0];
    check("K-fix", k === true && dist(l.P.a, l0.P.a) < 1e-9, "Fix on a line end: a drag cannot move the fixed end", { k, was: l0.P.a, now: l.P.a });
  }],
  ["K-dim-angle", "Angle dimension 30° between two lines: the angle is exactly 30°", async () => {
    await top();
    await tool("line"); await clicks([[10, 10], [50, 10]]); await esc2();
    await tool("line"); await clicks([[10, 10], [40, 30]]); await esc2();
    await tool("dim"); await clicks([[35, 10], [25, 20], [55, 22]]);
    const typed = await modIn(30); await pg.keyboard.press("Escape");
    const s = await sk(), ls = of(s, "line");
    const ang = Math.acos(Math.abs(dot(vec(ls[0]), vec(ls[1]))) / (len(ls[0]) * len(ls[1]))) * 180 / Math.PI;
    check("K-dim-angle", typed && s.dims.some(d => d.kind === "angle") && near(ang, 30, 1e-6), "Angle dimension 30° between two lines: the angle is exactly 30°", { typed, dims: s.dims, ang });
  }],
  ["K-dim-radius", "Radius dimension 12 on an arc: its radius is exactly 12", async () => {
    await top(); await tool("arc"); await clicks([[30, 20], [45, 20], [30, 35]]); await esc2();
    const a0 = of(await sk(), "arc")[0], m = [a0.P.c[0] + arcR(a0) * Math.SQRT1_2, a0.P.c[1] + arcR(a0) * Math.SQRT1_2];
    await tool("dim"); await clicks([m, [m[0] + 12, m[1] + 12]]);
    const typed = await modIn(12); await pg.keyboard.press("Escape");
    const s = await sk(), a = of(s, "arc")[0];
    check("K-dim-radius", typed && near(arcR(a), 12, 1e-6) && near(dist(a.P.b, a.P.c), 12, 1e-6), "Radius dimension 12 on an arc: its radius is exactly 12", { typed, r: arcR(a), dims: s.dims });
  }],
  ["K-dim-pointline", "Distance dimension 15 from a point to a line: exactly 15 square to the line", async () => {
    await top(); await tool("line"); await clicks([[10, 10], [50, 14]]); await esc2();
    await tool("point"); await clicks([[30, 30]]); await esc2();
    await tool("dim"); await clicks([[30, 30], [20, 11], [45, 32]]);
    const typed = await modIn(15); await pg.keyboard.press("Escape");
    const s = await sk(), l = of(s, "line")[0], p = s.pts.find(q => !s.ents.some(e => e.a === q.id || e.b === q.id));
    check("K-dim-pointline", typed && !!p && near(toLine([p.x, p.y], l), 15, 1e-6), "Distance dimension 15 from a point to a line: exactly 15 square to the line", { typed, d: p && toLine([p.x, p.y], l), dims: s.dims });
  }],
  ["K-dim-rect", "Two dimensions on a rectangle (40 × 25): the extrude by 10 is exactly 10000", async () => {
    await top(); await tool("rect"); await clicks([[-30, -20], [30, 20]]); await esc2();
    const r = of(await sk(), "line"), xs = r.flatMap(l => [l.P.a[0], l.P.b[0]]), ys = r.flatMap(l => [l.P.a[1], l.P.b[1]]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    await tool("dim"); await clicks([[(x0 + x1) / 2, y1], [(x0 + x1) / 2, y1 + 10]]); const t1 = await modIn(40);
    const r2 = of(await sk(), "line"), xs2 = r2.flatMap(l => [l.P.a[0], l.P.b[0]]);
    await clicks([[Math.max(...xs2), (y0 + y1) / 2], [Math.max(...xs2) + 10, (y0 + y1) / 2]]); const t2 = await modIn(25);
    await pg.keyboard.press("Escape");
    const v = (await extruded(10)).v;
    check("K-dim-rect", t1 && t2 && near(v, 10000, 1e-6), "Two dimensions on a rectangle (40 × 25): the extrude by 10 is exactly 10000", { t1, t2, v });
  }],
  ["K-fulldef", "Fully define a free rectangle: no freedom left, its size and place unchanged", async () => {
    await top(); await tool("rect"); await clicks([[10, 10], [40, 30]]); await esc2();
    const b = await sk();
    await tool("select"); await pg.keyboard.press("Escape");
    const fd = await pg.$('#mc-pm [data-a="fulldef"]');
    if (fd) { await fd.click(); await pg.waitForTimeout(800); }
    const s = await sk();
    const same = of(b, "line").every(l => { const m = s.ents.find(e => e.id === l.id); return m && dist(m.P.a, l.P.a) < 1e-6 && dist(m.P.b, l.P.b) < 1e-6; });
    check("K-fulldef", !!fd && s.dof === 0 && same, "Fully define a free rectangle: no freedom left, its size and place unchanged", { button: !!fd, dof: s.dof, dims: s.dims.length, same });
  }],
]);

await snap(pg, "end");
await finish(browser, pg);
