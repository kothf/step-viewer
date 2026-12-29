// The Toolbox by hand (FR-ASM-028, round 1): Filter by type or standard, a heat-set insert in a printed plate, a Phillips
// screw in the insert's thread, cap, wing and square nuts, MIL parts. Every step is a click or a key; window.__sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox");
const HOLES = [[-20, 0, 2], [0, 0, 1.7], [20, 0, 3.3]];

// a plate 70 × 40 × 10 with holes Ø4 (an M3 insert's), Ø3.4 (M3) and Ø6.6 (M6)
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-35, -20, 0]));
await clickAt(pg, await screenOf(pg, [35, 20, 0]));
await pg.keyboard.press("Escape");
await pg.keyboard.press("f");
await pg.waitForTimeout(700);
await pg.click('#mc-tools [data-c="sk:circle"]');
for (const [x, y, r] of HOLES) {
  await clickAt(pg, await screenOf(pg, [x, y, 0]));
  const q = await screenOf(pg, [x, y + 6, 0]);
  await pg.mouse.move(q[0], q[1]);
  await pg.waitForTimeout(200);
  await pg.keyboard.type(String(2 * r));
  await pg.keyboard.press("Enter");
  await pg.waitForTimeout(500);
}
await pg.keyboard.press("Escape");
await snap(pg, "plate-sketch");
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("10"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.keyboard.press("f");
await pg.waitForTimeout(700);

const kinds = () => pg.$$eval("#asm-pm [data-kind]", b => b.map(x => x.dataset.kind));
const tiles = () => pg.$$eval("#asm-pm .tb-cat", b => b.map(x => x.textContent.trim()));
const desig = () => pg.textContent("#asm-pm .tb-desig b");
const comps = () => pg.evaluate(() => window.__sv.asm.doc.components.map(c => ({ name: c.name, at: [3, 7, 11].map(i => +c.tf[i].toFixed(2)), up: +c.tf[10].toFixed(3) })));
const built = async n => {
  await pg.waitForFunction(n => window.__sv.asm.doc.components.length === n && !window.__sv.asm.building, n, { timeout: 60000 });
  await pg.waitForTimeout(700);
};
const card = k => pg.click(`#asm-pm [data-kind="${k}"]`);

await pg.click('#asm-tools [data-ac="fastener"]');
await pg.waitForTimeout(500);
check("TB-1", (await tiles()).some(x => /^Screws/.test(x)) && (await pg.getAttribute('#asm-pm [data-by="type"]', "aria-pressed")) === "true", "the Toolbox opens filtered by type", await tiles(), await snap(pg, "by-type"));

await pg.click('#asm-pm [data-by="std"]');
const st = await tiles(), iso = await kinds();
check("TB-2", st.length === 7 && iso.includes("iso7045") && !iso.includes("din976"), "Filter by standard: one tile per standard, ISO shows only ISO parts", { st, n: iso.length }, await snap(pg, "by-standard"));
await pg.getByRole("tab", { name: "MIL / NAS" }).click();
check("TB-3", JSON.stringify(await kinds()) === JSON.stringify(["nas1351", "ms51957", "ms24693", "ms21042", "nas1149", "ms35489"]) && /^NAS1351/.test(await desig()), "MIL / NAS lists its six parts and picks the first", await desig(), await snap(pg, "mil"));
check("TB-4", await pg.evaluate(() => document.activeElement?.dataset.std === "MIL / NAS"), "the keyboard stays on the tile that was clicked");

await pg.click('#asm-pm [data-by="type"]');
await pg.getByRole("tab", { name: "Inserts" }).click();
const hole = await pg.textContent('#asm-pm [data-v="inserthole"]');
// a hole seen straight on has no wall under the pointer: point at the face just beside its rim
const spot = async ([x, y, r], z = 10) => screenOf(pg, [x + r * 1.15, y, z]);
const p1 = await spot(HOLES[0]);
await pg.mouse.move(p1[0], p1[1]);
await pg.waitForTimeout(500);
check("TB-5", /M3 on a Ø4 hole/.test(await pg.textContent("#asm-pm [data-fstatus]")), "over the Ø4 hole the insert previews as M3", { status: await pg.textContent("#asm-pm [data-fstatus]"), hole }, await snap(pg, "insert-preview"));
await clickAt(pg, p1);
await built(2);
let c = await comps();
check("TB-6", /^Heat-set insert M3/.test(c[1].name) && Math.abs(c[1].at[0] + 20) < 0.1 && Math.abs(c[1].at[2] - 10) < 0.01, "a click puts the insert in flush with the plate", c[1], await snap(pg, "insert"));

await pg.getByRole("tab", { name: "Screws" }).click();
await card("iso7045");
const p2 = await screenOf(pg, [-20 + 1.9, 0, 10]);
await pg.mouse.move(p2[0], p2[1]);
await pg.waitForTimeout(500);
const st2 = await pg.textContent("#asm-pm [data-fstatus]");
await clickAt(pg, p2);
await built(3);
c = await comps();
check("TB-7", /^ISO 7045 M3/.test(c[2].name) && Math.abs(c[2].at[0] + 20) < 0.1 && Math.abs(c[2].at[2] - 10) < 0.01, "a Phillips screw clicked into the insert is an M3 and seats on it", { st2, c: c[2] }, await snap(pg, "screw-in-insert"));

let n = 3;
for (const [k, h, re] of [["iso14581", 1, /^ISO 14581 M3/], ["din315", 2, /^DIN 315 M6/]]) {
  await pg.click(`#asm-pm [data-cat="${k === "din315" ? "Nuts" : "Screws"}"]`);
  await card(k);
  await clickAt(pg, await spot(HOLES[h]));
  await built(++n);
  c = await comps();
  check(`TB-8-${k}`, re.test(c[n - 1].name), `${k} takes its size from the hole`, c[n - 1], await snap(pg, k));
}
for (const [k, cat] of [["iso7046", "Screws"], ["iso7049", "Screws"], ["din976", "Screws"], ["din1587", "Nuts"], ["din562", "Nuts"], ["ms21042", "Nuts"], ["insert", "Inserts"]]) {
  await pg.click(`#asm-pm [data-cat="${cat}"]`);
  if (k !== "insert") await card(k);
  await pg.waitForTimeout(150);
  const seen = await pg.evaluate(() => { const a = document.querySelector("#asm-pm .tb-cards").getBoundingClientRect(), b = document.querySelector("#asm-pm .tb-card.on").getBoundingClientRect(); return b.top >= a.top - 1 && b.bottom <= a.bottom + 1; });
  check(`TB-c-${k}`, seen, "the picked card stays in sight");
  await pg.locator("#asm-pm .tb-view").scrollIntoViewIfNeeded();
  await snap(pg, `card-${k}`);
}
await pg.click('#asm-pm [data-f="q"]');
await pg.keyboard.type("torx");
check("TB-9", JSON.stringify(await kinds()) === '["iso14583","iso14581"]', "search finds the Torx screws", await kinds(), await snap(pg, "search"));
check("TB-9b", (await pg.$$eval('#asm-pm .tb-cat.on, #asm-pm .tb-cat[aria-selected="true"]', b => b.map(x => x.textContent))).length === 0, "no tile is marked while searching", await pg.$$eval("#asm-pm .tb-cat.on", b => b.map(x => x.outerHTML.slice(0, 120))));
const ax = await axeOf(pg, "#asm-pm");
check("TB-10", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
const cut = await pg.$$eval("#asm-pm *", els => els.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === "visible" && e.clientWidth).map(e => e.className || e.tagName).filter(x => /^tb-/.test(x)).slice(0, 6));
check("TB-11", !cut.length, "nothing sticks out of the panel", cut);
await finish(browser, pg);
