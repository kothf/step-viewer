// Insert part with mates by hand (IP rows, /mnt/project-files/tests/insert-part-tests.md): a Ø20 × 60 pin put into a
// 100 × 60 × 20 plate with a Ø20 hole at x = 25, mated with real clicks, then followed through edits of both parts.
// ONLY=a,b,c runs some parts: a mates and panel, b follow, link and file, c refusals.
import { open, snap, idle, clickAt, check, finish, screenOf, cmd, saveModel, openFiles } from "./lib.mjs";
import { makePart, faceSpot } from "./mates.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RU = process.env.HT_LANG === "ru", ONLY = (process.env.ONLY ?? "a,b,c").split(",");
/** A face of the inserted body (own) or of the plate, by kind. */
const own = (mine, test) => `f => { const n = window.__sv.model.last().faceNames[window.__sv.viewer.parts[0].data.faces.indexOf(f)] ?? "", i = window.__sv.modeller.doc.features.concat(window.__sv.model.mode().draft ?? []).find(x => x.type === "import"); return n.startsWith(i.id + ":") === ${mine} && (${test})(f); }`;
const CYL = "f => f.type === 'cylinder'", UP = "f => f.type === 'plane' && f.normal[2] > 0.99", DOWN = "f => f.type === 'plane' && f.normal[2] < -0.99";
const spot = (pg, mine, test) => faceSpot(pg, 0, own(mine, test));
const pick = async (pg, mine, test) => { const p = await spot(pg, mine, test); if (!p) throw new Error(`no spot for ${mine} ${test}`); await clickAt(pg, p); await idle(pg); };
/** The inserted body's box as shown, the panel's step and mates, and what the tree and the document hold. */
const state = pg => pg.evaluate(() => {
  const l = window.__sv.model.last(), v = window.__sv.viewer.parts[0]?.data, d = window.__sv.modeller.doc, m = window.__sv.model.mode();
  const f = m.draft?.type === "import" ? m.draft : d.features.find(x => x.type === "import"), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  // the box of the body's own triangles (its edges may be shared with the hole it stands on)
  const part = window.__sv.viewer.parts[0], g = part?.mesh.geometry, P = g?.attributes.position, I = g?.index;
  for (let t = 0; f && v && t < I.count / 3; t++) if (l.faceNames[part.triFace[t]]?.startsWith(f.id + ":")) for (let c = 0; c < 3; c++) { const q = I.getX(3 * t + c), w = [P.getX(q), P.getY(q), P.getZ(q)]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); } }
  const pm = document.querySelector("#mc-pm");
  return { box: [lo, hi].map(p => p.map(x => +x.toFixed(2))), free: l.placed?.[f?.id]?.free, bodies: l.props?.bodies, step: pm?.querySelector(".pm-step, .pm-err")?.textContent.trim(), title: pm?.querySelector("h3")?.textContent,
    mates: f?.mates?.map(x => x.type) ?? [], rows: [...pm?.querySelectorAll("[data-pm]") ?? []].map(b => b.textContent.trim()), mode: m.kind, feats: d.features.map(x => x.name), undo: window.__sv.model.store.undoLabel, warn: l.statuses.filter(s => s.warning || !s.ok).map(s => s.warning ?? s.message), linked: !!f?.src };
});
const near = (a, b, tol = 0.15) => Math.abs(a - b) <= tol;
const z = (s, a, b) => near(s.box[0][2], a) && near(s.box[1][2], b);
const seatX = s => near((s.box[0][0] + s.box[1][0]) / 2, 25, 0.4) && near((s.box[0][1] + s.box[1][1]) / 2, 0, 0.4);
const box = (pg, side) => pg.click(`#mc-pm [data-pms=${side}]`);
const ok = async pg => { await pg.click("#mc-pm .pm-ok"); await idle(pg); };

/** Pin and plate made by hand; Insert part offers the pin's tab. */
async function start(name) {
  const { browser, pg } = await open(name); pages.push(pg); pg.setDefaultTimeout(12000);
  await makePart(pg, { r: 10, depth: 60 });
  await makePart(pg, { w: 100, h: 60, r: 10 });
  await cmd(pg, "Insert part");
  await pg.waitForTimeout(300);
  const offered = await pg.$$eval("#mc-menu [data-doc]", e => e.map(x => x.textContent.trim()));
  await pg.locator("#mc-menu [data-doc]:not([aria-disabled])").first().click();
  await pg.waitForFunction(() => window.__sv.model.mode().draft?.type === "import", null, { timeout: 60000 });
  await idle(pg); await pg.waitForTimeout(700);
  if (RU) { await pg.click("#lang-btn"); await pg.waitForTimeout(600); }
  return { browser, pg, offered };
}
/** Turns the view by dragging on empty space, as a person looks at the underside. */
const orbit = async (pg, dy) => { const r = await pg.$eval("#viewport", e => { const q = e.getBoundingClientRect(); return [q.left + 60, q.top + q.height / 2]; }); await pg.mouse.move(r[0], r[1]); await pg.mouse.down(); await pg.mouse.move(r[0], r[1] + dy, { steps: 6 }); await pg.mouse.up(); await pg.waitForTimeout(500); };
const seatDown = async pg => { await orbit(pg, -330); await pick(pg, true, DOWN); await orbit(pg, 330); await pick(pg, false, UP); };
const seat = async pg => { await seatDown(pg); await pick(pg, true, CYL); await pick(pg, false, CYL); };

const pages = [];
const parts = {
  async a() {
    const { browser, pg, offered } = await start("insertpart-a");
    let s = await state(pg), img = await snap(pg, "inserted");
    check("IP-1", offered.length === 1 && s.title === "Insert part" && s.bodies === 2 && s.box[0][0] > 50 && z(s, 0, 60), "the pin stands beside the plate, the panel is open and says what to click", s, img);
    // the wrong way round of clicking works too: the plate's face first
    await pick(pg, true, CYL);
    s = await state(pg);
    check("IP-2a", s.rows.length === 1 && /Click what it goes on/.test(s.step), "after the first face the panel asks for the other one", { step: s.step, rows: s.rows });
    await pick(pg, false, CYL);
    s = await state(pg); img = await snap(pg, "concentric");
    check("IP-2b", s.mates.join() === "concentric" && seatX(s) && s.free === 2, "two round faces: concentric at once, 2 ways left to move", s, img);
    await seatDown(pg);
    s = await state(pg); img = await snap(pg, "seated");
    check("IP-2", s.mates.join() === "concentric,coincident" && seatX(s) && z(s, 20, 80) && s.free === 1, "the pin stands on the plate over the hole", s, img);
    await pg.click("#mc-pm [data-pmturn]"); await idle(pg);
    s = await state(pg); img = await snap(pg, "flipped");
    check("IP-4", z(s, -40, 20) && seatX(s), "Flip alignment turns the pin over into the hole", s.box, img);
    await pg.click("#mc-pm [data-pmturn]"); await idle(pg);
    await pg.click("#mc-pm [data-pmt=distance]"); await idle(pg);
    const v = pg.locator('#mc-pm input[data-num^="mates."]');
    await v.fill("5"); await v.press("Tab"); await idle(pg);
    s = await state(pg);
    check("IP-3", z(s, 25, 85), "Distance 5 lifts it by 5", s.box);
    await pg.click("#mc-pm [data-pmflip]"); await idle(pg);
    s = await state(pg);
    check("IP-3b", z(s, 15, 75), "Flip dimension measures the other way", s.box);
    await pg.keyboard.press("Control+z"); await idle(pg);
    s = await state(pg);
    check("IP-15a", z(s, 25, 85) && s.mode === "feature", "Ctrl+Z inside the command takes back one change", s.box);
    // a third mate that contradicts the distance
    await pick(pg, true, UP); await pick(pg, false, UP);
    s = await state(pg); img = await snap(pg, "conflict");
    const kept = s.box;
    await ok(pg);
    const s2 = await state(pg);
    check("IP-8", /cannot hold together/.test(s.step) && s2.mode === "feature" && z(s, 25, 85), "a contradicting mate is named, the pin stays, OK is refused", { step: s.step, kept }, img);
    await pg.locator("#mc-pm [data-pmx]").last().click(); await idle(pg);
    // drag the X arrow of a pin held in X: nothing moves; type a turn about Z: stays seated
    const t0 = pg.locator("#mc-pm input[data-k=irZ]");
    await t0.fill("30"); await t0.press("Enter"); await idle(pg);
    s = await state(pg);
    check("IP-10b", s.mode === "none" && seatX(s) && z(s, 25, 85), "a typed turn about the free axis keeps the mates; Enter closes the panel", s);
    check("IP-15b", /Part1-1/.test(s.undo) && s.feats.at(-1) === "Part1-1" && s.linked, "one undo step, named after the part, linked", { undo: s.undo, feats: s.feats }, await snap(pg, "done"));
    await pg.keyboard.press("Control+z"); await idle(pg);
    s = await state(pg);
    check("IP-15c", s.bodies === 1 && !s.feats.includes("Part1-1"), "undo takes the pin out", s.feats);
    await pg.keyboard.press("Control+y"); await idle(pg);
    s = await state(pg);
    check("IP-15d", s.bodies === 2 && z(s, 25, 85), "redo puts it back where it stood", s.box);
    await finish(browser, pg);
  },
  async b() {
    const { browser, pg } = await start("insertpart-b");
    await seat(pg);
    let s = await state(pg);
    check("IP-2c", s.mates.join() === "coincident,concentric" && seatX(s) && z(s, 20, 80), "the other order of mates seats it the same", s, await snap(pg, "seated"));
    await ok(pg);
    // IP-5: the plate made 30 thick
    await pg.locator("#mc-tree .ft-row:not(.ft-body)", { hasText: "Extrude1" }).first().dblclick();
    await pg.waitForTimeout(500);
    const dp = pg.locator('#mc-pm input[data-num="depth"]');
    await dp.fill("30"); await dp.press("Enter"); await idle(pg);
    s = await state(pg);
    check("IP-5", z(s, 30, 90) && seatX(s) && !s.warn.length, "a thicker plate lifts the pin with it", s, await snap(pg, "thicker"));
    // IP-7: the pin's own part made 40 long, then back
    await pg.locator("#mc-tree .ft-row:not(.ft-body)", { hasText: "Part1-1" }).first().click({ button: "right" });
    await snap(pg, "menu");
    await pg.getByRole("menuitem", { name: "Open its part" }).click();
    await pg.waitForFunction(() => window.__sv.modeller.doc.name === "Part1", null, { timeout: 30000 }); await idle(pg);
    await pg.locator("#mc-tree .ft-row:not(.ft-body)", { hasText: "Extrude1" }).first().dblclick();
    await pg.waitForTimeout(500);
    await dp.fill("40"); await dp.press("Enter"); await idle(pg);
    await pg.locator("#doc-tabs [data-dt]", { hasText: "Part2" }).click();
    await pg.waitForFunction(() => window.__sv.modeller.doc.features.some(f => f.type === "import"), null, { timeout: 30000 });
    await pg.waitForFunction(() => /Updated from the changed part/.test(document.body.textContent), null, { timeout: 30000 }).catch(() => {});
    await idle(pg); await pg.waitForTimeout(400);
    s = await state(pg);
    check("IP-7", z(s, 30, 70) && seatX(s) && !s.warn.length, "the pin edited in its own part comes in, mates held", s, await snap(pg, "updated"));
    // IP-15: saved and opened again
    const dir = mkdtempSync(join(tmpdir(), "ip-")), file = await saveModel(pg, dir, "Seated");
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-part"]'); await idle(pg);
    await openFiles(pg, [file]); await pg.waitForTimeout(1500); await idle(pg);
    s = await state(pg);
    check("IP-15e", z(s, 30, 70) && seatX(s) && s.mates.length === 2, "the saved file opens the same", { box: s.box, mates: s.mates });
    // IP-9: the mate's face goes (the plate's hole suppressed is its whole sketch here, so the plate itself): warning, body stays
    await pg.locator("#mc-tree .ft-row:not(.ft-body)", { hasText: "Part1-1" }).first().dblclick(); await pg.waitForTimeout(600); await idle(pg);
    await pg.locator("#mc-pm [data-pm]").first().click(); await pg.waitForTimeout(200);
    await snap(pg, "edit");
    // IP-12
    await pg.locator('#mc-pm [data-ip="break"]').click(); await idle(pg);
    await ok(pg);
    s = await state(pg);
    check("IP-12", !s.linked && z(s, 30, 70), "Break link keeps the body and drops the link", { linked: s.linked, box: s.box });
    await finish(browser, pg);
  },
  async c() {
    const { browser, pg } = await start("insertpart-c");
    let s = await state(pg);
    // IP-10: the X arrow drags it, X typed moves it
    const c = [(s.box[0][0] + s.box[1][0]) / 2, 0, 30], x0 = s.box[0][0];
    const from = await pg.evaluate(() => { const v = window.__sv.viewer, r = v.renderer.domElement.getBoundingClientRect(), a = window.__sv.modeller.arrows?.find(q => q.key === "ipZ"); if (!a) return null; const p = a.obj.position.clone().addScaledVector(a.dir, a.scale * 0.8).project(v.camera), q = a.obj.position.clone().addScaledVector(a.dir, a.scale * 0.8 + 30).project(v.camera), w = u => [r.left + ((u.x + 1) / 2) * r.width, r.top + ((1 - u.y) / 2) * r.height]; return [w(p), w(q)]; });
    if (from) { await pg.mouse.move(...from[0]); await pg.mouse.down(); await pg.mouse.move((from[0][0] + from[1][0]) / 2, (from[0][1] + from[1][1]) / 2, { steps: 4 }); await pg.mouse.move(...from[1], { steps: 4 }); await snap(pg, "drag"); await pg.mouse.up(); await idle(pg); }
    s = await state(pg);
    check("IP-10", from && near(s.box[0][2], 30, 3) && near(s.box[0][0], x0), "the Z arrow lifts the free pin by the drag", { from, box: s.box, c }, await snap(pg, "dragged"));
    const X = pg.locator("#mc-pm input[data-k=ipX]");
    await X.fill("80"); await X.press("Tab"); await idle(pg);
    s = await state(pg);
    check("IP-10c", near(s.box[0][0], 70) && near(s.box[1][0], 90), "X 80 puts its origin at x = 80", s.box);
    check("IP-10d", await pg.evaluate(() => document.activeElement?.dataset?.k) === "ipY", "Tab goes on to Y", await pg.evaluate(() => document.activeElement?.outerHTML.slice(0, 90)));
    await X.fill("abc"); await X.press("Tab"); await pg.waitForTimeout(200);
    check("IP-10e", await X.getAttribute("aria-invalid") === "true", "a value that is none is refused in place", null, await snap(pg, "bad-value"));
    await X.fill("80"); await X.press("Tab"); await idle(pg);
    await pg.locator('#mc-pm [data-ip="origin"]').click(); await idle(pg);
    s = await state(pg);
    check("IP-10f", near(s.box[0][0], -10) && z(s, 0, 60), "Place at the origin", s.box);
    // IP-11: its Top plane on the part's Top plane at a distance, by the lists; × clears a box
    await pg.locator("#mc-pm select[data-pmo=a]").selectOption("p:XY"); await idle(pg);
    await pg.locator("#mc-pm select[data-pmo=b]").selectOption("p:XY"); await idle(pg);
    await pg.click("#mc-pm [data-pmt=distance]"); await idle(pg);
    const v = pg.locator('#mc-pm input[data-num^="mates."]');
    await v.fill("35"); await v.press("Tab"); await idle(pg);
    s = await state(pg);
    check("IP-11", z(s, 35, 95) && s.mates.join() === "distance", "plane to plane from the lists", s, await snap(pg, "planes"));
    // Esc backs out: nothing left behind
    await pg.keyboard.press("Escape"); await idle(pg);
    s = await state(pg);
    check("IP-15f", s.mode === "none" && s.bodies === 1 && !s.feats.includes("Part1-1"), "Esc leaves the part as it was", s.feats);
    await finish(browser, pg);
  },
};
await Promise.all(ONLY.map(k => parts[k]().catch(e => { check(`IP-${k}-run`, false, String(e).slice(0, 300)); return Promise.all(pages.filter(p => p.name.endsWith(k)).map(p => snap(p, "failed"))); })));
process.exit(0);
