// The assembly around a part edited in context (FR-ASM-030): every step is a click on the packaged app.
// Fixture tests/fixtures/ai/board-box.mcadasm (a board with parts in a box).
// CL-1 Edit in context from the board's right-click menu: the return bar offers Assembly: See-through / Solid / Off;
// CL-2 the display style buttons change the assembly too: Hidden lines removed draws only its edges (no faces
//      over the part), Wireframe edges only, X-ray faint faces, Shaded with edges back;
// CL-3 Solid draws it opaque, Off hides it and it cannot be picked, See-through brings it back;
// CL-4 Section view cuts the assembly with the part (its faces and edges take the clipping planes);
// CL-5 the radios move with the arrow keys and keep the focus.
import { resolve } from "node:path";
import { open, snap, check, finish, idle, openFiles } from "./lib.mjs";

const { browser, pg } = await open("ctxlook");
const st = () => pg.evaluate(() => window.__sv.modeller.ctxState());

await openFiles(pg, [resolve("tests/fixtures/ai/board-box.mcadasm")]);
await pg.waitForFunction(() => window.__sv.asm.active && !window.__sv.asm.building, null, { timeout: 120000 });
await idle(pg);

// CL-1
const row = pg.locator("#asm-tree .ft-row").filter({ hasText: /\) Board$/ }).first();
await row.click({ button: "right" });
await pg.locator(".mc-menu button, [role=menu] button").filter({ hasText: "Edit in context" }).first().click();
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("model") && document.querySelector("#mc-ret .mc-ctxlook"), null, { timeout: 120000 });
await idle(pg);
const labels = await pg.evaluate(() => [...document.querySelectorAll("#mc-ret .mc-ctxlook label")].map(l => l.textContent.trim()));
const s1 = await st();
check("CL-1", labels.join() === "See-through,Solid,Off" && s1.look === "see" && s1.shown && s1.faces?.opacity < 1,
  "Edit in context shows the look choice, See-through first", { labels, s1 }, await snap(pg, "context"));

// CL-2
const modes = {};
for (const m of ["hlr", "wireframe", "xray", "shadedEdges"]) {
  await pg.click('#hud [data-hud="style"]'); await pg.click(`#hud-style [data-mode="${m}"]`);
  await pg.waitForTimeout(150);
  modes[m] = { ...(await st()), img: await snap(pg, m) };
}
check("CL-2", modes.hlr.faces.colorWrite === false && modes.hlr.edges.visible && !modes.wireframe.faces.visible && modes.wireframe.edges.visible
  && modes.xray.faces.opacity < 0.2 && modes.shadedEdges.faces.colorWrite && modes.shadedEdges.edges.visible,
  "the display style buttons change the assembly around the part", modes, modes.hlr.img);

// CL-3
const looks = {};
for (const v of ["solid", "hidden", "see"]) {
  await pg.click(`#mc-ret input[name="mc-ctxlook"][value="${v}"]`);
  await pg.waitForTimeout(150);
  looks[v] = { ...(await st()), img: await snap(pg, `look-${v}`) };
}
check("CL-3", looks.solid.faces.opacity === 1 && looks.solid.faces.depthWrite && looks.hidden.shown === false && !looks.hidden.pickable
  && looks.see.shown && looks.see.faces.opacity < 1, "Solid, Off and See-through change the assembly", looks, looks.solid.img);

// CL-4
await pg.click('#hud [data-hud="section"]');
await pg.waitForTimeout(300);
const s4 = await st();
check("CL-4", s4.faces.clip > 0 && s4.edges.clip > 0, "Section view cuts the assembly too", s4, await snap(pg, "section"));
await pg.click('#hud [data-hud="section"]');

// CL-5
await pg.focus('#mc-ret input[name="mc-ctxlook"]:checked');
await pg.keyboard.press("ArrowRight");
await pg.waitForTimeout(150);
const s5 = await st(), f5 = await pg.evaluate(() => document.activeElement?.value ?? "");
check("CL-5", s5.look === "solid" && f5 === "solid", "the arrow keys move the choice and keep the focus", { s5, f5 }, await snap(pg, "keys"));

await finish(browser, pg);
