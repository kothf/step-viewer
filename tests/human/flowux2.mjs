// Flow analysis, full UI/UX tests, wind tunnel (list: /mnt/project-files/tests/flow-uiux-tests.md; ids T and the
// tunnel rows of S, P, K, W, L). A block made by clicks; every action is a click or key, __sv only read.
import { open, snap, idle, check, finish, makeBlock, results, OUT } from "./lib.mjs";
import { flowOf, barBtn, toasts, focusOf, fieldOf, typeInto, axe, unnamed, linesOf, stutter, englishLeft, sideways, clipped } from "./flowuxlib.mjs";
import { writeFileSync } from "node:fs";

const { browser, pg } = await open("flowux2");
await makeBlock(pg, 100, 60, 20);
await pg.keyboard.press("Escape");
await pg.mouse.move(700, 450);
await pg.keyboard.press("0");
await pg.waitForTimeout(900);
const flow = () => flowOf(pg);
const txt = v => pg.evaluate(v => document.querySelector(`#sim-tree [data-v="${v}"]`)?.textContent ?? null, v);
const F = k => `#sim-tree [data-k="${k}"]`;

await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(200);
await pg.click('#sim-tree [data-a="newtunnel"]');
await idle(pg); await pg.waitForTimeout(500);

// ---------- T. set-up ----------
const f1 = await flow();
const t1 = { re: await txt("tre"), mach: await txt("tmach"), box: await txt("tbox"), solve: await barBtn(pg, "solve"), speed: await pg.inputValue(F("tspeed")) };
check("T1", f1.fluid?.name === "Air" && f1.marks.includes("tunnel") && f1.marks.some(m => m.startsWith("wind:")) && !!t1.re && !!t1.mach && t1.solve && !t1.solve.dis && t1.speed === "10", "A new wind tunnel study is ready to solve: air, 10 m/s, tunnel and wind arrow drawn, Reynolds and Mach shown", t1, await snap(pg, "new"));
const t2 = [];
for (const [text, si] of [["72 km/h", 20], ["60 mph", 26.8224], ["10", 10]]) {
  await typeInto(pg, F("tspeed"), text);
  await idle(pg);
  t2.push({ text, shown: await pg.inputValue(F("tspeed")), v: (await flow()).tunnel.speed, si });
}
check("T2", t2.every(x => x.shown === x.text && Math.abs(x.v - x.si) < 1e-6), "Wind speed accepts units and shows them back as typed", t2);
// T6: focus after a change (Tab went on to the next control)
const t6 = await focusOf(pg);
check("T6", t6.tag !== "body" && t6.within === "#sim-tree", "After a change the keyboard stays in the tab (Tab went to the next control)", t6);
// T3: bad speed
const bad = async (sel, text, re) => {
  const before = await pg.inputValue(sel), n0 = (await toasts(pg)).length;
  await typeInto(pg, sel, text);
  const fd = await fieldOf(pg, sel), ts = (await toasts(pg)).slice(n0);
  return { ok: fd.invalid && fd.value === text && fd.msg.some(m => m.shown && re.test(m.text)) && !ts.length, field: fd, toasts: ts, before };
};
const t3 = await bad(F("tspeed"), "fast", /m\/s/), img3 = await snap(pg, "speed-bad");
const t3s = await barBtn(pg, "solve"), t3k = (await flow()).tunnel.speed;
check("T3", t3.ok && t3k === 10, "A bad wind speed is refused at the field with what to type; the typed text stays; the stored speed is unchanged", { ...t3, stored: t3k, solve: t3s }, img3);
await typeInto(pg, F("tspeed"), "10"); await idle(pg);
const t3c = await fieldOf(pg, F("tspeed"));
check("T3b", !t3c.invalid && !t3c.msg.some(m => m.shown), "A good value removes the message", t3c);
const t4 = await bad('#sim-tree [data-k="tsize"][data-s="ahead"]', "200", /0\.5.*50/), img4 = await snap(pg, "size-bad");
check("T4", t4.ok, "A tunnel room value out of range is refused at the field, which says the range; the typed text stays", t4, img4);
await typeInto(pg, '#sim-tree [data-k="tsize"][data-s="ahead"]', "3"); await idle(pg);
const t5a = await bad(F("tarea"), "big", /m²|cm²/), t5b = await bad(F("tlength"), "long", /mm|m\b/);
await typeInto(pg, F("tarea"), ""); await typeInto(pg, F("tlength"), ""); await idle(pg);
const t5c = await pg.evaluate(() => ["tarea", "tlength"].map(k => { const e = document.querySelector(`#sim-tree [data-k="${k}"]`); return { v: e.value, ph: e.placeholder, bad: e.getAttribute("aria-invalid") }; }));
check("T5", t5a.ok && t5b.ok && t5c.every(x => x.v === "" && x.ph && x.bad !== "true"), "Reference area and length: a bad value is refused at the field; empty goes back to automatic and the placeholder says the automatic value", { t5a, t5b, t5c });
// T7: choices
const t7 = await pg.evaluate(() => { const o = k => [...document.querySelectorAll(`#sim-tree [data-k="${k}"] option`)].map(x => x.textContent.trim()); const lab = k => document.querySelector(`#sim-tree [data-k="${k}"]`)?.closest("label")?.querySelector("span")?.textContent; return { wind: o("twind"), up: o("tup"), sym: o("tsym"), ground: o("tground"), labels: ["twind", "tup", "tsym", "tground"].map(lab) }; });
check("T7", t7.wind.length === 6 && t7.up.length === 4 && !t7.up.some(x => /X/.test(x)) && t7.sym.length === 5 && !t7.sym.some(x => /X/.test(x)) && t7.labels.every(Boolean), "Direction, ground, up and symmetry are labelled choices; up along the wind and a symmetry plane across it are not offered", t7);
// T13 + T14 + T8
await pg.selectOption(F("tground"), "fixed"); await idle(pg);
const m13a = (await flow()).marks;
await pg.selectOption(F("tground"), "none"); await idle(pg);
await pg.selectOption(F("tsym"), "m1"); await idle(pg); await pg.waitForTimeout(300);
const m13b = (await flow()).marks, note14 = await txt("tsymnote"), img13 = await snap(pg, "symmetry");
check("T13", m13a.some(m => m.startsWith("ground:")) && m13b.includes("symmetry:Y") && !m13b.some(m => m.startsWith("ground:")), "Ground and symmetry plane on the model follow each change at once", { m13a, m13b }, img13);
const n8 = (await toasts(pg)).length;
await pg.selectOption(F("twind"), "+Y"); await idle(pg); await pg.waitForTimeout(300);
const f8 = await flow(), t8 = (await toasts(pg)).slice(n8), said8 = await pg.evaluate(() => document.querySelector("#sim-tree .sim-tunnel")?.textContent ?? "");
check("T8", !f8.tunnel.symmetry && (t8.some(x => /symmetry/i.test(x)) || /symmetry plane .*(dropped|removed|no longer)/i.test(said8)), "Changing the wind so the symmetry plane no longer fits says that the plane was dropped", { symmetry: f8.tunnel.symmetry ?? null, toasts: t8 });
await pg.keyboard.press("Control+z"); await idle(pg);
await pg.selectOption(F("twind"), "+X").catch(() => {}); await idle(pg);
await pg.selectOption(F("tsym"), "o1"); await idle(pg); await pg.waitForTimeout(300);
const bad14 = await pg.evaluate(() => { const e = document.querySelector('#sim-tree [data-v="tsymbad"]'), s = document.querySelector('#sim-tree [data-k="tsym"]'); return e ? { text: e.textContent, role: e.getAttribute("role"), invalid: s.getAttribute("aria-invalid"), by: (s.getAttribute("aria-describedby") ?? "") === e.id && !!e.id } : null; });
const s14 = await barBtn(pg, "solve");
check("T14", /half/.test(note14 ?? "") && /both halves/.test(note14 ?? "") && (bad14 ? /Pick another/.test(bad14.text) && bad14.invalid === "true" && bad14.by && s14.dis && /symmetry/i.test(s14.why) : true), "The symmetry note says which half is solved and that forces count for both; a plane that misses the model is an error at the field and Solve says why", { note14, bad14, solve: s14 }, await snap(pg, "symmetry-bad"));
await pg.selectOption(F("tsym"), ""); await idle(pg);
// T9: blockage
await typeInto(pg, '#sim-tree [data-k="tsize"][data-s="side"]', "0.5"); await idle(pg);
await typeInto(pg, '#sim-tree [data-k="tsize"][data-s="above"]', "0.5"); await idle(pg);
await pg.waitForSelector('#sim-tree [data-v="tblockwarn"]', { timeout: 5000 }).catch(() => {});
const w9 = await pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="tblockwarn"]'); return p ? { text: p.textContent, btn: p.querySelector("button")?.textContent, before: getComputedStyle(p, "::before").content, role: p.getAttribute("role") } : null; }), b9 = await txt("tblock"), img9 = await snap(pg, "blockage");
if (w9) { await pg.click('#sim-tree [data-a="tlarger"]'); await idle(pg); }
const a9 = { warn: await txt("tblockwarn"), block: await txt("tblock"), focus: await focusOf(pg) };
await pg.keyboard.press("Control+z"); await idle(pg);
const u9 = await txt("tblockwarn");
check("T9", w9 && /3 %/.test(w9.text) && /drag/.test(w9.text) && /larger/.test(w9.btn ?? "") && !a9.warn && !!u9 && a9.focus.tag !== "body", "The blockage warning says the limit and the effect and offers Make the tunnel larger: one press fixes it, one undo takes it back, the keyboard is not lost", { w9, b9, a9, undone: !!u9 }, img9);
await pg.keyboard.press("Control+z"); await idle(pg); await pg.keyboard.press("Control+z"); await idle(pg);
// T10: Mach
await typeInto(pg, F("tspeed"), "150"); await idle(pg);
const w10 = await pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="tmachwarn"]'); return p ? { text: p.textContent, before: getComputedStyle(p, "::before").content, weight: getComputedStyle(p).fontWeight } : null; }), s10 = await barBtn(pg, "solve"), img10 = await snap(pg, "mach");
check("T10", w10 && /Mach 0\.3/.test(w10.text) && /rough/.test(w10.text) && !s10.dis, "Above Mach 0.3 a warning says what it means for the numbers and Solve stays allowed", { w10, solve: s10.dis }, img10);
check("T11", w10 && w10.before && w10.before !== "none" && w10.before !== '""' && w9?.before && w9.before !== "none", "A warning differs from a note by more than colour (a sign before it)", { mach: w10?.before, block: w9?.before });
await typeInto(pg, F("tspeed"), "10"); await idle(pg);
// T12: Show tunnel
await pg.click('#sim-tools [data-s="tzoom"]'); await pg.waitForTimeout(1200);
const z1 = { bar: (await barBtn(pg, "tzoom")).on, tab: await pg.getAttribute('#sim-tree [data-a="tzoom"]', "aria-pressed") }, img12 = await snap(pg, "tunnel-box");
await pg.click('#sim-tree [data-a="tzoom"]'); await pg.waitForTimeout(1200);
const z2 = { bar: (await barBtn(pg, "tzoom")).on, tab: await pg.getAttribute('#sim-tree [data-a="tzoom"]', "aria-pressed"), focus: await focusOf(pg) };
check("T12", z1.bar === "true" && z1.tab === "true" && z2.bar === "false" && z2.tab === "false" && z2.focus.a === "tzoom", "Show tunnel is a toggle with a pressed state on the bar and in the tab; both stay in step; the keyboard stays on it", { z1, z2 }, img12);
const t15 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-tunnel .sim-note")].map(e => e.textContent).find(x => /L = /.test(x)) ?? null);
check("T15", /largest size, [\d.]+ ?(mm|m)/.test(t15 ?? ""), "What L means is on screen, with its value", { t15 });
const t16 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree label[title]")].map(l => { const c = l.querySelector("input, select"); const d = c ? (c.getAttribute("aria-description") || (c.getAttribute("aria-describedby") ?? "").split(/\s+/).map(i => document.getElementById(i)?.textContent ?? "").join("")) : (l.getAttribute("aria-description") || l.tabIndex >= 0 ? "x" : ""); return { label: l.textContent.trim().slice(0, 30), ok: !!d }; }));
check("T16", t16.every(x => x.ok), "Help kept in a tooltip is also given to the control (a screen reader reads it, no mouse needed)", t16.filter(x => !x.ok));

// ---------- S / P. solve and results ----------
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForSelector('#st-sim:not([hidden]) [data-a="simstop"]', { timeout: 8000 }).catch(() => {});
const run = await pg.evaluate(() => { const b = document.querySelector("#st-sim"); return { shown: !!b && !b.hidden, text: b?.querySelector(".st-sim-t")?.textContent, bar: b?.querySelector("[role=progressbar]")?.getAttribute("aria-valuenow"), stop: !!b?.querySelector('[data-a="simstop"]'), fields: [...document.querySelectorAll("#sim-tree input, #sim-tree select")].filter(e => e.offsetParent).map(e => e.disabled) }; });
check("S5t", run.shown && run.stop && !!run.text && run.fields.every(Boolean), "While the tunnel solves: stage, progress and Stop in the status bar; the set-up fields are disabled", run, await snap(pg, "solving"));
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 900000 });
await pg.waitForTimeout(1500);
const p3 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table.sim-forcetable, #sim-tree table.sim-momenttable")].map(tb => ({ cls: tb.className, name: tb.getAttribute("aria-label") || tb.querySelector("caption")?.textContent || "", heads: [...tb.querySelectorAll("thead th")].map(h => h.textContent.trim() || h.getAttribute("aria-label") || ""), scope: [...tb.querySelectorAll("tbody th")].every(h => h.getAttribute("scope") === "row") && tb.querySelectorAll("tbody th").length > 0, cells: [...tb.querySelectorAll("tbody td")].map(c => c.textContent.trim()), about: tb.parentElement.textContent.includes("middle of the model") })));
check("P3", p3.length === 2 && p3.every(x => x.name && x.heads.every(Boolean) && x.scope && x.cells.every(c => /\d/.test(c))) && p3[1].about, "Forces and moments tables: named, every column headed, row headers, units in the cells; what the moments are taken about is on screen", p3, await snap(pg, "results"));
const res = await pg.evaluate(() => Object.fromEntries(["tsplit", "tref", "treflen", "fregime", "fmaxv", "flowgrid", "tmean", "tblockr"].map(k => [k, document.querySelector(`#sim-tree [data-v="${k}"]`)?.textContent ?? null])));
check("P1t", /m²/.test(res.tref ?? "") && /mm|m/.test(res.treflen ?? "") && /cells/.test(res.flowgrid ?? "") && /m\/s/.test(res.fmaxv ?? ""), "Tunnel results carry units; the grid line says cells and time", res);
await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice"); }, null, { timeout: 60000 }).catch(() => {});
await pg.waitForTimeout(800);
const p12 = await snap(pg, "plots");
check("P12", (await flow()).plot.shown.includes("slice"), "Streamlines and the cut plane around the model 👁", (await flow()).plot.shown, p12);
// keyboard and axe
const k5 = { tree: await unnamed(pg, "#sim-tree"), bar: await unnamed(pg, "#sim-tools"), legend: await unnamed(pg, "#sim-legend") };
check("K5t", Object.values(k5).every(a => !a.length), "Every control of the wind tunnel screens has an accessible name", k5);
const k6 = { tree: await axe(pg, "#sim-tree"), bar: await axe(pg, "#sim-tools"), legend: await axe(pg, "#sim-legend") };
check("K6t", Object.values(k6).every(a => !a.length), "axe finds nothing serious or critical in the wind tunnel screens", k6);

// ---------- L. language ----------
const lines = { tree: await linesOf(pg, "#sim-tree"), bar: await linesOf(pg, "#sim-tools"), legend: await linesOf(pg, "#sim-legend") };
writeFileSync(`${OUT}/flowux2-text-en.txt`, Object.entries(lines).map(([k, v]) => `## ${k}\n${v.join("\n")}`).join("\n\n"));
const st = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, stutter(v)]).filter(([, v]) => v.length));
check("L2", !Object.keys(st).length, "No word stutters in the wind tunnel tab and its results", st);
const all = Object.values(lines).flat();
check("L7t", !all.some(x => /E-FL-|undefined|NaN|\{[a-z]+\}/.test(x)), "No error codes, placeholders, undefined or NaN on screen", all.filter(x => /E-FL-|undefined|NaN|\{[a-z]+\}/.test(x)));

// ---------- W. widths ----------
for (const [id, w, h] of [["W1t", 1280, 800], ["W2t", 1024, 768], ["W4t", 375, 740]]) {
  await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(600);
  const d = { side: await sideways(pg), clipped: await clipped(pg, "#sim-tree"), tables: await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table")].filter(tb => tb.offsetParent).map(tb => tb.scrollWidth - tb.parentElement.clientWidth)) };
  check(id, d.side.page <= 0 && Object.entries(d.side).every(([k, v]) => k === "page" || v <= 1) && !d.clipped.length && d.tables.every(x => x <= 1), `${w} px, wind tunnel: no sideways scroll, nothing cut off, the tables fit`, d, await snap(pg, `w${w}`));
}
await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(400);

// Russian
await pg.click("#lang-btn"); await pg.waitForTimeout(600);
const ru = { tree: await linesOf(pg, "#sim-tree"), bar: await linesOf(pg, "#sim-tools"), legend: await linesOf(pg, "#sim-legend") };
writeFileSync(`${OUT}/flowux2-text-ru.txt`, Object.entries(ru).map(([k, v]) => `## ${k}\n${v.join("\n")}`).join("\n\n"));
const left = Object.fromEntries(Object.entries(ru).map(([k, v]) => [k, englishLeft(v, [/^Wind$/, /^tunnel$/, /^Air$/])]).filter(([, v]) => v.length));
const cut = { tree: await clipped(pg, "#sim-tree"), bar: await clipped(pg, "#sim-tools"), side: await sideways(pg) };
check("L5t", !Object.keys(left).length, "Russian: nothing English left in the wind tunnel screens", left, await snap(pg, "ru"));
check("L6t", !cut.tree.length && !cut.bar.length && cut.side.page <= 0 && (cut.side["#sim-tree"] ?? 0) <= 1, "Russian: nothing is cut off and nothing scrolls sideways", cut);
const stru = Object.fromEntries(Object.entries(ru).map(([k, v]) => [k, stutter(v)]).filter(([, v]) => v.length));
check("L2ru", !Object.keys(stru).length, "Russian: no word stutters in the wind tunnel screens", stru);
await pg.click("#lang-btn"); await pg.waitForTimeout(400);

check("H7t", pg.errors.length === 0, "No console errors during the run", { errors: pg.errors.slice(0, 8) });
writeFileSync(`${OUT}/flowux2-results.json`, JSON.stringify(results, null, 1));
await finish(browser, pg);
