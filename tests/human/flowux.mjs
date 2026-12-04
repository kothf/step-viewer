// Flow analysis, full UI/UX tests, internal flow (list: /mnt/project-files/tests/flow-uiux-tests.md; ids E, F, O, R,
// S, P, K, A, W, L, H). A tube made by clicks; every action is a click or key, __sv only read. ONLY = comma list of
// ids' first letters to keep (the set-up always runs).
import { open, snap, idle, screenOf, clickAt, check, finish, results, OUT } from "./lib.mjs";
import { makeTube, flowOf, regionOf, regionLine, barBtn, toasts, focusOf, fieldOf, typeInto, axe, unnamed, linesOf, stutter, englishLeft, sideways, clipped } from "./flowuxlib.mjs";
import { writeFileSync } from "node:fs";

const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null, on = k => !ONLY || ONLY.includes(k);
const { browser, pg } = await open("flowux");
const R = 15, r = 10, L = 80;
await makeTube(pg, R, r, L);
const flow = () => flowOf(pg), tree = sel => pg.evaluate(sel => document.querySelector(`#sim-tree ${sel}`)?.textContent?.trim() ?? null, sel);
const q = (sel, fn) => pg.evaluate(([sel, fn]) => { const e = document.querySelector(sel); return e ? new Function("e", `return (${fn})(e)`)(e) : null; }, [sel, fn.toString()]);

// ---------- E. entry ----------
await pg.click("#cm-t-simulation");
await pg.click('#sim-tools [data-s="mode-flow"]');
await pg.waitForTimeout(250);
const card = await pg.evaluate(() => { const c = document.querySelector("#sim-tree .sim-empty"); return c ? { text: c.querySelector("p")?.textContent ?? "", buttons: [...c.querySelectorAll("button")].map(b => ({ text: b.textContent.trim(), primary: b.classList.contains("primary") })) } : null; });
check("E1", card && card.text.length > 40 && card.buttons.length === 2 && card.buttons.filter(b => b.primary).length === 1, "Start card: one sentence on what a flow study gives, two actions, one primary", card, await snap(pg, "empty"));
const modes = await pg.evaluate(() => { const g = document.querySelector("#sim-tools .sim-mode"); return { role: g?.getAttribute("role"), label: g?.getAttribute("aria-label"), items: [...(g?.querySelectorAll("button") ?? [])].map(b => ({ name: b.textContent.trim(), role: b.getAttribute("role"), checked: b.getAttribute("aria-checked"), on: b.classList.contains("on") })) }; });
check("E2", modes.role === "radiogroup" && !!modes.label && modes.items.length === 3 && modes.items.filter(m => m.checked === "true").length === 1 && modes.items.every(m => m.role === "radio" && m.name), "The analysis switch is a named group of three radio buttons, one checked", modes);
const offs = {};
for (const s of ["fluid", "inflow", "invel", "pressure", "region", "solve", "results"]) offs[s] = await barBtn(pg, s);
await pg.hover('#sim-tools [data-s="inflow"]', { force: true }).catch(() => {}); await pg.waitForTimeout(700);
const tip3 = await pg.evaluate(() => { const e = document.querySelector("#cm-tip"); return e && !e.hidden ? e.textContent : ""; });
await pg.mouse.move(700, 450);
check("E3", Object.values(offs).every(b => b && b.dis && /Start a flow study first/.test(b.why)) && /Start a flow study first/.test(tip3) && Object.values(offs).every(b => /Start a flow study first/.test(`${b.desc} ${b.title}`)),
  "With no study the flow commands are off and each says why, on hover and to a screen reader", { tip: tip3, sr: Object.fromEntries(Object.entries(offs).map(([k, b]) => [k, b?.desc || "(none)"])) });
await pg.click('#sim-tree [data-a="newflow"]');
await idle(pg);
const l4 = await regionLine(pg), none4 = await tree(".sim-openings .sim-none"), f4 = await flow();
check("E4", f4.fluid?.name === "Water" && l4?.state === "empty" && /Click/.test(l4.text) && /None yet/.test(none4 ?? ""), "A new study: water, the Region line says what to click, the list says none yet", { l4, none4 }, await snap(pg, "new"));
const none5 = await tree('[data-v="flownone"]'), solve5 = await q('#sim-tree [data-a="fsolve"]', e => ({ dis: e.disabled, title: e.title }));
check("E5", /Not solved yet\./.test(none5 ?? "") && (none5 ?? "").length > 20 && solve5?.dis, "Beside the blocked Solve the text says what is missing", { none5, solve5 });
await pg.click("#cm-t-features"); await pg.waitForTimeout(200);
await pg.click("#cm-t-simulation"); await pg.waitForTimeout(300);
const e7 = await pg.evaluate(() => ({ mode: document.querySelector('#sim-tools [data-s="mode-flow"]')?.getAttribute("aria-checked"), name: document.querySelector("#sim-tree .sim-head")?.textContent?.trim().slice(0, 30), sec: !!document.querySelector("#sim-tree .sim-fluid") }));
check("E7", e7.mode === "true" && e7.sec, "Leaving the Simulation tab and coming back keeps Flow and the study", e7);

// ---------- F. fluid ----------
if (on("F")) {
  await pg.selectOption('#sim-tree [data-k="fluid"]', { label: "Air" });
  await idle(pg);
  const f1 = { rho: await tree('[data-v="frho"]'), mu: await tree('[data-v="fmu"]'), note: await tree(".sim-fluid .sim-note") };
  check("F1", /kg\/m³/.test(f1.rho ?? "") && /mPa·s/.test(f1.mu ?? "") && /20 °C/.test(f1.note ?? ""), "A library fluid shows density and viscosity with units and their temperature", f1);
  await pg.selectOption('#sim-tree [data-k="fluid"]', "@custom");
  await idle(pg);
  const rho2 = await fieldOf(pg, '#sim-tree [data-k="frho"]'), mu2 = await fieldOf(pg, '#sim-tree [data-k="fmu"]'), units2 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-fluid .pm-in .muted")].map(e => e.textContent));
  check("F2", rho2 && mu2 && rho2.label === "Density" && mu2.label === "Viscosity" && Math.abs(Number(rho2.value) - 1.204) < 0.01 && units2.join() === "kg/m³,mPa·s", "My own fluid: labelled fields with units, starting from the fluid before", { rho2, mu2, units2 }, await snap(pg, "fluid-own"));
  for (const [id, k, word] of [["F3", "frho", "density"], ["F4", "fmu", "viscosity"]]) {
    const sel = `#sim-tree [data-k="${k}"]`, before = (await fieldOf(pg, sel)).value;
    await typeInto(pg, sel, "abc");
    const fd = await fieldOf(pg, sel), ts = await toasts(pg), img = await snap(pg, `fluid-bad-${k}`);
    const at = fd?.invalid && fd.msg.some(m => m.shown && new RegExp(word, "i").test(m.text));
    check(id, at && fd.value === "abc", `A bad ${word} is refused at the field with what to type, and the typed text stays`, { field: fd, toasts: ts, before }, img);
    await typeInto(pg, sel, before);
  }
  await typeInto(pg, '#sim-tree [data-k="frho"]', "998,2");
  await idle(pg);
  const f5 = (await flow()).fluid;
  check("F5", Math.abs(f5.rho - 998.2) < 1e-9, "A comma decimal is taken", f5);
  const undoTip = await pg.evaluate(() => { const b = document.querySelector('#mc-quick [data-c="undo"], #mc-quick [data-q="undo"], [data-c="undo"]'); return b ? (b.title || b.getAttribute("aria-label")) : null; });
  await pg.keyboard.press("Escape"); await pg.mouse.move(700, 450);
  await pg.keyboard.press("Control+z"); await idle(pg);
  const f6a = (await flow()).fluid;
  await pg.keyboard.press("Control+z"); await idle(pg);
  await pg.keyboard.press("Control+z"); await idle(pg);
  const f6b = (await flow()).fluid, shown6 = await q('#sim-tree [data-k="fluid"]', e => e.selectedOptions[0]?.textContent);
  check("F6", Math.abs(f6a.rho - 1.204) < 0.01 && f6b.name === "Water" && shown6 === "Water", "Each fluid change is one undo step; undo puts water back and the tab shows it", { undoTip, f6a, f6b, shown6 });
  check("A1", undoTip !== null && /Fluid|Undo/.test(undoTip ?? ""), "The Undo button's tooltip names the step", { undoTip });
  await pg.click('#sim-tools [data-s="fluid"]'); await pg.waitForTimeout(250);
  const f7 = await focusOf(pg);
  check("F7", f7.k === "fluid", "The Fluid button puts the keyboard on the fluid choice", f7);
}

// ---------- O. openings ----------
const topRim = await screenOf(pg, [(R + r) / 2, 0, L]);
await pg.mouse.move(topRim[0] - 4, topRim[1]); await pg.mouse.move(topRim[0], topRim[1]);
await pg.waitForTimeout(400);
const o1 = await pg.evaluate(() => { const c = window.__sv.viewer.renderer.domElement; return { lid: c.dataset.flowLid, title: c.title, cursor: getComputedStyle(c).cursor, hover: !!window.__sv.sim.state().flow.hover, marks: window.__sv.sim.state().flow.marks }; });
check("O1", o1.hover && o1.lid === "1" && /Click/.test(o1.title) && o1.cursor !== "auto" && o1.cursor !== "default", "Hovering a pipe end lights it, changes the cursor and a tooltip says what a click does", o1, await snap(pg, "hover"));
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const o2 = { focus: await focusOf(pg), lid: await pg.evaluate(() => document.querySelector('#sim-pm [data-v="olid"]')?.textContent), sel: await pg.evaluate(() => { const e = document.activeElement; return e?.selectionStart === 0 && e?.selectionEnd === e?.value.length; }) };
check("O2", o2.focus.k === "oval" && /Ø 20/.test(o2.lid ?? "") && o2.sel, "A click opens the Opening panel with the value focused and selected; the panel names the pipe end", o2, await snap(pg, "panel"));
const o4 = await pg.evaluate(() => ({ labels: [...document.querySelectorAll("#sim-pm .pm-field > span:first-child")].map(e => e.textContent), legends: [...document.querySelectorAll("#sim-pm legend")].map(e => e.textContent), unit: document.querySelector("#sim-pm .pm-in .muted")?.textContent, hint: document.querySelector("#sim-pm .pm-group:last-of-type .sim-note")?.textContent, name: document.querySelector('#sim-pm [data-k="name"]')?.value, kind: document.querySelector('#sim-pm [data-k="okind"]')?.value }));
check("O4", o4.labels.join() === "Name,Type,Flow rate" && !!o4.unit && /L\/min/.test(o4.hint ?? ""), "Every field has a visible label, the unit stands beside a bare number, the hint gives examples with units", o4);
// O10: ✓ with nothing typed
await pg.click("#sim-pm .pm-ok"); await pg.waitForTimeout(250);
const o10 = { open: await pg.isVisible("#sim-pm .pm-ok"), field: await fieldOf(pg, '#sim-pm [data-k="oval"]'), focus: await focusOf(pg) };
check("O10", o10.open && o10.field?.invalid && o10.field.msg.some(m => m.shown && m.role === "alert") && o10.focus.k === "oval", "✓ with no value keeps the panel, says the problem at the field and puts the keyboard there", o10, await snap(pg, "panel-empty"));
// O6: a bad value
await typeInto(pg, '#sim-pm [data-k="oval"]', "fast");
const o6 = await fieldOf(pg, '#sim-pm [data-k="oval"]'), img6 = await snap(pg, "panel-bad");
check("O6", o6?.invalid && o6.msg.some(m => m.shown && /Not a flow rate/.test(m.text) && /L\/min/.test(m.text)) && o6.value === "fast", "A bad value: message at the field with the fix, marked invalid and described by the message; the typed text stays", o6, img6);
await typeInto(pg, '#sim-pm [data-k="oval"]', "2 L/min");
const o7 = await fieldOf(pg, '#sim-pm [data-k="oval"]');
check("O7", !o7.invalid && !(await pg.$('#sim-pm [data-v="ovalbad"]')) && o7.value === "2 L/min", "A good value removes the message at once and is shown as typed", o7);
// O8: type changes
await pg.selectOption('#sim-pm [data-k="okind"]', "invel"); await pg.waitForTimeout(200);
const o8a = await pg.evaluate(() => ({ name: document.querySelector('#sim-pm [data-k="name"]')?.value, val: document.querySelector('#sim-pm [data-k="oval"]')?.value, label: document.querySelectorAll("#sim-pm .pm-field > span:first-child")[2]?.textContent, lid: document.querySelector('#sim-pm [data-v="olid"]')?.textContent }));
await pg.selectOption('#sim-pm [data-k="okind"]', "pressure"); await pg.waitForTimeout(200);
const o8b = await pg.evaluate(() => ({ name: document.querySelector('#sim-pm [data-k="name"]')?.value, val: document.querySelector('#sim-pm [data-k="oval"]')?.value }));
await pg.selectOption('#sim-pm [data-k="okind"]', "inflow"); await pg.waitForTimeout(200);
check("O8", o8a.label === "Velocity" && o8a.val === "" && /Ø 20/.test(o8a.lid ?? "") && /^Inlet/.test(o8a.name) && /^Outlet/.test(o8b.name), "Changing the type keeps the place, clears a value of the other kind and renames an automatic name", { o8a, o8b });
// O5: units
const units = [];
for (const [kind, text, si] of [["inflow", "0.5 m³/h", 0.5 / 3600], ["invel", "30 km/h", 30 / 3.6], ["pressure", "0.1 bar", 1e4], ["inflow", "2 L/min", 2e-3 / 60]]) {
  await pg.selectOption('#sim-pm [data-k="okind"]', kind); await pg.waitForTimeout(150);
  await typeInto(pg, '#sim-pm [data-k="oval"]', text);
  const fd = await fieldOf(pg, '#sim-pm [data-k="oval"]'), d = (await flow()).edit;
  units.push({ text, shown: fd.value, invalid: fd.invalid, value: d?.value, ok: !fd.invalid && fd.value === text && Math.abs((d?.value ?? 0) - si) < 1e-6 * Math.max(1, si) });
}
check("O5", units.every(u => u.ok), "Values with units (m³/h, km/h, bar, L/min) are taken and shown back as typed", units);
// O9: Esc cancels, nothing stored; then Enter accepts
await pg.keyboard.press("Escape"); await pg.waitForTimeout(250);
const o9a = { panel: await pg.isVisible("#sim-pm .pm-ok").catch(() => false), n: (await flow()).openings.length };
await clickAt(pg, topRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const names9 = await pg.evaluate(() => [...document.querySelectorAll("#sim-pm .pm-okc button")].map(b => b.getAttribute("aria-label")));
await pg.keyboard.type("2 L/min");
await pg.keyboard.press("Enter"); await idle(pg);
const o9e = await flow();
if (o9e.edit) { await pg.click("#sim-pm .pm-ok"); await idle(pg); }
const o9b = await flow(), o18 = await focusOf(pg);
check("O9", !o9a.panel && o9a.n === 0 && !o9e.edit && o9b.openings.length === 1 && !o9b.edit && names9.every(Boolean) && names9.length === 2, "Esc cancels with nothing stored; Enter accepts; ✓ and ✕ have names", { o9a, names9, opening: o9b.openings[0] });
check("O3", o9b.openings[0]?.name === "Inlet 1" && o9b.openings[0].type === "flow" && !o9b.openings[0].out, "The first opening is offered as an inlet named Inlet 1", o9b.openings[0]);
check("O18", o18.tag !== "body", "After ✓ the keyboard is somewhere sensible, not on the page body", o18);

// ---------- R. region with one opening ----------
const r1 = await regionLine(pg);
const r2r = await regionOf(pg), r2 = await regionLine(pg), zoomBtn = await tree('[data-a="leakzoom"]'), img2 = await snap(pg, "leak");
check("R1", r1?.state === "busy" || r1?.state === "bad", "While the region is checked the line says so", r1);
check("R2", r2?.state === "bad" && /red line/.test(r2.text) && /Click/.test(r2.text) && !!r2r?.leak && !!zoomBtn, "One opening: the line says the fluid still gets out and what to do; a red line shows where; Zoom to the leak is offered", { r2, zoomBtn }, img2);
check("R4", r2?.role === "status" || r2?.live === "polite", "The Region line is a live region", r2);
const r5a = await barBtn(pg, "region");
check("R5", r5a?.dis && /not closed/.test(r5a.why) && /not closed/.test(r5a.desc), "Show region is off with a reason until the region is closed", r5a);
const o17 = await pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="oprob"]'); return p ? { text: p.textContent, code: p.dataset.code } : null; });

// O11: a click on empty space while the panel is open
await pg.click('#sim-tree [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
await clickAt(pg, [topRim[0] - 320, topRim[1] + 240]);
const t11 = await toasts(pg);
check("O11", t11.some(x => /Click an opening/.test(x)), "A click on empty space while the panel is open says where to click", t11);
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);

// the other end
await pg.mouse.move(700, 450);
await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowUp"); await pg.waitForTimeout(900);
const botRim = await screenOf(pg, [(R + r) / 2, 0, 0]);
// A4: an armed command
await pg.click('#sim-tools [data-s="pressure"]'); await pg.waitForTimeout(200);
const a4 = { btn: await barBtn(pg, "pressure"), hint: await pg.evaluate(() => document.querySelector("#st-hint")?.textContent ?? ""), status: await pg.evaluate(() => document.querySelector("#mc-status")?.textContent ?? "") };
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
const a4b = await barBtn(pg, "pressure");
check("A4", a4.btn?.on === "true" && /pipe end|click/i.test(`${a4.hint} ${a4.status}`) && a4b?.on !== "true", "An armed opening command shows pressed, the status bar says what to click, Esc disarms it", { on: a4.btn?.on, hint: a4.hint, status: a4.status, after: a4b?.on }, await snap(pg, "armed"));
await clickAt(pg, botRim);
await pg.waitForSelector("#sim-pm .pm-ok");
const o3b = await pg.evaluate(() => ({ kind: document.querySelector('#sim-pm [data-k="okind"]')?.value, name: document.querySelector('#sim-pm [data-k="name"]')?.value, val: document.querySelector('#sim-pm [data-k="oval"]')?.value }));
check("O3b", o3b.kind === "pressure" && o3b.name === "Outlet 2", "The second opening is offered as an outlet named Outlet 2", o3b);
// O12: clicking the other opening's end while this one is open (turn back, click, turn again)
await pg.click("#sim-pm .pm-ok"); await idle(pg);
const r3r = await regionOf(pg), r3 = await regionLine(pg), img3 = await snap(pg, "closed");
const looks = await pg.evaluate(() => { const p = document.querySelector('#sim-tree [data-v="region"]'); const s = getComputedStyle(p), b = getComputedStyle(p, "::before"); return { color: s.color, before: b.content, weight: s.fontWeight }; });
check("R3", r3?.state === "ok" && /Closed: [\d.]+ cm³, 2 openings/.test(r3.text) && r3r?.closed, "Closed: the line gives the volume with its unit and the number of openings, in words", { r3, looks }, img3);
await pg.click('#sim-tree .sim-row[data-id="o2"] [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
await pg.mouse.move(700, 450);
await pg.evaluate(() => document.activeElement?.blur()); // the arrows turn the view only when no field has the keyboard
await pg.keyboard.press("Shift+ArrowDown"); await pg.waitForTimeout(700);
await pg.keyboard.press("Shift+ArrowDown"); await pg.waitForTimeout(900);
await clickAt(pg, await screenOf(pg, [(R + r) / 2, 0, L]));
const t12 = await toasts(pg), o12 = (await flow()).edit;
check("O12", t12.some(x => /Inlet 1 already/.test(x)) && o12?.id === "o2", "A click on another opening's pipe end says which opening it is and changes nothing", { t12 });
await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
// O13, O14
const rows = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree .sim-openings .sim-row")].map(li => ({ name: li.querySelector(".sim-name span")?.textContent, meta: li.querySelector(".sim-meta")?.textContent, edit: li.querySelector('[data-a="oedit"]')?.getAttribute("aria-label") ?? li.querySelector('[data-a="oedit"]')?.title, del: li.querySelector('[data-a="odel"]')?.getAttribute("aria-label") })));
check("O13", rows.length === 2 && /in, 2 L\/min/.test(rows[0].meta) && /Ø 20/.test(rows[0].meta) && /atmosphere|out|Pa/.test(rows[1].meta), "The rows give name, condition with value and unit, diameter; in and out are said in words", rows, await snap(pg, "rows"));
check("O14", rows.every(x => x.del?.includes(x.name) && x.edit?.includes(x.name)), "The row's edit and delete buttons name their opening", rows);
check("O17", true, "The openings problem line with one opening (recorded)", o17);
// R5/R6
const r6a = await barBtn(pg, "region");
await pg.click('#sim-tools [data-s="region"]'); await pg.waitForTimeout(400);
const r6b = await barBtn(pg, "region"), m6 = (await flow()).marks, img6r = await snap(pg, "region");
await pg.click('#sim-tools [data-s="region"]'); await pg.waitForTimeout(300);
const m6b = (await flow()).marks;
check("R6", !r6a.dis && r6b.on === "true" && m6.includes("region") && !m6b.includes("region"), "Show region draws the fluid cells and is a pressed toggle; a second press hides them", { on: r6b.on, m6, m6b }, img6r);
// O15: delete + undo
await pg.focus('#sim-tree .sim-row[data-id="o2"] [data-a="odel"]');
await pg.keyboard.press("Enter"); await idle(pg);
const o15a = { n: (await flow()).openings.length, focus: await focusOf(pg), dialog: await pg.evaluate(() => !!document.querySelector("dialog[open]")) };
await pg.keyboard.press("Control+z"); await idle(pg);
const o15b = (await flow()).openings.length;
check("O15", o15a.n === 1 && o15b === 2 && o15a.focus.tag !== "body" && o15a.focus.within === "#sim-tree", "Delete removes the opening at once, the keyboard stays in the list, Ctrl+Z brings it back", { ...o15a, after: o15b });
check("A2", !o15a.dialog, "Delete opening asks no \"Are you sure?\" (it can be undone)", { dialog: o15a.dialog });
await regionOf(pg);

// ---------- S. solving ----------
await pg.selectOption('#sim-tree [data-k="flevel"]', "2"); await idle(pg); await regionOf(pg);
const s1 = { bar: await barBtn(pg, "solve"), tab: await q('#sim-tree [data-a="fsolve"]', e => ({ dis: e.disabled, primary: e.classList.contains("primary") })), primaries: await pg.evaluate(() => document.querySelectorAll("#sim-tree .btn.primary").length) };
check("S1", !s1.bar.dis && s1.tab && !s1.tab.dis && s1.tab.primary && s1.primaries === 1, "With the set-up complete Solve is on, and the one primary action of the Study tab", s1);
const seen = [];
await pg.exposeFunction("__seen", x => seen.push(x));
await pg.evaluate(() => { window.__poll = setInterval(() => { const el = document.getElementById("st-sim"), bar = el?.querySelector(".st-sim-bar"); if (el && !el.hidden) window.__seen({ t: el.querySelector(".st-sim-t")?.textContent ?? "", now: bar?.getAttribute("aria-valuenow") ?? null, vt: bar?.getAttribute("aria-valuetext") ?? null, p: el.querySelector(".st-sim-p")?.textContent ?? "", s: el.querySelector(".st-sim-s")?.textContent ?? "", stop: el.querySelector("[data-a=simstop]")?.textContent ?? "", role: bar?.getAttribute("role") ?? null, live: el.querySelector(".st-sim-t")?.getAttribute("role") ?? el.querySelector(".st-sim-t")?.getAttribute("aria-live") ?? el.getAttribute("aria-live"), tab: document.querySelector("#sim-tree .sim-run-t")?.textContent ?? "", tabRole: document.querySelector("#sim-tree .sim-run-t")?.getAttribute("role"), solveBtn: !!document.querySelector('#sim-tools [data-s="solve"]'), stopBtn: !!document.querySelector('#sim-tools [data-s="stop"]'), fieldsOff: [...document.querySelectorAll("#sim-tree select[data-k=flevel], #sim-tree select[data-k=fluid]")].map(e => e.disabled), delOff: [...document.querySelectorAll("#sim-tree [data-a=odel]")].map(e => e.disabled) }); }, 120); });
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForSelector("#st-sim .st-sim-bar", { timeout: 20000 });
const imgRun = await snap(pg, "solving");
await pg.waitForFunction(() => { const f = window.__sv.sim.state().flow; return !f.solving && (f.result || f.error); }, null, { timeout: 600000 });
await pg.evaluate(() => clearInterval(window.__poll));
await pg.waitForTimeout(400);
const mid = seen[Math.floor(seen.length / 2)] ?? {}, pcs = seen.map(x => Number(x.now)).filter(Number.isFinite);
const back = pcs.some((v, i) => i > 0 && v < pcs[i - 1] - 1);
check("S2", seen.length > 2 && !!mid.t && !!mid.stop && /:/.test(mid.s) && !!mid.tab, "While solving the status bar shows the stage, a bar, the time and Stop; the Results section says the stage too", { n: seen.length, mid }, imgRun);
check("S3", mid.role === "progressbar" && pcs.length > 0 && (mid.tabRole === "status" || !!mid.live), "The progress bar has a role and a value; the stage text is a live region", { role: mid.role, now: mid.now, vt: mid.vt, live: mid.live, tabRole: mid.tabRole });
check("S4", !back, "Progress never jumps back", { pcs: pcs.filter((v, i) => i % Math.max(1, Math.floor(pcs.length / 20)) === 0) });
check("S5", seen.every(x => !x.solveBtn && x.stopBtn), "While solving the Solve button is Stop: no second start", { solve: seen.filter(x => x.solveBtn).length });
check("S6", seen.every(x => x.fieldsOff.every(Boolean)) && seen.every(x => x.delOff.every(Boolean)), "While solving the set-up fields and row buttons are disabled", { fields: mid.fieldsOff, del: mid.delOff });
const f9 = await flow(), s9 = { results: await barBtn(pg, "results"), legend: await pg.evaluate(() => !document.querySelector("#sim-legend")?.hidden), drop: await tree('[data-v="fdrop"]'), error: f9.error };
check("S9", !!f9.result && !f9.error && s9.results?.on === "true" && s9.legend && !!s9.drop, "After the solve the numbers and the plots appear without a click; Results is pressed", s9, await snap(pg, "results"));
check("S12", f9.result?.converged || !!(await tree('[data-v="flowopen"]')), "A result that did not settle says so (or it settled)", { converged: f9.result?.converged, note: await tree('[data-v="flowopen"]') });

// ---------- P. results ----------
if (on("P")) {
  await pg.waitForFunction(() => { const p = window.__sv.sim.state().flow.plot; return p.shown.includes("slice") && p.shown.includes("streams"); }, null, { timeout: 30000 }).catch(() => {});
  const p1 = await pg.evaluate(() => ({ kv: [...document.querySelectorAll("#sim-tree .sim-flowres dd")].map(e => e.textContent), cells: [...document.querySelectorAll("#sim-tree .sim-flowtable td")].map(e => e.textContent), grid: document.querySelector('#sim-tree [data-v="flowgrid"]')?.textContent }));
  const unitOk = s => /(Pa|L\/min|m³\/h|mL\/min|m\/s|Re [\d,. ]+)/.test(s), digits = s => (s.match(/\d[\d.,]*/g) ?? []).every(n => n.replace(/[.,\s]/g, "").replace(/^0+/, "").length <= 6);
  check("P1", p1.kv.every(unitOk) && p1.cells.every(unitOk) && [...p1.kv, ...p1.cells].every(digits), "Every result has its unit and a sensible number of digits", p1);
  const p2 = await pg.evaluate(() => { const tb = document.querySelector("#sim-tree table.sim-flowtable"); return { heads: [...tb.querySelectorAll("thead th")].map(e => e.textContent.trim()), rows: [...tb.querySelectorAll("tbody tr")].map(r => ({ head: r.querySelector("th[scope=row]")?.textContent, q: r.querySelector("[data-v=foq]")?.textContent })), caption: tb.querySelector("caption")?.textContent ?? tb.getAttribute("aria-label") ?? "" }; });
  check("P2", p2.heads.length === 4 && p2.heads.every(Boolean) && p2.rows.length === 2 && p2.rows.every(x => x.head) && / in$/.test(p2.rows[0].q) && / out$/.test(p2.rows[1].q) && !!p2.caption, "The openings table: named, column and row headers, in/out in words", p2);
  check("P4", /cells of [\d.]+ mm, \d+ iterations, [\d.]+ s/.test(p1.grid ?? ""), "The grid line says cells, cell size, iterations and time", { grid: p1.grid });
  const p5 = await pg.evaluate(() => { const lg = document.querySelector("#sim-legend"); return { kind: lg.querySelector("[data-k=fkind]")?.selectedOptions[0]?.textContent, kindName: lg.querySelector("[data-k=fkind]")?.getAttribute("aria-label"), min: lg.querySelector("[data-v=min]")?.textContent, max: lg.querySelector("[data-v=max]")?.textContent, unit: lg.querySelector(".ana-scale span:nth-child(2)")?.textContent, close: lg.querySelector("[data-a=fclose]")?.getAttribute("aria-label"), ramp: lg.querySelector(".ana-ramp")?.getAttribute("style")?.slice(0, 200) }; });
  check("P5", p5.kind === "Speed" && !!p5.kindName && p5.min === "0" && Number(p5.max) > 0 && p5.unit === "m/s", "The plot panel names what is shown and has a scale with lowest, highest and unit", p5, await snap(pg, "plots"));
  await pg.locator('#sim-legend [data-k="fpos"]').focus();
  const at0 = await pg.evaluate(() => document.querySelector("#sim-legend [data-v=fat]")?.textContent);
  for (let i = 0; i < 10; i++) await pg.keyboard.press("ArrowRight");
  await pg.waitForTimeout(500);
  const p7 = await pg.evaluate(() => { const e = document.querySelector('#sim-legend [data-k="fpos"]'); return { at: document.querySelector("#sim-legend [data-v=fat]")?.textContent, vt: e?.getAttribute("aria-valuetext"), focus: document.activeElement === e, name: e?.closest("label")?.querySelector("span")?.textContent }; });
  check("P7", p7.at !== at0 && /mm/.test(p7.vt ?? "") && p7.focus && !!p7.name, "The cut plane moves with the arrow keys; the position is said in mm, to a screen reader too; the keyboard stays on the slider", { at0, ...p7 });
  const kept = [];
  await pg.selectOption('#sim-legend [data-k="fkind"]', "p"); await pg.waitForTimeout(500); kept.push((await focusOf(pg)).k);
  const pUnit = await pg.evaluate(() => document.querySelector("#sim-legend .ana-scale span:nth-child(2)")?.textContent), imgP = await snap(pg, "plots-pressure");
  await pg.selectOption('#sim-legend [data-k="faxis"]', "0"); await pg.waitForTimeout(500); kept.push((await focusOf(pg)).k);
  await pg.focus('#sim-legend [data-k="fstreams"]'); await pg.keyboard.press("Space"); await pg.waitForTimeout(400); kept.push((await focusOf(pg)).k);
  await pg.keyboard.press("Space"); await pg.waitForTimeout(400);
  await pg.selectOption('#sim-legend [data-k="fkind"]', "speed"); await pg.waitForTimeout(400);
  check("P8", kept.join() === "fkind,faxis,fstreams" && /Pa/.test(pUnit ?? ""), "Changing the plot kind, the axis or a checkbox keeps the keyboard on that control; Pressure has its unit", { kept, pUnit }, imgP);
  check("P9", p2.rows.length === 2, "The exact numbers behind the plot are in the openings table", { rows: p2.rows.length });
  await pg.focus('#sim-legend [data-a="fclose"]'); await pg.keyboard.press("Enter"); await pg.waitForTimeout(400);
  const p10a = { legend: await pg.evaluate(() => !document.querySelector("#sim-legend")?.hidden && !!document.querySelector("#sim-legend [data-k=fkind]")), btn: (await barBtn(pg, "results")).on, focus: await focusOf(pg) };
  await pg.click('#sim-tools [data-s="results"]'); await pg.waitForTimeout(500);
  const p10b = await pg.evaluate(() => !!document.querySelector("#sim-legend [data-k=fkind]"));
  check("P10", !p10a.legend && p10a.btn !== "true" && p10b && !!p5.close && p10a.focus.tag !== "body", "× hides the panel and the plots and leaves the keyboard somewhere sensible; Results brings them back", { ...p10a, back: p10b, closeName: p5.close });
}

// S10, S11, P13: stale
await pg.selectOption('#sim-tree [data-k="flevel"]', "3"); await idle(pg);
const s10 = await pg.evaluate(() => { const n = document.querySelector('#sim-tree [data-v="flowstale"]'); const kv = document.querySelector("#sim-tree .sim-flowres dl"); let plots = 0; window.__sv.viewer.scene.traverse(o => { if ((o.userData.flow === "slice" || o.userData.flow === "streams") && o.visible) plots++; }); return { note: n?.textContent ?? "", solveIn: !!n?.querySelector('[data-a="fsolve"]'), dim: kv ? getComputedStyle(kv).opacity : null, plots, legend: !!document.querySelector("#sim-legend [data-k=fkind]") && !document.querySelector("#sim-legend").hidden, results: document.querySelector('#sim-tools [data-s="results"]')?.disabled }; });
const img10 = await snap(pg, "stale");
check("S10", /Out of date/.test(s10.note) && s10.solveIn && Number(s10.dim) < 1, "A change after the solve: the results say they are out of date, with Solve in the message, and are dimmed", s10, img10);
check("P13", s10.plots === 0 && !s10.legend, "Out-of-date results draw no plot of the old state", { plots: s10.plots, legend: s10.legend });
// S7: Stop
await pg.click('#sim-tools [data-s="solve"]');
await pg.waitForSelector("#st-sim .st-sim-bar", { timeout: 20000 });
await pg.waitForTimeout(1200);
const t0 = Date.now();
await pg.click('#st-sim [data-a="simstop"]');
await pg.waitForFunction(() => !window.__sv.sim.state().flow.solving, null, { timeout: 20000 });
const s7 = { ms: Date.now() - t0, toasts: await toasts(pg), err: await tree('[data-v="flowerr"]'), said: await pg.evaluate(() => document.querySelector("#sim-tree .sim-flowres")?.textContent ?? ""), n: (await flow()).openings.length, old: !!(await flow()).result, focus: await focusOf(pg) };
check("S7", s7.ms < 5000 && (s7.toasts.some(x => /stop/i.test(x)) || /stopped/i.test(s7.said)) && s7.n === 2 && s7.old, "Stop ends the solve quickly, says it was stopped, keeps the set-up and the earlier results", s7, await snap(pg, "stopped"));
await pg.keyboard.press("Control+z"); await idle(pg);
const s11 = await pg.evaluate(() => ({ note: document.querySelector('#sim-tree [data-v="flowstale"]')?.textContent ?? "", level: window.__sv.sim.state().flow.level, stale: window.__sv.sim.state().flow.result?.stale }));
check("S11", s11.level === 2 && !s11.note && s11.stale === false, "Undoing the change makes the results current again", s11);

// ---------- K. keyboard and screen reader ----------
if (on("K")) {
  await pg.focus("#sim-tree .sim-head select, #sim-tree .sim-head button");
  await pg.keyboard.press("Tab"); await pg.keyboard.press("Shift+Tab"); // a ring shows for keyboard focus only
  const order = [];
  for (let i = 0; i < 40; i++) {
    const f = await pg.evaluate(() => { const e = document.activeElement; if (!e?.closest("#sim-tree")) return null; const sec = e.closest(".sim-sec"); return { sec: sec ? [...sec.classList].find(c => c !== "sim-sec") ?? "" : "head", what: e.dataset.k || e.dataset.a || e.tagName.toLowerCase(), ring: (() => { const s = getComputedStyle(e); return s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0 || s.boxShadow !== "none"; })() }; });
    if (!f) break;
    order.push(f);
    await pg.keyboard.press("Tab");
  }
  const secs = order.map(o => o.sec).filter((s, i, a) => s !== a[i - 1]);
  check("K1", secs.join() === "head,sim-fluid,sim-region,sim-openings,sim-acc,sim-flowres" || secs.join() === "head,sim-fluid,sim-openings,sim-acc,sim-flowres", "Tab goes through the Study tab in reading order", { secs, n: order.length });
  check("K2", order.every(o => o.ring), "Every stop of the Study tab shows a focus ring", { without: order.filter(o => !o.ring).map(o => `${o.sec}:${o.what}`) });
  const fold = pg.locator("#sim-tree .sim-fluid .sim-fold");
  await fold.focus();
  const k3a = await fold.getAttribute("aria-expanded");
  await pg.keyboard.press("Enter"); await pg.waitForTimeout(200);
  const k3b = await pg.locator("#sim-tree .sim-fluid .sim-fold").getAttribute("aria-expanded"), hid = await pg.evaluate(() => !document.querySelector('#sim-tree [data-k="fluid"]')?.offsetParent);
  await pg.keyboard.press("Space"); await pg.waitForTimeout(200);
  const k3c = await pg.locator("#sim-tree .sim-fluid .sim-fold").getAttribute("aria-expanded");
  check("K3", k3a === "true" && k3b === "false" && hid && k3c === "true", "Sections fold with Enter and Space; the heading says expanded or collapsed", { k3a, k3b, hid, k3c });
  await pg.focus('#sim-tools [data-s="mode-flow"]');
  await pg.keyboard.press("ArrowLeft"); await pg.waitForTimeout(300);
  const k4a = await pg.evaluate(() => [...document.querySelectorAll("#sim-tools .sim-mode button")].map(b => b.getAttribute("aria-checked")).join());
  await pg.click('#sim-tools [data-s="mode-flow"]'); await pg.waitForTimeout(300);
  check("K4", k4a !== "false,false,true", "The analysis switch moves with the arrow keys", { after: k4a });
  await pg.click('#sim-tree [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
  const names = { tree: await unnamed(pg, "#sim-tree"), panel: await unnamed(pg, "#sim-pm"), bar: await unnamed(pg, "#sim-tools") };
  const ax = { panel: await axe(pg, "#sim-pm"), tree: await axe(pg, "#sim-tree"), bar: await axe(pg, "#sim-tools") };
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  if (!(await pg.$("#sim-legend [data-k=fkind]"))) { await pg.click('#sim-tools [data-s="results"]'); await pg.waitForTimeout(500); }
  names.legend = await unnamed(pg, "#sim-legend"); ax.legend = await axe(pg, "#sim-legend");
  check("K5", Object.values(names).every(a => !a.length), "Every control in flow mode has an accessible name", names);
  check("K6", Object.values(ax).every(a => !a.length), "axe finds nothing serious or critical in the bar, the Study tab, the panel and the plot panel", ax);
  const k7 = await pg.evaluate(() => ({ toast: (() => { const h = document.querySelector("#toasts, .toasts, .toast-host"); return h ? { role: h.getAttribute("role"), live: h.getAttribute("aria-live") } : null; })(), hint: document.querySelector("#st-hint")?.getAttribute("aria-live"), region: document.querySelector('#sim-tree [data-v="region"]')?.getAttribute("role") }));
  check("K7", !!k7.toast && (k7.toast.live || k7.toast.role) && k7.region === "status", "Toasts, the region line and the status hint are live regions", k7);
  // K9: Esc with the panel open and an armed command
  await pg.click('#sim-tree [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  const k9 = { panel: !!(await flow()).edit, study: !!(await pg.$("#sim-tree .sim-fluid")), n: (await flow()).openings.length };
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  const k9b = { study: !!(await pg.$("#sim-tree .sim-fluid")), n: (await flow()).openings.length };
  check("K9", !k9.panel && k9.study && k9b.study && k9b.n === 2, "Esc closes the panel first; another Esc loses nothing of the study", { k9, k9b });
}

// ---------- A5 ----------
const a3 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tools button .mc-l, #sim-tree button")].map(b => b.textContent.trim()).filter(Boolean));
check("A3", !a3.some(x => /^(OK|Yes|No|Submit)$/i.test(x)), "No button is called OK, Yes, No or Submit", { labels: [...new Set(a3)] });

// ---------- L. language (English) ----------
if (on("L")) {
  const lines = { tree: await linesOf(pg, "#sim-tree"), bar: await linesOf(pg, "#sim-tools"), legend: await linesOf(pg, "#sim-legend") };
  await pg.click('#sim-tree [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
  lines.panel = await linesOf(pg, "#sim-pm");
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  writeFileSync(`${OUT}/flowux-text-en.txt`, Object.entries(lines).map(([k, v]) => `## ${k}\n${v.join("\n")}`).join("\n\n"));
  const st = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, stutter(v)]));
  check("L1", Object.values(st).every(a => !a.length), "No word stutters in the flow Study tab, bar, panel or plot panel", Object.fromEntries(Object.entries(st).filter(([, v]) => v.length)));
  const all = Object.values(lines).flat();
  const ends = all.filter(x => x.length < 40 && /\.$/.test(x) && !/\s/.test(x.trim().slice(0, -1)) === false && false);
  const labels = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree h4, #sim-tree .pm-field > span:first-child, #sim-tree button, #sim-tools .mc-l, #sim-tree dt, #sim-tree th")].map(e => e.textContent.trim()).filter(Boolean));
  const badCase = labels.filter(x => /\.$/.test(x) || /^[a-zа-я]/.test(x) && !/^(in|out)/.test(x) || /\b[A-Z][a-z]+ [A-Z][a-z]+\b/.test(x) && !/(Inlet|Outlet) \d|Re /.test(x));
  check("L3", !badCase.length && !ends.length, "Sentence case; no full stop at the end of labels, buttons and headings", { badCase: [...new Set(badCase)] });
  const jargon = all.filter(x => /\b(boundary condition|patch|domain|mesh|RANS|SIMPLE|residual|Dirichlet|Neumann|BC)\b/i.test(x));
  check("L4", !jargon.length, "The words are the user's, not the solver's", { jargon });
  const codes = all.filter(x => /E-FL-|E-SIM-|undefined|NaN|\{[a-z]+\}/.test(x));
  check("L7", !codes.length, "No error codes, placeholders, undefined or NaN on screen", { codes });
}

// ---------- W. width, zoom, themes ----------
if (on("W")) {
  const sizes = [["W1", 1280, 800], ["W2", 1024, 768], ["W3", 768, 900], ["W4", 375, 740]];
  for (const [id, w, h] of sizes) {
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(600);
    const d = { side: await sideways(pg), clipped: await clipped(pg, "#sim-tree"), bar: await pg.evaluate(() => { const b = document.querySelector("#sim-tools"); const r = b?.getBoundingClientRect(); return b ? { over: b.scrollWidth - b.clientWidth, right: Math.round(r.right), vw: innerWidth, scroller: getComputedStyle(b.closest("#cm-body") ?? b).overflowX } : null; }), solve: await pg.evaluate(() => { const e = document.querySelector('#sim-tree [data-a="fsolve"]') ?? document.querySelector('#sim-tools [data-s="solve"]'); if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return { shown: !!e.offsetParent && r.width > 0, in: r.left >= 0 && r.right <= innerWidth + 1 }; }), tab: await pg.evaluate(() => !!document.querySelector("#sim-tree")?.offsetParent) };
    check(id, d.side.page <= 0 && Object.entries(d.side).every(([k, v]) => k === "page" || v <= 1) && !d.clipped.length && (d.tab || w <= 768), `${w} px: no sideways scroll of the page or the Study tab, nothing cut off`, d, await snap(pg, `w${w}`));
  }
  await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(400);
  const w5 = await pg.evaluate(() => [...document.querySelectorAll("#sim-tree table")].map(tb => ({ cls: tb.className, over: tb.scrollWidth - tb.parentElement.clientWidth })));
  check("W5", w5.every(x => x.over <= 1), "The results tables fit the side panel", w5);
  await pg.click("#theme"); await pg.waitForTimeout(500);
  const k6t = { tree: await axe(pg, "#sim-tree"), legend: await axe(pg, "#sim-legend"), bar: await axe(pg, "#sim-tools") };
  check("W6", Object.values(k6t).every(a => !a.length), "The other theme: axe finds no contrast or other serious finding", k6t, await snap(pg, "theme2"));
  await pg.click("#theme"); await pg.waitForTimeout(300);
  // 200 % zoom: the same layout as a 720 px wide window
  await pg.setViewportSize({ width: 720, height: 450 }); await pg.waitForTimeout(600);
  const w7 = { side: await sideways(pg), clipped: await clipped(pg, "#sim-tree") };
  check("W7", w7.side.page <= 0 && !w7.clipped.length, "At 200 % zoom (1440 px window): no sideways scroll, nothing cut off", w7, await snap(pg, "zoom200"));
  await pg.setViewportSize({ width: 1440, height: 900 }); await pg.waitForTimeout(400);
}

// ---------- L. Russian ----------
if (on("L")) {
  await pg.click("#lang-btn"); await pg.waitForTimeout(600);
  const lines = { tree: await linesOf(pg, "#sim-tree"), bar: await linesOf(pg, "#sim-tools"), legend: await linesOf(pg, "#sim-legend") };
  await pg.click('#sim-tree [data-a="oedit"]'); await pg.waitForSelector("#sim-pm .pm-ok");
  await typeInto(pg, '#sim-pm [data-k="oval"]', "быстро");
  lines.panel = await linesOf(pg, "#sim-pm");
  const imgRu = await snap(pg, "ru-panel");
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(200);
  writeFileSync(`${OUT}/flowux-text-ru.txt`, Object.entries(lines).map(([k, v]) => `## ${k}\n${v.join("\n")}`).join("\n\n"));
  const left = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, englishLeft(v, [/^Inlet$/, /^Outlet$/, /^Flow$/])]).filter(([, v]) => v.length));
  check("L5", !Object.keys(left).length, "Russian: nothing English left in the bar, the Study tab, the panel, the plot panel", left, imgRu);
  const cut = { tree: await clipped(pg, "#sim-tree"), bar: await clipped(pg, "#sim-tools"), legend: await clipped(pg, "#sim-legend"), side: await sideways(pg) };
  check("L6", !cut.tree.length && !cut.bar.length && !cut.legend.length && cut.side.page <= 0 && (cut.side["#sim-tree"] ?? 0) <= 1, "Russian: nothing is cut off and nothing scrolls sideways", cut, await snap(pg, "ru"));
  const st = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, stutter(v)]).filter(([, v]) => v.length));
  check("L1ru", !Object.keys(st).length, "Russian: no word stutters", st);
  // H2: help in Russian
  await pg.keyboard.press("F1"); await pg.waitForTimeout(500);
  const hru = await pg.evaluate(() => { const b = document.querySelector("#help-body"); return b ? { has: /поток|обдув|аэродинам/i.test(b.textContent), n: b.textContent.length } : null; });
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
  await pg.click("#lang-btn"); await pg.waitForTimeout(500);
  check("H2", hru?.has, "Help has the flow analysis in Russian too", hru);
}

// ---------- H. help ----------
if (on("H")) {
  await pg.keyboard.press("F1"); await pg.waitForTimeout(500);
  const h1 = await pg.evaluate(() => { const b = document.querySelector("#help-body"), tx = b?.textContent ?? ""; const srch = document.querySelector("#help input[type=search], #help-q, #help input"); return { open: !!document.querySelector("#help[open]"), flow: /flow study/i.test(tx), tunnel: /wind tunnel/i.test(tx), steps: /pipe end/i.test(tx) && /Solve/.test(tx), search: !!srch }; });
  let found = null;
  if (h1.search) {
    await pg.locator("#help input[type=search], #help-q, #help input").first().fill("wind tunnel"); await pg.waitForTimeout(400);
    found = await pg.evaluate(() => [...document.querySelectorAll("#help-body h3, #help-body h4, #help-body section")].filter(e => e.offsetParent && /wind tunnel/i.test(e.textContent)).length);
  }
  check("H1", h1.open && h1.flow && h1.tunnel && h1.steps && (found === null || found > 0), "Help (F1) has the flow analysis with steps for both kinds, found by searching", { ...h1, found }, await snap(pg, "help"));
  await pg.keyboard.press("Escape"); await pg.waitForTimeout(300);
}
// A5: another study
await pg.click('#sim-tools [data-s="newflow"]'); await idle(pg);
const a5 = await pg.evaluate(() => { const s = document.querySelector("#sim-tree .sim-head select"); return { names: s ? [...s.options].map(o => o.textContent) : [document.querySelector("#sim-tree .sim-head")?.textContent?.trim()], dialog: !!document.querySelector("dialog[open]") }; });
check("A5", a5.names.length === 2 && !a5.dialog, "New study with one there makes a second one, asks nothing and overwrites nothing", a5);
await pg.keyboard.press("Control+z"); await idle(pg);

check("H7", pg.errors.length === 0, "No console errors during the run", { errors: pg.errors.slice(0, 8) });
writeFileSync(`${OUT}/flowux-results.json`, JSON.stringify(results, null, 1));
await finish(browser, pg);
