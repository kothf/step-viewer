// The Toolbox by hand (FR-ASM-028, round 8): switches, knobs, lamps, meters, capacitors, heatsinks, toroids: placed on
// their holes from the front and from inside, a clamp by its screw hole, the holes the panel asks for, search. Clicks and keys only.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox6");
const HOLES = [[-80, 0, 8], [-55, 0, 6.25], [-30, 0, 5], [20, 0, 34.55], [75, 0, 1.98]];

// a panel 220 × 90 × 1.6 with holes for a push button, a toggle switch, a rotary switch, a VU meter and a clamp
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="new-part"]');
await idle(pg);
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [-110, -45, 0]));
await clickAt(pg, await screenOf(pg, [110, 45, 0]));
await pg.keyboard.press("Escape");
await pg.keyboard.press("f");
await pg.waitForTimeout(700);
await pg.click('#mc-tools [data-c="sk:circle"]');
for (const [x, y, r] of HOLES) {
  await clickAt(pg, await screenOf(pg, [x, y, 0]));
  const q = await screenOf(pg, [x, y + (r > 30 ? 40 : 14), 0]);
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
await dp.fill("1.6"); await dp.press("Enter");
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
const spot = async ([x, y, r], z = 1.6) => screenOf(pg, [x + Math.max(r * 1.12, r + 0.7), y, z]);
const tab = name => pg.locator("#asm-pm").getByRole("tab", { name: new RegExp(`^${name}`) }).click();
const text = v => pg.textContent(`#asm-pm [data-v=${v}]`).catch(() => "");
const search = async q => { await pg.fill('#asm-pm [data-f="q"]', q); await pg.waitForTimeout(300); };
let n = 1;
const place = async (id, group, k, h, name, z, up, use) => {
  await tab(group); await card(k); await pg.waitForTimeout(250);
  const p = await spot(h);
  await pg.mouse.move(p[0], p[1]); await pg.waitForTimeout(500);
  await snap(pg, `${k}-preview`);
  await clickAt(pg, p); await built(++n);
  const q = (await comps())[n - 1], u = await text("tbuse");
  check(id, name.test(q.name) && Math.hypot(q.at[0] - h[0], q.at[1] - h[1]) < 0.1 && Math.abs(q.at[2] - z) < 0.01 && Math.abs(q.up - up) < 0.01 && use.test(u), `${k} goes on its hole the right way round and says what it needs`, { q, u }, await snap(pg, k));
};
check("T6-1", (await tiles()).length === 22, "five new categories", await tiles(), await snap(pg, "categories"));
await place("T6-2", "Switches", "pbv", HOLES[0], /^Push button PV6/, 1.6, 1, /Panel hole Ø16 mm\./);
await place("T6-3", "Switches", "toggle12", HOLES[1], /^Toggle switch S/, 0, -1, /Ø12.5 mm, with a 1.5 mm wide tooth .* 11.5 mm across.*from the outside/);
await place("T6-4", "Switches", "selector", HOLES[2], /^Rotary switch .*CK10[23]/, 0, -1, /Ø10 mm and a Ø3.2 mm hole for its pin, 9.5 mm/);
await place("T6-5", "Lamps and meters", "meter4", HOLES[3], /^Panel meter 31[34]5VU/, 1.6, 1, /Ø69.09 mm for the barrel, four holes/);
await place("T6-6", "Capacitors", "clamp2", HOLES[4], /^Capacitor clamp VR3/, 1.6, 1, /Two Ø3.96 mm holes 45.24 mm apart. For a can Ø34.92 to Ø36.51 mm/);
for (const [q, k, name, re] of [["CK1030", "selector", "Rotary switch 2 x 6 (CK1030)", /Ø10 mm/], ["as-2t350", "toroid", "Toroidal transformer AS-2T350", /One hole for the bolt/], ["RA11131121", "rocker", "Rocker switch RA11131121", /Cut-out 19.4 x 13 mm. It snaps in/], ["VR4", "clamp2", "Capacitor clamp VR4", /49.21 mm apart/]]) {
  await search(q); await card(k); await pg.waitForTimeout(200);
  await pg.locator("#asm-pm [data-v=tbuse]").scrollIntoViewIfNeeded();
  check(`T6-7 ${q}`, await desig() === name && re.test(await text("tbuse")), `${q} is found and explained`, [await kinds(), await desig(), await text("tbuse"), await text("tbsrc")], await snap(pg, q));
}
await search("");
for (const g of ["Switches", "Knobs", "Lamps and meters", "Capacitors", "Heatsinks"]) {
  await tab(g); await pg.waitForTimeout(200); await snap(pg, `tab-${g}`);
  for (const k of await kinds()) { await card(k); await pg.waitForTimeout(100); await pg.click('#asm-pm [data-a="insert"]'); await built(++n); }
}
const bad = await pg.evaluate(() => window.__sv.viewer.parts.filter(p => !p.data.index.length).length);
check("T6-8", !bad, "one of every kind goes in and has a shape", { n, bad });
const ax = await axeOf(pg, "#asm-pm");
check("T6-9", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
await pg.click("#asm-pm [data-a=ok]");
await pg.keyboard.press("f"); await pg.waitForTimeout(1200);
await snap(pg, "all");
await finish(browser, pg);
