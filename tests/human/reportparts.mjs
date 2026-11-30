// One row per part in a study report by hand: an assembly whose one component is a part of two bodies is solved
// thermally; the report lists the component once (no "(1)", "(2)"), with the hottest body's material, and leaves
// the contact between its own bodies out of Connections.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, cmd } from "./lib.mjs";
const { browser, pg } = await open("reportparts");
await makeBlock(pg, 100, 20, 20);
await pg.keyboard.press("Escape");
// a second body on the end of the first, Merge result off
await cmd(pg, "Sketch");
await pg.waitForTimeout(300);
await pg.getByRole("button", { name: "Top (XY)" }).last().click();
await pg.waitForTimeout(1200);
await pg.mouse.move(700, 450);
await pg.mouse.wheel(0, 500);
await pg.waitForTimeout(600);
await pg.click('#mc-tools [data-c="sk:rect"]');
await clickAt(pg, await screenOf(pg, [50, -10, 0]));
await clickAt(pg, await screenOf(pg, [80, 10, 0]));
await pg.keyboard.press("Escape");
await pg.click('#mc-tools [data-c="extrude"]');
await pg.waitForTimeout(800);
await pg.uncheck('#mc-pm input[data-k="merge"]');
await idle(pg);
const dp = await pg.$('#mc-pm input[data-num="depth"]');
await dp.fill("20"); await dp.press("Enter");
await idle(pg);
if (await pg.isVisible("#mc-ok")) await pg.click("#mc-ok");
await idle(pg);
await pg.keyboard.press("Escape");
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "S235");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
const made = await pg.evaluate(() => window.__sv.model.last().bodies?.length ?? 0);
check("RP-1", made === 2, "the part has two bodies", { made }, await snap(pg, "two-bodies"));

// the part as an assembly of one component
await pg.click("#file-btn");
await pg.click('#file-menu [data-f="asm-part"]');
await pg.waitForFunction(() => document.querySelector("#app").classList.contains("asm"));
await pg.waitForTimeout(1500);
await pg.mouse.move(700, 450);
await pg.keyboard.press("f");
await pg.waitForTimeout(900);
const sim = () => pg.evaluate(() => window.__sv.sim.state());
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(300);
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(200);
// 3 W made in the component (a face of the first body clicked, then Throughout the whole component)
await pg.click('#sim-tools [data-s="heat"]');
await clickAt(pg, await screenOf(pg, [0, 0, 20]));
await pg.waitForTimeout(250);
await pg.check('#sim-pm [data-k="body"]');
await pg.fill('#sim-pm [data-n="value"]', "3");
await pg.press('#sim-pm [data-n="value"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="conv"]');
await pg.waitForTimeout(250);
await pg.check('#sim-pm [data-k="all"]');
await pg.fill('#sim-pm [data-q="hc"]', "10");
await pg.press('#sim-pm [data-q="hc"]', "Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForFunction(() => { const s = window.__sv.sim.state(); return !s.running && (s.done || s.error); }, null, { timeout: 300000 });
await pg.waitForTimeout(500);
const s1 = await sim();
const comps = (s1.thermal?.comps ?? []).map(c => c.name);
check("RP-2", !s1.error && comps.length === 2 && comps.every(n => / \(\d\)$/.test(n)), "the study solves the component's two bodies apart, named (1) and (2)", { error: s1.error, comps }, await snap(pg, "solved"));

// RP-4: the Study tab's component tables fold the two bodies under one part row, closed until clicked.
const tab = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-tcomps tbody tr")].map(r => ({ part: r.classList.contains("sim-part"), child: r.classList.contains("sim-child"), open: r.getAttribute("aria-expanded"), text: r.querySelector("td")?.textContent?.trim() })));
await pg.click("#t-sim").catch(() => {});
await pg.waitForSelector("#sim-tree table.sim-tcomps tr.sim-part");
const closed = await tab();
await pg.click("#sim-tree table.sim-tcomps tr.sim-part");
await pg.waitForTimeout(300);
const opened = await tab();
const shotOpen = await snap(pg, "part-open");
await pg.focus("#sim-tree table.sim-tcomps tr.sim-part");
await pg.keyboard.press("Enter");
await pg.waitForTimeout(300);
const again = await tab();
check("RP-4", closed.length === 1 && closed[0].part && closed[0].open === "false" && opened.length === 3 && opened.filter(r => r.child).length === 2 && opened[0].open === "true" && again.length === 1,
  "the component table shows one part row, closed by default; a click opens its two bodies and Enter closes it again", { closed, opened, again }, shotOpen);

// RP-3: the report has the component once, under its own name, with the note, and no connection inside it.
await pg.click('#sim-tools [data-s="report"]');
await pg.waitForSelector("dialog.choose-dlg[open]");
const [dl] = await Promise.all([pg.waitForEvent("download"), pg.click('dialog.choose-dlg [data-choose="html"]')]);
await dl.path();
const rep = (await sim()).report;
const lines = (rep?.texts ?? "").split("\n"), base = comps[0]?.replace(/ \(\d\)$/, "") ?? "?";
const rows = lines.filter(l => l === base).length, numbered = lines.filter(l => / \(\d\)$/.test(l) && l.startsWith(base)).length;
check("RP-3", rows >= 2 && numbered === 0 && /hottest body/.test(rep?.texts ?? "") && !/Connections/.test(rep?.texts ?? ""),
  "the report lists the component once per table under its own name, says the hottest body stands for it, and has no Connections table for the contact inside it", { base, rows, numbered, kind: rep?.kind }, await snap(pg, "report"));
await finish(browser, pg);
