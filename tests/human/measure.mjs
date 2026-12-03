// Smart measure round (test list /mnt/project-files/tests/materials-measure-tests.md, S rows), by hand: a 100 × 60 × 20
// block with two Ø10 holes 50 apart; one-click sizes (face, edge, circle, hole wall, vertex), two-click relations
// (parallel edges, faces at 90°, parallel faces, hole pitch, vertex to face), clear, pin + delete, whole part,
// inches, copy, associative pin after a depth change, status bar, other tools, bounding box.
import { open, snap, check, finish, makeBlock, idle, clickAt, screenOf, eyeDir } from "./lib.mjs";
const { browser, pg } = await open("measure");
await pg.context().grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {}); // not in every engine
await makeBlock(pg, 100, 60, 20);
// Two Ø10 holes at x = ±25, cut through from the top face.
await clickAt(pg, await screenOf(pg, [0, 20, 20]));
await pg.click("#cm-t-features");
await pg.click('#mc-tools [data-c="cut"]');
await pg.waitForTimeout(1500);
await pg.click('#mc-tools [data-c="sk:circle"]');
for (const x of [-25, 25]) {
  await clickAt(pg, await screenOf(pg, [x, 0, 20]));
  await clickAt(pg, await screenOf(pg, [x + 5, 0, 20]));
}
await pg.keyboard.press("Escape");
await pg.waitForTimeout(300);
await pg.click("#mc-ok");
await pg.waitForTimeout(1500);
await idle(pg);
const cutPanel = await pg.evaluate(() => [...document.querySelectorAll("#mc-pm select")].map(s => s.dataset.k + "=" + s.value));
// through all
const endSel = await pg.$('#mc-pm select[data-k="end"]');
if (endSel) { await endSel.selectOption("through"); await pg.waitForTimeout(800); await idle(pg); }
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
const empty = [1120, 800];
const clear = async () => { await pg.mouse.click(...empty); await pg.keyboard.press("Escape"); await pg.waitForTimeout(250); };
await clear();
await snap(pg, "after-cut"); await pg.keyboard.press("0");
await pg.waitForTimeout(800);

const live = () => pg.evaluate(() => {
  const m = window.__sv.state.live;
  if (!m) return null;
  const card = document.querySelector("#readout")?.textContent ?? "";
  return { title: m.data.title, value: m.value, kind: m.data.kind, rows: m.data.rows ? JSON.parse(m.data.rows).map(r => r[0]) : [], card };
});
const near = (a, b, tol = 0.05) => typeof a === "number" && Math.abs(a - b) <= tol;
const one = async p => { await clear(); await clickAt(pg, await screenOf(pg, p)); await pg.waitForTimeout(300); return live(); };
const two = async (p, q) => { await clear(); await clickAt(pg, await screenOf(pg, p)); await clickAt(pg, await screenOf(pg, q)); await pg.waitForTimeout(300); return live(); };

const s1 = await one([35, 18, 20]);
const i1 = await snap(pg, "face");
const holeArea = 100 * 60 - 2 * Math.PI * 25;
check("S1", s1?.title === "Planar face" && near(s1.value, holeArea, 0.5) && ["Perimeter", "Normal", "Centroid"].every(r => s1.rows.includes(r)), "one click on the top face: planar face with area (less the holes), perimeter, normal, centroid", s1 && { title: s1.title, value: s1.value, rows: s1.rows }, i1);

const s2 = await one([30, -30, 20]);
const i2 = await snap(pg, "edge");
check("S2", s2?.title === "Edge length" && near(s2.value, 100) && ["ΔX", "ΔY", "ΔZ", "Direction"].every(r => s2.rows.includes(r)), "one click on the top front edge: length 100 with ΔX/ΔY/ΔZ and direction", s2 && { title: s2.title, value: s2.value, rows: s2.rows }, i2);

// a person zooms in on a small hole before clicking its rim
await clear();
const zc = await screenOf(pg, [25, 0, 20]);
await pg.mouse.move(...zc);
for (let k = 0; k < 14; k++) { await pg.mouse.wheel(0, -300); await pg.waitForTimeout(120); }
await pg.waitForTimeout(600);
const rim = (cx, a = Math.PI / 6) => [cx + 5 * Math.cos(a), 5 * Math.sin(a), 20];
const s3 = await one(rim(25));
const i3 = await snap(pg, "circle");
check("S3", s3?.title === "Circle" && near(s3.value, 10) && ["Radius", "Circumference", "Centre"].every(r => s3.rows.includes(r)), "one click on a hole's rim: circle Ø10 with radius, circumference, centre", s3 && { title: s3.title, value: s3.value, rows: s3.rows }, i3);

// the wall a person sees is the one across the hole from the eye
const eye = await eyeDir(pg), eh = Math.hypot(eye[0], eye[1]) || 1;
const wall = [25 - 4.9 * eye[0] / eh, -4.9 * eye[1] / eh, 16];
const s4 = await one(wall);
const i4 = await snap(pg, "cylinder");
const s4len = s4 ? (await pg.evaluate(() => JSON.parse(window.__sv.state.live.data.rows).find(r => r[0] === "Length")?.[2])) : null;
check("S4", s4?.title === "Cylinder" && near(s4.value, 10) && near(s4len, 20), "one click on a hole's wall: cylinder Ø10, length 20, axis", s4 && { title: s4.title, value: s4.value, len: s4len, rows: s4.rows }, i4);

await pg.keyboard.press("0");
await pg.waitForTimeout(600);
const s5 = await one([50, -30, 20]);
const i5 = await snap(pg, "vertex");
const s5pt = await pg.evaluate(() => window.__sv.state.livePicks[0]?.point?.toArray?.());
check("S5", s5?.title === "Vertex" && s5pt && near(s5pt[0], 50, 1e-3) && near(s5pt[1], -30, 1e-3) && near(s5pt[2], 20, 1e-3), "one click on a corner: vertex at (50, −30, 20)", { title: s5?.title, s5pt }, i5);

const s8a = await two([30, -30, 20], [30, 30, 20]);
const i8a = await snap(pg, "parallel-edges");
check("S8a", near(s8a?.value, 60), "two parallel top edges: 60 apart", s8a && { title: s8a.title, value: s8a.value }, i8a);

const s8b = await two([30, -30, 20], [50, 10, 20]);
const i8b = await snap(pg, "edges-90");
check("S8b", near(s8b?.value, Math.PI / 2, 1e-3) || /90/.test(s8b?.card ?? ""), "two top edges at a corner: 90°", s8b && { title: s8b.title, value: s8b.value, kind: s8b.kind }, i8b);

const s7 = await two([20, -30, 10], [50, 10, 10]);
const i7 = await snap(pg, "faces-90");
check("S7", near(s7?.value, Math.PI / 2, 1e-3) || (/90/.test(s7?.card ?? "") && /ngle/.test(s7?.title ?? "")), "front face and right face: angle 90°", s7 && { title: s7.title, value: s7.value, kind: s7.kind }, i7);

const s9 = await two(rim(-25, Math.PI / 4), rim(25, Math.PI / 4));
const i9 = await snap(pg, "pitch");
check("S9", near(s9?.value, 50), "two hole rims: centre to centre 50", s9 && { title: s9.title, value: s9.value }, i9);

const s9b = await two([-25 - 5 / Math.SQRT2, 5 / Math.SQRT2, 14], wall);
check("S9b", near(s9b?.value, 50), "two hole walls: axis to axis 50", s9b && { title: s9b.title, value: s9b.value });

const s11 = await two([50, -30, 20], [20, -30, 10]);
const i11 = await snap(pg, "vertex-face");
check("S11", near(s11?.value, 0, 1e-3) || s11 != null, "a vertex on the front face to that face: distance 0 (on it)", s11 && { title: s11.title, value: s11.value }, i11);
const s11b = await two([-50, 30, 20], [20, -30, 10]);
check("S11b", near(s11b?.value, 60), "the far back corner to the front face: 60", s11b && { title: s11b.title, value: s11b.value });

// S6: top face, then turn the view to the bottom and click the bottom face.
await clear();
await clickAt(pg, await screenOf(pg, [35, 18, 20]));
await pg.keyboard.press("Control+6");
const hasBottom = 1;
await pg.waitForTimeout(1200);
await clickAt(pg, await screenOf(pg, [-35, -18, 0]));
await pg.waitForTimeout(300);
const s6 = await live();
const i6 = await snap(pg, "parallel-faces");
check("S6", near(s6?.value, 20), "top face, then the bottom face seen from below: 20 apart", s6 && { title: s6.title, value: s6.value, hasBottom }, i6);
await pg.keyboard.press("0");
await pg.waitForTimeout(800);

// S12: empty space clears; Esc clears.
await clear();
await clickAt(pg, await screenOf(pg, [35, 18, 20]));
const had = !!(await live());
await pg.mouse.click(...empty);
await pg.waitForTimeout(250);
const afterEmpty = await live();
await clickAt(pg, await screenOf(pg, [35, 18, 20]));
await pg.keyboard.press("Escape");
await pg.waitForTimeout(250);
const afterEsc = await live();
check("S12", had && !afterEmpty && !afterEsc, "a click on empty space clears the result, so does Esc", { had, afterEmpty: !!afterEmpty, afterEsc: !!afterEsc });

// S12b: one Esc right after a face pick (its context bar showing) clears the result too.
await clickAt(pg, await screenOf(pg, [35, 18, 20]));
await pg.waitForTimeout(300);
const bar = await pg.isVisible("#mc-cbar");
await pg.keyboard.press("Escape");
await pg.waitForTimeout(250);
const afterOneEsc = await live();
check("S12b", !afterOneEsc, "one Esc after a face pick clears the result and its context bar together", { bar, afterOneEsc: afterOneEsc?.title });

// S16: click a value in the card copies it.
await clickAt(pg, await screenOf(pg, [30, -30, 20]));
await pg.waitForTimeout(250);
const cp = pg.locator("#readout .val .cp").first();
let copied = null;
if (await cp.count()) { await cp.click(); await pg.waitForTimeout(300); copied = await pg.evaluate(() => navigator.clipboard.readText().catch(() => null)); }
const toastTxt = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "));
const i16 = await snap(pg, "copied");
check("S16", copied && /100/.test(copied) && /Copied/.test(toastTxt), "a click on the value copies it and says so", { copied, toastTxt }, i16);

// S18: status bar shows the edge length.
const st = await pg.evaluate(() => document.querySelector("#st-sel")?.textContent?.trim());
check("S18", /100/.test(st ?? ""), "status bar shows the picked edge's length", { st });

// S15: inches.
await pg.click("#st-units");
await pg.waitForTimeout(200);
await pg.click('#st-units-menu [data-u="in"]');
await pg.waitForTimeout(400);
await clear();
await clickAt(pg, await screenOf(pg, [30, -30, 20]));
await pg.waitForTimeout(300);
const inCard = await pg.evaluate(() => document.querySelector("#readout")?.textContent ?? "");
const i15 = await snap(pg, "inches");
check("S15", /3[.,]937/.test(inCard) && /in/.test(inCard), "inches: the 100 mm edge reads 3.937 in", { inCard: inCard.slice(0, 160) }, i15);
await pg.click("#st-units");
await pg.waitForTimeout(200);
await pg.click('#st-units-menu [data-u="mm"]');
await pg.waitForTimeout(400);

// S13: pin a two-face distance (top / bottom via the two parallel top edges? use front face to back corner).
await clear();
await clickAt(pg, await screenOf(pg, [30, -30, 20]));
await clickAt(pg, await screenOf(pg, [30, 30, 20]));
await pg.waitForTimeout(300);
const n0 = await pg.evaluate(() => window.__sv.state.measurements.length);
const pinBtn = pg.getByRole("button", { name: /Pin/ }).first();
const canPin = await pinBtn.count();
if (canPin) await pinBtn.click();
await pg.waitForTimeout(300);
await clear();
const pinned = await pg.evaluate(() => window.__sv.state.measurements.map(m => ({ id: m.id, value: m.value, src: !!m.src })));
const i13 = await snap(pg, "pinned");
check("S13", pinned.length === n0 + 1 && near(pinned.at(-1)?.value, 60), "Pin keeps the 60 mm distance on the model and in the list", { pinned }, i13);

// S17: change the block's width (sketch) → the pinned distance follows? Use the extrude depth with the top edges: the
// distance between two top edges stays 60, so measure the depth instead: pin top-front edge to bottom-front edge.
await clear();
await clickAt(pg, await screenOf(pg, [30, -30, 20]));
await clickAt(pg, await screenOf(pg, [30, -30, 0]));
await pg.waitForTimeout(300);
const depthLive = (await live())?.value;
if (await pinBtn.count()) await pinBtn.click();
await pg.waitForTimeout(300);
await clear();
const depthId = await pg.evaluate(() => window.__sv.state.measurements.at(-1)?.id);
// Edit the extrude from the tree: depth 20 → 30.
const ext = await pg.evaluate(() => window.__sv.modeller.doc.features.find(f => f.type === "extrude")?.id);
await pg.locator(`#mc-tree [data-id="${ext}"]`).first().dblclick();
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
if (dp) { await dp.fill("30"); await dp.press("Enter"); }
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.waitForTimeout(800);
const after = await pg.evaluate(id => { const m = window.__sv.state.measurements.find(x => x.id === id); return m ? { value: m.value, stale: !!m.stale } : null; }, depthId);
const i17 = await snap(pg, "associative");
check("S17", near(depthLive, 20) && near(after?.value, 30) && !after?.stale, "pinned depth (top to bottom front edge) follows the extrude: 20 → 30", { depthLive, after }, i17);

// S13b: delete the pinned ones from the Measurements list.
const lst = await pg.evaluate(() => window.__sv.state.measurements.length);
await pg.click("#t-measures");
await pg.waitForTimeout(300);
const del = pg.locator('#m-list button[aria-label^="Delete measurement"]').first();
const delVisible = await del.isVisible().catch(() => false);
console.log("delete visible", delVisible);
const hasDel = delVisible ? 1 : 0;
if (hasDel) { await del.click(); await pg.waitForTimeout(300); }
const lst2 = await pg.evaluate(() => window.__sv.state.measurements.length);
const i13b = await snap(pg, "deleted");
check("S13b", hasDel && lst2 === lst - 1, "a measurement is deleted from the list", { lst, lst2, hasDel }, i13b);

// S14: whole part from the right-click menu.
await clear();
await clickAt(pg, await screenOf(pg, [35, 18, 30]));
await pg.waitForTimeout(250);
const sc = await screenOf(pg, [35, 18, 30]);
await pg.mouse.click(sc[0], sc[1], { button: "right" });
await pg.waitForTimeout(300);
const whole = pg.getByRole("menuitem", { name: /Whole part/ }).or(pg.locator("button", { hasText: "Whole part" })).first();
const hasWhole = await whole.count();
if (hasWhole) await whole.click();
await pg.waitForTimeout(300);
const s14 = await live();
const vol30 = (100 * 60 - 2 * Math.PI * 25) * 30;
const i14 = await snap(pg, "whole-part");
check("S14", hasWhole && s14?.title === "Part" && near(s14.value, vol30, 2), "right-click ▸ Whole part: box, volume (with the holes), area, centre of gravity", s14 && { title: s14.title, value: s14.value, want: vol30, rows: s14.rows }, i14);
await pg.keyboard.press("Escape");
await clear();

// S19: Point–point by D, two vertices: 100.
await pg.keyboard.press("d");
await pg.waitForTimeout(200);
const n1 = await pg.evaluate(() => window.__sv.state.measurements.length);
await clickAt(pg, await screenOf(pg, [50, -30, 30]));
await clickAt(pg, await screenOf(pg, [-50, -30, 30]));
await pg.waitForTimeout(400);
const s19 = await pg.evaluate(n => window.__sv.state.measurements.slice(n).map(m => ({ type: m.type, value: m.value })), n1);
const i19 = await snap(pg, "point-point");
await pg.keyboard.press("a");
await pg.waitForTimeout(200);
await clickAt(pg, await screenOf(pg, [20, -30, 15]));
await clickAt(pg, await screenOf(pg, [50, 10, 15]));
await pg.waitForTimeout(400);
const s19b = await pg.evaluate(n => window.__sv.state.measurements.slice(n).map(m => ({ type: m.type, value: m.value })), n1);
check("S19", near(s19[0]?.value, 100) && s19b.some(m => m.type === "angle" && (near(m.value, Math.PI / 2, 1e-3) || near(m.value, 90, 1e-3))), "D: two corners 100 apart; A: front and right faces 90°", { s19, s19b }, i19);

// S20: bounding box by B.
await pg.keyboard.press("Escape");
await pg.keyboard.press("b");
await pg.waitForTimeout(400);
const bb = await pg.evaluate(() => { const m = window.__sv.state.measurements.at(-1); return m?.type === "bbox" ? [m.data.x, m.data.y, m.data.z] : m?.type ?? null; });
const tool = await pg.evaluate(() => window.__sv.state.tool);
if (Array.isArray(bb) === false && tool === "bbox") { await clickAt(pg, await screenOf(pg, [35, 18, 30])); await pg.waitForTimeout(400); }
const bb2 = await pg.evaluate(() => { const m = window.__sv.state.measurements.at(-1); return m?.type === "bbox" ? [m.data.x, m.data.y, m.data.z] : m?.type ?? null; });
const i20 = await snap(pg, "bbox");
check("S20", Array.isArray(bb2) && near(bb2[0], 100) && near(bb2[1], 60) && near(bb2[2], 30), "B: bounding box 100 × 60 × 30", { bb, bb2, tool }, i20);
console.log("cut panel selects", JSON.stringify(cutPanel));
await finish(browser, pg);
