// Faces picked first, then Mate, for every mate type (Andrey 2026-12-28), on tests/fixtures/ai/mates.mcadasm: a click and
// Ctrl+clicks on the parts, Mate, the type's button when it is not taken already, ✓. ONLY=slot,hinge runs some types.
// MF-<type> = the type's own selections are filled and ✓ adds that mate; path is MM-4 of mechmates.mjs (it needs a curve).
import { readFileSync } from "node:fs";
import { open, snap, idle, check, clickAt, finish } from "./lib.mjs";
import { faceSpot, CYL, TOP, SIDE_Y } from "./mates.mjs";

const { browser, pg } = await open("matefirst");
const FIX = readFileSync(new URL("../fixtures/ai/mates.mcadasm", import.meta.url));
const only = process.env.ONLY?.split(","), want = id => !only || only.includes(id);
const PLATE = 0, PIN = 1, STUD = 2;
const BACK_Y = "f => f.type === 'plane' && f.normal[1] > 0.99", LEFT = "f => f.type === 'plane' && f.normal[0] < -0.99", RIGHT = "f => f.type === 'plane' && f.normal[0] > 0.99";
const settle = async () => { await pg.waitForTimeout(250); await idle(pg); };
const S = () => pg.evaluate(() => { const a = window.__sv.asm, m = a.mating, n = r => r && `${a.anyComp(r.comp)?.name ?? r.comp}|${r.face}`; return { early: a.ctrlFaces.map(q => n(q.ref)), sel: a.selection().length, status: document.querySelector("#asm-status").textContent, draft: m && { type: m.type, a: n(m.a), b: n(m.b), c: n(m.c), d: n(m.d), problem: m.problem }, mates: (a.doc.mates ?? []).map(q => ({ type: q.type, a: n(q.a), b: n(q.b), c: n(q.c), d: n(q.d), ratio: q.ratio })), undo: a.undoStack.length }; });
const fresh = async () => {
  if (await pg.isVisible("#asm-pm")) await pg.click('#asm-pm [data-a="cancel"]').catch(() => {});
  for (let k = 0; k < 2; k++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(50); }
  for (let k = 0; k < 5 && (await S()).undo; k++) { await pg.click('#asm-quick [data-ac="undo"]'); await settle(); }
};
const view = async v => { await pg.keyboard.press("Space"); await pg.click(`.nav-pick [data-nv="${v}"]`); await pg.waitForTimeout(700); };
/** Picks in turn: [part, face test] or a view's name to turn to; the first a plain click, the rest with Ctrl. */
const picks = async list => {
  let n = 0;
  for (const p of list) {
    if (typeof p === "string") { await view(p); continue; }
    const at = await faceSpot(pg, p[0], p[1]);
    if (!at) throw new Error(`no spot on part ${p[0]} for ${p[1]}`);
    await clickAt(pg, at, n++ ? { modifiers: ["Control"] } : undefined); await pg.waitForTimeout(200);
  }
};
const start = async () => { await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(250); };

await pg.setInputFiles("#file-input", { name: "Mates test.mcadasm", mimeType: "application/zip", buffer: FIX });
await pg.waitForFunction(() => window.__sv.viewer.parts.length === 7, null, { timeout: 60000 }); await settle();

const faces = [[PIN, TOP], [PLATE, TOP]], round = [[PIN, CYL], [PLATE, CYL]];
const cart = await pg.evaluate(() => { const a = window.__sv.asm; return a.shownIds.findIndex(id => a.anyComp(id)?.name.startsWith("High")); });
/** type → picks, and `own` = Mate starts with it by itself. */
const ROWS = {
  coincident: { p: faces, own: true }, parallel: { p: faces }, perpendicular: { p: [[PIN, TOP], [PLATE, SIDE_Y]] }, tangent: { p: [[PIN, CYL], [PLATE, SIDE_Y]] },
  concentric: { p: round, own: true }, lock: { p: faces }, distance: { p: faces }, angle: { p: [[PIN, TOP], [PLATE, SIDE_Y]] }, limitdist: { p: faces }, limitangle: { p: faces },
  symmetric: { p: [[PIN, CYL], [STUD, CYL], [PLATE, SIDE_Y]], own: true }, slot: { p: [[PLATE, SIDE_Y], [PIN, CYL], "back", [PLATE, BACK_Y], "iso"], own: true },
  width: { p: ["left", [PLATE, LEFT], [cart, LEFT], "right", [PLATE, RIGHT], [cart, RIGHT], "iso"], own: true },
  hinge: { p: [[PIN, CYL], [PIN, TOP], [PLATE, CYL], [PLATE, TOP]], own: true },
  gear: { p: round }, screw: { p: round }, rack: { p: null }, coupler: { p: round }, ujoint: { p: round }, cam: { p: [[PIN, CYL], [PLATE, SIDE_Y]] }, pcentre: { p: faces },
};
for (const [type, r] of Object.entries(ROWS)) {
  if (!want(type)) continue;
  try {
    await fresh();
    if (r.p) await picks(r.p);
    else {
      // Rack: the pin's cylinder and a straight edge of the plate.
      await picks([[PIN, CYL]]);
      const e = await pg.evaluate(() => { const v = window.__sv.viewer, p = v.parts[0], q = p.data.edges.filter(e => e.type === "line").map(e => { const w = p.group.localToWorld(new v.camera.position.constructor((e.start[0] + e.end[0]) / 2, (e.start[1] + e.end[1]) / 2, (e.start[2] + e.end[2]) / 2)).project(v.camera), r = v.renderer.domElement.getBoundingClientRect(); return [r.left + (w.x + 1) / 2 * r.width, r.top + (1 - w.y) / 2 * r.height]; }); return q.find(([x, y]) => window.__sv.asm.host.edgeAt(x, y)?.idx === 0 && window.__sv.asm.host.partAt(x, y)?.idx === 0); });
      await clickAt(pg, e, { modifiers: ["Control"] }); await pg.waitForTimeout(200);
    }
    const s0 = await S(), before = ["slot", "hinge", "symmetric", "width"].includes(type) || type === "rack" ? await snap(pg, `first-${type}`) : undefined;
    await start();
    const own = (await S()).draft;
    if (own.type !== type) { await pg.click(`#asm-pm [data-mt="${type}"]:not([disabled])`, { timeout: 3000 }); await pg.waitForTimeout(250); }
    const s1 = await S(), img = await snap(pg, `mate-${type}`);
    await pg.click('#asm-pm [data-a="ok"]'); await settle();
    const m = (await S()).mates.at(-1), four = ["width", "hinge"].includes(type), three = four || ["symmetric", "slot"].includes(type), n = r.p ? r.p.filter(x => typeof x !== "string").length : 2;
    check(`MF-${type}`, s0.early.length === n && m?.type === type && !!m.a && !!m.b && !!m.c === three && !!m.d === four && (!r.own || own.type === type), `${type}: ${n} picks before Mate fill its selections and ✓ adds it`, { early: s0.early, status: s0.status, startsAs: own.type, draft: s1.draft, mate: m }, before ?? img);
  } catch (e) { check(`MF-${type}`, false, "the row runs to its end", String(e).slice(0, 300), await snap(pg, `${type}-error`)); }
}

if (want("change")) {
  // Four picks start as a Hinge; Coincident takes the two flat faces of them, Concentric the two round ones, Hinge all four again.
  await fresh(); await picks(ROWS.hinge.p); await start(); const got = [];
  for (const k of ["coincident", "concentric", "hinge"]) { await pg.click(`#asm-pm [data-mt="${k}"]`); await pg.waitForTimeout(250); const { draft } = await S(); got.push([draft.type, draft.a, draft.b, !!draft.c, !!draft.d]); }
  check("MF-change", got[0][1] !== got[1][1] && !got[0][3] && !got[1][3] && got[2][3] && got[2][4], "another type sorts the same picks its own way", got, await snap(pg, "change"));
}
if (want("out")) {
  // The same face again takes it out; Esc lets everything go, and Mate then starts empty.
  await fresh(); await picks([[PIN, TOP], [PLATE, TOP], [PLATE, TOP]]); const a = await S(); await picks([[PIN, TOP], [PLATE, TOP]]); const b = await S();
  await pg.keyboard.press("Escape"); const c = await S(); await start(); const d = await S();
  check("MF-out", a.early.length === 1 && a.sel === 1 && b.early.length === 2 && !c.early.length && c.sel === 0 && !/Picked/.test(c.status) && !d.draft.a, "a second Ctrl+click takes a face out, Esc clears them", { a: a.early, b: b.early, c, d: d.draft }, await snap(pg, "out"));
}
if (want("plane")) {
  // The assembly's own plane from the tree, as the symmetry plane.
  await fresh(); await picks([[PIN, CYL], [STUD, CYL]]); await pg.click('#asm-tree .ft-row[data-id="std:XZ"]', { modifiers: ["Control"] }); await pg.waitForTimeout(250); const a = await S(), img = await snap(pg, "plane-first");
  await start(); const b = await S(); await pg.click('#asm-pm [data-a="ok"]'); await settle(); const m = (await S()).mates.at(-1);
  check("MF-plane", a.early.length === 3 && b.draft.type === "symmetric" && m?.type === "symmetric", "a plane Ctrl+clicked in the tree is the third pick: Symmetric about it", { a: a.early, d: b.draft, m }, img);
}
if (want("copy")) {
  await fresh(); const i = await pg.evaluate(() => { const a = window.__sv.asm; return a.shownIds.map((id, k) => [k, id]).filter(x => x[1].includes("~")).at(-1)[0]; });
  await picks([[PIN, CYL], [i, CYL]]); await start(); const b = await S(); await pg.click('#asm-pm [data-a="ok"]'); await settle(); const m = (await S()).mates.at(-1);
  check("MF-copy", b.draft.type === "concentric" && m?.type === "concentric", "a pattern's copy can be the Ctrl+clicked one", { d: b.draft, m }, await snap(pg, "copy"));
}
await finish(browser, pg);
