// The Toolbox by hand (FR-ASM-028, round 3): a panel with an XLR and a tube socket,
// a tube in it, a potentiometer and a switch from below. Every step is a click or a key; window.__sv is only read.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox3");
const HOLES = [[-80, 0, 11.8], [-30, 0, 11], [20, 0, 3.5], [50, 0, 3.175], [80, 0, 6.5]];

// a panel 220 × 90 × 1.6 with holes for an XLR, a noval socket, a potentiometer, a switch and a fuse holder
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
await tab("Panel parts");
check("T3-1", (await kinds()).length === 3, "Panel parts lists three kinds", await tiles(), await snap(pg, "panel-parts"));
await tab("Connectors");
await place("T3-2", "xlr", await spot(HOLES[0]), HOLES[0], /^XLR socket NC3FD-L-1/, 1.6);
check("T3-2b", /Ø23.6 mm, two Ø3.1 mm holes 19 x 24 mm/.test(await use()), "the panel gives the XLR's holes", await use());
await tab("Panel parts");
await place("T3-3", "fuse", await spot(HOLES[4]), HOLES[4], /^Fuse holder FEU/, 1.6);
await tab("Tube sockets");
await place("T3-4", "sock9", await spot(HOLES[1]), HOLES[1], /^Tube socket GZC9-F/, 1.6);
await tab("Tubes");
await place("T3-5", "tube9", await screenOf(pg, [HOLES[1][0] + 1.9, 0, 5.6]), HOLES[1], /^Tube ECC83/, 5.6);
await pg.locator("#asm-pm .tb-view").scrollIntoViewIfNeeded();
await snap(pg, "card-tube");
// the body goes behind the panel, the shaft comes out of the side that was clicked
await tab("Panel parts");
await place("T3-7", "pot", await spot(HOLES[2]), HOLES[2], /^Potentiometer PDB181/, 0, -1);
await tab("Switches");
await place("T3-8", "toggle2", await spot(HOLES[3]), HOLES[3], /^Toggle switch 7201/, 0, -1);
for (const k of ["inlet", "jack63", "phono", "pot", "toggle"]) {
  await tab(k === "pot" ? "Panel parts" : k === "toggle" ? "Switches" : "Connectors");
  await card(k);
  await pg.waitForTimeout(150);
  await pg.locator("#asm-pm .tb-view").scrollIntoViewIfNeeded();
  await snap(pg, `card-${k}`);
}
await tab("Connectors");
await card("inlet");
await pg.click('#asm-pm [data-a="insert"]');
await built(++n);
await snap(pg, "inlet");
const ax = await axeOf(pg, "#asm-pm");
check("T3-9", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
await finish(browser, pg);
