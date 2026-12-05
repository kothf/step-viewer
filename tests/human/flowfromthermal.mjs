// From thermal study… (docs/FRS-flow.md FR-FHT-005): a box made by hand and shelled, a thermal study of it, then a
// flow study made from that study: air, heat on, walls from the thermal study, gravity from its settings. Once Air
// inside closes the region, the thermal study takes this flow's film on the faces the air touches.
import { open, snap, idle, screenOf, clickAt, check, finish, cmd, makeBlock } from "./lib.mjs";
const { browser, pg } = await open("flowfromthermal");
const W = 80, H = 60, D = 40, T = 3;

await makeBlock(pg, W, H, D);
await pg.keyboard.press("Escape");
await cmd(pg, "Shell");
await pg.waitForTimeout(500);
const th = await pg.$('#mc-pm input[data-num="thickness"]');
await th.fill(String(T)); await th.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const sim = () => pg.evaluate(() => window.__sv.sim.state());

// a thermal study of the box
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-thermal"]');
await idle(pg);
if (await pg.isVisible('#sim-tree [data-a="newthermal"]')) await pg.click('#sim-tree [data-a="newthermal"]');
else await pg.click('#sim-tools [data-s="newthermal"]');
await idle(pg);
const thName = (await sim()).studyName;

// FT5-1: the flow bar offers From thermal study; pressed, a flow study of air with the thermal study's heat
await pg.click('#sim-tools [data-s="mode-flow"]');
await idle(pg);
const card = await pg.evaluate(() => !!document.querySelector('#sim-tree [data-a="fromthermal"]'));
const b1 = await pg.evaluate(() => { const b = document.querySelector('#sim-tools [data-s="fromthermal"]'); return b ? { text: b.textContent, dis: b.disabled, tip: b.title } : null; });
await pg.click('#sim-tools [data-s="fromthermal"]');
await idle(pg);
await pg.waitForTimeout(400);
const s1 = await sim();
const h1 = await pg.evaluate(() => ({ fluid: document.querySelector('#sim-tree [data-k="fluid"]')?.value, heat: document.querySelector('#sim-tree [data-k="fheat"]')?.checked, walls: document.querySelector('#sim-tree [data-k="fwalls"]')?.value, from: document.querySelector('#sim-tree [data-k="fwfrom"]')?.selectedOptions[0]?.textContent ?? "", toast: [...document.querySelectorAll(".toast")].map(e => e.textContent).join(" | ") }));
check("FT5-1", card && b1 && !b1.dis && /From thermal study/.test(b1.text) && s1.kind === "flow" && s1.studyName === `Air of ${thName}` && /Air/.test(h1.fluid) && h1.heat && h1.walls === "thermal" && h1.from === thName && /Made/.test(h1.toast),
  "With a thermal study, the flow start card and bar offer From thermal study; pressed, a flow study of air named after it, heat on, walls from that study, and a message says what to pick next",
  { card, b1, name: s1.studyName, h1 }, await snap(pg, "ft5-made"));

// FT5-2: Air inside clicked on the box: the region closes and the thermal study takes the film on the inside faces
await pg.click('#sim-tools [data-s="air"]');
await clickAt(pg, await screenOf(pg, [W / 4, H / 4, D]));
await idle(pg);
await pg.waitForFunction(() => { const s = window.__sv.sim.state().flow.region; return s && s.state === "done" && s.closed; }, null, { timeout: 120000 });
await pg.waitForTimeout(800);
const t2 = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(e => e.textContent).join(" | "));
const open2 = await pg.evaluate(() => !!document.querySelector('#sim-tree [data-a="fopenpart"]'));
await pg.click('#sim-tree [data-a="fopenpart"]');
await idle(pg);
const s2 = await sim();
const film = s2.items.find(i => i.type === "conv" && i.flow);
check("FT5-2", open2 && s2.kind === "thermal" && s2.studyName === thName && film && film.faces.length === 6 && /film/.test(t2),
  "Once Air inside closes the region, the thermal study gets convection with the flow's film on the six inside faces, and the flow links to it", { open2, kind: s2.kind, items: s2.items, t2 }, await snap(pg, "ft5-film"));

// FT5-3: undo takes the film away again in one step
await pg.mouse.move(700, 450);
await pg.keyboard.press("Control+z");
await idle(pg);
const s3 = await sim();
check("FT5-3", !s3.items.some(i => i.type === "conv" && i.flow), "Ctrl+Z takes the film item away in one step", { items: s3.items }, await snap(pg, "ft5-undo"));
await finish(browser, pg);
