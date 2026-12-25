// The bugs list (bugrules.mjs) on the commands outside the part window: assembly, studies (structural, thermal, flow) and
// drawings. Each command is opened, ✓ pressed at once, then left with ✕ or Esc. WHAT = asm | sim | drw.
import { writeFileSync } from "node:fs";
import { open, makeBlock, openFiles, clickAt, screenOf, idle as slow, OUT } from "./lib.mjs";
import { RULES } from "./bugrules.mjs";
const WHAT = process.env.WHAT ?? "asm";
const { browser, pg } = await open(`samefaults-${WHAT}`);
const PM = { asm: "#asm-pm", sim: "#sim-pm", drw: "#drw .drw-status" }[WHAT];
const seen = () => pg.evaluate(([PM, WHAT]) => {
  const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== "hidden" && !e.closest(".sr-only");
  const txt = q => [...document.querySelectorAll(q)].filter(vis).map(e => e.textContent.replace(/\s+/g, " ").trim()).filter(Boolean);
  const pm = document.querySelector(PM), on = vis(pm) && (WHAT === "drw" || pm.children.length > 0), s = window.__sv, live = d => JSON.stringify(d ?? null);
  const step = WHAT === "drw" ? txt("#drw .drw-st-msg") : on ? txt(`${PM} .pm-step, ${PM} .asm-step`) : [], paras = on ? txt(`${PM} p, ${PM} .pm-help`).filter(x => x.length > 25) : [];
  return { open: on, title: on ? txt(`${PM} h3`)[0] ?? "" : "", step: step.length ? step : paras.filter(x => /^(Pick|Click|Select)\b/.test(x)).slice(0, 1), err: on ? txt(`${PM} .pm-err, ${PM} [role=alert], ${PM} .sim-prob`) : [], paras,
    toasts: txt("#toasts .toast .msg"), dialog: txt("dialog[open] h3, dialog[open] h2"), hint: txt("#st-hint")[0] ?? "", planes: 0, uses: [], takesSketch: false, focusText: "", zero: on && /[−-]0(\.0+)?(?![\d.])/.test([...pm.querySelectorAll("input")].map(i => i.value).join("|") + "|" + pm.innerText),
    text: on ? pm.innerText.replace(/\s+/g, " ").slice(0, 700) : "", mode: on ? "open" : "none", doc: WHAT === "asm" ? live(s.asm.doc) : WHAT === "drw" ? live(s.drw.doc()) : live(s.modeller.store?.doc) };
}, [PM, WHAT]);
const out = [];
const wait = ms => pg.waitForTimeout(ms);
const leave = async () => { for (let i = 0; i < 4; i++) { const x = await seen(); if (WHAT !== "drw" && x.open) { await pg.click(`${PM} .pm-cancel`, { timeout: 700 }).catch(() => pg.keyboard.press("Escape")); } else if (x.dialog.length || WHAT === "drw") await pg.keyboard.press("Escape"); else break; await wait(90); } await pg.keyboard.press("Escape"); await wait(60); await pg.evaluate(() => document.querySelectorAll("#toasts .toast").forEach(t => t.remove())); };
const items = async (bar, attr) => { const list = await pg.$$eval(`${bar} [${attr}]`, (b, a) => b.filter(x => x.offsetWidth && !x.disabled && x.getAttribute("aria-disabled") !== "true").map(x => [x.getAttribute(a), (x.querySelector(".mc-l") ?? x).textContent.trim(), null]), attr);
  for (const f of await pg.$$eval(`${bar} [data-fly]`, b => b.filter(x => x.offsetWidth && !x.disabled).map(x => x.dataset.fly))) { await pg.click(`${bar} [data-fly="${f}"]`); await wait(90); for (const [id, l] of await pg.$$eval(`#mc-menu [${attr}], #asm-menu [${attr}]`, (b, a) => b.filter(x => !x.disabled).map(x => [x.getAttribute(a), x.textContent.trim()]), attr)) if (!list.some(x => x[0] === id)) list.push([id, l, f]); await pg.keyboard.press("Escape"); await wait(50); } return list; };
const run = async (group, bar, attr, skip) => {
  for (const [id, label, fly] of await items(bar, attr)) {
    if (skip.test(id)) continue;
    try {
      await leave(); const before = (await seen()).doc;
      if (fly) { await pg.click(`${bar} [data-fly="${fly}"]`); await wait(80); await pg.click(`#mc-menu [${attr}="${id}"], #asm-menu [${attr}="${id}"]`, { timeout: 2000 }); } else await pg.click(`${bar} [${attr}="${id}"]`, { timeout: 2000 });
      await wait(260); await slow(pg);
      const a = await seen(); let b = null;
      if (a.open && WHAT !== "drw") { await pg.click(`${PM} .pm-ok`, { timeout: 900 }).catch(() => {}); await wait(220); b = await seen(); }
      const made = !!b && b.doc !== before && !b.open; let undone;
      if (made) { await pg.keyboard.press("Control+z"); await wait(250); undone = (await seen()).doc === before; }
      await leave(); let c = await seen(); const dirty = !made && c.doc !== before; for (let i = 0; i < 4 && c.doc !== before; i++) { await pg.keyboard.press("Control+z"); await wait(200); c = await seen(); }
      const strip = x => x && { ...x, doc: undefined };
      if (!a.open && WHAT === "sim" && !a.toasts.length && !a.dialog.length && a.doc === before) out.push({ id, label: `${group} · ${label}`, quiet: /^Smart measure/.test(a.hint), s: "none", a: strip(a), b: null, loose: [], none: null });
      else out.push({ id: `${group}:${id}`, label: `${group} · ${label}`, s: "none", a: strip(a), b: strip(b), made, undone, dirty, loose: [], none: null });
    } catch (e) { out.push({ id, label: `${group} · ${label}`, s: "none", error: String(e).split("\n")[0].slice(0, 160) }); await leave().catch(() => {}); }
  }
};
if (WHAT === "asm") {
  await openFiles(pg, [new URL("../fixtures/ai/two-blocks.mcadasm", import.meta.url).pathname]); await pg.waitForFunction(() => window.__sv.asm.doc && window.__sv.viewer.parts.length > 1, null, { timeout: 90000 }); await wait(800);
  await run("Assembly", "#asm-tools", "data-ac", /insert|new|mcmaster|vendor|bom|step|save|undo|redo|file|motion/);
}
if (WHAT === "sim") {
  await makeBlock(pg); await pg.click("#cm-t-simulation"); await wait(300);
  for (const [mode, btn] of [["structural", "new"], ["thermal", "newthermal"], ["flow", "newflow"]]) { await pg.click(`[data-s="mode-${mode}"]`); await wait(250); await pg.click(`#sim-tools [data-s="${btn}"]`); await wait(500); await run(mode, "#sim-tools", "data-s", /^(mode-|new|transient|mat$|solve|stop|report|results|ambient|fluid|region|fromthermal|probe|tzoom)/); }
}
if (WHAT === "drw") {
  await makeBlock(pg); await pg.click("#new-more"); await pg.click("#new-drawing"); await pg.waitForFunction(() => window.__sv.drw.loaded(), null, { timeout: 120000 }); await wait(600);
  await pg.click('#drw [data-a="std3"]'); await wait(3500);
  for (const tab of ["layout", "annot", "sketch"]) { await pg.click(`#drw [data-ctab="${tab}"]`); await wait(150); const p = `#drw [data-cpane="${tab}"]`;
    for (const [id, label] of await pg.$$eval(`${p} button`, b => b.map(x => [x.dataset.a ? `[data-a="${x.dataset.a}"]` : x.dataset.an ? `[data-an="${x.dataset.an}"]` : "", x.textContent.trim(), !!x.closest(".drw-menu")]))) {
      if (!id || /std3|assist|"del"|cloud0/.test(id)) continue;
      try { await leave(); if (tab === "layout" || /dspace/.test(id)) { await pg.locator("#drw .drw-tree [role=treeitem]").nth(id.includes("valign") || id.includes("align") ? 2 : 1).click(); await wait(150); } const before = (await seen()).doc; const idleMsg = (await seen()).step[0];
        const inMenu = await pg.$eval(`${p} ${id}`, e => { const m = e.closest(".drw-menu"); return m ? !!m.previousElementSibling && (m.previousElementSibling.click(), true) : false; }); await wait(60);
        if (await pg.$eval(`${p} ${id}`, e => e.getAttribute("aria-disabled") === "true" ? e.dataset.why || "?" : "").then(w => { if (w) console.log(`OFF ${label}: ${w}`); return w; })) { await pg.keyboard.press("Escape"); continue; }
        await pg.click(`${p} ${id}`, { timeout: 1200 }); await wait(220); const a = await seen();
        const menu = await pg.evaluate(() => [...document.querySelectorAll("#drw .drw-menu:not([hidden])")].some(m => m.offsetWidth));
        await leave(); const c = await seen(); const quiet = !menu && !inMenu && a.step[0] === idleMsg && !a.toasts.length && !a.dialog.length && a.doc === before;
        out.push({ id, label: `Drawing · ${label}`, s: "none", a: { ...a, doc: undefined }, b: null, made: false, dirty: a.doc === before && c.doc !== before, loose: [], none: null, quiet }); for (let i = 0; i < 4 && (await seen()).doc !== before; i++) { await pg.keyboard.press("Control+z"); await wait(200); }
      } catch (e) { out.push({ id, label: `Drawing · ${label}`, s: "none", error: String(e).split("\n")[0].slice(0, 160) }); } } }
}
writeFileSync(`${OUT}/samefaults-${WHAT}.json`, JSON.stringify(out, null, 1));
for (const r of out) { if (r.error) { console.log(`ERROR ${r.label}: ${r.error}`); continue; } if (r.quiet) console.log(`FAIL BR-17 ${r.label}: a click says nothing`); for (const [n, , , test] of RULES) { const why = test(r); if (why) console.log(`FAIL ${n} ${r.label}: ${why}`); } }
console.log(`${out.length} runs, page errors: ${pg.errors.length}`, pg.errors.slice(0, 3).join(" | "));
await browser.close();
