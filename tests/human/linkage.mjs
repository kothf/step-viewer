// Linkage from path by hand (docs/FRS-linkage.md LS1): every step is a click, drag or key press.
// LK-1 New ▾ ▸ Linkage from path… opens the window; with a path in it Find linkage has the focus;
// LK-2 Start from ▸ Oval puts in 16 points, the path closes, Find linkage is on;
// LK-3 a click on the drawing adds a point, a right-click on it removes it; a word typed as X is refused under
//      the table and the point stays;
// LK-4 Find linkage gives results with their deviation and transmission angle, the best one is picked;
// LK-5 the crank slider moves the linkage; Play turns it and Pause stops it;
// LK-6 Make assembly gives an assembly of four parts with a motion study holding a motor and a trace;
// LK-7 Russian: no English left in the window, axe finds nothing serious.
// LK-8 (LS2) Limits ▸ Longest bar: a word is refused under the limits, Find linkage is off until it is a number;
// LK-9 a shortest bar longer than the longest bar is named and keeps Find linkage off;
// LK-10 a fixed crank pivot is kept by the best result (Limits column says Kept) and drawn on the canvas;
// LK-11 Start from ▸ a sketch of the open part puts in its points and says they are in the sketch's own axes;
// LK-12 (LS4) Mechanism ▸ Slider-crank: Find gives slider-cranks with offset and stroke, the rocker pivot limit is hidden, the drawing shows no rocker;
// LK-13 Make assembly of a slider-crank gives ground with a rail, crank, connecting rod and slider, a rail mate and the crank study.
import { open, snap, check, finish, makeBlock } from "./lib.mjs";
import { axeOf } from "./appuxlib.mjs";

const { browser, pg } = await open("linkage");
const st = () => pg.evaluate(async () => {
  const s = (await window.__sv.linkage()).s;
  return s && { n: s.path.pts.length, closed: s.path.closed, results: s.results.length, pick: s.pick, theta: s.theta, running: s.running, playing: s.playing, bad: s.bad, note: s.note?.text ?? "" };
});
const found = async () => {
  for (let i = 0; i < 900; i++) { const s = await st(); if (s && !s.running && s.results > 0) return; await pg.waitForTimeout(200); }
  throw new Error("no linkage found in 3 minutes");
};
const openDlg = async () => {
  await pg.click("#new-more");
  await pg.click("#new-linkage");
  await pg.waitForSelector("#lk-dlg[open], dialog.lk-dlg[open]");
};

// LK-1
await openDlg();
const l1 = await pg.evaluate(() => ({ focus: document.activeElement?.className ?? "", title: document.querySelector(".lk-dlg h3")?.textContent }));
check("LK-1", /primary/.test(l1.focus) && /Linkage from path/.test(l1.title ?? ""), "the window opens from New ▾ with Find focused", l1, await snap(pg, "open"));

// LK-2
await pg.selectOption("[data-lk=preset]", "oval");
await pg.waitForTimeout(200);
const s2 = await st();
const l2 = await pg.evaluate(() => ({ rows: document.querySelectorAll("table.lk-pts tbody tr").length, closed: document.querySelector("[data-lk=closed]").checked, find: !document.querySelector("[data-lk=find]").disabled, note: document.querySelector("[data-v=lknote]")?.textContent }));
check("LK-2", s2.n === 16 && l2.rows === 16 && l2.closed && l2.find, "Oval puts in 16 points, the path closes, Find is on", { ...l2 }, await snap(pg, "oval"));

// LK-3
const box = await pg.$eval("canvas.lk-canvas", e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
const spot = [box[0] + box[2] * 0.12, box[1] + box[3] * 0.12];
await pg.mouse.click(...spot);
await pg.waitForTimeout(150);
const added = (await st()).n;
await pg.mouse.click(...spot, { button: "right" });
await pg.waitForTimeout(150);
const removed = (await st()).n;
const x0 = await pg.inputValue("[data-lkx='0']");
await pg.fill("[data-lkx='0']", "abc");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(150);
const l3 = await pg.evaluate(() => ({ bad: document.querySelector("[data-v=lkbad]")?.textContent ?? "", shown: !document.querySelector("[data-v=lkbad]").hidden, inv: document.querySelector("[data-lkx='0']").getAttribute("aria-invalid"), by: document.querySelector("[data-lkx='0']").getAttribute("aria-describedby") }));
const kept = (await pg.evaluate(async () => (await window.__sv.linkage()).s.path.pts[0][0]));
check("LK-3", added === 17 && removed === 16 && l3.shown && /type a number/.test(l3.bad) && l3.inv === "true" && l3.by === "lk-bad" && Math.abs(kept - parseFloat(x0)) < 1e-6,
  "click adds, right-click removes, a word is refused under the table and the point stays", { added, removed, ...l3, kept }, await snap(pg, "refused"));
await pg.fill("[data-lkx='0']", x0);
await pg.keyboard.press("Tab");

// LK-4
const t0 = Date.now();
await pg.click("[data-lk=find]");
await found();
const secs = (Date.now() - t0) / 1000;
const l4 = await pg.evaluate(() => ({ items: document.querySelectorAll("tr.lk-ritem").length, checked: document.querySelector("input[name=lk-r]:checked")?.value, dev: document.querySelector("[data-v=lkdev]")?.textContent, mu: document.querySelector("[data-v=lkmu]")?.textContent, make: !document.querySelector("[data-lk=make]").disabled, note: document.querySelector("[data-v=lknote]")?.textContent }));
check("LK-4", l4.items >= 1 && l4.checked === "0" && /%/.test(l4.dev ?? "") && /°/.test(l4.mu ?? "") && l4.make, "Find gives results with deviation and angle; the best is picked; Make is on", { ...l4, secs }, await snap(pg, "found"));

// LK-5
const th0 = (await st()).theta;
const sl = await pg.$eval("[data-lk=theta]", e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
await pg.mouse.click(sl[0] + sl[2] * 0.8, sl[1] + sl[3] / 2);
await pg.waitForTimeout(150);
const th1 = (await st()).theta;
await pg.click("[data-lk=play]");
await pg.waitForTimeout(700);
const p1 = await st();
const pressed = await pg.getAttribute("[data-lk=play]", "aria-pressed");
await pg.click("[data-lk=play]");
await pg.waitForTimeout(150);
const p2 = await st();
await pg.waitForTimeout(300);
const p3 = await st();
check("LK-5", Math.abs(th1 - th0) > 0.1 && p1.playing && pressed === "true" && Math.abs(p1.theta - th1) > 0.05 && !p2.playing && p2.theta === p3.theta,
  "the slider moves the crank; Play turns it, Pause stops it", { th0, th1, playing: p1.theta, pressed, stopped: p2.theta }, await snap(pg, "crank"));

// LK-6
await pg.click("[data-lk=make]");
await pg.waitForFunction(() => !document.querySelector(".lk-dlg"), null, { timeout: 20000 });
await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.asm.doc.components.length >= 4, null, { timeout: 120000 });
await pg.waitForTimeout(3000);
const l6 = await pg.evaluate(() => {
  const d = window.__sv.asm.doc, m = d.motions?.[0];
  return { comps: d.components.length, parts: Object.keys(d.parts).length, mates: d.mates.length, study: m?.name, motor: !!m?.tracks?.some(t => t.kind === "motor"), trace: (m?.traces ?? []).length, asm: document.getElementById("app").classList.contains("asm") };
});
check("LK-6", l6.asm && l6.comps === 4 && l6.study === "Crank turn" && l6.motor && l6.trace === 1, "Make assembly gives four parts and a motion study with a motor and a trace", l6, await snap(pg, "assembly"));

// LK-7
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());
await openDlg();
await pg.click("[data-lk=find]");
await found();
const ru = await pg.$eval(".lk-dlg", e => e.innerText + "\n" + [...e.querySelectorAll("[aria-label],[title],[aria-description]")].map(x => [x.getAttribute("aria-label"), x.getAttribute("title"), x.getAttribute("aria-description")].filter(Boolean).join("\n")).join("\n"));
const english = ru.split("\n").filter(l => (l.match(/[A-Za-z]{3,}/g) ?? []).some(w => !/^(mm|Grashof|Delete)$/.test(w)));
const bad = await axeOf(pg, ".lk-dlg");
check("LK-7", english.length === 0 && bad.length === 0, "Russian: no English left in the window; axe finds nothing serious", { english: english.slice(0, 8), bad }, await snap(pg, "russian"));
await pg.evaluate(() => document.querySelector("#lang-btn")?.click());

// LK-8
await pg.click("[data-lk=cancel]");
await pg.waitForSelector("dialog.lk-dlg", { state: "detached" });
await openDlg();
await pg.selectOption("[data-lk=preset]", "oval");
await pg.click("details.lk-lim > summary");
await pg.check("[data-lkon=max]");
await pg.fill("[data-lkl=max]", "abc");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(150);
const limUi = () => pg.evaluate(() => ({ bad: document.querySelector("[data-v=lklimbad]").textContent, shown: !document.querySelector("[data-v=lklimbad]").hidden, find: !document.querySelector("[data-lk=find]").disabled, inv: document.querySelector("[data-lkl=max]").getAttribute("aria-invalid"), n: document.querySelector("[data-v=lklimn]").textContent }));
const l8 = await limUi();
await pg.fill("[data-lkl=max]", "150");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(150);
const l8b = await limUi();
check("LK-8", l8.shown && /type a number/.test(l8.bad) && !l8.find && l8.inv === "true" && !l8b.shown && l8b.find && /1 on/.test(l8b.n),
  "a word as the longest bar is refused under the limits and keeps Find off; a number turns it back on", { l8, l8b }, await snap(pg, "limit-refused"));

// LK-9
await pg.check("[data-lkon=min]");
await pg.fill("[data-lkl=min]", "200");
await pg.keyboard.press("Tab");
await pg.waitForTimeout(150);
const l9 = await limUi();
check("LK-9", l9.shown && /shortest bar is set longer/.test(l9.bad) && !l9.find, "a shortest bar longer than the longest is named and Find stays off", l9, await snap(pg, "limit-clash"));
await pg.uncheck("[data-lkon=min]");
await pg.uncheck("[data-lkon=max]");

// LK-10
await pg.check("[data-lkon=a0]");
await pg.fill("[data-lkl=a0x]", "0");
await pg.fill("[data-lkl=a0y]", "-60");
await pg.keyboard.press("Tab");
await pg.click("[data-lk=find]");
await found();
const l10 = await pg.evaluate(async () => {
  const s = (await window.__sv.linkage()).s, r = s.results[0];
  return { a0: r.linkage.a0, misses: r.misses, cell: document.querySelector("tr.lk-ritem [data-v=lkmiss]")?.textContent, dev: document.querySelector("[data-v=lkdev]")?.textContent };
});
check("LK-10", Math.hypot(l10.a0[0], l10.a0[1] + 60) < 0.01 && !l10.misses.length && l10.cell === "Kept",
  "the best linkage keeps the fixed crank pivot and the Limits column says Kept", l10, await snap(pg, "fixed-pivot"));
await pg.uncheck("[data-lkon=a0]");

// LK-11
await pg.click("[data-lk=cancel]");
await pg.waitForSelector("dialog.lk-dlg", { state: "detached" });
await makeBlock(pg, 100, 60, 20);
await openDlg();
const opt = await pg.$eval("[data-lk=preset] optgroup option", o => o.value).catch(() => null);
if (opt) await pg.selectOption("[data-lk=preset]", opt);
await pg.waitForTimeout(200);
const l11 = { opt, ...(await st()) };
check("LK-11", !!opt && l11.n === 16 && l11.closed && /own axes/.test(l11.note), "a sketch of the open part gives 16 points on its closed outline, in the sketch's own axes", l11, await snap(pg, "from-sketch"));
await pg.click("[data-lk=cancel]");

// LK-12
await openDlg();
await pg.selectOption("[data-lk=preset]", "oval");
await pg.selectOption("[data-lk=mech]", "slider");
const why12 = await pg.evaluate(() => ({ b0: document.querySelector("[data-v=lkb0row]").hidden, res: !!document.querySelector("tr.lk-ritem") }));
await pg.click("[data-lk=find]");
await found();
const l12 = await pg.evaluate(async () => {
  const s = (await window.__sv.linkage()).s, r = s.results[0];
  return { slider: !!r.linkage.slider, c: r.linkage.c, off: document.querySelector("[data-v=lkoff]")?.textContent, stroke: document.querySelector("[data-v=lkstroke]")?.textContent, dev: document.querySelector("[data-v=lkdev]")?.textContent, kind: localStorage.getItem("mc:linkageKind") };
});
check("LK-12", why12.b0 && !why12.res && l12.slider && l12.c === 0 && /\d/.test(l12.off ?? "") && /\d/.test(l12.stroke ?? "") && /%/.test(l12.dev ?? "") && l12.kind === "slider",
  "Slider-crank finds slider-cranks with offset and stroke and hides the rocker pivot limit", { ...why12, ...l12 }, await snap(pg, "slider"));

// LK-13
await pg.click("[data-lk=make]");
await pg.waitForFunction(() => !document.querySelector(".lk-dlg"), null, { timeout: 20000 });
await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.asm.doc.components.length >= 4, null, { timeout: 120000 });
await pg.waitForTimeout(3000);
const l13 = await pg.evaluate(() => {
  const d = window.__sv.asm.doc, m = d.motions?.[0];
  return { names: d.components.map(c => c.name), mates: d.mates.map(x => x.name), study: m?.name, motor: !!m?.tracks?.some(t => t.kind === "motor"), trace: (m?.traces ?? []).length };
});
check("LK-13", l13.names.length === 4 && l13.names.some(n => /Slider/.test(n)) && l13.mates.includes("Slider rail") && l13.study === "Crank turn" && l13.motor && l13.trace === 1,
  "Make assembly of a slider-crank gives four parts with a slider on a rail and the crank study", l13, await snap(pg, "slider-assembly"));

await finish(browser, pg);
