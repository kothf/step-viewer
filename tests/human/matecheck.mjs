// The assembly mates check of 2026-12-28 by hand (list /mnt/project-files/tests/assembly-mates-tests.md, rows MC-1 to
// MC-15): every action is a real click, drag or key on the packaged app; window.__sv is only read. ONLY=MC-3,MC-8 runs
// some rows. Each row starts from tests/fixtures/ai/mates.mcadasm opened again: a fixed plate 100 x 60 x 20 with a bore of
// radius 16 at x = 25, a pin (radius 10, 40 long), a stud patterned three times and a rigid sub-assembly of two blocks.
import { readFileSync } from "node:fs";
import { axeOf } from "./appuxlib.mjs";
import { open, snap, idle, check, clickAt, screenOf, finish } from "./lib.mjs";
import { faceSpot, CYL, TOP, SIDE_Y } from "./mates.mjs";

const RU = process.env.HT_LANG === "ru";
const { browser, pg } = await open(RU ? "matecheck-ru" : "matecheck", RU ? "&lang=ru" : "");
const FIX = readFileSync(new URL("../fixtures/ai/mates.mcadasm", import.meta.url));
const only = process.env.ONLY?.split(",");
const want = id => !only || only.includes(id);
const settle = async () => { await pg.waitForTimeout(300); await pg.evaluate(() => window.__sv.asm.idle); await idle(pg); };
const PLATE = 0, PIN = 1, STUD = 2;
/** Shown part index by component name (copies and inner parts too). */
const part = (name, k = 0) => pg.evaluate(([name, k]) => { const a = window.__sv.asm; return a.shownIds.map((id, i) => [i, a.anyComp(id)?.name]).filter(x => x[1]?.startsWith(name))[k]?.[0] ?? -1; }, [name, k]);
const S = () => pg.evaluate(() => {
  const a = window.__sv.asm, m = a.mating;
  return { comps: Object.fromEntries(a.doc.components.map(c => [c.name, { o: [c.tf[3], c.tf[7], c.tf[11]], x: [c.tf[0], c.tf[4], c.tf[8]], z: [c.tf[2], c.tf[6], c.tf[10]] }])),
    mates: (a.doc.mates ?? []).map(q => ({ id: q.id, name: q.name, type: q.type, value: q.value, min: q.min, max: q.max, align: q.align, way: q.way, flip: q.flip, mode: q.pathMode, b: q.b.comp, sup: !!q.suppressed })),
    shown: a.shownTf, draft: m && { type: m.type, a: !!m.a, b: !!m.b, value: m.value, flip: m.flip, align: m.align, problem: m.problem },
    status: document.querySelector("#asm-pm [data-mstatus]")?.textContent ?? "", toasts: [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | "), undo: a.undoStack.length };
});
const near = (a, b, tol = 1e-3) => Math.abs(a - b) <= tol;
/** Every row starts from the fixture as opened: whatever the row before did is undone. */
const fresh = async () => {
  for (let k = 0; k < 3; k++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(60); }
  if (await pg.isVisible("#asm-pm")) await pg.click('#asm-pm [data-a="cancel"]').catch(() => {});
  for (let k = 0; k < 9 && await pg.evaluate(() => window.__sv.asm.undoStack.length); k++) { await pg.click('#asm-quick [data-ac="undo"]'); await settle(); }
};
const start = async () => { await pg.click('#asm-tools [data-ac="mate"]'); await pg.waitForTimeout(250); };
const spot = async (i, test) => { const p = await faceSpot(pg, i, test); if (!p) throw new Error(`no spot on part ${i} for ${test}`); return p; };
const pick = async (i, test) => { await clickAt(pg, await spot(i, test)); await pg.waitForTimeout(250); };
const type = async k => { await pg.click(`#asm-pm [data-mt="${k}"]`); await pg.waitForTimeout(400); };
const ok = async () => { await pg.click('#asm-pm [data-a="ok"]'); await settle(); };
const field = async (k, v, key = "Tab") => { await pg.fill(`#asm-pm [data-mk="${k}"]`, v); await pg.press(`#asm-pm [data-mk="${k}"]`, key); await pg.waitForTimeout(350); };
const fieldErr = k => pg.evaluate(k => { const i = document.querySelector(`#asm-pm [data-mk="${k}"]`), p = document.getElementById(`mate-bad-${k}`); return { text: i?.value, invalid: i?.getAttribute("aria-invalid"), says: p?.textContent ?? "", focus: document.activeElement === i }; }, k);
/** One mate from the panel, added. */
const mate = async (a, b, k) => { await start(); await pick(...a); await pick(...b); if (k) await type(k); await ok(); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await settle(); };
const row = name => pg.locator("#asm-tree .ft-row").filter({ has: pg.locator(".ft-name", { hasText: name }) }).first();
const menu = async (name, item) => { await row(name).click({ button: "right" }); await pg.waitForTimeout(250); await pg.locator("#asm-menu button", { hasText: item }).first().click(); await settle(); };
const cell = async (id, fn) => { if (!want(id)) return; await fresh(); try { await fn(); } catch (e) { check(id, false, "the row runs to its end", String(e).slice(0, 300), await snap(pg, `${id}-error`)); } };
const word = (en, ru) => (RU ? ru : en);

await pg.setInputFiles("#file-input", { name: "Mates test.mcadasm", mimeType: "application/zip", buffer: FIX });
await pg.waitForFunction(() => window.__sv.viewer.parts.length === 7, null, { timeout: 60000 }); await settle();

// ---- MC-1 Concentric: the pin turns over with Aligned / Anti-aligned, in the panel, the bar and the tree
await cell("MC-1", async () => {
  await start();
  const s0 = await S();
  await pick(PIN, CYL); await pick(PLATE, CYL);
  let s = await S(); const img = await snap(pg, "concentric");
  const first = s.draft.type, z0 = (await S()).comps.Pin.z[2];
  await pg.click('#asm-pm [data-al="anti"]'); await pg.waitForTimeout(400);
  const pin = await pg.evaluate(() => { const a = window.__sv.asm, i = 1; return a.host.viewer.parts[i].group.matrixWorld.elements.slice(8, 11); });
  const img2 = await snap(pg, "concentric-anti");
  await ok(); s = await S();
  const z1 = s.comps.Pin.z[2];
  check("MC-1", first === "concentric" && near(z0, 1) && near(z1, -1) && near(s.comps.Pin.o[0], 25) && near(s.comps.Pin.o[1], 0) && s.mates[0].way === "anti", "Concentric: Anti-aligned turns the pin over on the bore's axis (25, 0)", { status0: s0.status, z0, z1, o: s.comps.Pin.o, pin }, img2);
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await settle();
  await menu(s.mates[0].name, word("Flip mate alignment", "Сменить выравнивание сопряжения"));
  s = await S();
  check("MC-1-tree", near(s.comps.Pin.z[2], 1) && s.undo === 2, "Flip mate alignment in the tree turns it back, one undo step", { z: s.comps.Pin.z, undo: s.undo }, img);
});

// ---- MC-2 Parallel: the buttons work
await cell("MC-2", async () => {
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP); await type("parallel");
  const was = await pg.$eval('#asm-pm [data-al="aligned"]', b => b.getAttribute("aria-pressed"));
  await pg.click('#asm-pm [data-al="anti"]'); await pg.waitForTimeout(300); const img = await snap(pg, "parallel-anti");
  await ok(); const s = await S();
  check("MC-2", was === "true" && near(s.comps.Pin.z[2], -1), "Parallel: Aligned shows as it stands, Anti-aligned turns the pin over", { was, z: s.comps.Pin.z }, img);
});

// ---- MC-3 Tangent: both sides of a face, and inside the bore (radius 16, pin radius 10: 6 mm off the axis)
await cell("MC-3", async () => {
  await start(); await pick(PIN, CYL); await pick(PLATE, CYL); await type("tangent");
  await pg.click('#asm-pm [data-al="anti"]'); await pg.waitForTimeout(300); const img = await snap(pg, "tangent-inside");
  let s = await S(); const label = await pg.$$eval("#asm-pm [data-al]", b => b.map(x => `${x.textContent}:${x.getAttribute("aria-pressed")}`));
  await ok(); s = await S();
  const d = Math.hypot(s.comps.Pin.o[0] - 25, s.comps.Pin.o[1]);
  check("MC-3", near(d, 6), "Tangent from inside: the pin touches the bore 6 mm off its axis", { d, label }, img);
  await fresh(); await start(); await pick(PIN, CYL); await pick(PLATE, TOP); await type("tangent");
  const now = await S(); await pg.click('#asm-pm [data-al="aligned"]'); await pg.waitForTimeout(300); const a = await pg.evaluate(() => window.__sv.asm.host.viewer.parts[1].group.matrixWorld.elements[14]);
  await pg.click('#asm-pm [data-al="anti"]'); await pg.waitForTimeout(300); const img2 = await snap(pg, "tangent-behind");
  await ok(); s = await S();
  check("MC-3-side", near(s.comps.Pin.o[2], 10) && near(s.comps.Pin.z[2], 0), "Tangent to a flat face: Behind the face puts the pin's axis at 20 − 10 = 10", { a, o: s.comps.Pin.o, draft: now.draft }, img2);
});

// ---- MC-4 a wrong number: the reason stands under the field, ✓ does not add an old value
await cell("MC-4", async () => {
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP); await type("distance");
  await field("mv", "abc"); const e1 = await fieldErr("mv"), img = await snap(pg, "bad-value");
  await ok(); const n = (await S()).mates.length;
  await field("mv", "1in + 4.6"); const e2 = await fieldErr("mv");
  const next = await pg.evaluate(() => document.activeElement?.closest("#asm-pm") ? document.activeElement.dataset.a ?? document.activeElement.tagName : "lost");
  await ok(); let s = await S();
  check("MC-4", e1.invalid === "true" && e1.says.length > 5 && e1.text === "abc" && n === 0 && !e2.says && near(s.mates[0]?.value, 30) && next !== "lost", "letters stay in the field with the reason under it, ✓ adds nothing; 1in + 4.6 = 30 mm is taken and Tab goes on", { e1, n, e2, next, v: s.mates[0]?.value }, img);
  await pick(PIN, TOP); await pick(PLATE, TOP); await type("limitangle");
  await field("min", "40"); await field("max", "20"); const e3 = await fieldErr("max"), img3 = await snap(pg, "bad-limit");
  check("MC-4-limit", /40/.test(e3.says) && e3.text === "20", "a maximum under the minimum is refused with the minimum named", e3, img3);
});

// ---- MC-5 a conflict names the mate in the way
await cell("MC-5", async () => {
  await mate([PIN, TOP], [PLATE, TOP], "distance"); // as it stands: 25 mm over
  let s = await S(); const v = s.mates[0].value;
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP); await type("distance"); await field("mv", "5");
  s = await S(); const img = await snap(pg, "conflict");
  check("MC-5", s.status.includes(s.mates[0].name) && s.mates.length === 1, "a second distance is refused and the message names the first", { v, status: s.status }, img);
});

// ---- MC-6 two fixed parts
await cell("MC-6", async () => {
  await row("Pin").click(); await pg.click('#asm-tools [data-ac="fix"]'); await settle();
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP);
  const s = await S(), img = await snap(pg, "both-fixed");
  check("MC-6", word(/Neither part can move/, /Ни одна деталь/).test(s.status), "a mate between two fixed parts says so and what to do", { status: s.status }, img);
});

// ---- MC-7 a suppressed component's mates rest
await cell("MC-7", async () => {
  await mate([PIN, CYL], [PLATE, CYL]);
  await row("Pin").click({ button: "right" }); await pg.waitForTimeout(250);
  await pg.locator("#asm-menu button", { hasText: word(/^Suppress/, /^Погасить/) }).first().click(); await settle();
  const r = await pg.evaluate(() => { const m = document.querySelector("#asm-tree .ft-mate"); return { cls: m.className, err: !!m.querySelector(".ft-err"), rests: m.querySelector(".ft-rests")?.getAttribute("title"), plate: [...document.querySelectorAll("#asm-tree .ft-comp .ft-name")][0].textContent }; });
  const img = await snap(pg, "suppressed");
  check("MC-7", !r.err && / sup/.test(r.cls) && !!r.rests && !/\(\+\)/.test(r.plate), "suppressing the pin greys its mate, with no error on it or on the plate", r, img);
});

// ---- MC-8 a face inside a rigid sub-assembly
await cell("MC-8", async () => {
  const hi = await part("High");
  await start(); await pick(hi, TOP); await pick(PLATE, TOP);
  let s = await S(); const img = await snap(pg, "sub-face"); const draft = s.draft;
  // Turned over face to face, its sides still square to the assembly: every axis of it along X, Y or Z.
  const square = await pg.evaluate(() => { const v = window.__sv.viewer, m = v.parts[window.__sv.asm.shownIds.findIndex(i => i.includes("/"))].group.matrixWorld.elements; return [0, 1, 2, 4, 5, 6, 8, 9, 10].every(k => Math.min(Math.abs(m[k]), Math.abs(Math.abs(m[k]) - 1)) < 1e-6); });
  check("MC-8-square", square, "face to face turns the sub-assembly over without setting it askew", { square }, img);
  await type("distance"); await field("mv", "50"); await pg.waitForTimeout(200);
  await ok(); s = await S();
  // High's top is 30 over the sub-assembly's origin; 50 over the plate's top at 20 = 70.
  const top = s.comps.Cart.z[2] * 30 + s.comps.Cart.o[2];
  check("MC-8", draft.b && !s.toasts && near(Math.abs(top - 20), 50), "a part inside a rigid sub-assembly takes a mate and the whole sub-assembly moves", { top, cart: s.comps.Cart, m: s.mates }, await snap(pg, "sub-mated"));
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape");
  const z = s.comps.Cart.o[2], p = await spot(hi, TOP);
  await pg.mouse.move(...p); await pg.mouse.down(); for (let k = 1; k <= 8; k++) { await pg.mouse.move(p[0] + k * 8, p[1] - k * 4); await pg.waitForTimeout(30); } await pg.mouse.up(); await settle();
  s = await S();
  check("MC-8-drag", near(s.comps.Cart.o[2], z) && Math.hypot(s.comps.Cart.o[0] + 90, s.comps.Cart.o[1] - 60) > 2, "dragging it slides the sub-assembly along the plate, its height holds", s.comps.Cart, img);
});

// ---- MC-9 a pattern's copy
await cell("MC-9", async () => {
  const copy = await part("Stud", 2);
  await start(); await pick(PIN, CYL); await pick(copy, CYL); const img = await snap(pg, "copy");
  await ok(); const s = await S();
  check("MC-9", s.mates.length === 1 && near(s.comps.Pin.o[0], 90) && near(s.comps.Pin.o[1], 0), "a mate to the pattern's third stud (90, 0) puts the pin on its axis", { o: s.comps.Pin.o, m: s.mates }, img);
});

// ---- MC-10 the type first, and a type that does not fit
await cell("MC-10", async () => {
  await start(); await type("distance"); const img = await snap(pg, "type-first");
  await pick(PIN, TOP); await pick(PLATE, TOP); let s = await S();
  const kept = s.draft.type;
  await pg.click('#asm-pm [data-a="clear"]'); await type("concentric"); await pick(PIN, TOP); await pick(PLATE, TOP); s = await S();
  check("MC-10", kept === "distance" && s.draft.type === "coincident" && new RegExp(word("Concentric does not fit", "Концентрично» не подходит")).test(s.status), "a type picked first stays; one that does not fit is replaced and the panel says so", { kept, status: s.status }, img);
});

// ---- MC-11 editing: another face keeps the type and the value
await cell("MC-11", async () => {
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP); await type("distance"); await field("mv", "30"); await ok();
  await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await settle();
  let s = await S(); const name = s.mates[0].name;
  await menu(name, word("Edit mate", "Изменить сопряжение"));
  await pick(PIN, TOP); await pick(PLATE, SIDE_Y); s = await S(); const d = s.draft, img = await snap(pg, "edit-keeps");
  await ok(); s = await S();
  check("MC-11", d.type === "distance" && near(d.value, 30) && s.mates.length === 1 && s.mates[0].name === name && near(Math.abs(s.mates[0].value), 30), "Edit mate with another face: still a 30 mm distance under the same name", { d, m: s.mates }, img);
});

// ---- MC-12 Slot and Width with the pin picked first
await cell("MC-12", async () => {
  await start(); await pick(PIN, CYL); await pick(PLATE, SIDE_Y);
  const on = await pg.$$eval('#asm-pm [data-mt="slot"], #asm-pm [data-mt="width"]', b => b.map(x => !x.disabled));
  await type("slot"); const boxes = await pg.$$eval("#asm-pm .pm-box", b => b.slice(0, 3).map(x => x.textContent)), s = await S(), img = await snap(pg, "slot-pin-first");
  check("MC-12", on.every(Boolean) && /Plate/.test(boxes[0]) && /Pin/.test(boxes[1]), "Slot takes the pin picked first: the slot face goes to selection 1", { on, boxes, status: s.status }, img);
});

// ---- MC-13 Angle: −30° from parallel faces, and an axis against a face
await cell("MC-13", async () => {
  await start(); await pick(PIN, TOP); await pick(PLATE, TOP); await type("angle"); await field("mv", "-30"); let s = await S(); const img = await snap(pg, "angle-minus"), p1 = s.draft.problem;
  await ok(); s = await S(); const lean = Math.acos(s.comps.Pin.z[2]) * 180 / Math.PI;
  await fresh(); await start(); await pick(PIN, CYL); await pick(PLATE, TOP); await type("angle"); await field("mv", "30"); const img2 = await snap(pg, "angle-axis");
  await ok(); s = await S(); const rise = Math.asin(Math.abs(s.comps.Pin.z[2])) * 180 / Math.PI;
  check("MC-13", !p1 && near(lean, 30, 1e-2) && near(rise, 30, 1e-2), "−30° is taken from parallel faces (the pin leans 30°); an axis at 30° to a face rises 30°", { p1, lean, rise }, img2 ?? img);
});

// ---- MC-14 deleting the component a mate only uses as its symmetry plane
await cell("MC-14", async () => {
  const lo = await part("Low");
  await start(); await pick(PIN, CYL); await pick(PLATE, CYL); await type("symmetric"); await pick(lo, SIDE_Y); await ok();
  let s = await S(); const n = s.mates.length; await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await settle();
  await row("Cart").click(); await pg.keyboard.press("Delete"); await pg.waitForTimeout(400); const ask = await pg.evaluate(() => document.querySelector("dialog[open]")?.textContent ?? ""), img = await snap(pg, "delete-ask");
  await pg.locator("dialog[open] button").last().click(); await settle(); s = await S();
  check("MC-14", n === 1 && s.mates.length === 0 && !s.comps.Cart, "the question counts the mate and it goes with the component", { n, ask: ask.slice(0, 120), left: s.mates.length }, img);
});

// ---- MC-15 the keyboard alone, and the axe scan of the panel in each state
await cell("MC-15", async () => {
  await start(); const a1 = await axeOf(pg, "#asm-pm");
  await pick(PIN, TOP); await pick(PLATE, TOP); await type("distance"); await field("mv", "x"); const a2 = await axeOf(pg, "#asm-pm");
  await pg.fill('#asm-pm [data-mk="mv"]', "12"); await pg.press('#asm-pm [data-mk="mv"]', "Enter"); await settle(); let s = await S();
  const stay = s.status; await pg.keyboard.press("Escape"); await pg.waitForTimeout(200); s = await S(); const img = await snap(pg, "added");
  check("MC-15", s.mates.length === 1 && near(s.mates[0].value, 12) && !a1.length && !a2.length, "Enter in the value adds the mate; no serious axe finding with an empty, a filled and a refused panel", { stay, a1, a2 }, img);
});
// ---- MC-16 two faces first, then Mate: a click and a Ctrl+click, and both with Ctrl
await cell("MC-16", async () => {
  const ctrl = async (i, test) => { await clickAt(pg, await spot(i, test), { modifiers: ["Control"] }); await pg.waitForTimeout(300); };
  await pick(PIN, CYL); await ctrl(PLATE, CYL); await start(); await pg.waitForTimeout(300);
  let s = await S(); const img = await snap(pg, "faces-first"), d1 = s.draft, bar = await pg.isVisible("#asm-matebar");
  await ok(); s = await S(); const o = s.comps.Pin.o, n = s.mates.length;
  await fresh();
  await pg.keyboard.press("Escape"); await ctrl(PIN, TOP); await ctrl(PLATE, SIDE_Y); await start(); await pg.waitForTimeout(300);
  s = await S(); const img2 = await snap(pg, "ctrl-faces-first"), boxes = await pg.$$eval("#asm-pm .pm-box", b => b.slice(0, 2).map(x => x.textContent));
  check("MC-16", d1.type === "concentric" && d1.a && d1.b && bar && n === 1 && near(o[0], 25) && near(o[1], 0) && s.draft.a && s.draft.b && /Pin/.test(boxes[0]) && /Plate/.test(boxes[1]), "two faces picked before Mate are its selections, previewed at once; ✓ adds the mate", { d1, bar, n, o, boxes }, img2 ?? img);
  await fresh(); await pick(PIN, TOP); await start(); s = await S();
  check("MC-16-one", !s.draft.a, "one face clicked before is no selection yet", s.draft);
});
await finish(browser, pg);
