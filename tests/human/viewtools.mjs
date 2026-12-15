// View commands on the drawing command bar (1.985.0): Crop, Break ▾, Broken-out section, Alternate position,
// Alignment ▾, Delete view on the View Layout tab and Space dimensions on the Annotation tab, used by hand on a
// real drawing of the Plate (tests/human/drwpart.mjs, saved in HT_MODELS). Rows VT-1..VT-10.
import { open, snap, check, finish, idle, openFiles } from "./lib.mjs";
import { makePlate } from "./drwpart.mjs";
import { existsSync } from "node:fs";
const MODELS = process.env.HT_MODELS || "/mnt/project-files/tests/drw";
const { browser, pg } = await open("viewtools");
if (existsSync(`${MODELS}/Plate.mcadprt`)) await openFiles(pg, [`${MODELS}/Plate.mcadprt`]);
else await makePlate(pg);
await idle(pg);
await pg.click("#new-more");
await pg.click("#new-drawing");
await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 });

const sp = (x, y) => pg.evaluate(([x, y]) => window.__sv.drw.sheetPt(x, y), [x, y]);
const views = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__sv.drw.doc().sheets[0].views)));
const pl = id => pg.evaluate(id => { const p = window.__sv.drw.placement(id); return p && { x: p.x, y: p.y, s: p.s, box: p.box }; }, id);
/** Screen point of view point (u, v), as shares of the view's box (0..1 from the lower left). */
const at = async (id, fu, fv) => { const p = await pl(id); const u = p.box[0] + fu * (p.box[2] - p.box[0]), v = p.box[1] + fv * (p.box[3] - p.box[1]);
  return sp(p.x + (u - (p.box[0] + p.box[2]) / 2) * p.s, p.y + (v - (p.box[1] + p.box[3]) / 2) * p.s); };
const click = async xy => { await pg.mouse.move(xy[0] - 3, xy[1] - 2); await pg.mouse.move(...xy); await pg.mouse.click(...xy); await pg.waitForTimeout(250); };
const tab = name => pg.click(`#drw [data-ctab="${name}"]`);
const btn = a => `#drw .drw-cmds [data-a="${a}"]`;
const state = () => pg.evaluate(() => {
  const s = {};
  for (const b of document.querySelectorAll("#drw .drw-cmds [data-vt]")) s[b.dataset.a] = b.getAttribute("aria-disabled") === "true" ? b.dataset.why : "on";
  return s;
});
const toasts = () => pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent).join(" | "));
const panel = () => pg.evaluate(() => document.querySelector("#drw .drw-props")?.innerText ?? "");
const mode = () => pg.evaluate(() => window.__sv.drw.mode());

await tab("layout");
await pg.click(btn("std3"));
await pg.waitForFunction(() => window.__sv.drw.ready(), null, { timeout: 180000 });
await pg.waitForTimeout(500);
const vs0 = await views();
const front = vs0[0].id, side = vs0.find(v => v.parent === front)?.id;

// VT-1: with no view selected every view command is greyed and says why on hover and on a click.
// Standard 3 views leaves the first view selected: click empty paper first.
await click(await sp(30, 260));
await pg.keyboard.press("Escape");
const s1 = await state();
await pg.hover(btn("crop"));
const tip = await pg.waitForSelector("#cm-tip", { timeout: 3000 }).then(e => e.textContent()).catch(() => "");
const img1 = await snap(pg, "nothing-selected-tooltip");
await pg.click(btn("crop"), { force: true });
const t1 = await toasts(), m1 = await mode();
const p1 = await panel();
check("VT-1", Object.values(s1).every(w => w === "Select a view on the sheet first.") && /Unavailable: Select a view/.test(tip) && /Select a view on the sheet first/.test(t1) && m1 === "none"
  && !/Vertical break|Broken-out section|Delete view/.test(p1),
  "nothing selected: the view commands are greyed, the tooltip and a click say to select a view; the side panel has no copies", { s1, tip, t1, m1 }, img1);

// VT-2: select the front view by a click on it: crop, break, broken-out and delete come on; the rest say why not.
await click(await at(front, 0.5, 0.5));
const s2 = await state();
const img2 = await snap(pg, "front-selected");
check("VT-2", s2.crop === "on" && s2.break === "on" && s2.brokenout === "on" && s2.del === "on" && /assembly/.test(s2.altpos) && /made from another view/.test(s2.valign) && /no horizontal or vertical dimensions/.test(s2.dspace),
  "a model view selected: Crop, Break, Broken-out section and Delete view are on; Alternate position, Alignment and Space dimensions say why not", s2, img2);

// VT-3: Crop: two corners round the left half; the side panel shows the state with Remove crop.
await pg.click(btn("crop"));
const m3 = await mode();
await click(await at(front, 0.05, 0.1));
await click(await at(front, 0.55, 0.9));
await pg.waitForTimeout(600);
const v3 = (await views()).find(v => v.id === front), p3 = await panel();
const img3 = await snap(pg, "cropped");
check("VT-3", m3 !== "none" && !!v3.crop && /Cropped/.test(p3) && /Remove crop/.test(p3), "Crop from the bar crops the selected view; the panel says Cropped with Remove crop", { m3, crop: v3.crop }, img3);
await pg.click('#drw .drw-props [data-a="uncrop"]');
await pg.waitForTimeout(500);
const v3b = (await views()).find(v => v.id === front);
check("VT-3b", !v3b.crop, "Remove crop in the panel takes the crop off", { crop: v3b.crop ?? null });

// VT-4: Break ▾ Vertical break: two clicks leave out the middle; the panel says 1 break with Remove breaks.
await click(await at(front, 0.5, 0.5));
await pg.click(btn("break"));
const menu4 = await pg.evaluate(() => [...document.querySelectorAll("#drw .drw-cmds .drw-menu")].filter(m => m.offsetHeight > 0).map(m => m.innerText.replace(/\s+/g, " ")).join("|"));
const img4a = await snap(pg, "break-menu");
await pg.click(btn("vbreak"));
await click(await at(front, 0.35, 0.5));
await click(await at(front, 0.65, 0.5));
await pg.waitForTimeout(600);
const v4 = (await views()).find(v => v.id === front), p4 = await panel();
const img4 = await snap(pg, "vertical-break");
check("VT-4", /Vertical break/.test(menu4) && /Horizontal break/.test(menu4) && v4.breaks?.length === 1 && /1 break/.test(p4) && /Remove breaks/.test(p4),
  "Break ▾ shows Vertical and Horizontal break; a vertical break leaves out the band; the panel shows 1 break and Remove breaks", { menu4, breaks: v4.breaks }, img4a, img4);

// VT-5: a horizontal break as well: two breaks in the panel.
await pg.click(btn("break"));
await pg.click(btn("hbreak"));
await click(await at(front, 0.2, 0.3));
await click(await at(front, 0.2, 0.7));
await pg.waitForTimeout(600);
const v5 = (await views()).find(v => v.id === front), p5 = await panel();
const img5 = await snap(pg, "two-breaks");
check("VT-5", v5.breaks?.length === 2 && /2 breaks/.test(p5), "Break ▾ Horizontal break adds a second break; the panel counts 2 breaks", { breaks: v5.breaks }, img5);
await pg.click('#drw .drw-props [data-a="unbreak"]');
await pg.waitForTimeout(500);

// VT-6: Broken-out section on the projected view: outline, Enter; the panel shows its depth and Remove.
await click(await at(side, 0.5, 0.5));
await pg.click(btn("brokenout"));
for (const [u, v] of [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]]) await click(await at(side, u, v));
await pg.keyboard.press("Enter");
await pg.waitForFunction(id => window.__sv.drw.proj(id)?.cut?.length > 0, side, { timeout: 90000 }).catch(() => {});
await pg.waitForTimeout(600);
const v6 = (await views()).find(v => v.id === side), p6 = await panel();
const d6 = await pg.evaluate(() => document.querySelector('#drw .drw-props [data-v="bdepth"]')?.value ?? null);
const img6 = await snap(pg, "broken-out");
check("VT-6", !!v6.broken && d6 != null && /Remove/.test(p6), "Broken-out section from the bar cuts the outlined area; the panel keeps its depth and Remove", { broken: !!v6.broken, d6 }, img6);

// VT-7: Alignment ▾ on the projected view: Break alignment frees it, then the menu offers only Default alignment.
const s7 = await state();
await pg.click(btn("valign"));
const img7a = await snap(pg, "alignment-menu");
const items7 = await pg.evaluate(() => ["unalign", "align"].map(a => document.querySelector(`#drw .drw-cmds .drw-menu [data-a="${a}"]`).getAttribute("aria-disabled")));
await pg.click(btn("unalign"));
await pg.waitForTimeout(400);
const f7 = (await views()).find(v => v.id === side).free;
await pg.click(btn("valign"));
const items7b = await pg.evaluate(() => ["unalign", "align"].map(a => document.querySelector(`#drw .drw-cmds .drw-menu [data-a="${a}"]`).getAttribute("aria-disabled")));
await pg.click(btn("align"));
await pg.waitForTimeout(400);
const f7b = (await views()).find(v => v.id === side).free ?? null;
check("VT-7", s7.valign === "on" && items7[0] === null && items7[1] === "true" && f7 === true && items7b[0] === "true" && items7b[1] === null && f7b === null,
  "a projected view: Alignment ▾ offers Break alignment, then only Default alignment, which lines it up again", { s7: s7.valign, items7, items7b, f7, f7b }, img7a);

// VT-8: Space dimensions on the Annotation tab: off without dimensions, saying why.
await tab("annot");
const s8 = await state();
await pg.hover(btn("dspace"));
const tip8 = await pg.waitForSelector("#cm-tip", { timeout: 3000 }).then(e => e.textContent()).catch(() => "");
const img8 = await snap(pg, "space-dims-off");
check("VT-8", /no horizontal or vertical dimensions/.test(s8.dspace) && /Unavailable/.test(tip8), "Space dimensions sits on the Annotation tab and says why it is off", { s8: s8.dspace, tip8 }, img8);

// VT-9: Delete view from the bar takes the selected view off; Ctrl+Z brings it back.
await tab("layout");
const n9 = (await views()).length;
const det = (await views()).find(v => !(v.parent) && v.id !== front) ?? (await views()).at(-1);
await click(await at(det.id, 0.5, 0.5));
pg.once("dialog", d => d.accept());
await pg.click(btn("del"));
await pg.waitForTimeout(300);
if (await pg.isVisible("#confirm[open]")) await pg.click("#confirm[open] [data-a=ok]");
await pg.waitForTimeout(500);
const n9b = (await views()).length;
const img9 = await snap(pg, "view-deleted");
await pg.keyboard.press("Control+z");
await pg.waitForTimeout(600);
const n9c = (await views()).length;
check("VT-9", n9b < n9 && n9c === n9, "Delete view on the bar deletes the selected view; Ctrl+Z brings it back", { n9, n9b, n9c }, img9);

// VT-10: the View Layout tab fits one row at 1440 px and, icons only, at 1100 px.
const fit = () => pg.evaluate(() => { const bs = [...document.querySelectorAll("#drw .drw-cmds .drw-cb")].filter(b => b.offsetWidth > 0), c = document.querySelector("#drw .drw-cmds");
  return { n: bs.length, rows: new Set(bs.map(b => Math.round(b.getBoundingClientRect().top))).size, fits: c.scrollWidth <= c.clientWidth + 1 }; });
const w1 = await fit();
const img10 = await snap(pg, "layout-tab-1440");
await pg.setViewportSize({ width: 1100, height: 800 });
await pg.waitForTimeout(400);
const w2 = await fit();
const img10b = await snap(pg, "layout-tab-1100");
await pg.setViewportSize({ width: 1440, height: 900 });
check("VT-10", w1.rows === 1 && w1.fits && w2.rows === 1 && w2.fits, "the View Layout tab stays one row without scrolling at 1440 and 1100 px", { w1, w2 }, img10, img10b);

await finish(browser, pg);
const bad = (await import("./lib.mjs")).results.filter(r => !r.ok);
console.log(bad.length ? `${bad.length} failed` : "all passed");
