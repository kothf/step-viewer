// Component colour in an assembly, by hand (CC rows). Every action is a real click or key; window.__sv is only read.
// The colour window belongs to the system, so the test stands in for the person choosing in it, and only for a
// field that is on the page: the desktop app's engine opens nothing for one that is not (tests/desktop/colour.mjs
// chooses in the real window).
import { readFileSync } from "node:fs";
import { open, snap, idle, check, finish } from "./lib.mjs";

const { browser, pg } = await open("compcolor");
await pg.evaluate(() => {
  const click = HTMLInputElement.prototype.click;
  window.__pick = null;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== "color") return click.call(this);
    window.__pickerOpen = { connected: this.isConnected, from: this.value };
    if (this.isConnected && window.__pick) setTimeout(() => { this.value = window.__pick; this.dispatchEvent(new Event("input", { bubbles: true })); this.dispatchEvent(new Event("change", { bubbles: true })); }, 100);
  };
});
await pg.setInputFiles("#file-input", { name: "Two blocks.mcadasm", mimeType: "application/zip", buffer: readFileSync(new URL("../fixtures/ai/two-blocks.mcadasm", import.meta.url)) });
await pg.waitForFunction(() => window.__sv.asm.lastBuilt?.parts?.length > 1, null, { timeout: 90000 });
await idle(pg);

const settle = async () => { await pg.waitForTimeout(700); await idle(pg); };
const colours = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.color ? "#" + c.color.map(x => Math.round(x * 255).toString(16).padStart(2, "0")).join("") : null));
// what is drawn: the material's colour, or "faces" while the part's face colours are shown
const drawn = () => pg.evaluate(() => window.__sv.viewer.parts.map(p => (p.material.vertexColors ? "faces" : "#" + p.material.color.getHexString())));
const row = i => pg.locator(`#asm-tree .ft-row[data-id="${ids[i]}"]`).first();
const ids = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.id));
const pick = async (item, hex) => {
  await pg.evaluate(h => { window.__pick = h; window.__pickerOpen = null; }, hex);
  await pg.locator("#asm-menu button").filter({ hasText: item }).first().click();
  await settle();
  return pg.evaluate(() => window.__pickerOpen);
};
const undo = async () => { await pg.click('#asm-quick [data-ac="undo"]'); await settle(); };

// C lies on B in this file (it is the "stacked" case of the assembly check): out of the way first
await row(2).click({ button: "right" });
await pg.locator("#asm-menu button").filter({ hasText: /^Suppress$/ }).first().click();
await settle();
const d0 = await drawn();
await row(1).click({ button: "right" });
const o1 = await pick(/^Component colour…$/, "#d03030");
let c = await colours(), d = await drawn();
check("CC-1", !!o1?.connected && c[1] === "#d03030" && !c[0] && d[1] === "#d03030" && d[0] === d0[0], "Component colour… in the tree colours that component alone", { o1, c, d }, await snap(pg, "CC-1"));
await undo();
c = await colours(); d = await drawn();
check("CC-2", !c[1] && d[1] === d0[1], "Undo takes the colour off again", { c, d });

// from the view: a right-click on the component itself
const spot = await pg.evaluate(() => {
  const v = window.__sv.viewer, p = v.parts[1]; p.mesh.geometry.computeBoundingBox();
  const q = p.mesh.geometry.boundingBox.getCenter(p.mesh.position.clone()); p.mesh.localToWorld(q); q.project(v.camera);
  const r = v.renderer.domElement.getBoundingClientRect(); return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
});
await pg.mouse.click(spot[0], spot[1], { button: "right" });
await pg.waitForTimeout(300);
await pick(/^Component colour…$/, "#2060c0");
c = await colours();
check("CC-3", c.filter(x => x === "#2060c0").length === 1, "Component colour… from a right-click in the view", { c }, await snap(pg, "CC-3"));
await undo();

// several at once
await row(0).click(); await row(1).click({ modifiers: ["Control"] });
await row(1).click({ button: "right" });
await pick(/^Component colour \(2\)…$/, "#30a050");
c = await colours(); d = await drawn();
check("CC-4", [c, d].every(l => l[0] === "#30a050" && l[1] === "#30a050" && l[2] !== "#30a050"), "Two picked components take one colour", { c, d }, await snap(pg, "CC-4"));
await row(1).click({ button: "right" });
await pg.locator("#asm-menu button").filter({ hasText: /^Reset colour$/ }).first().click(); await settle();
c = await colours();
check("CC-5", c.every(x => !x), "Reset colour takes both off", { c });
await undo(); await undo();
c = await colours();
check("CC-6", c.every(x => !x), "Each was one undo step", { c });

// the colour window cancelled: nothing changes, and the next pick works
await pg.keyboard.press("Escape");
await row(1).click(); await row(1).click({ button: "right" });
await pick(/^Component colour…$/, null);
const left = await pg.$$eval(".colour-pick", e => e.length);
await row(1).click({ button: "right" });
await pick(/^Component colour…$/, "#c08020");
c = await colours();
const after = await pg.$$eval(".colour-pick", e => e.length);
check("CC-7", left === 1 && after === 0 && c[1] === "#c08020", "After a cancelled choice the next one works and leaves nothing on the page", { left, after, c });
await row(1).click({ button: "right" });
const o8 = await pick(/^Component colour…$/, "#c08021");
check("CC-8", o8?.from === "#c08020", "The window opens at the component's current colour", o8);

// the Properties panel of a clicked component keeps its colour too
// (a press on a floating one starts a drag, so it is fixed first)
await row(1).click({ button: "right" });
await pg.locator("#asm-menu button").filter({ hasText: /^Fix$/ }).first().click();
await settle();
await pg.mouse.click(spot[0], spot[1]);
await settle();
const field = pg.locator("#p-color");
const there = await field.count();
if (there) { await field.fill("#7030a0"); await settle(); }
c = await colours(); d = await drawn();
const k = c.indexOf("#7030a0");
check("CC-9", there === 1 && k >= 0 && d[k] === "#7030a0", "A colour set in Properties is the component's and stays after the rebuild", { there, c, d }, await snap(pg, "CC-9"));
await pg.locator("#p-color").count() || await pg.mouse.click(spot[0], spot[1]);
await pg.waitForTimeout(300);
await pg.click("#p-reset");
await settle();
c = await colours(); d = await drawn();
check("CC-10", !c[1] && d[1] === d0[1], "Reset look takes the component's colour off", { c, d });
await finish(browser, pg);
