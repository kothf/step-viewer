// Insert component from the documents open in other tabs: a part, a STEP file, an assembly, and the ones that cannot go in.
import { open, idle, openFiles, snap, check, finish, cmd } from "./lib.mjs";
import { makePart } from "./mates.mjs";
import { resolve } from "node:path";

const STEP = resolve("node_modules/occt-import-js/test/testfiles/cube-units/cube-mm.step");
const STL = process.env.HT_STL;
const { browser, pg } = await open("insertopen");
let choosers = 0;
pg.on("filechooser", () => choosers++);
const file = async f => { await pg.click("#file-btn"); await pg.click(`#file-menu [data-f="${f}"]`); await pg.waitForTimeout(1000); await idle(pg); };
const rows = () => pg.$$eval("#asm-menu button, #mc-menu:not([hidden]) button", b => b.map(x => ({ text: x.innerText.replace(/\s+/g, " ").trim(), off: x.getAttribute("aria-disabled") === "true" })));
const insert = async () => { await pg.click('#asm-tools [data-ac="insert"]'); await pg.waitForTimeout(300); return rows(); };
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.name));
const pick = async re => { await pg.getByRole("menuitem", { name: re }).click(); await pg.waitForTimeout(2500); await idle(pg); };

await file("new-asm");
await insert();
check("IO-1", choosers === 1, "Nothing else open: Insert asks for a file at once", `${choosers} dialog`);

await openFiles(pg, STL ? [STEP] : [STEP]);
await pg.waitForTimeout(2500);
if (STL) { await openFiles(pg, [STL]); await pg.waitForTimeout(1500); }
await makePart(pg, { r: 10, depth: 20 });
await file("new-part");
await file("new-asm");
let r = await insert();
await snap(pg, "menu");
check("IO-2", r.some(x => /.*(cube|\.st).*/i.test(x.text) && !x.off), "An open STEP file is offered", r.map(x => x.text).join(" | "));
check("IO-3", r.filter(x => x.off).some(x => /the part is empty/.test(x.text)) && r.some(x => /the assembly is empty/.test(x.text) && x.off), "Empty documents are off and say why", "");
if (STL) check("IO-4", r.some(x => x.off && /a mesh/.test(x.text)), "An open mesh is off and says what to do", "");
const c0 = choosers;
await pg.getByRole("menuitem", { name: /\.(step|stp)/i }).click();
await pg.waitForTimeout(3000); await idle(pg);
await insert();
await pick(/^Part1/);
let names = await comps();
await snap(pg, "inserted");
check("IO-5", names.length === 2 && choosers === c0, "The STEP file and the open part become components, with no file dialog", names.join(", "));
const shown = await pg.evaluate(() => window.__sv.viewer.parts.length);
check("IO-6", shown === 2, "Both are on screen", `${shown} bodies`);

// The assembly with two components goes into a new one; the new one cannot go into itself through it.
await file("new-asm");
r = await insert();
await pick(/^Assembly2/);
names = await comps();
check("IO-7", names.length === 1 && (await pg.evaluate(() => window.__sv.viewer.parts.length)) === 2, "An open assembly goes in as a sub-assembly", names.join(", "));
const tab = pg.locator("#doc-tabs .dt-b", { hasText: "Assembly2" });
await tab.click();
await pg.waitForTimeout(1500); await idle(pg);
r = await insert();
check("IO-8", r.some(x => x.off && /it contains this assembly/.test(x.text)), "The assembly holding this one is off", r.map(x => x.text).join(" | "));
await pg.locator("#asm-menu button[aria-disabled=true]").first().click({ force: true });
check("IO-9", await pg.isVisible("#asm-menu"), "A click on a row that is off does nothing", "");
await pg.keyboard.press("Escape");

// Replace component offers the same list.
await pg.locator("#asm-tree .ft-row", { hasText: "Part1<1>" }).first().click({ button: "right" });
await pg.getByRole("menuitem", { name: "Replace component…" }).click();
await pg.waitForTimeout(300);
r = await rows();
check("IO-10", r.some(x => /\.(step|stp)/i.test(x.text)), "Replace component offers the open documents too", r.map(x => x.text).join(" | "));
await pg.getByRole("menuitem", { name: /\.(step|stp)/i }).click();
await pg.waitForTimeout(3000); await idle(pg);
names = await comps();
check("IO-11", names.length === 2 && !names.some(n => /^Part1/.test(n)), "The part is replaced by the open STEP file", names.join(", "));

// Insert part in a part.
await file("new-part");
await cmd(pg, "Insert part");
await pg.waitForTimeout(400);
r = await rows();
await snap(pg, "insert body");
check("IO-12", r.some(x => /^Part1/.test(x.text)), "Insert part offers the open documents too", r.map(x => x.text).join(" | "));
await pg.getByRole("menuitem", { name: /^Part1/ }).click();
await pg.waitForFunction(() => window.__sv.model.mode().draft?.type === "import", null, { timeout: 60000 }); await idle(pg);
await pg.click("#mc-ok"); await idle(pg);
const vol = await pg.evaluate(() => window.__sv.modeller.doc.features.map(f => f.type).join());
check("IO-13", /import/.test(vol), "The open part's body is in the new part", vol);
await finish(browser, pg);
