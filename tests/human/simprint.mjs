// 3D printed parts in a static study (FR-PRT): a printed material, Printed with infill, the bed face picked on the
// model, walls and infill shown on a section, and the results saying in words what gives way first.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("simprint");
await makeBlock(pg, 120, 20, 10);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const sim = () => pg.evaluate(() => window.__sv.sim.state());
// the block as drawn: its box in model mm
const box = await pg.evaluate(() => { const g = window.__sv.viewer.parts[0].mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; });
const cy = (box[1] + box[4]) / 2, cz = (box[2] + box[5]) / 2;
const pr = async () => (await sim()).print;

// SP-1: a printed material from the library; the Study tab offers Printed with infill.
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="new"]');
await idle(pg);
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "PLA (3D");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
const bondRow = await pg.evaluate(() => document.querySelector("#mat-dlg .mat-props")?.textContent ?? "");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
const hint = await pg.isVisible('#sim-tree [data-v="printhint"]');
check("SP-1", /Layer bond strength/.test(bondRow) && hint, "PLA (3D printed) lists its layer bond strength, and the Study tab points to Printed with infill", { hint }, await snap(pg, "simprint-material"));

// SP-2: ticked: the slicer's usual profile, lying on its largest flat face; the walls' thickness is shown.
await pg.check('#sim-tree input[data-k="print"]');
await idle(pg);
const p2 = await pr(), wall = await pg.textContent('#sim-tree [data-v="pwall"]');
check("SP-2", p2 && p2.settings.infill === 15 && p2.settings.pattern === "gyroid" && p2.settings.perimeters === 2 && Math.abs(Math.abs(p2.settings.up[2]) - 1) < 1e-9 && /0\.9 mm/.test(wall), "Printed with infill starts at 15 % gyroid, 2 × 0.45 mm walls, lying on a broad face", { p2, wall }, await snap(pg, "simprint-on"));

// SP-3: typed infill outside 0..100 is refused and marked; 25 % is kept and the infill's share rises.
await pg.fill('#sim-tree input[data-k="pinfill"]', "140");
await pg.press('#sim-tree input[data-k="pinfill"]', "Tab");
await pg.waitForTimeout(300);
const bad = await pg.getAttribute('#sim-tree input[data-k="pinfill"]', "aria-invalid"), p3a = await pr();
await pg.fill('#sim-tree input[data-k="pinfill"]', "25");
await pg.press('#sim-tree input[data-k="pinfill"]', "Tab");
await idle(pg);
const p3 = await pr();
check("SP-3", bad === "true" && p3a.settings.infill === 15 && p3.settings.infill === 25 && p3.k > p2.k, "140 % is refused and marked; 25 % is kept and the infill carries more", { bad, k: [p2.k, p3.k] }, await snap(pg, "simprint-infill"));

// SP-4: Pick the bed face, then a click on the part's end: up turns along X.
await pg.click('#sim-tree [data-a="pbed"]');
await pg.waitForTimeout(200);
const picking = (await pr()).picking;
await clickAt(pg, await screenOf(pg, [box[3], cy, cz]));
await idle(pg);
const p4 = await pr();
check("SP-4", picking && !p4.picking && Math.abs(Math.abs(p4.settings.up[0]) - 1) < 1e-9 && p4.settings.bed, "the bed face is picked on the model: standing on its end, the part is printed upright", { up: p4.settings.up }, await snap(pg, "simprint-bed"));
await pg.selectOption('#sim-tree select[data-k="pup"]', "+Z");
await idle(pg);

// held at one end, pushed down near the other
await pg.click('#sim-tools [data-s="fixed"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await clickAt(pg, await screenOf(pg, [box[3], cy, cz]));
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="force"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await clickAt(pg, await screenOf(pg, [box[0] + 20, cy, box[5]]));
await pg.fill('#sim-pm [data-n="value"]', "50");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
// SP-5: Show walls and infill cuts the part and colours the cap.
await pg.click('#sim-tree [data-a="pshow"]');
await pg.waitForTimeout(800);
const p5 = await pr();
check("SP-5", p5.show && p5.caps.painted > 0 && p5.caps.skin > 0 && p5.caps.core > 0, "a section plane comes in and its cap shows solid walls and infill apart", { caps: p5.caps }, await snap(pg, "simprint-caps"));

// SP-5b: every pattern is drawn at its spacing, the walls take about the infill share of the core, the cut is one layer.
const pats = {};
for (const pat of ["rectilinear", "grid", "triangles", "cubic", "honeycomb", "gyroid", "lightning"]) {
  await pg.selectOption('#sim-tree select[data-k="ppattern"]', pat);
  await pg.waitForTimeout(1200);
  const c = (await pr()).caps;
  pats[pat] = { share: +(c.infill / c.core).toFixed(3), layer: c.layer };
  await snap(pg, "simprint-pattern-" + pat);
}
const share = (await pr()).settings.infill / 100;
check("SP-5b", Object.values(pats).every(p => p.layer > 0 && Math.abs(p.share - share) < 0.35 * share), "each infill pattern shows its own walls on the cut, at the infill's share", { pats, share });

// SP-6: solved, the results say what gives way first.
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 });
await pg.waitForTimeout(500);
const s6 = await sim(), verdict = await pg.evaluate(() => document.querySelector('[data-v="pverdict"]')?.textContent ?? "");
await pg.evaluate(() => document.querySelector('[data-v="pverdict"]')?.scrollIntoView());
check("SP-6", !s6.error && s6.print?.check?.governs && /give way first|gives way first/.test(verdict) && s6.print.check.mass > 0, "the results card says in words whether the walls, the infill or the layers give way first, with the printed mass", { error: s6.error, check: s6.print?.check, verdict }, await snap(pg, "simprint-results"));

await finish(browser, pg);
