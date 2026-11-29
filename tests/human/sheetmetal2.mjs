// Sheet metal by hand, round 2: open base flange + depth arrow, flange angle, bend table, miter / swept / lofted flanges, tab, unfold/fold.
import { open, snap, cmd, idle, screenOf, clickAt, check, finish } from "./lib.mjs";
import { state, ok, blank, num, sketchOn, polyline, rect, look, arrows, drag, near } from "./smwlib.mjs";
const { browser, pg } = await open("sheetmetal2");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.SM_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
const bbox = () => pg.evaluate(() => { const d = window.__sv.model.last().data; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.positions.length; i++) { lo[i % 3] = Math.min(lo[i % 3], d.positions[i]); hi[i % 3] = Math.max(hi[i % 3], d.positions[i]); } return { lo: lo.map(x => +x.toFixed(2)), hi: hi.map(x => +x.toFixed(2)) }; });
const newPart = async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg); };
const plate = async (T = 2) => {
  await newPart();
  await sketchOn(pg, "Top (XY)");
  await rect(pg, [-60, -40, 0], [60, 40, 0]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(400);
  await num(pg, "thickness", T); await num(pg, "radius", 2);
  await ok(pg); await blank(pg);
};
let S;

// ---------- S2: base flange from an open chain, depth arrow dragged; S29 bend table ----------
if (want("open")) {
  await pg.click("#new-part"); await idle(pg);
  await sketchOn(pg, "Top (XY)");
  await polyline(pg, [[-40, 0, 0], [0, 0, 0], [0, 30, 0]]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(500);
  S = await state(pg);
  const d0 = { sketch: !!S.draft?.sketch, depth: S.draft?.depth?.v };
  await num(pg, "depth", 50);
  await look(pg, [0.6, -1, 0.5]);
  const A = await arrows(pg, 10);
  const da = A.find(a => a.key === "depth");
  const img = await snap(pg, "open-base-arrow");
  if (da) await drag(pg, da.from, da.to);
  S = await state(pg);
  const dragged = S.draft?.depth?.v;
  check("S2", d0.sketch && da && dragged > 54 && dragged < 66 && S.bends === 1, "open chain base flange: an L with one bend; the depth arrow drags the depth", { d0, arrows: A.map(a => a.key), dragged, bends: S.bends }, img);
  await num(pg, "depth", 50);
  // S29: bend table (DIN) instead of the K-factor changes the flat length, not the folded volume.
  const vK = (await state(pg)).v;
  await pg.selectOption('#mc-pm select[data-sm="calc"]', "table"); await idle(pg);
  const hasTable = !!(await pg.$('#mc-pm [data-sm="table"]'));
  const din = await pg.$('#mc-pm [data-sm="tdin"]');
  if (din) { await din.click(); await idle(pg); }
  S = await state(pg);
  const imgT = await snap(pg, "bend-table");
  await ok(pg);
  S = await state(pg);
  check("S29", hasTable && S.draft === null && !S.bad.length && near(S.v, vK, 1e-6 * vK), "bend table (DIN) in the base flange panel: accepted, folded part unchanged", { hasTable, din: !!din, v: S.v, vK, bad: S.bad }, imgT);
  await blank(pg);

  // S23: unfold the bend (first wall fixed), normal cut across it, fold back.
  if (want("unfold")) {
    const V = (await state(pg)).v;
    await look(pg, [0.3, -1, 0.4]);
    await cmd(pg, "Unfold"); await pg.waitForTimeout(500);
    await clickAt(pg, await P(-25, 0, 25)); await idle(pg);
    S = await state(pg);
    const u0 = { face: S.draft?.face?.name, bends: S.draft?.bends };
    await ok(pg);
    S = await state(pg);
    const bbU = await bbox();
    const imgU = await snap(pg, "unfolded");
    const Vflat = S.v;
    const flat = bbU.hi[1] - bbU.lo[1] < 3;
    // the DIN table's K (0.325 at R = T) puts the neutral line inside the middle, so the flat volume is a little less
    check("S23a", u0.face && !S.bad.length && flat && S.v < V && S.v > 0.98 * V, "Unfold with the first wall clicked as the fixed face: the part lies flat in one plane", { u0, bbU, v: S.v, V, bad: S.bad }, imgU);
    await blank(pg);
    await sketchOn(pg, "Front (XZ)");
    const xs = bbU.hi[0];
    await rect(pg, [xs - 45, 0, 20], [xs - 25, 0, 30]);
    await ok(pg); await blank(pg);
    // A CAD app's way: an ordinary extruded cut through all while unfolded.
    await cmd(pg, "Cut"); await pg.waitForTimeout(600);
    await pg.selectOption('#mc-pm select[data-k="end"]', "through2").catch(() => pg.selectOption('#mc-pm select[data-k="end"]', "through"));
    await idle(pg); await ok(pg);
    S = await state(pg);
    const vc = S.v;
    check("S23b", !S.bad.length && vc < V - 100, "normal cut across the unfolded bend", { vc, V, bad: S.bad });
    await blank(pg);
    await cmd(pg, "Fold"); await pg.waitForTimeout(500); await ok(pg);
    S = await state(pg);
    const bbF = await bbox();
    check("S23c", !S.bad.length && near(S.v, V - (Vflat - vc), 5e-3 * V) && bbF.hi[1] - bbF.lo[1] > 25 && S.bodies === 1, "Fold puts the wall back; the cut wraps onto the bend (the cut's volume kept, one body)", { v: S.v, vc, Vflat, V, bbF, bodies: S.bodies, bad: S.bad, warn: S.warn }, await snap(pg, "folded-cut"));
    await blank(pg);
  }
}

// ---------- S6: edge flange at 60°, reversed ----------
if (want("angle")) {
  await plate();
  await look(pg, [0.35, -1, 0.7]);
  const V = (await state(pg)).v;
  await cmd(pg, "Edge Flange"); await pg.waitForTimeout(400);
  await clickAt(pg, await P(0, -40, 2)); await idle(pg);
  await num(pg, "length", 20);
  const v90 = (await state(pg)).v;
  const bb90 = await bbox();
  await num(pg, "angle", 60);
  const bb60 = await bbox();
  const img = await snap(pg, "flange-60");
  await ok(pg);
  S = await state(pg);
  check("S6", !S.bad.length && bb60.hi[2] < bb90.hi[2] - 1 && bb60.lo[1] < bb90.lo[1] - 2, "edge flange angle 60°: the flange leans out (lower, further out than at 90°)", { bb90, bb60, v: S.v, V, v90, bad: S.bad }, img);
  await blank(pg);
}

// ---------- S8: miter flange from an L profile along three top edges ----------
if (want("miter")) {
  await plate();
  await sketchOn(pg, "Right (YZ)");
  await polyline(pg, [[0, -40, 2], [0, -40, 22], [0, -52, 22]]);
  await ok(pg); await blank(pg);
  await look(pg, [0.35, -1, 0.7]);
  await cmd(pg, "Miter Flange"); await pg.waitForTimeout(500);
  for (const p of [[0, -40, 2], [-60, 0, 2], [60, 0, 2]]) { await clickAt(pg, await P(...p)); await idle(pg); }
  S = await state(pg);
  const m0 = S.draft?.edges?.length;
  const img = await snap(pg, "miter");
  await ok(pg);
  S = await state(pg);
  const bb = await bbox();
  check("S8", m0 === 3 && !S.bad.length && S.bodies === 1 && near(bb.lo[1], -52, 0.05) && near(bb.hi[2], 22, 0.05) && near(bb.lo[0], -72, 0.05), "miter flange along 3 edges: wall 20 up and a 12 mm lip out, profile size kept, one body", { m0, bb, bodies: S.bodies, bad: S.bad, warn: S.warn }, img);
  await look(pg, [-0.8, -0.8, -0.5]);
  await snap(pg, "miter-corner");
  await blank(pg);
}

// ---------- S9: swept flange: line, tangent arc, line ----------
if (want("swept")) {
  await plate();
  await sketchOn(pg, "Right (YZ)");
  await pg.click('#mc-tools [data-c="sk:line"]'); await pg.waitForTimeout(100);
  await clickAt(pg, await P(0, -40, 2));
  await clickAt(pg, await P(0, -40, 12));
  await pg.keyboard.press("a"); await pg.waitForTimeout(150);
  await clickAt(pg, await P(0, -50, 22));
  await clickAt(pg, await P(0, -60, 22));
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  const ents = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t !== "point" && !e.ref && !e.cons).map(e => e.t));
  await ok(pg); await blank(pg);
  await look(pg, [0.35, -1, 0.7]);
  await cmd(pg, "Swept Flange"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(0, -40, 2)); await idle(pg);
  S = await state(pg);
  const s0 = { edges: S.draft?.edges?.length, err: S.bad };
  const img = await snap(pg, "swept");
  await ok(pg);
  S = await state(pg);
  const bb = await bbox();
  check("S9", ents.join() === "line,arc,line" && s0.edges === 1 && !S.bad.length && S.bodies === 1 && near(bb.lo[1], -60, 0.1) && near(bb.hi[2], 22, 0.1), "swept flange from line up + tangent arc + line out on the front edge", { ents, s0, bb, bodies: S.bodies, bad: S.bad, warn: S.warn }, img);
  await blank(pg);
}

// ---------- S13: tab on the base face is one body ----------
if (want("tab")) {
  await plate();
  const V = (await state(pg)).v;
  await look(pg, [0.2, -0.4, 1]);
  await clickAt(pg, await P(0, 0, 2));
  await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
  if ((await state(pg)).mode !== "sketch") { await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1200); }
  await rect(pg, [60, -10, 2], [80, 10, 2]);
  await ok(pg); await blank(pg);
  await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(500);
  S = await state(pg);
  const type = S.draft?.type;
  await ok(pg);
  S = await state(pg);
  check("S13", type === "smtab" && !S.bad.length && S.bodies === 1 && near(S.v, V + 20 * 20 * 2, 1), "a closed sketch on the plate's face beside the edge makes a tab joined to it (one body)", { type, v: S.v, want: V + 800, bodies: S.bodies, bad: S.bad }, await snap(pg, "tab"));
  await blank(pg);
}

// ---------- S10: lofted bend between a U of lines on Top and an arc on a plane 50 up ----------
if (want("loft")) {
  await newPart();
  await sketchOn(pg, "Top (XY)");
  await polyline(pg, [[-40, 0, 0], [-40, 40, 0], [40, 40, 0], [40, 0, 0]]);
  await ok(pg); await blank(pg);
  await pg.locator("#mc-tree .ft-row", { hasText: "Top (XY)" }).first().click();
  await cmd(pg, "Plane"); await pg.waitForTimeout(500);
  await num(pg, "offset", 50);
  await ok(pg); await blank(pg);
  await pg.locator("#mc-tree .ft-row", { hasText: "Plane1" }).first().click();
  await cmd(pg, "Sketch"); await pg.waitForTimeout(1200);
  await cmd(pg, "3 Point Arc").catch(async () => { await cmd(pg, "3-point arc"); });
  await clickAt(pg, await P(-25, 0, 50));
  await clickAt(pg, await P(25, 0, 50));
  await clickAt(pg, await P(0, 25, 50));
  await pg.keyboard.press("Escape");
  const ents = await pg.evaluate(() => window.__sv.model.editor()?.sk.ents.filter(e => e.t !== "point").map(e => e.t));
  await ok(pg); await blank(pg);
  await look(pg, [0.6, -1, 0.6]);
  await cmd(pg, "Lofted Bend"); await pg.waitForTimeout(500);
  S = await state(pg);
  const l0 = { s1: S.draft?.sketch1, s2: S.draft?.sketch2 };
  await num(pg, "thickness", 1.5);
  await ok(pg);
  S = await state(pg);
  const V = S.v;
  const img = await snap(pg, "lofted");
  check("S10", ents?.join() === "arc" && l0.s1 && l0.s2 && !S.bad.length && S.bodies === 1 && V > 1000, "lofted bend between a U of lines and an arc 50 mm above", { ents, l0, v: V, bodies: S.bodies, bad: S.bad, feats: S.feats }, img);
  await cmd(pg, "Flatten"); await idle(pg);
  S = await state(pg);
  const bb = await bbox();
  // the flat pattern lies on the fixed facet's plane (tilted): measure its extent along the largest triangle's normal
  const thin = await pg.evaluate(() => {
    const d = window.__sv.model.last().data, p = d.positions, ix = d.indices ?? d.index;
    let best = 0, n = [0, 0, 1];
    for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
      const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x);
      if (l > best) { best = l; n = x.map(q => q / l); }
    }
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < p.length; i += 3) { const s = p[i] * n[0] + p[i + 1] * n[1] + p[i + 2] * n[2]; lo = Math.min(lo, s); hi = Math.max(hi, s); }
    return +(hi - lo).toFixed(3);
  });
  check("S10b", !S.bad.length && near(S.v, V, 2e-3 * V) && near(thin, 1.5, 0.05), "the lofted bend flattens to a flat sheet of the same volume", { v: S.v, V, bb, bad: S.bad }, await snap(pg, "lofted-flat"));
  await blank(pg);
}

await finish(browser, pg);
