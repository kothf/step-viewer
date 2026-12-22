// Convert entities from a face in front of the sketch plane (Andrey 2026-12-21: "I try to select a specific face but
// it selects other"): the face under the pointer lights up where it is on the model, and its curves' landing place
// on the sketch plane is dashed. Block 100 × 60 × 10 on Top (XY), a sketch on Top (XY) under it, an isometric view,
// pointing at the top face (z = 10).
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, cmd } from "./lib.mjs";
const { browser, pg } = await open("convertdepth");
await makeBlock(pg, 100, 60, 10);
await pg.keyboard.press("Escape");
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1500);
await idle(pg);
await pg.mouse.move(400, 400); await pg.keyboard.press("0");
await pg.waitForTimeout(1200);
await cmd(pg, "Convert");
await pg.waitForTimeout(300);
// What the sketch draws: thick lines off the sketch plane (the face itself) and dashed ones on it (where the curves go).
const lines = () => pg.evaluate(() => {
  const ed = window.__sv.model.editor();
  const out = { src: [], land: [] };
  for (const o of ed.group.children) {
    const g = o.geometry, m = o.material;
    if (!g?.attributes?.instanceStart || !m?.linewidth) continue;
    const a = g.attributes.instanceStart.data.array, zs = [];
    for (let i = 2; i < a.length; i += 3) zs.push(Math.round(a[i] * 100) / 100);
    const z = [...new Set(zs)];
    if (m.linewidth === 3.5) out.src.push(z);
    if (m.linewidth === 2 && m.dashed) out.land.push(z);
  }
  return { ...out, hover: ed.converting?.hover?.label ?? null, picks: ed.converting?.items.map(i => i.label) ?? [] };
});
const spot = await screenOf(pg, [10, -10, 10]);
await pg.mouse.move(...spot);
await pg.waitForTimeout(250);
const h = await lines();
check("CD-1", h.hover === "Face" && h.src.length === 1 && h.src[0].join() === "10" && h.land.length === 1 && h.land[0].join() === "0",
  "pointing at the top face lights it up at z = 10 and dashes where its outline lands on the sketch plane (z = 0)", h, await snap(pg, "hover-top"));
await clickAt(pg, spot);
await pg.mouse.move(5, 5);
await pg.waitForTimeout(250);
const p = await lines();
check("CD-2", p.picks.join() === "Face" && p.src.length === 1 && p.src[0].join() === "10" && p.land.length === 0,
  "once picked, the face stays lit where it is on the model, and its curves show on the sketch plane in green", p, await snap(pg, "picked-top"));
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
const made = await pg.evaluate(() => window.__sv.model.editor().sk.ents.filter(e => e.t === "line").length);
const after = await lines();
check("CD-3", made === 4 && after.src.length === 0, "Enter copies the 4 outline lines and the highlight on the model goes", { made, after });
await finish(browser, pg);
