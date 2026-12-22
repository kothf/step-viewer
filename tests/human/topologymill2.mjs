// Lighten for milling along each axis and from two sides, by hand (FR-TOP-016/017). ONLY = xplate,yplate,angle.
// xplate / yplate: the 100 × 40 × 10 plate of topologymill.mjs stood so that its thickness lies along X, then Y:
//   the tool axis is found by itself, the pockets go through the thickness, about 39 % stays for 35 % asked (6 mm cutter).
// angle: legs 80 × 40 × 8 (flat) and 8 × 40 × 60 (upright); held on the upright leg's top, pushed 500 N along Y on the
//   flat leg's end, so both legs work in their own planes. Tools along X and Z: one pocket sketch per axis, one body.
// Done only by clicks and typing; __sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, eyeDir, simCmd } from "./lib.mjs";
import { view, newPart, sketchOn, rect, extrude } from "./funclib.mjs";
const { browser, pg } = await open("topologymill2");
const only = (process.env.ONLY ?? "").split(",").filter(Boolean);
const topo = () => pg.evaluate(() => window.__sv.sim.state().topo);
const study = () => pg.evaluate(() => window.__sv.model.store.doc.studies?.[0]);

const VIEWS = ["top", "bottom", "front", "back", "left", "right"];
let eyes = null;
async function viewFor(n) {
  if (!eyes) { eyes = {}; for (const v of VIEWS) { await view(pg, v); eyes[v] = await eyeDir(pg); } }
  let best = "iso", d = -1;
  for (const v of VIEWS) { const s = eyes[v][0] * n[0] + eyes[v][1] * n[1] + eyes[v][2] * n[2]; if (s > d) { d = s; best = v; } }
  await view(pg, best);
}
async function item(kind, p, force) {
  await viewFor(p.n);
  await simCmd(pg, kind);
  await pg.waitForTimeout(250);
  await clickAt(pg, await screenOf(pg, p.face));
  await pg.waitForTimeout(300);
  if (force) {
    if (await pg.isChecked('#sim-pm [data-k="normal"]').catch(() => false)) await pg.uncheck('#sim-pm [data-k="normal"]');
    for (let k = 0; k < 3; k++) {
      await pg.click(`#sim-pm [data-n="c${k}"]`, { clickCount: 3 });
      await pg.waitForTimeout(250);
      await pg.keyboard.type(force[k]);
      await pg.keyboard.press("Tab");
      await pg.waitForTimeout(250);
    }
  }
  await pg.click("#sim-pm .pm-ok");
  await idle(pg);
}
async function boxes(list) {
  for (const b of list) {
    await sketchOn(pg, "Top (XY)");
    for (let k = 0; k < 6; k++) { await pg.mouse.move(700, 450); await pg.mouse.wheel(0, 300); await pg.waitForTimeout(150); }
    await rect(pg, [b[0], b[1], 0], [b[2], b[3], 0]);
    await extrude(pg, b[4]);
  }
}

const CASES = [
  { id: "xplate", name: "Plate standing across X", boxes: [[0, 0, 10, 100, 40]], hold: { face: [5, 0, 20], n: [0, -1, 0] }, load: [{ face: [5, 100, 20], n: [0, 1, 0] }, ["0", "0", "-1 kN"]],
    target: 35, auto: [0], names: ["Pockets", "Lighten"], share: [0.33, 0.44], shot: "right" },
  { id: "yplate", name: "Plate standing across Y", boxes: [[0, 0, 100, 10, 40]], hold: { face: [0, 5, 20], n: [-1, 0, 0] }, load: [{ face: [100, 5, 20], n: [1, 0, 0] }, ["0", "0", "-1 kN"]],
    target: 35, auto: [1], names: ["Pockets", "Lighten"], share: [0.33, 0.44], shot: "front" },
  { id: "angle", name: "Angle cut from two sides", boxes: [[0, 0, 80, 40, 8], [0, 0, 8, 40, 60]], hold: { face: [4, 20, 60], n: [0, 0, 1] }, load: [{ face: [80, 20, 4], n: [1, 0, 0] }, ["0", "500", "0"]],
    target: 45, auto: null, tick: [0, 2], names: ["Pockets X", "Lighten X", "Pockets Z", "Lighten Z"], share: [0.4, 0.66], shot: "iso" },
];

for (const cs of CASES) {
  if (only.length && !only.includes(cs.id)) continue;
  const T = `TA-${cs.id}`;
  try {
    await newPart(pg);
    await boxes(cs.boxes);
    await pg.keyboard.press("Escape");
    await view(pg, "iso");
    const built = await pg.evaluate(() => { const l = window.__sv.model.last(); return { bodies: l.props.bodies ?? 1, vol: l.props.volume, bad: l.statuses.filter(x => !x.ok).length }; });
    check(`${T}-0`, built.bodies === 1 && built.bad === 0, `${cs.name} is one solid built by clicks`, built, await snap(pg, `${cs.id}-part`));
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
    await item("fixed", cs.hold);
    await item("force", cs.load[0], cs.load[1]);
    await pg.fill('#sim-tree [data-k="topotarget"]', String(cs.target));
    await pg.keyboard.press("Tab");
    await idle(pg);
    await pg.selectOption('#sim-tree [data-k="topolevel"]', "coarse");
    await idle(pg);
    await pg.selectOption('#sim-tree [data-k="topomake"]', "mill");
    await idle(pg);
    const ticked = () => pg.evaluate(() => [...document.querySelectorAll('#sim-tree [data-k="topoax"]')].filter(b => b.checked).map(b => Number(b.dataset.i)));
    const first = await ticked();
    if (cs.auto) check(`${T}-1`, first.join() === cs.auto.join(), `the tool axis is found by itself: ${"XYZ"[first[0]]}`, { first });
    else {
      // tick the asked axes, untick the others; the last one cannot be unticked
      for (const i of cs.tick) if (!(await ticked()).includes(i)) { await pg.click(`#sim-tree [data-k="topoax"][data-i="${i}"]`); await idle(pg); }
      for (const i of [0, 1, 2]) if (!cs.tick.includes(i) && (await ticked()).includes(i)) { await pg.click(`#sim-tree [data-k="topoax"][data-i="${i}"]`); await idle(pg); }
      const now = await ticked(), st = await study();
      const help = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="topomillhelp"]')?.textContent ?? "");
      check(`${T}-1`, now.join() === cs.tick.join() && (st.topo.mill.axes ?? []).join() === cs.tick.join(), `tools along ${now.map(i => "XYZ"[i]).join(" and ")} ticked`, { first, now, mill: st.topo.mill, help }, await snap(pg, `${cs.id}-axes`));
    }
    const t0 = Date.now(), n0 = await pg.evaluate(() => window.__sv.sim.state().topo?.solves ?? 0);
    await pg.click('#sim-tools [data-s="solve"]');
    await pg.waitForFunction(n => { const s = window.__sv.sim.state().topo; return (s.solves > n && !s.solving) || s.error; }, n0, { timeout: 900000 });
    await pg.waitForTimeout(500);
    const r = await topo(), res = r.result;
    await view(pg, cs.shot);
    check(`${T}-2`, res && Math.abs(res.vol - cs.target / 100) < 0.03 && res.c / res.cFull > 1 && res.c / res.cFull < 8,
      `kept ${(res?.vol * 100).toFixed(1)} % (asked ${cs.target} %), compliance ${(res?.c / res?.cFull).toFixed(2)} × the whole part's, ${((Date.now() - t0) / 1000).toFixed(0)} s`, { res, err: r.error }, await snap(pg, `${cs.id}-shape`));
    if (!res) continue;
    const srcVol = built.vol, srcName = await pg.evaluate(() => window.__sv.model.store.doc.name);
    await pg.click('#sim-tree [data-a="topopart"]');
    await pg.waitForFunction(n => window.__sv.model.store.doc.name !== n, srcName, { timeout: 180000 });
    await idle(pg);
    await pg.waitForFunction(() => { const l = window.__sv.model.last(); return l && l.props?.volume > 0 && window.__sv.model.store.doc.features.length === (l.statuses ?? []).length; }, null, { timeout: 180000 }).catch(() => {});
    const made = await pg.evaluate(() => { const d = window.__sv.model.store.doc, l = window.__sv.model.last();
      return { name: d.name, names: d.features.map(f => f.name), planes: d.features.filter(f => f.type === "sketch").map(f => f.plane?.std), bad: (l?.statuses ?? []).filter(s => !s.ok).map(s => s.message), vol: l?.props?.volume ?? null, bodies: l?.props?.bodies ?? 1 }; });
    const toast = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(x => x.textContent.trim()).join(" | "));
    const share = made.vol / srcVol;
    await view(pg, cs.shot);
    check(`${T}-3`, made.names.slice(-cs.names.length).join() === cs.names.join() && made.bad.length === 0 && made.bodies === 1 && share > cs.share[0] && share < cs.share[1],
      `"${made.name}": ${made.names.slice(-cs.names.length).join(", ")}; one body, ${(share * 100).toFixed(1)} % of the volume`, { made, share, toast }, await snap(pg, `${cs.id}-made`));
    await view(pg, "iso");
    await snap(pg, `${cs.id}-made-iso`);
    // its check study
    const t9 = Date.now();
    await pg.click('#sim-tools [data-s="solve"]');
    await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return s.done || (s.error && !s.running); }, null, { timeout: 600000 });
    await pg.waitForTimeout(800);
    const s9 = await pg.evaluate(() => { const s = window.__sv.sim.state(); return { maxU: s.maxU, maxVm: s.maxVm, error: s.error ?? null }; });
    check(`${T}-4`, !s9.error && s9.maxU > 0 && s9.maxU < 5, `check study: largest move ${s9.maxU?.toFixed(4)} mm, stress ${s9.maxVm?.toFixed(0)} MPa, ${((Date.now() - t9) / 1000).toFixed(0)} s`, s9, await snap(pg, `${cs.id}-check`));
  } catch (err) {
    check(`${T}-x`, false, `${cs.name}: ${String(err).slice(0, 300)}`, {}, await snap(pg, `${cs.id}-error`).catch(() => null));
  }
}
await finish(browser, pg);
