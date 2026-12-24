// A part's face, feature and body colours seen in an assembly, by hand (PC rows). Every action is a real click or
// key; window.__sv is only read. The system's colour window is stood in for, as in compcolor.mjs.
import { readFileSync } from "node:fs";
import { open, snap, idle, check, finish } from "./lib.mjs";

const { browser, pg } = await open("partcolours");
const standIn = p => p.evaluate(() => {
  const click = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type !== "color") return click.call(this);
    if (this.isConnected && window.__pick) setTimeout(() => { this.value = window.__pick; this.dispatchEvent(new Event("change", { bubbles: true })); }, 100);
  };
});
await standIn(pg);
const load = async (name, buffer) => {
  await pg.setInputFiles("#file-input", { name, mimeType: "application/zip", buffer });
  await pg.waitForFunction(() => window.__sv.viewer.parts.length > 1, null, { timeout: 90000 });
  await idle(pg);
};
await load("Two blocks.mcadasm", readFileSync(new URL("../fixtures/ai/two-blocks.mcadasm", import.meta.url)));
const settle = async () => { await pg.waitForTimeout(800); await idle(pg); };
const ids = await pg.evaluate(() => window.__sv.asm.doc.components.map(c => c.id));
const row = i => pg.locator(`#asm-tree .ft-row[data-id="${ids[i]}"]`).first();
const item = async (menu, re, hex) => {
  await pg.evaluate(h => { window.__pick = h; }, hex);
  await pg.locator(`${menu} button`).filter({ hasText: re }).first().click();
  await settle();
};
// a point on the screen on the face of part i whose normal is n, near one end of it (A and B overlap)
const spot = (i, n, end = 0) => pg.evaluate(([i, n, end]) => {
  const v = window.__sv.viewer, p = v.parts[i], f = p.data.faces.find(f => f.normal && f.normal.every((x, k) => Math.abs(x - n[k]) < 1e-3));
  const c = f.center.slice(); if (n[0] === 0) c[0] += end;
  const q = v.toWorld(p, c).clone().project(v.camera), r = v.renderer.domElement.getBoundingClientRect();
  return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
}, [i, n, end]);
// the colour on screen there, from a screenshot
const pixel = async at => {
  await pg.mouse.move(5, 5); await pg.waitForTimeout(250);
  const png = (await pg.screenshot({ clip: { x: Math.round(at[0]) + 6, y: Math.round(at[1]) + 4, width: 1, height: 1 } })).toString("base64");
  return pg.evaluate(async b => {
    const im = await createImageBitmap(await (await fetch("data:image/png;base64," + b)).blob()), c = new OffscreenCanvas(1, 1).getContext("2d");
    c.drawImage(im, 0, 0); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
  }, png);
};
const near = (a, b, tol = 14) => a.every((x, i) => Math.abs(x - b[i]) <= tol);
const mostly = (c, k) => c.every((x, i) => i === k || c[k] > x + 40);

await row(2).click({ button: "right" }); await item("#asm-menu", /^Suppress$/, null);
await row(1).click(); await pg.keyboard.press("Escape");
const top0 = await spot(0, [0, 0, 1], -10);
const plain = await pixel(top0);

// colours given in the part
await row(0).click({ button: "right" }); await item("#asm-menu", /^Open part$/, null);
await pg.waitForFunction(() => window.__sv.modeller.active && window.__sv.viewer.parts.length === 1, null, { timeout: 60000 });
await settle();
let at = await spot(0, [0, 0, 1]);
const side = await spot(0, [0, -1, 0]);
const base = await pixel(side);
await pg.mouse.click(at[0], at[1], { button: "right" }); await item("#mc-menu", /^Face colour…$/, "#d03030");
const partTop = await pixel(at), partSide = await pixel(side);
check("PC-1", mostly(partTop, 0) && near(partSide, base, 4), "Face colour… in the part colours that face; the others stay exactly as they were", { partTop, base, partSide }, await snap(pg, "PC-1"));
await pg.mouse.click(side[0], side[1], { button: "right" }); await item("#mc-menu", /^Feature colour…$/, "#2060c0");
const partSide2 = await pixel(side);
await pg.locator("#mc-ret button").filter({ hasText: /Return/ }).first().click();
await pg.waitForFunction(() => window.__sv.asm.active && window.__sv.viewer.parts.length > 1, null, { timeout: 60000 });
await settle();
at = await spot(0, [0, 0, 1], -10);
let s0 = await spot(0, [0, -1, 0], -10), t1 = await spot(1, [0, 0, 1], 10);
let a = { top: await pixel(at), side: await pixel(s0), other: await pixel(t1) };
check("PC-2", mostly(a.top, 0) && mostly(a.side, 2) && mostly(a.other, 0), "Back in the assembly every component of the part shows its face and feature colours", { plain, partSide2, a }, await snap(pg, "PC-2"));

// a component's colour covers them; the same red as the face's looks the same
await row(0).click({ button: "right" }); await item("#asm-menu", /^Component colour…$/, "#d03030");
await pg.keyboard.press("Escape");
const b = { top: await pixel(at), side: await pixel(s0), other: await pixel(t1) };
check("PC-3", near(b.top, a.top) && mostly(b.side, 0) && mostly(b.other, 0), "Component colour… covers them all on that component alone, and one red looks the same on a face and a component", { a, b }, await snap(pg, "PC-3"));
const saved = Buffer.from(await pg.evaluate(async () => [...await window.__sv.asm.bytes()]));
await row(0).click({ button: "right" }); await item("#asm-menu", /^Reset colour$/, null);
await pg.keyboard.press("Escape");
const c = { top: await pixel(at), side: await pixel(s0) };
check("PC-4", near(c.top, a.top, 4) && near(c.side, a.side, 4), "Reset colour brings the part's own colours back", { a, c }, await snap(pg, "PC-4"));

// saved and opened lightweight: from the meshes in the file, before the parts are built
await pg.goto(pg.url().replace(/#.*$/, "") + "&light");
await pg.waitForFunction(() => window.__sv); await standIn(pg);
await load("Coloured.mcadasm", saved);
const light = await pg.evaluate(() => window.__sv.asm.isLight);
at = await spotLight(0, -10); t1 = await spotLight(1, 10);
const e = { covered: await pixel(at), other: await pixel(t1) };
check("PC-5", light && mostly(e.covered, 0) && mostly(e.other, 0), "Opened lightweight, both are drawn as saved", { light, e }, await snap(pg, "PC-5"));
await finish(browser, pg);

// a kept mesh has no faces: the middle of the box's top instead
function spotLight(i, dx) {
  return pg.evaluate(([i, dx]) => {
    const v = window.__sv.viewer, p = v.parts[i], lo = p.data.bboxMin, hi = p.data.bboxMax;
    const q = v.toWorld(p, [(lo[0] + hi[0]) / 2 + dx, (lo[1] + hi[1]) / 2, hi[2]]).clone().project(v.camera), r = v.renderer.domElement.getBoundingClientRect();
    return [r.left + (q.x + 1) / 2 * r.width, r.top + (1 - q.y) / 2 * r.height];
  }, [i, dx]);
}
