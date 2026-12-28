// Features of the parts in an assembly's tree, by hand (FR-ASM-007): the rows, Edit feature and Edit sketch from the tree
// and from the view and back again, Suppress, Rename, Delete, parts deep in sub-assemblies, pattern and mirrored copies,
// a failed feature, a part read from a file, the filter, the keyboard. window.__sv is only read.
import { fileURLToPath } from "node:url";
import { axeOf } from "./appuxlib.mjs";
import { open, snap, idle, check, clickAt, openFiles, screenOf, finish } from "./lib.mjs";

const { browser, pg } = await open("partrows");
const settle = async () => { await pg.waitForTimeout(300); await pg.evaluate(() => window.__sv.asm.idle); await idle(pg); };
const names = () => pg.$$eval("#asm-tree .ft-row", rs => rs.filter(r => r.offsetParent).map(r => r.querySelector(".ft-name")?.textContent ?? r.textContent));
const esc = s => s.replace(/[()<>.]/g, "\\$&");
const row = (name, nth = 0) => pg.locator("#asm-tree .ft-row:visible").filter({ has: pg.locator(".ft-name", { hasText: new RegExp(`^(\\(.\\) )?${esc(name)}$`) }) }).nth(nth);
const twist = (name, nth = 0) => row(name, nth).locator("[data-a=twist]").click();
/** The rows below a component's row, up to the next row at its own level. */
const under = name => row(name).evaluate(r => { const g = r.nextElementSibling; return g?.classList.contains("ft-group") ? [...g.querySelectorAll(".ft-row")].map(x => x.querySelector(".ft-name")?.textContent ?? x.textContent) : []; });
const menu = async (name, item, nth = 0) => { await row(name, nth).click({ button: "right" }); await pg.waitForSelector("#asm-menu"); if (item) { await pg.locator("#asm-menu button").filter({ hasText: new RegExp(`^${esc(item)}`) }).first().click(); await pg.waitForTimeout(200); } };
const where = () => pg.evaluate(() => { const c = document.getElementById("app").classList, m = window.__sv.modeller; return { asm: c.contains("asm"), part: c.contains("model"), sketch: c.contains("sketching"), panel: document.querySelector("#mc-pm:not([hidden]) h3") ? document.querySelector("#mc-tree .editing .ft-name")?.textContent : "", part_: m.store?.doc.name, ctx: !!document.querySelector(".mc-ctxlook") }; });
const part = n => pg.evaluate(n => { const d = window.__sv.asm.doc, f = a => { for (const p of Object.values(a.parts)) { if (p.asm) { const r = f(p.asm); if (r) return r; } else if (p.name === n) return p.doc; } }; return f(d)?.features.map(f => ({ id: f.id, name: f.name, type: f.type, sup: !!f.suppressed, depth: f.depth?.v })); }, n);
const heights = () => pg.evaluate(() => window.__sv.viewer.parts.map(p => Math.round((p.data.bboxMax[2] - p.data.bboxMin[2]) * 100) / 100));
const lit = () => pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.feature) n += o.geometry.attributes.position.count / 3; }); return n; });
/** The see-through assembly around a part edited in context, left in the scene. */
const ghosts = () => pg.evaluate(() => { let n = 0; window.__sv.viewer.scene.traverse(o => { if (o.userData.ctx) n++; }); return n; });
const steps = () => pg.evaluate(() => window.__sv.asm.undoStack.length);
const back = async () => { await pg.waitForFunction(() => document.getElementById("app").classList.contains("asm"), null, { timeout: 20000 }); await settle(); };
const editing = async () => { await pg.waitForFunction(() => { const c = document.getElementById("app").classList; return c.contains("model") && (c.contains("sketching") || document.querySelector("#mc-pm:not([hidden]) h3")); }, null, { timeout: 20000 }); await idle(pg); };

await openFiles(pg, [fileURLToPath(new URL("../fixtures/ai/part-rows.mcadasm", import.meta.url))]);
await settle();

// ---- the rows
await twist("Bracket<1>");
let img = await snap(pg, "open");
let got = await under("Bracket<1>");
check("PR-1", JSON.stringify(got) === JSON.stringify(["Front (XZ)", "Top (XY)", "Right (YZ)", "Origin", "Extrude1", "Sketch1", "Holes", "Cut1", "Sketch2", "Half"]), "a part unfolds to its planes and its features: a used sketch under its feature, the folder, the reference plane", got, img);
await row("Extrude1").click();
await pg.waitForTimeout(250);
const bar = await pg.$$eval("#asm-cbar button", b => b.map(x => x.textContent));
img = await snap(pg, "selected");
check("PR-2", (await lit()) > 0 && JSON.stringify(bar) === JSON.stringify(["Edit feature", "Edit sketch", "Suppress"]), "a click on a feature lights its faces in the view and offers Edit feature, Edit sketch and Suppress beside the row", { lit: await lit(), bar }, img);

// ---- edit a feature and come back
let n0 = await steps();
await pg.click("#asm-cbar button >> nth=0");
await editing();
let w = await where();
img = await snap(pg, "edit-feature");
check("PR-3", w.part && w.panel.includes("Extrude1") && w.ctx, "Edit feature opens the part in its place in the assembly with that feature's panel", w, img);
await pg.fill('#mc-pm input[data-num="depth"]', "25"); await pg.keyboard.press("Tab"); await idle(pg);
await pg.click("#mc-pm .pm-ok");
await back();
img = await snap(pg, "back");
let focus = await pg.evaluate(() => document.activeElement?.querySelector?.(".ft-name")?.textContent);
check("PR-4", (await heights()).filter(h => h === 25).length === 3 && (await steps()) === n0 + 1 && focus === "Extrude1" && !(await ghosts()), "✓ comes back to the assembly: all three copies are 25 mm high, one undo step, the row keeps the keyboard, nothing of the part's surroundings is left behind", { h: await heights(), steps: (await steps()) - n0, focus }, img);
await pg.keyboard.press("Control+z"); await settle();
check("PR-5", (await heights()).filter(h => h === 10).length === 3, "Ctrl+Z in the assembly takes the edit back", await heights());

// ---- cancel, by keyboard
n0 = await steps();
await row("Extrude1").focus();
await pg.keyboard.press("Enter"); await editing();
await pg.keyboard.press("Escape");
await back();
check("PR-6", (await steps()) === n0, "Enter on a row edits it; Esc comes back with nothing changed", { d: (await steps()) - n0 });

// ---- a sketch
await row("Sketch2").dblclick(); await editing();
w = await where();
img = await snap(pg, "edit-sketch");
await pg.click("#mc-confirm .pm-ok, #mc-confirm button >> nth=0");
await back();
check("PR-7", w.sketch && (await where()).asm, "a double-click on a sketch opens it for drawing; its ✓ comes back", w, img);

// ---- suppress, rename, delete
await menu("Extrude1");
let items = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent.trim()));
img = await snap(pg, "menu");
check("PR-8", JSON.stringify(items) === JSON.stringify(["Edit feature", "Edit sketch", "Suppress", "Rename", "Delete"]), "the right-click menu of a feature", items, img);
await pg.keyboard.press("Escape");
n0 = await steps();
await menu("Cut1", "Suppress"); await settle();
let f = await part("Bracket");
check("PR-9", f.find(x => x.name === "Cut1").sup && (await steps()) === n0 + 1 && await row("Cut1").evaluate(r => r.classList.contains("sup")), "Suppress works on the spot and strikes the name out", f);
await menu("Cut1", "Unsuppress"); await settle();
await row("Extrude1").click(); await pg.keyboard.press("F2");
await pg.locator("#asm-tree input.ft-ren").fill("Base"); await pg.keyboard.press("Enter"); await settle();
check("PR-10", (await part("Bracket")).some(x => x.name === "Base") && (await part("Bracket")).every(x => !x.sup), "F2 renames a feature", await part("Bracket"));
await row("Cut1").click(); await pg.keyboard.press("Delete"); await settle();
const gone = !(await part("Bracket")).some(x => x.name === "Cut1"), toast = await pg.locator(".toast").allInnerTexts();
await pg.locator(".toast .toast-act").last().click(); await settle();
check("PR-11", gone && toast.join().includes("Cut1 deleted from Bracket") && (await part("Bracket")).some(x => x.name === "Cut1"), "Delete says what went, and its Undo brings it back", toast);

// ---- a failed feature, an imported part
const mark = await row("Pin<1>").locator(".ft-err").getAttribute("title");
await twist("Pin<1>");
img = await snap(pg, "failed");
check("PR-12", /^Fillet1: ./.test(mark ?? "") && await row("Fillet1").evaluate(r => r.classList.contains("bad") && !!r.querySelector(".ft-err")), "a failed feature is marked on its row and on its part", mark, img);
await twist("Bought<1>");
got = await under("Bought<1>");
img = await snap(pg, "imported");
check("PR-13", got.includes("Imported1") && got.includes("No features to edit"), "a part read from a file says it has no features to edit", got, img);

// ---- two sub-assemblies down
await twist("Pin<1>"); await twist("Bought<1>"); await twist("Deep<1>"); await twist("Core<1>");
got = await under("Inner<1>");
await row("Extrude1").dblclick(); await editing();
w = await where();
await pg.fill('#mc-pm input[data-num="depth"]', "18"); await pg.keyboard.press("Tab"); await idle(pg);
await pg.click("#mc-pm .pm-ok"); await back();
img = await snap(pg, "nested");
check("PR-14", got.join().includes("Deep<1>,Core<1>,Front (XZ)") && w.part_ === "Core" && (await heights()).includes(18), "a part two sub-assemblies down lists its features, and an edit reaches the assembly", { got, h: await heights() }, img);

// ---- pattern and mirrored copies
const kids = await under("Mirror1"), copy = kids[0];
await twist(copy);
await row("Base", 1).dblclick(); await editing();
w = await where();
await pg.click("#mc-pm .pm-cancel"); await back();
check("PR-15", w.part_ === "Bracket" && w.panel.includes("Base"), "a mirrored copy lists the features of the part it was made from and edits that part", { kids, w });
await twist(copy);

// ---- from the view
const at = await screenOf(pg, await pg.evaluate(() => { const v = window.__sv.viewer, i = window.__sv.asm.shownIds.findIndex(id => window.__sv.asm.doc.components[0].id === id), p = v.parts[i]; return v.toWorld(p, [-14, 6, p.data.bboxMax[2]]).toArray(); }));
await twist("Bracket<1>");
await clickAt(pg, at, { button: "right" });
await pg.waitForSelector("#asm-menu");
items = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent.trim()));
img = await snap(pg, "view-menu");
await pg.locator("#asm-menu button").filter({ hasText: /^Edit feature: Base/ }).click(); await editing();
w = await where();
await pg.click("#mc-pm .pm-cancel"); await back();
check("PR-16", w.panel.includes("Base") && items.includes("Edit sketch: Sketch1") && (await names()).includes("Base"), "a right-click on a face edits the feature that made it, and the tree unfolds to it", items.slice(0, 14), img);

const on = await screenOf(pg, await pg.evaluate(() => { const v = window.__sv.viewer, i = window.__sv.asm.shownIds.findIndex(id => id.startsWith("pat1~")), p = v.parts[i]; return v.toWorld(p, [-14, 6 + p.data.bboxMin[1] + 10, p.data.bboxMax[2]].map((x, k) => (k ? x : p.data.bboxMin[0] + 6))).toArray(); }));
await clickAt(pg, on, { button: "right" });
await pg.waitForSelector("#asm-menu", { timeout: 5000 }).catch(() => {});
items = await pg.$$eval("#asm-menu button", b => b.map(x => x.textContent.trim()));
img = await snap(pg, "copy-menu");
await pg.keyboard.press("Escape");
check("PR-19", items.includes("Open part") && items.includes("Edit feature: Base"), "a right-click on a pattern copy in the view has the same commands", items, img);

// ---- the filter, accessibility
await twist("Bracket<1>");
await pg.fill("#asm-search", "cut1"); await pg.waitForTimeout(200);
got = await names();
img = await snap(pg, "filter");
await pg.fill("#asm-search", ""); await pg.waitForTimeout(200);
check("PR-17", got.includes("Cut1") && got.includes("(f) Bracket<1>") && !got.includes("(f) Pin<1>"), "the filter finds a feature inside a folded part", got, img);
const bad = await axeOf(pg, "#tab-asm");
check("PR-18", !bad.length, "axe finds nothing serious in the tree", bad);
await finish(browser, pg);
