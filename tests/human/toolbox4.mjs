// The Toolbox by hand (FR-ASM-028, round 4): the tubes: search by any name, the size
// picked for it, where its sizes come from, two tubes in their sockets, one of every base beside them. Clicks and keys only.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";
const { browser, pg } = await open("toolbox4");
const HOLES = [[-50, 0, 11], [40, 0, 13.5]];

// a panel 220 × 90 × 1.6 with holes for a noval and an octal socket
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
await tab("Tube sockets");
await place("T4-1", "sock9", await spot(HOLES[0]), HOLES[0], /^Tube socket GZC9-F/, 1.6);
await place("T4-1b", "sock8", await spot(HOLES[1]), HOLES[1], /^Tube socket (GZS8-B|EZ-1308A)/, 1.6);
await tab("Tubes");
check("T4-2", (await kinds()).length === 30, "Tubes lists thirty bases", (await kinds()).length, await snap(pg, "tubes"));
for (const [q, k, name, src] of [["12AX7", "tube9", "Tube ECC83", "RC-30 outline 6B"], ["6н2п", "tube9", "Tube 6N2P", "Katsnelson & Larionov 1974, fig. 10П"], ["300b", "tube4", "Tube 300B", "Western Electric 300B"]]) {
  await search(q);
  const ks = await kinds();
  await card(k);
  await pg.waitForTimeout(200);
  await pg.locator("#asm-pm [data-v=tbsrc]").scrollIntoViewIfNeeded();
  check(`T4-3 ${q}`, ks[0] === k && ks.length === (q === "300b" ? 3 : 1) && await desig() === name && (await text("tbsrc")).includes(src), `searching ${q} finds its card (and its socket) and picks ${name}`, { ks, d: await desig(), src: await text("tbsrc") }, await snap(pg, `search-${k}-${q}`));
}
await search("KT90"); await card("tube8"); await pg.waitForTimeout(200);
check("T4-4", /measure yours/.test(await text("tbest")) && !(await text("tbsrc")), "a usual size says so", await text("tbest"), await snap(pg, "usual"));
await search("ECC83"); await card("tube9"); await pg.waitForTimeout(200);
await place("T4-5", "tube9", await screenOf(pg, [HOLES[0][0] + 1.9, 0, 5.6]), HOLES[0], /^Tube ECC83/, 5.6);
await search("6S4S"); await card("tube8g"); await pg.waitForTimeout(200);
await place("T4-6", "tube8g", await screenOf(pg, [HOLES[1][0] + 5, 0, 8.6]), HOLES[1], /^Tube 6S4S/, 8.6);
await pg.click("#asm-pm [data-a=socket]"); // the tubes alone
await search("");
for (const k of await kinds()) {
  await card(k);
  await pg.waitForTimeout(120);
  await pg.click('#asm-pm [data-a="insert"]');
  await built(++n);
}
const xs = (await comps()).slice(5).map(c => c.at[0]);
check("T4-7a", xs.every((x, i) => !i || (x - xs[i - 1] > 10 && x - xs[i - 1] < 150)), "parts put in without a hole stand side by side, close together", xs);
const bad = await pg.evaluate(() => window.__sv.viewer.parts.filter(p => !p.data.index.length).length);
check("T4-7", !bad, "one tube of every base goes in and has a shape", { n, bad });
await pg.click("#asm-pm [data-a=ok]");
await pg.keyboard.press("f");
await pg.waitForTimeout(1200);
await snap(pg, "all");
await pg.click('#asm-tools [data-ac="fastener"]');
await pg.waitForTimeout(400);
await tab("Tube sockets");
await pg.waitForTimeout(300);
check("T4-9", (await kinds()).length === 48, "Tube sockets lists forty-eight ways to mount one", (await kinds()).length, await snap(pg, "sockets"));
for (const [q, k, re] of [["GZC8-Y-3", "sock8", /Ø26.5 mm, two 3.2 x 5 mm slots 38.7 mm apart/], ["GZC9-D", "sk9u", /goes in from below/], ["CMCB-8", "sk8c", /Ø27 mm, two Ø3.5 mm holes 35 mm apart/]]) {
  await search(q); await card(k); await pg.waitForTimeout(200);
  await pg.locator("#asm-pm [data-v=tbuse]").scrollIntoViewIfNeeded();
  check(`T4-10 ${q}`, re.test(await text("tbuse")) && (q === "CMCB-8") === !!(await text("tbhalf")), `${q}: the panel gives its cut-out and screws, and says when only those are the maker's`, [await text("tbuse"), await text("tbhalf"), await text("tbsrc")], await snap(pg, `socket-${q}`));
}
const ax = await axeOf(pg, "#asm-pm");
check("T4-8", !(ax.serious ?? ax).length, "no serious accessibility faults in the panel", ax);
await finish(browser, pg);
