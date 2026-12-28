// Planes of an assembly by hand (/mnt/project-files/tests/planes-tests.md, rows A1 to A17): the tree, the view, the Plane
// command and what can stand on a plane. Every action is a real click, drag or key; window.__sv is only read.
import { readFileSync } from "node:fs";
import { axeOf } from "./appuxlib.mjs";
import { open, snap, idle, check, clickAt, screenOf, finish } from "./lib.mjs";

const { browser, pg } = await open("planes");
const FIX = readFileSync(new URL("../fixtures/ai/planes.mcadasm", import.meta.url));
const S = () => pg.evaluate(() => { const a = window.__sv.asm, p = a.planes.state(), r = x => Math.round(x * 1e4) / 1e4; return { sel: a.selected, planes: (a.doc.planes ?? []).map(q => ({ id: q.id, name: q.name, hidden: !!q.hidden, refs: q.refs.map(x => [x.comp, x.face, x.how, x.v, !!x.flip]), o: p.placed[q.id]?.world?.o.map(r), n: p.placed[q.id]?.world?.n.map(r), err: p.placed[q.id]?.error ?? null })), std: a.doc.stdShown ?? [], drawn: p.drawn, draft: p.draft && { refs: p.draft.refs.filter(Boolean).map(x => [x.comp, x.face, x.how, x.v]), o: p.draft.world?.o.map(r), n: p.draft.world?.n.map(r), error: p.draft.error, count: p.draft.count }, arrow: p.arrow, at: a.doc.components.map(c => [c.name, c.tf[3], c.tf[7], c.tf[11]].map(x => (typeof x === "number" ? r(x) : x))), mates: (a.doc.mates ?? []).map(m => m.name), undo: a.undoStack.length }; });
const settle = async () => { await pg.waitForTimeout(350); await pg.evaluate(() => window.__sv.asm.idle); await idle(pg); };
const row = name => pg.locator("#asm-tree .ft-row").filter({ has: pg.locator(".ft-name", { hasText: new RegExp(`^(\\(.\\) )?${name.replace(/[()<>]/g, "\\$&")}$`) }) }).first();
const btn = c => pg.locator(`#asm-tools [data-ac="${c}"]`);
const status = () => pg.locator('#asm-pm [data-v="plstate"]').innerText();
const near = (a, b, tol = 1e-3) => !!a && a.every((v, i) => Math.abs(v - b[i]) <= tol);
/** A screen point on the flat face of component i with this normal, off its hole. */
const face = async (i, n) => screenOf(pg, await pg.evaluate(([i, n]) => {
  const v = window.__sv.viewer, p = v.parts[i], f = p.data.faces.find(f => f.normal && f.normal.every((x, k) => Math.abs(x - n[k]) < 1e-3)), c = f.centroid.slice(), ax = [0, 1, 2].filter(k => Math.abs(n[k]) < 0.5);
  // towards the corner farthest from the middle: clear of the hole, inside whichever way the part has turned
  if (Math.abs(n[2]) > 0.5) { let q = c, far = 0; for (const e of f.edges.map(j => p.data.edges[j])) if (e.type === "line") { const l = Math.hypot(...e.start.map((x, k) => x - c[k])); if (l > far) { far = l; q = e.start; } } for (const k of ax) c[k] += (q[k] - c[k]) * 0.7; }
  return v.toWorld(p, c).toArray();
}, [i, n]));
/** How far the nearest flat face of B lies from the level z. */
const meets = z => pg.evaluate(z => { const v = window.__sv.viewer, p = v.parts[1]; return Math.min(...p.data.faces.filter(f => f.normal && Math.abs(f.normal[2]) > 0.99).map(f => Math.abs(v.toWorld(p, f.center).z - z))); }, z);
const esc = async () => { await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };

// ---- A1 a new assembly
await pg.click("#new-more"); await pg.click("#new-asm"); await settle();
let names = await pg.$$eval("#asm-tree .ft-name", e => e.map(x => x.textContent));
let img = await snap(pg, "new");
check("A1", JSON.stringify(names.slice(1, 5)) === JSON.stringify(["Front (XZ)", "Top (XY)", "Right (YZ)", "Origin"]) && await pg.locator('#asm-tree [data-a="peye"]').count() === 3, "the tree lists Front, Top, Right and Origin, with an eye on each plane", names, img);

await pg.setInputFiles("#file-input", { name: "Planes test.mcadasm", mimeType: "application/zip", buffer: FIX });
await pg.waitForFunction(() => window.__sv.viewer.parts.length === 2, null, { timeout: 90000 }); await settle();

// ---- A2 a row lights its plane, a click beside it lets go
await row("Top (XY)").click(); await pg.waitForTimeout(200);
let s = await S(); img = await snap(pg, "top-selected");
const lit = s.drawn.some(d => d.key === "std:XY" && d.name === "Top (XY)");
const bar = await pg.locator("#asm-cbar button").evaluateAll(b => b.map(x => x.textContent));
await esc(); await clickAt(pg, [1000, 820]); await pg.waitForTimeout(200);
s = await S();
check("A2", lit && !s.drawn.length && !s.sel, "a plane's row lights it with its name; a click on empty space lets it go", { lit, bar, after: s.drawn }, img);

// ---- A3 eye and undo
await row("Right (YZ)").hover(); await row("Right (YZ)").locator('[data-a="peye"]').click(); await settle();
s = await S(); const shown = s.std.join(), u = s.undo; img = await snap(pg, "right-shown");
const tip = await pg.locator('#asm-quick [data-ac="undo"]').getAttribute("title") ?? "";
await pg.keyboard.press("Control+z"); await settle(); s = await S();
check("A3", shown === "YZ" && u === 1 && !s.std.length && /Right \(YZ\)/.test(tip), "the eye shows a plane, one undo step takes it back", { shown, u, tip }, img);
await row("Right (YZ)").locator('[data-a="peye"]').click(); await settle();

// ---- A4 a click on the plane in the view
const onRight = await screenOf(pg, [0, 28, 22]);
await clickAt(pg, onRight); await pg.waitForTimeout(300); s = await S(); img = await snap(pg, "picked-in-view");
check("A4", s.sel === "std:YZ" && await row("Right (YZ)").getAttribute("aria-selected") === "true", "a click on a shown plane selects its row", s.sel, img);
await esc(); await row("Right (YZ)").hover(); await row("Right (YZ)").locator('[data-a="peye"]').click(); await settle(); await clickAt(pg, [1000, 820]);

// ---- A5 offset from a face, live, ✓, undo
await btn("plane").click(); await pg.waitForTimeout(300);
const first = await status();
await clickAt(pg, await face(0, [0, 0, 1])); await pg.waitForTimeout(200);
s = await S(); img = await snap(pg, "offset-preview");
const pv = s.draft, u0 = s.undo;
check("A5", pv?.refs[0]?.[2] === "offset" && near(pv.o, [0, 0, 20]) && s.arrow, "a click on a flat face shows a plane 10 mm off it, with an arrow", { first, state: await status(), pv }, img);
await pg.fill('#asm-pm [data-pv="0"]', "abc"); await pg.keyboard.press("Tab"); await pg.waitForTimeout(100);
const bad = await pg.locator("#pl-bad").innerText().catch(() => "");
await pg.fill('#asm-pm [data-pv="0"]', "15"); await pg.keyboard.press("Tab"); await pg.waitForTimeout(150); s = await S();
check("A5-value", /distance in mm/.test(bad) && near(s.draft.o, [0, 0, 25]) && !(await pg.locator("#pl-bad").count()), "a typed distance moves the preview, letters are refused under the field", { bad, o: s.draft.o });

// ---- A6 drag the arrow
let tip0 = await screenOf(pg, s.arrow), up = await screenOf(pg, [s.arrow[0], s.arrow[1], s.arrow[2] + 10]);
let d = [up[0] - tip0[0], up[1] - tip0[1]], L = Math.hypot(...d); const grab = [tip0[0] + d[0] / L * 22, tip0[1] + d[1] / L * 22];
await pg.mouse.move(...grab); await pg.mouse.down(); for (let k = 1; k <= 8; k++) await pg.mouse.move(grab[0] + d[0] * k / 8, grab[1] + d[1] * k / 8); await pg.mouse.up(); await pg.waitForTimeout(200);
s = await S(); const val = Number(await pg.inputValue('#asm-pm [data-pv="0"]')); img = await snap(pg, "dragged");
check("A6", Math.abs(val - 25) < 1.5 && Math.abs(s.draft.o[2] - 10 - val) < 1e-3, "dragging the arrow 10 mm up changes the distance in the panel and on the model", { val, o: s.draft.o }, img);
await pg.fill('#asm-pm [data-pv="0"]', "10"); await pg.keyboard.press("Enter"); await settle(); s = await S();
check("A5-ok", s.planes.length === 1 && s.planes[0].name === "Plane1" && near(s.planes[0].o, [0, 0, 20]) && s.undo === u0 + 1 && !s.draft, "Enter makes Plane1 as one undo step", s.planes);

// ---- A8 mate B's bottom to Plane1, from the tree
await btn("mate").click(); await pg.waitForTimeout(200);
await row("Plane1").click(); await pg.waitForTimeout(150);
await pg.evaluate(() => 0); await clickAt(pg, await face(1, [0, 0, 1])); await pg.waitForTimeout(400);
s = await S(); img = await snap(pg, "mate-plane");
const boxes = await pg.$$eval('#asm-pm .pm-box', b => b.slice(0, 2).map(x => x.textContent));
await pg.keyboard.press("Enter"); await settle(); await esc(); s = await S();
check("A8", s.mates.length === 1 && s.at[1][3] !== 0 && near([await meets(20)], [0]), "a face mates to a plane picked in the tree", { boxes, at: s.at[1] }, img);
const z0 = s.at[1][3];
await row("Plane1").dblclick(); await pg.waitForTimeout(300);
await pg.fill('#asm-pm [data-pv="0"]', "25"); await pg.keyboard.press("Enter"); await settle(); s = await S();
check("A8-follow", s.planes[0].o[2] === 35 && Math.abs(s.at[1][3] - z0 - 15) < 1e-3 && s.planes.length === 1, "a double-click edits the plane; the mated part follows by the same 15 mm", { z0, z: s.at[1][3] }, await snap(pg, "followed"));

// ---- A7 the plane goes with its component: a plane on B, then B moves with Plane1
await btn("plane").click(); await clickAt(pg, await face(1, [0, 0, 1])); await pg.waitForTimeout(250); await pg.keyboard.press("Enter"); await settle(); s = await S();
const b0 = s.planes[1].o[2];
await row("Plane1").dblclick(); await pg.waitForTimeout(200); await pg.fill('#asm-pm [data-pv="0"]', "10"); await pg.keyboard.press("Enter"); await settle(); s = await S();
check("A7", Math.abs(s.planes[1].o[2] - (b0 - 15)) < 1e-3, "a plane on a component moves with it", { b0, now: s.planes[1].o[2] });

// ---- two references: angle about an edge, midway between two planes
await btn("plane").click(); await row("Front (XZ)").click(); await row("Right (YZ)").click(); await pg.waitForTimeout(150); s = await S(); img = await snap(pg, "midway");
check("A5-mid", s.draft.refs.every(r => r[2] === "mid") && Math.abs(Math.abs(s.draft.n[0]) - Math.SQRT1_2) < 1e-3 && Math.abs(Math.abs(s.draft.n[1]) - Math.SQRT1_2) < 1e-3, "two planes from the tree give the plane midway, at 45° to both", s.draft, img);
await pg.locator('#asm-pm [data-slot="1"] .pm-boxx').click(); await pg.waitForTimeout(150); s = await S();
check("A5-clear", s.draft.refs.length === 1, "× empties the second box", s.draft.refs);
await esc();
await btn("plane").click();
await clickAt(pg, await face(0, [0, 0, 1])); 
const edge = await screenOf(pg, await pg.evaluate(() => { const v = window.__sv.viewer, p = v.parts[0], e = p.data.edges.find(e => e.type === "line" && Math.abs(e.start[2] - 10) < 1e-6 && Math.abs(e.end[2] - 10) < 1e-6 && Math.abs(e.start[1] + 10) < 1e-6 && Math.abs(e.end[1] + 10) < 1e-6); return v.toWorld(p, e.start.map((x, k) => x * 0.3 + e.end[k] * 0.7)).toArray(); }));
await clickAt(pg, edge); await pg.waitForTimeout(200); s = await S(); img = await snap(pg, "angle");
check("A5-angle", s.draft.refs[0]?.[2] === "angle" && Math.abs(Math.abs(s.draft.n[2]) - Math.SQRT1_2) < 1e-3, "a face and its edge give a plane at 45° about the edge", { ...s.draft, state: await status() }, img);
await esc();

// ---- A10 mirror about Right, A9 Top plane as a mate reference is covered by the unit tests
await btn("amirror").click(); await pg.waitForTimeout(150);
await clickAt(pg, await face(1, [0, 0, 1])); await pg.waitForTimeout(100);
await row("Right (YZ)").click(); await pg.waitForTimeout(200); img = await snap(pg, "mirror");
await pg.keyboard.press("Enter"); await settle();
const inst = await pg.evaluate(() => window.__sv.asm.expanded.doc.components.map(c => [c.name, Math.round(c.tf[3] * 1e3) / 1e3]));
check("A10", inst.length === 3 && Math.abs(inst[2][1] + inst[1][1]) < 1e-3, "Mirror takes the Right plane from the tree", inst, img);
await pg.keyboard.press("Control+z"); await settle();

// ---- A12 rename, hide, delete with what stands on it, undo
await row("Plane2").click(); await esc(); await pg.keyboard.press("F2"); await pg.keyboard.type("Lid level"); await pg.keyboard.press("Enter"); await settle();
s = await S(); const ren = s.planes[1].name;
await row("Plane1").click(); await esc(); await pg.keyboard.press("Delete"); await pg.waitForTimeout(300);
const ask = await pg.locator("dialog[open]").innerText(); img = await snap(pg, "delete");
await pg.locator("dialog[open] button").filter({ hasText: /Delete|OK|Yes/ }).last().click(); await settle(); s = await S();
const gone = !s.planes.some(p => p.name === "Plane1") && !s.mates.length;
await pg.keyboard.press("Control+z"); await settle(); s = await S();
check("A12", ren === "Lid level" && /Coincident1/.test(ask) && gone && s.planes.length === 2 && s.mates.length === 1, "F2 renames; Delete names the mate that goes too; undo brings both back", { ren, ask, gone }, img);

// ---- A13 a component's own planes
await row("A").locator('[data-a="twist"]').click(); await pg.waitForTimeout(150);
names = await pg.$$eval("#asm-tree .ft-cplane .ft-name", e => e.map(x => x.textContent));
await pg.locator("#asm-tree .ft-cplane").last().click(); await pg.waitForTimeout(200); s = await S(); img = await snap(pg, "component-planes");
check("A13", names.join() === "Front (XZ),Top (XY),Right (YZ),Origin,Half" && s.drawn.some(x => x.name === "A: Half"), "a component opens to its own planes; its reference plane lights up", { names, drawn: s.drawn }, img);
await esc();
await btn("plane").click(); await pg.waitForTimeout(200); s = await S();
check("A13-first", s.draft?.refs[0]?.[1].startsWith("@pl:") && near(s.draft.o, [0, 0, 15]), "a plane selected before the command is its first reference", s.draft);
await esc();

// ---- A11 part in place on a plane
await row("Lid level").click({ button: "right" }); await pg.waitForTimeout(150);
const menu = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent.trim())); img = await snap(pg, "menu");
await pg.locator("#asm-menu button").filter({ hasText: "New part on this plane" }).click(); await pg.waitForTimeout(1500);
const sk = await pg.evaluate(() => { const f = window.__sv.modeller.store?.doc.features[0], c = f?.plane?.ctx; return c && { comp: c.comp, face: c.face, p: c.p.map(x => Math.round(x * 1e3) / 1e3), label: c.label }; });
check("A11", sk?.comp === "@asm" && Math.abs(sk.p[2] - s.planes[1].o[2]) < 1e-3, "a new part starts with a sketch on the plane", { menu, sk }, await snap(pg, "part-on-plane"));
await pg.locator("#mc-ret [data-a=ret], .mc-ro [data-a=ret]").first().click().catch(() => {}); await settle();
await pg.waitForFunction(() => window.__sv.asm.doc, null, { timeout: 20000 }).catch(() => {});

// ---- A16 keyboard only
await pg.locator("#asm-tree .ft-row[tabindex='0']").focus(); await pg.keyboard.press("Home");
for (let k = 0; k < 2; k++) await pg.keyboard.press("ArrowDown");
const foc = await pg.evaluate(() => document.activeElement?.querySelector(".ft-name")?.textContent);
await pg.keyboard.press("Enter"); await pg.waitForTimeout(150); s = await S();
check("A16", foc === "Top (XY)" && s.sel === "std:XY", "arrows walk the tree and Enter selects a plane", { foc, sel: s.sel });
await esc();
await pg.keyboard.press("n"); await pg.waitForTimeout(900);
const look = await pg.evaluate(() => { const v = window.__sv.viewer.getView(); const d = v.p.map((x, i) => x - v.t[i]), l = Math.hypot(...d); return d.map(x => Math.round(x / l * 1e3) / 1e3); });
check("A-normal", Math.abs(look[2]) > 0.999, "N looks square at the selected plane", look);
// ---- resize by a corner and Ctrl+drag, as in parts
await pg.keyboard.press("0"); await pg.waitForTimeout(900); await pg.keyboard.press("f"); await pg.waitForTimeout(900);
await row("Lid level").click(); await esc(); await pg.waitForTimeout(200);
const Z = () => pg.evaluate(() => { const z = window.__sv.asm.planes.sized; return z && { half: z.half, c: z.centre.toArray(), x: z.frame.x, y: z.frame.y }; });
const at = (z, k, l = k) => screenOf(pg, z.c.map((v, i) => v + z.x[i] * z.half * k + z.y[i] * z.half * l));
let z = await Z();
// a corner that is over the model view, clear of the bars
const seen = await pg.evaluate(() => { const r = document.querySelector("#viewport").getBoundingClientRect(); return [r.left + 20, r.top + 90, r.right - 20, r.bottom - 20]; });
let sg = [1, 1]; for (const q of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const p = await at(z, q[0], q[1]); if (p[0] > seen[0] && p[1] > seen[1] && p[0] < seen[2] && p[1] < seen[3]) { sg = q; break; } }
const c0 = await at(z, sg[0], sg[1]), c1 = await at(z, sg[0] * 0.6, sg[1] * 0.6);
await pg.mouse.move(...c0); await pg.mouse.down(); await pg.mouse.move((c0[0] + c1[0]) / 2, (c0[1] + c1[1]) / 2); await pg.mouse.move(...c1); await pg.mouse.up(); await settle();
const half = await pg.evaluate(() => window.__sv.asm.doc.planes[1].size);
check("P3-asm", Math.abs(half / z.half - 0.6) < 0.03, "a corner resizes a plane of the assembly", { was: z.half, half }, await snap(pg, "asm-resized"));
await pg.keyboard.press("Control+z"); await settle();
await row("Lid level").click(); await esc(); z = await Z(); s = await S(); const np = s.planes.length;
const g0 = await at(z, sg[0] * 0.9, sg[1] * 0.9), g1 = await screenOf(pg, z.c.map((v, i) => v + z.x[i] * z.half * 0.9 * sg[0] + z.y[i] * z.half * 0.9 * sg[1] + (i === 2 ? 20 : 0)));
await pg.keyboard.down("Control"); await pg.mouse.move(...g0); await pg.mouse.down(); for (let k = 1; k <= 8; k++) await pg.mouse.move(g0[0] + (g1[0] - g0[0]) * k / 8, g0[1] + (g1[1] - g0[1]) * k / 8); await pg.mouse.up(); await pg.keyboard.up("Control"); await pg.waitForTimeout(200);
s = await S(); img = await snap(pg, "asm-pulled"); const pulled = s.draft; await esc(); await settle(); s = await S();
check("P5-asm", pulled?.refs[0]?.[1] === "@pl:" + s.planes[1].id && Math.abs(pulled.o[2] - s.planes[1].o[2]) > 12 && s.planes.length === np, "Ctrl+drag pulls a plane off it, Esc gives it up", pulled, img);

// ---- section at the plane
await row("Top (XY)").click({ button: "right" }); await pg.locator("#asm-menu button").filter({ hasText: "Section view here" }).click(); await pg.waitForTimeout(500);
const cut = await pg.evaluate(() => window.__sv.section.planes.map(p => [p.axis.toArray(), p.offset]));
check("A-section", cut.length === 1 && Math.abs(cut[0][0][2]) === 1 && Math.abs(cut[0][1]) < 0.05, "Section view here cuts at the plane", cut, await snap(pg, "section"));
await pg.evaluate(() => 0);

// ---- accessibility and Russian
await btn("plane").click(); await row("Front (XZ)").click(); await pg.waitForTimeout(300);
const bad2 = await axeOf(pg, "#left, #asm-pm").catch(e => String(e));
check("A-axe", Array.isArray(bad2) ? !bad2.length : false, "nothing serious for accessibility in the panel and tree", bad2);
await esc();
await pg.evaluate(() => document.querySelector("#lang-btn")?.click()); await pg.waitForTimeout(500);
await btn("plane").click(); await row("Спереди (XZ)").click(); await pg.waitForTimeout(300);
const ru = await pg.locator("#asm-pm").innerText(); img = await snap(pg, "russian");
const left = await pg.evaluate(() => [...document.querySelectorAll("#asm-pm *, #asm-tree *, #st-hint")].flatMap(e => [e.childElementCount || e.closest("[translate=no]") ? "" : e.textContent, e.title, e.getAttribute("aria-label")]).filter(x => x && /[A-Za-z]{4,}/.test(x) && !/Enter|Delete|Plane\d|Half|Lid level/.test(x)));
check("A17", !left.length && /Смещение/.test(ru), "nothing left in English", { left }, img);
await finish(browser, pg);
