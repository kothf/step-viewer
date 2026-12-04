// Whole-app UX tests (list: /mnt/project-files/tests/app-ux-tests.md). Real clicks and keys on the packaged app;
// window.__sv only read. ONLY = section letters to run (e.g. ONLY=S,F,D), default all.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { open, snap, check, finish, idle, makeBlock, cmd, clickAt, screenOf, OUT, results } from "./lib.mjs";
import { axeOf, screenFacts, stutterOf, activeOf, dialogCheck } from "./appuxlib.mjs";

const ONLY = (process.env.ONLY ?? "").split(",").filter(Boolean);
const on = k => !ONLY.length || ONLY.includes(k);
const facts = {}; // screen → generic findings, written to appux-facts.json

/** The generic checks of one screen: X1 axe, G2 names, G3 reasons, T5 codes, L2 full stops, L3 stutter, L4 internal names, R1 page scroll, L5 cut text. */
async function screen(pg, name, sel = "body", parts = [sel]) {
  const f = await screenFacts(pg, sel);
  if (!f) { check(`screen:${name}`, false, `screen ${name} is there`, { sel }); return; }
  const ax = await axeOf(pg, sel);
  const st = [];
  for (const p of parts) for (const s of await stutterOf(pg, p)) st.push({ in: p, ...s });
  facts[name] = { ...f, axe: ax, stutter: st };
  const img = await snap(pg, name.replace(/[^a-z0-9]+/gi, "-"));
  check(`X1:${name}`, ax.length === 0, `${name}: no serious or critical axe finding`, ax.length ? ax : undefined, img);
  check(`G2:${name}`, f.unnamed.length === 0, `${name}: every control has a name`, f.unnamed.length ? f.unnamed.slice(0, 8) : undefined);
  check(`G3:${name}`, f.noWhy.length === 0, `${name}: disabled buttons say why`, f.noWhy.length ? f.noWhy.slice(0, 8) : undefined);
  check(`T5:${name}`, f.codes.length === 0, `${name}: no codes, undefined or NaN on screen`, f.codes.length ? f.codes : undefined);
  check(`L2:${name}`, f.stops.length === 0, `${name}: labels and buttons end without a full stop`, f.stops.length ? f.stops.slice(0, 6) : undefined);
  check(`L3:${name}`, st.length === 0, `${name}: no stutter`, st.length ? st.slice(0, 4).map(s => `${s.w}: ${s.lines.join(" | ").slice(0, 160)}`) : undefined);
  check(`L4:${name}`, f.internal.length === 0, `${name}: no internal names on screen`, f.internal.length ? f.internal : undefined);
  check(`R1:${name}`, !f.hscroll, `${name}: no horizontal page scroll`);
  check(`L5:${name}`, f.cut.length === 0, `${name}: no button or label text cut`, f.cut.length ? f.cut.slice(0, 6) : undefined);
}
const frame = pg => pg.evaluate(() => {
  const box = s => { const e = document.querySelector(s); if (!e || !e.offsetParent) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height)]; };
  return { header: box(".topbar") ?? box("header"), cm: box("#cm"), status: box(".status") ?? box("#status") };
});

// ---------- S, F, D, K, ST on the start screen ----------
if (on("S") || on("F") || on("D") || on("ST") || on("K")) {
  const { browser, pg } = await open("appux-start");
  const frames = {};
  frames.start = await frame(pg);
  await screen(pg, "start");
  const card = await pg.evaluate(() => {
    const e = document.querySelector("#empty");
    const bs = [...e.querySelectorAll("button")].filter(b => b.offsetParent);
    return { shown: !!e.offsetParent, text: e.innerText.slice(0, 300), buttons: bs.map(b => b.textContent.trim()), primary: bs.filter(b => b.classList.contains("primary")).map(b => b.textContent.trim()) };
  });
  check("S1", card.shown && card.buttons.length >= 3 && card.primary.length === 1, "the start card says what the app is for and offers the main actions, one primary", card);

  if (on("F")) {
    await pg.click("#file-btn");
    await pg.waitForTimeout(200);
    const m = await pg.evaluate(() => {
      const el = document.querySelector("#file-menu");
      return { role: el.getAttribute("role"), items: [...el.querySelectorAll("button")].map(b => ({ role: b.getAttribute("role"), t: b.querySelector(".fm-l")?.textContent.trim(), dis: b.disabled, why: b.title, key: b.querySelector("kbd")?.textContent ?? "" })), focus: document.activeElement?.dataset.f };
    });
    await screen(pg, "file-menu", "#file-menu");
    await pg.keyboard.press("ArrowDown");
    const down = await pg.evaluate(() => document.activeElement?.dataset.f);
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(150);
    const back = await pg.evaluate(() => document.activeElement?.id);
    check("F1", m.role === "menu" && m.items.every(i => i.role === "menuitem") && m.focus && down && down !== m.focus && back === "file-btn", "File menu: role menu, arrow keys move, Esc closes and gives the keyboard back to File", { role: m.role, focus: m.focus, down, back });
    const noReason = m.items.filter(i => i.dis && !i.why).map(i => i.t);
    check("F2", noReason.length === 0, "disabled File menu items say why", noReason);
    check("F3", m.items.filter(i => i.key).length >= 5, "shortcuts are written beside their items", m.items.filter(i => i.key).map(i => `${i.t} ${i.key}`));
  }

  if (on("D") || on("ST")) {
    const set = await dialogCheck(pg, () => pg.click("#settings-btn"), "#prefs-dlg", "#settings-btn");
    check("D:settings", set.opened && set.inside && set.name && set.trapped && set.closed && set.back, "Settings: focus inside, named, Tab trapped, Esc closes, focus back on the button", set);
    await pg.click("#settings-btn");
    await pg.waitForTimeout(400);
    const pages = await pg.$$eval("#prefs-dlg [role=tab]", ts => ts.map(t => t.id));
    for (const id of pages) {
      await pg.click(`#${id}`);
      await pg.waitForTimeout(150);
      await screen(pg, `settings-${id.replace("pt-", "")}`, "#prefs-dlg");
    }
    // ST1: search
    await pg.fill("#set-q", "decimals");
    await pg.waitForTimeout(300);
    const found = await pg.evaluate(() => ({ counts: [...document.querySelectorAll("#prefs-dlg .set-n")].map(e => e.textContent.trim()).filter(Boolean), rows: [...document.querySelectorAll("#prefs-dlg .set-row")].filter(r => r.offsetParent).length }));
    await pg.fill("#set-q", "zzqqxx");
    await pg.waitForTimeout(300);
    const none = await pg.evaluate(() => ({ rows: [...document.querySelectorAll("#prefs-dlg .set-row")].filter(r => r.offsetParent).length, text: document.querySelector("#prefs-dlg").innerText.match(/No setting[^\n]*|Nothing[^\n]*|no match[^\n]*/i)?.[0] ?? "" }));
    check("ST1", found.rows > 0 && found.counts.length > 0 && none.rows === 0 && none.text, "Settings search finds a setting with counts per page, and says so when nothing matches", { found, none }, await snap(pg, "settings-nomatch"));
    await pg.fill("#set-q", "");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(200);
    if (await pg.evaluate(() => document.querySelector("#prefs-dlg")?.open)) await pg.keyboard.press("Escape");

    const hp = await dialogCheck(pg, () => pg.click("#help-btn"), "#help", "#help-btn");
    check("D:help", hp.opened && hp.inside && hp.name && hp.trapped && hp.closed && hp.back, "Help: focus inside, named, Tab trapped, Esc closes, focus back", hp);
    await pg.click("#help-btn");
    await pg.waitForTimeout(300);
    await screen(pg, "help", "#help");
    await pg.keyboard.press("Escape");
    await pg.keyboard.press("F1");
    await pg.waitForTimeout(300);
    const f1 = await pg.evaluate(() => document.querySelector("#help")?.open);
    const search = await pg.evaluate(() => !!document.querySelector("#help input[type=search], #help input[type=text]"));
    check("ST4", f1 && search, "Help opens with F1 and has a search box", { f1, search });
    if (f1) await pg.keyboard.press("Escape");
  }

  if (on("K")) {
    // K1: focus rings while tabbing through the start screen
    await pg.mouse.click(5, 5);
    const noRing = [];
    for (let i = 0; i < 30; i++) {
      await pg.keyboard.press("Tab");
      const a = await activeOf(pg);
      if (a.tag !== "body" && a.seen && !a.ring) noRing.push(`${a.tag}#${a.id} ${a.text}`);
    }
    check("K1", noRing.length === 0, "every focusable control on the start screen shows a focus ring", [...new Set(noRing)].slice(0, 8));
  }
  writeFileSync(`${OUT}/appux-frames.json`, JSON.stringify(frames));
  await finish(browser, pg);
}

// ---------- part, sketch, panels, dialogs on a document ----------
if (on("P") || on("SK") || on("D") || on("K") || on("G") || on("T")) {
  const { browser, pg } = await open("appux-part");
  const frames = {};
  frames.start = await frame(pg);
  await makeBlock(pg);
  frames.part = await frame(pg);
  await screen(pg, "part", "body", ["#tab-features", "#cm"]);
  // G4: command bar tabs
  const tabs = await pg.evaluate(() => {
    const t = [...document.querySelectorAll("#cm-tabs [role=tab], #cm-tabs button")].filter(b => b.offsetParent);
    return { roles: t.map(b => b.getAttribute("role")), sel: t.filter(b => b.getAttribute("aria-selected") === "true").length, list: document.querySelector("#cm-tabs")?.getAttribute("role") };
  });
  await pg.locator("#cm-tabs [aria-selected=true]").first().focus().catch(() => {});
  const t0 = await pg.evaluate(() => document.activeElement?.textContent.trim());
  await pg.keyboard.press("ArrowRight");
  const t1 = await pg.evaluate(() => document.activeElement?.textContent.trim());
  check("G4", tabs.list === "tablist" && tabs.roles.every(r => r === "tab") && tabs.sel === 1 && t0 !== t1, "command bar tabs are a tab list with one selected, arrows move", { ...tabs, t0, t1 });
  await pg.keyboard.press("ArrowLeft");
  await pg.keyboard.press("Enter");

  if (on("K")) {
    // K4: typing in the tree filter never runs a shortcut
    await pg.click("#t-features");
    await pg.click("#ft-search");
    await pg.keyboard.type("e");
    await pg.waitForTimeout(400);
    const mode = await pg.evaluate(() => ({ pm: !!document.querySelector("#mc-pm .pm-head") && !!document.querySelector("#mc-pm")?.offsetParent, val: document.querySelector("#ft-search").value }));
    check("K4", mode.val === "e" && !mode.pm, "typing in the tree filter types, it runs no command", mode);
    await pg.fill("#ft-search", "");
    // K5: Ctrl+K command search
    await pg.mouse.move(700, 450);
    await pg.mouse.click(700, 120).catch(() => {});
    await pg.keyboard.press("Escape");
    await pg.keyboard.press("Control+k");
    await pg.waitForTimeout(300);
    const box = await pg.evaluate(() => { const a = document.activeElement; return { tag: a?.tagName, role: a?.getAttribute("role"), id: a?.id, ph: a?.getAttribute("placeholder") }; });
    let ran = false;
    if (box.tag === "INPUT") {
      await pg.keyboard.type("Fillet");
      await pg.waitForTimeout(300);
      await snap(pg, "ctrlk");
      await pg.keyboard.press("Enter");
      await pg.waitForTimeout(800);
      ran = await pg.evaluate(() => /fillet/i.test(document.querySelector("#mc-pm")?.innerText ?? ""));
    }
    check("K5", box.tag === "INPUT" && ran, "Ctrl+K opens command search; typing Fillet + Enter starts Fillet", { box, ran });
    if (ran) { await pg.keyboard.press("Escape"); await idle(pg); }
    // K3: undo names
    const undo = await pg.evaluate(() => { const b = document.querySelector('#mc-tools [data-c="undo"], #mc-quick [data-c="undo"], [data-c="undo"]'); return b ? { title: b.title, why: b.dataset.why ?? "" } : null; });
    check("K3", !!undo?.title && /extrude|sketch|undo/i.test(undo.title), "the Undo button names the step it undoes", undo);
  }

  if (on("P")) {
    // P1-P4, P6 on the Fillet panel
    await pg.mouse.click(700, 120).catch(() => {});
    await pg.keyboard.press("Escape");
    await cmd(pg, "Fillet");
    await pg.waitForTimeout(800);
    const p = await pg.evaluate(() => {
      const pm = document.querySelector("#mc-pm");
      const a = document.activeElement;
      const ok = document.querySelector("#mc-pm .pm-ok"), no = document.querySelector("#mc-pm .pm-cancel");
      return { title: pm.querySelector(".pm-head")?.textContent.trim().slice(0, 40), focus: pm.contains(a) ? (a.dataset.focus ?? a.dataset.num ?? a.tagName) : (a?.id || a?.tagName), ok: ok?.getAttribute("aria-label") ?? ok?.title ?? "", cancel: no?.getAttribute("aria-label") ?? no?.title ?? "" };
    });
    check("P1", /fillet/i.test(p.title) && p.focus && p.focus !== "BODY", "a feature panel opens with its title and the keyboard in it", p);
    check("P2", !!p.ok && !!p.cancel, "✓ and ✕ have names", p);
    await screen(pg, "fillet-panel", "#mc-pm");
    // P3: ✓ with no edge
    await pg.click("#mc-pm .pm-ok");
    await pg.waitForTimeout(500);
    const p3 = await pg.evaluate(() => ({ open: !!document.querySelector("#mc-pm .pm-ok")?.offsetParent, msg: [...document.querySelectorAll("#mc-pm .pm-warn, #mc-pm [role=alert], #mc-pm .pm-err, .toast")].map(e => e.textContent.trim()).filter(Boolean), invalid: [...document.querySelectorAll("#mc-pm [aria-invalid=true], #mc-pm .pm-box.need, #mc-pm .pm-box.bad")].length }));
    check("P3", p3.open && (p3.msg.length > 0 || p3.invalid > 0), "✓ on a fillet with no edge stays open and says what is missing", p3, await snap(pg, "fillet-empty-ok"));
    // P4: radius field
    const r = pg.locator('#mc-pm input[data-num="radius"]');
    if (await r.count()) {
      await r.click({ clickCount: 3 }); await pg.keyboard.type("abc"); await pg.keyboard.press("Tab"); await pg.waitForTimeout(300);
      const bad = await pg.evaluate(() => { const e = document.querySelector('#mc-pm input[data-num="radius"]'); const ids = (e.getAttribute("aria-describedby") ?? "").split(" ").filter(Boolean); return { v: e.value, inv: e.getAttribute("aria-invalid"), msg: ids.map(i => document.getElementById(i)?.textContent).join(" "), toast: [...document.querySelectorAll(".toast")].map(t => t.textContent.trim()).slice(-1)[0] ?? "", unit: e.nextElementSibling?.textContent ?? "" }; });
      await r.click({ clickCount: 3 }); await pg.keyboard.type("2 mm"); await pg.keyboard.press("Tab"); await pg.waitForTimeout(300);
      const good = await pg.evaluate(() => document.querySelector('#mc-pm input[data-num="radius"]').value);
      check("P4", (bad.inv === "true" || bad.msg || bad.toast) && /2/.test(good), "a radius of text is refused with a reason; 2 mm is taken", { bad, good }, await snap(pg, "fillet-bad-radius"));
    }
    await pg.keyboard.press("Escape");
    await idle(pg);
    // P7: delete the sketch the extrude uses
    const rows = await pg.$$eval("#mc-tree [data-id]", rs => rs.map(r => ({ id: r.dataset.id, t: r.textContent.trim().slice(0, 30) })));
    const sk = rows.find(r => /sketch/i.test(r.t));
    if (sk) {
      await pg.click(`#mc-tree [data-id="${sk.id}"]`);
      await pg.keyboard.press("Delete");
      await pg.waitForTimeout(500);
      const dlg = await pg.evaluate(() => { const d = [...document.querySelectorAll("dialog[open]")].at(-1); return d ? { id: d.id, text: d.innerText.slice(0, 300) } : null; });
      check("D7/P7", !!dlg && /extrude/i.test(dlg.text) && !/are you sure/i.test(dlg.text), "deleting a sketch an extrude uses asks first, naming what goes with it", dlg, await snap(pg, "delete-confirm"));
      if (dlg) await pg.keyboard.press("Escape");
      await pg.waitForTimeout(300);
    }
  }

  if (on("SK")) {
    await pg.mouse.click(700, 120).catch(() => {});
    await pg.keyboard.press("Escape");
    await cmd(pg, "Sketch");
    await pg.waitForTimeout(300);
    await pg.getByRole("button", { name: "Front (XZ)" }).last().click();
    await pg.waitForTimeout(1200);
    frames.sketch = await frame(pg);
    await screen(pg, "sketch", "body", ["#tab-features", "#cm"]);
    const sk = await pg.evaluate(() => ({ status: document.querySelector("#st-skdef")?.textContent.trim() ?? "", hint: document.querySelector("#st-hint")?.textContent.trim() ?? "",
      tools: [...document.querySelectorAll("#mc-tools [data-c^='sk:']")].filter(b => b.offsetParent).map(b => ({ c: b.dataset.c, tip: b.title || b.getAttribute("aria-label") || "" })) }));
    check("SK2", /defined/i.test(sk.status), "the sketch's definition state is written in the status bar", sk.status);
    const noTip = sk.tools.filter(x => !x.tip).map(x => x.c);
    check("SK3", noTip.length === 0, "every sketch tool has a tooltip", noTip);
    await pg.click('#mc-tools [data-c="sk:line"]');
    const pressed = await pg.evaluate(() => document.querySelector('#mc-tools [data-c="sk:line"]').getAttribute("aria-pressed"));
    check("SK3b", pressed === "true", "the active sketch tool is marked pressed", pressed);
    await pg.keyboard.press("Escape");
    await pg.keyboard.press("Escape");
  }
  writeFileSync(`${OUT}/appux-frames-part.json`, JSON.stringify(frames));

  if (on("D")) {
    // Export dialog
    await pg.mouse.click(700, 120).catch(() => {});
    if (await pg.evaluate(() => document.getElementById("app").classList.contains("sketching"))) await pg.click('#mc-tools [data-c="exit"]').catch(() => {});
    await idle(pg);
    const ex = await dialogCheck(pg, async () => { await pg.click("#file-btn"); await pg.click('#file-menu [data-f="export"]'); }, "#export-dlg", "#file-btn");
    check("D:export", ex.opened && ex.inside && ex.name && ex.trapped && ex.closed && ex.back, "Export: focus inside, named, Tab trapped, Esc closes, focus back on File", ex);
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="export"]'); await pg.waitForTimeout(400);
    await screen(pg, "export", "#export-dlg");
    await pg.keyboard.press("Escape");
    // Part properties → material picker
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="props"]'); await pg.waitForTimeout(500);
    await screen(pg, "part-props", "#mc-pm");
    const mat = await dialogCheck(pg, () => pg.click('#mc-pm [data-a="matpick"]'), "#mat-dlg", '#mc-pm [data-a="matpick"]');
    check("D:material", mat.opened && mat.inside && mat.name && mat.trapped && mat.closed && mat.back, "Material picker: focus inside, named, Tab trapped, Esc closes, focus back", mat);
    await pg.click('#mc-pm [data-a="matpick"]'); await pg.waitForTimeout(400);
    await screen(pg, "material", "#mat-dlg");
    await pg.keyboard.press("Escape");
    await pg.keyboard.press("Escape");
    // Save name dialog
    await pg.evaluate(() => { window.showSaveFilePicker = undefined; });
    await pg.keyboard.press("Control+s");
    await pg.waitForTimeout(500);
    const nm = await pg.evaluate(() => { const d = document.querySelector("#name-dlg"); const i = document.querySelector("#name-dlg-in"); return d?.open ? { inside: d.contains(document.activeElement), value: i?.value, selected: i ? i.selectionStart === 0 && i.selectionEnd === i.value.length : false, name: d.getAttribute("aria-labelledby") || d.getAttribute("aria-label") } : null; });
    let dl = false;
    pg.once("download", () => { dl = true; });
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(800);
    check("F4", nm && nm.inside && nm.value && nm.selected && !dl, "Save of a new part asks for the name, filled in and selected; Esc saves nothing", { nm, dl }, null);
  }

  if (on("T")) {
    const live = await pg.evaluate(() => { const c = document.querySelector(".toast")?.parentElement ?? document.querySelector("#toasts, .toasts"); return c ? { role: c.getAttribute("role"), live: c.getAttribute("aria-live") } : null; });
    check("T1", live && (live.role === "status" || live.role === "alert" || live.live), "toasts are in a live region", live);
  }
  await finish(browser, pg);
}

// ---------- assembly, drawing, vault, simulation, PCB ----------
if (on("A") || on("DR") || on("VA") || on("AN") || on("TM") || on("X")) {
  const { browser, pg } = await open("appux-more");
  await makeBlock(pg);
  if (on("AN") || on("X")) {
    await pg.click("#cm-t-simulation").catch(() => {});
    await pg.click("#t-sim");
    await pg.waitForTimeout(500);
    await screen(pg, "sim-start", "body", ["#tab-sim", "#cm"]);
    const s = await pg.evaluate(() => ({ radios: [...document.querySelectorAll("#sim-tools .sim-mode [data-s^=mode-]")].map(b => ({ s: b.dataset.s, role: b.getAttribute("role"), on: b.getAttribute("aria-checked") })), group: document.querySelector("#sim-tools .sim-mode")?.getAttribute("role"),
      starts: [...document.querySelectorAll("#tab-sim button")].filter(b => b.offsetParent).map(b => b.textContent.trim()).slice(0, 8),
      solve: (() => { const b = document.querySelector('#sim-tools [data-s="solve"]'); return b ? { dis: b.disabled, why: b.dataset.why ?? b.title } : null; })() }));
    check("AN2", s.group === "radiogroup" && s.radios.length === 3 && s.radios.every(r => r.role === "radio") && s.radios.filter(r => r.on === "true").length === 1, "analysis kind is a radio group with one chosen", s);
    check("AN1", s.starts.length >= 1, "with no study the Study tab offers to start one", s.starts);
    check("AN3", !s.solve || (s.solve.dis && s.solve.why), "Solve is disabled with a reason until a study can run", s.solve);
    for (const m of ["thermal", "flow"]) {
      await pg.click(`#sim-tools [data-s="mode-${m}"]`);
      await pg.waitForTimeout(500);
      await screen(pg, `sim-${m}`, "body", ["#tab-sim", "#cm"]);
    }
    await pg.click('#sim-tools [data-s="mode-structural"]');
    await pg.waitForTimeout(300);
    const nb = await pg.$('#sim-tools [data-s="new"], #tab-sim [data-a="new"], #tab-sim [data-a="newstatic"]');
    if (nb) { await nb.click(); await pg.waitForTimeout(600); await screen(pg, "sim-static-study", "body", ["#tab-sim"]); }
  }
  if (on("DR") || on("X")) {
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-drawing"]');
    await pg.waitForFunction(() => document.getElementById("app").classList.contains("drawing"), null, { timeout: 60000 });
    await pg.waitForTimeout(3000);
    await screen(pg, "drawing", "body", [".drw-side", ".drw-cmds"].filter(Boolean));
    const d = await pg.evaluate(() => ({ text: document.querySelector("#app")?.innerText.match(/drag[^\n]{0,80}|Drag[^\n]{0,80}/)?.[0] ?? "", tabs: document.querySelector("[data-ctab]")?.closest("[role=tablist]")?.getAttribute("role"), tab: [...document.querySelectorAll("[data-ctab]")].map(b => b.getAttribute("role")) }));
    check("DR1", !!d.text, "a new drawing says what to do first (drag a view)", d.text);
    check("DR2", d.tabs === "tablist" && d.tab.every(r => r === "tab"), "drawing command bar tabs are a tab list", d);
    await pg.click('[data-a="back"]').catch(() => {});
    await pg.waitForTimeout(1500);
  }
  if (on("A") || on("X")) {
    await pg.click("#file-btn"); await pg.click('#file-menu [data-f="new-asm"]');
    await pg.waitForTimeout(1500);
    await screen(pg, "assembly", "body", ["#tab-asm", "#cm"]);
    const a = await pg.evaluate(() => ({ text: (document.querySelector("#asm-tree")?.innerText ?? "") + " " + (document.querySelector("#asm-status")?.innerText ?? "") + " " + (document.querySelector("#st-hint")?.innerText ?? "") }));
    check("A1", /insert/i.test(a.text), "a new assembly says to insert a part first", a.text.slice(0, 200));
  }
  if (on("VA") || on("X")) {
    await pg.click("#vault-btn");
    await pg.waitForTimeout(400);
    await screen(pg, "vault-menu", "#vault-menu");
    const v = await pg.evaluate(() => ({ text: document.querySelector("#vault-menu")?.innerText.slice(0, 300), role: document.querySelector("#vault-menu")?.getAttribute("role"), focus: document.querySelector("#vault-menu")?.contains(document.activeElement) }));
    check("VA1", /vault/i.test(v.text) && v.focus, "with no vault, the Vault menu offers to make or open one and takes the keyboard", v);
    await pg.keyboard.press("Escape");
    const back = await pg.evaluate(() => document.activeElement?.id);
    check("VA1b", back === "vault-btn", "Esc closes the Vault menu and gives the keyboard back", back);
  }
  if (on("TM") || on("X")) {
    const g = resolve("tests/fixtures/pcb");
    await pg.click("#file-btn");
    const [fc] = await Promise.all([pg.waitForEvent("filechooser"), pg.click('#file-menu [data-f="open"]')]);
    await fc.setFiles(["board-Edge_Cuts.gbr", "board-F_Cu.gbr", "board-PTH.drl", "board-NPTH.drl"].map(f => resolve(g, f)));
    await pg.waitForFunction(() => document.querySelector("#app").classList.contains("gerber"), null, { timeout: 60000 });
    await pg.waitForTimeout(1000);
    await screen(pg, "pcb", "body", ["#g-left", "#g-right"]);
  }
  await finish(browser, pg);
}

// ---------- Russian and dark ----------
if (on("X") || on("L")) {
  const { browser, pg } = await open("appux-ru");
  const toRu = async () => {
    await pg.click("#lang-btn"); await pg.waitForTimeout(300);
    if (await pg.isVisible("#lang-menu")) await pg.click('#lang-menu [data-lang="ru"]').catch(() => {});
    await pg.waitForTimeout(500);
  };
  await toRu();
  const lang = await pg.evaluate(() => document.documentElement.lang);
  await screen(pg, "start-ru");
  // The shared steps find commands by their English labels: make the block in English, then switch back
  await pg.click("#lang-btn"); await pg.waitForTimeout(300);
  if (await pg.isVisible("#lang-menu")) await pg.click('#lang-menu [data-lang="en"]').catch(() => {});
  await pg.waitForTimeout(400);
  await makeBlock(pg).catch(e => check("L:ru-block", false, "make a block", e.message));
  await toRu();
  await screen(pg, "part-ru", "body", ["#tab-features", "#cm"]);
  await pg.click("#theme"); await pg.waitForTimeout(400);
  await screen(pg, "part-ru-dark", "body", ["#tab-features"]);
  check("L:lang", lang === "ru", "the UI switched to Russian", lang);
  await finish(browser, pg);
}

// ---------- widths ----------
if (on("R")) {
  for (const [w, h] of [[1280, 800], [1024, 768], [375, 812]]) {
    const { browser, pg } = await open(`appux-w${w}`);
    await pg.setViewportSize({ width: w, height: h });
    await pg.waitForTimeout(500);
    await screen(pg, `start-${w}`);
    if (w >= 1024) {
      await makeBlock(pg).catch(e => check(`R:${w}-block`, false, `make a block at ${w} px`, e.message));
      await screen(pg, `part-${w}`, "body", ["#cm"]);
      const cmRows = await pg.evaluate(() => { const bs = [...document.querySelectorAll("#mc-tools > *")].filter(b => b.offsetParent); return new Set(bs.map(b => Math.round(b.getBoundingClientRect().top / 10))).size; });
      if (w === 1280) check("R1:cm", cmRows <= 1, "the command bar is one row at 1280 px", cmRows);
      await pg.click("#settings-btn"); await pg.waitForTimeout(400);
      const fit = await pg.evaluate(() => { const r = document.querySelector("#prefs-dlg").getBoundingClientRect(); const b = [...document.querySelectorAll("#prefs-dlg button")].filter(x => x.offsetParent).map(x => x.getBoundingClientRect()); return { dlg: [r.top, r.bottom, r.left, r.right].map(Math.round), out: b.filter(x => x.bottom > innerHeight || x.right > innerWidth).length }; });
      check(`D6:${w}`, fit.out === 0 && fit.dlg[0] >= 0, `Settings fits a ${w} px window with its buttons on screen`, fit);
      await pg.keyboard.press("Escape");
    } else {
      const shown = await pg.evaluate(() => ({ file: !!document.querySelector("#file-btn")?.offsetParent, canvas: !!document.querySelector("#viewport canvas")?.offsetParent }));
      check("R3", shown.file && !(await screenFacts(pg)).hscroll, "at 375 px a file can be opened and the page does not scroll sideways", shown);
    }
    await finish(browser, pg);
  }
}

writeFileSync(`${OUT}/appux-facts.json`, JSON.stringify(facts, null, 1));
const fails = results.filter(r => !r.ok).length;
console.log(`\n${results.length - fails} passed, ${fails} failed`);
