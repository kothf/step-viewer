// Simulation UI/UX walkthrough as a newcomer: empty states, the bar, the study panel, solving, results,
// out-of-date results, errors, and the panel at narrower widths. Screenshots only; checks are light.
import { open, snap, idle, screenOf, clickAt, check, finish, makeBlock, simCmd } from "./lib.mjs";
const { browser, pg } = await open("simux");
await makeBlock(pg, 120, 20, 10);
await pg.keyboard.press("Escape");
const sim = () => pg.evaluate(() => window.__sv.sim.state());
const box = await pg.evaluate(() => { const g = window.__sv.viewer.parts[0].mesh.geometry; g.computeBoundingBox(); const b = g.boundingBox; return [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z]; });
const cy = (box[1] + box[4]) / 2, cz = (box[2] + box[5]) / 2;
const text = sel => pg.evaluate(s => document.querySelector(s)?.innerText ?? "", sel);

// U-1: the Simulation tab before any study
await pg.click("#cm-t-simulation");
await pg.waitForTimeout(400);
await snap(pg, "empty-structural");
console.log("TREE-EMPTY", await text("#sim-tree"));
const startBtns = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-empty .sim-start button")].map(b => `${b.dataset.a}${b.classList.contains("primary") ? "*" : ""}`).join(" "));
check("UX-1", (await startBtns()) === "new* newmodal newbuckling newtopology", "No study, Structural: New static study (primary), New modal study, New buckling study and New topology study, each with what it answers", await startBtns());
console.log("BAR", await text("#sim-tools"));
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(300);
await snap(pg, "empty-thermal");
check("UX-2", (await startBtns()) === "newthermal*", "No study, Thermal: only New thermal study", await startBtns());
console.log("BAR-THERMAL", await text("#sim-tools"));
await pg.click('#sim-tools [data-s="mode-structural"]');

// U-2: a static study with nothing in it
await pg.click('#sim-tools [data-s="new"]');
await idle(pg);
await snap(pg, "new-static");
console.log("TREE-NEW", await text("#sim-tree"));
const todo = () => pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-todo li")].map(l => `${l.dataset.todo}${l.classList.contains("done") ? "+" : "-"}`).join(" "));
const noneText = await text("#sim-tree .sim-loads .sim-none");
check("UX-3", (await todo()) === "mat- support- load-" && noneText.includes("Force"), "A new static study lists what it needs before solving; an empty list names the bar commands", { todo: await todo(), noneText });
const head = await pg.evaluate(() => document.querySelector('#sim-tree [data-v="kind"]')?.hidden);
check("UX-4", head === true, "The study head does not repeat Static after Static 1", head);
// Solve straight away: what does a newcomer hear?
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await snap(pg, "solve-empty");
console.log("TREE-SOLVE-EMPTY", await text("#sim-tree"));

// material, support, load
if (!(await pg.isVisible("#mat-dlg[open]"))) await pg.click('#sim-tools [data-s="mat"]');
await pg.waitForSelector("#mat-dlg[open]");
await pg.fill("#mat-q", "6061");
await pg.waitForTimeout(300);
await pg.click("#mat-dlg .mat-list li");
await pg.click('#mat-dlg [data-a="ok"]');
await idle(pg);
check("UX-5", (await todo()) === "mat+ support- load-", "Picking the material ticks its step", await todo());
// the step's link starts the command
await pg.click('#sim-tree .sim-todo [data-c="fixed"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await snap(pg, "fixed-panel");
console.log("PM-FIXED", await text("#sim-pm"));
const pmf = await pg.evaluate(() => { const g = [...document.querySelectorAll("#sim-pm .pm-group")].find(x => x.querySelector('[data-k="on"]')); return { legend: g?.querySelector("legend")?.textContent ?? "", box: g?.querySelector(".sim-faces")?.textContent ?? "" }; });
check("UX-14", pmf.legend === "On the model" && pmf.box === "Click them on the model", "Support panel: Faces is said once, in the Holds choice", pmf);
await clickAt(pg, await screenOf(pg, [box[3], cy, cz]));
await snap(pg, "fixed-picked");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="force"]');
await pg.waitForSelector("#sim-pm .pm-ok");
console.log("PM-FORCE", await text("#sim-pm"));
await snap(pg, "force-panel");
await clickAt(pg, await screenOf(pg, [box[0] + 20, cy, box[5]]));
await pg.fill('#sim-pm [data-n="value"]', "50");
await pg.keyboard.press("Tab");
await snap(pg, "force-filled");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await snap(pg, "ready");
console.log("TREE-READY", await text("#sim-tree"));
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-row")].map(r => { const n = r.querySelector(".sim-name").getBoundingClientRect(), m = r.querySelector(".sim-meta").getBoundingClientRect(); return { below: m.top >= n.bottom - 1, nameH: Math.round(n.height) }; }));
check("UX-15", rows.length >= 2 && rows.every(r => r.below && r.nameH < 30), "Item rows: the name on one line, what it acts on below it", rows);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(1500);
await snap(pg, "solving");
console.log("STATUS-SOLVING", await text("#st-sim"));
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 300000 });
await pg.waitForTimeout(600);
await snap(pg, "solved");
console.log("TREE-SOLVED", await text("#sim-tree"));
console.log("LEGEND", await text("#sim-legend"));
// scroll the results into view
await pg.evaluate(() => document.querySelector("#sim-tree .sim-res")?.scrollIntoView());
await snap(pg, "solved-results");
const sr = await pg.evaluate(() => ({ cmp: !!document.querySelector("#sim-tree .sim-res [data-k=cmp], #sim-tree .sim-res [data-v=cmpnone]"), stl: document.querySelector('#sim-tree [data-a="stl"]')?.textContent ?? "" }));
check("UX-10", !sr.cmp && /^Export deformed shape \(STL\)$/.test(sr.stl.trim()), "First solve: no empty Compare section, and the STL button says Export deformed shape (STL)", sr);
// out of date: change the force
await pg.click('#sim-tree .sim-loads [data-a="edit"]');
await pg.waitForSelector("#sim-pm .pm-ok");
await pg.fill('#sim-pm [data-n="value"]', "80");
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await snap(pg, "stale");
console.log("TREE-STALE", await text("#sim-tree .sim-res"));
console.log("LEGEND-STALE", await text("#sim-legend"));
const old = await pg.evaluate(() => { const o = document.querySelector('#sim-tree [data-v="oldres"]'), dd = o?.querySelector("dd"); return { wrapped: !!o, prob: /Out of date/.test(document.querySelector("#sim-tree .sim-res .sim-prob")?.textContent ?? ""), solve: !!document.querySelector('#sim-tree .sim-res .sim-prob [data-a="solve"]'), grey: dd ? getComputedStyle(dd).color : "" }; });
check("UX-11", old.wrapped && old.prob && old.solve && old.grey === "rgb(91, 101, 116)", "Out-of-date results stay readable but grey under the notice, Solve beside it", old);

// narrow widths
for (const w of [1280, 1024]) {
  await pg.setViewportSize({ width: w, height: 800 });
  await pg.waitForTimeout(600);
  await snap(pg, `w${w}`);
  const over = await pg.evaluate(() => { const b = document.querySelector("#sim-tools"); return b ? b.scrollWidth - b.clientWidth : 0; });
  console.log("BAR-OVERFLOW", w, over);
  if (w === 1024) {
    const kept = await pg.evaluate(() => ({ icons: document.querySelector("#cm")?.classList.contains("cm-icons"), solve: getComputedStyle(document.querySelector('#sim-tools [data-s="solve"] .mc-l')).display, newb: getComputedStyle(document.querySelector('#sim-tools [data-s="new"] .mc-l')).display, force: getComputedStyle(document.querySelector('#sim-tools [data-s="force"] .mc-l')).display }));
    check("UX-16", over <= 1 && (!kept.icons || (kept.solve !== "none" && kept.newb !== "none")), "1024 px: when the bar drops labels, New study and Solve keep theirs and nothing scrolls", { over, ...kept });
  }
}
await pg.setViewportSize({ width: 1440, height: 900 });

// modal
await pg.click('#sim-tools [data-s="newmodal"]');
await idle(pg);
await snap(pg, "new-modal");
console.log("TREE-MODAL", await text("#sim-tree"));

// thermal part
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(400);
await snap(pg, "thermal-switch");
console.log("TREE-THERMAL-SWITCH", await text("#sim-tree"));
const st = await sim();
console.log("STATE", JSON.stringify({ kind: st.kind, barMode: st.barMode }));
const away = await pg.evaluate(() => ({ start: !!document.querySelector('#sim-tree .sim-empty [data-a="newthermal"]'), back: !!document.querySelector('#sim-tree [data-a="back"]'), solve: document.querySelector('#sim-tools [data-s="solve"]')?.disabled, legend: document.querySelector("#sim-legend")?.hidden }));
check("UX-6", away.start && away.back && away.solve && away.legend !== false, "Thermal over a modal study: the panel offers a thermal study and the way back, Solve waits", away);
await pg.click('#sim-tree [data-a="back"]');
await pg.waitForTimeout(300);
const backMode = (await sim()).barMode;
check("UX-7", backMode === "structural", "Back to the open study puts the bar back on Structural", backMode);
await pg.click('#sim-tools [data-s="mode-thermal"]');
await pg.waitForTimeout(300);
if (await pg.isVisible('#sim-tools [data-s="newthermal"]')) { await pg.click('#sim-tools [data-s="newthermal"]'); await idle(pg); }
await snap(pg, "thermal-new");
console.log("TREE-THERMAL", await text("#sim-tree"));
check("UX-8", (await todo()) === "mat+ heat- out-", "A new thermal study needs a heat source and a way out", await todo());
await pg.click('#sim-tree .sim-todo [data-c="surround"]');
await idle(pg);
check("UX-9", (await todo()) === "mat+ heat- out+", "The surroundings step adds them", await todo());
await snap(pg, "thermal-surround");
console.log("TREE-THERMAL-SURR", await text("#sim-tree"));
await pg.click('#sim-tools [data-s="heat"]');
await pg.waitForSelector("#sim-pm .pm-ok");
console.log("PM-HEAT", await text("#sim-pm"));
await snap(pg, "heat-panel");
await clickAt(pg, await screenOf(pg, [box[0] + 20, cy, box[5]]));
await pg.fill('#sim-pm [data-n="value"]', "5").catch(() => {});
await pg.keyboard.press("Tab");
await pg.click("#sim-pm .pm-ok");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(800);
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 300000 });
await pg.waitForTimeout(600);
await snap(pg, "thermal-solved");
console.log("TREE-THERMAL-SOLVED", await text("#sim-tree"));
console.log("LEGEND-T", await text("#sim-legend"));
console.log("SUMMARY", await text("#sim-summary"));
const sum = await pg.evaluate(() => ({ head: document.querySelector('#sim-summary [data-v="hottest"]')?.textContent ?? "", lines: [...document.querySelectorAll("#sim-summary li[data-v]")].map(l => l.textContent) }));
check("UX-12", /^Hottest point [\d.]+ °C$/.test(sum.head.trim()) && /^Show where it is$/.test(sum.lines[0] ?? "") && /^Coolest point /.test(sum.lines[1] ?? ""), "One part: the summary's head says Hottest point and the lines start with where it is and the coolest point, no part name twice", sum);
// click empty space
await clickAt(pg, [300, 820]);
await snap(pg, "thermal-emptyclick");
// keyboard: Tab through the study panel
await pg.focus("#sim-tree");
const order = [];
for (let i = 0; i < 25; i++) { await pg.keyboard.press("Tab"); order.push(await pg.evaluate(() => { const a = document.activeElement; return `${a?.tagName}.${a?.className}|${(a?.getAttribute("aria-label") || a?.textContent || "").slice(0, 30)}`; })); }
console.log("TAB", order.join("\n  "));
// a warm-up: the time row in the legend must fit the card
await pg.keyboard.press("Escape");
await simCmd(pg, "transient");
await idle(pg);
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForTimeout(800);
await pg.waitForFunction(() => !window.__sv.sim.state().running, null, { timeout: 300000 });
await pg.waitForTimeout(600);
await snap(pg, "warmup-solved");
const lg = await pg.evaluate(() => { const l = document.querySelector("#sim-legend"), tm = l?.querySelector(".sim-time"); const r = l?.getBoundingClientRect(), over = tm ? [...tm.children].filter(c => { const b = c.getBoundingClientRect(); return b.width > 0 && (b.right > r.right + 1 || b.left < r.left - 1); }).map(c => c.className || c.tagName) : ["none"]; return { time: !!tm, over, scroll: l ? l.scrollWidth - l.clientWidth : -1 }; });
check("UX-13", lg.time && lg.over.length === 0 && lg.scroll <= 1, "Warm-up: the time slider, Play and the time stay inside the legend card", lg);
await finish(browser, pg);
