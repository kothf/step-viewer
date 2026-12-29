// Functional test of every part command (docs/functional-tests.md, section P): each command is used through the UI
// on a known model and what it made is checked against a number worked out by hand. Commands that already have
// such a check in a deeper runner (core*.mjs, extrude.mjs, surface.mjs, sheetmetal*.mjs, weldments*.mjs, …) are
// listed there and not repeated here. ONLY = scenario ids (P-scale,P-dome, or a prefix such as P-body).
import { open, snap, check, finish, idle, cmd, makeBlock } from "./lib.mjs";
import { part, near, rel, num, pick, tick, focusBox, ok, at, fit, view, treeRow, scenarios, shot, curves, holeCut, sketchOn, exitSketch, circle, rect, line, point, newPart } from "./funclib.mjs";

const { browser, pg } = await open("funcpart");
const V0 = 120000;
const HOLE = Math.PI * 6.25 * 5; // a Ø5 hole 5 deep
const blockAgain = async () => { await pg.keyboard.press("Escape"); await makeBlockHere(); };
async function makeBlockHere() {
  // makeBlock opens its own new part first
  await makeBlock(pg);
}
// faces of the 100 × 60 × 20 block centred on the origin, z 0..20, seen from the default iso view
const TOP = [10, 5, 20], FRONT = [10, -30, 8], RIGHT = [50, 5, 8];

// a Ø40 cylinder 40 tall on the origin, z 0..40, and a point on its side facing the default view
const VC = Math.PI * 400 * 40, CYL = [15, -Math.sqrt(400 - 225), 12];
async function cylinder() {
  await sketchOn(pg, "Top (XY)"); await circle(pg, [0, 0, 0], [20, 0, 0]);
  await cmd(pg, "Extrude"); await pg.waitForTimeout(800); await num(pg, "depth", 40); await ok(pg);
  await view(pg, "iso");
}
const frameOf = type => pg.evaluate(type => {
  const m = window.__sv.model, f = m.store.doc.features.filter(x => x.type === type).at(-1);
  return f ? m.last()?.frames?.[f.id] ?? null : null;
}, type);

async function editFeature(name) {
  const fly = pg.locator("#mc-treefly .mc-treefly-h");
  if (await fly.count() && !(await pg.locator("#mc-treefly #mc-tree .ft-row").first().isVisible().catch(() => false))) await fly.click();
  await pg.locator("#mc-tree .ft-row", { hasText: name }).first().click({ button: "right" }); await pg.waitForTimeout(200);
  await pg.locator("#mc-menu button", { hasText: "Edit feature" }).first().click(); await idle(pg); await pg.waitForTimeout(400);
}

await scenarios(pg, [
  ["P-scale", "Scale ×2 makes the block 8 times the volume", async () => {
    await makeBlock(pg);
    await cmd(pg, "Scale"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await num(pg, "factor", 2);
    await ok(pg);
    const s = await part(pg);
    check("P-scale", rel(s.v, 8 * V0) && !s.bad.length, "Scale ×2 makes the block 8 times the volume", { v: s.v, bad: s.bad });
  }],
  ["P-body-copy", "Body-Move/Copy with Copy makes a second body 200 mm away", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await tick(pg, "copy", true);
    await num(pg, "dx", 200);
    await ok(pg);
    const s = await part(pg);
    check("P-body-copy", rel(s.v, 2 * V0) && s.bodies === 2 && near(s.box?.[1]?.[0], 250, 0.5) && !s.bad.length, "Body-Move/Copy with Copy makes a second body 200 mm away", { v: s.v, bodies: s.bodies, box: s.box, bad: s.bad });
    // Body-Delete/Keep on the copy
    await fit(pg);
    await cmd(pg, "Body-Delete/Keep"); await pg.waitForTimeout(600);
    await at(pg, [210, 5, 20]);
    await ok(pg);
    const d = await part(pg);
    check("P-body-delete", rel(d.v, V0) && d.bodies === 1 && near(d.box?.[1]?.[0], 50, 0.5) && !d.bad.length, "Body-Delete/Keep removes the picked body", { v: d.v, bodies: d.bodies, box: d.box, bad: d.bad });
  }],
  ["P-body-move", "Body-Move/Copy without Copy moves the block up 30 mm", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await tick(pg, "copy", false);
    await num(pg, "dz", 30);
    await ok(pg);
    const s = await part(pg);
    check("P-body-move", rel(s.v, V0) && near(s.box?.[0]?.[2], 30, 0.5) && near(s.box?.[1]?.[2], 50, 0.5) && !s.bad.length, "Body-Move/Copy without Copy moves the block up 30 mm", { v: s.v, box: s.box, bad: s.bad });
  }],
  ["P-combine", "Combine Add joins two overlapping bodies into one 150 mm long", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP); await tick(pg, "copy", true); await num(pg, "dx", 50); await ok(pg);
    await cmd(pg, "Combine"); await pg.waitForTimeout(600);
    await pick(pg, "op", "add");
    await focusBox(pg, "main"); await at(pg, [-40, 5, 20]);
    await focusBox(pg, "bodies"); await at(pg, [90, 5, 20]);
    await ok(pg);
    const s = await part(pg);
    check("P-combine", rel(s.v, 150 * 60 * 20) && s.bodies === 1 && !s.bad.length, "Combine Add joins two overlapping bodies into one 150 mm long", { v: s.v, bodies: s.bodies, bad: s.bad });
  }],
  ["P-combine-sub", "Combine Subtract leaves the 50 mm the tool does not cover", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP); await tick(pg, "copy", true); await num(pg, "dx", 50); await ok(pg);
    await cmd(pg, "Combine"); await pg.waitForTimeout(600);
    await pick(pg, "op", "subtract");
    await focusBox(pg, "main"); await at(pg, [-40, 5, 20]);
    await focusBox(pg, "bodies"); await at(pg, [90, 5, 20]);
    await ok(pg);
    const s = await part(pg);
    check("P-combine-sub", rel(s.v, 50 * 60 * 20) && s.bodies === 1 && !s.bad.length, "Combine Subtract leaves the 50 mm the tool does not cover", { v: s.v, bodies: s.bodies, bad: s.bad });
  }],
  ["P-intersect", "Intersect finds the three regions of two overlapping bodies", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP); await tick(pg, "copy", true); await num(pg, "dx", 50); await ok(pg);
    await cmd(pg, "Intersect"); await pg.waitForTimeout(600);
    await ok(pg);
    const s = await part(pg);
    const n = Object.values(s.regions)[0];
    check("P-intersect", n === 3 && rel(s.v, 150 * 60 * 20) && !s.bad.length, "Intersect finds the three regions of two overlapping bodies", { regions: s.regions, v: s.v, bodies: s.bodies, bad: s.bad });
  }],
  ["P-split", "Split by the Right plane cuts the block into two bodies", async () => {
    await makeBlock(pg);
    await cmd(pg, "Split"); await pg.waitForTimeout(600);
    await focusBox(pg, "mplane");
    await treeRow(pg, "Right");
    await ok(pg);
    const s = await part(pg);
    check("P-split", rel(s.v, V0) && s.bodies === 2 && !s.bad.length, "Split by the Right plane cuts the block into two bodies", { v: s.v, bodies: s.bodies, bad: s.bad });
  }],
  ["P-moveface", "Move Face offsets the top face 5 mm up", async () => {
    await makeBlock(pg);
    await cmd(pg, "Move Face"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await num(pg, "distance", 5);
    await ok(pg);
    const s = await part(pg);
    check("P-moveface", rel(s.v, 100 * 60 * 25) && near(s.box?.[1]?.[2], 25, 0.05) && !s.bad.length, "Move Face offsets the top face 5 mm up", { v: s.v, box: s.box, bad: s.bad });
  }],
  ["P-draft", "Draft 5° on the front face about the bottom takes the wedge off", async () => {
    await makeBlock(pg);
    await cmd(pg, "Draft"); await pg.waitForTimeout(600);
    await num(pg, "angle", 5);
    await focusBox(pg, "nplane"); await pg.mouse.click(8, 450).catch(() => {});
    await at(pg, [10, 5, 0.5]).catch(() => {});
    await focusBox(pg, "faces"); await at(pg, FRONT);
    await ok(pg);
    const s = await part(pg);
    const wedge = 0.5 * 20 * 20 * Math.tan(5 * Math.PI / 180) * 100;
    check("P-draft", (near(s.v, V0 - wedge, 5) || near(s.v, V0 + wedge, 5)) && !s.bad.length, "Draft 5° on the front face about the bottom takes the wedge off", { v: s.v, expect: [V0 - wedge, V0 + wedge], bad: s.bad });
  }],
  ["P-dome", "Dome 5 mm on the top face adds a cap 5 mm high", async () => {
    await makeBlock(pg);
    await cmd(pg, "Dome"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await num(pg, "distance", 5);
    await ok(pg);
    if (process.env.SHOTS) { await view(pg, "front"); await shot(pg, "front"); await view(pg, "iso"); }
    const s = await part(pg);
    const add = s.v - V0;
    check("P-dome", add > 0.3 * 30000 && add < 0.75 * 30000 && near(s.box?.[1]?.[2], 25, 0.2) && !s.bad.length, "Dome 5 mm on the top face adds a cap 5 mm high", { added: add, box: s.box, bad: s.bad });
  }],
  ["P-delface", "Delete Face on the wall of a blind hole fills the hole back in", async () => {
    await makeBlock(pg);
    await holeCut(pg, 0, 0, 10, 10);
    const h = await part(pg);
    check("P-delface-hole", rel(h.v, V0 - Math.PI * 100 * 10), "the blind hole r10 × 10 is cut first", { v: h.v });
    await cmd(pg, "Delete Face"); await pg.waitForTimeout(600);
    await at(pg, [-7.07, 7.07, 15]);
    await ok(pg);
    const s = await part(pg);
    check("P-delface", rel(s.v, V0, 0.001) && !s.bad.length, "Delete Face on the wall of a blind hole fills the hole back in", { v: s.v, bad: s.bad, feats: s.feats });
  }],
  ["P-rib", "Rib from a line 20 mm above the top, 4 mm thick, adds 80 × 20 × 4", async () => {
    await makeBlock(pg);
    await sketchOn(pg, "Front (XZ)");
    await line(pg, [-40, 0, 40], [40, 0, 40]);
    await exitSketch(pg);
    await cmd(pg, "Rib"); await pg.waitForTimeout(800);
    await num(pg, "thickness", 4);
    await ok(pg);
    const s = await part(pg);
    check("P-rib", rel(s.v - V0, 80 * 20 * 4, 0.03) && near(s.box?.[1]?.[2], 40, 0.5) && !s.bad.length, "Rib from a line 20 mm above the top, 4 mm thick, adds 80 × 20 × 4", { added: s.v - V0, box: s.box, bad: s.bad });
  }],
  ["P-splitline", "Split Line by a line across the top splits faces and keeps the volume", async () => {
    await makeBlock(pg);
    const f0 = (await part(pg)).faces;
    await sketchOn(pg, TOP);
    await line(pg, [-70, 0, 20], [70, 0, 20]);
    await exitSketch(pg);
    await cmd(pg, "Split Line"); await pg.waitForTimeout(800);
    await ok(pg);
    const s = await part(pg);
    check("P-splitline", rel(s.v, V0, 0.001) && s.faces > f0 && !s.bad.length, "Split Line by a line across the top splits faces and keeps the volume", { v: s.v, faces: s.faces, before: f0, bad: s.bad });
  }],
  ["P-helix", "Helix on a circle r20, pitch 5, 4 turns is 4·√((2π·20)² + 5²) long and 20 high", async () => {
    await sketchOn(pg, "Top (XY)");
    await circle(pg, [0, 0, 0], [20, 0, 0]);
    await exitSketch(pg);
    await cmd(pg, "Helix/Spiral"); await pg.waitForTimeout(800);
    await num(pg, "pitch", 5); await num(pg, "revs", 4);
    await ok(pg);
    const c = Object.values(await curves(pg))[0];
    const want = 4 * Math.hypot(2 * Math.PI * 20, 5);
    check("P-helix", c && rel(c.len, want, 0.01) && near(c.zmax - c.zmin, 20, 0.05), "Helix on a circle r20, pitch 5, 4 turns is 4·√((2π·20)² + 5²) long and 20 high", { c, want });
  }],
  ["P-xyz", "Curve Through XYZ Points passes through its first and last typed points", async () => {
    await makeBlock(pg);
    await cmd(pg, "Curve Through XYZ Points"); await pg.waitForTimeout(800);
    await ok(pg);
    const c = Object.values(await curves(pg))[0];
    const at = (p, q) => p && Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.01;
    check("P-xyz", c && ((at(c.a, [0, 0, 0]) && at(c.b, [40, 0, 40])) || (at(c.b, [0, 0, 0]) && at(c.a, [40, 0, 40]))) && c.len > Math.hypot(40, 40), "Curve Through XYZ Points passes through its first and last typed points", { c });
  }],
  ["P-cutsweep", "Cut-Sweep of a Ø6 circle along a line on the top edge-to-edge removes half a Ø6 rod", async () => {
    await makeBlock(pg);
    await sketchOn(pg, TOP);
    await line(pg, [-70, 0, 20], [70, 0, 20]);
    await exitSketch(pg);
    await cmd(pg, "Cut-Sweep"); await pg.waitForTimeout(800);
    await pick(pg, "profileKind", "circular");
    await num(pg, "circular", 6);
    await ok(pg);
    const s = await part(pg);
    check("P-cutsweep", rel(V0 - s.v, Math.PI * 9 * 100 / 2, 0.02) && !s.bad.length, "Cut-Sweep of a Ø6 circle along a line on the top edge-to-edge removes half a Ø6 rod", { removed: V0 - s.v, want: Math.PI * 450, bad: s.bad });
  }],
  ["P-loftcut", "Cut-Loft from a 40 square on top to a 20 square on the bottom removes a frustum", async () => {
    await makeBlock(pg);
    await sketchOn(pg, TOP);
    await rect(pg, [-20, -20, 20], [20, 20, 20]);
    await exitSketch(pg);
    await sketchOn(pg, "Top (XY)");
    await rect(pg, [-10, -10, 0], [10, 10, 0]);
    await exitSketch(pg);
    await cmd(pg, "Cut-Loft"); await pg.waitForTimeout(800);
    await ok(pg);
    const s = await part(pg);
    const want = 20 / 3 * (1600 + 400 + 800);
    check("P-loftcut", rel(V0 - s.v, want, 0.02) && !s.bad.length, "Cut-Loft from a 40 square on top to a 20 square on the bottom removes a frustum", { removed: V0 - s.v, want, bad: s.bad });
  }],
  ["P-boundarycut", "Boundary Cut between the same two squares removes the same frustum", async () => {
    await makeBlock(pg);
    await sketchOn(pg, TOP);
    await rect(pg, [-20, -20, 20], [20, 20, 20]);
    await exitSketch(pg);
    await sketchOn(pg, "Top (XY)");
    await rect(pg, [-10, -10, 0], [10, 10, 0]);
    await exitSketch(pg);
    await cmd(pg, "Boundary Cut"); await pg.waitForTimeout(800);
    await ok(pg);
    const s = await part(pg);
    const want = 20 / 3 * (1600 + 400 + 800);
    check("P-boundarycut", rel(V0 - s.v, want, 0.02) && !s.bad.length, "Boundary Cut between the same two squares removes the same frustum", { removed: V0 - s.v, want, bad: s.bad });
  }],
  ["P-tpattern", "Table driven pattern with rows (20, 0) and (40, 0) cuts two more holes", async () => {
    await makeBlock(pg);
    await holeCut(pg, -30, 15, 5, 5);
    await cmd(pg, "Table driven pattern"); await pg.waitForTimeout(800);
    await focusBox(pg, "seeds");
    await treeRow(pg, "Cut");
    await ok(pg);
    const s = await part(pg);
    check("P-tpattern", rel(V0 - s.v, 3 * Math.PI * 25 * 5, 0.01) && !s.bad.length, "Table driven pattern with rows (20, 0) and (40, 0) cuts two more holes", { removed: V0 - s.v, want: 3 * Math.PI * 125, bad: s.bad });
  }],
  ["P-fpattern", "Fill pattern of a Ø5 hole over the 100 × 60 top: 45 holes square, 67 staggered, 43 with two skipped", async () => {
    await makeBlock(pg);
    await holeCut(pg, 0, 0, 2.5, 5);
    await cmd(pg, "Fill pattern"); await pg.waitForTimeout(800);
    await focusBox(pg, "seeds"); await treeRow(pg, "Cut");
    // the seed moves focus to the face box: click the top face away from the hole
    await at(pg, TOP);
    const focus = await pg.evaluate(() => document.querySelector("#mc-pm .pm-box.focus")?.getAttribute("data-focus"));
    const dots = await pg.locator("#mc-layer .pat-spot").count();
    await ok(pg);
    let s = await part(pg);
    check("P-fpattern-square", rel(V0 - s.v, 45 * HOLE, 0.01) && !s.bad.length && dots === 44 && focus === "skip", "Fill pattern, square 10 mm: 45 holes, 44 dots to skip", { removed: V0 - s.v, want: 45 * HOLE, dots, focus, bad: s.bad });
    await editFeature("FillPattern1");
    await pick(pg, "layout", "stagger");
    await ok(pg);
    s = await part(pg);
    check("P-fpattern-stagger", rel(V0 - s.v, 67 * HOLE, 0.01) && !s.bad.length, "Fill pattern, staggered 60°: 67 holes", { removed: V0 - s.v, want: 67 * HOLE, bad: s.bad });
    await editFeature("FillPattern1");
    await pick(pg, "layout", "square");
    const skip = pg.locator('#mc-pm input[data-k="skip"]');
    await skip.fill("1,0; -1,0"); await skip.press("Tab"); await idle(pg);
    await ok(pg);
    s = await part(pg);
    check("P-fpattern-skip", rel(V0 - s.v, 43 * HOLE, 0.01) && !s.bad.length, "Fill pattern with 1,0 and -1,0 skipped: 43 holes", { removed: V0 - s.v, want: 43 * HOLE, bad: s.bad });
  }],
  ["P-fillet-conic", "Conic fillet R5 on the top front edge: ρ 0.5 takes 25/6 mm² × 100, ρ 0.8 less, ρ 0.99 is refused in the panel", async () => {
    await makeBlock(pg);
    await cmd(pg, "Fillet"); await pg.waitForTimeout(800);
    await at(pg, [10, -30, 20]);
    await num(pg, "radius", 5);
    await pick(pg, "fprofile", "conic");
    await ok(pg);
    let s = await part(pg);
    const c5 = 25 / 6 * 100;
    check("P-fillet-conic", near(V0 - s.v, c5, 0.5) && !s.bad.length, "Conic fillet R5, ρ 0.5: 416.7 mm³ taken", { removed: V0 - s.v, want: c5, bad: s.bad });
    await editFeature("Fillet1");
    const rho = pg.locator("#mc-pm input[data-rho]");
    await rho.fill("0.99"); await rho.press("Tab"); await idle(pg);
    const bad = await pg.evaluate(() => ({ msg: document.querySelector("#mc-pm [data-v=rhobad]:not([hidden])")?.textContent ?? "", inv: document.querySelector("#mc-pm input[data-rho]")?.getAttribute("aria-invalid"), toasts: document.querySelectorAll(".toast").length }));
    check("P-fillet-rhobad", /0\.05/.test(bad.msg) && bad.inv === "true" && bad.toasts === 0, "Rho 0.99 is refused under the field, no toast", bad);
    await rho.fill("0.8"); await rho.press("Tab"); await idle(pg);
    await ok(pg);
    s = await part(pg);
    check("P-fillet-conic8", V0 - s.v > 50 && V0 - s.v < c5 - 50 && !s.bad.length, "Conic fillet R5, ρ 0.8 takes less than ρ 0.5", { removed: V0 - s.v, bad: s.bad });
  }],
  ["P-fillet-curv", "Curvature continuous fillet R5 on the top front edge takes 25/10 mm² × 100", async () => {
    await makeBlock(pg);
    await cmd(pg, "Fillet"); await pg.waitForTimeout(800);
    await at(pg, [10, -30, 20]);
    await num(pg, "radius", 5);
    await pick(pg, "fprofile", "curvature");
    await ok(pg);
    const s = await part(pg);
    check("P-fillet-curv", near(V0 - s.v, 250, 0.5) && !s.bad.length, "Curvature continuous fillet R5: 250 mm³ taken", { removed: V0 - s.v, want: 250, bad: s.bad });
  }],
  ["P-fillet-hold", "Face fillet between the top strip and the front face held at a slot edge 10 mm back: R10 over 100 mm", async () => {
    await makeBlock(pg);
    await sketchOn(pg, TOP);
    await rect(pg, [-55, -20, 20], [55, -15, 20]);
    await cmd(pg, "Cut"); await pg.waitForTimeout(800);
    await pick(pg, "end", "blind");
    await num(pg, "depth", 2);
    await ok(pg);
    await cmd(pg, "Fillet"); await pg.waitForTimeout(800);
    await pick(pg, "kind", "face");
    await at(pg, [10, -25, 20]);
    await at(pg, FRONT);
    await focusBox(pg, "hold");
    await at(pg, [10, -20, 20]);
    const radiusShown = await pg.locator('#mc-pm input[data-num="radius"]').count();
    await ok(pg);
    const s = await part(pg);
    const want = 1000 + 100 * (1 - Math.PI / 4) * 100;
    check("P-fillet-hold", near(V0 - s.v, want, 2) && !s.bad.length && radiusShown === 0, "Face fillet held 10 mm back on a 90° corner: R10, 1000 + 2146 mm³ taken", { removed: V0 - s.v, want, radiusShown, bad: s.bad });
  }],
  ["P-spattern", "Sketch driven pattern on two sketch points cuts two more holes", async () => {
    await makeBlock(pg);
    await holeCut(pg, -30, 15, 5, 5);
    await sketchOn(pg, [10, -10, 20]);
    await point(pg, [0, 0, 20]); await point(pg, [25, -15, 20]);
    await exitSketch(pg);
    await cmd(pg, "Sketch driven pattern"); await pg.waitForTimeout(800);
    await focusBox(pg, "psketch"); await treeRow(pg, "Sketch3");
    await focusBox(pg, "seeds"); await treeRow(pg, "Cut");
    await ok(pg);
    const s = await part(pg);
    check("P-spattern", rel(V0 - s.v, 3 * Math.PI * 25 * 5, 0.01) && !s.bad.length, "Sketch driven pattern on two sketch points cuts two more holes", { removed: V0 - s.v, want: 3 * Math.PI * 125, bad: s.bad });
  }],
  ["P-flex", "Flex bend 90° keeps the volume and lifts the ends", async () => {
    await makeBlock(pg);
    await cmd(pg, "Flex"); await pg.waitForTimeout(600);
    await at(pg, TOP);
    await pick(pg, "kind", "bend"); await pick(pg, "axis", "x"); await num(pg, "angle", 90);
    await ok(pg);
    const s = await part(pg);
    check("P-flex", rel(s.v, V0, 0.03) && (s.box?.[1]?.[2] - s.box?.[0]?.[2]) > 30 && !s.bad.length, "Flex bend 90° keeps the volume and lifts the ends", { v: s.v, box: s.box, bad: s.bad });
  }],
  ["P-wrap", "Wrap emboss 1 mm of a 10 × 10 square onto a Ø40 cylinder adds about 10·½·(21² − 20²)/2", async () => {
    await cylinder();
    await sketchOn(pg, "Front (XZ)"); await rect(pg, [-5, 0, 25], [5, 0, 35]); await exitSketch(pg);
    await cmd(pg, "Wrap"); await pg.waitForTimeout(800);
    await at(pg, CYL);
    await num(pg, "depth", 1);
    await ok(pg);
    const s = await part(pg), want = VC + 10 * 0.5 * (21 * 21 - 20 * 20) / 2;
    check("P-wrap", rel(s.v, want, 0.03) && !s.bad.length, "Wrap emboss 1 mm of a 10 × 10 square onto a Ø40 cylinder adds about 102.5 mm³", { v: s.v, want, bad: s.bad });
  }],
  ["P-projcurve", "Projected Curve of a 20 mm line onto a Ø40 cylinder is the 60° arc, 20.94 mm long", async () => {
    await cylinder();
    await sketchOn(pg, "Front (XZ)"); await line(pg, [-10, 0, 20], [10, 0, 20]); await exitSketch(pg);
    await cmd(pg, "Projected Curve"); await pg.waitForTimeout(800);
    await ok(pg);
    const s = await part(pg), c = Object.values(await curves(pg))[0];
    check("P-projcurve", c && near(c.len, 20 * Math.PI / 3, 0.1) && near(c.zmin, 20, 0.01) && near(c.zmax, 20, 0.01) && !s.bad.length, "Projected Curve of a 20 mm line onto a Ø40 cylinder is the 60° arc, 20.94 mm long", { c, bad: s.bad });
  }],
  ["P-compcurve", "Composite Curve of two top edges meeting at a corner is 100 + 60 mm long", async () => {
    await makeBlock(pg);
    await cmd(pg, "Composite Curve"); await pg.waitForTimeout(800);
    await at(pg, [0, -30, 20]); await at(pg, [50, 0, 20]);
    await ok(pg);
    const s = await part(pg), c = Object.values(await curves(pg))[0];
    check("P-compcurve", c && near(c.len, 160, 0.05) && !s.bad.length, "Composite Curve of two top edges meeting at a corner is 100 + 60 mm long", { c, bad: s.bad });
  }],
  ["P-axis", "Axis from a cylindrical face lies on the cylinder's axis", async () => {
    await cylinder();
    await cmd(pg, "Axis"); await pg.waitForTimeout(800);
    await pick(pg, "mode", "cylinder");
    await at(pg, CYL);
    await ok(pg);
    const f = await frameOf("axis"), s = await part(pg);
    check("P-axis", f && near(Math.abs(f.n[2]), 1, 1e-6) && near(Math.hypot(f.o[0], f.o[1]), 0, 1e-4) && !s.bad.length, "Axis from a cylindrical face lies on the cylinder's axis", { f, bad: s.bad });
  }],
  ["P-point", "Point at the centre of the top face is at (0, 0, 20)", async () => {
    await makeBlock(pg);
    await cmd(pg, "Point"); await pg.waitForTimeout(800);
    await pick(pg, "mode", "face");
    await at(pg, TOP);
    await ok(pg);
    const f = await frameOf("point"), s = await part(pg);
    check("P-point", f && near(f.o[0], 0, 1e-4) && near(f.o[1], 0, 1e-4) && near(f.o[2], 20, 1e-4) && !s.bad.length, "Point at the centre of the top face is at (0, 0, 20)", { f, bad: s.bad });
  }],
  ["P-csys", "Coordinate system with its origin at a corner and X along an edge", async () => {
    await makeBlock(pg);
    await cmd(pg, "Coordinate system"); await pg.waitForTimeout(800);
    await at(pg, [47, -30, 20]);
    await focusBox(pg, "cx"); await at(pg, [0, -30, 20]);
    await ok(pg);
    const f = await frameOf("csys"), s = await part(pg);
    check("P-csys", f && near(f.o[0], 50, 1e-4) && near(f.o[1], -30, 1e-4) && near(f.o[2], 20, 1e-4) && near(Math.abs(f.x[0]), 1, 1e-6) && near(Math.abs(f.n[2]), 1, 1e-6) && !s.bad.length, "Coordinate system with its origin at a corner and X along an edge", { f, bad: s.bad });
  }],
  ["P-indent", "Indent with Cut takes the overlap (70 × 60 × 5) out of the target and keeps the tool", async () => {
    await makeBlock(pg);
    await cmd(pg, "Body-Move/Copy"); await pg.waitForTimeout(600);
    await at(pg, TOP); await tick(pg, "copy", true); await num(pg, "dx", 30); await num(pg, "dz", 15); await ok(pg);
    await cmd(pg, "Indent"); await pg.waitForTimeout(800);
    await focusBox(pg, "main"); await at(pg, [-40, 5, 20]);
    await focusBox(pg, "bodies"); await at(pg, [40, 5, 35]);
    await tick(pg, "cut", true);
    await ok(pg);
    const s = await part(pg), want = 2 * V0 - 70 * 60 * 5;
    check("P-indent", rel(s.v, want, 1e-4) && s.bodies === 2 && !s.bad.length, "Indent with Cut takes the overlap (70 × 60 × 5) out of the target and keeps the tool", { v: s.v, want, bodies: s.bodies, bad: s.bad });
  }],
  ["P-heal", "Check-Heal on a good block finds nothing to heal and keeps the volume", async () => {
    await makeBlock(pg);
    await cmd(pg, "Check-Heal"); await pg.waitForTimeout(800);
    const txt = await pg.textContent("#mc-pm");
    await ok(pg);
    const s = await part(pg);
    check("P-heal", rel(s.v, V0, 1e-6) && /0 free edges before, 0 after/.test(txt) && !s.bad.length, "Check-Heal on a good block finds nothing to heal and keeps the volume", { v: s.v, bad: s.bad });
  }],
  ["P-insert", "Insert part of an exported STEP, then Recognize Features gives editable features of the same volume", async () => {
    // the model: block with a blind Ø20 hole 10 deep
    await makeBlock(pg);
    await holeCut(pg, -20, 0, 10, 10);
    const v1 = (await part(pg)).v;
    const dl = pg.waitForEvent("download", { timeout: 60000 }); dl.catch(() => {});
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="export"]');
    await pg.locator('#export-dlg input[name="xf"][value="step"]').check();
    await pg.click('#export-dlg [data-a="ok"]');
    const file = `/tmp/fp/insert-${Date.now()}.step`;
    await (await dl).saveAs(file);
    await newPart(pg);
    const fc = pg.waitForEvent("filechooser", { timeout: 30000 }); fc.catch(() => {});
    await cmd(pg, "Insert part");
    // parts open in other tabs come first in a menu
    await pg.waitForTimeout(400);
    if (await pg.isVisible("#mc-menu [data-doc]")) await pg.getByRole("menuitem", { name: "Browse…" }).click();
    await (await fc).setFiles(file);
    await pg.waitForTimeout(1500); await idle(pg);
    if ((await part(pg)).mode === "feature") await ok(pg);
    const a = await part(pg);
    check("P-insert", rel(a.v, v1, 1e-4) && a.feats.includes("import") && !a.bad.length, "Insert part of an exported STEP keeps the model's volume", { v: a.v, v1, feats: a.feats, bad: a.bad });
    await cmd(pg, "Recognize Features"); await pg.waitForTimeout(3000); await idle(pg);
    const r = await part(pg);
    check("P-recognize", rel(r.v, v1, 1e-4) && r.feats.some(t => t === "extrude") && r.feats.some(t => t === "hole" || t === "extrude" && r.feats.filter(x => x === "extrude").length > 1) && !r.bad.length, "Recognize Features turns it into editable features of the same volume", { v: r.v, v1, feats: r.feats, bad: r.bad });
  }],
  ["P-sweep", "Sweep of a Ø10 circle up a 40 mm line from the top face adds a Ø10 × 40 rod", async () => {
    await makeBlock(pg);
    await sketchOn(pg, "Front (XZ)"); await line(pg, [0, 0, 20], [0, 0, 60]); await exitSketch(pg);
    await cmd(pg, "Sweep"); await pg.waitForTimeout(800);
    await pick(pg, "profileKind", "circular");
    await num(pg, "circular", 10);
    await ok(pg);
    const s = await part(pg), want = V0 + Math.PI * 25 * 40;
    check("P-sweep", rel(s.v, want, 2e-3) && !s.bad.length, "Sweep of a Ø10 circle up a 40 mm line from the top face adds a Ø10 × 40 rod", { v: s.v, want, bad: s.bad });
  }],
  ["P-loft", "Loft from a 40 square on the top face to a 20 square 30 mm above adds a frustum", async () => {
    await makeBlock(pg);
    await sketchOn(pg, TOP); await rect(pg, [-20, -20, 20], [20, 20, 20]); await exitSketch(pg);
    await cmd(pg, "Plane"); await pg.waitForTimeout(800); await num(pg, "offset", 50); await ok(pg);
    await sketchOn(pg, [3, 2, 50]); await rect(pg, [-10, -10, 50], [10, 10, 50]); await exitSketch(pg);
    await cmd(pg, "Loft"); await pg.waitForTimeout(800);
    await ok(pg);
    const s = await part(pg), want = V0 + 30 / 3 * (1600 + 400 + 800);
    check("P-loft", rel(s.v, want, 2e-3) && !s.bad.length, "Loft from a 40 square on the top face to a 20 square 30 mm above adds a frustum", { v: s.v, want, bad: s.bad, feats: s.feats });
  }],
]);

await snap(pg, "end");
await finish(browser, pg);
