// Functional tests, PCB view (docs/functional-tests.md section O): the synthetic board in tests/fixtures/pcb opened by
// the file picker, every result read from the readout and the measurements list after real clicks on the board.
// Hand values come from the Gerber/drill text: pads Ø1.6 at (10, 10) and (12.54, 10), a 2 × 1.2 pad at (20, 10),
// a 0.25 track from (15, 15) to (25, 15) then a 90° arc of radius 2 to (27, 17), a 2 × 2 region at (2..4, 17..19).
import { readdirSync } from "node:fs";
import { open, snap, check, finish, clickAt, openFiles } from "./lib.mjs";
const FX = new URL("../fixtures/pcb", import.meta.url).pathname;
const { browser, pg } = await open("funcpcb");
await openFiles(pg, readdirSync(FX).map(f => `${FX}/${f}`));
await pg.waitForSelector("#app.gerber", { timeout: 30000 });
await pg.waitForTimeout(800);
await pg.selectOption("#g-units", "mm");
await pg.selectOption("#g-decimals", "3");
// board mm -> page px: the view's own mapping (read only) plus the overlay's place on the page
const at = (x, y) => pg.evaluate(([x, y]) => { const r = document.querySelector("#g-overlay").getBoundingClientRect(), s = window.__sv.gerber.toScreen(x, y); return [r.left + s[0], r.top + s[1]]; }, [x, y]);
const readout = () => pg.evaluate(() => { const b = document.querySelector("#g-readout"); return b.hidden ? null : { title: b.querySelector(".ttl span")?.textContent, val: b.querySelector(".val")?.textContent.trim(), rows: Object.fromEntries([...b.querySelectorAll(".det > div")].map(d => { const t = d.textContent; const i = t.indexOf(": "); return [t.slice(0, i), t.slice(i + 2)]; })) }; });
const esc = async () => { await pg.locator("#g-overlay").focus(); await pg.keyboard.press("Escape"); await pg.keyboard.press("Escape"); await pg.waitForTimeout(150); };
const tool = async k => { await pg.click(`[data-gtool="${k}"]`); await pg.waitForTimeout(150); };
const pick = async (x, y) => { await clickAt(pg, await at(x, y)); await pg.waitForTimeout(250); };
const zoom = async (x, y, n) => { const p = await at(x, y); await pg.mouse.move(p[0], p[1]); for (let i = 0; i < n; i++) { await pg.mouse.wheel(0, -300); await pg.waitForTimeout(60); } await pg.waitForTimeout(300); };
const near = (s, v, tol = 1e-3) => s != null && Math.abs(parseFloat(String(s).replace(/[^\d.\-]/g, "")) - v) <= tol;

await pg.click('[data-gview="fit"], button:has-text("Fit")').catch(() => {});
await pg.waitForTimeout(400);
const eye = async label => { await pg.locator("#g-layers .g-layer", { hasText: label }).locator(".eye").click(); await pg.waitForTimeout(250); };
const lastVal = () => pg.evaluate(() => [...document.querySelectorAll("#g-m-list .m-item .val")].map(e => e.textContent).at(-1) ?? null);

// O-hole: with the drill layers shown (on top) a click on a pad's centre takes the plated hole: Ø0.800, tool T1, PTH;
// a second hole gives pitch 2.540 and the gap between the holes 2.54 − 0.8 = 1.740.
await tool("smart");
await pick(10, 10);
const h1 = await readout();
await pick(12.54, 10);
const h2 = await readout();
check("O-hole", h1?.title === "Drill hole" && h1.val === "Ø0.800 mm" && /Plated/.test(h1.rows.Plating ?? "") && /Pitch/.test(h2?.title ?? "") && near(h2.val, 2.54) && near(h2.rows.Clearance, 1.74),
  "Drill holes on top: Ø0.800 plated hole, then pitch 2.540 and gap 1.740 between two holes", { h1, h2 }, await snap(pg, "holes"));
await esc();

// O-slot: the routed slot from (5, 10) to (7, 10), Ø1.0: length 2 + 1 = 3.000 outside, or 2.000 centre to centre.
await pick(6, 10);
const sl = await readout();
check("O-slot", sl && /slot/i.test(sl.title) && (near(sl.rows.Length, 2) || near(sl.rows.Length, 3)), "The routed slot Ø1.000 from X5 to X7 reads its length", sl, await snap(pg, "slot"));
await esc();
await eye("Drill (PTH)"); await eye("Drill (NPTH)");

// O-pad: drills hidden: one click on a round pad: its size and its net / pin from the X2 attributes.
await pick(10, 10);
const r1 = await readout();
check("O-pad", r1?.title === "Pad" && r1.val === "Ø1.600 mm" && r1.rows.Net === "GND" && r1.rows.Pin === "J1 1", "One click on a round pad: Ø1.600 mm, net GND, pin J1 1", r1, await snap(pg, "pad"));

// O-pitch: a second pad: centre distance 2.540, edge gap 2.54 − 1.6 = 0.940.
await pick(12.54, 10);
const r2 = await readout();
check("O-pitch", /Pitch/.test(r2?.title ?? "") && near(r2.val, 2.54) && near(r2.rows.Clearance, 0.94), "Second pad: pitch 2.540 mm, clearance 2.54 − 1.6 = 0.940 mm", r2, await snap(pg, "pitch"));
await esc();

// O-track: a straight track: length 25 − 15 = 10.000.
await pick(20, 15);
const r3 = await readout();
check("O-track", near(r3?.rows?.Length, 10), "A straight track reads 10.000 mm long", r3, await snap(pg, "track"));
await esc();

// O-arc: the arc: width 0.25, radius 2, sweep 90°.
await pick(25 + 2 * Math.SQRT1_2, 17 - 2 * Math.SQRT1_2);
const r4 = await readout();
check("O-arc", r4?.val === "w 0.250 mm" && near(r4.rows.Radius, 2) && near(r4.rows.Sweep, 90, 1e-2), "The arc track: width 0.250, radius 2.000, sweep 90°", r4, await snap(pg, "arc"));
await esc();

// O-region: the copper region 2 × 2 = 4.000 mm².
await pick(2.2, 17.2);
const r5 = await readout();
check("O-region", near(r5?.val, 4), "The 2 × 2 copper region reads 4.000 mm²", r5, await snap(pg, "region"));
await esc();

// O-clear: Clearance between the 2 × 1.2 pad (top edge y 10.6) and the track above (lower edge y 14.875): 4.275.
await tool("clearance");
await pick(20, 10);
await pick(20, 15);
const cl = await lastVal();
check("O-clear", near(cl, 15 - 0.125 - 10.6), "Clearance between the rectangular pad and the track above: 15 − 0.125 − 10.6 = 4.275 mm", { cl }, await snap(pg, "clearance"));
await esc();

// O-dist: Point–point from pad centre (10, 10) to pad centre (20, 10), snapped: 10.000.
await tool("distance");
await pick(10, 10);
await pick(20, 10);
const d = await lastVal();
check("O-dist", near(d, 10), "Point–point between the two pad centres snaps to 10.000 mm", { d }, await snap(pg, "distance"));
await esc();

// O-area: Area through the region's four corners: 2 × 2 = 4 mm².
await tool("area");
for (const [x, y] of [[2, 17], [4, 17], [4, 19], [2, 19]]) await pick(x, y);
await pg.locator("#g-overlay").focus(); await pg.keyboard.press("Enter"); await pg.waitForTimeout(300);
const ar = await lastVal();
check("O-area", near(ar, 4, 0.05), "Area through the region's four corners (snapped) = 4.000 mm²", { ar }, await snap(pg, "area"));

// O-stats: the board's statistics: 5 holes in 3 sizes, smallest Ø0.8, narrowest track 0.25.
const st = await pg.evaluate(() => { const e = [...document.querySelectorAll("#g-stats > span")].map(x => x.textContent); const o = {}; for (let i = 0; i < e.length; i += 2) o[e[i]] = e[i + 1]; return o; });
check("O-stats", /^5 \(3 /.test(st.Holes ?? "") && near(st["Smallest hole"], 0.8) && near(st["Narrowest track"], 0.25), "Statistics: 5 holes in 3 sizes (2 × Ø0.8, slot and Ø1.0 plated, Ø3.175 unplated), smallest hole 0.800, narrowest track 0.250", st);
await finish(browser, pg);
