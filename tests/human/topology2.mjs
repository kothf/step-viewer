// Topology studies on nine different parts, each built by clicks: a piston connecting rod, an overhead crane girder,
// a wall bracket (cantilever), an angle bracket, a lifting lug, a lever, a motor mount, a bridge and a post.
// For each: steel S235, a topology study (coarse grid), holds, loads and kept faces clicked on the model, Solve,
// then Make a part and solve its check study. __sv is only read. ONLY = case ids (rod,crane,…).
//
// What every case must give (stated before running):
//   TT-<id>-1  the study takes the holds, loads and kept faces clicked (counts as listed below);
//   TT-<id>-2  Solve keeps the target share within 3 points, and the shape is less stiff than the whole part
//              (compliance above the whole part's) but not absurdly so (below 6 × for 30–40 % kept);
//   TT-<id>-3  Make a part gives one solid with no failed feature, its volume within 8 points of the target share;
//   TT-<id>-4  its check study solves and moves more than the whole part did (u > compliance / |F| of the whole part).
//   TT-<id>-5  every round hole that is held, loaded or kept keeps its radius and at least 99.5 % of its wall area;
//   TT-<id>-6  (where the Lighten section counts loose round holes) Keep them all adds one Keep solid item and the hint goes.
// The pictures are looked at by hand: each shape must join every hold to every load and keep the kept faces.
import { open, snap, idle, screenOf, clickAt, check, finish, boreSpot, eyeDir, simCmd } from "./lib.mjs";
import { view, newPart, sketchOn, rect, circle, extrude, holeCut, shotScene } from "./funclib.mjs";

const { browser, pg } = await open("topology2");
const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
const topo = () => pg.evaluate(() => window.__sv.sim.state().topo);
const study = () => pg.evaluate(() => window.__sv.model.store.doc.studies?.[0]);
const Z = [0, 0, 1];
// Round faces of the shown part as holes: faces of one radius on one axis line are one hole (area summed).
// names = only faces with these names (null = all).
const rounds = names => pg.evaluate(names => {
  const fs = window.__sv.viewer.parts[0]?.data.faces ?? [], nm = window.__sv.model.last()?.faceNames ?? [], out = [];
  fs.forEach((f, i) => {
    if (f.type !== "cylinder" || !f.axis || !f.radius || (names && !names.includes(nm[i]))) return;
    const d = (a, b) => { const v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = v[0] * f.axis[0] + v[1] * f.axis[1] + v[2] * f.axis[2]; return Math.hypot(v[0] - t * f.axis[0], v[1] - t * f.axis[1], v[2] - t * f.axis[2]); };
    const h = out.find(o => Math.abs(o.r - f.radius) < 1e-3 * f.radius && d(o.p, f.center) < 1e-2 * f.radius);
    if (h) h.area += f.area; else out.push({ r: f.radius, p: [...f.center], axis: [...f.axis], area: f.area });
  });
  return out;
}, names);
const off = (h, m) => { const v = m.p.map((x, i) => x - h.p[i]), t = v[0] * h.axis[0] + v[1] * h.axis[1] + v[2] * h.axis[2]; return Math.hypot(v[0] - t * h.axis[0], v[1] - t * h.axis[1], v[2] - t * h.axis[2]); };

// Plate parts are sketched on Top (XY) and extruded along Z; each sketch is extruded on its own (bodies merge).
// Zooms the view out until every corner of the part's outline is well inside the canvas.
async function seeAll(shapes) {
  const xs = [], ys = [];
  for (const s of shapes) {
    if (s.rect) { xs.push(s.rect[0], s.rect[2]); ys.push(s.rect[1], s.rect[3]); }
    else { xs.push(s.c[0] - s.r, s.c[0] + s.r); ys.push(s.c[1] - s.r, s.c[1] + s.r); }
  }
  const box = await pg.evaluate(() => { const r = window.__sv.viewer.renderer.domElement.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; });
  for (let k = 0; k < 25; k++) {
    let inside = true;
    for (const x of [Math.min(...xs), Math.max(...xs)]) for (const y of [Math.min(...ys), Math.max(...ys)]) {
      const [sx, sy] = await screenOf(pg, [x, y, 0]);
      if (sx < box.x + 80 || sx > box.x + box.width - 80 || sy < box.y + 80 || sy > box.y + box.height - 80) inside = false;
    }
    if (inside) return;
    await pg.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await pg.mouse.wheel(0, 300); await pg.waitForTimeout(250);
  }
}
async function plate(t, shapes) {
  for (const s of shapes) {
    await sketchOn(pg, "Top (XY)");
    await seeAll(shapes);
    if (process.env.DEBUG) await snap(pg, "dbg-sketch");
    if (s.rect) await rect(pg, [s.rect[0], s.rect[1], 0], [s.rect[2], s.rect[3], 0]);
    else await circle(pg, [s.c[0], s.c[1], 0], [s.c[0] + s.r, s.c[1], 0]);
    if (process.env.DEBUG) await snap(pg, "dbg-drawn");
    await extrude(pg, s.depth ?? t);
  }
}

// The standard view that looks most squarely at a face with outward normal n.
const VIEWS = ["top", "bottom", "front", "back", "left", "right"];
let eyes = null;
async function viewFor(n) {
  if (!eyes) { eyes = {}; for (const v of VIEWS) { await view(pg, v); eyes[v] = await eyeDir(pg); } }
  let best = "iso", d = -1;
  for (const v of VIEWS) { const s = eyes[v][0] * n[0] + eyes[v][1] * n[1] + eyes[v][2] * n[2]; if (s > d) { d = s; best = v; } }
  await view(pg, best);
}
// A pick: { face: point, n: outward normal } or { bore: [centre, r, z0, z1] } (a hole along Z).
async function clickPick(p) {
  if (p.bore) { await view(pg, "iso"); const [c, r, z0, z1] = p.bore; await clickAt(pg, await screenOf(pg, await boreSpot(pg, [c[0], c[1], 0], Z, r, z0, z1))); }
  else { await viewFor(p.n); await clickAt(pg, await screenOf(pg, p.face)); }
  await pg.waitForTimeout(300);
}
async function item(kind, p, force) {
  // pick the view first: the Space picker is not for a panel that is open
  if (p.bore) await view(pg, "iso"); else await viewFor(p.n);
  if (kind === "keep") {
    const b = await pg.$('#sim-tools [data-s="keep"]');
    if (b && await b.isVisible()) await b.click(); else await pg.evaluate(() => document.querySelector('#sim-tools [data-s="keep"]')?.click());
  } else await simCmd(pg, kind);
  await pg.waitForTimeout(250);
  if (p.bore) { const [c, r, z0, z1] = p.bore; await clickAt(pg, await screenOf(pg, await boreSpot(pg, [c[0], c[1], 0], Z, r, z0, z1))); }
  else await clickAt(pg, await screenOf(pg, p.face));
  await pg.waitForTimeout(300);
  if (force) {
    if (await pg.isChecked('#sim-pm [data-k="normal"]').catch(() => false)) await pg.uncheck('#sim-pm [data-k="normal"]');
    // as a person does: type a value, Tab to the next field
    for (let k = 0; k < 3; k++) {
      await pg.click(`#sim-pm [data-n="c${k}"]`, { clickCount: 3 });
      await pg.keyboard.type(force[k]);
      await pg.keyboard.press("Tab");
      await pg.waitForTimeout(200);
    }
  }
  await pg.click("#sim-pm .pm-ok");
  await idle(pg);
}
const kN = s => Number(String(s).replace(/kN/, "").trim()) * 1000;

const CASES = [
  { id: "rod", name: "Piston connecting rod", t: 12, target: 35, shot: "top",
    build: async () => {
      await plate(12, [{ c: [-70, 0], r: 22 }, { c: [70, 0], r: 14 }, { rect: [-55, -8, 58, 8] }]);
      await holeCut(pg, -70, 0, 12, 20, 12);
      await holeCut(pg, 70, 0, 7, 20, 12);
    },
    holds: [["fixed", { bore: [[-70, 0], 12, 0, 12] }]],
    loads: [[{ bore: [[70, 0], 7, 0, 12] }, ["10 kN", "2 kN", "0"]]],
    keeps: [{ bore: [[-70, 0], 12, 0, 12] }, { bore: [[70, 0], 7, 0, 12] }] },
  { id: "crane", name: "Overhead crane girder", t: 10, target: 30, shot: "top",
    build: () => plate(10, [{ rect: [-200, -30, 200, 30] }, { rect: [-10, 30, 10, 36] }, { rect: [-200, -36, -180, -29] }, { rect: [180, -36, 200, -29] }]),
    holds: [["fixed", { face: [-190, -36, 5], n: [0, -1, 0] }], ["sliding", { face: [190, -36, 5], n: [0, -1, 0] }]],
    loads: [[{ face: [0, 36, 5], n: [0, 1, 0] }, ["0", "-20 kN", "0"]]],
    keeps: [{ face: [0, 36, 5], n: [0, 1, 0] }, { face: [-190, -36, 5], n: [0, -1, 0] }, { face: [190, -36, 5], n: [0, -1, 0] }] },
  { id: "jib", name: "Wall bracket (cantilever)", t: 10, target: 30, shot: "top",
    build: () => plate(10, [{ rect: [0, -40, 200, 40] }, { rect: [200, -40, 206, -25] }]),
    holds: [["fixed", { face: [0, 0, 5], n: [-1, 0, 0] }]],
    loads: [[{ face: [206, -32, 5], n: [1, 0, 0] }, ["0", "-5 kN", "0"]]],
    keeps: [{ face: [206, -32, 5], n: [1, 0, 0] }] },
  { id: "angle", name: "Angle bracket", t: 10, target: 30, shot: "top",
    build: () => plate(10, [{ rect: [0, 0, 30, 120] }, { rect: [30, 90, 110, 120] }]),
    holds: [["fixed", { face: [15, 0, 5], n: [0, -1, 0] }]],
    loads: [[{ face: [110, 105, 5], n: [1, 0, 0] }, ["0", "-3 kN", "0"]]],
    keeps: [{ face: [110, 105, 5], n: [1, 0, 0] }] },
  { id: "lug", name: "Lifting lug", t: 12, target: 35, shot: "top",
    build: async () => { await plate(12, [{ rect: [0, -30, 100, 30] }, { c: [100, 0], r: 30 }]); await holeCut(pg, 100, 0, 10, 20, 12); },
    holds: [["fixed", { face: [0, 0, 6], n: [-1, 0, 0] }]],
    loads: [[{ bore: [[100, 0], 10, 0, 12] }, ["8 kN", "-4 kN", "0"]]],
    keeps: [{ bore: [[100, 0], 10, 0, 12] }] },
  { id: "lever", name: "Lever on a pivot", t: 10, target: 30, shot: "top",
    build: async () => { await plate(10, [{ rect: [-100, -15, 100, 15] }, { c: [0, 0], r: 22 }]); await holeCut(pg, 0, 0, 8, 20, 10); },
    holds: [["fixed", { bore: [[0, 0], 8, 0, 10] }]],
    loads: [[{ face: [-100, 0, 5], n: [-1, 0, 0] }, ["0", "-2 kN", "0"]], [{ face: [100, 0, 5], n: [1, 0, 0] }, ["0", "2 kN", "0"]]],
    keeps: [{ bore: [[0, 0], 8, 0, 10] }, { face: [-100, 0, 5], n: [-1, 0, 0] }, { face: [100, 0, 5], n: [1, 0, 0] }] },
  { id: "mount", name: "Motor mount (3D)", t: 10, target: 25, shot: "iso",
    build: async () => {
      await plate(10, [{ rect: [-50, -50, 50, 50] }, { c: [0, 0], r: 15, depth: 30 }]);
      for (const [x, y] of [[-40, -40], [40, -40], [40, 40], [-40, 40]]) await holeCut(pg, x, y, 4, 20, 10);
    },
    holds: [[-40, -40], [40, -40], [40, 40], [-40, 40]].map(c => ["fixed", { bore: [c, 4, 0, 10] }]),
    loads: [[{ face: [5, 5, 30], n: [0, 0, 1] }, ["2 kN", "0", "-5 kN"]]],
    keeps: [{ face: [5, 5, 30], n: [0, 0, 1] }, ...[[-40, -40], [40, -40], [40, 40], [-40, 40]].map(c => ({ bore: [c, 4, 0, 10] }))] },
  { id: "bridge", name: "Bridge with a loaded deck", t: 10, target: 30, shot: "top",
    build: () => plate(10, [{ rect: [-150, 0, 150, 60] }, { rect: [-150, -6, -130, 0] }, { rect: [130, -6, 150, 0] }]),
    holds: [["fixed", { face: [-140, -6, 5], n: [0, -1, 0] }], ["fixed", { face: [140, -6, 5], n: [0, -1, 0] }]],
    loads: [[{ face: [0, 60, 5], n: [0, 1, 0] }, ["0", "-10 kN", "0"]]],
    keeps: [{ face: [0, 60, 5], n: [0, 1, 0] }] },
  { id: "post", name: "Post with a slanted top load", t: 10, target: 35, shot: "top",
    build: () => plate(10, [{ rect: [-40, 0, 40, 150] }]),
    holds: [["fixed", { face: [0, 0, 5], n: [0, -1, 0] }]],
    loads: [[{ face: [0, 150, 5], n: [0, 1, 0] }, ["3 kN", "-6 kN", "0"]]],
    keeps: [{ face: [0, 150, 5], n: [0, 1, 0] }] },
];

for (const cs of CASES) {
  if (only.length && !only.includes(cs.id)) continue;
  pg.name = `topology2-${cs.id}`;
  shotScene(cs.id);
  const T = `TT-${cs.id}`;
  try {
    await newPart(pg);
    await cs.build();
    await pg.keyboard.press("Escape");
    await view(pg, "iso");
    await snap(pg, "part");
    const built = await pg.evaluate(() => { const l = window.__sv.model.last(); return { bodies: l.props.bodies ?? 1, vol: l.props.volume, bad: l.statuses.filter(x => !x.ok).length, each: (l.bodies ?? []).map(b => [b.key, Math.round(b.volume)]), box: l.props.box ?? null }; });
    check(`${T}-0`, built.bodies === 1 && built.bad === 0, `${cs.name} is one solid built by clicks`, built);
    if (process.env.STOP === "part") continue;
    await pg.click("#cm-t-simulation");
    await pg.click('#sim-tools [data-s="mat"]');
    await pg.waitForSelector("#mat-dlg[open]");
    await pg.fill("#mat-q", "S235");
    await pg.waitForTimeout(300);
    await pg.click("#mat-dlg .mat-list li");
    await pg.click('#mat-dlg [data-a="ok"]');
    await idle(pg);
    await pg.click('#sim-tools [data-s="newtopology"]');
    await idle(pg);
    for (const [kind, p] of cs.holds) await item(kind, p);
    for (const [p, f] of cs.loads) await item("force", p, f);
    for (const p of cs.keeps) await item("keep", p);
    const st = await study();
    const keeps = (st.refine ?? []).filter(r => r.type === "keep");
    const faces = new Set([...st.supports, ...st.loads, ...keeps].flatMap(x => (x.faces ?? []).map(f => f.name)));
    check(`${T}-1`, st.supports.length === cs.holds.length && st.loads.length === cs.loads.length && keeps.length === cs.keeps.length && st.loads.every(l => l.faces?.length === 1),
      `${cs.name}: ${cs.holds.length} hold(s), ${cs.loads.length} load(s), ${cs.keeps.length} kept face(s) clicked`,
      { sup: st.supports.map(s => s.type + ":" + s.faces.map(f => f.name)), loads: st.loads.map(l => l.comp?.map(c => c.v) + ":" + l.faces.map(f => f.name)), keeps: keeps.map(k => k.faces.map(f => f.name)), faces: faces.size }, await snap(pg, "setup"));

    // Round holes nothing keeps yet: the Lighten section counts them and one button keeps them all.
    const hint = pg.locator('#sim-tree [data-v="topoholes"]');
    if (await hint.count()) {
      const said = (await hint.textContent()).trim();
      await pg.click('#sim-tree [data-a="topokeepholes"]');
      await idle(pg);
      const st2 = await study(), k2 = (st2.refine ?? []).filter(r => r.type === "keep");
      check(`${T}-6`, k2.length === keeps.length + 1 && !(await hint.count()), `${cs.name}: "${said}" → one Keep solid item with ${k2.at(-1)?.faces.length} face(s), hint gone`, { said, keeps: k2.map(k => k.faces.length) });
      for (const f of k2.at(-1)?.faces ?? []) faces.add(f.name);
    }
    const holesBefore = await rounds([...faces]);

    await pg.fill('#sim-tree [data-k="topotarget"]', String(cs.target));
    await pg.keyboard.press("Tab");
    await idle(pg);
    await pg.selectOption('#sim-tree [data-k="topolevel"]', "coarse");
    await idle(pg);
    const t0 = Date.now();
    const n0 = await pg.evaluate(() => window.__sv.sim.state().topo?.solves ?? 0);
    await pg.click('#sim-tools [data-s="solve"]');
    await pg.waitForFunction(n => { const s = window.__sv.sim.state().topo; return (s.solves > n && !s.solving) || s.error; }, n0, { timeout: 600000 });
    await pg.waitForTimeout(500);
    const r = await topo();
    const res = r.result;
    const dd = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#sim-tree dd[data-v]")].map(d => [d.dataset.v, d.textContent.trim()])));
    await view(pg, cs.shot);
    const ratio = res ? res.c / res.cFull : null;
    check(`${T}-2`, res && Math.abs(res.vol - cs.target / 100) < 0.03 && ratio > 1 && ratio < 6,
      `${cs.name}: kept ${(res?.vol * 100).toFixed(1)} % (target ${cs.target} %), compliance ${ratio?.toFixed(2)} × the whole part's, ${((Date.now() - t0) / 1000).toFixed(0)} s`,
      { res, err: r.error, dd }, await snap(pg, "shape"));
    if (!res) continue;
    await view(pg, "iso");
    await snap(pg, "shape-iso");

    // Make a part
    const fTotal = cs.loads.reduce((s, [, f]) => s + Math.hypot(...f.map(kN)), 0);
    const srcVol = await pg.evaluate(() => window.__sv.model.last()?.props?.volume ?? null);
    const srcName = await pg.evaluate(() => window.__sv.model.store.doc.name);
    await pg.click('#sim-tree [data-a="topopart"]');
    await pg.waitForFunction(n => window.__sv.model.store.doc.name !== n, srcName, { timeout: 180000 });
    await idle(pg);
    await pg.waitForFunction(() => { const l = window.__sv.model.last(); return l && l.props?.volume > 0 && window.__sv.model.store.doc.features.length === (l.statuses ?? []).length; }, null, { timeout: 180000 }).catch(() => {});
    const made = await pg.evaluate(() => { const d = window.__sv.model.store.doc, l = window.__sv.model.last();
      return { name: d.name, types: d.features.map(f => f.type).slice(-2), bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => s.message), vol: l?.props?.volume ?? null, bodies: l?.props?.bodies ?? null, each: (l?.bodies ?? []).map(b => [b.key, Math.round(b.volume)]),
        studies: (d.studies ?? []).map(s => ({ kind: s.kind, sup: s.supports.length, loads: s.loads.length })) }; });
    const share = made.vol && srcVol ? made.vol / srcVol : null;
    await view(pg, cs.shot);
    check(`${T}-3`, made.types.join() === "import,combine" && made.bad.length === 0 && share != null && Math.abs(share - cs.target / 100) < 0.08 && (made.bodies ?? 1) === 1
      && made.studies[0]?.sup === cs.holds.length && made.studies[0]?.loads === cs.loads.length,
      `"${made.name}": ${(share * 100).toFixed(1)} % of the part's volume`, { made, srcVol, share }, await snap(pg, "made"));

    // TT-5: every round hole that was held, loaded or kept is still the same cylinder with its whole wall.
    const holesAfter = await rounds(null);
    const lost = [];
    for (const h of holesBefore) {
      const got = holesAfter.filter(m => Math.abs(m.r - h.r) < 1e-3 * h.r && off(h, m) < 1e-2 * h.r).reduce((a, m) => a + m.area, 0);
      if (got < 0.995 * h.area) lost.push({ r: h.r, at: h.p.map(v => +v.toFixed(2)), share: +(got / h.area).toFixed(3) });
    }
    check(`${T}-5`, lost.length === 0, `${holesBefore.length} kept round hole(s) keep their radius and at least 99.5 % of their wall`, { holes: holesBefore.map(h => ({ r: h.r, area: +h.area.toFixed(1) })), lost });

    // its check study
    const t9 = Date.now();
    await pg.click('#sim-tools [data-s="solve"]');
    await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || (s.error && !s.running); }, null, { timeout: 600000 });
    const s9 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { maxU: s.maxU, maxVm: s.maxVm, error: s.error }; });
    const uWhole = res.cFull / fTotal;
    await view(pg, "iso");
    check(`${T}-4`, !s9.error && s9.maxU > uWhole,
      `check study: largest move ${s9.maxU?.toFixed(4)} mm (the whole part moves ${uWhole.toFixed(4)} mm along the force on average), largest stress ${s9.maxVm?.toFixed(0)} MPa, ${((Date.now() - t9) / 1000).toFixed(0)} s`, s9, await snap(pg, "check"));
  } catch (e) {
    check(`${T}-x`, false, `${cs.name}: stopped: ${e.message.split("\n")[0]}`, null, await snap(pg, "stopped").catch(() => null));
  }
}
await finish(browser, pg);
