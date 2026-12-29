// The Toolbox by hand (FR-ASM-028, round 2): cable glands, grommets, feet, bumpers,
// handles and brackets on a panel. Every step is a click or a key; window.__sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox2");
const HOLES = [[-80, 0, 10.25], [-40, 0, 8.7376], [0, 25, 1.7], [0, -25, 2.25]];

// a panel 220 × 90 × 1.6 with holes Ø20.5 (M20 gland), Ø17.475 (MS35489-13), Ø3.4 and Ø4.5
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

await tab("Cables");
check("T2-1", JSON.stringify(await kinds()) === '["gland","glandnut","ms35489"]', "Cable entries lists glands, lock nuts and grommets", await tiles(), await snap(pg, "cable-entries"));
const place = async (id, k, h, re, z = 1.6) => {
  await card(k);
  await pg.waitForTimeout(200);
  const p = await spot(h);
  await pg.mouse.move(p[0], p[1]);
  await pg.waitForTimeout(500);
  await snap(pg, `${k}-preview`);
  await clickAt(pg, p);
  await built(++n);
  c = await comps();
  const q = c[n - 1];
  check(id, re.test(q.name) && Math.hypot(q.at[0] - h[0], q.at[1] - h[1]) < 0.1 && Math.abs(q.at[2] - z) < 0.01, `${k} goes on its hole, seated on the panel`, q, await snap(pg, k));
};
await place("T2-2", "gland", HOLES[0], /^Cable gland M20/);
check("T2-2b", /Ø7 to Ø13/.test(await use()), "the panel says which cables fit", await use());
await place("T2-3", "ms35489", HOLES[1], /^Rubber grommet MS35489-13/);
await tab("Hardware");
check("T2-4", (await kinds()).length === 6, "Case hardware lists feet, bumpers, handle and bracket", await kinds(), await snap(pg, "case-hardware"));
await place("T2-5", "foot", HOLES[2], /^Rubber foot 12.7 x 6.4 \(720\)/);
check("T2-5b", /#4-40/.test(await use()), "the foot names its screw", await use());
await place("T2-6", "handle", HOLES[3], /^Handle 31.8 x 25.4 \(7170\)/);
check("T2-6b", /Two #4-40 screws, 31.75 mm apart/.test(await use()), "the handle names its screws and their distance", await use());
for (const k of ["footw", "bumper", "bumperd", "handle", "bracket"]) {
  await card(k);
  await pg.waitForTimeout(150);
  await pg.locator("#asm-pm .tb-view").scrollIntoViewIfNeeded();
  await snap(pg, `card-${k}`);
}
// a bracket put in without a hole
await pg.click('#asm-pm [data-a="insert"]');
await built(++n);
c = await comps();
check("T2-7", /^Angle bracket 9.5 x 8.7 \(612\)/.test(c[n - 1].name), "Insert without a hole adds the bracket", c[n - 1], await snap(pg, "bracket"));
await pg.click('#asm-pm [data-by="std"]');
check("T2-8", (await tiles()).length === 8, "eight families of standards", await tiles(), await snap(pg, "families"));
const ax = await axeOf(pg, "#asm-pm");
check("T2-9", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
await finish(browser, pg);
