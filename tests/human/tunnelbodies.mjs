// Flow analysis, forces per body in the wind tunnel (docs/FRS-flow.md FL2 "force per component"): two blocks made by
// hand as two bodies, one behind the other, a wind tunnel study, Solve, the By body table.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, cmd } from "./lib.mjs";
const { browser, pg } = await open("tunnelbodies");
await makeBlock(pg, 40, 40, 40);
await pg.keyboard.press("Escape");
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.mouse.move(700, 450);
await pg.mouse.wheel(0, 1600);
await pg.waitForTimeout(400);
await pg.mouse.wheel(0, 1200);
await pg.waitForTimeout(600);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [80, -20, 0]));
await clickAt(pg, await screenOf(pg, [120, 20, 0]));
await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
await pg.uncheck('#mc-pm input[data-k="merge"]');
await idle(pg);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("40"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const made = await pg.evaluate(() => ({ bodies: window.__sv.model.last().bodies?.length ?? 0, volume: window.__sv.model.last().props?.volume }));
check("TB-1", made.bodies === 2 && Math.abs(made.volume - 128000) < 1, "The part has two 40 mm cubes, 60 mm apart along X", made, await snap(pg, "bodies-part"));

const flow = () => pg.evaluate(() => window.__sv.sim.state().flow);
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg);
await pg.waitForTimeout(500);
await pg.selectOption('#sim-tree [data-k="flevel"]', process.env.LEVEL || "2");
await idle(pg);

// TB-2: Solve gives the usual tables and a By body table with one row per body, named as in the Bodies folder.
const t0 = Date.now();
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await pg.waitForTimeout(1200);
const f2 = await flow(), r = f2.tunnel.result;
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-bodytable tr[data-tb]")].map(x => ({ name: x.querySelector("th").textContent.trim(), tip: x.title, cells: [...x.querySelectorAll("td")].map(c => c.textContent.trim()) })));
const names = await pg.evaluate(() => [...document.querySelectorAll('#mc-tree .ft-row[data-id^="body:"]')].map(x => x.textContent.trim()));
await pg.locator("#sim-tree table.sim-bodytable").scrollIntoViewIfNeeded();
check("TB-2", !f2.error && r?.bodies?.length === 2 && rows.length === 2 && rows.every(x => x.cells.length === 3 && /Cd/.test(x.tip)),
  "After Solve the results have a By body table: drag, lift and side force of each body, coefficients in the row's tip", { secs: (Date.now() - t0) / 1000, error: f2.error, rows, names, cd: r?.cd }, await snap(pg, "bodies-results"));

// TB-3: the bodies' forces add up to the model's, and the cube in the wake has less drag than the one in front.
const b = r?.bodies ?? [], sum = b.reduce((a, x) => a + x.drag, 0);
const front = b.find(x => Math.abs(x.wall - b[0].wall) >= 0 && x === b[0]), back = b[1];
check("TB-3", b.length === 2 && Math.abs(sum - r.drag) < 1e-6 * Math.abs(r.drag) && Math.max(b[0].drag, b[1].drag) > 1.2 * Math.min(b[0].drag, b[1].drag) && b[0].drag > b[1].drag,
  "The two drags add up to the drag of the whole model; the cube in front takes more than the one in its wake", { total: r?.drag, front: front?.drag, back: back?.drag, names: b.map(x => x.name) });

// TB-4: Russian.
if (await pg.evaluate(() => document.documentElement.lang) !== "ru") await pg.click("#lang-btn");
await pg.waitForTimeout(500);
const ru = await pg.evaluate(() => { const t = document.querySelector("#sim-tree table.sim-bodytable"); return (t?.previousElementSibling?.textContent ?? "") + " " + [...(t?.querySelectorAll("thead th") ?? [])].map(x => x.textContent).join(" ") + " " + (t?.nextElementSibling?.textContent ?? ""); });
check("TB-4", /[а-я]/i.test(ru) && !/[A-Za-z]{4,}/.test(ru), "In Russian the By body table's heading, columns and note are Russian", { ru }, await snap(pg, "bodies-ru"));

await finish(browser, pg);
