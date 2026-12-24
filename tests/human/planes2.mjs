// Planes of a part by hand (/mnt/project-files/tests/planes-tests.md, rows P1 to P6) and the drags the assembly shares:
// up to three references, the arrow, resizing by a corner and Ctrl+drag for an offset copy.
import { open, snap, idle, check, clickAt, screenOf, cmd, makeBlock, openFiles, finish } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("planes2");
await makeBlock(pg, 100, 60, 20); await idle(pg);
const S = () => pg.evaluate(() => { const c = window.__sv.modeller, m = c.mode, l = window.__sv.model.last(), r = x => Math.round(x * 1e4) / 1e4, d = m.kind === "feature" ? m.draft : null, a = c.arrow; return {
  draft: d && { mode: d.mode, base: d.base, refs: d.refs, offset: d.offset?.v, angle: d.angle?.v, flip: !!d.flip, about: d.about, axis: !!d.axis }, focus: m.focus, sel: c.selected,
  o: d && l.frames[d.id]?.o.map(r), n: d && l.frames[d.id]?.n.map(r), arrow: a && { at: a.obj.position.toArray(), dir: a.dir.toArray() },
  planes: c.store.doc.features.filter(f => f.type === "plane").map(f => ({ id: f.id, name: f.name, mode: f.mode, size: f.size, o: l.frames[f.id]?.o.map(r), n: l.frames[f.id]?.n.map(r) })), sized: c.sized && { half: c.sized.half, c: c.sized.centre.toArray(), x: c.sized.frame.x, y: c.sized.frame.y }, undo: c.store.undoLabel }; });
const near = (a, b, tol = 1e-3) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= tol);
const wait = async () => { await pg.waitForTimeout(250); await idle(pg); };
const state = () => pg.locator('#mc-pm [data-v="plstate"]').innerText().catch(() => "");
const box = await pg.evaluate(() => { const d = window.__sv.viewer.parts[0].data; return [d.bboxMin, d.bboxMax].map(a => [...a]); });
const [lo, hi] = box, mid = lo.map((v, i) => (v + hi[i]) / 2);
const ok = async () => { await pg.click("#mc-pm .pm-ok"); await wait(); };
const row = name => pg.locator("#mc-tree .ft-row").filter({ hasText: name }).first();
const tree = async name => { const r = row(name); if (!(await r.isVisible())) await pg.click(".mc-treefly-h"); await r.click(); await wait(); };
let s, img;

// ---- P1 a face: 10 mm off it (U1); a second face opposite makes it midway (U7)
await cmd(pg, "Plane"); await wait();
await clickAt(pg, await screenOf(pg, [mid[0] + 20, mid[1] + 10, hi[2]])); await wait(); s = await S(); img = await snap(pg, "offset");
check("P1-offset", s.draft.mode === "offset" && near(s.o, [0, 0, hi[2] + 10]) && s.arrow && s.focus === "pr1", "a face gives a plane 10 mm off it and the next box waits", { ...s, state: await state() }, img);
await clickAt(pg, await screenOf(pg, [mid[0] + 15, lo[1], mid[2]])); await wait(); s = await S(); img = await snap(pg, "midway");
check("P1-mid", s.draft.mode === "refs" && s.draft.refs.every(r => r.how === "mid") && Math.abs(Math.abs(s.n[1]) - Math.SQRT1_2) < 1e-3, "two faces give the plane midway between them", { refs: s.draft.refs, n: s.n }, img);
await pg.locator('#mc-pm [data-pref="1"] ~ .pm-boxx').click(); await wait();
// ---- the edge between them: at an angle about it (U3), stored the old way
await clickAt(pg, await screenOf(pg, [mid[0] + 25, lo[1], hi[2]])); await wait(); s = await S(); img = await snap(pg, "angle");
check("P1-angle", s.draft.mode === "angle" && s.draft.axis && Math.abs(Math.abs(s.n[2]) - Math.SQRT1_2) < 1e-3 && Math.abs(s.o[1] * s.n[1] + s.o[2] * s.n[2] - (lo[1] * s.n[1] + hi[2] * s.n[2])) < 1e-2, "a face and its edge give a plane at 45° through the edge", s, img);
await pg.fill('#mc-pm input[data-num="angle"]', "30"); await pg.keyboard.press("Tab"); await wait(); s = await S();
check("P1-angle30", Math.abs(Math.abs(s.n[2]) - Math.cos(Math.PI / 6)) < 1e-3, "30 typed turns it to 30°", s.n);
await ok(); s = await S();
check("P1-ok", s.planes.length === 1 && s.planes[0].mode === "angle", "✓ keeps it", s.planes);

// ---- three corners (U4)
await cmd(pg, "Plane"); await wait();
for (const p of [[hi[0], lo[1], hi[2]], [lo[0], lo[1], hi[2]], [hi[0], hi[1], lo[2]]]) { await clickAt(pg, await screenOf(pg, p)); await wait(); }
s = await S(); img = await snap(pg, "three-points");
const on = p => Math.abs((p[0] - s.o[0]) * s.n[0] + (p[1] - s.o[1]) * s.n[1] + (p[2] - s.o[2]) * s.n[2]) < 1e-2;
check("P1-points", s.draft.refs?.length === 3 && s.draft.refs.every(r => r.point) && [[hi[0], lo[1], hi[2]], [lo[0], lo[1], hi[2]], [hi[0], hi[1], lo[2]]].every(on), "three corners carry the plane", { refs: s.draft.refs, o: s.o, n: s.n }, img);
await pg.keyboard.press("Escape"); await wait();

// ---- the tree: a parallel plane through a corner (U2); one reference that is not enough says so (U12)
await cmd(pg, "Plane"); await wait();
await tree("Right (YZ)");
await pg.click('#mc-pm [data-how="parallel"]'); await wait(); const free = await state();
await clickAt(pg, await screenOf(pg, [hi[0], lo[1], hi[2]])); await wait(); s = await S();
check("P1-parallel", /add another/.test(free) && near(s.o, [hi[0], 0, 0]), "Right, Parallel asks for one more; a corner places it", { free, o: s.o }, await snap(pg, "parallel"));
const bad = await axeOf(pg, "#left");
check("P-axe", !bad.length, "nothing serious for accessibility in the panel", bad);
await ok();

// ---- P2 three planes at equal steps, and the arrow (the two planes made so far go: they stand in front of the face)
await pg.keyboard.press("Control+z"); await wait(); await pg.keyboard.press("Control+z"); await wait();
await cmd(pg, "Plane"); await wait();
await clickAt(pg, await screenOf(pg, [mid[0] + 20, mid[1] + 10, hi[2]])); await wait();
s = await S(); const a0 = await screenOf(pg, s.arrow.at), a1 = await screenOf(pg, s.arrow.at.map((v, i) => v + s.arrow.dir[i] * 10));
const d = [a1[0] - a0[0], a1[1] - a0[1]], L = Math.hypot(...d), g = [a0[0] + d[0] / L * 20, a0[1] + d[1] / L * 20];
await pg.mouse.move(...g); await pg.waitForTimeout(100); await pg.mouse.down(); for (let k = 1; k <= 8; k++) await pg.mouse.move(g[0] + d[0] * k / 8, g[1] + d[1] * k / 8); await pg.mouse.up(); await wait();
s = await S(); img = await snap(pg, "arrow");
check("P2", Math.abs(s.draft.offset - 20) < 2 && Math.abs(s.o[2] - hi[2] - s.draft.offset) < 1e-3, "the arrow drags the distance", { offset: s.draft.offset, o: s.o }, img);
await pg.fill('#mc-pm input[data-num="offset"]', "5"); await pg.keyboard.press("Tab"); await wait();
await pg.fill("#mc-pm [data-pcount]", "3"); await pg.keyboard.press("Tab"); await wait(); img = await snap(pg, "count");
await ok(); s = await S(); const three = s.planes.map(p => p.o[2] - hi[2]);
await pg.keyboard.press("Control+z"); await wait(); const less = (await S()).planes.length; await pg.keyboard.press("Control+y"); await wait();
check("P2-count", near(three, [5, 10, 15]) && less === 0, "Number of planes 3 makes them at 5, 10 and 15 mm, one undo step", { three, less }, img);

// ---- P3 resize by a corner; P4 its name
await tree("Plane3"); await wait(); s = await S(); img = await snap(pg, "selected");
const corner = q => q.c.map((v, i) => v + q.x[i] * q.half + q.y[i] * q.half), h0 = s.sized.half;
const c0 = await screenOf(pg, corner(s.sized)), c1 = await screenOf(pg, corner({ ...s.sized, half: h0 * 0.6 }));
await pg.mouse.move(...c0); await pg.mouse.down(); await pg.mouse.move((c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2); await pg.mouse.move(...c1); await pg.mouse.up(); await wait();
s = await S(); img = await snap(pg, "resized");
const sz = s.planes.find(p => p.name === "Plane3").size;
await row("Plane3").click({ button: "right" }); await pg.locator("#mc-menu button").filter({ hasText: "Size to the model" }).click(); await wait(); s = await S();
check("P3", Math.abs(sz / h0 - 0.6) < 0.02 && s.planes.find(p => p.name === "Plane3").size === undefined, "a corner drags the plane to 60 %; Size to the model puts it back", { h0, sz }, img);

// ---- P5 Ctrl+drag on a plane
await pg.keyboard.press("Escape"); await wait();
await tree("Plane3"); await wait(); s = await S(); const n0 = s.planes.length;
const p0 = await screenOf(pg, s.sized.c.map((v, i) => v + s.sized.x[i] * s.sized.half * 0.8 + s.sized.y[i] * s.sized.half * 0.8));
const up = await screenOf(pg, s.sized.c), up1 = await screenOf(pg, [s.sized.c[0], s.sized.c[1], s.sized.c[2] + 20]);
await pg.keyboard.down("Control"); await pg.mouse.move(...p0); await pg.mouse.down(); for (let k = 1; k <= 8; k++) { await pg.mouse.move(p0[0] + (up1[0] - up[0]) * k / 8, p0[1] + (up1[1] - up[1]) * k / 8); await pg.waitForTimeout(30); } await pg.mouse.up(); await pg.keyboard.up("Control"); await wait();
s = await S(); img = await snap(pg, "pulled"); const off = s.draft?.offset;
await ok(); s = await S();
check("P5", s.planes.length === n0 + 1 && off > 14 && off < 26 && Math.abs(s.planes.at(-1).o[2] - (hi[2] + 15 + off)) < 1e-3, "Ctrl+drag pulls a new plane off one", { off, last: s.planes.at(-1) }, img);

// ---- P4 names on hover
await pg.keyboard.press("Escape"); await row("Plane2").hover(); await pg.waitForTimeout(300);
const names = await pg.evaluate(() => { const o = []; window.__sv.viewer.scene.traverse(x => { if (x.userData.planeName) o.push(x.userData.planeName); }); return o; });
check("P4", names.includes("Plane2"), "a plane's row shows it with its name", names, await snap(pg, "hover"));
await finish(browser, pg);
