// Everyday habits of other CAD apps (Andrey 2026-12-24: "find similar small things that can frustrate? Think like you
// are user that most of the time used [another CAD app]"). HB-1..16: drawing by press-drag-release, the middle button
// with Ctrl and Shift, several features in the tree, edge sets from the right-click menu, copying a component by
// Ctrl+drag. ONLY=S,P,A,C runs some of the parts (sketch, part, assembly).
import { resolve } from "node:path";
import { open, snap, check, finish, clickAt, screenOf, cmd, idle, makeBlock, openFiles } from "./lib.mjs";
const only = (process.env.ONLY || "S,P,A").split(",");
const dragOn = async (pg, a, b, o = {}) => {
  for (const k of o.mod ?? []) await pg.keyboard.down(k);
  await pg.mouse.move(...a); await pg.waitForTimeout(80);
  await pg.mouse.down({ button: o.button ?? "left" });
  for (let i = 1; i <= 6; i++) { await pg.mouse.move(a[0] + (b[0] - a[0]) * i / 6, a[1] + (b[1] - a[1]) * i / 6); await pg.waitForTimeout(40); }
  if (o.during) await o.during();
  await pg.mouse.up({ button: o.button ?? "left" });
  for (const k of o.mod ?? []) await pg.keyboard.up(k);
  await pg.waitForTimeout(500);
};
if (only.includes("S")) {
  const { browser, pg } = await open("habits-s");
  const at = (x, y) => screenOf(pg, [x, y, 0]);
  const st = () => pg.evaluate(() => { const m = window.__sv.modeller.mode, e = window.__sv.model.editor?.(); return { mode: m.kind, tool: e?.tool, ents: e?.sk.ents.filter(x => x.t !== "point").map(x => x.t).join(","), open: e?.draft.pts.length, toasts: document.querySelectorAll(".toast").length }; });
  await pg.click("#empty-new"); await pg.waitForTimeout(800);
  await cmd(pg, "Sketch"); await pg.waitForTimeout(300);
  await pg.getByRole("button", { name: "Top (XY)" }).last().click(); await pg.waitForTimeout(1500); await idle(pg);
  await cmd(pg, "Line"); await dragOn(pg, await at(-30, -20), await at(-10, -20));
  const a = await st();
  check("HB-1", a.ents === "line" && a.open === 0 && a.tool === "line", "press, drag, release draws one line; the tool waits for the next", a);
  await cmd(pg, "Circle"); await dragOn(pg, await at(20, 20), await at(28, 20));
  await cmd(pg, "Rectangle"); await dragOn(pg, await at(-30, 5), await at(-10, 25));
  const b = await st();
  check("HB-2", b.ents === "line,circle,line,line,line,line" && b.open === 0, "a circle and a rectangle the same way", b, await snap(pg, "dragged"));
  await cmd(pg, "Line"); await clickAt(pg, await at(5, -25)); await clickAt(pg, await at(15, -25)); await clickAt(pg, await at(15, -10));
  const c = await st();
  check("HB-3", c.ents.split(",").length === 8 && c.open > 0, "click, click, click still draws a chain", c);
  for (let i = 0; i < 6; i++) { await pg.keyboard.press("Escape"); await pg.waitForTimeout(120); }
  const d = await st();
  check("HB-4", d.mode === "sketch" && d.toasts <= 1, "Esc pressed again and again in a changed sketch says once how to leave", d);
  await pg.keyboard.press("Control+b"); await pg.waitForTimeout(900);
  const e = await st();
  check("HB-5", e.mode === "none" && await pg.evaluate(() => window.__sv.modeller.doc.features[0].ents.length > 8), "Ctrl+B keeps the sketch and leaves it", e);
  await finish(browser, pg);
}
if (only.includes("P")) {
  const { browser, pg } = await open("habits-p");
  await makeBlock(pg, 100, 60, 20);
  await pg.keyboard.press("Escape"); await pg.mouse.move(400, 420); await pg.keyboard.press("0"); await pg.waitForTimeout(1000);
  const cam = () => pg.evaluate(() => { const v = window.__sv.viewer, d = v.camera.position.clone().sub(v.controls.target); return { dir: d.clone().normalize().toArray(), t: v.controls.target.toArray(), h: v.getView().h }; });
  const turn = async mod => { await pg.keyboard.press("0"); await pg.waitForTimeout(700); const a = await cam(); await dragOn(pg, [560, 700], [560, 760], { button: "middle", mod }); const b = await cam(); return { turned: Math.hypot(...a.dir.map((x, i) => x - b.dir[i])) > 0.02, moved: Math.hypot(...a.t.map((x, i) => x - b.t[i])) > 1, zoom: +(b.h / a.h).toFixed(3) }; };
  const m0 = await turn([]), m1 = await turn(["Control"]), m2 = await turn(["Shift"]);
  check("HB-6", m0.turned && !m1.turned && m1.moved && !m2.turned && m2.zoom > 1.2 && m2.zoom < 1.5, "middle button rotates, Ctrl pans, Shift zooms", { m0, m1, m2 });
  await pg.keyboard.press("0"); await pg.waitForTimeout(700);
  await clickAt(pg, await screenOf(pg, [10, -29, 20]), { button: "right" }); await pg.waitForTimeout(300);
  await pg.locator("#mc-menu button").filter({ hasText: "Select loop" }).click(); await pg.waitForTimeout(200);
  const hint = await pg.locator("#st-hint").innerText(), i7 = await snap(pg, "loop");
  await cmd(pg, "Fillet"); await pg.waitForTimeout(800);
  const f = await pg.evaluate(() => window.__sv.modeller.mode.draft?.edges?.length);
  check("HB-7", /^4 selected/.test(hint) && f === 4, "right-click an edge, Select loop, then Fillet: its 4 edges are in the command", { hint, f }, i7);
  await pg.click("#mc-ok"); await idle(pg);
  await clickAt(pg, await screenOf(pg, [0, -30, 0])); await cmd(pg, "Chamfer"); await pg.waitForTimeout(800); await pg.click("#mc-ok"); await idle(pg);
  const row = n => pg.locator("#mc-tree .ft-row").filter({ hasText: n }).last();
  const feats = () => pg.evaluate(() => window.__sv.modeller.doc.features.map(x => x.name + (x.suppressed ? "-" : "")).join());
  const f0 = await feats();
  await row("Fillet1").click(); await row("Chamfer1").click({ modifiers: ["Control"] });
  const lit = await pg.locator("#mc-tree .ft-row[aria-selected=true]").count();
  await row("Chamfer1").click({ button: "right" }); await pg.waitForTimeout(200);
  const i8 = await snap(pg, "tree-menu");
  await pg.locator("#mc-menu button").filter({ hasText: "Suppress 2 features" }).click(); await idle(pg);
  const f1 = await feats();
  await pg.keyboard.press("Control+z"); await idle(pg);
  const f2 = await feats();
  check("HB-8", lit === 2 && f1 === "Sketch1,Extrude1,Fillet1-,Chamfer1-" && f2 === f0, "Ctrl+click picks two features; the menu suppresses both, one undo step", { f0, lit, f1, f2 }, i8);
  await row("Fillet1").click(); await row("Chamfer1").click({ modifiers: ["Shift"] }); await pg.keyboard.press("Delete"); await idle(pg);
  const f3 = await feats();
  await pg.keyboard.press("Control+z"); await idle(pg);
  check("HB-9", f3 === "Sketch1,Extrude1" && await feats() === f0, "Shift+click takes the rows between; Delete removes them, one undo step", { f3 });
  await finish(browser, pg);
}
if (only.includes("A")) {
  const { browser, pg } = await open("habits-a");
  await openFiles(pg, [resolve("tests/fixtures/ai/two-blocks.mcadasm")]);
  await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 60000 }); await idle(pg);
  const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ n: c.name, part: c.part, at: [c.tf[3], c.tf[7], c.tf[11]].map(x => +x.toFixed(1)) })));
  const spot = await pg.evaluate(() => { const v = window.__sv.viewer, q = v.parts[0]; q.mesh.geometry.computeBoundingSphere(); q.group.updateMatrixWorld(); return q.group.localToWorld(q.mesh.geometry.boundingSphere.center.clone()).toArray(); });
  const a = await screenOf(pg, spot), c0 = await comps();
  let shot;
  await dragOn(pg, a, [a[0] - 150, a[1] + 60], { mod: ["Control"], during: async () => { shot = await snap(pg, "copy-ghost"); } });
  await idle(pg); await pg.waitForTimeout(500);
  const c1 = await comps(), n = c1.at(-1), src = c1.find(c => c.part === n.part);
  check("HB-10", c1.length === c0.length + 1 && JSON.stringify(c1.slice(0, -1)) === JSON.stringify(c0) && Math.hypot(...n.at.map((x, i) => x - src.at[i])) > 5, "Ctrl+drag leaves the component and drops a copy where the button is released", { c0, c1 }, shot);
  await pg.keyboard.press("Control+z"); await pg.waitForTimeout(600);
  const c2 = await comps();
  await clickAt(pg, a, { modifiers: ["Control"] });
  const picked = await pg.evaluate(() => window.__sv.asm.selection().length);
  check("HB-11", c2.length === c0.length && picked >= 1, "one Ctrl+Z takes the copy back; Ctrl+click without a drag still picks", { n: c2.length, picked });
  await finish(browser, pg);
}
if (only.includes("C") || !process.env.ONLY) {
  const { browser, pg } = await open("habits-c");
  await makeBlock(pg, 100, 60, 20);
  await pg.keyboard.press("Escape"); await pg.mouse.move(400, 420); await pg.keyboard.press("0"); await pg.waitForTimeout(1000);
  const st = () => pg.evaluate(() => { const m = window.__sv.modeller.mode; return { kind: m.kind, type: m.draft?.type, plane: m.draft?.plane ?? null, feats: window.__sv.modeller.doc.features.map(x => x.name).join(), toasts: document.querySelectorAll(".toast").length }; });
  const row = n => pg.locator("#mc-tree .ft-row").filter({ hasText: n }).last();
  await clickAt(pg, await screenOf(pg, [10, 5, 20])); await cmd(pg, "Sketch"); await pg.waitForTimeout(1500);
  const a = await st();
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(600);
  const b0 = await st();
  await pg.click("#mc-cancel"); await pg.waitForTimeout(600);
  const b = await st();
  check("HB-12", a.kind === "sketch" && b0.kind === "sketch" && b0.toasts === 0 && b.kind === "none" && b.feats === "Sketch1,Extrude1" && b.toasts === 0, "Esc in a new sketch with nothing drawn does nothing; ✕ leaves it with no question and no empty sketch in the tree", { a, b });
  await row("Right (YZ)").click(); await cmd(pg, "Mirror"); await pg.waitForTimeout(600);
  const c = await st();
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(400);
  check("HB-13", c.type === "mirror" && c.plane?.std === "YZ", "a plane selected in the tree is the mirror plane", c);
  await row("Extrude1").locator(".ft-name").click(); await pg.waitForTimeout(900); await row("Extrude1").locator(".ft-name").click().catch(() => {}); await pg.waitForTimeout(700);
  const ren = await pg.locator("#mc-tree input.ft-ren").count();
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  await row("Extrude1").dblclick(); await pg.waitForTimeout(900);
  const d = await st(), inp = pg.locator('#mc-pm input[data-num="depth"]');
  await inp.click(); await pg.keyboard.type("35"); await pg.keyboard.press("Tab"); await idle(pg);
  const v = await inp.inputValue();
  await pg.click("#mc-ok"); await idle(pg);
  check("HB-14", ren === 1 && d.type === "extrude" && v === "35", "two slow clicks rename a feature, a double-click edits it; a click in Depth and typing replaces the value", { ren, d, v });
  // Ctrl+drag the Top plane's free corner up: an offset plane that follows the pointer.
  await pg.mouse.move(400, 420); await pg.keyboard.press("0"); await pg.waitForTimeout(900);
  const q = await screenOf(pg, [-45, -48, 0]), q2 = await screenOf(pg, [-45, -48, 40]);
  await dragOn(pg, q, q2, { mod: ["Control"] });
  const g = await pg.evaluate(() => { const m = window.__sv.modeller.mode; return { type: m.draft?.type, base: m.draft?.base, off: m.draft?.offset?.v, flip: !!m.draft?.flip }; });
  check("HB-16", g.type === "plane" && g.base?.std === "XY" && Math.abs(g.off - 40) < 4 && !g.flip, "Ctrl+drag a plane makes one offset from it, with the panel open for the value", g, await snap(pg, "ctrl-plane"));
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(500);
  await clickAt(pg, await screenOf(pg, [10, -30, 35])); await cmd(pg, "Fillet"); await pg.waitForTimeout(900);
  await pg.keyboard.type("4"); await pg.keyboard.press("Enter"); await idle(pg); await pg.waitForTimeout(500);
  const r = await pg.evaluate(() => { const f = window.__sv.modeller.doc.features.at(-1); return { t: f.type, r: f.radius?.v, k: window.__sv.modeller.mode.kind }; });
  check("HB-15", r.t === "fillet" && r.r === 4 && r.k === "none", "edge, Fillet, 4, Enter: a 4 mm fillet with no click in the panel", r, await snap(pg, "typed"));
  await finish(browser, pg);
}
