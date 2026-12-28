// A row clicked in a tree lights up in the view (Andrey 2026-12-28: "when I click the partname it doesnt highlight the
// part in assembly"). Every step is a click, a drag or a key on the packaged app; the picture itself is measured
// (window.__sv is only read). Fixtures: tests/fixtures/ai/treelight.mcadasm and .mcadprt = a row of every kind.
// TL-1 every component row, a sub-assembly, a part inside it, a pattern, its copies: just those parts turn blue;
// TL-2 a mate = its faces, a cut = the faces it made, an exploded view = what it moves; TL-3 Esc and a click on empty
// space let go, in the tree and in the view; TL-4 a right-click on a row lights it too; TL-5 Ctrl+click: two, then one;
// TL-6 a click on the part in the view marks its row, not the whole part; TL-7 the light stays on a dragged part;
// TL-8 a hidden part has no light, shown again it has; TL-9 a covered part shows through what covers it;
// TL-10 every row of a part's tree; TL-11 every part and sub-assembly of an opened STEP file.
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles, clickAt, screenOf } from "./lib.mjs";

const { browser, pg } = await open("treelight");
pg.setDefaultTimeout(15000);
await openFiles(pg, [resolve("tests/fixtures/ai/treelight.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.lastBuilt?.parts?.length > 4 && !window.__sv.asm.building, null, { timeout: 90000 });
const settle = async (ms = 250) => { await pg.waitForTimeout(ms); await idle(pg); await pg.waitForFunction(() => !window.__sv.viewer.animating); };
await settle(1500);
const ids = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll("#asm-tree .ft-row")].map(r => [r.querySelector(".ft-name")?.textContent.trim() ?? r.textContent.trim(), r.dataset.id])));
/** The canvas at half size, kept in the page (sent over, a picture took a second each); gives its number. */
const picture = () => pg.evaluate(() => {
  const v = window.__sv.viewer, src = v.renderer.domElement, c = document.createElement("canvas"), all = (window.__pics ??= []);
  v.render();
  c.width = src.width / 2 | 0; c.height = src.height / 2 | 0;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.drawImage(src, 0, 0, c.width, c.height);
  return all.push({ w: c.width, d: g.getImageData(0, 0, c.width, c.height).data }) - 1;
});
/** The pixels of picture b that are not as in a: bluer by more than `blue`, or (without it) any different. */
const differ = (a, b, blue) => pg.evaluate(([a, b, blue]) => {
  const A = window.__pics[a], B = window.__pics[b], out = [];
  for (let i = 0; i < A.d.length; i += 4) {
    const r = B.d[i] - A.d[i], g = B.d[i + 1] - A.d[i + 1], u = B.d[i + 2] - A.d[i + 2];
    if (blue ? u - r > blue : Math.abs(r) + Math.abs(g) + Math.abs(u) > 24) out.push([(i / 4) % A.w, Math.floor(i / 4 / A.w)]);
  }
  return { w: A.w, px: out.length, some: out.filter((_, k) => k % Math.max(1, Math.floor(out.length / 400)) === 0) };
}, [a, b, blue]);
/** The parts under pixels that turned bluer by more than 45 (a covered stretch only by about 30), with how many pixels each. */
const lit = async (a, b) => {
  const { w, px, some } = await differ(a, b, 45);
  const at = await pg.evaluate(([pts, w]) => {
    const v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect(), n = {}, k = r.width / w;
    for (const [x, y] of pts) { const s = window.__sv.asm.shownAt(r.left + (x + 0.5) * k, r.top + (y + 0.5) * k); const id = s?.comp ?? s?.id ?? "none"; n[id] = (n[id] ?? 0) + 1; }
    return n;
  }, [some, w]);
  return { px, at };
};
/** How many pixels are not as they were. */
const changed = async a => (await differ(a, await picture(), 0)).px;
const row = id => pg.locator(`#asm-tree .ft-row[data-id="${id}"]`).first();
const clickRow = async (id, o) => { await row(id).click({ position: { x: 60, y: 10 }, ...o }); await settle(); };
const rowSel = () => pg.$$eval("#asm-tree .ft-row.sel", e => e.map(x => x.dataset.id));
const only = (r, ...want) => { const all = Object.entries(r.at), n = all.reduce((a, [, k]) => a + k, 0), good = all.filter(([id]) => want.some(w => id === w || id.startsWith(`${w}/`) || id.startsWith(`${w}~`))).reduce((a, [, k]) => a + k, 0); return r.px > 150 && good / n > 0.9; };
const id = re => Object.entries(ids).find(([n]) => re.test(n))[1];
const plate = id(/Plate<1>$/), post = id(/^\S+ Post<1>$/), frame = id(/Frame<1>$/), base = id(/^Base/), bar = id(/^Bar/), pat = id(/^LinearPattern/), two = id(/^Post<2>/);
const off = await picture();
const light = async () => lit(off, await picture());
const away = () => pg.mouse.move(1000, 700);
// one Esc closes the toolbar beside the row, the next lets the row go
const clear = async () => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(80); await pg.keyboard.press("Escape"); await settle(); };

let ok = true, d = {};
for (const w of [plate, post, frame, base, bar, pat, two]) { await clickRow(w); await away(); const r = d[w] = await light(); ok = ok && only(r, w) && (await rowSel()).join() === w; await clear(); }
await clickRow(post); await away();
check("TL-1", ok, "each component, sub-assembly, inner part, pattern and copy lights up alone when its name is clicked", d, await snap(pg, "component"));

await clear();
await clickRow("mt_1"); await away(); const m = await light(), mimg = await snap(pg, "mate"); await clear();
await clickRow("af_1"); await away(); const h = await light(); await clear();
await clickRow("xv_1"); await away(); const x = await light(); await clear();
check("TL-2", m.px > 3000 && m.at[post] > 0 && h.px > 200 && only(h, plate) && only(x, frame), "a mate lights its faces, a cut the hole it made, an exploded view the part it moves", { m, h, x }, mimg);

await clickRow(plate); await clear(); const e1 = await light(), s1 = await rowSel();
await clickRow(plate); await clickAt(pg, [1000, 700]); await settle(); const e2 = await light(), s2 = await rowSel();
check("TL-3", e1.px < 20 && e2.px < 20 && !s1.length && !s2.length, "Esc and a click on empty space let go in the tree and the view", { e1, e2, s1, s2 });

await row(frame).click({ button: "right", position: { x: 60, y: 10 } }); await settle(); const rc = await light(), rs = await rowSel();
await pg.keyboard.press("Escape"); await settle(); await clear();
check("TL-4", only(rc, frame) && rs.join() === frame, "a right-click on a row lights what its menu acts on", { rc, rs });

await clickRow(plate); await clickRow(frame, { modifiers: ["Control"] }); await away(); const c2 = await light();
await clickRow(plate, { modifiers: ["Control"] }); await away(); const c1 = await light(), cs = await rowSel(); await clear();
check("TL-5", only(c2, plate, frame) && c2.at[plate] > 0 && only(c1, frame) && cs.join() === frame, "Ctrl+click: both lit, then the one left", { c2, c1, cs });

const top = await screenOf(pg, [-80, 0, 60]);
await clickAt(pg, top); await settle(); await away(); const vw = await light(), vs = await rowSel(), vimg = await snap(pg, "view-click");
check("TL-6", vs.join() === post && vw.px < 700, "a click on the part in the view marks its row and the face, not the whole part", { vw, vs }, vimg);
await clear();

await clickRow(post);
const a0 = await pg.evaluate(p => window.__sv.asm.doc.components.find(c => c.id === p).tf.slice(), post);
const go = await screenOf(pg, [-80, 0, 60]);
await pg.mouse.move(...go); await pg.mouse.down(); await pg.mouse.move(go[0] + 30, go[1] - 5, { steps: 4 }); await pg.mouse.move(go[0] + 60, go[1] - 10, { steps: 4 }); await pg.mouse.up(); await settle(600);
const a1 = await pg.evaluate(p => window.__sv.asm.doc.components.find(c => c.id === p).tf.slice(), post);
await clickRow(post);
const moved = Math.hypot(a1[3] - a0[3], a1[7] - a0[7], a1[11] - a0[11]);
await row(post).click({ position: { x: 60, y: 10 } }); await away(); const dr = await light(); // the part is lit where it went
check("TL-7", moved > 5 && dr.at[post] > 100, "the light is on the part where the drag left it", { moved, dr }, await snap(pg, "dragged"));
await clear();
await pg.keyboard.press("Control+z"); await settle(900);

await clickRow(frame);
await row(frame).hover(); await row(frame).locator("[data-a=hide]").click(); await settle(900); await clickRow(frame); await away(); const hp = await picture(); await clear(); const hd = await changed(hp);
await row(frame).hover(); await row(frame).locator("[data-a=hide]").click(); await settle(900); await clickRow(frame); await away(); const sh = await light(); await clear();
check("TL-8", hd < 20 && only(sh, frame), "hidden: no light; shown again: lit", { hd, sh });

// from below, the plate covers the posts
await clickAt(pg, [1000, 700]); await pg.keyboard.press("Space"); await pg.waitForSelector(".nav-pick"); await pg.click('.nav-pick [data-nv="bottom"]'); await settle(900);
const under0 = await picture(); await clickRow(post); await away(); const un = (await differ(under0, await picture(), 15)).px;
check("TL-9", un > 150, "a part covered by another shows through it faintly", { px: un }, await snap(pg, "covered"));

// ---------- a part ----------
await openFiles(pg, [resolve("tests/fixtures/ai/treelight.mcadprt")]);
await pg.waitForFunction(() => window.__sv.model?.last?.()?.statuses?.length > 10, null, { timeout: 90000 }); await settle(2500); await away();
const rows = await pg.$$eval("#mc-tree .ft-row", e => e.map(r => [r.dataset.id, r.querySelector(".ft-name")?.textContent.trim()]));
const dark = [], stuck = [], prt0 = await picture();
for (const [rid, name] of rows) {
  if (/^folder:|^equations$|^part$|^material$|^configs$/.test(rid)) continue;
  await pg.locator(`#mc-tree .ft-row[data-id="${rid}"] .ft-name`).first().click(); await away(); await pg.waitForTimeout(150);
  if ((await changed(prt0)) < 25) dark.push(name);
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(100);
  if ((await changed(prt0)) > 20) stuck.push(name);
}
check("TL-10", rows.length > 20 && !dark.length && !stuck.length, "every row of a part lights what it made or stands for, and Esc lets go", { rows: rows.length, dark, stuck }, await snap(pg, "part"));

// ---------- an opened STEP file ----------
await openFiles(pg, [resolve("node_modules/occt-import-js/test/testfiles/cax-if/as1-oc-214.stp")]);
await pg.waitForFunction(() => window.__sv.viewer.parts.length === 18, null, { timeout: 90000 }); await settle(2500); await away();
const n = await pg.locator("#tree .row-n").count(), step0 = await picture(), none = [];
for (let i = 1; i < n; i++) { const r = pg.locator("#tree .row-n").nth(i); await r.locator(".nm").click(); await away(); await pg.waitForTimeout(120); if ((await changed(step0)) < 100) none.push(i); }
check("TL-11", n > 20 && !none.length, "every part and sub-assembly of a STEP file lights up when its name is clicked", { n, none }, await snap(pg, "step"));
await finish(browser, pg);
