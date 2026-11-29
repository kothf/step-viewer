// Sheet metal by hand (test list /mnt/project-files/tests/sheetmetal-weldments-tests.md, ids S…).
import { open, snap, cmd, idle, screenOf, clickAt, check, finish } from "./lib.mjs";
import { state, ok, cancel, blank, num, sketchOn, tool, polyline, rect, look, arrows, drag, near, editRow } from "./smwlib.mjs";
const { browser, pg } = await open("sheetmetal");
const P = (x, y, z = 0) => screenOf(pg, [x, y, z]);
const only = (process.env.SM_ONLY ?? "").split(",").filter(Boolean);
const want = k => !only.length || only.includes(k);
let S;
const T = 2;

// ---------- S1: base flange from a closed rectangle ----------
await pg.click("#new-part"); await idle(pg);
await sketchOn(pg, "Top (XY)");
await rect(pg, [-60, -40, 0], [60, 40, 0]);
await ok(pg);
await blank(pg);
await cmd(pg, "Base Flange/Tab");
await pg.waitForTimeout(500);
await num(pg, "thickness", T);
await num(pg, "radius", 2);
const prevBase = await pg.evaluate(() => !!window.__sv.model.last()?.preview?.position?.length || (window.__sv.model.last()?.props?.volume ?? 0) > 0);
await ok(pg);
S = await state(pg);
check("S1", near(S.v, 120 * 80 * T, 0.01) && !S.bad.length && S.feats.at(-1) === "smbase:Base-Flange1", "base flange from a closed rectangle: 120 × 80 × 2 plate", { v: S.v, feats: S.feats, bad: S.bad, prevBase }, await snap(pg, "base-flange"));
const V1 = S.v;
await blank(pg);

// ---------- S4: edge flange picked in the view, preview, length arrow dragged ----------
await look(pg, [0.35, -1, 0.7]);
await cmd(pg, "Edge Flange");
await pg.waitForTimeout(500);
await clickAt(pg, await P(0, -40, T)); await idle(pg);
S = await state(pg);
const e1 = { edges: S.draft?.edges?.length, v: S.v, title: await pg.textContent("#mc-pm h3").catch(() => "") };
await num(pg, "length", 25);
const A = await arrows(pg, 10);
const imgArrow = await snap(pg, "edge-flange-arrow");
const lenArrow = A.find(a => a.key === "length");
if (lenArrow) await drag(pg, lenArrow.from, lenArrow.to);
S = await state(pg);
const dragged = S.draft?.length?.v;
check("S4", e1.edges === 1 && e1.v > V1 && lenArrow && dragged > 30 && dragged < 40, "edge flange: an edge clicked in the view, preview at once, length arrow dragged ~10 mm further", { e1, arrows: A.map(a => a.key), dragged }, imgArrow);
await num(pg, "length", 25);
await ok(pg);
S = await state(pg);
const V2 = S.v;
check("S4b", !S.bad.length && S.bends === 1 && near(V2, V1 + 120 * T * 25 - 0, 900), "edge flange made: one bend, volume grows by about a 25 mm wall", { v: V2, bends: S.bends, bad: S.bad });
await blank(pg);

// ---------- S5: edge flange on the left and right edges: corners with the first flange mitred ----------
await cmd(pg, "Edge Flange");
await pg.waitForTimeout(500);
await clickAt(pg, await P(-60, 0, T)); await idle(pg);
await clickAt(pg, await P(60, 0, T)); await idle(pg);
S = await state(pg);
const e2 = S.draft?.edges?.length;
await num(pg, "length", 25);
const imgE2 = await snap(pg, "edge-flange-sides");
await ok(pg);
S = await state(pg);
check("S5", e2 === 2 && !S.bad.length && S.bends === 3 && S.bodies === 1, "two more edge flanges on the side edges: 3 bends, still one body", { e2, bends: S.bends, bodies: S.bodies, v: S.v, bad: S.bad, warn: S.warn }, imgE2);
const V3 = S.v;
await blank(pg);

// ---------- S16: corner relief where the bends meet ----------
if (want("relief")) {
  await cmd(pg, "Corner Relief");
  await pg.waitForTimeout(800); await idle(pg);
  S = await state(pg);
  const r0 = { corners: S.draft?.corners, kind: S.draft?.kind };
  const t0 = Date.now();
  await ok(pg);
  const ms = Date.now() - t0;
  S = await state(pg);
  check("S16", !S.bad.length && S.v < V3 && ms < 30000, "corner relief on all corners: material taken out, rebuild under 30 s", { r0, v: S.v, V3, ms, bad: S.bad }, await snap(pg, "corner-relief"));
  await blank(pg);
}

// ---------- S7: hem on the front flange's tip ----------
if (want("hem")) {
  await cmd(pg, "Hem");
  await pg.waitForTimeout(500);
  await clickAt(pg, await P(0, -40, 25)); await idle(pg);
  S = await state(pg);
  const h0 = S.draft?.edges?.length;
  const HA = await arrows(pg, 4);
  const img = await snap(pg, "hem");
  await ok(pg);
  S = await state(pg);
  check("S7", h0 === 1 && !S.bad.length && S.bends >= 4, "hem on the flange tip edge picked in the view", { h0, arrows: HA.map(a => a.key), bends: S.bends, bad: S.bad }, img);
  await blank(pg);
}

// ---------- S24/S26/S25: flatten, properties, DXF ----------
const Vfold = (await state(pg)).v;
await cmd(pg, "Flatten"); await idle(pg);
S = await state(pg);
const box = await pg.evaluate(() => { const d = window.__sv.model.last().data; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.positions.length; i++) { lo[i % 3] = Math.min(lo[i % 3], d.positions[i]); hi[i % 3] = Math.max(hi[i % 3], d.positions[i]); } return hi.map((h, i) => +(h - lo[i]).toFixed(2)); });
const imgFlat = await snap(pg, "flat");
check("S24", near(S.v, Vfold, Vfold * 2e-3) && box.filter(x => x > 100).length === 2 && box.some(x => near(x, T, 0.01)), "Flatten: one flat plate of the same volume, thickness 2", { v: S.v, Vfold, box, feats: S.feats }, imgFlat);
await cmd(pg, "Sheet Metal Properties"); await pg.waitForTimeout(800);
const props = await pg.$$eval("#sm-props tr[data-prop]", trs => Object.fromEntries(trs.map(tr => [tr.dataset.prop, tr.querySelector("td:last-child")?.textContent.trim()])));
const imgProps = await snap(pg, "props");
check("S26", props && Object.keys(props).length > 5, "Sheet Metal Properties dialog lists the flat pattern values", props, imgProps);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
const [dl] = await Promise.all([pg.waitForEvent("download", { timeout: 60000 }), cmd(pg, "Flat pattern DXF")]);
const dxf = (await import("node:fs")).readFileSync(await dl.path(), "utf8");
const ents = (dxf.match(/\n\s*0\r?\n(LINE|ARC|CIRCLE|LWPOLYLINE|POLYLINE)\r?\n/g) ?? []).length;
check("S25", ents > 4 && ents < 400 && /BEND/i.test(dxf), "flat pattern DXF: a few dozen entities with bend lines", { ents, name: dl.suggestedFilename() });
await cmd(pg, "Flatten"); await idle(pg);
S = await state(pg);
check("S24b", near(S.v, Vfold, 1e-3 * Vfold) && !S.feats.some(f => f.startsWith("smflat") && !f.endsWith("-")), "Flatten again folds the part back", { v: S.v, feats: S.feats });
await blank(pg);

// ---------- S21: forming tool dimple placed by a click; edit adds a second one ----------
if (want("form")) {
  const V = (await state(pg)).v;
  await look(pg, [0.2, -0.4, 1]);
  await cmd(pg, "Forming Tool"); await pg.waitForTimeout(500);
  await clickAt(pg, await P(-20, 0, T)); await idle(pg);
  S = await state(pg);
  const n1 = S.draft?.pts?.length;
  const img = await snap(pg, "dimple");
  await ok(pg);
  S = await state(pg);
  const vd = S.v;
  await editRow(pg, "Form-Tool");
  await clickAt(pg, await P(20, 0, T)); await idle(pg);
  const n2 = (await state(pg)).draft?.pts?.length;
  await ok(pg);
  S = await state(pg);
  check("S21", n1 === 1 && n2 === 2 && !S.bad.length && vd !== V && S.v !== vd, "forming tool: a click places a dimple; editing it, a second click adds another", { n1, n2, V, vd, v: S.v, bad: S.bad }, img);
  await blank(pg);
}

// ---------- S30: edit the edge flange again, change its length, ✓; Ctrl+Z puts it back ----------
{
  const V = (await state(pg)).v;
  await editRow(pg, "Edge-Flange1");
  const m = (await state(pg)).mode;
  await num(pg, "length", 30);
  await ok(pg);
  const v30 = (await state(pg)).v;
  await pg.mouse.move(700, 450);
  await pg.keyboard.press("Control+z"); await idle(pg);
  S = await state(pg);
  check("S30", m === "feature" && v30 > V && near(S.v, V, 1e-6 * V), "edit a flange from the tree, length 30, ✓, then Ctrl+Z puts it back", { m, V, v30, v: S.v });
}

await finish(browser, pg);
