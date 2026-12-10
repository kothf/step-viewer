// Functional test of the sheet metal commands no deeper runner covers (docs/functional-tests.md, section M): each is
// used through the UI on a 120 × 80 × 2 base plate and what it made is checked against a number worked out by hand.
// ONLY = scenario ids (M-bend,M-cut, …).
import { open, check, finish, idle, cmd } from "./lib.mjs";
import { part, near, rel, num, ok, at, fit, view, faceSpot, scenarios, sketchOn, exitSketch, circle, rect, line } from "./funclib.mjs";

const { browser, pg } = await open("funcsheet");
const V0 = 120 * 80 * 2;
const sheet = () => pg.evaluate(() => {
  const s = window.__sv.model.last()?.sheet;
  return { crosses: s?.crosses?.length ?? 0, crossLen: (s?.crosses ?? []).map(c => Math.hypot(c.a[0] - c.b[0], c.a[1] - c.b[1])), gussets: s?.gussets?.length ?? 0, bends: s?.bends?.length ?? 0, panels: s?.panels?.length ?? 0 };
});
const smSel = async (key, v) => { await idle(pg); await pg.locator(`#mc-pm select[data-sm="${key}"]`).first().selectOption(String(v)); await idle(pg); };
async function plate() {
  await sketchOn(pg, "Top (XY)"); await rect(pg, [-60, -40, 0], [60, 40, 0]); await exitSketch(pg);
  await cmd(pg, "Base Flange/Tab"); await pg.waitForTimeout(600); await ok(pg);
  const s = await part(pg);
  if (!rel(s.v, V0, 1e-4)) throw new Error(`base plate volume ${s.v}`);
}
const zspan = s => s.box ? s.box[1][2] - s.box[0][2] : 0;
async function bendLine() { await sketchOn(pg, [0, 0, 2]); await line(pg, [20, -50, 2], [20, 50, 2]); await exitSketch(pg); }

await scenarios(pg, [
  ["M-bend", "Sketched Bend folds the 40 mm flap up 90° and keeps the sheet's volume", async () => {
    await plate(); await bendLine();
    await cmd(pg, "Sketched Bend"); await pg.waitForTimeout(800); await ok(pg);
    const s = await part(pg), sh = await sheet();
    check("M-bend", rel(s.v, V0, 0.02) && zspan(s) > 30 && sh.bends >= 1 && !s.bad.length, "Sketched Bend folds the 40 mm flap up 90° and keeps the sheet's volume", { v: s.v, box: s.box, sheet: sh, bad: s.bad });
    // Gusset on that bend: a rib grows, a groove is pressed in
    await fit(pg);
    await cmd(pg, "Sheet Metal Gusset"); await pg.waitForTimeout(800);
    const spot = await faceSpot(pg, ":b0:in");
    if (!spot) throw new Error("no bend face shown");
    await at(pg, spot);
    await ok(pg);
    const g = await part(pg), gs = await sheet();
    check("M-gusset", gs.gussets === 1 && !g.bad.length && Math.abs(g.v - s.v) > 1, "Sheet Metal Gusset on the bend adds one gusset", { v: g.v, before: s.v, sheet: gs, bad: g.bad, mode: g.mode });
  }],
  ["M-jog", "Jog offsets the flap 10 mm (outside dimension) and keeps the sheet's volume", async () => {
    await plate(); await bendLine();
    await cmd(pg, "Jog"); await pg.waitForTimeout(800);
    await num(pg, "offset", 10);
    await ok(pg);
    const s = await part(pg);
    check("M-jog", rel(s.v, V0, 0.03) && near(zspan(s), 10, 0.05) && !s.bad.length, "Jog offsets the flap 10 mm (outside dimension) and keeps the sheet's volume", { v: s.v, box: s.box, bad: s.bad });
  }],
  ["M-cross", "Cross Break on the top face adds two lines corner to corner and leaves the body", async () => {
    await plate();
    await cmd(pg, "Cross Break"); await pg.waitForTimeout(800);
    await at(pg, [10, 5, 2]);
    await ok(pg);
    const s = await part(pg), sh = await sheet();
    check("M-cross", sh.crosses === 2 && sh.crossLen.every(l => Math.abs(l - Math.hypot(120, 80)) < 0.5) && rel(s.v, V0, 1e-4) && !s.bad.length, "Cross Break on the top face adds two lines corner to corner and leaves the body", { v: s.v, sheet: sh, bad: s.bad });
  }],
  ["M-cut", "Normal Cut of a Ø20 circle removes π·10²·2", async () => {
    await plate();
    await sketchOn(pg, [30, 20, 2]); await circle(pg, [0, 0, 2], [10, 0, 2]); await exitSketch(pg);
    await cmd(pg, "Normal Cut"); await pg.waitForTimeout(800); await ok(pg);
    const s = await part(pg);
    check("M-cut", rel(s.v, V0 - Math.PI * 200, 2e-3) && !s.bad.length, "Normal Cut of a Ø20 circle removes π·10²·2", { v: s.v, want: V0 - Math.PI * 200, bad: s.bad });
  }],
  ["M-vent", "Vent of a Ø40 boundary with one 2 mm rib removes the circle less the rib", async () => {
    await plate();
    await sketchOn(pg, [35, 25, 2]); await circle(pg, [0, 0, 2], [20, 0, 2]); await line(pg, [-25, 0, 2], [25, 0, 2]); await exitSketch(pg);
    await cmd(pg, "Vent"); await pg.waitForTimeout(800); await ok(pg);
    const s = await part(pg), want = V0 - (Math.PI * 400 - 2 * 40) * 2;
    check("M-vent", rel(s.v, want, 0.02) && !s.bad.length, "Vent of a Ø40 boundary with one 2 mm rib removes the circle less the rib", { v: s.v, want, bad: s.bad });
  }],
  ["M-break", "Break Corner chamfer 10 on a corner removes 10·10/2·2", async () => {
    await plate();
    await cmd(pg, "Break Corner"); await pg.waitForTimeout(800);
    await smSel("kind", "chamfer");
    await view(pg, "iso");
    await at(pg, [60, -40, 1]);
    await num(pg, "size", 10);
    await ok(pg);
    const s = await part(pg);
    check("M-break", rel(s.v, V0 - 100, 2e-3) && !s.bad.length, "Break Corner chamfer 10 on a corner removes 10·10/2·2", { v: s.v, want: V0 - 100, bad: s.bad, mode: s.mode });
  }],
  ["M-closed", "Closed Corner runs one flange's end up to the other flange and adds material", async () => {
    await plate();
    await view(pg, "iso");
    for (const e of [[0, -40, 2], [60, 0, 2]]) {
      await cmd(pg, "Edge Flange"); await pg.waitForTimeout(600);
      await at(pg, e); await num(pg, "length", 25); await ok(pg);
    }
    const b = await part(pg);
    if (b.bad.length || (await sheet()).bends !== 2) throw new Error(`flanges: ${JSON.stringify(b.bad)}`);
    await view(pg, "iso");
    await cmd(pg, "Closed Corner"); await pg.waitForTimeout(800);
    await at(pg, [60, -39.5, 15]);
    await ok(pg);
    const s = await part(pg);
    check("M-closed", s.v > b.v + 10 && !s.bad.length, "Closed Corner runs one flange's end up to the other flange and adds material", { v: s.v, before: b.v, bad: s.bad, mode: s.mode });
  }],
]);
await finish(browser, pg);
