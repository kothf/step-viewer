// The Toolbox by hand (FR-ASM-028, round 6): the connectors: placed on their hole from the front and from inside, by a screw
// hole, snap-in Molex ones without a hole, the holes the panel asks for, search, sizes. Clicks and keys only.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox5");
const HOLES = [[-85, 0, 12], [-45, 0, 8.15], [-15, 0, 3.97], [25, 0, 12.7], [60, 0, 1.525]];

// a panel 220 × 90 × 1.6 with holes for a D size socket, an N socket, a DC jack, an MS3102 and a D-sub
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
  const q = await screenOf(pg, [x, y + 14, 0]);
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
const tab = name => pg.locator("#asm-pm").getByRole("tab", { name }).click();
const use = () => pg.textContent('#asm-pm [data-v="tbuse"]');
let n = 1, c;

const place = async (id, k, p, at, re, z, up = 1) => {
  await card(k);
  await pg.waitForTimeout(200);
  await pg.mouse.move(p[0], p[1]);
  await pg.waitForTimeout(500);
  await snap(pg, `${k}-preview`);
  await clickAt(pg, p);
  await built(++n);
  c = await comps();
  const q = c[n - 1];
  check(id, re.test(q.name) && Math.hypot(q.at[0] - at[0], q.at[1] - at[1]) < 0.1 && Math.abs(q.at[2] - z) < 0.01 && Math.abs(q.up - up) < 0.01, `${k} goes on its hole the right way round`, q, await snap(pg, k));
};
const search = async q => { await pg.fill('#asm-pm [data-f="q"]', q); await pg.waitForTimeout(250); };
const text = v => pg.$eval(`#asm-pm [data-v="${v}"]`, e => e.textContent).catch(() => "");
await tab("Connectors");
check("T5-1", (await kinds()).length === 45, "Connectors lists forty-five kinds", (await kinds()).length, await snap(pg, "connectors"));
await place("T5-2", "speakon", await spot(HOLES[0]), HOLES[0], /^speakON socket NL4MP/, 1.6);
await place("T5-3", "nconn", await spot(HOLES[1]), HOLES[1], /^N socket 82-97-RFX/, 0, -1);
await place("T5-4", "dcjack", await spot(HOLES[2]), HOLES[2], /^DC power jack/, 0, -1);
await place("T5-5", "ms3102", await spot(HOLES[3]), HOLES[3], /^MS3102 18/, 1.6);
await place("T5-6", "dsub", await spot(HOLES[4]), HOLES[4], /^D-sub socket 9/, 1.6);
for (const [k, re] of [["speakon", /Ø24 mm, two Ø3.5 mm holes 19 x 24 mm apart/], ["uhf", /Ø16.66 mm, four Ø3.17 mm holes in a 18.24 mm square/], ["inletsf", /47.1 x 28.1 mm, two Ø3.25 mm holes 56 mm apart/], ["m12", /Ø15.3 mm with two flats 13.5 mm apart.*behind the panel/], ["outletf", /32.5 x 24.8 mm, two Ø3.5 mm holes 40 mm apart/], ["cordc14", /On a cable/], ["outlet", /32.5 x 24.8 mm. It snaps in/], ["mfjr", /10 x 10 mm, with a 15 x 5.6 mm slot/]]) {
  await card(k); await pg.waitForTimeout(200);
  await pg.locator("#asm-pm [data-v=tbuse]").scrollIntoViewIfNeeded();
  check(`T5-7 ${k}`, re.test(await text("tbuse")) && (await text("tbsrc")).length > 8, `${k}: the panel gives its holes and the drawing's name`, [await text("tbuse"), await text("tbsrc")], await snap(pg, `use-${k}`));
}
await search("molex");
check("T5-8", (await kinds()).length === 6, "molex finds six cards", await kinds(), await snap(pg, "molex"));
await card("mf3"); await pg.waitForTimeout(200);
const sizes = await pg.$$eval("#asm-pm [data-size]", b => b.map(x => x.dataset.size));
await pg.click('#asm-pm [data-size="2x12 (43020-2400)"]'); await pg.waitForTimeout(300);
check("T5-9", sizes.length === 12 && await desig() === "Micro-Fit plug 2x12 (43020-2400)", "Micro-Fit has 2 to 24 contacts, a click picks one", [sizes, await desig()], await snap(pg, "sizes"));
await pg.click('#asm-pm [data-a="insert"]');
await built(++n);
for (const q of ["xlr", "bnc", "db-25", "usb", "rj45", "c20"]) { await search(q); check(`T5-10 ${q}`, (await kinds()).length >= 1, `search ${q} finds connectors`, await kinds()); }
await search("db-25"); await card("dsub"); await pg.waitForTimeout(200);
check("T5-11", await desig() === "D-sub socket 25", "DB-25 picks the 25-contact size", await desig());
await search("");
await tab("Connectors");
for (const k of (await kinds()).filter(k => !["speakon", "nconn", "dcjack", "ms3102", "dsub", "mf3"].includes(k))) {
  await card(k); await pg.waitForTimeout(100);
  await pg.click('#asm-pm [data-a="insert"]');
  await built(++n);
}
await search("hammond"); check("T5-16", (await kinds()).length === 14, "the maker finds its transformers", (await kinds()).length);
await search(""); await tab("Transformers");
const cut = await pg.evaluate(() => [...document.querySelectorAll("#asm-pm .tb-card .tb-cl")].filter(e => e.scrollHeight > e.clientHeight + 1).map(e => e.textContent));
check("T5-17", !cut.length, "no card name is cut off", cut);
check("T5-14", (await kinds()).length === 15, "Transformers lists fifteen kinds", (await kinds()).length, await snap(pg, "transformers"));
for (const [q, k, name, re] of [["1650N", "tropx", "Output transformer 1650N", /Four 5.16 x 9.52 mm slots, 63.5 x 74.68 mm apart/], ["290KX", "trpl", "Power transformer 290KX", /Four Ø5.46 mm holes 80.01 x 64.01 mm apart/], ["193CP", "chokp", "Choke 193CP", /1\/4-20 screws, 63.5 x 76.2 mm apart/], ["166L6", "trfc", "Heater transformer 166L6", /Two Ø4.75 mm holes 60.45 mm apart/], ["290BX", "trpz", "Power transformer 290BX", /Four studs 57.15 x 71.45 mm apart/]]) {
  await search(q); await card(k); await pg.waitForTimeout(200);
  await pg.locator("#asm-pm [data-v=tbuse]").scrollIntoViewIfNeeded();
  check(`T5-15 ${q}`, (await kinds()).length === 1 && await desig() === name && re.test(await text("tbuse")) && /Hammond/.test(await text("tbsrc")), `${q} is found and explained`, [await desig(), await text("tbuse"), await text("tbsrc")], await snap(pg, q));
  await pg.click('#asm-pm [data-a="insert"]');
  await built(++n);
}
await search("");
const bad = await pg.evaluate(() => window.__sv.viewer.parts.filter(p => !p.data.index.length).length);
check("T5-12", !bad, "one of every kind goes in and has a shape", { n, bad });
const ax = await axeOf(pg, "#asm-pm");
check("T5-13", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
await pg.click("#asm-pm [data-a=ok]");
await pg.keyboard.press("f");
await pg.waitForTimeout(1200);
await snap(pg, "all");
await finish(browser, pg);
