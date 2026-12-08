// Dynamic motion studies by hand (docs/FRS-mechanisms.md DY1): a pin in a plate's hole on a concentric mate,
// hanging from a spring to the plate under gravity. Study type, missing mass, typed mass, spring by two clicks,
// Calculate, plot, accuracy, CSV, play.
import { open, snap, idle, clickAt, check, finish } from "./lib.mjs";
import { plateAndPin, faceSpot, doc, CYL, TOP } from "./mates.mjs";

const { browser, pg } = await open("dynamics");
const errs = [];
pg.on("pageerror", e => errs.push(String(e)));
pg.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
await plateAndPin(pg);
await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(400);
await clickAt(pg, await faceSpot(pg, 1, CYL)); await pg.waitForTimeout(300);
await clickAt(pg, await faceSpot(pg, 0, CYL)); await pg.waitForTimeout(700);
await pg.keyboard.press("Enter"); await pg.waitForTimeout(1200); await idle(pg);
await pg.click('#asm-pm [data-a="ok"]').catch(() => {});
await pg.waitForTimeout(500);
const d0 = await doc(pg);
check("setup", d0.mates.length === 1, "a pin on a concentric mate in the plate's hole", d0.mates);
const pinZ = () => pg.evaluate(() => { const g = window.__sv.viewer.parts[1].group; g.updateMatrixWorld(true); return g.matrixWorld.elements[14]; });
const z0 = await pinZ();

await pg.click('#asm-tools [data-ac="motion"]'); await pg.waitForTimeout(800);
// A face spot not covered by the motion pane (faceSpot looks at the whole canvas).
const openSpot = (i, test) => pg.evaluate(([i, test]) => {
  const v = window.__sv.viewer, fn = new Function("f", `return (${test})(f)`), r = v.renderer.domElement.getBoundingClientRect();
  for (let n = 12; n <= 48; n *= 2)
    for (let a = 1; a < n; a++) for (let b = 1; b < n; b++) {
      const x = (a / n) * 2 - 1, y = (b / n) * 2 - 1, sx = ((x + 1) / 2) * r.width, sy = ((1 - y) / 2) * r.height;
      if (document.elementFromPoint(r.left + sx, r.top + sy) !== v.renderer.domElement) continue;
      const h = v.pickMeshes({ x, y });
      if (!h || h.object.userData.partIdx !== i) continue;
      const part = v.parts[i], f = part.data.faces[part.triFace[h.faceIndex]];
      if (f && fn(f)) return [r.left + sx, r.top + sy];
    }
  return null;
}, [i, test]);
const dyn = () => pg.evaluate(() => window.__sv.motion.dyn.state());

// DY-1: Type ▸ Dynamics shows the dynamics bar.
await pg.selectOption('#motion select[data-mo="type"]', "dynamics"); await pg.waitForTimeout(500);
const bar = await pg.evaluate(() => [...document.querySelectorAll("#motion .mo-dyn button")].map(b => b.textContent));
check("DY-1", (await dyn()).on && bar.includes("Calculate") && bar.includes("Spring"), "Study type Dynamics shows Calculate, gravity and Spring/Force/Torque", bar, await snap(pg, "dyn-bar"));

// DY-2: Calculate with no mass says which component has none.
await pg.click('#motion [data-dyn="calc"]'); await pg.waitForTimeout(600);
const msg = await pg.$eval('#motion [data-dyn="state"]', e => e.textContent);
check("DY-2", /No mass for/.test(msg) && /Masses/.test(msg), "Calculate without masses names the component without one and where to type it", msg, await snap(pg, "no-mass"));

// DY-3: type 1 kg for the pin.
await pg.evaluate(() => { const d = document.querySelector("#motion details.mo-dyn-mass"); if (d) d.open = true; });
const massIn = pg.locator('#motion input[data-dyn="mass"]').last();
await massIn.fill("1"); await massIn.press("Enter"); await pg.waitForTimeout(400);
const typed = await pg.evaluate(() => window.__sv.motion.study.dyn?.masses);
check("DY-3", typed && Object.values(typed).includes(1), "the pin's mass is typed in the Masses table", typed);

// DY-4: Spring from the pin top to the plate top by two clicks.
await pg.click('#motion [data-dyn="add:spring"]'); await pg.waitForTimeout(300);
const hint = await pg.$eval('#motion [data-mo="status"], #motion .mo-status', e => e.textContent).catch(() => "");
const sp1 = await openSpot(1, TOP);
await clickAt(pg, sp1); await pg.waitForTimeout(300);
const sp2 = await openSpot(0, TOP);
await clickAt(pg, sp2); await pg.waitForTimeout(600);
const items = await pg.evaluate(() => window.__sv.motion.study.dyn?.items ?? []);
check("DY-4", items.length === 1 && items[0].kind === "spring", "Spring takes two clicks and adds a spring item", { hint, items }, await snap(pg, "spring"));
// a stiffer spring: 2 N/mm.
const k = pg.locator('#motion input[data-di="k"]');
if (await k.count()) { await k.fill("2"); await k.press("Enter"); await pg.waitForTimeout(300); }

// DY-5: Calculate runs and finishes.
await pg.click('#motion [data-dyn="summary"]').catch(() => {});
await pg.click('#motion [data-dyn="calc"]');
const t0 = Date.now();
await pg.waitForFunction(() => { const s = window.__sv.motion.dyn.state(); return s.state && s.state !== "running"; }, null, { timeout: 120000 }).catch(() => {});
const s5 = await dyn();
check("DY-5", s5.state === "done" && s5.frames > 10, "Calculate simulates the study to the end", { ...s5, ms: Date.now() - t0 }, await snap(pg, "done"));

// DY-6: the pin moves while the study plays; spring force non-zero; accuracy line shown.
await pg.click('#motion [data-mo="end"]'); await pg.waitForTimeout(800);
const zEnd = await pinZ();
const zs = [];
for (const f of [0.1, 0.25, 0.4, 0.6]) {
  await pg.evaluate(f => window.__sv.motion.seek(window.__sv.motion.study.duration * f), f).catch(() => {});
  await pg.waitForTimeout(250); zs.push(await pinZ());
}
const moved = Math.max(...zs, zEnd) - Math.min(...zs, zEnd);
check("DY-6", moved > 0.1, "the pin moves along its axis under gravity and the spring", { z0, zs, zEnd, moved });
const acc = await pg.$eval('#motion [data-dyn="accuracy"]', e => [e.textContent, e.classList.contains("mo-warn")]).catch(() => null);
check("DY-7", acc && !acc[1], "the accuracy line says how well the joints were kept and the energy drift", acc);
const series = await pg.evaluate(() => [...document.querySelectorAll('#motion select[data-dyn="series"] option')].map(o => [o.value, o.textContent]));
const spring = series.find(s => /spring/i.test(s[1]) && /force/i.test(s[1]));
if (spring) { await pg.selectOption('#motion select[data-dyn="series"]', spring[0]); await pg.waitForTimeout(400); }
const plot = await pg.evaluate(() => !!document.querySelector("#motion .mo-dyn-plot svg"));
check("DY-8", !!spring && plot, "the Plot list offers the spring force and draws it", { series, plot }, await snap(pg, "plot"));

// DY-9: CSV.
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 5000 }).catch(() => null), pg.click('#motion [data-dyn="csv"]')]);
let csvHead = null;
if (dl) { const p = await dl.path(); const fs = await import("node:fs"); csvHead = fs.readFileSync(p, "utf8").split("\n").slice(0, 2); }
check("DY-9", !!csvHead && /^t \(s\)/.test(csvHead[0]), "CSV saves every result over time", { name: dl?.suggestedFilename(), csvHead });

// DY-10: a changed spring makes the results old.
const kk = await pg.evaluate(() => window.__sv.motion.study.dyn.items[0].id);
await pg.click(`#motion .mo-name[data-dyn-item="${kk}"]`); await pg.waitForTimeout(300);
const k2 = pg.locator('#motion input[data-di="k"]');
await k2.fill("3"); await k2.press("Enter"); await pg.waitForTimeout(400);
const s10 = await dyn();
check("DY-10", !s10.fresh, "changing the spring makes the results old until Calculate", s10);
// DY-12: the Russian interface: no English words left in the dynamics bar, item panel and results.
await pg.click("#lang-btn"); await pg.waitForTimeout(500);
await pg.click('#motion [data-dyn="calc"]');
await pg.waitForFunction(() => window.__sv.motion.dyn.state().state === "done", null, { timeout: 120000 }).catch(() => {});
await pg.click('#motion [data-dyn="summary"]'); await pg.waitForTimeout(400);
await pg.evaluate(() => { const d = document.querySelector("#motion details.mo-dyn-mass"); if (d) d.open = true; });
const txt = await pg.evaluate(() => {
  const m = document.querySelector("#motion"), out = [];
  const w = document.createTreeWalker(m, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) { if (n.parentElement.closest('[translate="no"], svg, option')) continue; const t = n.textContent.trim(); if (/[A-Za-z]{3,}/.test(t) && !/^(CSV|GIF|N·mm|fps|px)$/.test(t)) out.push(t); }
  for (const o of m.querySelectorAll("select[data-dyn] option, select[data-mo=type] option")) if (/[A-Za-z]{3,}/.test(o.textContent.replace(/Spring 1|Concentric1|N·mm/g, ""))) out.push(o.textContent);
  return out;
});
check("DY-12", txt.length === 0, "the dynamics pane has no English left in the Russian interface", txt, await snap(pg, "ru"));
await pg.click("#lang-btn"); await pg.waitForTimeout(300);
check("DY-11", errs.length === 0, "no errors in the console", errs);
await finish(browser, pg);
